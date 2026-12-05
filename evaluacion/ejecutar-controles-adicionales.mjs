import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {copyFileSync,existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';

if(process.argv.length!==5)
  throw new Error('Uso: node evaluacion/ejecutar-controles-adicionales.mjs <jar> <biblioteca> <salida-nueva>');
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const suite=join(root,'evaluacion','controles-adicionales-2026-12-05');
const output=resolve(process.argv[4]),jar=resolve(process.argv[2]),library=resolve(process.argv[3]);
if(existsSync(output))throw new Error('La salida ya existe');
const read=path=>JSON.parse(readFileSync(path,'utf8'));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const seal=read(join(suite,'sellado.json')),labels=read(join(suite,'etiquetas.json'));
for(const file of seal.archivos)
  assert.equal(sha(readFileSync(join(suite,file.ruta))),file.sha256,`Control alterado: ${file.ruta}`);
const work=mkdtempSync(join(tmpdir(),'sysml-controles-adicionales-'));
const cases=[...new Set(labels.etiquetas.map(item=>item.caso))];
function startServer(){
  return new Promise((ok,fail)=>{
    const child=spawn(process.execPath,[join(root,'aplicacion','servidor.mjs'),'--jar',jar,
      '--biblioteca',library,'--datos',work,'--puerto','0'],
    {stdio:['ignore','pipe','pipe'],windowsHide:true,env:{...process.env,OPENAI_API_KEY:''}});
    let stdout='',stderr='';
    const timeout=setTimeout(()=>fail(new Error(`Servidor sin respuesta: ${stderr}`)),15_000);
    child.stdout.on('data',chunk=>{stdout+=chunk;try{
      const line=JSON.parse(stdout.split(/\r?\n/u)[0]);clearTimeout(timeout);ok({child,url:line.url});
    }catch{}});
    child.stderr.on('data',chunk=>{stderr+=chunk;});
    child.on('error',error=>{clearTimeout(timeout);fail(error);});
  });
}
function bodyFor(id){
  const dir=join(suite,'casos',id),manifest=read(join(dir,'revision.json'));
  return {archivos:manifest.archivos.filter(f=>f.estado==='presente').map(f=>({ruta:f.ruta,
      contenido_base64:readFileSync(join(dir,f.ruta)).toString('base64')})),
    archivos_ausentes:manifest.archivos.filter(f=>f.estado==='ausente').map(f=>f.ruta),
    dependencias:manifest.dependencias,ambito_declarado_completo:manifest.ambito_declarado_completo,
    perfil:read(join(dir,'perfil.json'))};
}
function locate(label,report,model){
  const contexts=new Map(report.contextos.map(c=>[c.id,c]));
  const refs=new Map(model.referencias.map(r=>[r.id,r]));
  return report.resultados.filter(result=>{
    if(result.regla!==label.regla)return false;
    const ctx=contexts.get(result.contexto_id),selector=label.selector;
    if(ctx?.clase!==selector.clase)return false;
    if(selector.nombre&&ctx.nombre!==selector.nombre)return false;
    if(selector.nombre_cualificado&&ctx.nombre_cualificado!==selector.nombre_cualificado)return false;
    if(selector.texto_escrito&&refs.get(ctx.id_local)?.texto_escrito!==selector.texto_escrito)return false;
    if(selector.rol&&result.evidencia.valores?.rol!==selector.rol)return false;
    return true;
  });
}
const git=spawnSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8',windowsHide:true});
let server;
try{
  mkdirSync(output,{recursive:true});
  server=await startServer();
  const rows=[];
  for(const id of cases){
    const response=await fetch(`${server.url}/api/analisis`,{method:'POST',
      headers:{'Content-Type':'application/json'},body:JSON.stringify(bodyFor(id))});
    const data=await response.json();
    assert.equal(response.status,200,`${id}: ${JSON.stringify(data)}`);
    assert.equal(data.respuesta.estado,'informe',`${id}: ${JSON.stringify(data.respuesta)}`);
    const dest=join(output,id),source=join(work,data.id_ejecucion,'salida');
    mkdirSync(dest);
    for(const name of ['informe.json','modelo-adaptado.json'])copyFileSync(join(source,name),join(dest,name));
    const report=read(join(dest,'informe.json')),model=read(join(dest,'modelo-adaptado.json'));
    for(const label of labels.etiquetas.filter(item=>item.caso===id)){
      const matches=locate(label,report,model);
      assert.equal(matches.length,1,`${id}/${label.regla}: ${matches.length} contextos`);
      const result=matches[0];
      rows.push({caso:id,regla:label.regla,selector:label.selector,esperado:label.estado,
        observado:result.estado,coincide:result.estado===label.estado,resultado_id:result.id,
        motivo:result.motivo,bloqueos:result.cobertura.bloqueos,
        evidencia:result.evidencia});
      if(label.estado==='no_evaluable')assert.ok(result.cobertura.bloqueos.length,`${id}: no evaluable sin bloqueo`);
    }
    console.log(`${id}: ${report.ejecucion.estado}, ${report.resultados.length} resultados`);
  }
  const comparison={fecha:new Date().toISOString(),commit:git.status===0?git.stdout.trim():null,
    etiquetas_sha256:sha(readFileSync(join(suite,'etiquetas.json'))),
    sellado_sha256:sha(readFileSync(join(suite,'sellado.json'))),
    origen:'Controles adicionales posteriores a las correcciones; no son batería ciega.',
    resumen:{casos:cases.length,etiquetas:rows.length,coinciden:rows.filter(r=>r.coincide).length,
      discrepan:rows.filter(r=>!r.coincide).length},resultados:rows};
  writeFileSync(join(output,'comparacion.json'),JSON.stringify(comparison,null,2)+'\n');
  if(comparison.resumen.discrepan)process.exitCode=1;
  console.log(`${comparison.resumen.coinciden}/${rows.length} controles coinciden`);
}finally{
  server?.child.kill();
  if(work.startsWith(resolve(tmpdir())+sep)&&work.includes(`${sep}sysml-controles-adicionales-`))
    rmSync(work,{recursive:true,force:true,maxRetries:5,retryDelay:200});
}
