import {readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
const root=resolve(process.argv[2]??'');
const get=name=>({raw:JSON.parse(readFileSync(join(root,name,'extraccion-piloto.json'))),
  model:JSON.parse(readFileSync(join(root,name,'modelo-adaptado.json'))),
  report:JSON.parse(readFileSync(join(root,name,'informe.json')))});
const check=(condition,message)=>{if(!condition)throw new Error(message);};
const expected={
  'nombre-inexistente':['incumple','destino_invalido_demostrado','exhaustiva',0],
  'dependencia-ausente':['no_evaluable','dependencia_ausente','incompleta',0],
  'no-visible':['incumple','destino_invalido_demostrado','exhaustiva',0],
  'reexportacion-publica':['cumple',null,'exhaustiva',1],
  'reexportacion-privada':['incumple','destino_invalido_demostrado','exhaustiva',0],
  'ambiguo':['no_evaluable','indeterminada','indeterminada',2]
};
for(const [name,[state,cause,coverage,candidates]] of Object.entries(expected)){
  const {raw,model,report}=get(name),ref=model.referencias.find(r=>r.clase==='extremo');
  const search=model.busquedas.find(b=>b.id===`b:resolver:${ref.id}`);
  const result=report.resultados.find(r=>r.regla==='E01');
  check(result?.estado===state && ref.causa===cause && search?.estado===coverage && search.candidatos.length===candidates,
    `${name}: estado, causa, cobertura o candidatos inesperados`);
  check(result.evidencia.busquedas_ids.includes(search.id) && result.evidencia.referencias_ids.includes(ref.id),`${name}: evidencia sin origen`);
  if(state==='incumple')check(result.cobertura.estado==='suficiente' && ref.diagnosticos_ids.length===1,`${name}: defecto sin prueba directa`);
  if(name==='ambiguo')check(raw.relaciones[0].requisito && ref.estado==='ambigua' && model.relaciones[0].integridad==='parcial',
    'La elección arbitraria del piloto se aceptó como destino válido');
  if(name==='dependencia-ausente')check(search.bloqueos.some(b=>b.causa==='archivo_ausente'),
    'La dependencia ausente no bloqueó E01');
}
const independent=get('error-independiente');
const results=independent.report.resultados.filter(r=>r.regla==='E01');
check(JSON.stringify(results.map(r=>r.estado))===JSON.stringify(['cumple','incumple']),
  'El error independiente afectó el enlace válido o no detectó el roto');
check(independent.model.busquedas.filter(b=>b.forma==='resolucion_referencia').every(b=>b.estado==='exhaustiva'),
  'Las búsquedas independientes no conservaron su cierre');
console.log('Siete controles E01: visibilidad, importaciones, ambigüedad, dependencia y error independiente comprobados');
