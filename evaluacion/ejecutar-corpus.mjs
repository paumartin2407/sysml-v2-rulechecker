import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

if(![5,6].includes(process.argv.length))
  throw new Error('Uso: node evaluacion/ejecutar-corpus.mjs <jar-piloto> <sysml.library> <directorio-salida> [--casos=base,modulos_ausentes]');
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const jar=resolve(process.argv[2]),library=resolve(process.argv[3]),output=resolve(process.argv[4]);
if(existsSync(output)) throw new Error('El directorio de salida ya existe; la evaluación no sobrescribe resultados');
const sealed=spawnSync(process.execPath,[join(root,'evaluacion','verificar-corpus.mjs')],
  {cwd:root,encoding:'utf8',windowsHide:true});
if(sealed.status!==0) throw new Error(`El corpus no supera el sellado: ${sealed.stderr||sealed.stdout}`);
const read=path=>JSON.parse(readFileSync(path,'utf8'));
const hash=path=>createHash('sha256').update(readFileSync(path)).digest('hex');
const allCases=read(join(root,'evaluacion','etiquetas.json')).casos.map(item=>item.id);
const selected=process.argv[5];
if(selected&&!selected.startsWith('--casos=')) throw new Error('La selección debe usar --casos=');
const cases=selected?selected.slice('--casos='.length).split(','):allCases;
if(!cases.length||cases.some(id=>!allCases.includes(id))||new Set(cases).size!==cases.length)
  throw new Error('La selección de casos no es válida');
const git=spawnSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8',windowsHide:true});
const java=spawnSync('java',['-version'],{encoding:'utf8',windowsHide:true});
const work=mkdtempSync(join(tmpdir(),'sysml-aceptacion-'));

function startServer(){
  return new Promise((resolveStart,rejectStart)=>{
    const child=spawn(process.execPath,[join(root,'aplicacion','servidor.mjs'),'--jar',jar,
      '--biblioteca',library,'--datos',join(work,'ejecuciones'),'--puerto','0'],
    {stdio:['ignore','pipe','pipe'],windowsHide:true,env:{...process.env,OPENAI_API_KEY:''}});
    let stdout='',stderr='';
    const timer=setTimeout(()=>rejectStart(new Error(`Servidor sin respuesta: ${stderr}`)),15_000);
    child.stdout.on('data',chunk=>{
      stdout+=chunk;
      try {const info=JSON.parse(stdout.split(/\r?\n/u)[0]);clearTimeout(timer);resolveStart({child,url:info.url,errors:()=>stderr});}
      catch { /* Primera línea incompleta. */ }
    });
    child.stderr.on('data',chunk=>{stderr+=chunk;});
    child.on('error',error=>{clearTimeout(timer);rejectStart(error);});
  });
}

function bodyFor(id){
  const dir=join(root,'evaluacion','casos',id),manifest=read(join(dir,'revision.json'));
  return {archivos:manifest.archivos.filter(item=>item.estado==='presente').map(item=>({
      ruta:item.ruta,contenido_base64:readFileSync(join(dir,...item.ruta.split('/'))).toString('base64')})),
    archivos_ausentes:manifest.archivos.filter(item=>item.estado==='ausente').map(item=>item.ruta),
    dependencias:manifest.dependencias,ambito_declarado_completo:manifest.ambito_declarado_completo,
    perfil:read(join(dir,'perfil.json'))};
}

let server;
try{
  mkdirSync(output,{recursive:true});
  server=await startServer();
  const metadata={fecha:new Date().toISOString(),commit:git.status===0?git.stdout.trim():null,
    node:process.version,java:(java.stderr||java.stdout).trim().split(/\r?\n/u)[0],
    plataforma:`${process.platform} ${process.arch}`,jar_sha256:hash(jar),
    lenguaje:read(join(root,'config','lenguaje.json')),
    corpus_sha256:hash(join(root,'evaluacion','sellado.json')),
    etiquetado_sha256:hash(join(root,'evaluacion','etiquetas.json')),
    origen:'aplicacion-local-http',ia:'desactivada',casos:[]};
  for(const id of cases){
    const start=performance.now();
    const response=await fetch(`${server.url}/api/analisis`,{method:'POST',
      headers:{'Content-Type':'application/json'},body:JSON.stringify(bodyFor(id))});
    const data=await response.json();
    assert.equal(response.status,200,`${id}: ${JSON.stringify(data)}`);
    assert.equal(data.respuesta.estado,'informe',`${id}: ${JSON.stringify(data.respuesta)}`);
    const elapsed=Math.round(performance.now()-start);
    const stored=join(work,'ejecuciones',data.id_ejecucion),dest=join(output,id);
    mkdirSync(dest);
    for(const [name,source] of [['respuesta.json',join(stored,'respuesta.json')],
      ['modelo-adaptado.json',join(stored,'salida','modelo-adaptado.json')],
      ['informe.json',join(stored,'salida','informe.json')]]) copyFileSync(source,join(dest,name));
    const report=read(join(dest,'informe.json'));
    metadata.casos.push({id,id_ejecucion:data.id_ejecucion,revision_id:report.ejecucion.revision_id,
      ejecucion_estado:report.ejecucion.estado,cobertura:report.cobertura.estado,
      duracion_ms:elapsed,resultados:report.resultados.length,hallazgos:report.hallazgos.length,
      fallos:report.fallos.length,sha256:{modelo:hash(join(dest,'modelo-adaptado.json')),
        informe:hash(join(dest,'informe.json'))}});
    writeFileSync(join(output,'ejecuciones.json'),`${JSON.stringify(metadata,null,2)}\n`);
    console.log(`${id}: ${report.ejecucion.estado}, ${report.resultados.length} resultados, ${elapsed} ms`);
  }
}finally{
  server?.child.kill();
  if(work.startsWith(resolve(tmpdir())+sep)&&work.includes(`${sep}sysml-aceptacion-`))
    rmSync(work,{recursive:true,force:true,maxRetries:5,retryDelay:200});
}
