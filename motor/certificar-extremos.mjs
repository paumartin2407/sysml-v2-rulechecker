// Certificados por relación y por rol. La presencia escrita y la resolución
// semántica son hechos distintos; un proxy no demuestra ausencia del rol.
export const rolesPorClase={conexion:{origen:'PartUsage',destino:'PartUsage'},satisfaccion:{requisito:'RequirementUsage',componente:'PartUsage'},verificacion:{caso_verificacion:'VerificationCaseUsage',requisito:'RequirementUsage'}};
export function certificarExtremos({relations,refs,elements,diags,createSearch}) {
  const searches=[];
  const refMap=new Map(refs.map(x=>[x.id,x])),elementMap=new Map(elements.map(x=>[x.id,x]));
  for(const r of relations) {
    const spec=rolesPorClase[r.clase]; if(!spec)continue;
    const local=diags.filter(d=>d.severidad==='error' && d.origen==='analizador' &&
      (d.archivo===null||d.archivo===r.archivo&&(!d.posicion||!r.posicion||
       d.posicion.desplazamiento>=r.posicion.desplazamiento&&d.posicion.desplazamiento<=r.posicion.desplazamiento+r.posicion.longitud)));
    const syntax=local.filter(d=>d.clase==='sintaxis'||d.archivo===null||!d.posicion);
    const basicBlocks=[];
    if(r.integridad!=='completa'||!r.posicion)basicBlocks.push({causa:'forma_no_certificada',id:null,detalle:'Relación parcialmente recuperada o sin fuente atribuible'});
    for(const d of syntax)basicBlocks.push({causa:'diagnostico',id:d.id,detalle:'Diagnóstico que puede afectar a la interpretación de la relación'});
    const forma=r.clase==='conexion'?'conexiones':r.clase==='satisfaccion'?'satisfacciones':'verificaciones';
    const make=(id,blocks,diagnostics)=>createSearch(id,forma,r.ambito_id,[r.archivo],[],[r.id],diagnostics.filter(d=>blocks.some(b=>b.id===d.id)).map(d=>d.id),blocks,[r.ambito_id]);
    searches.push(make(`b:e02:${r.id}`,basicBlocks,local));
    for(const role of Object.keys(spec)){
      const end=r.extremos.find(x=>x.rol===role), ref=refMap.get(end?.referencia_id), destination=elementMap.get(end?.destino_id);
      const blocks=[...basicBlocks];
      for(const d of local.filter(d=>d.clase==='enlace'&&ref?.posicion&&d.posicion&&
        d.posicion.desplazamiento<ref.posicion.desplazamiento+ref.posicion.longitud&&
        ref.posicion.desplazamiento<d.posicion.desplazamiento+d.posicion.longitud))
        blocks.push({causa:'diagnostico',id:d.id,detalle:'Diagnóstico de enlace que afecta a este extremo'});
      if(!end || !destination || (ref && (ref.estado!=='resuelta_modelo'||ref.destino_id!==destination.id)))
        blocks.push({causa:'atribucion_indeterminada',id:ref?.id??null,detalle:'Destino del rol no acreditado en el modelo'});
      searches.push(make(`b:e03:${r.id}:${role}`,blocks,local));
    }
  }
  return searches;
}
