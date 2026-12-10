export const revisionActualKey='sysml-v2-rulechecker:revision-actual';
const filters=['categoria','regla','elemento'];

export function coincideHallazgo(item,selected){
  return filters.every(key=>!selected[key]?.length||selected[key].includes(item[key]??''));
}

export function revisionVisibleDifiere(actual,visible){
  return typeof actual==='string'&&actual.startsWith('sha256:')&&typeof visible==='string'&&
    visible.startsWith('sha256:')&&actual!==visible;
}

function selectedFilters(form){
  return Object.fromEntries(filters.map(key=>[key,[...form.querySelectorAll(`input[data-filtro="${key}"]:checked`)].map(input=>input.value)]));
}

function updateFilters(){
  const form=document.querySelector('#filtros-hallazgos');
  if(!form) return;
  const rows=[...document.querySelectorAll('#filas-hallazgos tr[data-hallazgo]')];
  const selected=selectedFilters(form);
  let visible=0;
  for(const row of rows){
    row.hidden=!coincideHallazgo(row.dataset,selected);
    const helpRow=row.nextElementSibling;
    if(helpRow?.classList.contains('fila-ayuda')) helpRow.hidden=row.hidden||helpRow.dataset.abierta!=='true';
    if(!row.hidden) visible++;
  }
  document.querySelector('#conteo-hallazgos').textContent=`${visible} de ${rows.length} hallazgos visibles`;
}

function updateRevisionWarning(){
  const warning=document.querySelector('#aviso-revision');
  if(!warning) return;
  let current=null;
  try { current=sessionStorage.getItem(revisionActualKey); } catch { /* Almacenamiento deshabilitado. */ }
  warning.hidden=!revisionVisibleDifiere(current,document.querySelector('main')?.dataset.revisionId);
}

const categoriaAyuda={hipotesis:'Hipótesis',propuesta:'Propuesta',
  decision_pendiente:'Decisión pendiente',informacion_insuficiente:'Información insuficiente'};

function renderAyuda(container,data){
  container.replaceChildren();
  for(const [question,title] of [['importancia','Por qué puede importar'],['abordaje','Qué hacer ahora']]){
    const section=document.createElement('section'),h=document.createElement('h3');h.textContent=title;section.append(h);
    const entries=data.entradas.filter(item=>item.pregunta===question);
    if(!entries.length){const p=document.createElement('p');p.textContent='El servicio no aportó información para esta pregunta.';section.append(p);}
    for(const entry of entries){
      const article=document.createElement('article'),label=document.createElement('strong'),p=document.createElement('p');
      label.textContent=categoriaAyuda[entry.categoria]??'Contenido generado';p.textContent=entry.texto;article.append(label,p);
      for(const ref of entry.referencias){
        const note=document.createElement('p');note.className='referencia-ayuda';
        note.textContent=ref.estado==='contrastada'?`Elemento citado y contrastado: ${ref.nombre_cualificado}`:
          `Referencia no contrastada: ${ref.nombre_sugerido??ref.id_sugerido??'sin identificador'}. No se considera un hecho del modelo.`;
        article.append(note);
      }
      section.append(article);
    }
    container.append(section);
  }
  const facts=document.createElement('details'),summary=document.createElement('summary'),factsList=document.createElement('ul');
  summary.textContent='Hechos contrastados usados como base';
  for(const fact of data.hechos){const li=document.createElement('li');li.textContent=fact.texto;factsList.append(li);}
  facts.append(summary,factsList);container.append(facts);
}

async function requestHelp(button){
  const wrapper=button.closest('.ayuda-ia'),row=button.closest('tr[data-hallazgo]');
  const helpRow=row.nextElementSibling,status=helpRow.querySelector('.estado-ayuda');
  const output=helpRow.querySelector('.respuesta-ayuda');
  helpRow.dataset.abierta='true';helpRow.hidden=row.hidden;
  button.setAttribute('aria-expanded','true');
  helpRow.closest('.tabla').scrollLeft=0;
  helpRow.scrollIntoView({block:'nearest'});
  if(helpRow.dataset.cargada==='true') return;
  button.disabled=true;
  status.textContent='Solicitando ayuda…';output.replaceChildren();
  try{
    const id=document.querySelector('#comparacion')?.dataset.actual;
    const response=await fetch(wrapper.dataset.ayudaUrl,{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({hallazgo_id:wrapper.dataset.hallazgoId,tipo:button.dataset.ayuda})});
    const body=await response.json();
    if(!response.ok) throw new Error(body.mensaje??`HTTP ${response.status}`);
    if(body.hallazgo_id!==wrapper.dataset.hallazgoId||body.id_ejecucion!==id)
      throw new Error('La respuesta no corresponde al hallazgo solicitado');
    renderAyuda(output,body);
    helpRow.dataset.cargada='true';
    status.textContent='Contenido generado; el informe y sus veredictos no cambian.';
  }catch(error){status.textContent=`No se pudo obtener ayuda para este hallazgo: ${error.message}`;}
  finally{button.disabled=false;}
}

async function initComparison(){
  const section=document.querySelector('#comparacion');
  if(!section) return;
  const current=section.dataset.actual,select=document.querySelector('#comparacion-anterior');
  const status=document.querySelector('#estado-comparacion'),output=document.querySelector('#resultado-comparacion');
  try{
    const response=await fetch('/api/ejecuciones');
    if(!response.ok) throw new Error(`HTTP ${response.status}`);
    const list=(await response.json()).ejecuciones.filter(item=>item.id_ejecucion!==current&&item.estado==='informe');
    for(const item of list){
      const option=document.createElement('option');
      option.value=item.id_ejecucion;
      option.textContent=`${item.perfil_nombre??'Sin perfil'} · ${item.id_ejecucion}`;
      select.append(option);
    }
    if(!list.length){status.textContent='No hay otra ejecución con informe';return;}
    document.querySelector('#comparar-ejecuciones').addEventListener('click',async()=>{
      status.textContent='Comparando…';
      output.replaceChildren();
      try{
        const url=`/api/comparacion?anterior=${encodeURIComponent(select.value)}&actual=${encodeURIComponent(current)}`;
        const result=await fetch(url);
        if(!result.ok) throw new Error(`HTTP ${result.status}`);
        const data=await result.json();
        const counts=new Map();
        for(const item of data.correspondencias) counts.set(item.clase,(counts.get(item.clase)??0)+1);
        status.textContent=`Comparación: ${data.correspondencias.length} correspondencias · `+
          [...counts].map(([key,value])=>`${key}: ${value}`).join(' · ');
        for(const warning of data.avisos){
          const note=document.createElement('p');note.textContent=warning;output.append(note);
        }
        const table=document.createElement('table');
        const head=document.createElement('thead');head.innerHTML='<tr><th>Regla</th><th>Clasificación</th><th>Estados</th><th>Motivo y evidencia</th></tr>';
        table.append(head);
        const body=document.createElement('tbody');
        for(const item of data.correspondencias){
          const row=document.createElement('tr');
          for(const value of [item.regla??'Entrada',item.clase,`${item.estado_anterior??'—'} → ${item.estado_actual??'—'}`,item.motivo]){
            const cell=document.createElement('td');cell.textContent=value;row.append(cell);
          }
          const details=document.createElement('details'),summary=document.createElement('summary'),pre=document.createElement('pre');
          summary.textContent='Ver evidencias';
          pre.textContent=JSON.stringify({anterior:item.evidencia_anterior,actual:item.evidencia_actual},null,2);
          details.append(summary,pre);row.lastElementChild.append(details);body.append(row);
        }
        table.append(body);output.append(table);
      }catch(error){status.textContent=`No se pudo comparar: ${error.message}`;}
    });
  }catch(error){status.textContent=`No se pudo cargar el historial: ${error.message}`;}
}

async function openSource(anchor){
  const dialog=document.querySelector('#visor-fuente');
  const title=document.querySelector('#titulo-fuente');
  const content=document.querySelector('#contenido-fuente');
  const url=new URL(anchor.href);
  title.textContent=`Fuente: ${url.searchParams.get('archivo')??'archivo'} · línea ${anchor.dataset.linea}`;
  content.textContent='Cargando fuente…';
  if(typeof dialog.showModal==='function') dialog.showModal(); else dialog.open=true;
  try{
    const response=await fetch(anchor.href);
    if(!response.ok) throw new Error(`HTTP ${response.status}`);
    const lines=(await response.text()).split(/\r?\n/u);
    const focus=Number(anchor.dataset.linea);
    content.replaceChildren(...lines.map((line,index)=>{
      const selected=index+1===focus;
      const node=document.createElement(selected?'mark':'span');
      node.textContent=`${String(index+1).padStart(4,' ')}  ${line}`;
      if(!selected) node.style.display='block';
      return node;
    }));
    content.querySelector('mark')?.scrollIntoView({block:'center'});
  }catch(error){
    content.textContent=`No se pudo abrir la fuente: ${error.message}`;
  }
}

function init(){
  const form=document.querySelector('#filtros-hallazgos');
  form?.addEventListener('change',updateFilters);
  form?.addEventListener('reset',()=>setTimeout(updateFilters,0));
  document.addEventListener('click',event=>{
    const help=event.target.closest?.('button[data-ayuda]');
    if(help){void requestHelp(help);return;}
    const hideHelp=event.target.closest?.('button[data-ocultar-ayuda]');
    if(hideHelp){
      const helpRow=hideHelp.closest('.fila-ayuda'),trigger=helpRow.previousElementSibling.querySelector('button[data-ayuda]');
      helpRow.dataset.abierta='false';helpRow.hidden=true;trigger.setAttribute('aria-expanded','false');trigger.focus();return;
    }
    const anchor=event.target.closest?.('a.fuente');
    if(!anchor) return;
    event.preventDefault();
    void openSource(anchor);
  });
  updateFilters();
  updateRevisionWarning();
  void initComparison();
  window.addEventListener('pageshow',updateRevisionWarning);
}

if(typeof document!=='undefined'){
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init,{once:true});
  else init();
}
