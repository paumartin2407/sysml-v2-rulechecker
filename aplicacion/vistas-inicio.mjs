import { page, escape, json } from './plantilla.mjs';

export function renderInicio(profile,language,history=[]){
  return page('Analizador SysML v2',`<header><h1>Analizador SysML v2</h1><p class="muted">Revisión local · ${escape(language)} · piloto 2026-08</p></header>
  <main class="card"><h2>Preparar análisis</h2><p>Seleccione los archivos del modelo. Los archivos esperados que falten se declaran aparte; el servidor calcula las huellas y conserva una copia de la revisión y del perfil usados.</p>
  <form id="analisis">
    <label for="archivos">Archivos .sysml</label><input id="archivos" type="file" accept=".sysml" multiple>
    <label for="carpeta">O seleccionar una carpeta</label><input id="carpeta" type="file" webkitdirectory multiple>
    <label for="ausentes">Archivos esperados ausentes, uno por línea</label><textarea id="ausentes" rows="3" placeholder="tipos.sysml"></textarea>
    <label for="dependencias">Dependencias declaradas (JSON)</label><textarea id="dependencias" spellcheck="false">[]</textarea>
    <label for="perfil">Perfil de reglas (JSON)</label><textarea id="perfil" spellcheck="false">${json(profile)}</textarea>
    <p><button id="guardar-perfil" type="button">Guardar perfil</button> <span id="perfil-estado" role="status" class="muted"></span></p>
    <label><input id="completo" type="checkbox" checked> El inventario declarado es completo</label>
    <p><button id="enviar" type="submit">Analizar revisión</button></p><p id="estado" role="status"></p>
  </form></main>
  <section class="card"><h2>Ejecuciones guardadas</h2>${history.length?`<ul>${history.map(item=>
    `<li><a href="${escape(item.url)}">${escape(item.id_ejecucion)}</a> · ${escape(item.perfil_nombre??'Sin nombre')} · ${escape(item.ejecucion_estado??item.estado)}${item.revision_id?` · <code>${escape(item.revision_id.slice(0,20))}…</code>`:''}</li>`).join('')}</ul>`:'<p>Todavía no hay ejecuciones.</p>'}</section>
  <script src="/app.js" defer></script>`);
}
