import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { reconocerRuta, rutas } from './rutas.mjs';

if(process.argv.length!==4) throw new Error('Uso: node aplicacion/comprobar-integracion.mjs <jar-piloto> <sysml.library>');
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const work=mkdtempSync(join(tmpdir(),'sysml-aplicacion-'));
const read=path=>JSON.parse(readFileSync(path,'utf8'));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');

function fixture(name,profilePath=null){
  const dir=join(root,'motor','controles-e01-completa',name);
  const manifest=read(join(dir,'revision.json'));
  return {archivos:manifest.archivos.filter(file=>file.estado==='presente').map(file=>({
    ruta:file.ruta,contenido_base64:readFileSync(join(dir,file.ruta)).toString('base64')})),
    archivos_ausentes:manifest.archivos.filter(file=>file.estado==='ausente').map(file=>file.ruta),
    dependencias:manifest.dependencias,ambito_declarado_completo:manifest.ambito_declarado_completo,
    perfil:read(profilePath??join(dir,'perfil.json'))};
}

function startServer(){
  return new Promise((resolveStart,rejectStart)=>{
    const child=spawn(process.execPath,[join(root,'aplicacion','servidor.mjs'),'--jar',resolve(process.argv[2]),
      '--biblioteca',resolve(process.argv[3]),'--datos',work,'--puerto','0'],{stdio:['ignore','pipe','pipe'],windowsHide:true});
    let output='',errors='';
    const timeout=setTimeout(()=>rejectStart(new Error(`El servidor no inició: ${errors}`)),15_000);
    child.stdout.on('data',chunk=>{
      output+=chunk;
      const line=output.split(/\r?\n/u)[0];
      if(line){
        try{const info=JSON.parse(line);clearTimeout(timeout);resolveStart({child,url:info.url});}catch{}
      }
    });
    child.stderr.on('data',chunk=>{errors+=chunk;});
    child.on('error',error=>{clearTimeout(timeout);rejectStart(error);});
    child.on('exit',code=>{if(!output){clearTimeout(timeout);rejectStart(new Error(`Servidor terminado (${code}): ${errors}`));}});
  });
}

async function submit(url,body){
  const response=await fetch(`${url}/api/analisis`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  if(response.status!==200) throw new Error(`HTTP ${response.status}: ${await response.text()}`);
  const value=await response.json();
  assert.ok(value.id_ejecucion);
  assert.equal(value.respuesta.id_solicitud,value.id_ejecucion);
  return value;
}

let server;
try{
  assert.deepEqual(reconocerRuta('GET',rutas.ejecucion('12345678-1234-1234-1234-123456789abc')),
    {tipo:'pagina_ejecucion',id:'12345678-1234-1234-1234-123456789abc'});
  assert.equal(reconocerRuta('GET','/api/ejecuciones/no-valido').tipo,'no_encontrada');
  assert.equal(reconocerRuta('GET','/api/ejecuciones/12345678-1234-1234-1234-123456789abc/fuente?archivo=../otro.sysml').tipo,'solicitud_invalida');
  server=await startServer();
  const home=await (await fetch(server.url)).text();
  assert.match(home,/Preparar análisis/u);
  assert.match(home,/Perfil de reglas/u);
  const activeProfile=await (await fetch(`${server.url}${rutas.perfil}`)).json();
  assert.equal(activeProfile.reglas_activas.E01,true);
  console.log('Formulario local: revisión, dependencias y perfil disponibles');

  const completeInput=fixture('base');
  const complete=await submit(server.url,completeInput);
  assert.equal(complete.respuesta.estado,'informe');
  const completeDir=join(work,complete.id_ejecucion);
  const storedManifest=read(join(completeDir,'revision','revision.json'));
  assert.equal(storedManifest.archivos.length,4);
  for(const file of storedManifest.archivos){
    assert.equal(file.sha256,hash(readFileSync(join(completeDir,'revision',file.ruta))));
  }
  const request=read(join(completeDir,'solicitud.json'));
  assert.equal(request.id_solicitud,complete.id_ejecucion);
  assert.equal(request.revision_dir,'revision');
  assert.equal(request.perfil,'perfil.json');
  assert.equal(request.salida_dir,'salida');
  assert.deepEqual(read(join(completeDir,'perfil.json')),completeInput.perfil);
  const listed=await (await fetch(`${server.url}${rutas.ejecuciones}`)).json();
  assert.ok(listed.ejecuciones.some(item=>item.id_ejecucion===complete.id_ejecucion&&item.estado==='informe'));
  const detail=await (await fetch(`${server.url}${rutas.detalle(complete.id_ejecucion)}`)).json();
  assert.equal(detail.id_ejecucion,complete.id_ejecucion);
  assert.equal(detail.revision.archivos.length,4);
  assert.deepEqual(detail.perfil,completeInput.perfil);
  assert.equal(detail.informe.ejecucion.revision_id,detail.modelo.revision.id);
  const completeReport=await (await fetch(`${server.url}${complete.url}/informe.json`)).json();
  const completeModel=await (await fetch(`${server.url}${complete.url}/modelo-adaptado.json`)).json();
  assert.equal(completeReport.ejecucion.estado,'finalizada');
  assert.equal(completeReport.ejecucion.revision_id,completeModel.revision.id);
  assert.equal(completeReport.resumen.por_regla.find(rule=>rule.regla==='E01').estados.cumple,8);
  const completePage=await (await fetch(`${server.url}${complete.url}`)).text();
  assert.match(completePage,/Resultados/u);
  assert.match(completePage,/Cobertura/u);
  assert.match(completePage,/Diagnósticos de entrada/u);
  console.log('Dron completo: solicitud única, cuatro archivos, ambos JSON y resultados visibles');

  const partial=await submit(server.url,fixture('tipos_ausentes'));
  assert.equal(partial.respuesta.estado,'informe');
  const partialReport=await (await fetch(`${server.url}${partial.url}/informe.json`)).json();
  const partialStates=partialReport.resumen.por_regla.find(rule=>rule.regla==='E01').estados;
  assert.equal(partialStates.cumple,4);
  assert.equal(partialStates.no_evaluable,4);
  assert.equal(partialReport.cobertura.estado,'parcial');
  const partialPage=await (await fetch(`${server.url}${partial.url}`)).text();
  assert.match(partialPage,/no_evaluable/u);
  assert.match(partialPage,/ARCHIVO_AUSENTE/u);
  console.log('Dron parcial: resultados evaluables, no evaluables, cobertura y diagnóstico visibles');

  const rejected=await submit(server.url,fixture('base',join(root,'contratos','ejemplos','perfil-invalido.json')));
  assert.equal(rejected.respuesta.estado,'rechazada');
  assert.equal(rejected.respuesta.error.codigo,'PERFIL_INVALIDO');
  assert.equal(existsSync(join(work,rejected.id_ejecucion,'salida')),false);
  const rejectedPage=await (await fetch(`${server.url}${rejected.url}`)).text();
  assert.match(rejectedPage,/Entrada rechazada/u);
  assert.match(rejectedPage,/PERFIL_INVALIDO/u);
  console.log('Perfil inválido: rechazo de entrada visible, sin informe');

  const withE02=fixture('base');
  withE02.perfil.reglas_activas.E02=true;
  const e02=await submit(server.url,withE02);
  assert.equal(e02.respuesta.estado,'informe');
  const e02Report=await (await fetch(`${server.url}${e02.url}/informe.json`)).json();
  assert.ok(e02Report.resultados.some(item=>item.regla==='E02'));
  assert.equal(e02Report.fallos.length,0);
  console.log('E02 activa: la aplicación conserva el informe y muestra sus resultados');

  const reserved=await fetch(`${server.url}${rutas.comparar(complete.id_ejecucion,e02.id_ejecucion)}`);
  assert.equal(reserved.status,501);
  assert.equal((await reserved.json()).codigo,'PENDIENTE_IMPLEMENTACION');
  const invalidQuery=await fetch(`${server.url}${rutas.comparacion}?anterior=no-valido&actual=${e02.id_ejecucion}`);
  assert.equal(invalidQuery.status,400);
  console.log('Rutas compartidas: lista, detalle y perfil activos; comparación reservada y parámetros inválidos rechazados');
}finally{
  server?.child.kill();
  rmSync(work,{recursive:true,force:true});
}
