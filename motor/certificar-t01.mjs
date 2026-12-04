// Certifica por requisito la ausencia de satisfacciones explícitas. Un vínculo
// positivo se demuestra por sus extremos resueltos, sin exigir cierre global.
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
export function certificarT01({manifest, elements, relations, refs, deps, diags, verifiedFiles,
  rootsOk, supported, scopes, createSearch, caseDir}) {
  const relationById=new Map(relations.map(relation=>[relation.id,relation]));
  const refById=new Map(refs.map(ref=>[ref.id,ref]));
  const elementById=new Map(elements.map(element=>[element.id,element]));
  const satisfyRelations=relations.filter(relation=>relation.clase==='satisfaccion');
  const present=manifest.archivos.filter(file=>file.estado==='presente');
  const writtenSatisfy=present.flatMap(file=>[...readFileSync(join(caseDir,file.ruta),'utf8').matchAll(/\bsatisfy\b/gu)].map(match=>({archivo:file.ruta,offset:match.index})));
  const writtenSatisfyCount=writtenSatisfy.length;
  const offsetsMatch=writtenSatisfy.every(token=>satisfyRelations.filter(r=>r.archivo===token.archivo&&r.posicion?.desplazamiento===token.offset).length===1)&&
    satisfyRelations.every(r=>writtenSatisfy.filter(token=>r.archivo===token.archivo&&r.posicion?.desplazamiento===token.offset).length===1);
  const missing=manifest.archivos.filter(file=>file.estado==='ausente');
  const missingDiagnostics=diags.filter(diag=>diag.codigo==='ARCHIVO_AUSENTE').map(diag=>diag.id);
  const failedImport=deps.filter(dep=>dep.estado!=='resuelta'&&dep.estado!=='ausente');
  const missingDep=deps.filter(dep=>dep.estado==='ausente');
  const resolved=ref=>ref && ['resuelta_modelo','resuelta_biblioteca'].includes(ref.estado);
  const isSatisfyRef=ref=>ref?.origen_clase==='relacion'&&relationById.get(ref.origen_id)?.clase==='satisfaccion';

  // Un enlace atribuido directamente a un tipo, a una verificación o a una
  // importación no puede ocultar un satisfy. Las atribuciones dudosas y los
  // errores de sintaxis sí pueden hacerlo.
  const canHideSatisfy=diag=>{
    if(diag.origen!=='analizador'||diag.severidad!=='error') return false;
    if(diag.clase==='sintaxis') return true;
    if(diag.afectaciones.length!==1||diag.afectaciones[0].certeza!=='directa') return true;
    const impact=diag.afectaciones[0];
    if(impact.clase==='referencia') return isSatisfyRef(refById.get(impact.id));
    if(impact.clase==='relacion') return relationById.get(impact.id)?.clase==='satisfaccion';
    if(impact.clase==='elemento'&&diag.codigo?.startsWith('validate')){
      return !['PartUsage','AttributeUsage','ConnectionUsage','AttributeDefinition'].includes(elementById.get(impact.id)?.metatipo);
    }
    return true;
  };
  const relevantErrors=diags.filter(canHideSatisfy);
  const allScopes=['a:revision',...scopes.filter(scope=>scope.clase==='paquete'||scope.clase==='propietario').map(scope=>scope.id)];

  return elements.filter(element=>element.metatipo==='RequirementUsage').map(requirement=>{
    const candidates=satisfyRelations.filter(relation=>{
      const end=relation.extremos.find(item=>item.rol==='requisito');
      return end?.destino_id==null||end.destino_id===requirement.id;
    });
    const blocks=[];
    for(const file of missing) blocks.push({causa:'archivo_ausente',id:`a:archivo:${file.ruta}`,
      detalle:`${file.ruta} puede contener una satisfacción del requisito`});
    if(!manifest.ambito_declarado_completo||!rootsOk||!supported||verifiedFiles.length!==present.length){
      blocks.push({causa:'forma_no_certificada',id:null,detalle:'La revisión o sus construcciones no permiten cerrar la búsqueda de satisfy'});
    }
    if(!offsetsMatch||writtenSatisfyCount!==satisfyRelations.length){
      blocks.push({causa:'forma_no_certificada',id:null,
        detalle:`Se observaron ${writtenSatisfyCount} palabras satisfy y ${satisfyRelations.length} relaciones interpretadas`});
    }
    for(const dep of [...failedImport,...missingDep]) blocks.push({causa:'importacion_pendiente',id:dep.id,
      detalle:`Dependencia ${dep.id} sin resolución acreditada`});
    const errorsForRequirement=relevantErrors.filter(diag=>{
      const impact=diag.afectaciones.length===1&&diag.afectaciones[0].certeza==='directa'?diag.afectaciones[0]:null;
      const ref=impact?.clase==='referencia'?refById.get(impact.id):null;
      const rel=impact?.clase==='relacion'?relationById.get(impact.id):ref?.origen_clase==='relacion'?relationById.get(ref.origen_id):null;
      if(rel?.clase!=='satisfaccion') return true;
      const target=rel.extremos.find(end=>end.rol==='requisito')?.destino_id;
      return !target||target===requirement.id;
    });
    for(const diag of errorsForRequirement) blocks.push({causa:'diagnostico',id:diag.id,
      detalle:'El error puede ocultar o alterar una satisfacción explícita'});
    for(const relation of candidates){
      const reqEnd=relation.extremos.find(end=>end.rol==='requisito');
      const caseEnd=relation.extremos.find(end=>end.rol==='componente');
      const ref=refById.get(reqEnd?.referencia_id);
      if(reqEnd?.destino_id===null||!resolved(ref)){
        blocks.push({causa:'atribucion_indeterminada',id:ref?.id??relation.id,
          detalle:'Un satisfy observado carece de requisito resuelto'});
      }else if(reqEnd.destino_id===requirement.id&&(!caseEnd?.destino_id||!resolved(refById.get(caseEnd.referencia_id))||elementById.get(caseEnd.destino_id)?.metatipo!=='PartUsage'||relation.integridad!=='completa')){
        blocks.push({causa:'atribucion_indeterminada',id:relation.id,
          detalle:'La satisfacción del requisito carece de componente resuelto'});
      }
    }
    const diagnosticIds=[...new Set([...missingDiagnostics,...errorsForRequirement.map(diag=>diag.id)])];
    const search=createSearch(`b:satisfy:req:${requirement.id}`,'satisfacciones','a:revision',verifiedFiles,
      deps.map(dep=>dep.id),candidates.map(relation=>relation.id),diagnosticIds,blocks,allScopes);
    search.metodo='emf_satisfy_fuente_manifest_0.4.0';
    return search;
  });
}
