import { page, escape, json, pill } from './plantilla.mjs';

export function renderResultado(id,response,model,report){
  const status=response.estado==='informe'?`Informe ${pill(response.ejecucion_estado)}`:
    response.estado==='rechazada'?`Entrada ${pill('rechazada')}`:`Ejecución ${pill('fallida')}`;
  const error=response.error?`<section class="card"><h2>${response.estado==='rechazada'?'Entrada rechazada':'Fallo de ejecución'}</h2>
    <p><strong>${escape(response.error.codigo)}</strong> · ${escape(response.error.etapa)}</p><p>${escape(response.error.mensaje)}</p>
    <p class="muted">No hay resultados ni veredictos para esta solicitud.</p></section>`:'';
  const summary=report?`<section class="card"><h2>Resumen</h2><p>${status}</p>
    <div class="counts">${Object.entries(report.resumen.estados).map(([key,value])=>`<span>${escape(key)}: <strong>${escape(value)}</strong></span>`).join('')}
    <span>Hallazgos: <strong>${escape(report.resumen.hallazgos)}</strong></span></div>
    <p>Modelo: ${escape(model.importacion.estado)} · ${escape(model.elementos.length)} elementos · ${escape(model.relaciones.length)} relaciones.</p>
    <p>Cobertura: ${pill(report.cobertura.estado)} · ${escape(report.reglas_no_seleccionadas.length)} reglas no seleccionadas.</p>
    <p><a href="/ejecuciones/${escape(id)}/informe.json">Descargar informe JSON</a> · <a href="/ejecuciones/${escape(id)}/modelo-adaptado.json">Descargar modelo adaptado JSON</a></p></section>`:'';
  const results=report?`<section class="card"><h2>Resultados</h2>${report.resultados.length?`<table><thead><tr><th>Regla</th><th>Estado</th><th>Contexto</th><th>Motivo y evidencia</th></tr></thead><tbody>${report.resultados.map(result=>{
    const ctx=report.contextos.find(item=>item.id===result.contexto_id);
    return `<tr><td>${escape(result.regla)}</td><td>${pill(result.estado)}</td><td>${escape(ctx?.nombre_cualificado??ctx?.nombre??ctx?.id_local??result.contexto_id)}<br><small>${escape(ctx?.archivo??'')}</small></td>
      <td>${escape(result.motivo?.descripcion??'Condición comprobada')}<details><summary>Ver evidencia y cobertura</summary><pre>${json({evidencia:result.evidencia,cobertura:result.cobertura})}</pre></details></td></tr>`;
  }).join('')}</tbody></table>`:'<p>No se emitieron resultados para esta revisión.</p>'}</section>`:'';
  const diagnostics=report?`<section class="card"><h2>Diagnósticos de entrada</h2>${report.diagnosticos_entrada.length?`<table><thead><tr><th>Origen</th><th>Código</th><th>Mensaje</th><th>Ubicación</th></tr></thead><tbody>${report.diagnosticos_entrada.map(d=>`<tr><td>${escape(d.origen)}</td><td>${escape(d.codigo)}</td><td>${escape(d.mensaje)}</td><td>${escape(d.archivo??'Sin archivo')}${d.posicion?.linea?`:${escape(d.posicion.linea)}`:''}</td></tr>`).join('')}</tbody></table>`:'<p>Sin diagnósticos.</p>'}</section>`:'';
  const coverage=report?`<section class="card"><h2>Cobertura</h2><p>Archivos: ${report.cobertura.archivos.map(file=>`${escape(file.ruta)} (${escape(file.estado)})`).join(', ')}</p>
    <table><thead><tr><th>Búsqueda</th><th>Estado</th><th>Bloqueos</th></tr></thead><tbody>${report.cobertura.busquedas.map(search=>`<tr><td>${escape(search.forma)}<br><small>${escape(search.ambito_id)}</small></td><td>${pill(search.estado)}</td><td>${search.bloqueos.map(block=>escape(block.detalle)).join('; ')}</td></tr>`).join('')}</tbody></table>
    <p class="muted">${report.cobertura.limites.map(escape).join(' · ')}</p></section>`:'';
  return page('Resultado del análisis',`<header><p><a href="/">← Nueva revisión</a></p><h1>Resultado del análisis</h1><p>Solicitud <code>${escape(id)}</code></p></header><main>${error}${summary}${results}${diagnostics}${coverage}</main>`);
}
