import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compararEjecuciones } from './comparar.mjs';
import { renderInformeHtml } from './exportar.mjs';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const read=path=>JSON.parse(readFileSync(join(root,path),'utf8'));
const clone=value=>structuredClone(value);
const baseReport=read('contratos/ejemplos/atribucion-completa/informe-completo.json');
const baseModel=read('contratos/ejemplos/atribucion-completa/modelo-adaptado.json');
const partialReport=read('contratos/ejemplos/atribucion-parcial/informe-parcial.json');
const partialModel=read('contratos/ejemplos/atribucion-parcial/modelo-adaptado.json');
const failedReport=read('contratos/ejemplos/atribucion-completa/informe-fallido.json');
const wrap=(id,informe=baseReport,modelo=baseModel)=>({id_ejecucion:id,informe,modelo});
const compare=(old,newer)=>compararEjecuciones(wrap('anterior',old.informe,old.modelo),wrap('actual',newer.informe,newer.modelo));
const base={informe:baseReport,modelo:baseModel};
const entry=report=>report.correspondencias.find(item=>item.regla==='T02'&&
  (item.hallazgos_anterior_ids.includes('hallazgo:res:T02:pendiente')||
   item.hallazgos_actual_ids.includes('hallazgo:res:T02:pendiente')));
const pending=report=>report.resultados.find(item=>item.id==='res:T02:pendiente');

const same=compare(base,base);
assert.equal(same.anterior_id,'anterior');
assert.equal(same.actual_id,'actual');
assert.equal(same.correspondencias.length,1);
assert.equal(entry(same).clase,'persistente');
assert.deepEqual(entry(same).hallazgos_anterior_ids,['hallazgo:res:T02:pendiente']);
assert.deepEqual(entry(same).hallazgos_actual_ids,['hallazgo:res:T02:pendiente']);

const moved=clone(base);
moved.informe.contextos.find(item=>item.id==='c:pendiente').posicion={linea:9,columna:2,desplazamiento:78,longitud:20};
moved.informe.contextos.find(item=>item.id==='c:pendiente').id_local='e:desplazado';
assert.equal(entry(compare(base,moved)).clase,'persistente');
console.log('Correspondencia estable: hallazgo persistente pese a desplazar el texto e ID local');

const resolved=clone(base);
pending(resolved.informe).estado='cumple';
pending(resolved.informe).motivo=null;
resolved.informe.hallazgos=[];
assert.equal(entry(compare(base,resolved)).clase,'resuelto');
assert.equal(entry(compare(resolved,base)).clase,'nuevo');
console.log('Transiciones concluyentes: incumple a cumple resuelto; cumple a incumple nuevo');

const renamed=clone(base);
renamed.informe.contextos.find(item=>item.id==='c:pendiente').nombre_cualificado='Dron::otroRequisito';
renamed.modelo.elementos.find(item=>item.id==='e:pendiente').nombre_cualificado='Dron::otroRequisito';
assert.ok(compare(base,renamed).correspondencias.every(item=>item.clase==='indeterminada'));
const withStableId=clone(base);
const withStableIdRenamed=clone(renamed);
withStableId.informe.contextos.find(item=>item.id==='c:pendiente').id_persistente='persistente:requisito-1';
withStableIdRenamed.informe.contextos.find(item=>item.id==='c:pendiente').id_persistente='persistente:requisito-1';
assert.equal(entry(compare(withStableId,withStableIdRenamed)).clase,'persistente');
console.log('Renombrado: identidad textual indeterminada; ID persistente permite correspondencia');

const ambiguous=clone(base);
ambiguous.informe.contextos.push({...clone(ambiguous.informe.contextos.find(item=>item.id==='c:pendiente')),
  id:'c:duplicado',id_local:'e:duplicado'});
ambiguous.modelo.elementos.push({...clone(ambiguous.modelo.elementos.find(item=>item.id==='e:pendiente')),
  id:'e:duplicado'});
assert.ok(compare(base,ambiguous).correspondencias.every(item=>item.clase==='indeterminada'));

const beforeAddition=clone(base),afterAddition=clone(base);
for(const report of [beforeAddition.informe,afterAddition.informe]){
  report.configuracion_efectiva.reglas_activas.E04=true;
  for(const context of report.contextos.filter(item=>item.tipo==='RequirementUsage'))
    context.id_persistente=`persistente:${context.nombre_cualificado}`;
}
afterAddition.informe.contextos.push({...clone(afterAddition.informe.contextos.find(item=>item.id==='c:pendiente')),
  id:'c:nuevo',id_local:'e:nuevo',nombre:'nuevo',nombre_cualificado:'Dron::nuevo',id_persistente:'persistente:nuevo'});
afterAddition.modelo.elementos.push({...clone(afterAddition.modelo.elementos.find(item=>item.id==='e:pendiente')),
  id:'e:nuevo',nombre:'nuevo',nombre_cualificado:'Dron::nuevo'});
afterAddition.informe.resultados.push({...clone(pending(afterAddition.informe)),id:'res:E04:nuevo',regla:'E04',
  contexto_id:'c:nuevo'});
afterAddition.informe.hallazgos.push({...clone(afterAddition.informe.hallazgos[0]),id:'hallazgo:res:E04:nuevo',
  resultado_id:'res:E04:nuevo',regla:'E04',contexto_id:'c:nuevo'});
assert.equal(compare(beforeAddition,afterAddition).correspondencias.find(item=>item.regla==='E04').clase,'nuevo');
afterAddition.informe.contextos.find(item=>item.id==='c:nuevo').id_persistente=null;
assert.equal(compare(beforeAddition,afterAddition).correspondencias.find(item=>item.regla==='E04').clase,'indeterminada');
console.log('Incorporación: ID persistente nuevo acreditado; sin ese ID queda indeterminada');

const changedPolicy=clone(base);
pending(changedPolicy.informe).evidencia.parametros.requisito_sujeto='Dron::otro';
assert.equal(entry(compare(base,changedPolicy)).motivo,'politica_relevante_distinta');
const inactive=clone(base);
inactive.informe.configuracion_efectiva.reglas_activas.T02=false;
assert.equal(entry(compare(base,inactive)).motivo,'regla_no_seleccionada');

const partial=compare(base,{informe:partialReport,modelo:partialModel});
assert.ok(partial.correspondencias.some(item=>item.regla==='T02'&&item.clase==='indeterminada'));
const failed=compare(base,{informe:failedReport,modelo:baseModel});
assert.equal(entry(failed).clase,'indeterminada');
const changedVersion=clone(base);
changedVersion.informe.ejecucion.versiones.motor='otra-version';
assert.equal(entry(compare(base,changedVersion)).motivo,'versiones_de_herramientas_distintas');
console.log('Límites: ambigüedad, política, regla desactivada, cobertura, fallo y versión no acreditan reparación');

for(const [name,report,model] of [['completo',baseReport,baseModel],
  ['parcial',partialReport,partialModel],['fallido',failedReport,baseModel]]){
  const html=renderInformeHtml(wrap(name,report,model));
  assert.match(html,/^<!doctype html>/u);
  for(const heading of ['Ejecución y revisión','Resumen','Resultados de comprobación','Hallazgos',
    'Diagnósticos de entrada','Fallos internos','Cobertura y límites']) assert.ok(html.includes(heading),`${name}: falta ${heading}`);
  assert.ok(html.includes(report.ejecucion.revision_id));
  assert.ok(html.includes(report.cobertura.estado));
  assert.ok(html.includes(report.configuracion_efectiva.nombre));
  for(const result of report.resultados) assert.ok(html.includes(result.regla)&&html.includes(result.estado));
  if(name==='fallido') assert.ok(html.includes('EVALUACION_INTERRUMPIDA'));
  if(name==='parcial') assert.ok(html.includes('no_evaluable'));
  if(name==='fallido') assert.ok(html.includes('Sin hallazgos'));
}
const hostile=clone(failedReport);
hostile.fallos[0].mensaje='<script>alert(1)</script>';
const safeHtml=renderInformeHtml(wrap('seguro',hostile,baseModel));
assert.ok(safeHtml.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
assert.ok(!safeHtml.includes('<script>alert(1)</script>'));
console.log('Exportación: informes completo, parcial y fallido conservan bloques y escapan contenido del modelo');
