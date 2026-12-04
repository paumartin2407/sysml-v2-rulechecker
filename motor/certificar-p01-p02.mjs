import {readFileSync} from 'node:fs';
import {join} from 'node:path';

// La ausencia requiere correspondencia entre construcciones fuente y objetos EMF.
export function certificarP01P02({elements,relations,refs,diags,verifiedFiles,scopes,caseDir,createSearch}) {
  const inside=(a,b)=>a&&b&&a.desplazamiento<=b.desplazamiento&&b.desplazamiento+b.longitud<=a.desplazamiento+a.longitud;
  const refMap=new Map(refs.map(r=>[r.id,r]));
  return elements.filter(e=>e.metatipo==='PartDefinition').flatMap(owner=>{
    const scope=scopes.find(s=>s.objeto_id===owner.id);
    const source=owner.posicion?readFileSync(join(caseDir,owner.archivo),'utf8').slice(owner.posicion.desplazamiento,owner.posicion.desplazamiento+owner.posicion.longitud):'';
    return ['atributos_propios','conexiones'].map(form=>{
      const candidates=form==='atributos_propios'?elements.filter(e=>e.metatipo==='AttributeUsage'&&e.propietario_id===owner.id):relations.filter(r=>r.clase==='conexion'&&r.propietario_id===owner.id);
      const blocks=[];
      if(!scope||!owner.posicion||!verifiedFiles.includes(owner.archivo)) blocks.push({causa:'forma_no_certificada',id:null,detalle:'Fuente o propietario no acreditado'});
      const keyword=form==='atributos_propios'?'attribute':'connection';
      const offsets=[...source.matchAll(new RegExp(`\\b${keyword}\\b`,'gu'))].map(m=>owner.posicion.desplazamiento+m.index);
      if(offsets.length!==candidates.length||!offsets.every(o=>candidates.some(c=>c.posicion?.desplazamiento===o))) blocks.push({causa:'forma_no_certificada',id:null,detalle:`${keyword} escritos ${offsets.length}; miembros propios interpretados ${candidates.length}`});
      const relevant=diags.filter(d=>{
        if(d.origen!=='analizador'||d.severidad!=='error') return false;
        if(d.archivo&&d.archivo!==owner.archivo) return false;
        if(d.posicion&&!inside(owner.posicion,d.posicion)) return false;
        const impact=d.afectaciones.length===1&&d.afectaciones[0].certeza==='directa'?d.afectaciones[0]:null;
        if(impact?.clase==='referencia'&&refMap.get(impact.id)?.clase==='tipo_escrito') return false;
        if(impact?.clase==='elemento'&&d.codigo?.startsWith('validate')) return false;
        return true;
      });
      for(const d of relevant) blocks.push({causa:'diagnostico',id:d.id,detalle:'Error que puede ocultar un miembro propio'});
      if(form==='conexiones') for(const r of candidates) {
        const ends=['origen','destino'].map(role=>r.extremos.find(e=>e.rol===role));
        if(r.integridad!=='completa'||ends.some(e=>!e?.destino_id||refMap.get(e.referencia_id)?.estado!=='resuelta_modelo'||refMap.get(e.referencia_id)?.destino_id!==e.destino_id)) blocks.push({causa:'atribucion_indeterminada',id:r.id,detalle:'Conexión parcial o extremo no resuelto'});
      }
      const result=createSearch(`b:${form}:${owner.id}`,form,scope?.id??owner.ambito_id,verifiedFiles.includes(owner.archivo)?[owner.archivo]:[],[],candidates.map(c=>c.id),relevant.map(d=>d.id),blocks,scope?[scope.id]:[]);
      result.metodo='emf_propietario_fuente_0.5.0'; return result;
    });
  });
}
