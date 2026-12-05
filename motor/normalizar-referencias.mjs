import {readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';

const eid=id=>id==null?null:`e:${id}`;
const rid=id=>`r:${id}`;
const pos=p=>p&&Number.isInteger(p.desplazamiento)?p:null;

export function normalizarReferencias({raw,caseDir,elements,scopeForOwner,libraryFiles}){
  const relations=[],refs=[];
  const rawElements=new Map(raw.elementos.map(e=>[e.id,e]));
  const modelElements=new Map(elements.map(e=>[e.id,e]));
  const source=new Map();
  const read=file=>{if(!source.has(file))source.set(file,readFileSync(join(caseDir,file),'utf8'));return source.get(file);};
  const lineColumn=(file,offset,length)=>{
    const before=read(file).slice(0,offset),last=before.lastIndexOf('\n');
    return {linea:before.split('\n').length,columna:offset-last,desplazamiento:offset,longitud:length};
  };
  for(const r of raw.relaciones){
    if(!['verificacion','satisfaccion'].includes(r.tipo))throw new Error(`Relación fuera de E01: ${r.tipo}`);
    const rawRefs=raw.referencias.filter(x=>x.relacion===r.id);
    const body=pos(r.posicion)?read(r.archivo).slice(r.posicion.desplazamiento,r.posicion.desplazamiento+r.posicion.longitud):'';
    const pattern=r.tipo==='verificacion'?/\bverify\s+([A-Za-z_][A-Za-z_0-9]*(?:::[A-Za-z_][A-Za-z_0-9]*)*)\s*;/du:
      /\bsatisfy\s+([A-Za-z_][A-Za-z_0-9]*(?:::[A-Za-z_][A-Za-z_0-9]*)*)\s+by\s+([A-Za-z_][A-Za-z_0-9]*(?:::[A-Za-z_][A-Za-z_0-9]*)*)\s*;/du;
    const match=pattern.exec(body);
    const roleGroup={requisito_verificado:1,requisito:1,componente:2};
    const endRefs=new Map();
    for(const rawRef of rawRefs){
      const role=rawRef.rol==='requisito_verificado'?'requisito':rawRef.rol;
      const index=roleGroup[rawRef.rol],written=match?.[index]??null;
      const position=written&&r.posicion?lineColumn(r.archivo,r.posicion.desplazamiento+match.indices[index][0],written.length):null;
      // El piloto puede devolver un RequirementUsage sintético como destino de
      // un verify roto. El diagnóstico de enlace sobre el token prevalece.
      const linkingError=position&&raw.diagnosticos.some(d=>d.codigo?.endsWith('.Linking')&&d.archivo===r.archivo&&
        d.posicion?.desplazamiento===position.desplazamiento&&d.posicion?.longitud===position.longitud);
      const target=!linkingError&&rawRef.destino!==r.id&&rawElements.has(rawRef.destino)?eid(rawRef.destino):null;
      const status=target?'resuelta_modelo':linkingError?'no_resuelta':rawRef.estado==='no_representada'?'fuera_representacion':'no_resuelta';
      const ref={id:`ref:${r.id}:${role}`,clase:'extremo',origen_clase:'relacion',origen_id:rid(r.id),rol:role,
        texto_escrito:written,estado:status,destino_id:target,destino_biblioteca:null,causa:target?null:'indeterminada',
        archivo:r.archivo,posicion:position,diagnosticos_ids:[]};
      refs.push(ref);endRefs.set(role,ref);
    }
    const ends=r.tipo==='verificacion'?[
      {rol:'caso_verificacion',referencia_id:null,destino_id:eid(r.caso_verificacion)},
      {rol:'requisito',referencia_id:endRefs.get('requisito')?.id??null,destino_id:endRefs.get('requisito')?.destino_id??null}]:[
      {rol:'requisito',referencia_id:endRefs.get('requisito')?.id??null,destino_id:endRefs.get('requisito')?.destino_id??null},
      {rol:'componente',referencia_id:endRefs.get('componente')?.id??null,destino_id:endRefs.get('componente')?.destino_id??null}];
    relations.push({id:rid(r.id),clase:r.tipo,metatipo:r.metatipo,nombre:r.nombre,propietario_id:eid(r.dueno_id),
      ambito_id:scopeForOwner(r.dueno_id,r.archivo),archivo:r.archivo,posicion:pos(r.posicion),
      integridad:match && (r.tipo!=='verificacion'||r.caso_verificacion)?'completa':'parcial',extremos:ends});
  }
  for(const [index,t] of (raw.tipados??[]).entries()){
    const owner=modelElements.get(eid(t.feature_id));
    if(!owner||!['PartUsage','AttributeUsage'].includes(owner.metatipo))continue;
    const written=t.texto_fuente?.trim()??null;
    const matches=raw.elementos.filter(e=>e.archivo===t.tipo_archivo&&e.nombre_cualificado===t.tipo_nombre&&e.tipo===t.tipo_metatipo);
    const modelTarget=matches.length===1?eid(matches[0].id):null;
    const libraryTarget=t.tipo_nombre && t.tipo_archivo && libraryFiles.has(resolve(caseDir,t.tipo_archivo))?t.tipo_nombre:null;
    const state=modelTarget?'resuelta_modelo':libraryTarget?'resuelta_biblioteca':
      t.tipo_proxy||!t.tipo_nombre?'no_resuelta':'fuera_representacion';
    const ref={id:`ref:tipo:${t.feature_id}:${index}`,clase:'tipo_escrito',origen_clase:'elemento',origen_id:owner.id,rol:'tipo',
      texto_escrito:written,estado:state,destino_id:modelTarget,destino_biblioteca:libraryTarget,
      causa:['resuelta_modelo','resuelta_biblioteca'].includes(state)?null:'indeterminada',
      archivo:t.archivo,posicion:pos(t.posicion),diagnosticos_ids:[]};
    // El contrato ofrece un enlace principal por elemento. Conservamos todos los
    // tipados observados; el certificador los deja sin evaluar si hay varios.
    if(owner.tipo_escrito_referencia_id===null)owner.tipo_escrito_referencia_id=ref.id;
    refs.push(ref);
  }
  return {relations,refs};
}
