import {readFileSync} from 'node:fs';
import {join} from 'node:path';

// Solo se interpretan las dos formas acreditadas por el piloto: conexión
// binaria explícita y declaración sin extremos. Todo lo demás queda parcial.
export function normalizarConexiones({raw,caseDir,scopeForOwner}) {
  const relations=[], refs=[], elements=new Set(raw.elementos.map(e=>e.id));
  const ident='[A-Za-z_][A-Za-z_0-9]*(?:::[A-Za-z_][A-Za-z_0-9]*)*';
  const binary=new RegExp(`\\bconnection(?:\\s+${ident})?\\s+connect\\s+(${ident})\\s+to\\s+(${ident})\\s*;`,'du');
  const empty=new RegExp(`\\bconnection(?:\\s+${ident})?\\s*;`,'u');
  for(const r of raw.relaciones.filter(x=>x.tipo==='conexion')) {
    const source=readFileSync(join(caseDir,r.archivo),'utf8');
    const p=r.posicion?.desplazamiento!=null?r.posicion:null;
    const body=p?source.slice(p.desplazamiento,p.desplazamiento+p.longitud):'';
    const match=binary.exec(body), noEnds=empty.test(body);
    const syntax=raw.diagnosticos.some(d=>d.archivo===r.archivo&&d.severidad==='ERROR'&&d.codigo?.endsWith('.Syntax')&&
      (!d.posicion||d.posicion.desplazamiento==null||!p||d.posicion.desplazamiento>=p.desplazamiento&&d.posicion.desplazamiento<=p.desplazamiento+p.longitud));
    const complete=!!p&&!syntax&&(!!match||noEnds);
    const ends=[];
    for(const [index,role] of ['origen','destino'].entries()) {
      const written=match?.[index+1]??null, rawRef=raw.referencias.find(x=>x.relacion===r.id&&x.rol===role);
      let ref=null;
      if(written) {
        const offset=p.desplazamiento+match.indices[index+1][0], before=source.slice(0,offset), last=before.lastIndexOf('\n');
        const destination=rawRef?.destino&&elements.has(rawRef.destino)?`e:${rawRef.destino}`:null;
        ref={id:`ref:${r.id}:${role}`,clase:'extremo',origen_clase:'relacion',origen_id:`r:${r.id}`,rol:role,texto_escrito:written,
          estado:destination?'resuelta_modelo':'no_resuelta',destino_id:destination,destino_biblioteca:null,causa:destination?null:'indeterminada',archivo:r.archivo,
          posicion:{linea:before.split('\n').length,columna:offset-last,desplazamiento:offset,longitud:written.length},diagnosticos_ids:[]};
        refs.push(ref);
      }
      if(ref)ends.push({rol:role,referencia_id:ref.id,destino_id:ref.destino_id});
    }
    relations.push({id:`r:${r.id}`,clase:'conexion',metatipo:r.metatipo,nombre:r.nombre,propietario_id:r.dueno_id?`e:${r.dueno_id}`:null,
      ambito_id:scopeForOwner(r.dueno_id,r.archivo),archivo:r.archivo,posicion:p,integridad:complete?'completa':'parcial',extremos:ends});
  }
  return {relations,refs};
}
