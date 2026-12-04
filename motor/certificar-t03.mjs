import {readFileSync} from 'node:fs';
import {join} from 'node:path';

// La ausencia se certifica dentro del rango fuente y propietario EMF del caso.
export function certificarT03({elements,relations,refs,diags,verifiedFiles,scopes,caseDir,createSearch}) {
  const refById=new Map(refs.map(r=>[r.id,r]));
  const elementById=new Map(elements.map(e=>[e.id,e]));
  const inside=(outer,inner)=>outer&&inner&&outer.desplazamiento<=inner.desplazamiento&&
    inner.desplazamiento+inner.longitud<=outer.desplazamiento+outer.longitud;
  return elements.filter(e=>e.metatipo==='VerificationCaseUsage').map(owner=>{
    const scope=scopes.find(s=>s.objeto_id===owner.id);
    const candidates=relations.filter(r=>r.clase==='verificacion'&&r.propietario_id===owner.id);
    const blocks=[];
    if(!scope||!owner.posicion||!verifiedFiles.includes(owner.archivo))
      blocks.push({causa:'forma_no_certificada',id:null,detalle:'Contención o fuente del caso no acreditada'});
    const source=owner.posicion?readFileSync(join(caseDir,owner.archivo),'utf8').slice(owner.posicion.desplazamiento,owner.posicion.desplazamiento+owner.posicion.longitud):'';
    const tokens=[...source.matchAll(/\bverify\b/gu)].map(m=>owner.posicion.desplazamiento+m.index);
    const count=tokens.length;
    const offsetsMatch=tokens.every(offset=>candidates.filter(r=>r.archivo===owner.archivo&&r.posicion?.desplazamiento===offset).length===1)&&
      candidates.every(r=>tokens.filter(offset=>r.posicion?.desplazamiento===offset).length===1);
    if(!offsetsMatch||count!==candidates.length||candidates.some(r=>r.archivo!==owner.archivo||!inside(owner.posicion,r.posicion)))
      blocks.push({causa:'forma_no_certificada',id:null,detalle:`Objetivos escritos ${count}; relaciones propias interpretadas ${candidates.length}`} );
    const local=diags.filter(d=>d.origen==='analizador'&&d.severidad==='error'&&
      (!d.archivo||d.archivo===owner.archivo&&(!d.posicion||inside(owner.posicion,d.posicion))));
    for(const d of local) blocks.push({causa:'diagnostico',id:d.id,detalle:'Error que puede afectar a los objetivos del caso'});
    for(const r of candidates){
      const end=r.extremos.find(e=>e.rol==='requisito'),ref=refById.get(end?.referencia_id);
      if(r.integridad!=='completa'||!end?.destino_id||ref?.estado!=='resuelta_modelo'||ref.destino_id!==end.destino_id||elementById.get(end.destino_id)?.metatipo!=='RequirementUsage')
        blocks.push({causa:'atribucion_indeterminada',id:ref?.id??r.id,detalle:'Objetivo propio sin requisito resuelto'});
    }
    const search=createSearch(`b:verify:caso:${owner.id}`,'verificaciones',scope?.id??owner.ambito_id,
      verifiedFiles.includes(owner.archivo)?[owner.archivo]:[],[],candidates.map(r=>r.id),local.map(d=>d.id),blocks,scope?[scope.id]:[]);
    search.metodo='emf_verify_caso_fuente_0.5.0';
    return search;
  });
}
