export const revisionActualKey='sysml-v2-rulechecker:revision-actual';
const filters=['severidad','categoria','regla','elemento'];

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
    const anchor=event.target.closest?.('a.fuente');
    if(!anchor) return;
    event.preventDefault();
    void openSource(anchor);
  });
  updateFilters();
  updateRevisionWarning();
  window.addEventListener('pageshow',updateRevisionWarning);
}

if(typeof document!=='undefined'){
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init,{once:true});
  else init();
}
