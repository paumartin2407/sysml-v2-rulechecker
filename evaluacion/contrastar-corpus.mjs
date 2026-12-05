import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus, totalmem } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

if(process.argv.length!==3) throw new Error('Uso: node evaluacion/contrastar-corpus.mjs <directorio-de-resultados>');
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const output=resolve(process.argv[2]),read=path=>JSON.parse(readFileSync(path,'utf8'));
const labels=read(join(root,'evaluacion','etiquetas.json')),
  map=read(join(output,'correspondencias.json')),
  executions=read(join(output,'ejecuciones.json'));
const allLabels=labels.casos.flatMap(test=>test.etiquetas);
assert.equal(Object.keys(map.resultados).length,allLabels.length);
const rows=[];
for(const test of labels.casos){
  const dir=join(output,test.id),report=read(join(dir,'informe.json')),
    model=read(join(dir,'modelo-adaptado.json'));
  assert.equal(report.ejecucion.revision_id,model.revision.id);
  for(const label of test.etiquetas){
    assert.ok(Object.hasOwn(map.resultados,label.id),`Falta atribución: ${label.id}`);
    const resultId=map.resultados[label.id];
    const result=resultId===null?null:report.resultados.find(item=>item.id===resultId);
    if(resultId!==null) assert.ok(result,`Resultado no encontrado: ${test.id} / ${resultId}`);
    if(result) assert.equal(result.regla,label.regla,`${label.id}: regla distinta`);
    const relevantDiagnostics=(result?.evidencia?.diagnosticos_ids??[])
      .map(id=>report.diagnosticos_entrada.find(item=>item.id===id)).filter(Boolean);
    const row={caso:test.id,etiqueta_id:label.id,regla:label.regla,contexto:label.contexto,
      dato_esperado:label.dato,estado_esperado:label.estado,defecto_origen_id:label.defecto_origen_id,
      resultado_id:result?.id??null,estado_observado:result?.estado??'sin_contexto',
      motivo_observado:result?.motivo??null,evidencia_observada:result?.evidencia??null,
      cobertura_observada:result?.cobertura??null,diagnosticos_atribuidos:relevantDiagnostics,
      coincide:result?.estado===label.estado,nota_atribucion:map.notas?.[label.id]??null};
    rows.push(row);
  }
}
const byRule=Object.fromEntries(Object.keys(labels.versiones_regla).map(rule=>{
  const items=rows.filter(item=>item.regla===rule);
  return [rule,{etiquetas:items.length,coinciden:items.filter(item=>item.coincide).length,
    discrepan:items.filter(item=>!item.coincide).length}];
}));
const defects=new Map();
for(const row of rows.filter(item=>item.estado_esperado==='incumple'&&item.defecto_origen_id)){
  const key=`${row.caso}:${row.defecto_origen_id}`;
  const group=defects.get(key)??[];group.push(row);defects.set(key,group);
}
const tp=[...defects.values()].filter(group=>group.some(row=>row.estado_observado==='incumple')).length;
const fn=defects.size-tp;
const fp=rows.filter(row=>['cumple','no_aplicable'].includes(row.estado_esperado)&&row.estado_observado==='incumple').length;
const comparison={fecha:new Date().toISOString(),commit_evaluado:executions.commit,
  referencia:{fecha:labels.fecha_fijacion,etiquetador:labels.etiquetador,
    revision_independiente:labels.revision_independiente},
  equipo:{cpu:cpus()[0]?.model??null,memoria_gb:Math.round(totalmem()/2**30),
    plataforma:executions.plataforma,node:executions.node,java:executions.java},
  resumen:{revisiones:executions.casos.length,etiquetas:rows.length,
    coinciden:rows.filter(item=>item.coincide).length,discrepan:rows.filter(item=>!item.coincide).length,
    fallos_internos:executions.casos.reduce((sum,item)=>sum+item.fallos,0),por_regla:byRule},
  medidas_subconjunto_etiquetado:{defectos_distintos:defects.size,tp,fn,fp,
    sensibilidad:tp+fn?tp/(tp+fn):null,proporcion_avisos_falsos:tp+fp?fp/(tp+fp):null,
    alcance:'Solo contextos etiquetados con estado esperado concluyente; no se extrapola al modelo completo.'},
  duraciones_ms:{total:executions.casos.reduce((sum,item)=>sum+item.duracion_ms,0),
    media:Math.round(executions.casos.reduce((sum,item)=>sum+item.duracion_ms,0)/executions.casos.length),
    minimo:Math.min(...executions.casos.map(item=>item.duracion_ms)),
    maximo:Math.max(...executions.casos.map(item=>item.duracion_ms))},
  etiquetas:rows};
writeFileSync(join(output,'comparacion.json'),`${JSON.stringify(comparison,null,2)}\n`);

const lines=['# Contraste del corpus reservado','',
  `Implementación evaluada: \`${executions.commit}\`. Corpus sellado antes de la ejecución: ${labels.fecha_fijacion}.`,
  `Etiquetas: ${labels.etiquetador}; revisión independiente: ${labels.revision_independiente?'sí':'no'}.`,
  '',`Las ${executions.casos.length} revisiones produjeron informes; ${comparison.resumen.fallos_internos} fallos internos.`,
  `${comparison.resumen.coinciden}/${rows.length} etiquetas coinciden en estado; ${comparison.resumen.discrepan} discrepan.`,
  comparison.resumen.discrepan?'El criterio EV-04 exige coincidencia de todas las etiquetas obligatorias: **la aceptación técnica no queda acreditada para esta batería**.':'El criterio EV-04 queda acreditado para esta batería.',
  'La correspondencia se fijó por regla, archivo, nombre, rol y texto escrito. No se usó el estado observado para elegir el resultado.',
  '', '| Regla | Etiquetas | Coinciden | Discrepan |','| --- | ---: | ---: | ---: |',
  ...Object.entries(byRule).map(([rule,item])=>`| ${rule} | ${item.etiquetas} | ${item.coinciden} | ${item.discrepan} |`),
  '', '## Discrepancias', ''];
for(const row of rows.filter(item=>!item.coincide)){
  lines.push(`- **${row.etiqueta_id} (${row.regla})**: esperado \`${row.estado_esperado}\`; observado \`${row.estado_observado}\`. Contexto: ${row.contexto}. ${row.nota_atribucion??''} Resultado: \`${row.resultado_id??'ninguno'}\`; motivo: \`${row.motivo_observado?.codigo??'sin resultado'}\`.`);
}
lines.push('', '## Recuento de defectos etiquetados', '',
  `Defectos distintos: ${defects.size}; TP ${tp}, FN ${fn}, FP ${fp} en contextos etiquetados concluyentes.`,
  `Sensibilidad observada: ${tp+fn?`${(100*tp/(tp+fn)).toFixed(1)} %`:'no definida'}. Proporción de avisos falsos: ${tp+fp?`${(100*fp/(tp+fp)).toFixed(1)} %`:'no definida'}.`,
  'E01 y E05 pueden señalar la misma referencia; el recuento agrupa por `defecto_origen_id` de la referencia. Los avisos fuera de los contextos etiquetados no entran en estos cocientes.',
  'FP 0 en este denominador no elimina las discrepancias con veredictos concluyentes ante contextos esperados como `no_evaluable`; se informan arriba por separado.',
  '', '## Tiempo técnico y límites', '',
  `Tiempo total de análisis: ${comparison.duraciones_ms.total} ms; media ${comparison.duraciones_ms.media} ms por revisión (mínimo ${comparison.duraciones_ms.minimo}, máximo ${comparison.duraciones_ms.maximo}). Equipo: ${comparison.equipo.cpu}, ${comparison.equipo.memoria_gb} GiB, Node ${comparison.equipo.node}, ${comparison.equipo.java}.`,
  'Estos datos no estiman ahorro frente a revisión manual. Las etiquetas fueron fijadas por Codex sin revisión independiente. Las discrepancias permanecen en la referencia; no se han usado para ajustar el motor y volver a declarar esta batería ciega.',
  'Las explicaciones de un proveedor real y su revisión humana EV-07 quedan pendientes; la integración de IA se verificó con respuestas controladas y sin clave real.',
  '', 'Los JSON de cada caso, la [comparación completa](comparacion.json) y el [manifiesto de ejecuciones](ejecuciones.json) permiten revisar motivos, evidencia y cobertura.', '');
if(existsSync(join(output,'reproducibilidad.json'))){
  const repeat=read(join(output,'reproducibilidad.json'));
  lines.push('## Reproducibilidad', '',
    `${repeat.casos.length} revisiones repetidas con las mismas entradas y versiones: ${repeat.casos.map(item=>item.caso).join(', ')}. Modelo adaptado, estados, hallazgos, evidencia, diagnósticos y cobertura idénticos. Se excluyeron los IDs de ejecución y tiempos. Véase [reproducibilidad.json](reproducibilidad.json).`, '');
}
writeFileSync(join(output,'informe.md'),lines.join('\n'));
console.log(`${comparison.resumen.coinciden}/${rows.length} etiquetas coinciden; ${comparison.resumen.discrepan} discrepancias; TP ${tp}, FN ${fn}, FP ${fp}`);
