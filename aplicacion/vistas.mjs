const escape=value=>String(value??'').replace(/[&<>"']/gu,char=>({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
})[char]);

const style=`
  :root{font-family:system-ui,sans-serif;color:#142332;background:#f4f7f8}
  body{max-width:1080px;margin:2rem auto;padding:0 1.2rem;line-height:1.5}
  h1,h2{line-height:1.2} a{color:#145c85} .card{background:white;border:1px solid #d5e0e5;border-radius:10px;padding:1.2rem;margin:1rem 0}
  label{display:block;font-weight:600;margin:.9rem 0 .3rem} input,textarea,button{font:inherit}
  input[type=file],textarea{box-sizing:border-box;width:100%;padding:.55rem;border:1px solid #9aadb8;border-radius:5px;background:white}
  textarea{min-height:8rem;font-family:ui-monospace,monospace;font-size:.9rem}
  button{background:#145c85;color:white;border:0;border-radius:5px;padding:.65rem 1rem;cursor:pointer}
  button:disabled{opacity:.6;cursor:wait} .muted{color:#526371}.error{color:#a12727}.ok{color:#166441}
  table{width:100%;border-collapse:collapse} th,td{text-align:left;vertical-align:top;border-bottom:1px solid #dce5e9;padding:.55rem}
  th{background:#eaf1f4} code,pre{font-family:ui-monospace,monospace} pre{white-space:pre-wrap;overflow-wrap:anywhere}
  .counts{display:flex;flex-wrap:wrap;gap:.7rem}.counts span{padding:.35rem .7rem;border-radius:5px;background:#eaf1f4}
  .pill{display:inline-block;padding:.1rem .5rem;border-radius:5px;background:#eaf1f4}
  .pill.cumple{background:#dcf4e3}.pill.incumple,.pill.fallida,.pill.rechazada{background:#ffe5e2}
  .pill.no_evaluable,.pill.detenida{background:#fff0c8}
  details{margin:.4rem 0} small{color:#526371}
`;
const page=(title,body)=>`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(title)}</title><style>${style}</style></head><body>${body}</body></html>`;
const json=value=>escape(JSON.stringify(value,null,2));
const pill=value=>`<span class="pill ${escape(value)}">${escape(value)}</span>`;

export function renderInicio(profile,language){
  return page('Analizador SysML v2',`<header><h1>Analizador SysML v2</h1><p class="muted">Revisión local · ${escape(language)} · piloto 2026-08</p></header>
  <main class="card"><h2>Preparar análisis</h2><p>Seleccione los archivos del modelo. Los archivos esperados que falten se declaran aparte; el servidor calcula las huellas y conserva una copia de la revisión y del perfil usados.</p>
  <form id="analisis">
    <label for="archivos">Archivos .sysml</label><input id="archivos" type="file" accept=".sysml" multiple>
    <label for="carpeta">O seleccionar una carpeta</label><input id="carpeta" type="file" webkitdirectory multiple>
    <label for="ausentes">Archivos esperados ausentes, uno por línea</label><textarea id="ausentes" rows="3" placeholder="tipos.sysml"></textarea>
    <label for="dependencias">Dependencias declaradas (JSON)</label><textarea id="dependencias" spellcheck="false">[]</textarea>
    <label for="perfil">Perfil de reglas (JSON)</label><textarea id="perfil" spellcheck="false">${json(profile)}</textarea>
    <label><input id="completo" type="checkbox" checked> El inventario declarado es completo</label>
    <p><button id="enviar" type="submit">Analizar revisión</button></p><p id="estado" role="status"></p>
  </form></main><script src="/app.js" defer></script>`);
}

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
