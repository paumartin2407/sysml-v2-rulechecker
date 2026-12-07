import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderResultado } from './vistas-resultado.mjs';
import { coincideHallazgo, revisionVisibleDifiere } from './resultados.js';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const id='12345678-1234-1234-1234-123456789abc';
const read=path=>JSON.parse(readFileSync(path,'utf8'));
function render(folder,reportName){
  const dir=join(root,'contratos','ejemplos',folder);
  const report=read(join(dir,reportName));
  const model=read(join(dir,'modelo-adaptado.json'));
  const response={estado:'informe',ejecucion_estado:report.ejecucion.estado,error:null};
  return {html:renderResultado(id,response,model,report),report};
}

const complete=render('atribucion-completa','informe-completo.json');
assert.match(complete.html,/Resumen de ejecución/u);
assert.match(complete.html,/Comprobaciones por regla/u);
assert.match(complete.html,/Reglas no seleccionadas/u);
assert.match(complete.html,/Fichas de reglas/u);
assert.match(complete.html,/Resolución de referencias escritas/u);
assert.match(complete.html,/Precondiciones/u);
assert.match(complete.html,/Hallazgos/u);
assert.match(complete.html,/incumple/u);
assert.match(complete.html,/no_aplicable/u);
for(const key of ['severidad','categoria','regla','elemento'])
  assert.match(complete.html,new RegExp(`data-filtro="${key}"`,'u'));
assert.match(complete.html,/data-hallazgo="hallazgo:res:T02:pendiente"/u);
assert.match(complete.html,/Ver contexto del elemento/u);
assert.match(complete.html,/Identidad:<\/strong> e:pendiente/u);
assert.match(complete.html,/Tipo:<\/strong> RequirementUsage/u);
assert.match(complete.html,/Dron::pendienteVerificacion/u);
assert.match(complete.html,/modelo.sysml · Posición no disponible/u);
assert.doesNotMatch(complete.html,/fuente\?archivo=modelo.sysml[^<]*pendienteVerificacion/u);
assert.match(complete.html,/script type="module" src="\/resultados.js"/u);
const relationReport=structuredClone(complete.report);
relationReport.hallazgos[0].contexto_id='c:autonomia';
const relationHtml=renderResultado(id,{estado:'informe',ejecucion_estado:'finalizada',error:null},
  read(join(root,'contratos','ejemplos','atribucion-completa','modelo-adaptado.json')),relationReport);
assert.match(relationHtml,/Relaciones interpretadas:<\/strong><\/p><ul><li>verificacion/u);
console.log('Informe completo: estados, resumen por regla, hallazgo y cuatro filtros');

const partial=render('atribucion-parcial','informe-parcial.json');
assert.match(partial.html,/no_evaluable/u);
assert.match(partial.html,/ARCHIVO_AUSENTE/u);
assert.match(partial.html,/verificacion.sysml · Posición no disponible/u);
assert.match(partial.html,/verificacion.sysml/u);
assert.match(partial.html,/Búsquedas certificadas/u);
assert.match(partial.html,/archivo_ausente/u);
console.log('Informe parcial: diagnósticos, dependencia ausente y cobertura insuficiente visibles');

const failed=render('atribucion-completa','informe-fallido.json');
assert.match(failed.html,/Fallos internos \(1\)/u);
assert.match(failed.html,/EVALUACION_INTERRUMPIDA/u);
assert.match(failed.html,/Contexto sin veredicto/u);
assert.doesNotMatch(failed.html,/data-resultado-id="res:T02:pendiente"/u);
assert.match(failed.html,/No hay hallazgos registrados. Consulte los resultados, la cobertura y los fallos/u);
assert.match(failed.html,/Fallos internos: <strong>1<\/strong>/u);
console.log('Informe fallido: fallo separado, sin veredicto del contexto interrumpido');

const processFailed=renderResultado(id,{estado:'fallida',ejecucion_estado:null,
  error:{codigo:'MOTOR_FALLIDO',etapa:'motor',mensaje:'El motor no terminó'}},null,null);
assert.match(processFailed,/Fallo de ejecución/u);
assert.match(processFailed,/MOTOR_FALLIDO/u);
assert.doesNotMatch(processFailed,/<h2>Resultados<\/h2>/u);
const stopped=render('sin-contenido','informe-detenido.json');
assert.match(stopped.html,/No se emitieron resultados para esta revisión/u);
assert.match(stopped.html,/Diagnósticos de entrada/u);
console.log('Proceso fallido y revisión detenida: sin veredictos inventados');

const original=read(join(root,'motor','controles-e01-completa','base','informe.json'));
const adapted=read(join(root,'motor','controles-e01-completa','base','modelo-adaptado.json'));
const positioned=renderResultado(id,{estado:'informe',ejecucion_estado:'finalizada',error:null},adapted,original);
assert.match(positioned,/\/api\/ejecuciones\/12345678-1234-1234-1234-123456789abc\/fuente\?archivo=/u);
assert.match(positioned,/data-linea="\d+"/u);
assert.match(positioned,/Abrir fuente · Línea/u);
console.log('Fuente: ruta relativa y posición disponibles para navegación');

assert.equal(coincideHallazgo({severidad:'error',categoria:'estructura',regla:'E01',elemento:'c:a'},{}),true);
assert.equal(coincideHallazgo({severidad:'advertencia',categoria:'trazabilidad',regla:'T02',elemento:'c:b'},
  {severidad:['error','advertencia'],categoria:['trazabilidad'],regla:['T01','T02'],elemento:['c:b']}),true);
assert.equal(coincideHallazgo({severidad:'advertencia',categoria:'estructura',regla:'T02',elemento:'c:b'},
  {severidad:['error','advertencia'],categoria:['trazabilidad'],regla:['T02']}),false);
assert.equal(revisionVisibleDifiere('sha256:uno','sha256:dos'),true);
assert.equal(revisionVisibleDifiere('sha256:uno','sha256:uno'),false);
assert.equal(revisionVisibleDifiere(null,'sha256:uno'),false);
console.log('Filtros: O dentro de cada grupo, Y entre grupos; aviso solo ante revisión distinta');

const hostile=structuredClone(failed.report);
hostile.fallos[0].mensaje='<script>alert(1)</script>';
const escaped=renderResultado(id,{estado:'informe',ejecucion_estado:'fallida',error:null},
  read(join(root,'contratos','ejemplos','atribucion-completa','modelo-adaptado.json')),hostile);
assert.doesNotMatch(escaped,/<script>alert\(1\)<\/script>/u);
assert.match(escaped,/&lt;script&gt;alert\(1\)&lt;\/script&gt;/u);
console.log('Mensajes procedentes del informe escapados en HTML');
