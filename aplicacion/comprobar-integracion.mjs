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
        try{const info=JSON.parse(line);clearTimeout(timeout);resolveStart({child,url:info.url,errors:()=>errors});}catch{}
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
  const source=await fetch(`${server.url}${rutas.fuente(complete.id_ejecucion,'arquitectura.sysml')}`);
  assert.equal(source.status,200);
  assert.equal(await source.text(),readFileSync(join(completeDir,'revision','arquitectura.sysml'),'utf8'));
  const invalidSource=await fetch(`${server.url}/api/ejecuciones/${complete.id_ejecucion}/fuente?archivo=../otro.sysml`);
  assert.equal(invalidSource.status,400);
  const completeReport=await (await fetch(`${server.url}${complete.url}/informe.json`)).json();
  const completeModel=await (await fetch(`${server.url}${complete.url}/modelo-adaptado.json`)).json();
  assert.equal(completeReport.ejecucion.estado,'finalizada');
  assert.equal(completeReport.ejecucion.revision_id,completeModel.revision.id);
  assert.equal(completeReport.resumen.por_regla.find(rule=>rule.regla==='E01').estados.cumple,8);
  const completePage=await (await fetch(`${server.url}${complete.url}`)).text();
  assert.match(completePage,/Resultados/u);
  assert.match(completePage,/Cobertura/u);
  assert.match(completePage,/Diagnósticos de entrada/u);
  assert.match(completePage,/Comparar ejecuciones/u);
  assert.equal((await fetch(`${server.url}${rutas.resultadosScript}`)).status,200);
  console.log('Dron completo: solicitud única, cuatro archivos, ambos JSON y resultados visibles');

  const singleInput=fixture('base');
  singleInput.archivos=singleInput.archivos.filter(item=>item.ruta==='tipos.sysml');
  singleInput.dependencias=[];
  const single=await submit(server.url,singleInput);
  assert.equal(single.respuesta.estado,'informe');
  assert.equal(read(join(work,single.id_ejecucion,'revision','revision.json')).archivos.length,1);
  console.log('Archivo único: revisión válida y recuperable');

  const partial=await submit(server.url,fixture('tipos_ausentes'));
  assert.equal(partial.respuesta.estado,'informe');
  const partialReport=await (await fetch(`${server.url}${partial.url}/informe.json`)).json();
  const partialStates=partialReport.resumen.por_regla.find(rule=>rule.regla==='E01').estados;
  assert.equal(partialStates.cumple,4);
  assert.equal(partialStates.no_evaluable,4);
  assert.equal(partialReport.cobertura.estado,'parcial');
  const missingSource=await fetch(`${server.url}${rutas.fuente(partial.id_ejecucion,'tipos.sysml')}`);
  assert.equal(missingSource.status,404);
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

  const fullProfile=read(join(root,'contratos','ejemplos','perfil-valido.json'));
  const save=await fetch(`${server.url}${rutas.perfil}`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(fullProfile)});
  assert.equal(save.status,200);
  assert.deepEqual(await save.json(),fullProfile);
  const invalidProfile=structuredClone(fullProfile);
  invalidProfile.politicas.P01[0].atributos=[];
  const badSave=await fetch(`${server.url}${rutas.perfil}`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(invalidProfile)});
  assert.equal(badSave.status,400);
  assert.equal((await badSave.json()).codigo,'PERFIL_INVALIDO');
  assert.deepEqual(await (await fetch(`${server.url}${rutas.perfil}`)).json(),fullProfile);
  const allRules=fixture('base',join(root,'contratos','ejemplos','perfil-valido.json'));
  const ten=await submit(server.url,allRules);
  assert.equal(ten.respuesta.estado,'informe');
  const tenReport=await (await fetch(`${server.url}${rutas.informeJson(ten.id_ejecucion)}`)).json();
  for(const rule of Object.keys(fullProfile.reglas_activas))
    assert.ok(tenReport.resultados.some(item=>item.regla===rule),`Falta ${rule}`);
  assert.deepEqual((await (await fetch(`${server.url}${rutas.detalle(complete.id_ejecucion)}`)).json()).perfil,completeInput.perfil);
  assert.deepEqual(read(join(completeDir,'perfil.json')),completeInput.perfil);
  const history=await (await fetch(`${server.url}${rutas.ejecuciones}`)).json();
  assert.ok(history.ejecuciones.some(item=>item.id_ejecucion===complete.id_ejecucion));
  assert.ok(history.ejecuciones.some(item=>item.id_ejecucion===ten.id_ejecucion));
  const refreshedHome=await (await fetch(server.url)).text();
  assert.match(refreshedHome,/Ejecuciones guardadas/u);
  assert.ok(refreshedHome.includes(complete.id_ejecucion)&&refreshedHome.includes(ten.id_ejecucion));
  console.log('Perfil editable: diez reglas, rechazo sin pérdida e historial con copias originales');

  server.child.kill();
  server=await startServer();
  assert.deepEqual(await (await fetch(`${server.url}${rutas.perfil}`)).json(),fullProfile);
  const recovered=await (await fetch(`${server.url}${rutas.detalle(complete.id_ejecucion)}`)).json();
  assert.deepEqual(recovered.perfil,completeInput.perfil);
  assert.equal(recovered.revision.archivos.length,4);
  console.log('Reinicio: perfil válido y ejecuciones anteriores recuperados');

  const compared=await fetch(`${server.url}${rutas.comparar(complete.id_ejecucion,ten.id_ejecucion)}`);
  const comparedBody=await compared.text();
  assert.equal(compared.status,200,`${comparedBody}\n${server.errors()}`);
  const comparison=JSON.parse(comparedBody);
  assert.equal(comparison.anterior_id,complete.id_ejecucion);
  assert.equal(comparison.actual_id,ten.id_ejecucion);
  assert.ok(Array.isArray(comparison.correspondencias));
  assert.ok(comparison.correspondencias.length>0);
  const htmlResponse=await fetch(`${server.url}${rutas.informeHtml(ten.id_ejecucion)}`);
  assert.equal(htmlResponse.status,200);
  assert.match(htmlResponse.headers.get('content-type'),/text\/html/u);
  const html=await htmlResponse.text();
  assert.ok(html.includes(tenReport.ejecucion.revision_id));
  assert.ok(html.includes(tenReport.cobertura.estado));
  assert.ok(html.includes(String(tenReport.resumen.fallos)));
  for(const item of tenReport.resultados) assert.ok(html.includes(item.regla)&&html.includes(item.estado));
  assert.equal((await fetch(`${server.url}${rutas.informeHtml(rejected.id_ejecucion)}`)).status,404);
  const invalidQuery=await fetch(`${server.url}${rutas.comparacion}?anterior=no-valido&actual=${e02.id_ejecucion}`);
  assert.equal(invalidQuery.status,400);
  console.log('Rutas compartidas: lista, detalle, perfil, comparación y HTML activos; parámetros inválidos rechazados');
}finally{
  server?.child.kill();
  rmSync(work,{recursive:true,force:true});
}
