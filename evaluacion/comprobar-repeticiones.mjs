import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

if(process.argv.length!==4)
  throw new Error('Uso: node evaluacion/comprobar-repeticiones.mjs <resultado-inicial> <repeticion>');
const first=resolve(process.argv[2]),second=resolve(process.argv[3]);
const read=path=>JSON.parse(readFileSync(path,'utf8'));
const firstMeta=read(join(first,'ejecuciones.json')),secondMeta=read(join(second,'ejecuciones.json'));
for(const key of ['commit','jar_sha256','corpus_sha256','etiquetado_sha256','node','java'])
  assert.deepEqual(firstMeta[key],secondMeta[key],`Cambió ${key}`);
const selected=secondMeta.casos.map(item=>item.id),checks=[];
for(const id of selected){
  const original=firstMeta.casos.find(item=>item.id===id);
  assert.ok(original,`No existe la primera ejecución de ${id}`);
  const repeat=secondMeta.casos.find(item=>item.id===id);
  const one=read(join(first,id,'informe.json')),two=read(join(second,id,'informe.json'));
  const modelOne=read(join(first,id,'modelo-adaptado.json')),
    modelTwo=read(join(second,id,'modelo-adaptado.json'));
  assert.equal(one.ejecucion.revision_id,two.ejecucion.revision_id);
  assert.deepEqual(modelOne,modelTwo,`${id}: cambió el modelo adaptado`);
  for(const key of ['resultados','hallazgos','fallos','cobertura','resumen','diagnosticos_entrada',
    'configuracion_efectiva','reglas_no_seleccionadas'])
    assert.deepEqual(one[key],two[key],`${id}: cambió ${key}`);
  checks.push({caso:id,revision_id:one.ejecucion.revision_id,
    resultados:one.resultados.length,primera_duracion_ms:original.duracion_ms,
    segunda_duracion_ms:repeat.duracion_ms,modelo_y_evidencia_iguales:true});
}
const result={commit:firstMeta.commit,corpus_sha256:firstMeta.corpus_sha256,
  comparacion:'C-REP: mismo modelo adaptado, configuración, estados, hallazgos, evidencia, diagnósticos y cobertura; se excluyen ID de ejecución y tiempos',
  casos:checks};
writeFileSync(join(first,'reproducibilidad.json'),`${JSON.stringify(result,null,2)}\n`);
console.log(`${checks.length} revisiones repetidas: modelo, estados y evidencias idénticos`);
