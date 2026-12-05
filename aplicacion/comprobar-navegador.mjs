import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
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
  await waitFor(()=>cdp.evaluate('Boolean(document.querySelector("#archivos"))'));
  const {root:document}=await cdp.send('DOM.getDocument');
  const {nodeId}=await cdp.send('DOM.querySelector',{nodeId:document.nodeId,selector:'#archivos'});
  assert.ok(nodeId);
  await cdp.send('DOM.setFileInputFiles',{nodeId,files});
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
  await cdp.evaluate(`document.querySelector('a.fuente').click()`);
  assert.ok(await waitFor(()=>cdp.evaluate(`document.querySelector('#visor-fuente')?.open &&
    document.querySelector('#contenido-fuente')?.textContent.includes('   1  ')`)));
  const reportBeforeAi=realLocalAi?
    await fetch(`${server.url}/ejecuciones/${completeId}/informe.json`).then(r=>r.json()):null;
  await cdp.evaluate(`document.querySelector('#visor-fuente').close();
    document.querySelector('.ayuda-ia button[data-ayuda="explicacion"]').click()`);
  assert.ok(await waitFor(()=>cdp.evaluate(`document.querySelector('.ayuda-ia .estado-ayuda')?.textContent.startsWith('Ayuda recibida')`)));
  const helpText=await cdp.evaluate(`document.querySelector('.ayuda-ia .respuesta-ayuda')?.innerText`);
  const expectedLabels=realLocalAi?['Hechos contrastados','Hipótesis','propuesta']:
    ['Hechos contrastados','Hipótesis','propuesta','Información insuficiente','Referencia no contrastada'];
  for(const label of expectedLabels)
    assert.ok(helpText.includes(label),`Falta ${label} en la ayuda`);
  if(realLocalAi){
    const report=await fetch(`${server.url}/ejecuciones/${completeId}/informe.json`).then(r=>r.json());
    assert.deepEqual(report,reportBeforeAi,'La ayuda local cambió el informe guardado');
    console.log(`Navegador: ayuda de Ollama visible; ${helpText.length} caracteres`);
  }else{
    assert.equal(mockAi.state.request.store,false);
    assert.ok(JSON.parse(mockAi.state.request.input[0].content[0].text).hallazgo.id);
    mockAi.state.fail=true;
    await cdp.evaluate(`document.querySelector('.ayuda-ia button[data-ayuda="sugerencia"]').click()`);
    assert.ok(await waitFor(()=>cdp.evaluate(`document.querySelector('.ayuda-ia .estado-ayuda')?.textContent.startsWith('No se pudo obtener ayuda')`)));
  }
  assert.match(await cdp.evaluate('document.body.innerText'),/Resultados/u);
  if(!realLocalAi) console.log('Navegador: ayuda separada por categorías; fallo del servicio sin alterar resultados');
  console.log(`Navegador: dron completo de cuatro archivos, diez reglas: ${completeId}`);

  await cdp.navigate(server.url);
  const partial=fixture('tipos_ausentes');
  const partialId=await upload(cdp,partial.files,profile,partial.missing,partial.dependencies);
  const partialText=await cdp.evaluate('document.body.innerText');
  assert.match(partialText,/no_evaluable/u);
  assert.match(partialText,/ARCHIVO_AUSENTE/u);
  const oldRun=await waitFor(()=>cdp.evaluate(`Boolean(document.querySelector('#comparacion-anterior option[value="${completeId}"]'))`));
  assert.equal(oldRun,true);
  await cdp.evaluate(`document.querySelector('#comparacion-anterior').value=${JSON.stringify(completeId)};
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
