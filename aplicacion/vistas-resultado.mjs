import { readFileSync } from 'node:fs';
import { page, escape, json, pill } from './plantilla.mjs';
import { archivoSysmlValido, rutas } from './rutas.mjs';

const catalog=JSON.parse(readFileSync(new URL('../contratos/catalogo-reglas.json',import.meta.url),'utf8'));
const states=['cumple','incumple','no_evaluable','no_aplicable'];
const name=(ctx,id)=>ctx?.nombre_cualificado??ctx?.nombre??ctx?.id_local??id??'Sin elemento atribuido';
const place=pos=>pos?.linea?`Línea ${escape(pos.linea)}${pos.columna?`, columna ${escape(pos.columna)}`:''}`:'Posición no disponible';
const source=(id,file,pos)=>file&&pos?.linea&&archivoSysmlValido(file)?
  `<a class="fuente" href="${escape(rutas.fuente(id,file))}" data-linea="${escape(pos.linea)}" data-columna="${escape(pos.columna??1)}">Abrir fuente · ${place(pos)}</a>`:
  `<span class="muted">${file?escape(file)+' · ':''}${place(pos)}</span>`;
const details=(label,value)=>`<details><summary>${escape(label)}</summary><pre>${json(value)}</pre></details>`;
const counts=values=>states.map(state=>`<span>${escape(state)}: <strong>${escape(values[state]??0)}</strong></span>`).join('');

function renderResumen(id,model,report){
  const rows=report.resumen.por_regla.map(item=>`<tr><th scope="row">${escape(item.regla)}</th>${states.map(state=>
    `<td>${escape(item.estados[state]??0)}</td>`).join('')}</tr>`).join('');
  return `<section class="card"><h2>Resumen de ejecución</h2><p>Estado ${pill(report.ejecucion.estado)} · Revisión <code>${escape(report.ejecucion.revision_id)}</code></p>
    <p>Perfil: ${escape(report.configuracion_efectiva.nombre)} · Analizador: ${escape(report.ejecucion.versiones.analizador)} · Motor: ${escape(report.ejecucion.versiones.motor)}</p>
    <div class="counts">${counts(report.resumen.estados)}<span>Hallazgos: <strong>${escape(report.resumen.hallazgos)}</strong></span>
      <span>Fallos internos: <strong>${escape(report.resumen.fallos)}</strong></span>
      <span>Reglas no seleccionadas: <strong>${escape(report.resumen.reglas_no_seleccionadas)}</strong></span></div>
    <p>Modelo: ${escape(model.importacion.estado)} · ${escape(model.elementos.length)} elementos · ${escape(model.relaciones.length)} relaciones.</p>
    <p>Cobertura ${pill(report.cobertura.estado)}. Cada estado cuenta comprobaciones por contexto; los fallos no reciben veredicto.</p>
    <h3>Comprobaciones por regla</h3><div class="tabla"><table><thead><tr><th>Regla</th><th>Cumple</th><th>Incumple</th><th>No evaluable</th><th>No aplicable</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p><a href="${escape(rutas.informeJson(id))}">Descargar informe JSON</a> · <a href="${escape(rutas.modeloJson(id))}">Descargar modelo adaptado JSON</a> · <a href="${escape(rutas.informeHtml(id))}">Abrir informe HTML</a></p></section>`;
}

function renderResultados(id,report,contexts){
  const rows=report.resultados.map(result=>{
    const ctx=contexts.get(result.contexto_id);
    return `<tr data-resultado-id="${escape(result.id)}"><td>${escape(result.regla)} <small>v${escape(result.version_regla)}</small></td>
      <td>${pill(result.estado)}</td><td><strong>${escape(name(ctx,result.contexto_id))}</strong><br><small>${escape(ctx?.tipo??'')}</small>
      <br>${source(id,ctx?.archivo,ctx?.posicion)}</td><td>${escape(result.motivo?.descripcion??'Condición comprobada')}
      ${result.motivo?`<br><small>${escape(result.motivo.codigo)}</small>`:''}${details('Evidencia, parámetros y cobertura',{evidencia:result.evidencia,cobertura:result.cobertura})}</td></tr>`;
  }).join('');
  return `<details class="card seccion-desplegable"><summary>Resultados · todas las comprobaciones (${escape(report.resultados.length)})</summary>
    <p class="muted">Incluye las comprobaciones que cumplen, incumplen, no se pueden evaluar o no se aplican.</p>
    ${rows?`<div class="tabla"><table><thead><tr><th>Regla</th><th>Estado</th><th>Contexto y fuente</th><th>Motivo y evidencia</th></tr></thead><tbody>${rows}</tbody></table></div>`:
    '<p>No se emitieron resultados para esta revisión.</p>'}</details>`;
}

function renderFichas(report){
  const cards=catalog.reglas.map(rule=>`<details><summary>${escape(rule.id)} · ${escape(rule.nombre)}
    ${report.reglas_no_seleccionadas.includes(rule.id)?'(no seleccionada)':''}</summary>
    <p><strong>Versión:</strong> ${escape(rule.version)} · <strong>Categoría:</strong> ${escape(rule.categoria)} · <strong>Severidad del incumplimiento:</strong> ${escape(rule.severidad_incumple)}</p>
    <p><strong>Obligación:</strong> ${escape(rule.origen_obligacion)}</p>
    <p><strong>Ámbito:</strong> ${escape(rule.ambito)}</p><p><strong>Condición:</strong> ${escape(rule.condicion)}</p>
    <p><strong>Precondiciones:</strong> ${escape(rule.precondiciones.join(' · '))}</p>
    <p><strong>No evaluable:</strong> ${escape(rule.no_evaluable.join(' · '))}</p>
    <p><strong>No aplicable:</strong> ${escape(rule.no_aplicable)}</p>
    ${details('Construcciones admitidas y parámetros',{construcciones_admitidas:rule.construcciones_admitidas,parametros:rule.parametros})}</details>`).join('');
  return `<details class="card seccion-desplegable"><summary>Fichas de reglas</summary>${cards}</details>`;
}

const filterGroup=(key,title,options)=>`<fieldset><legend>${escape(title)}</legend>${options.length?options.map(([value,label])=>
  `<label><input type="checkbox" data-filtro="${escape(key)}" value="${escape(value)}"> ${escape(label)}</label>`).join(''):
  '<span class="muted">Sin valores</span>'}</fieldset>`;

function renderContexto(ctx,model){
  if(!ctx) return '<p>Sin elemento atribuido.</p>';
  const relations=new Map(model.relaciones.map(item=>[item.id,item]));
  const elements=new Map(model.elementos.map(item=>[item.id,item]));
  const list=(ctx.relaciones_ids??[]).map(relationId=>{
    const relation=relations.get(relationId);
    if(!relation) return `<li>${escape(relationId)} · relación no disponible</li>`;
    const ends=relation.extremos.map(end=>{
      const target=elements.get(end.destino_id);
      return `${escape(end.rol)}: ${escape(target?.nombre_cualificado??target?.nombre??end.destino_id??'sin resolver')}`;
    }).join(' · ');
    return `<li>${escape(relation.clase)} · ${ends}</li>`;
  }).join('');
  return `<p><strong>Identidad:</strong> ${escape(ctx.id_local??ctx.id)}<br><strong>Tipo:</strong> ${escape(ctx.tipo)}<br>
    <strong>Nombre:</strong> ${escape(name(ctx,ctx.id))}<br><strong>Fuente:</strong> ${escape(ctx.archivo??'Sin archivo')} · ${place(ctx.posicion)}</p>
    <p><strong>Relaciones interpretadas:</strong></p><ul>${list||'<li>Ninguna relacionada con este contexto.</li>'}</ul>`;
}

function renderHallazgos(id,report,contexts,model){
  const items=report.hallazgos;
  const results=new Map(report.resultados.map(item=>[item.id,item]));
  const options=key=>[...new Set(items.map(item=>item[key]).filter(Boolean))].sort().map(value=>[value,value]);
  const elements=[...new Set(items.map(item=>item.contexto_id).filter(Boolean))].sort().map(ctxId=>
    [ctxId,name(contexts.get(ctxId),ctxId)]);
  const filters=`<form id="filtros-hallazgos" aria-label="Filtrar hallazgos">
    ${filterGroup('categoria','Categoría',options('categoria'))}${filterGroup('regla','Regla',options('regla'))}
    ${filterGroup('elemento','Elemento',elements)}
    <button type="reset">Quitar filtros</button><p id="conteo-hallazgos" role="status">${escape(items.length)} de ${escape(items.length)} hallazgos visibles</p></form>`;
  const labels={cumple:'Cumple',incumple:'Incumplimiento',no_evaluable:'No evaluable',no_aplicable:'No aplicable'};
  const rows=items.map((item,index)=>{
    const ctx=contexts.get(item.contexto_id);
    const result=item.resultado_id?results.get(item.resultado_id):null;
    const verdict=result?`<span class="pill ${escape(result.estado)}">${escape(labels[result.estado]??result.estado)}</span>`:
      '<span class="muted">Sin veredicto</span>';
    return `<tr data-hallazgo="${escape(item.id)}" data-categoria="${escape(item.categoria)}"
      data-regla="${escape(item.regla??'')}" data-elemento="${escape(item.contexto_id??'')}">
      <td>${escape(item.categoria)}</td><td>${escape(item.regla??'Entrada')}</td>
      <td>${verdict}</td>
      <td><strong>${escape(name(ctx,item.contexto_id))}</strong><br>${source(id,item.archivo??ctx?.archivo,item.posicion??ctx?.posicion)}
        <details class="contexto-elemento"><summary>Ver contexto del elemento</summary>${renderContexto(ctx,model)}</details></td>
      <td>${escape(item.mensaje)}<br><small>${escape(item.condiciones_aplicacion)}</small>${details('Evidencia del hallazgo',item.evidencia)}
      <div class="ayuda-ia" data-hallazgo-id="${escape(item.id)}" data-ayuda-url="${escape(rutas.ayuda(id))}">
        <button type="button" data-ayuda="explicacion" aria-controls="ayuda-hallazgo-${index}" aria-expanded="false">Ayuda con IA</button>
      </div></td></tr>
      <tr class="fila-ayuda" id="ayuda-hallazgo-${index}" data-abierta="false" hidden><td colspan="5">
        <div class="panel-ayuda"><div class="cabecera-ayuda"><h3>Ayuda con IA</h3>
          <button type="button" data-ocultar-ayuda>Ocultar ayuda</button></div>
          <p class="estado-ayuda" role="status"></p><div class="respuesta-ayuda"></div></div>
      </td></tr>`;
  }).join('');
  return `<section class="card"><h2>Hallazgos</h2>${items.length?`${filters}<div class="tabla"><table><thead><tr><th>Categoría</th><th>Regla</th><th>Estado de la comprobación</th><th>Elemento y fuente</th><th>Mensaje y evidencia</th></tr></thead><tbody id="filas-hallazgos">${rows}</tbody></table></div>`:
    '<p>No hay hallazgos registrados. Consulte los resultados, la cobertura y los fallos antes de concluir.</p>'}</section>`;
}

function renderDiagnosticos(id,report){
  const rows=report.diagnosticos_entrada.map(item=>`<tr><td>${pill(item.severidad)}<br>${escape(item.origen)}</td>
    <td>${escape(item.codigo??'Sin código')}<br><small>${escape(item.clase)}</small></td><td>${escape(item.mensaje)}</td>
    <td>${source(id,item.archivo,item.posicion)}</td><td>${escape(item.afectaciones_ids.join(', ')||'Sin atribución')}</td></tr>`).join('');
  return `<details class="card seccion-desplegable"><summary>Diagnósticos de entrada (${escape(report.diagnosticos_entrada.length)})</summary>
    ${rows?`<div class="tabla"><table><thead><tr><th>Severidad y origen</th><th>Código</th><th>Mensaje</th><th>Fuente</th><th>Afectaciones</th></tr></thead><tbody>${rows}</tbody></table></div>`:
    '<p>Sin diagnósticos de entrada.</p>'}</details>`;
}

function renderFallos(report,contexts){
  const rows=report.fallos.map(item=>`<tr><td>${escape(item.etapa)}</td><td>${escape(item.regla??'Sin regla atribuida')}</td>
    <td>${escape(name(contexts.get(item.contexto_id),item.contexto_id))}</td><td>${escape(item.codigo)}<br>${escape(item.mensaje)}</td></tr>`).join('');
  return `<details class="card seccion-desplegable"><summary>Fallos internos (${escape(report.fallos.length)})</summary>
    <p>Un fallo interrumpe una comprobación; no equivale a cumple, incumple, no evaluable ni no aplicable.</p>
    ${rows?`<div class="tabla"><table><thead><tr><th>Etapa</th><th>Regla</th><th>Contexto sin veredicto</th><th>Código y mensaje</th></tr></thead><tbody>${rows}</tbody></table></div>`:
      '<p>Sin fallos internos.</p>'}</details>`;
}

function renderCobertura(report){
  const coverage=report.cobertura;
  const files=coverage.archivos.map(item=>`<li>${escape(item.ruta)}: ${pill(item.estado)}</li>`).join('');
  const searches=coverage.busquedas.map(item=>`<tr><td>${escape(item.forma)}<br><small>${escape(item.ambito_id)}</small></td>
    <td>${pill(item.estado)}</td><td>${item.bloqueos.length?item.bloqueos.map(block=>`${escape(block.causa)}: ${escape(block.detalle)}`).join('<br>'):'Sin bloqueos'}</td></tr>`).join('');
  const fragments=coverage.fragmentos.map(item=>`<li>${escape(item.archivo??'Sin archivo')} · ${place(item.posicion)} · ${escape(item.clase)}: ${escape(item.descripcion)}</li>`).join('');
  return `<details class="card seccion-desplegable"><summary>Cobertura · ${escape(coverage.estado)}</summary><p>Ámbito ${pill(coverage.estado)}</p>
    <h3>Archivos declarados</h3><ul>${files||'<li>Sin archivos</li>'}</ul>
    <h3>Búsquedas certificadas</h3>${searches?`<div class="tabla"><table><thead><tr><th>Forma y ámbito</th><th>Estado</th><th>Bloqueos</th></tr></thead><tbody>${searches}</tbody></table></div>`:'<p>Sin búsquedas.</p>'}
    <h3>Fragmentos fuera de cobertura</h3>${fragments?`<ul>${fragments}</ul>`:'<p>Ninguno registrado.</p>'}
    <h3>Límites declarados</h3>${coverage.limites.length?`<ul>${coverage.limites.map(item=>`<li>${escape(item)}</li>`).join('')}</ul>`:'<p>Sin límites adicionales registrados.</p>'}</details>`;
}

const renderComparacion=id=>`<details class="card seccion-desplegable" id="comparacion" data-actual="${escape(id)}">
  <summary>Comparar ejecuciones</summary><p>Elija una ejecución anterior con informe para contrastarla con esta.
  Un aviso desaparecido solo se clasifica como resuelto cuando ambas comprobaciones son concluyentes.</p>
  <label for="comparacion-anterior">Ejecución anterior</label><select id="comparacion-anterior"></select>
  <button id="comparar-ejecuciones" type="button">Comparar</button>
  <p id="estado-comparacion" role="status" class="muted"></p><div id="resultado-comparacion"></div></details>`;

export function renderResultado(id,response,model,report){
  const status=response.estado==='informe'?`Informe ${pill(response.ejecucion_estado)}`:
    response.estado==='rechazada'?`Entrada ${pill('rechazada')}`:`Ejecución ${pill('fallida')}`;
  const error=response.error?`<section class="card"><h2>${response.estado==='rechazada'?'Entrada rechazada':'Fallo de ejecución'}</h2>
    <p><strong>${escape(response.error.codigo)}</strong> · ${escape(response.error.etapa)}</p><p>${escape(response.error.mensaje)}</p>
    <p class="muted">No hay resultados ni veredictos para esta solicitud.</p></section>`:'';
  const contexts=new Map(report?.contextos.map(item=>[item.id,item])??[]);
  const body=report?`${renderResumen(id,model,report)}<section class="card"><h2>Reglas no seleccionadas</h2>
    ${report.reglas_no_seleccionadas.length?`<p>${report.reglas_no_seleccionadas.map(item=>`<code>${escape(item)}</code>`).join(' · ')}</p>`:'<p>Todas las reglas seleccionadas.</p>'}</section>
    ${renderHallazgos(id,report,contexts,model)}${renderFichas(report)}${renderResultados(id,report,contexts)}${renderDiagnosticos(id,report)}
    ${renderFallos(report,contexts)}${renderCobertura(report)}${renderComparacion(id)}`:'';
  const warning=report?'<p id="aviso-revision" class="card" role="alert" hidden>Los archivos cargados no coinciden con la revisión de este informe. Los resultados siguen vinculados a su revisión original.</p>':'';
  const viewer=report?'<dialog id="visor-fuente" aria-label="Archivo del modelo"><form method="dialog"><button>Cerrar fuente</button></form><h2 id="titulo-fuente">Fuente</h2><pre id="contenido-fuente"></pre></dialog>':'';
  const css=`<style>.tabla{overflow-x:auto}#filtros-hallazgos{display:flex;flex-direction:column;gap:.8rem;margin:1rem 0}
    #filtros-hallazgos fieldset{box-sizing:border-box;width:100%;border:1px solid #d5e0e5;border-radius:6px;min-width:0}
    #filtros-hallazgos label{display:flex;align-items:flex-start;gap:.5rem;font-weight:400;margin:.25rem 0;overflow-wrap:anywhere;word-break:break-word}
    #filtros-hallazgos input[type=checkbox]{flex:none;margin-top:.35em}
    #filtros-hallazgos button{align-self:flex-start}#filtros-hallazgos p{margin:0}#aviso-revision{border-color:#b67600;background:#fff0c8}
    details.seccion-desplegable>summary{font-size:1.45rem;font-weight:700;line-height:1.2;cursor:pointer}
    details.seccion-desplegable[open]>summary{margin-bottom:1rem}
    dialog{max-width:min(90vw,1000px);max-height:85vh;border:1px solid #9aadb8;border-radius:7px}dialog::backdrop{background:#14233299}
    .fila-ayuda td{background:#f0f7fa;padding:1rem 1.2rem}.panel-ayuda{max-width:min(100%,calc(100vw - 8rem),900px)}
    .cabecera-ayuda{display:flex;align-items:center;justify-content:space-between;gap:1rem}.cabecera-ayuda h3{margin:0}
    .estado-ayuda{margin:.5rem 0}
    .respuesta-ayuda section{border-top:1px solid #dce5e9;padding:.9rem 0}.respuesta-ayuda h3{margin:0 0 .4rem}
    .respuesta-ayuda article+article{margin-top:.8rem}.respuesta-ayuda article p{margin:.3rem 0}
    .respuesta-ayuda .referencia-ayuda{font-size:.9rem;color:#526371}
    #contenido-fuente{white-space:pre;overflow:auto;max-height:65vh}#contenido-fuente mark{background:#ffe287;display:block}</style>`;
  return page('Resultado del análisis',`${css}<header><p><a href="/">← Nueva revisión</a></p><h1>Resultado del análisis</h1>
    <p>Solicitud <code>${escape(id)}</code> · ${status}</p></header><main data-revision-id="${escape(report?.ejecucion.revision_id??'')}">
    ${warning}${error}${body}${viewer}</main>${report?'<script type="module" src="/resultados.js"></script>':''}`);
}
