import { escape, json, page, pill } from './plantilla.mjs';

const rows=(items,render,empty='Sin registros')=>items.length?items.map(render).join(''):
  `<tr><td colspan="8">${escape(empty)}</td></tr>`;
const position=value=>value?.archivo?
  `${escape(value.archivo)}${value.posicion?.linea?`:${escape(value.posicion.linea)}`:''}${value.posicion?.columna?`:${escape(value.posicion.columna)}`:''}`:
  'Sin ubicación disponible';
const details=(label,value)=>`<details><summary>${escape(label)}</summary><pre>${json(value)}</pre></details>`;
const contextFor=(contexts,id)=>contexts.get(id)??null;

export function renderInformeHtml({id_ejecucion,modelo,informe}={}){
  if(!id_ejecucion||!modelo||!informe) throw new TypeError('Se requiere una ejecución guardada con modelo e informe');
  const contexts=new Map(informe.contextos.map(item=>[item.id,item]));
  const summary=informe.resumen;
  const metadata=`<section class="card"><h2>Ejecución y revisión</h2>
    <p>Identificador de ejecución: <code>${escape(id_ejecucion)}</code></p>
    <p>Estado: ${pill(informe.ejecucion.estado)} · Revisión: <code>${escape(informe.ejecucion.revision_id)}</code></p>
    <p>Manifiesto SHA-256: <code>${escape(informe.ejecucion.manifiesto_sha256)}</code></p>
    <p>Inicio: ${escape(informe.ejecucion.inicio_utc)} · Fin: ${escape(informe.ejecucion.fin_utc)}</p>
    <p>Importación: ${escape(modelo.importacion.estado)} · ${escape(modelo.elementos.length)} elementos · ${escape(modelo.relaciones.length)} relaciones</p>
    ${details('Versiones del analizador, adaptador, motor y catálogo',informe.ejecucion.versiones)}
    ${details('Configuración efectiva de esta ejecución',informe.configuracion_efectiva)}</section>`;
  const counts=`<section class="card"><h2>Resumen</h2><div class="counts">
    ${Object.entries(summary.estados).map(([state,count])=>`<span>${escape(state)}: <strong>${escape(count)}</strong></span>`).join('')}
    <span>Hallazgos: <strong>${escape(summary.hallazgos)}</strong></span>
    <span>Fallos internos: <strong>${escape(summary.fallos)}</strong></span>
    <span>Reglas no seleccionadas: <strong>${escape(summary.reglas_no_seleccionadas)}</strong></span></div>
    <p>Reglas no seleccionadas: ${informe.reglas_no_seleccionadas.length?
      informe.reglas_no_seleccionadas.map(escape).join(', '):'ninguna'}</p>
    <table><thead><tr><th>Regla</th><th>Cumple</th><th>Incumple</th><th>No evaluable</th><th>No aplicable</th></tr></thead><tbody>
    ${rows(summary.por_regla,item=>`<tr><td>${escape(item.regla)}</td><td>${escape(item.estados.cumple)}</td>
      <td>${escape(item.estados.incumple)}</td><td>${escape(item.estados.no_evaluable)}</td>
      <td>${escape(item.estados.no_aplicable)}</td></tr>`)}</tbody></table></section>`;
  const results=`<section class="card"><h2>Resultados de comprobación</h2><div style="overflow-x:auto"><table>
    <thead><tr><th>Regla y versión</th><th>Contexto</th><th>Estado</th><th>Motivo</th><th>Evidencia y cobertura</th></tr></thead><tbody>
    ${rows(informe.resultados,item=>{
      const context=contextFor(contexts,item.contexto_id);
      return `<tr><td>${escape(item.regla)} · ${escape(item.version_regla)}</td>
        <td>${escape(context?.nombre_cualificado??context?.nombre??context?.id_local??item.contexto_id)}<br><small>${position(context)}</small></td>
        <td>${pill(item.estado)}</td><td>${escape(item.motivo?.descripcion??'Sin motivo desfavorable')}</td>
        <td>${details('Evidencia',item.evidencia)}${details('Cobertura de la comprobación',item.cobertura)}</td></tr>`;
    },'No se emitieron resultados')}</tbody></table></div></section>`;
  const findings=`<section class="card"><h2>Hallazgos</h2><div style="overflow-x:auto"><table>
    <thead><tr><th>Regla</th><th>Categoría</th><th>Severidad</th><th>Contexto</th><th>Mensaje y condiciones</th><th>Evidencia</th></tr></thead><tbody>
    ${rows(informe.hallazgos,item=>{
      const context=contextFor(contexts,item.contexto_id);
      return `<tr><td>${escape(item.regla??'entrada')} · ${escape(item.version_regla??'')}</td>
        <td>${escape(item.categoria)}</td><td>${escape(item.severidad)}</td>
        <td>${escape(context?.nombre_cualificado??context?.nombre??item.contexto_id??'')}<br><small>${position(item)}</small></td>
        <td>${escape(item.mensaje)}<br><small>${escape(item.condiciones_aplicacion)}</small></td>
        <td>${details('Evidencia del hallazgo',item.evidencia)}</td></tr>`;
    },'Sin hallazgos')}</tbody></table></div></section>`;
  const diagnostics=`<section class="card"><h2>Diagnósticos de entrada</h2><div style="overflow-x:auto"><table>
    <thead><tr><th>Origen</th><th>Código</th><th>Clase</th><th>Severidad</th><th>Ubicación</th><th>Mensaje y afectaciones</th></tr></thead><tbody>
    ${rows(informe.diagnosticos_entrada,item=>`<tr><td>${escape(item.origen)}</td><td>${escape(item.codigo??'')}</td>
      <td>${escape(item.clase)}</td><td>${escape(item.severidad)}</td><td>${position(item)}</td>
      <td>${escape(item.mensaje)}${details('Afectaciones',item.afectaciones_ids)}</td></tr>`,'Sin diagnósticos')}</tbody></table></div></section>`;
  const failures=`<section class="card"><h2>Fallos internos</h2><div style="overflow-x:auto"><table>
    <thead><tr><th>Etapa</th><th>Regla</th><th>Contexto</th><th>Código</th><th>Mensaje</th></tr></thead><tbody>
    ${rows(informe.fallos,item=>`<tr><td>${escape(item.etapa)}</td><td>${escape(item.regla??'')}</td>
      <td>${escape(contextFor(contexts,item.contexto_id)?.nombre_cualificado??item.contexto_id??'Sin contexto atribuible')}</td>
      <td>${escape(item.codigo)}</td><td>${escape(item.mensaje)}</td></tr>`,'Sin fallos internos')}</tbody></table></div></section>`;
  const coverage=`<section class="card"><h2>Cobertura y límites</h2><p>Cobertura general: ${pill(informe.cobertura.estado)}</p>
    <table><thead><tr><th>Archivo de la revisión</th><th>Estado</th><th>SHA-256</th></tr></thead><tbody>
    ${rows(informe.cobertura.archivos,item=>`<tr><td>${escape(item.ruta)}</td><td>${escape(item.estado)}</td>
      <td>${escape(item.sha256??'Sin archivo')}</td></tr>`)}</tbody></table>
    ${details('Búsquedas y bloqueos',informe.cobertura.busquedas)}
    ${details('Fragmentos fuera de cobertura',informe.cobertura.fragmentos)}
    <h3>Límites comunicados</h3>${informe.cobertura.limites.length?
      `<ul>${informe.cobertura.limites.map(item=>`<li>${escape(item)}</li>`).join('')}</ul>`:'<p>Sin límites adicionales.</p>'}
    </section>`;
  return page('Informe SysML v2',`<header><h1>Informe de análisis SysML v2</h1>
    <p>Exportación de la ejecución guardada <code>${escape(id_ejecucion)}</code></p></header>
    <main>${metadata}${counts}${results}${findings}${diagnostics}${failures}${coverage}</main>`);
}
