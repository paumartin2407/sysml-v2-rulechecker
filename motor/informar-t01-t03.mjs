export function informarT01T03({rule,model,profile,elements,refs,relations,add,evidence,check}) {
  const isT01=rule==='T01', type=isT01?'RequirementUsage':'VerificationCaseUsage';
  const names=profile.politicas[rule], included=new Set(names);
  for(const [index,name] of names.entries()){
    const matches=model.elementos.filter(e=>e.metatipo===type&&e.nombre_cualificado===name);
    const source=matches.length===1?matches[0]:{id:`politica:${rule}:${index}`,clase:'politica',nombre:name,nombre_cualificado:name,archivo:null,posicion:null};
    check(rule,source,matches.length===1?'elemento':'politica',()=>{
    if(matches.length!==1){
      const detail=`La política ${rule} identifica ${matches.length} elementos: ${name}`;
      const relevant=matches.length===0?model.diagnosticos.filter(d=>d.severidad==='error').map(d=>d.id):[];
      add(rule,source,'politica','no_evaluable',
        [matches.length?'politica_ambigua':'politica_ausente',detail],evidence(matches.map(e=>e.id),[],[],[],relevant,{sujeto:name},{candidatos:matches.map(e=>e.id)}),[],relevant,
        [{causa:'atribucion_indeterminada',id:null,detalle:detail}]);
      return;
    }
    const owner=matches[0];
    const search=model.busquedas.find(b=>b.id===(isT01?`b:satisfy:req:${owner.id}`:`b:verify:caso:${owner.id}`));
    if(!search) throw new Error(`Sin certificado ${rule} para ${owner.id}`);
    const linked=model.relaciones.filter(r=>{
      if(r.clase!==(isT01?'satisfaccion':'verificacion')||r.integridad!=='completa'||!r.posicion) return false;
      const req=r.extremos.find(e=>e.rol==='requisito'), other=r.extremos.find(e=>e.rol===(isT01?'componente':'caso_verificacion'));
      const rr=refs.get(req?.referencia_id), or=refs.get(other?.referencia_id);
      if(!req||!other||rr?.estado!=='resuelta_modelo'||rr.destino_id!==req.destino_id||!rr.texto_escrito||elements.get(req.destino_id)?.metatipo!=='RequirementUsage') return false;
      return isT01?req.destino_id===owner.id&&or?.estado==='resuelta_modelo'&&or.destino_id===other.destino_id&&!!or.texto_escrito&&elements.get(other.destino_id)?.metatipo==='PartUsage':
        r.propietario_id===owner.id&&other.destino_id===owner.id&&r.archivo===owner.archivo&&!!owner.posicion&&
        owner.posicion.desplazamiento<=r.posicion.desplazamiento&&
        r.posicion.desplazamiento+r.posicion.longitud<=owner.posicion.desplazamiento+owner.posicion.longitud;
    });
    const state=linked.length?'cumple':search.estado==='exhaustiva'?'incumple':'no_evaluable';
    const observed=state==='cumple'?linked:search.candidatos.map(id=>relations.get(id)).filter(Boolean);
    const refsIds=[...new Set(observed.flatMap(r=>r.extremos.map(e=>e.referencia_id).filter(Boolean)))];
    const elemIds=[...new Set([owner.id,...observed.flatMap(r=>r.extremos.map(e=>e.destino_id).filter(id=>elements.has(id)))])];
    const searches=state==='cumple'?[]:[search.id], diagnostics=state==='cumple'?[]:search.diagnosticos_relevantes;
    const reason=state==='cumple'?null:state==='incumple'?['sin_vinculo_explicito','No se encontró un vínculo explícito en el ámbito certificado']:
      ['vinculo_indeterminado','No se puede cerrar la búsqueda de vínculos explícitos'];
    add(rule,owner,'elemento',state,reason,evidence(elemIds,observed.map(r=>r.id),refsIds,searches,diagnostics,{sujeto:name},
      {vinculos_resueltos_observados:linked.length,extremos_observados:observed.flatMap(r=>r.extremos.map(e=>({relacion_id:r.id,...e,metatipo:elements.get(e.destino_id)?.metatipo??null}))),candidatos_examinados:search.candidatos}),
      searches,diagnostics,state==='no_evaluable'?search.bloqueos:[]);
    });
  }
  for(const item of model.elementos.filter(e=>e.metatipo===type&&!included.has(e.nombre_cualificado)))
    check(rule,item,'elemento',()=>add(rule,item,'elemento','no_aplicable',['fuera_politica',`El elemento no figura en la política ${rule}`],evidence([item.id],[],[],[],[],{sujetos:names},{})));
}
