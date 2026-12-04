import {readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
const root=resolve(process.argv[2]??'');
const load=name=>({model:JSON.parse(readFileSync(join(root,name,'modelo-adaptado.json'))),
  raw:JSON.parse(readFileSync(join(root,name,'extraccion-piloto.json'))),
  report:JSON.parse(readFileSync(join(root,name,'informe.json')))});
const expect=(condition,message)=>{if(!condition)throw new Error(message);};
const results=data=>data.report.resultados.filter(r=>r.regla==='E01').map(result=>{
  const ctx=data.report.contextos.find(c=>c.id===result.contexto_id);
  const ref=data.model.referencias.find(r=>r.id===ctx?.id_local);
  const search=data.model.busquedas.find(b=>b.id===`b:resolver:${ref?.id}`);
  return {result,ref,search};
});
const pick=(data,{name,kind,role,origin})=>results(data).find(x=>x.ref.texto_escrito===name&&x.ref.clase===kind&&
  (role===undefined||x.ref.rol===role)&&(origin===undefined||data.model.elementos.find(e=>e.id===x.ref.origen_id)?.nombre===origin));
const check=(caseName,selector,state,cause=null)=>{
  const hit=pick(load(caseName),selector);
  expect(hit?.result.estado===state && hit.ref.causa===cause,`${caseName}: ${JSON.stringify(selector)} no es ${state}/${cause}`);
  expect(hit.result.evidencia.referencias_ids.includes(hit.ref.id)&&hit.result.evidencia.busquedas_ids.includes(hit.search.id),
    `${caseName}: falta evidencia de origen`);
  if(state==='incumple')expect(hit.search.estado==='exhaustiva'&&hit.search.candidatos.length===0&&
    (hit.search.candidatos_biblioteca??[]).length===0&&hit.ref.diagnosticos_ids.length===1,
    `${caseName}: incumplimiento sin cierre o diagnóstico directo`);
  if(state==='no_evaluable')expect(hit.search.estado!=='exhaustiva'&&hit.result.cobertura.bloqueos.length,
    `${caseName}: no evaluable sin bloqueo`);
  return hit;
};
const base=load('base');
expect(results(base).length===8&&results(base).every(x=>x.result.estado==='cumple'),'Base: ocho referencias E01 válidas');
expect(base.model.elementos.find(e=>e.nombre==='bateria')?.tipo_escrito_referencia_id===null,'Se inventó un tipo escrito para batería');
const real=pick(base,{name:'Real',kind:'tipo_escrito',origin:'masa'});
expect(real?.ref.estado==='resuelta_biblioteca'&&real.ref.destino_biblioteca==='ScalarValues::Real'&&
  real.search.candidatos_biblioteca?.includes('ScalarValues::Real'),'Real no acreditado en biblioteca');
expect(pick(base,{name:'Motor',kind:'tipo_escrito',origin:'motor'})?.ref.estado==='resuelta_modelo',
  'Tipo Motor entre archivos no resuelto');
expect(results(load('nombres_cualificados')).every(x=>x.result.estado==='cumple'),'Nombres cualificados válidos');
const qualifiedLibrary=check('tipo_biblioteca_cualificado',
  {name:'ScalarValues::Real',kind:'tipo_escrito',origin:'masa'},'cumple');
expect(qualifiedLibrary.ref.destino_biblioteca==='ScalarValues::Real','Tipo cualificado de biblioteca sin procedencia');
check('tipo_cualificado_invalido',{name:'TiposDron::MotorInexistente',kind:'tipo_escrito',origin:'motor'},
  'incumple','destino_invalido_demostrado');
check('requisito_invalido',{name:'inexistente',kind:'extremo',role:'requisito'},'incumple','destino_invalido_demostrado');
check('componente_invalido',{name:'fantasma',kind:'extremo',role:'componente'},'incumple','destino_invalido_demostrado');
check('tipo_part_invalido',{name:'MotorInexistente',kind:'tipo_escrito',origin:'motor'},'incumple','destino_invalido_demostrado');
check('tipo_atributo_invalido',{name:'TipoInexistente',kind:'tipo_escrito',origin:'masa'},'incumple','destino_invalido_demostrado');
check('tipos_ausentes',{name:'Motor',kind:'tipo_escrito',origin:'motor'},'no_evaluable','dependencia_ausente');
expect(results(load('tipos_ausentes')).filter(x=>x.ref.clase==='extremo').every(x=>x.result.estado==='cumple'),
  'La dependencia privada ausente bloqueó referencias independientes');
check('requisitos_ausentes',{name:'autonomia',kind:'extremo',role:'requisito'},'no_evaluable','dependencia_ausente');
check('arquitectura_ausente',{name:'dron',kind:'extremo',role:'componente'},'no_evaluable','dependencia_ausente');
check('atributo_modelo',{name:'Energia',kind:'tipo_escrito',origin:'masa'},'cumple');
check('atributo_modelo_ausente',{name:'Energia',kind:'tipo_escrito',origin:'masa'},'no_evaluable','dependencia_ausente');
for(const name of ['Motor','Control']) {
  const hit=check('tipos_multiples',{name,kind:'tipo_escrito',origin:'motor'},'no_evaluable','indeterminada');
  expect(hit.search.bloqueos.some(b=>b.detalle.includes('Varios tipos escritos')),
    'Tipado múltiple sin límite explícito');
}
for(const [caseName,selector] of [
  ['requisito_ambiguo',{name:'autonomia',kind:'extremo',role:'requisito'}],
  ['componente_ambiguo',{name:'dron',kind:'extremo',role:'componente'}],
  ['tipo_ambiguo',{name:'Motor',kind:'tipo_escrito',origin:'motor'}]]){
  const hit=check(caseName,selector,'no_evaluable','indeterminada');
  expect(hit.ref.estado==='ambigua'&&hit.search.candidatos.length===2,`${caseName}: elección arbitraria del piloto aceptada`);
}
console.log('E01 completo: extremos satisfy/verify, tipos part/attribute, biblioteca, defectos y cobertura comprobados');
