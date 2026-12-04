import {readFileSync} from 'node:fs';
import {join} from 'node:path';
export function evaluarE05({model,add,evidence,dir,check}) {
  const refs=model.referencias.filter(r=>r.clase==='tipo_escrito');
  for(const ref of refs) check('E05',ref,'referencia',()=>{
    const search=model.busquedas.find(b=>b.id===`b:resolver:${ref.id}`&&b.forma==='resolucion_referencia');
    if(!search) throw new Error(`Sin certificado E05 para ${ref.id}`);
    const found=['resuelta_modelo','resuelta_biblioteca'].includes(ref.estado)&&search.estado==='exhaustiva';
    const bad=ref.causa==='destino_invalido_demostrado'&&search.estado==='exhaustiva';
    const state=found?'cumple':bad?'incumple':'no_evaluable';
    const why=found?null:bad?['destino_invalido','El tipo escrito no tiene destino visible en el ámbito certificado']:
      [ref.causa==='dependencia_ausente'?'dependencia_ausente':'enlace_indeterminado','No hay un destino único acreditado para el tipo escrito'];
    const owner=model.elementos.find(e=>e.id===ref.origen_id);
    const target=model.elementos.find(e=>e.id===ref.destino_id);
    add('E05',ref,'referencia',state,why,evidence([owner?.id,target?.id].filter(Boolean),[],[ref.id],[search.id],ref.diagnosticos_ids,
      {texto_escrito:ref.texto_escrito},{estado:ref.estado,destino_id:ref.destino_id,destino_biblioteca:ref.destino_biblioteca,
      metatipo_destino:target?.metatipo??null,candidatos_visibles:search.candidatos,candidatos_biblioteca:search.candidatos_biblioteca??[]}),
      [search.id],ref.diagnosticos_ids,state==='no_evaluable'?search.bloqueos:[]);
  });
  for(const owner of model.elementos.filter(e=>['PartUsage','AttributeUsage'].includes(e.metatipo)&&!refs.some(r=>r.origen_id===e.id))) check('E05',owner,'elemento',()=>{
    const source=owner.posicion&&owner.archivo?readFileSync(join(dir,owner.archivo),'utf8').slice(owner.posicion.desplazamiento,owner.posicion.desplazamiento+owner.posicion.longitud):null;
    const header=source?.split(/[;{]/u)[0];
    const uncertain=header==null||/(^|[^:]):(?!:)/u.test(header);
    const block={causa:'atribucion_indeterminada',id:owner.id,detalle:'No se pudo determinar el tipo escrito a partir de FeatureTyping y la fuente'};
    add('E05',owner,'elemento',uncertain?'no_evaluable':'no_aplicable',uncertain?['tipo_indeterminado',block.detalle]:['sin_tipo_escrito','El uso no contiene un tipo escrito admitido'],evidence([owner.id]),[],[],uncertain?[block]:[]);
  });
}
