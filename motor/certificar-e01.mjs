// Certificado restringido de nombres simples en verify, satisfy y : Tipo.
// Los candidatos se reconstruyen desde miembros e importaciones EMF, sin
// aceptar una elección del enlazador cuando hay más de un candidato visible.
import {resolve} from 'node:path';
export function certificarE01({raw, manifest, elements, relations, refs, deps, diags, verifiedFiles, rootsOk, libraryFiles, caseDir}) {
  const elementByRaw=new Map(raw.elementos.map(e=>[e.id,e]));
  const modelElementIds=new Set(elements.map(e=>e.id));
  const relationById=new Map(relations.map(r=>[r.id,r]));
  const rawRelationById=new Map(raw.relaciones.map(r=>[`r:${r.id}`,r]));
  const importByOwner=new Map();
  raw.importaciones.forEach((imp,index)=>{
    const list=importByOwner.get(imp.dueno_id)??[];
    list.push({imp,index});importByOwner.set(imp.dueno_id,list);
  });
  const roots=raw.elementos.filter(e=>e.tipo==='Package'&&e.dueno_id===null);
  const rootsByName=new Map();
  for(const p of roots){const list=rootsByName.get(p.nombre)??[];list.push(p);rootsByName.set(p.nombre,list);}
  const files=new Map(manifest.archivos.map(f=>[f.ruta,f]));
  const depsById=new Map(deps.map(d=>[d.id,d]));
  const diagById=new Map(diags.map(d=>[d.id,d]));
  const searches=[];
  const block=(cause,id,detail)=>({causa:cause,id,detalle:detail});
  const sourcePackage=relation=>{
    let node=elementByRaw.get(relation?.dueno_id),seen=new Set();
    while(node && node.tipo!=='Package' && !seen.has(node.id)){
      seen.add(node.id);node=elementByRaw.get(node.dueno_id);
    }
    return node?.tipo==='Package' && node.dueno_id===null ? node:null;
  };
  for(const ref of refs.filter(r=>r.clase==='extremo'||r.clase==='tipo_escrito')){
    const relation=relationById.get(ref.origen_id),rawRelation=rawRelationById.get(ref.origen_id);
    const rawOrigin=rawRelation??elementByRaw.get(ref.origen_id.slice(2));
    const origin=sourcePackage(rawOrigin);
    const spelling=ref.texto_escrito??'';
    const qualified=spelling.includes('::');
    const finalName=spelling.split('::').at(-1);
    const blocks=[],visited=new Set(),fileSet=new Set(),dependencySet=new Set(),candidateIds=new Set(),libraryCandidates=new Set(),skippedImports=[];
    const directOwn=ref.diagnosticos_ids.filter(id=>{
      const d=diagById.get(id);
      return d?.clase==='enlace'&&d.severidad==='error'&&d.afectaciones.length===1&&
        d.afectaciones[0].clase==='referencia'&&d.afectaciones[0].id===ref.id&&d.afectaciones[0].certeza==='directa';
    });
    if(!manifest.ambito_declarado_completo || !rootsOk) blocks.push(block('forma_no_certificada',null,'Inventario o paquetes raíz sin cierre certificado'));
    if(raw.elementos.some(e=>e.tipo==='Package'&&e.dueno_id!==null)) blocks.push(block('forma_no_certificada',null,'Paquete anidado fuera del subconjunto'));
    if(!origin) blocks.push(block('forma_no_certificada',relation?.ambito_id??elements.find(e=>e.id===ref.origen_id)?.ambito_id??null,'Paquete de origen no acreditado'));
    if(ref.clase==='tipo_escrito' && refs.filter(r=>r.clase==='tipo_escrito'&&r.origen_id===ref.origen_id).length!==1)
      blocks.push(block('forma_no_certificada',ref.origen_id,'Varios tipos escritos en el mismo elemento'));
    if(!/^[A-Za-z_][A-Za-z_0-9]*(?:::[A-Za-z_][A-Za-z_0-9]*)?$/u.test(spelling))
      blocks.push(block('forma_no_certificada',ref.id,'Solo se certifican nombres simples o paquete::miembro'));
    if(rawRelation?.tipo==='verificacion' && raw.miembros.some(m=>m.dueno_id===rawRelation.dueno_id))
      blocks.push(block('forma_no_certificada',ref.id,'Miembros locales del caso fuera de la búsqueda admitida'));
    if(ref.clase==='tipo_escrito' && rawOrigin?.dueno_id && elementByRaw.get(rawOrigin.dueno_id)?.tipo!=='Package' &&
      raw.miembros.some(m=>m.dueno_id===rawOrigin.dueno_id && m.nombre===finalName))
      blocks.push(block('forma_no_certificada',ref.id,'Nombre local de tipo fuera de la búsqueda admitida'));
    const visit=(pkg,exported,stack)=>{
      if(stack.has(pkg.id)){blocks.push(block('forma_no_certificada',`a:${pkg.id}`,'Ciclo de importaciones'));return;}
      const first=!visited.has(pkg.id);
      visited.add(pkg.id);
      if(files.get(pkg.archivo)?.estado==='presente') fileSet.add(pkg.archivo);
      else blocks.push(block('archivo_ausente',`a:archivo:${pkg.archivo}`,'Paquete del cierre no disponible'));
      if((rootsByName.get(pkg.nombre)??[]).length!==1) blocks.push(block('atribucion_indeterminada',`a:${pkg.id}`,'Nombre de paquete raíz duplicado'));
      if(first){
        for(const m of raw.miembros.filter(m=>m.dueno_id===pkg.id && (!exported||m.visibilidad==='public') && m.nombre===finalName &&
          (!qualified||m.nombre_cualificado===spelling))){
          if(!modelElementIds.has(`e:${m.id}`)) blocks.push(block('forma_no_certificada',ref.id,'Candidato visible sin elemento normalizado'));
          else candidateIds.add(`e:${m.id}`);
        }
      }
      for(const {imp,index} of importByOwner.get(pkg.id)??[]){
        if(exported && imp.visibilidad!=='public'){skippedImports.push(imp);continue;}
        const depId=`dep:import:${index}`;
        const external=imp.destino && imp.destino_archivo && libraryFiles.has(resolve(caseDir,imp.destino_archivo));
        if(external){
          if(imp.tipo!=='NamespaceImport'||imp.recursiva||imp.importar_todo)blocks.push(block('forma_no_certificada',ref.id,'Importación de biblioteca fuera del subconjunto'));
          for(const m of (raw.miembros_biblioteca??[]).filter(m=>m.dueno===imp.destino&&m.visibilidad==='public'&&m.nombre===finalName&&
            (!qualified||m.nombre_cualificado===spelling)))
            libraryCandidates.add(m.nombre_cualificado);
          continue;
        }
        dependencySet.add(depId);
        const declared=manifest.dependencias.filter(d=>d.origen===pkg.archivo && d.tipo==='importacion_paquete' &&
          d.paquete===imp.destino);
        if(imp.tipo!=='NamespaceImport'||imp.recursiva||imp.importar_todo||!['private','public'].includes(imp.visibilidad))
          blocks.push(block('forma_no_certificada',depId,'Forma de importación no admitida'));
        const modelPackages=raw.elementos.filter(e=>e.tipo==='Package'&&e.nombre_cualificado===imp.destino&&e.archivo===imp.destino_archivo);
        const destId=imp.destino_id??(modelPackages.length===1?modelPackages[0].id:null);
        if(destId===null){
          const writtenImport=refs.find(r=>r.id===`ref:import:${index}`)?.texto_escrito;
          const expectedPackage=writtenImport?.match(/^([A-Za-z_][A-Za-z_0-9]*)::\*$/u)?.[1];
          const absent=manifest.dependencias.filter(d=>d.origen===pkg.archivo && d.tipo==='importacion_paquete' &&
            d.paquete===expectedPackage && files.get(d.destino)?.estado==='ausente');
          for(const d of absent)blocks.push(block('archivo_ausente',`a:archivo:${d.destino}`,'Dependencia esperada ausente'));
          if(!absent.length)blocks.push(block('importacion_pendiente',depId,'Importación sin destino'));
          continue;
        }
        const dest=elementByRaw.get(destId);
        if(!dest||dest.tipo!=='Package'||dest.dueno_id!==null){blocks.push(block('forma_no_certificada',depId,'Destino de importación fuera del subconjunto'));continue;}
        if(!declared.some(d=>d.destino===dest.archivo))blocks.push(block('importacion_pendiente',depId,'Importación no coincide con el manifiesto'));
        visit(dest,true,new Set([...stack,pkg.id]));
      }
      for(const [index,d] of manifest.dependencias.entries()) if(d.origen===pkg.archivo && d.tipo==='importacion_paquete'){
        const hidden=(importByOwner.get(pkg.id)??[]).some(({imp,index:i})=>
          imp.visibilidad==='private' && (imp.destino===d.paquete || refs.find(r=>r.id===`ref:import:${i}`)?.texto_escrito===`${d.paquete}::*`));
        if(exported && hidden)continue;
        const matching=(importByOwner.get(pkg.id)??[]).some(({imp})=>imp.destino_archivo===d.destino && imp.destino===d.paquete);
        if(!matching){
          const depId=`dep:manifest:${index}`;
          if(depsById.has(depId))dependencySet.add(depId);
          if(files.get(d.destino)?.estado==='ausente')blocks.push(block('archivo_ausente',`a:archivo:${d.destino}`,'Dependencia declarada ausente'));
          else blocks.push(block('importacion_pendiente',depId,'Dependencia declarada no observada'));
        }
      }
    };
    if(origin)visit(origin,false,new Set());
    if(origin && !fileSet.has(ref.archivo))fileSet.add(ref.archivo);
    const hiddenError=d=>skippedImports.some(imp=>imp.archivo===d.archivo&&imp.posicion&&d.posicion&&
      imp.posicion.desplazamiento<=d.posicion.desplazamiento&&d.posicion.desplazamiento+d.posicion.longitud<=imp.posicion.desplazamiento+imp.posicion.longitud);
    const otherErrors=diags.filter(d=>d.severidad==='error'&&d.origen==='analizador'&&fileSet.has(d.archivo)&&!directOwn.includes(d.id)&&!hiddenError(d) &&
      (d.clase==='sintaxis'||d.clase==='ambiguedad'||d.clase==='enlace'&&
        !d.afectaciones.every(a=>a.clase==='referencia'&&a.certeza==='directa'&&refs.find(r=>r.id===a.id)?.clase!=='importacion')));
    for(const d of otherErrors)blocks.push(block('diagnostico',d.id,'Otro error en el cierre de la referencia'));
    const candidates=[...candidateIds].sort();
    const libraryMatches=[...libraryCandidates].sort();
    const candidateCount=candidates.length+libraryMatches.length;
    if(candidateCount>1)blocks.push(block('atribucion_indeterminada',ref.id,'Hay varios candidatos visibles con el mismo nombre'));
    if(ref.estado==='resuelta_modelo' && (candidateCount!==1||candidates[0]!==ref.destino_id))
      blocks.push(block('atribucion_indeterminada',ref.id,'El destino del piloto no coincide con un candidato visible único'));
    if(ref.estado==='resuelta_biblioteca' && (candidateCount!==1||libraryMatches[0]!==ref.destino_biblioteca))
      blocks.push(block('atribucion_indeterminada',ref.id,'El tipo de biblioteca no coincide con un candidato visible único'));
    if(ref.estado==='no_resuelta' && candidateCount>0)
      blocks.push(block('atribucion_indeterminada',ref.id,'Hay un candidato visible pese al fallo de enlace'));
    if(ref.estado==='no_resuelta' && directOwn.length!==1)
      blocks.push(block('atribucion_indeterminada',ref.id,'Falta diagnóstico de enlace directamente atribuido'));
    const consulted=[...dependencySet].sort();
    const consultedFiles=[...fileSet].filter(f=>verifiedFiles.includes(f)).sort();
    const uniqueBlocks=[...new Map(blocks.map(b=>[`${b.causa}\0${b.id}\0${b.detalle}`,b])).values()];
    const state=uniqueBlocks.length ? uniqueBlocks.some(b=>b.causa==='archivo_ausente')?'incompleta':'indeterminada':'exhaustiva';
    const search={id:`b:resolver:${ref.id}`,forma:'resolucion_referencia',ambito_id:origin?`a:${origin.id}`:relation?.ambito_id??elements.find(e=>e.id===ref.origen_id)?.ambito_id??'a:revision',
      estado:state,metodo:'cierre_emf_importaciones_simples_0.3.0',archivos_consultados:consultedFiles,
      dependencias_consultadas:consulted,candidatos:candidates,candidatos_biblioteca:libraryMatches,diagnosticos_relevantes:otherErrors.map(d=>d.id),
      pruebas:{archivos_verificados:consultedFiles,dependencias_resueltas:consulted.filter(id=>depsById.get(id)?.estado==='resuelta'),
        ambitos_recorridos:[...visited].map(id=>`a:${id}`).sort()},bloqueos:uniqueBlocks};
    searches.push(search);
    if(state==='exhaustiva' && ref.estado==='no_resuelta' && candidateCount===0)ref.causa='destino_invalido_demostrado';
    else if(state==='incompleta' && ref.estado==='no_resuelta')ref.causa='dependencia_ausente';
    else if(state!=='exhaustiva' && ['resuelta_modelo','resuelta_biblioteca'].includes(ref.estado)){
      ref.estado=candidateCount>1?'ambigua':'fuera_representacion';
      ref.causa=state==='incompleta'?'dependencia_ausente':'indeterminada';ref.destino_id=null;ref.destino_biblioteca=null;
      if(relation){const endpoint=relation.extremos.find(x=>x.referencia_id===ref.id);endpoint.destino_id=null;relation.integridad='parcial';}
    }
  }
  return searches;
}
