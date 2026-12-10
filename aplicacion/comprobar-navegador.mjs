import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

if(process.argv.length!==4) throw new Error('Uso: node aplicacion/comprobar-navegador.mjs <jar-piloto> <sysml.library>');
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const chrome=process.env.SYSML_BROWSER??'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const realLocalAi=process.env.SYSML_PRUEBA_IA_REAL==='1';
if(!existsSync(chrome)) throw new Error(`No se encuentra el navegador en ${chrome}`);
const work=mkdtempSync(join(tmpdir(),'sysml-navegador-'));
const sleep=ms=>new Promise(resolveSleep=>setTimeout(resolveSleep,ms));

async function waitFor(fn,timeout=180_000){
  const end=Date.now()+timeout;
  while(Date.now()<end){
    try { const result=await fn(); if(result) return result; } catch { /* Navegación en curso. */ }
    await sleep(250);
  }
  throw new Error('Tiempo agotado esperando al navegador o al análisis');
}

function startServer(jar,dataDir,extraEnv={}){
  return new Promise((resolveStart,rejectStart)=>{
    const child=spawn(process.execPath,[join(root,'aplicacion','servidor.mjs'),'--jar',jar,
      '--biblioteca',resolve(process.argv[3]),'--datos',dataDir,'--puerto','0'],
    {stdio:['ignore','pipe','pipe'],windowsHide:true,env:{...process.env,...extraEnv}});
    let output='',errors='';
    const timeout=setTimeout(()=>rejectStart(new Error(`Servidor sin respuesta: ${errors}`)),15_000);
    child.stdout.on('data',chunk=>{
      output+=chunk;
      try {const info=JSON.parse(output.split(/\r?\n/u)[0]);clearTimeout(timeout);resolveStart({child,url:info.url,errors:()=>errors});}
      catch { /* Primera línea incompleta. */ }
    });
    child.stderr.on('data',chunk=>{errors+=chunk;});
    child.on('error',error=>{clearTimeout(timeout);rejectStart(error);});
  });
}

async function startMockAi(){
  const state={fail:false,request:null};
  const server=createServer(async(req,res)=>{
    const chunks=[];
    for await(const chunk of req) chunks.push(chunk);
    state.request=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if(state.fail){res.writeHead(503);res.end('Servicio indisponible');return;}
    const context=JSON.parse(state.request.input[0].content[0].text);
    const first=context.modelo.elementos[0];
    const entries={entradas:[
      {pregunta:'importancia',categoria:'hipotesis',texto:'Podría afectar a la trazabilidad.',
        referencias:first?[{id:first.id,nombre_cualificado:first.nombre_cualificado}]:[]},
      {pregunta:'abordaje',categoria:'propuesta',texto:'Revisar el vínculo esperado.',
        referencias:[{id:null,nombre_cualificado:'Propuesta::NuevoElemento'}]},
      {pregunta:'importancia',categoria:'informacion_insuficiente',texto:'Falta confirmar el alcance.',referencias:[]},
      {pregunta:'abordaje',categoria:'decision_pendiente',texto:'Decidir si se añade una prueba.',referencias:[]}
    ]};
    res.writeHead(200,{'Content-Type':'application/json'});
    res.end(JSON.stringify({status:'completed',output:[{type:'message',content:[
      {type:'output_text',text:JSON.stringify(entries)}]}]}));
  });
  await new Promise(resolveListen=>server.listen(0,'127.0.0.1',resolveListen));
  return {server,state,url:`http://127.0.0.1:${server.address().port}/v1/responses`};
}

class Cdp {
  constructor(url){
    this.socket=new WebSocket(url);
    this.sequence=0;
    this.pending=new Map();
    this.socket.addEventListener('message',event=>{
      const message=JSON.parse(event.data);
      if(process.env.SYSML_CDP_DEBUG) console.error('CDP recibido',String(event.data).slice(0,200));
      if(!message.id) return;
      const pending=this.pending.get(message.id);
      if(!pending) return;
      this.pending.delete(message.id);
      if(message.error) pending.reject(new Error(message.error.message));
      else pending.resolve(message.result);
    });
    if(process.env.SYSML_CDP_DEBUG){
      this.socket.addEventListener('error',event=>console.error('CDP WebSocket',event.message));
      this.socket.addEventListener('close',event=>console.error('CDP cerrado',event.code,event.reason));
    }
  }
  async open(){
    if(this.socket.readyState===WebSocket.OPEN) return;
    await new Promise((resolveOpen,rejectOpen)=>{
      this.socket.addEventListener('open',resolveOpen,{once:true});
      this.socket.addEventListener('error',rejectOpen,{once:true});
    });
  }
  async send(method,params={}){
    const id=++this.sequence;
    if(process.env.SYSML_CDP_DEBUG) console.error('CDP enviado',id,method);
    return await new Promise((resolveSend,rejectSend)=>{
      const timer=setTimeout(()=>{this.pending.delete(id);rejectSend(new Error(`CDP ${method}: sin respuesta`));},15_000);
      this.pending.set(id,{resolve:value=>{clearTimeout(timer);resolveSend(value);},
        reject:error=>{clearTimeout(timer);rejectSend(error);}});
      this.socket.send(JSON.stringify({id,method,params}));
    });
  }
  async evaluate(expression){
    const result=await this.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    if(result.exceptionDetails) throw new Error(result.exceptionDetails.text);
    return result.result.value;
  }
  async navigate(url){await this.send('Page.navigate',{url});}
  close(){this.socket.close();}
}

async function openBrowser(url){
  const profile=join(work,'navegador');
  const child=spawn(chrome,['--headless=new','--no-sandbox','--disable-gpu','--disable-gpu-sandbox',
    '--disable-features=Vulkan,UseSkiaRenderer','--no-first-run','--no-default-browser-check',
    `--user-data-dir=${profile}`,'--remote-debugging-port=0',url],
  {stdio:['ignore','ignore','pipe'],windowsHide:true});
  if(process.env.SYSML_CDP_DEBUG){
    child.stderr.on('data',chunk=>console.error('Navegador',String(chunk).slice(0,500)));
    child.on('exit',code=>console.error('Navegador terminado',code));
  }
  const port=await waitFor(()=>{
    const path=join(profile,'DevToolsActivePort');
    return existsSync(path)?Number(readFileSync(path,'utf8').split(/\r?\n/u)[0]):null;
  },15_000);
  const target=await waitFor(async()=>{
    const list=await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    return list.find(item=>item.type==='page'&&item.url.startsWith(url));
  },15_000);
  const cdp=new Cdp(target.webSocketDebuggerUrl);
  await cdp.open();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('DOM.enable');
  return {child,cdp};
}

async function upload(cdp,files,profile,missing=[],dependencies=[],complete=true){
  await selectFiles(cdp,files);
  await cdp.evaluate(`(()=>{
    document.querySelector('#perfil').value=${JSON.stringify(JSON.stringify(profile))};
    document.querySelector('#ausentes').value=${JSON.stringify(missing.join('\n'))};
    document.querySelector('#dependencias').value=${JSON.stringify(JSON.stringify(dependencies))};
    document.querySelector('#completo').checked=${complete};
    document.querySelector('#analisis').requestSubmit();
  })()`);
  return await waitFor(async()=>{
    const path=await cdp.evaluate('location.pathname');
    return /^\/ejecuciones\/[0-9a-f-]{36}$/u.test(path)?path.split('/')[2]:null;
  });
}

async function selectFiles(cdp,files){
  await waitFor(()=>cdp.evaluate('Boolean(document.querySelector("#archivos"))'));
  const {root:document}=await cdp.send('DOM.getDocument');
  const {nodeId}=await cdp.send('DOM.querySelector',{nodeId:document.nodeId,selector:'#archivos'});
  assert.ok(nodeId);
  await cdp.send('DOM.setFileInputFiles',{nodeId,files});
  await cdp.evaluate(`document.querySelector('#archivos').dispatchEvent(new Event('change',{bubbles:true}))`);
}

let server,browser,failedServer,mockAi;
try{
  if(!realLocalAi) mockAi=await startMockAi();
  server=await startServer(resolve(process.argv[2]),join(work,'datos'),realLocalAi?
    {OPENAI_API_KEY:'',SYSML_IA_PROVEEDOR:'ollama',
      SYSML_IA_MODELO:process.env.SYSML_IA_MODELO||'qwen3.5:9b-text-q4'}:
    {OPENAI_API_KEY:'clave-de-prueba',SYSML_IA_ENDPOINT:mockAi.url});
  browser=await openBrowser(server.url);
  const cdp=browser.cdp;
  const profile=JSON.parse(readFileSync(join(root,'contratos','ejemplos','perfil-valido.json'),'utf8'));
  const fixture=name=>{
    const dir=join(root,'motor','controles-e01-completa',name);
    const manifest=JSON.parse(readFileSync(join(dir,'revision.json'),'utf8'));
    return {files:manifest.archivos.filter(item=>item.estado==='presente').map(item=>join(dir,item.ruta)),
      missing:manifest.archivos.filter(item=>item.estado==='ausente').map(item=>item.ruta),
      dependencies:manifest.dependencias};
  };
  const full=fixture('base');
  const completeId=await upload(cdp,full.files,profile,full.missing,full.dependencies);
  const completeText=await cdp.evaluate('document.body.innerText');
  assert.match(completeText,/Resultados/u);
  assert.match(completeText,/Cobertura/u);
  assert.match(completeText,/Comparar ejecuciones/u);
  const controls=await cdp.evaluate(`({hallazgos:document.querySelectorAll('#filas-hallazgos tr[data-hallazgo]').length,
    filtros:document.querySelectorAll('#filtros-hallazgos input[data-filtro]').length,
    fuentes:document.querySelectorAll('a.fuente').length})`);
  assert.ok(controls.hallazgos>0&&controls.filtros>0&&controls.fuentes>0);
  const contextVisible=await cdp.evaluate(`(()=>{
    const details=document.querySelector('#filas-hallazgos .contexto-elemento');
    details.querySelector('summary').click();
    return details.open&&['Identidad:','Tipo:','Nombre:','Relaciones interpretadas:']
      .every(label=>details.innerText.includes(label));
  })()`);
  assert.ok(contextVisible,'RF-18: falta contexto del elemento al abrir el hallazgo');
  const filterCheck=await cdp.evaluate(`(()=>{
    const rows=[...document.querySelectorAll('#filas-hallazgos tr[data-hallazgo]')];
    const form=document.querySelector('#filtros-hallazgos');
    const inputs=[...form.querySelectorAll('input[data-filtro]')];
    const clear=()=>{for(const input of inputs)input.checked=false;form.dispatchEvent(new Event('change',{bubbles:true}));};
    const pick=(key,value)=>{const input=inputs.find(item=>item.dataset.filtro===key&&item.value===value);
      input.checked=true;input.dispatchEvent(new Event('change',{bubbles:true}));};
    const equal=expected=>rows.every(row=>row.hidden===!expected.includes(row));
    const singles=[];
    for(const key of ['categoria','regla','elemento']){
      clear();const value=rows[0].dataset[key];pick(key,value);
      singles.push(equal(rows.filter(row=>row.dataset[key]===value)));
    }
    clear();
    const rule=rows[0].dataset.regla,category=rows[0].dataset.categoria;
    pick('regla',rule);pick('categoria',category);
    const expected=rows.filter(row=>row.dataset.regla===rule&&row.dataset.categoria===category);
    const actual=rows.filter(row=>!row.hidden);
    const count=document.querySelector('#conteo-hallazgos').textContent;
    const combined=equal(expected);
    clear();
    return {singles,combined,total:rows.length,shown:actual.length,count};
  })()`);
  assert.ok(filterCheck.singles.every(Boolean)&&filterCheck.combined);
  assert.ok(filterCheck.shown>0&&filterCheck.shown<filterCheck.total);
  assert.match(filterCheck.count,new RegExp('^'+filterCheck.shown+' de '+filterCheck.total+' hallazgos visibles$','u'));
  await cdp.evaluate(`document.querySelector('a.fuente').click()`);
  assert.ok(await waitFor(()=>cdp.evaluate(`document.querySelector('#visor-fuente')?.open &&
    document.querySelector('#contenido-fuente')?.textContent.includes('   1  ')`)));
  const reportBeforeAi=realLocalAi?
    await fetch(`${server.url}/ejecuciones/${completeId}/informe.json`).then(r=>r.json()):null;
  await cdp.evaluate(`document.querySelector('#visor-fuente').close();
    document.querySelector('.ayuda-ia button[data-ayuda="explicacion"]').click()`);
  assert.ok(await waitFor(()=>cdp.evaluate(`document.querySelector('.fila-ayuda:not([hidden]) .estado-ayuda')
    ?.textContent.startsWith('Contenido generado')`)));
  const helpLayout=await cdp.evaluate(`({
    columnSpan:document.querySelector('.fila-ayuda td')?.colSpan,
    followsFinding:document.querySelector('tr[data-hallazgo]')?.nextElementSibling?.classList.contains('fila-ayuda')
  })`);
  assert.deepEqual(helpLayout,{columnSpan:5,followsFinding:true});
  const helpText=await cdp.evaluate(`document.querySelector('.fila-ayuda:not([hidden])')?.innerText`);
  const expectedLabels=realLocalAi?['Hechos contrastados usados como base','Hipótesis','Qué hacer ahora']:
    ['Hechos contrastados usados como base','Hipótesis','Propuesta','Información insuficiente','Referencia no contrastada'];
  for(const label of expectedLabels)
    assert.ok(helpText.includes(label),`Falta ${label} en la ayuda`);
  assert.ok(!helpText.includes('"elementos_ids"'),'La ayuda repite la evidencia técnica del hallazgo');
  if(realLocalAi){
    const report=await fetch(`${server.url}/ejecuciones/${completeId}/informe.json`).then(r=>r.json());
    assert.deepEqual(report,reportBeforeAi,'La ayuda local cambió el informe guardado');
    console.log(`Navegador: ayuda de Ollama visible; ${helpText.length} caracteres`);
  }else{
    assert.equal(mockAi.state.request.store,false);
    assert.ok(JSON.parse(mockAi.state.request.input[0].content[0].text).hallazgo.id);
    mockAi.state.fail=true;
    await cdp.evaluate(`document.querySelectorAll('.ayuda-ia button[data-ayuda="explicacion"]')[1].click()`);
    assert.ok(await waitFor(()=>cdp.evaluate(`document.querySelectorAll('.fila-ayuda .estado-ayuda')[1]
      ?.textContent.startsWith('No se pudo obtener ayuda')`)));
  }
  assert.match(await cdp.evaluate('document.body.innerText'),/Resultados/u);
  if(!realLocalAi) console.log('Navegador: ayuda separada por categorías; fallo del servicio sin alterar resultados');
  console.log(`Navegador: dron completo de cuatro archivos, diez reglas: ${completeId}`);

  await cdp.navigate(server.url);
  const partial=fixture('tipos_ausentes');
  const partialId=await upload(cdp,partial.files,profile,partial.missing,partial.dependencies);
  await cdp.evaluate(`(()=>{
    const details=[...document.querySelectorAll('details.seccion-desplegable')]
      .find(item=>item.querySelector(':scope > summary')?.textContent.startsWith('Diagnósticos de entrada'));
    details.querySelector('summary').click();
  })()`);
  const partialText=await cdp.evaluate('document.body.innerText');
  assert.match(partialText,/no_evaluable/u);
  assert.match(partialText,/ARCHIVO_AUSENTE/u);
  assert.ok(await cdp.evaluate(`(()=>{
    const row=[...document.querySelectorAll('details.seccion-desplegable')]
      .find(item=>item.querySelector(':scope > summary')?.textContent.startsWith('Diagnósticos de entrada'))
      ?.querySelector('tbody tr');
    return row?.innerText.includes('ARCHIVO_AUSENTE')&&row.innerText.includes('Posición no disponible')
      &&!row.querySelector('a.fuente');
  })()`),'RF-02: el diagnóstico sin posición debe mostrarlo explícitamente');
  const oldRun=await waitFor(()=>cdp.evaluate(`Boolean(document.querySelector('#comparacion-anterior option[value="${completeId}"]'))`));
  assert.equal(oldRun,true);
  await cdp.evaluate(`document.querySelector('#comparacion > summary').click();
    document.querySelector('#comparacion-anterior').value=${JSON.stringify(completeId)};
    document.querySelector('#comparar-ejecuciones').click()`);
  const comparison=await waitFor(async()=>{
    const text=await cdp.evaluate('document.querySelector("#estado-comparacion")?.textContent');
    return text?.startsWith('Comparación:')?text:null;
  });
  assert.match(comparison,/correspondencias/u);
  assert.ok(await cdp.evaluate('document.querySelectorAll("#resultado-comparacion tbody tr").length')>0);
  console.log(`Navegador: dron parcial, historial y comparación visibles: ${partialId}`);

  const [detail,jsonResponse,htmlResponse]=await Promise.all([
    fetch(`${server.url}/api/ejecuciones/${partialId}`).then(response=>response.json()),
    fetch(`${server.url}/ejecuciones/${partialId}/informe.json`),
    fetch(`${server.url}/ejecuciones/${partialId}/informe.html`)]);
  assert.equal(jsonResponse.status,200);
  assert.equal(htmlResponse.status,200);
  const json=await jsonResponse.json(),html=await htmlResponse.text();
  assert.equal(detail.informe.ejecucion.revision_id,json.ejecucion.revision_id);
  assert.ok(html.includes(json.ejecucion.revision_id));
  assert.ok(html.includes(json.cobertura.estado));
  assert.ok(await cdp.evaluate(`Boolean([...document.querySelectorAll('a')].some(a=>a.href.endsWith('/informe.html')))`));
  console.log('Navegador: exportaciones HTML y JSON coherentes con el informe guardado');

  const modifiedDir=join(work,'modificado');mkdirSync(modifiedDir);
  const modifiedFile=join(modifiedDir,'tipos.sysml');
  writeFileSync(modifiedFile,readFileSync(full.files.find(file=>file.endsWith('tipos.sysml')),'utf8')+'\n');
  const modifiedFiles=full.files.map(file=>file.endsWith('tipos.sysml')?modifiedFile:file);
  await cdp.navigate(server.url);
  await selectFiles(cdp,modifiedFiles);
  const changedRevision=await waitFor(()=>cdp.evaluate(`sessionStorage.getItem('sysml-v2-rulechecker:revision-actual')`));
  const originalReport=await fetch(`${server.url}/ejecuciones/${completeId}/informe.json`).then(r=>r.json());
  assert.notEqual(changedRevision,originalReport.ejecucion.revision_id);
  await cdp.navigate(`${server.url}/ejecuciones/${completeId}`);
  assert.ok(await waitFor(()=>cdp.evaluate(`Boolean(document.querySelector('#aviso-revision')&&!document.querySelector('#aviso-revision').hidden)`)));
  await cdp.navigate(server.url);
  const modifiedId=await upload(cdp,modifiedFiles,profile,full.missing,full.dependencies);
  const modifiedReport=await fetch(`${server.url}/ejecuciones/${modifiedId}/informe.json`).then(r=>r.json());
  assert.notEqual(modifiedReport.ejecucion.revision_id,originalReport.ejecucion.revision_id);
  assert.equal((await fetch(`${server.url}/api/ejecuciones/${completeId}/fuente?archivo=tipos.sysml`).then(r=>r.text())),
    readFileSync(full.files.find(file=>file.endsWith('tipos.sysml')),'utf8'));
  await cdp.navigate(server.url);
  await selectFiles(cdp,full.files);
  assert.ok(await waitFor(()=>cdp.evaluate(`sessionStorage.getItem('sysml-v2-rulechecker:revision-actual')===${JSON.stringify(originalReport.ejecucion.revision_id)}`)));
  await cdp.navigate(`${server.url}/ejecuciones/${completeId}`);
  assert.ok(await waitFor(()=>cdp.evaluate(`Boolean(document.querySelector('#aviso-revision')?.hidden)`)));
  console.log('Navegador: edición, aviso de revisión diferente, historial inmutable y restauración del contenido original');

  failedServer=await startServer(join(work,'piloto-inexistente.jar'),join(work,'datos-fallida'));
  await cdp.navigate(failedServer.url);
  const failedId=await upload(cdp,full.files,profile,full.missing,full.dependencies);
  const failedText=await cdp.evaluate('document.body.innerText');
  assert.match(failedText,/Fallo de ejecución/u);
  assert.match(failedText,/No hay resultados ni veredictos/u);
  assert.doesNotMatch(failedText,/Cumple el modelo/u);
  console.log(`Navegador: ejecución fallida mostrada sin veredicto: ${failedId}`);
}finally{
  try {await browser?.cdp.send('Browser.close');} catch { /* El navegador pudo cerrarse antes. */ }
  browser?.cdp.close();
  if(browser?.child.pid){
    try {execFileSync('taskkill',['/PID',String(browser.child.pid),'/T','/F'],{stdio:'ignore',windowsHide:true});}
    catch {browser.child.kill();}
  }
  server?.child.kill();
  failedServer?.child.kill();
  mockAi?.server.close();
  await sleep(500);
  try {rmSync(work,{recursive:true,force:true,maxRetries:10,retryDelay:500});}
  catch(error){console.warn(`No se pudo borrar el perfil temporal del navegador: ${error.message}`);}
}
