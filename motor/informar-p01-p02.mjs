export function informarP01P02({rule,model,profile,add,evidence}) {
  const elements=new Map(model.elementos.map(e=>[e.id,e])), refs=new Map(model.referencias.map(r=>[r.id,r]));
  const policies=profile.politicas[rule], defs=model.elementos.filter(e=>e.metatipo==='PartDefinition');
  const matchesDefinition=(policy,definition)=>{
    const segments=policy.definicion.split('::'),simple=segments.at(-1),parent=segments.slice(0,-1).join('::');
    return definition.nombre_cualificado===policy.definicion||
      definition.nombre===simple&&elements.get(definition.propietario_id)?.nombre_cualificado===parent;
  };
  const ambiguousOwners=new Set();
  for(const [index,policy] of policies.entries()) {
    // Un homónimo puede perder su nombre cualificado en el piloto. La
    // identidad del propietario y el nombre escrito siguen siendo observables.
    const matches=defs.filter(e=>matchesDefinition(policy,e));
    if(matches.length!==1) {
      if(matches.length>1)for(const match of matches)ambiguousOwners.add(match.id);
      const source={id:`politica:${rule}:${index}`,clase:'politica',nombre:policy.definicion,nombre_cualificado:policy.definicion,archivo:null,posicion:null};
      const detail=`La política ${rule} identifica ${matches.length} definiciones: ${policy.definicion}`;
      const diagnostics=model.diagnosticos.filter(d=>d.origen==='analizador'&&d.severidad==='error').map(d=>d.id);
      add(rule,source,'politica','no_evaluable',[matches.length?'definicion_politica_ambigua':'definicion_politica_ausente',detail],evidence(matches.map(e=>e.id),[],[],[],diagnostics,policy,{candidatos:matches.map(e=>e.id)}),[],diagnostics,[{causa:'atribucion_indeterminada',id:null,detalle:detail},...diagnostics.map(id=>({causa:'diagnostico',id,detalle:'Error que puede afectar a la identificación'}))]); continue;
    }
    const owner=matches[0], form=rule==='P01'?'atributos_propios':'conexiones';
    const search=model.busquedas.find(b=>b.id===`b:${form}:${owner.id}`);
    if(!search) throw new Error(`Sin certificado ${rule} para ${owner.id}`);
    if(rule==='P01') {
      const observed=search.candidatos.map(id=>elements.get(id)).filter(Boolean);
      const missing=policy.atributos.filter(n=>!observed.some(e=>e.nombre===n));
      const state=!missing.length&&!search.diagnosticos_relevantes.length?'cumple':missing.length&&search.estado==='exhaustiva'?'incumple':'no_evaluable';
      const why=state==='cumple'?null:state==='incumple'?['atributo_ausente',`Faltan atributos propios: ${missing.join(', ')}`]:['atributos_indeterminados','No se puede cerrar la búsqueda de atributos propios'];
      const searches=state==='cumple'?[]:[search.id], diagnostics=state==='cumple'?[]:search.diagnosticos_relevantes;
      add(rule,owner,'elemento',state,why,evidence([owner.id,...observed.map(e=>e.id)],[],[],searches,diagnostics,policy,{atributos_observados:observed.map(e=>e.nombre)}),searches,diagnostics,state==='no_evaluable'?search.bloqueos:[]); continue;
    }
    for(const [i,name] of policy.componentes.entries()) {
      const components=model.elementos.filter(e=>e.metatipo==='PartUsage'&&e.propietario_id===owner.id&&e.nombre===name);
      if(components.length!==1) {
        const source={id:`politica:${rule}:${index}:${i}`,clase:'politica',nombre:name,nombre_cualificado:`${policy.definicion}::${name}`,archivo:owner.archivo,posicion:owner.posicion};
        const detail=`La política P02 identifica ${components.length} componentes directos: ${name}`;
        add(rule,source,'politica','no_evaluable',[components.length?'componente_politica_ambiguo':'componente_politica_ausente',detail],evidence([owner.id,...components.map(e=>e.id)],[],[],[],[],policy,{}),[],[],[{causa:'atribucion_indeterminada',id:null,detalle:detail}]); continue;
      }
      const component=components[0];
      const linked=model.relaciones.filter(r=>r.clase==='conexion'&&r.propietario_id===owner.id&&r.integridad==='completa'&&r.posicion&&['origen','destino'].every(role=>{const end=r.extremos.find(e=>e.rol===role),ref=refs.get(end?.referencia_id);return end?.destino_id&&ref?.estado==='resuelta_modelo'&&ref.destino_id===end.destino_id&&elements.get(end.destino_id)?.metatipo==='PartUsage'&&elements.get(end.destino_id)?.propietario_id===owner.id;})&&r.extremos.some(e=>e.destino_id===component.id));
      const state=linked.length?'cumple':search.estado==='exhaustiva'?'incumple':'no_evaluable';
      const why=state==='cumple'?null:state==='incumple'?['sin_conexion','No se encontró conexión explícita propia']:['conexion_indeterminada','No se puede cerrar la búsqueda de conexiones'];
      const observed=state==='cumple'?linked:model.relaciones.filter(r=>search.candidatos.includes(r.id));
      const referenceIds=[...new Set(observed.flatMap(r=>r.extremos.map(e=>e.referencia_id).filter(Boolean)))];
      const searches=state==='cumple'?[]:[search.id],diagnostics=state==='cumple'?[]:search.diagnosticos_relevantes;
      add(rule,component,'elemento',state,why,evidence([owner.id,component.id],observed.map(r=>r.id),referenceIds,searches,diagnostics,policy,{conexiones_observadas:linked.length}),searches,diagnostics,state==='no_evaluable'?search.bloqueos:[]);
    }
  }
  if(rule==='P01') for(const owner of defs.filter(e=>!policies.some(p=>matchesDefinition(p,e)))) add(rule,owner,'elemento','no_aplicable',['fuera_politica','La definición no figura en la política P01'],evidence([owner.id],[],[],[],[],{},{}));
  if(rule==='P02') for(const component of model.elementos.filter(e=>e.metatipo==='PartUsage'&&elements.get(e.propietario_id)?.metatipo==='PartDefinition')) {
    const owner=elements.get(component.propietario_id);
    if(!ambiguousOwners.has(owner.id)&&!policies.some(p=>matchesDefinition(p,owner)&&p.componentes.includes(component.nombre))) add(rule,component,'elemento','no_aplicable',['fuera_politica','El componente no figura en la política P02'],evidence([owner.id,component.id],[],[],[],[],{},{}));
  }
}
