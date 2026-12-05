import { createHash, randomUUID } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderInicio, renderResultado } from './vistas.mjs';
import { archivoSysmlValido, idEjecucionValido, reconocerRuta, rutas } from './rutas.mjs';
import { detalleEjecucion, fichaEjecucion } from './datos-ejecucion.mjs';
import { compararEjecuciones } from './comparar.mjs';
import { renderInformeHtml } from './exportar.mjs';
import { AyudaNoDisponible, prepararContexto, solicitarAyuda, construirAyuda } from './ayuda-ia.mjs';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const launcher=join(root,'motor','ejecutar.mjs');
const validator=join(root,'contratos','validar.mjs');
const language=JSON.parse(readFileSync(join(root,'config','lenguaje.json'),'utf8')).perfil;
const defaultProfile=JSON.parse(readFileSync(join(root,'motor','controles-e01-completa','base','perfil.json'),'utf8'));
const clientScript=readFileSync(join(root,'aplicacion','app.js'));
const resultsScriptPath=join(root,'aplicacion','resultados.js');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const readJson=path=>JSON.parse(readFileSync(path,'utf8'));
const bodyLimit=25_000_000;

class InputError extends Error {}
const invalid=message=>{throw new InputError(message);};

function parseArgs(args){
  const options={};
  for(let i=0;i<args.length;i+=2){
    if(!['--jar','--biblioteca','--datos','--puerto'].includes(args[i])||!args[i+1]||options[args[i]]){
      throw new Error('Uso: node aplicacion/servidor.mjs --jar JAR --biblioteca BIBLIOTECA [--datos DIRECTORIO] [--puerto N]');
    }
    options[args[i]]=args[i+1];
  }
  if(!options['--jar']||!options['--biblioteca']) throw new Error('Faltan --jar o --biblioteca');
  const port=options['--puerto']===undefined?8765:Number(options['--puerto']);
  if(!Number.isInteger(port)||port<0||port>65535) throw new Error('Puerto inválido');
  return {jar:resolve(options['--jar']),biblioteca:resolve(options['--biblioteca']),
    datos:resolve(options['--datos']??join(homedir(),'.sysml-v2-rulechecker','ejecuciones')),port};
}

function safePath(value){
  if(!archivoSysmlValido(value)){
    invalid('Cada archivo debe tener una ruta relativa .sysml válida');
  }
  return value;
}

function decodeBase64(value){
  if(typeof value!=='string'||value.length%4!==0||!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/u.test(value)){
    invalid('El contenido de un archivo no está codificado en base64 válido');
  }
  return Buffer.from(value,'base64');
}

function prepare(body,dataDir){
  if(!body||typeof body!=='object'||Array.isArray(body)||!Array.isArray(body.archivos)||!body.archivos.length||
    !Array.isArray(body.archivos_ausentes)||!Array.isArray(body.dependencias)||
    typeof body.ambito_declarado_completo!=='boolean'||body.perfil===undefined){
    invalid('Se requieren archivos, ausencias, dependencias, ámbito y perfil');
  }
  const seen=new Set(), files=[];
  for(const item of body.archivos){
    if(!item||typeof item!=='object') invalid('Archivo de entrada inválido');
    const ruta=safePath(item.ruta), key=ruta.toLowerCase();
    if(seen.has(key)) invalid(`Ruta duplicada: ${ruta}`);
    seen.add(key);
    files.push({ruta,bytes:decodeBase64(item.contenido_base64)});
  }
  const absent=[];
  for(const item of body.archivos_ausentes){
    const ruta=safePath(item),key=ruta.toLowerCase();
    if(seen.has(key)) invalid(`Ruta duplicada: ${ruta}`);
    seen.add(key);
    absent.push(ruta);
  }
  const id=randomUUID(),dir=join(dataDir,id),revisionDir=join(dir,'revision');
  mkdirSync(revisionDir,{recursive:true});
  for(const file of files){
    const target=join(revisionDir,...file.ruta.split('/'));
    mkdirSync(dirname(target),{recursive:true});
    writeFileSync(target,file.bytes,{flag:'wx'});
  }
  const manifest={version_esquema:'1.0.0',perfil_lenguaje:language,
    ambito_declarado_completo:body.ambito_declarado_completo,
    archivos:[...files.map(file=>({ruta:file.ruta,estado:'presente',sha256:hash(file.bytes)})),
      ...absent.map(ruta=>({ruta,estado:'ausente',sha256:null}))].sort((a,b)=>a.ruta.localeCompare(b.ruta)),
    dependencias:body.dependencias};
  writeFileSync(join(revisionDir,'revision.json'),`${JSON.stringify(manifest,null,2)}\n`);
  writeFileSync(join(dir,'perfil.json'),`${JSON.stringify(body.perfil,null,2)}\n`);
  writeFileSync(join(dir,'solicitud.json'),`${JSON.stringify({version_esquema:'1.0.0',id_solicitud:id,
    revision_dir:'revision',perfil:'perfil.json',salida_dir:'salida'},null,2)}\n`);
  return {id,dir,revisionDir};
}

function run(command,args){
  return new Promise(resolveResult=>{
    const child=spawn(command,args,{windowsHide:true,stdio:['ignore','pipe','pipe']});
    const out=[],err=[];
    let outSize=0,errSize=0,overflow=false,spawnError=null;
    child.stdout.on('data',chunk=>{out.push(chunk);outSize+=chunk.length;if(outSize>2_000_000){overflow=true;child.kill();}});
    child.stderr.on('data',chunk=>{err.push(chunk);errSize+=chunk.length;if(errSize>20_000_000){overflow=true;child.kill();}});
    child.on('error',error=>{spawnError=error;});
    child.on('close',code=>resolveResult({code:spawnError?null:code,
      stdout:Buffer.concat(out).toString('utf8'),stderr:`${Buffer.concat(err).toString('utf8')}${spawnError?`\n${spawnError.message}`:''}`,overflow}));
  });
}

function validate(kind,path){
  const result=spawnSync(process.execPath,[validator,kind,path],{encoding:'utf8',windowsHide:true,maxBuffer:2_000_000});
  return result.status===0&&!result.error;
}

function listExecutions(dataDir){
  const entries=readdirSync(dataDir,{withFileTypes:true}).filter(item=>item.isDirectory()&&idEjecucionValido(item.name));
  return entries.filter(item=>existsSync(join(dataDir,item.name,'respuesta.json'))).map(item=>{
    const dir=join(dataDir,item.name),response=readJson(join(dir,'respuesta.json'));
    const report=response.estado==='informe'?readJson(join(dir,'salida','informe.json')):null;
    const profile=readJson(join(dir,'perfil.json'));
    return fichaEjecucion(item.name,response,report,profile);
  }).sort((a,b)=>a.id_ejecucion.localeCompare(b.id_ejecucion));
}

function savedReport(dataDir,id){
  const dir=join(dataDir,id),responsePath=join(dir,'respuesta.json');
  if(!existsSync(responsePath)) return null;
  const response=readJson(responsePath);
  if(response.estado!=='informe') return {id_ejecucion:id,respuesta:response,modelo:null,informe:null};
  const modelPath=join(dir,'salida','modelo-adaptado.json'),reportPath=join(dir,'salida','informe.json');
  if(!existsSync(modelPath)||!existsSync(reportPath)||!validate('modelo',modelPath)||!validate('informe',reportPath))
    throw new Error(`Informe guardado inválido: ${id}`);
  return {id_ejecucion:id,respuesta:response,modelo:readJson(modelPath),informe:readJson(reportPath)};
}

function localFailure(id){
  return {version_esquema:'1.0.0',id_solicitud:id,estado:'fallida',ejecucion_estado:null,artefactos:null,
    error:{codigo:'ANALISIS_FALLIDO',etapa:'adaptador',mensaje:'La aplicación no recibió una respuesta o artefactos válidos del proceso local'}};
}

function checkedResponse(runResult,input){
  const lines=runResult.stdout.trim().split(/\r?\n/u);
  if(runResult.overflow||lines.length!==1) return localFailure(input.id);
  let response;
  try{response=JSON.parse(lines[0]);}catch{return localFailure(input.id);}
  const responsePath=join(input.dir,'respuesta-proceso.json');
  writeFileSync(responsePath,JSON.stringify(response));
  if(!validate('respuesta',responsePath)||response.id_solicitud!==input.id||
    runResult.code!==(response.estado==='informe'?0:response.estado==='rechazada'?2:3)) return localFailure(input.id);
  if(response.estado==='informe'){
    const output=join(input.dir,'salida');
    const modelPath=join(output,response.artefactos.modelo),reportPath=join(output,response.artefactos.informe);
    if(!existsSync(modelPath)||!existsSync(reportPath)||!validate('modelo',modelPath)||!validate('informe',reportPath)){
      return localFailure(input.id);
    }
    try{
      const model=readJson(modelPath),report=readJson(reportPath);
      if(report.ejecucion.estado!==response.ejecucion_estado||report.ejecucion.revision_id!==model.revision.id){
        return localFailure(input.id);
      }
    }catch{return localFailure(input.id);}
  }
  return response;
}

function send(res,status,body,type='text/html; charset=utf-8'){
  res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
  res.end(body);
}
function sendJson(res,status,value){send(res,status,JSON.stringify(value),'application/json; charset=utf-8');}

function readBody(req){
  return new Promise((resolveBody,rejectBody)=>{
    const chunks=[];
    let size=0,tooLarge=false;
    req.on('data',chunk=>{size+=chunk.length;if(size>bodyLimit){tooLarge=true;return;}chunks.push(chunk);});
    req.on('end',()=>{
      if(tooLarge) return rejectBody(new InputError('La entrada supera 25 MB'));
      try{resolveBody(JSON.parse(Buffer.concat(chunks).toString('utf8')));}catch{rejectBody(new InputError('El cuerpo debe ser JSON válido'));}
    });
    req.on('error',rejectBody);
  });
}

const options=parseArgs(process.argv.slice(2));
mkdirSync(options.datos,{recursive:true});
const profilePath=join(options.datos,'perfil-actual.json');
if(!existsSync(profilePath)) writeFileSync(profilePath,`${JSON.stringify(defaultProfile,null,2)}\n`,{flag:'wx'});
if(!validate('perfil',profilePath)) throw new Error('El perfil guardado no es válido');
let busy=false;
const server=createServer(async(req,res)=>{
  try{
    const route=reconocerRuta(req.method,req.url);
    if(route.tipo==='inicio') return send(res,200,renderInicio(readJson(profilePath),language,listExecutions(options.datos)));
    if(route.tipo==='formulario_script') return send(res,200,clientScript,'text/javascript; charset=utf-8');
    if(route.tipo==='resultados_script'&&existsSync(resultsScriptPath))
      return send(res,200,readFileSync(resultsScriptPath),'text/javascript; charset=utf-8');
    if(route.tipo==='leer_perfil') return sendJson(res,200,readJson(profilePath));
    if(route.tipo==='guardar_perfil'){
      if(!req.headers['content-type']?.startsWith('application/json')) return sendJson(res,415,{mensaje:'Se requiere JSON'});
      const profile=await readBody(req),temp=join(options.datos,`.perfil-${randomUUID()}.json`);
      try{
        writeFileSync(temp,`${JSON.stringify(profile,null,2)}\n`,{flag:'wx'});
        if(!validate('perfil',temp)) return sendJson(res,400,{codigo:'PERFIL_INVALIDO',mensaje:'El perfil no satisface el esquema o sus dominios'});
        renameSync(temp,profilePath);
        return sendJson(res,200,profile);
      }finally{if(existsSync(temp)) unlinkSync(temp);}
    }
    if(route.tipo==='listar_ejecuciones') return sendJson(res,200,{ejecuciones:listExecutions(options.datos)});
    if(route.tipo==='analisis'){
      if(busy) return sendJson(res,409,{mensaje:'Ya hay un análisis en curso'});
      if(!req.headers['content-type']?.startsWith('application/json')) return sendJson(res,415,{mensaje:'Se requiere JSON'});
      busy=true;
      try{
        const body=await readBody(req);
        const input=prepare(body,options.datos);
        const outcome=await run(process.execPath,[launcher,'--solicitud',join(input.dir,'solicitud.json'),
          '--jar',options.jar,'--biblioteca',options.biblioteca]);
        writeFileSync(join(input.dir,'registro.log'),outcome.stderr);
        const response=checkedResponse(outcome,input);
        writeFileSync(join(input.dir,'respuesta.json'),`${JSON.stringify(response,null,2)}\n`);
        return sendJson(res,200,{id_ejecucion:input.id,url:rutas.ejecucion(input.id),respuesta:response});
      }finally{busy=false;}
    }
    if(route.tipo==='ayuda'){
      if(!req.headers['content-type']?.startsWith('application/json')) return sendJson(res,415,{mensaje:'Se requiere JSON'});
      const request=await readBody(req);
      if(!request||typeof request!=='object'||Array.isArray(request)||
        !['explicacion','sugerencia'].includes(request.tipo)||typeof request.hallazgo_id!=='string'||
        !request.hallazgo_id||Object.keys(request).sort().join(',')!=='hallazgo_id,tipo')
        return sendJson(res,400,{codigo:'SOLICITUD_IA_INVALIDA',mensaje:'Indique un hallazgo y el tipo de ayuda'});
      const stored=savedReport(options.datos,route.id);
      if(!stored) return sendJson(res,404,{mensaje:'No existe esa ejecución'});
      if(!stored.informe) return sendJson(res,409,{codigo:'INFORME_NO_DISPONIBLE',mensaje:'La ejecución no tiene informe'});
      let prepared;
      try {prepared=prepararContexto(stored,request.hallazgo_id,request.tipo);}
      catch {return sendJson(res,400,{codigo:'SOLICITUD_IA_INVALIDA',mensaje:'La solicitud de ayuda es inválida'});}
      if(!prepared) return sendJson(res,404,{codigo:'HALLAZGO_NO_ENCONTRADO',mensaje:'El hallazgo no pertenece a esta ejecución'});
      try{
        const proveedor=process.env.SYSML_IA_PROVEEDOR||'openai';
        const model=process.env.SYSML_IA_MODELO||(proveedor==='ollama'?'qwen3.5:9b-text-q4':'gpt-6-luna');
        const generated=await solicitarAyuda(prepared,{apiKey:process.env.OPENAI_API_KEY,model,
          endpoint:process.env.SYSML_IA_ENDPOINT,proveedor});
        const help=construirAyuda(stored,request.hallazgo_id,request.tipo,generated,model);
        return sendJson(res,200,help);
      }catch(error){
        if(error instanceof AyudaNoDisponible)
          return sendJson(res,503,{codigo:error.codigo,mensaje:error.message,
            id_ejecucion:route.id,hallazgo_id:request.hallazgo_id});
        throw error;
      }
    }
    if(['pagina_ejecucion','detalle_ejecucion','informe_json','modelo_json'].includes(route.tipo)){
      const dir=join(options.datos,route.id),responsePath=join(dir,'respuesta.json');
      if(!existsSync(responsePath)) return sendJson(res,404,{mensaje:'No existe esa ejecución'});
      const response=readJson(responsePath),hasReport=response.estado==='informe';
      if(route.tipo==='informe_json'||route.tipo==='modelo_json'){
        if(!hasReport) return sendJson(res,404,{mensaje:'Esta ejecución no tiene informe'});
        const file=join(dir,'salida',route.tipo==='informe_json'?'informe.json':'modelo-adaptado.json');
        return send(res,200,readFileSync(file),'application/json; charset=utf-8');
      }
      const model=hasReport?readJson(join(dir,'salida','modelo-adaptado.json')):null;
      const report=hasReport?readJson(join(dir,'salida','informe.json')):null;
      if(route.tipo==='detalle_ejecucion') return sendJson(res,200,detalleEjecucion(route.id,response,model,report,
        readJson(join(dir,'perfil.json')),readJson(join(dir,'revision','revision.json'))));
      return send(res,200,renderResultado(route.id,response,model,report));
    }
    if(route.tipo==='fuente'){
      const dir=join(options.datos,route.id),manifestPath=join(dir,'revision','revision.json');
      if(!existsSync(join(dir,'respuesta.json'))) return sendJson(res,404,{mensaje:'No existe esa ejecución'});
      const manifest=readJson(manifestPath),entry=manifest.archivos.find(item=>item.ruta===route.archivo);
      if(!entry||entry.estado!=='presente') return sendJson(res,404,{mensaje:'El archivo no está presente en esta revisión'});
      const revisionDir=join(dir,'revision'),file=join(revisionDir,...route.archivo.split('/'));
      const realRoot=realpathSync(revisionDir),realFile=realpathSync(file),relativeFile=relative(realRoot,realFile);
      if(relativeFile==='..'||relativeFile.startsWith(`..${sep}`)||isAbsolute(relativeFile))
        return sendJson(res,400,{codigo:'PARAMETROS_INVALIDOS',mensaje:'El archivo sale de la revisión'});
      return send(res,200,readFileSync(realFile),'text/plain; charset=utf-8');
    }
    if(route.tipo==='comparacion'){
      const anterior=savedReport(options.datos,route.anterior),actual=savedReport(options.datos,route.actual);
      if(!anterior||!actual) return sendJson(res,404,{mensaje:'No existe alguna de las ejecuciones'});
      if(!anterior.informe||!actual.informe)
        return sendJson(res,409,{codigo:'INFORME_NO_DISPONIBLE',mensaje:'Ambas ejecuciones deben tener informe'});
      return sendJson(res,200,compararEjecuciones(anterior,actual));
    }
    if(route.tipo==='informe_html'){
      const stored=savedReport(options.datos,route.id);
      if(!stored) return sendJson(res,404,{mensaje:'No existe esa ejecución'});
      if(!stored.informe) return sendJson(res,404,{mensaje:'Esta ejecución no tiene informe'});
      return send(res,200,renderInformeHtml(stored));
    }
    if(route.tipo==='solicitud_invalida') return sendJson(res,400,{codigo:'PARAMETROS_INVALIDOS',mensaje:'Parámetros de ruta inválidos'});
    if(route.tipo==='resultados_script')
      return sendJson(res,501,{codigo:'PENDIENTE_IMPLEMENTACION',mensaje:'Esta ruta está reservada en el contrato de la aplicación'});
    return send(res,404,'Página no encontrada','text/plain; charset=utf-8');
  }catch(error){
    if(error instanceof InputError) return sendJson(res,400,{mensaje:error.message});
    console.error(error);
    return sendJson(res,500,{mensaje:'Error interno de la aplicación local'});
  }
});
server.listen(options.port,'127.0.0.1',()=>{
  const address=server.address();
  console.log(JSON.stringify({url:`http://127.0.0.1:${address.port}`}));
});
