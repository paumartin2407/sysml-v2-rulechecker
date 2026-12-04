const allowed={Package:new Set(['PartDefinition','PartUsage','RequirementUsage','VerificationCaseUsage']),PartDefinition:new Set(['PartUsage','AttributeUsage','ConnectionUsage'])};
export function certificarE04({raw,elements,diags,rootsOk,createSearch}) {
  const inside=(outer,inner)=>outer&&inner&&outer.desplazamiento<=inner.desplazamiento&&inner.desplazamiento+inner.longitud<=outer.desplazamiento+outer.longitud;
  return elements.filter(e=>allowed[e.metatipo]).map(owner=>{
    const scope=`a:${owner.id.slice(2)}`;
    const relevant=diags.filter(d=>d.severidad==='error'&&d.origen==='analizador'&&
      (!d.archivo||d.archivo===owner.archivo&&(!d.posicion||inside(owner.posicion,d.posicion)))&&
      !(d.clase==='enlace'&&d.afectaciones.some(a=>a.clase==='referencia'&&a.certeza==='directa'))&&
      !elements.some(child=>child.propietario_id===owner.id&&allowed[child.metatipo]&&child.posicion&&d.posicion&&inside(child.posicion,d.posicion)));
    const blocks=relevant.map(d=>({causa:'diagnostico',id:d.id,detalle:'El error puede ocultar una declaración directa'}));
    const rawOwner=owner.id.slice(2);
    const direct=raw.miembros.filter(m=>m.archivo===owner.archivo&&allowed[owner.metatipo].has(m.tipo)&&(m.dueno_id===rawOwner||m.dueno_id===null));
    if(direct.some(m=>!m.id||m.dueno_id===null||!elements.some(e=>e.id===`e:${m.id}`)))
      blocks.push({causa:'atribucion_indeterminada',id:null,detalle:'No se pudieron atribuir todas las declaraciones directas'});
    if(!owner.posicion||!rootsOk) blocks.push({causa:'forma_no_certificada',id:null,detalle:'Propietario o contención no certificados'});
    return createSearch(`b:directas:${owner.id}`,'declaraciones_directas',scope,[owner.archivo],[],
      elements.filter(e=>e.propietario_id===owner.id&&allowed[owner.metatipo].has(e.metatipo)).map(e=>e.id),
      relevant.map(d=>d.id),blocks,[scope]);
  });
}
export function evaluarE04({model,add,evidence,check}) {
  const elements=new Map(model.elementos.map(e=>[e.id,e]));
  for(const item of model.elementos) check('E04',item,'elemento',()=>{
    const owner=elements.get(item.propietario_id);
    if(!owner && ['PartDefinition','PartUsage','AttributeUsage','ConnectionUsage','RequirementUsage','VerificationCaseUsage'].includes(item.metatipo)){
      const block={causa:'atribucion_indeterminada',id:item.id,detalle:'No se identifica el propietario de la declaración'};
      add('E04',item,'elemento','no_evaluable',['propietario_indeterminado',block.detalle],evidence([item.id]),[],[],[block]); return;
    }
    if(!owner||!allowed[owner.metatipo]?.has(item.metatipo)||item.nombre===null){
      add('E04',item,'elemento','no_aplicable',['fuera_politica','La declaración queda fuera de la política de unicidad'],evidence([item.id])); return;
    }
    const search=model.busquedas.find(b=>b.id===`b:directas:${owner.id}`);
    if(!search)throw new Error(`Sin certificado E04 para ${owner.id}`);
    const duplicates=search.candidatos.map(id=>elements.get(id)).filter(e=>e&&e.metatipo===item.metatipo&&e.nombre===item.nombre);
    const state=duplicates.length>1?'incumple':search.estado==='exhaustiva'?'cumple':'no_evaluable';
    const why=state==='cumple'?null:state==='incumple'?['nombre_duplicado','Hay declaraciones directas con igual nombre y categoría']:
      ['unicidad_indeterminada','No se puede certificar la enumeración de declaraciones directas'];
    const searchIds=state==='incumple'?[]:[search.id];
    const diagnosticIds=state==='incumple'?[]:search.diagnosticos_relevantes;
    add('E04',item,'elemento',state,why,evidence([owner.id,...duplicates.map(e=>e.id)],[],[],searchIds,diagnosticIds,
      {propietario_id:owner.id,categoria:item.metatipo,nombre:item.nombre},
      {declaraciones:duplicates.map(e=>({id:e.id,archivo:e.archivo,posicion:e.posicion}))}),searchIds,diagnosticIds,
      state==='no_evaluable'?search.bloqueos:[]);
  });
}
