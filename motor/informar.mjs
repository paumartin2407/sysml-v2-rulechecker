import { informarT01T03 } from './informar-t01-t03.mjs';
import {evaluarE04} from './e04.mjs';
import {evaluarE05} from './evaluar-e05.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {rolesPorClase} from './certificar-extremos.mjs';

const dir=resolve(process.argv[2] ?? '');
const model=JSON.parse(readFileSync(join(dir,'modelo-adaptado.json')));
const profile=JSON.parse(readFileSync(join(dir,'perfil.json')));
const stopped=model.importacion.estado==='sin_contenido';
const rules=['E01','E02','E03','E04','E05','T01','T02','T03','P01','P02'];
const supported=['E01','E02','E03','E04','E05','T01','T02','T03','P01','P02'];
for(const rule of rules) if(!stopped && profile.reglas_activas[rule] && !supported.includes(rule)) throw new Error(`Regla aún no implementada: ${rule}`);
if(!stopped && profile.politicas.P02.length) throw new Error('P02 con política aún no implementada');
const contexts=[], results=[], findings=[];
const elements=new Map(model.elementos.map(e=>[e.id,e]));
const relations=new Map(model.relaciones.map(r=>[r.id,r]));
const refs=new Map(model.referencias.map(r=>[r.id,r]));
const diagnostics=new Map(model.diagnosticos.map(d=>[d.id,d]));
const attrSearch=new Map(model.busquedas.filter(b=>b.forma==='atributos_propios').map(b=>[b.ambito_id,b]));
const verifyByRequirement=new Map(model.elementos.filter(e=>e.metatipo==='RequirementUsage').map(e=>
  [e.id,model.busquedas.find(b=>b.id===`b:verify:req:${e.id}`)]));
const context=(source,clase)=>{
  const id=`c:${source.id}`;
  if(!contexts.some(c=>c.id===id)) contexts.push({id,clase,id_local:clase==='politica'?null:source.id,id_persistente:null,
    tipo:source.metatipo ?? source.clase,nombre:source.nombre ?? null,nombre_cualificado:source.nombre_cualificado ?? null,
    archivo:source.archivo,posicion:source.posicion,relaciones_ids:clase==='elemento' ? model.relaciones.filter(r=>r.extremos.some(x=>x.destino_id===source.id)).map(r=>r.id):[]});
  return id;
};
const evidence=(elems=[],rels=[],referenceIds=[],searchIds=[],diagIds=[],parameters={},values={})=>({
  elementos_ids:elems,relaciones_ids:rels,referencias_ids:referenceIds,busquedas_ids:searchIds,diagnosticos_ids:diagIds,parametros:parameters,valores:values});
const add=(rule,source,sourceClass,state,reason,ev,searches=[],diagIds=[],blocks=[],suffix='')=>{
  const ctx=context(source,sourceClass), id=`res:${rule}:${source.id}${suffix}`;
  const coverageState=state==='no_aplicable'?'no_requerida':state==='no_evaluable'?'insuficiente':'suficiente';
  const result={id,regla:rule,version_regla:'1.0.0',contexto_id:ctx,estado:state,
    motivo:reason?{codigo:reason[0],descripcion:reason[1]}:null,evidencia:ev,
    cobertura:{estado:coverageState,busquedas_ids:searches,diagnosticos_ids:diagIds,bloqueos:blocks}};
  results.push(result);
  if(state==='incumple'||state==='no_evaluable') findings.push({id:`hallazgo:${id}`,resultado_id:id,diagnostico_id:null,
    regla:rule,version_regla:'1.0.0',categoria:rule.startsWith('T')?'trazabilidad':rule.startsWith('P')?'propiedades':'estructura',
    contexto_id:ctx,severidad:state==='no_evaluable'?'informacion':['E01','E02','E03','E04','E05'].includes(rule)?'error':'advertencia',mensaje:reason[1],
    condiciones_aplicacion:`Regla ${rule} seleccionada y contexto incluido en su política`,evidencia:ev,
    archivo:source.archivo,posicion:source.posicion,defecto_origen_id:['E01','E05'].includes(rule)&&state==='incumple'?source.id:null});
};
if(!stopped && profile.reglas_activas.E01) for(const ref of model.referencias.filter(r=>['extremo','tipo_escrito'].includes(r.clase)&&relations.get(r.origen_id)?.clase!=='conexion')){
  const search=model.busquedas.find(b=>b.forma==='resolucion_referencia'&&b.id===`b:resolver:${ref.id}`);
  if(!search) throw new Error(`Sin certificado E01 para ${ref.id}`);
  const found=(ref.estado==='resuelta_modelo'||ref.estado==='resuelta_biblioteca')&&search.estado==='exhaustiva';
  const bad=ref.causa==='destino_invalido_demostrado'&&search.estado==='exhaustiva';
  const related=ref.diagnosticos_ids;
  const blocks=found||bad?[]:search.bloqueos;
  const why=found?null:bad?['destino_invalido','La referencia no tiene destino visible en el ámbito certificado']:
    [ref.causa==='dependencia_ausente'?'dependencia_ausente':'enlace_indeterminado',
    ref.causa==='dependencia_ausente'?'Falta una dependencia que puede aportar el destino':'No hay un destino único acreditado'];
  add('E01',ref,'referencia',found?'cumple':bad?'incumple':'no_evaluable',why,
    evidence([],[],[ref.id],[search.id],related,{clase:ref.clase,texto_escrito:ref.texto_escrito},
      {estado:ref.estado,candidatos_visibles:search.candidatos,candidatos_biblioteca:search.candidatos_biblioteca??[]}),[search.id],related,blocks);
}
if(!stopped && profile.reglas_activas.E04) evaluarE04({model,add,evidence});
if(!stopped && profile.reglas_activas.E05) evaluarE05({model,add,evidence,dir});
for(const rule of ['T01','T03']) if(!stopped && profile.reglas_activas[rule]) informarT01T03({rule,model,profile,elements,refs,relations,add,evidence});
if(!stopped) for(const relation of model.relaciones){
  const spec=rolesPorClase[relation.clase]; if(!spec)continue;
  const roleNames=Object.keys(spec), roleData=roleNames.map(role=>{
    const end=relation.extremos.find(x=>x.rol===role), ref=refs.get(end?.referencia_id);
    const present=role==='caso_verificacion'?!!end?.destino_id:!!ref?.texto_escrito;
    return {rol:role,presente:present,referencia_id:end?.referencia_id??null,destino_id:end?.destino_id??null,metatipo:elements.get(end?.destino_id)?.metatipo??null};
  });
  const search=model.busquedas.find(b=>b.id===`b:e02:${relation.id}`);
  const localDiagIds=model.diagnosticos.filter(d=>d.archivo===relation.archivo&&d.posicion&&relation.posicion&&
    d.posicion.desplazamiento>=relation.posicion.desplazamiento&&d.posicion.desplazamiento<=relation.posicion.desplazamiento+relation.posicion.longitud).map(d=>d.id);
  if(profile.reglas_activas.E02){
    if(!search)throw new Error(`Sin certificado E02 para ${relation.id}`);
    const missing=roleData.filter(x=>!x.presente),state=search.estado!=='exhaustiva'?'no_evaluable':missing.length?'incumple':'cumple';
    const reason=state==='cumple'?null:state==='incumple'?['extremo_ausente','Falta un rol obligatorio de la relación']:
      ['relacion_parcial','No se puede determinar la integridad de la relación'];
    add('E02',relation,'relacion',state,reason,evidence(roleData.map(x=>x.destino_id).filter(Boolean),[relation.id],roleData.map(x=>x.referencia_id).filter(Boolean),[search.id],localDiagIds,{},
      {integridad:relation.integridad,roles:roleData}),[search.id],search.diagnosticos_relevantes,state==='no_evaluable'?search.bloqueos:[]);
  }
  let relationContextUsed=false;
  if(profile.reglas_activas.E03) for(const role of roleData){
    const check=model.busquedas.find(b=>b.id===`b:e03:${relation.id}:${role.rol}`);
    if(!check)throw new Error(`Sin certificado E03 para ${relation.id}/${role.rol}`);
    const state=!role.presente&&search.estado==='exhaustiva'?'no_aplicable':check.estado!=='exhaustiva'?'no_evaluable':role.metatipo===spec[role.rol]?'cumple':'incumple';
    const reason=state==='cumple'?null:state==='incumple'?['categoria_incorrecta','El metatipo semántico del extremo no coincide con la categoría permitida']:
      state==='no_aplicable'?['extremo_ausente','No hay extremo al que aplicar la tabla de categorías']:
      ['extremo_indeterminado','No se puede acreditar el destino y su categoría'];
    const roleRef=refs.get(role.referencia_id),source=roleRef??relation;
    if(!roleRef&&relationContextUsed)continue;
    if(!roleRef)relationContextUsed=true;
    const groupedSearches=!roleRef&&role.rol!=='caso_verificacion'?roleData.filter(x=>!x.referencia_id&&x.rol!=='caso_verificacion').map(x=>model.busquedas.find(b=>b.id===`b:e03:${relation.id}:${x.rol}`)).filter(Boolean):[check];
    const groupedIds=groupedSearches.map(x=>x.id),groupedDiags=[...new Set(groupedSearches.flatMap(x=>x.diagnosticos_relevantes))];
    const groupedBlocks=groupedSearches.flatMap(x=>x.bloqueos);
    add('E03',source,roleRef?'referencia':'relacion',state,reason,evidence(role.destino_id?[role.destino_id]:[],[relation.id],role.referencia_id?[role.referencia_id]:[],groupedIds,localDiagIds,{},
      {rol:role.rol,metatipo_permitido:spec[role.rol],metatipo_observado:role.metatipo,
       roles_sin_referencia:roleRef?[]:roleData.filter(x=>!x.referencia_id&&x.rol!=='caso_verificacion').map(x=>x.rol)}),groupedIds,groupedDiags,state==='no_evaluable'?groupedBlocks:[],`:${role.rol}`);
  }
}
if(!stopped && profile.reglas_activas.T02){
  const policyNames=new Set(profile.politicas.T02);
  for(const [index,name] of profile.politicas.T02.entries()){
    const matches=model.elementos.filter(e=>e.metatipo==='RequirementUsage'&&e.nombre_cualificado===name);
    if(matches.length!==1){
      const source={id:`politica:T02:${index}`,clase:'politica',nombre:name,nombre_cualificado:name,archivo:null,posicion:null};
      const absent=matches.length===0;
      const detail=absent?`La política T02 no identifica un requisito: ${name}`:
        `La política T02 identifica ${matches.length} requisitos: ${name}`;
      add('T02',source,'politica','no_evaluable',
        [absent?'requisito_politica_ausente':'requisito_politica_ambiguo',detail],
        evidence(matches.map(e=>e.id),[],[],[],[],{requisito_sujeto:name},
          {candidatos_requisito:matches.map(e=>e.id)}),[],[],
        [{causa:'atribucion_indeterminada',id:null,detalle:detail}]);
      continue;
    }
    const req=matches[0],search=verifyByRequirement.get(req.id);
    if(!search) throw new Error(`Sin certificado T02 para ${req.id}`);
    const linked=model.relaciones.filter(r=>{
      if(r.clase!=='verificacion'||r.integridad!=='completa') return false;
      const reqEnd=r.extremos.find(end=>end.rol==='requisito');
      const caseEnd=r.extremos.find(end=>end.rol==='caso_verificacion');
      const ref=refs.get(reqEnd?.referencia_id);
      return reqEnd?.destino_id===req.id&&ref?.estado==='resuelta_modelo'&&ref.destino_id===req.id&&
        ref.texto_escrito!==null&&r.posicion!==null&&
        elements.get(caseEnd?.destino_id)?.metatipo==='VerificationCaseUsage';
    });
    const state=linked.length?'cumple':search.estado==='exhaustiva'?'incumple':'no_evaluable';
    const candidateRelations=state==='no_evaluable'?search.candidatos.map(id=>relations.get(id)).filter(Boolean):[];
    const observed=state==='cumple'?linked:candidateRelations;
    const relatedRefs=[...new Set(observed.flatMap(r=>r.extremos.map(end=>end.referencia_id).filter(Boolean)))];
    const relatedElements=[...new Set([req.id,...linked.flatMap(r=>r.extremos.filter(end=>end.rol==='caso_verificacion').map(end=>end.destino_id))])];
    const firstBlock=search.bloqueos[0];
    const reason=state==='cumple'?null:state==='incumple'?
      ['sin_verificacion_explicita','No se encontró una verificación explícita en el ámbito certificado']:
      firstBlock?.causa==='archivo_ausente'?['archivo_esperado_ausente','Falta un archivo que puede contener el vínculo']:
      firstBlock?.causa==='importacion_pendiente'?['dependencia_incompleta','Una dependencia puede afectar al vínculo']:
      ['vinculo_indeterminado','Un error o una referencia pendiente puede afectar al vínculo'];
    const searchIds=state==='cumple'?[]:[search.id];
    const diagIds=state==='cumple'?[]:search.diagnosticos_relevantes;
    add('T02',req,'elemento',state,reason,
      evidence(relatedElements,observed.map(r=>r.id),relatedRefs,searchIds,diagIds,
        {requisito_sujeto:name},{vinculos_resueltos_observados:linked.length,
          extremos_resueltos:linked.flatMap(r=>r.extremos.map(end=>({relacion_id:r.id,rol:end.rol,destino_id:end.destino_id,referencia_id:end.referencia_id}))),
          candidatos_examinados:search.candidatos}),searchIds,diagIds,state==='no_evaluable'?search.bloqueos:[]);
  }
  for(const req of model.elementos.filter(e=>e.metatipo==='RequirementUsage'&&!policyNames.has(e.nombre_cualificado))){
    add('T02',req,'elemento','no_aplicable',['fuera_politica','El requisito no figura en la política T02'],
      evidence([req.id],[],[],[],[],{requisitos_sujetos:profile.politicas.T02},{}));
  }
}
if(!stopped && profile.reglas_activas.P01) for(const policy of profile.politicas.P01){
  const matches=model.elementos.filter(e=>e.metatipo==='PartDefinition'&&e.nombre_cualificado===policy.definicion);
  if(matches.length!==1) throw new Error(`Política P01 sin definición única: ${policy.definicion}`);
  const owner=matches[0], search=attrSearch.get(`a:${owner.id.slice(2)}`);
  if(!search) throw new Error(`Sin búsqueda de atributos para ${owner.id}`);
  const observed=search.candidatos.map(id=>elements.get(id)).filter(Boolean);
  const missing=policy.atributos.filter(name=>!observed.some(e=>e.nombre===name));
  const state=search.estado!=='exhaustiva'?'no_evaluable':missing.length?'incumple':'cumple';
  const why=state==='cumple'?null:state==='incumple'?['atributo_ausente',`Faltan atributos propios: ${missing.join(', ')}`]:
    ['atributos_indeterminados','No se puede cerrar la búsqueda de atributos propios'];
  add('P01',owner,'elemento',state,why,evidence([owner.id,...observed.map(e=>e.id)],[],[],[search.id],search.diagnosticos_relevantes,
    {atributos_requeridos:policy.atributos},{atributos_observados:observed.map(e=>e.nombre)}),[search.id],search.diagnosticos_relevantes,
    state==='no_evaluable'?search.bloqueos:[]);
}
if(!stopped && profile.reglas_activas.P02) for(const owner of model.elementos.filter(e=>e.metatipo==='PartDefinition')){
  add('P02',owner,'elemento','no_aplicable',['sin_politica','La definición no está sujeta a P02'],
    evidence([owner.id],[],[],[],[],{componentes_sujetos:[]},{}));
}
const states=['cumple','incumple','no_evaluable','no_aplicable'];
const count=arr=>Object.fromEntries(states.map(s=>[s,arr.filter(r=>r.estado===s).length]));
const now=new Date().toISOString().replace(/\.\d{3}Z$/,'Z');
const notSelected=rules.filter(r=>!profile.reglas_activas[r]);
const report={version_esquema:'1.0.0',procedencia:'ejecucion',ejecucion:{id:`run:${model.revision.id.slice(7,19)}`,inicio_utc:now,fin_utc:now,estado:stopped?'detenida':'finalizada',
  revision_id:model.revision.id,manifiesto_sha256:model.revision.manifiesto_sha256,versiones:{analizador:'piloto-sysml-v2/2026-08/0.62.0',
    jar_sha256:model.herramientas.jar_sha256,biblioteca_sha256:model.herramientas.biblioteca_sha256,adaptador:model.herramientas.version_adaptador,
    motor:'0.5.0',catalogo:'1.0.0'}},configuracion_efectiva:profile,contextos:contexts,resultados:results,
  reglas_no_seleccionadas:notSelected,hallazgos:findings,
  diagnosticos_entrada:model.diagnosticos.map(d=>({id:d.id,origen:d.origen,codigo:d.codigo,clase:d.clase,severidad:d.severidad,mensaje:d.mensaje,
    archivo:d.archivo,posicion:d.posicion,afectaciones_ids:d.afectaciones.map(x=>x.id)})),fallos:[],
  cobertura:{estado:stopped?'sin_contenido':model.busquedas.some(b=>b.estado!=='exhaustiva')?'parcial':'completa',archivos:model.revision.archivos,
    busquedas:model.busquedas.map(b=>({id:b.id,forma:b.forma,ambito_id:b.ambito_id,estado:b.estado,bloqueos:b.bloqueos})),
    fragmentos:model.fragmentos.map(f=>({archivo:f.archivo,posicion:f.posicion,clase:f.clase,descripcion:f.descripcion})),
    limites:stopped?['El analizador no entregó elementos utilizables para evaluar reglas']:
      ['Subconjunto certificado: paquete raíz, importación de espacio de nombres simple, verify explícito, atributo propio']},
  resumen:{estados:count(results),hallazgos:findings.length,fallos:0,reglas_no_seleccionadas:notSelected.length,
    por_regla:rules.map(regla=>({regla,estados:count(results.filter(r=>r.regla===regla))}))}};
writeFileSync(join(dir,'informe.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({resultados:results.map(r=>[r.regla,r.estado]),hallazgos:findings.length}));
