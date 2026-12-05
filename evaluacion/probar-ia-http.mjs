import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';

if(process.argv.length!==5)
  throw new Error('Uso: node evaluacion/probar-ia-http.mjs <jar> <biblioteca> <salida>');
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),output=resolve(process.argv[4]);
const work=mkdtempSync(join(tmpdir(),'sysml-ia-http-'));
const read=path=>JSON.parse(readFileSync(path,'utf8'));
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const model=process.env.SYSML_IA_MODELO||'qwen3.5:9b-text-q4';
let server,failedServer;
function startServer(extraEnv={}){
  return new Promise((ok,fail)=>{
    const child=spawn(process.execPath,[join(root,'aplicacion','servidor.mjs'),'--jar',resolve(process.argv[2]),
      '--biblioteca',resolve(process.argv[3]),'--datos',work,'--puerto','0'],
    {stdio:['ignore','pipe','pipe'],windowsHide:true,env:{...process.env,OPENAI_API_KEY:'',
      SYSML_IA_PROVEEDOR:'ollama',SYSML_IA_MODELO:model,...extraEnv}});
    let stdout='',stderr='';
    const timeout=setTimeout(()=>fail(new Error(`Servidor sin respuesta: ${stderr}`)),15_000);
    child.stdout.on('data',chunk=>{stdout+=chunk;try{
      const line=JSON.parse(stdout.split(/\r?\n/u)[0]);clearTimeout(timeout);ok({child,url:line.url,errors:()=>stderr});
    }catch{}});
    child.stderr.on('data',chunk=>{stderr+=chunk;});
    child.on('error',error=>{clearTimeout(timeout);fail(error);});
  });
}
try{
  server=await startServer();
  const dir=join(root,'evaluacion','casos','base'),manifest=read(join(dir,'revision.json'));
  const input={archivos:manifest.archivos.filter(f=>f.estado==='presente').map(f=>({ruta:f.ruta,
      contenido_base64:readFileSync(join(dir,f.ruta)).toString('base64')})),
    archivos_ausentes:[],dependencias:manifest.dependencias,
    ambito_declarado_completo:manifest.ambito_declarado_completo,perfil:read(join(dir,'perfil.json'))};
  const analysis=await fetch(`${server.url}/api/analisis`,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify(input)}).then(r=>r.json());
  assert.equal(analysis.respuesta.estado,'informe');
  const id=analysis.id_ejecucion;
  const before=await fetch(`${server.url}/ejecuciones/${id}/informe.json`).then(r=>r.json());
  const finding=before.hallazgos.find(h=>h.regla==='T02'&&before.resultados.find(r=>r.id===h.resultado_id)?.estado==='incumple');
  assert.ok(finding,'Falta hallazgo T02 incumple');
  const start=performance.now();
  const answer=await fetch(`${server.url}/api/ejecuciones/${id}/ayuda`,{method:'POST',
    headers:{'Content-Type':'application/json'},body:JSON.stringify({hallazgo_id:finding.id,tipo:'sugerencia'})});
  const help=await answer.json();
  assert.equal(answer.status,200,JSON.stringify(help));
  assert.ok(help.entradas.some(e=>e.pregunta==='importancia'));
  assert.ok(help.entradas.some(e=>e.pregunta==='abordaje'));
  const helpMs=Math.round(performance.now()-start);
  const after=await fetch(`${server.url}/ejecuciones/${id}/informe.json`).then(r=>r.json());
  assert.deepEqual(after,before,'La ayuda cambió el informe determinista');
  failedServer=await startServer({SYSML_IA_ENDPOINT:'http://127.0.0.1:65500/api/chat'});
  const unavailable=await fetch(`${failedServer.url}/api/ejecuciones/${id}/ayuda`,{method:'POST',
    headers:{'Content-Type':'application/json'},body:JSON.stringify({hallazgo_id:finding.id,tipo:'explicacion'})});
  const failure=await unavailable.json();
  assert.equal(unavailable.status,503);
  assert.equal(failure.codigo,'IA_NO_DISPONIBLE');
  const afterFailure=await fetch(`${failedServer.url}/ejecuciones/${id}/informe.json`).then(r=>r.json());
  assert.deepEqual(afterFailure,before,'El fallo de IA cambió el informe determinista');
  const record={modelo:model,proveedor:'ollama',caso:'base',regla:'T02',
    duracion_ayuda_ms:helpMs,informe_sha256_antes:hash(before),
    informe_sha256_despues:hash(after),informe_sha256_tras_fallo:hash(afterFailure),
    fallo_ia_http:unavailable.status,fallo_ia_codigo:failure.codigo,hallazgo_id:finding.id,ayuda:help};
  mkdirSync(dirname(output),{recursive:true});
  writeFileSync(output,JSON.stringify(record,null,2)+'\n');
  console.log(`HTTP local: informe intacto tras ayuda y fallo 503; ${help.entradas.length} entradas`);
}finally{
  server?.child.kill();
  failedServer?.child.kill();
  if(work.startsWith(resolve(tmpdir())+sep)&&work.includes(`${sep}sysml-ia-http-`))
    rmSync(work,{recursive:true,force:true,maxRetries:5,retryDelay:200});
}
