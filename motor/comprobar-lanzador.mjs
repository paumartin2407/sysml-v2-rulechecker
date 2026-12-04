import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const jar=resolve(process.argv[2]??'');
const library=resolve(process.argv[3]??'');
if(process.argv.length!==4) throw new Error('Uso: node motor/comprobar-lanzador.mjs <jar-piloto> <sysml.library>');
const work=mkdtempSync(join(tmpdir(),'sysml-lanzador-'));
const read=path=>JSON.parse(readFileSync(path,'utf8'));

function invoke(name,revision,profile,expectedCode,expectedState,expectedError=null,selectedJar=jar){
  const requestPath=join(work,`${name}-solicitud.json`), output=join(work,`${name}-salida`);
  writeFileSync(requestPath,JSON.stringify({version_esquema:'1.0.0',id_solicitud:name,
    revision_dir:revision,perfil:profile,salida_dir:output}));
  const result=spawnSync(process.execPath,[join(root,'motor','ejecutar.mjs'),'--solicitud',requestPath,
    '--jar',selectedJar,'--biblioteca',library],{encoding:'utf8',maxBuffer:32_000_000});
  assert.ifError(result.error);
  assert.equal(result.status,expectedCode,`${name}: ${result.stderr}\n${result.stdout}`);
  const lines=result.stdout.trim().split(/\r?\n/u);
  assert.equal(lines.length,1,`${name}: stdout debe tener una sola línea JSON`);
  const response=JSON.parse(lines[0]);
  writeFileSync(join(work,`${name}-respuesta.json`),JSON.stringify(response));
  const validation=spawnSync(process.execPath,[join(root,'contratos','validar.mjs'),'respuesta',
    join(work,`${name}-respuesta.json`)],{encoding:'utf8'});
  assert.equal(validation.status,0,`${name}: ${validation.stderr}`);
  assert.equal(response.id_solicitud,name);
  assert.equal(response.estado,expectedState);
  assert.equal(response.error?.codigo??null,expectedError);
  if(expectedCode===0){
    assert.equal(response.artefactos.modelo,'modelo-adaptado.json');
    assert.equal(response.artefactos.informe,'informe.json');
    const report=read(join(output,'informe.json'));
    const model=read(join(output,'modelo-adaptado.json'));
    assert.equal(report.ejecucion.estado,response.ejecucion_estado);
    assert.equal(report.ejecucion.revision_id,model.revision.id);
    const check=spawnSync(process.execPath,[join(root,'contratos','validar.mjs'),'informe',join(output,'informe.json')],
      {encoding:'utf8'});
    assert.equal(check.status,0,`${name}: ${check.stderr}`);
    return {report,model};
  }
  assert.equal(existsSync(output),false,`${name}: no debe publicar una salida fallida`);
  return null;
}

try{
  const complete=invoke('dron-completo',join(root,'motor','controles-e01-completa','base'),
    join(root,'motor','controles-e01-completa','base','perfil.json'),0,'informe');
  assert.equal(complete.model.revision.archivos.length,4);
  assert.equal(complete.report.ejecucion.estado,'finalizada');
  assert.equal(complete.report.resumen.por_regla.find(r=>r.regla==='E01').estados.cumple,8);
  console.log('Dron de cuatro archivos: una llamada, modelo e informe válidos, E01 8 cumple');

  const partial=invoke('dron-parcial',join(root,'motor','controles-e01-completa','tipos_ausentes'),
    join(root,'motor','controles-e01-completa','tipos_ausentes','perfil.json'),0,'informe');
  const partialE01=partial.report.resumen.por_regla.find(r=>r.regla==='E01').estados;
  assert.equal(partialE01.cumple,4);
  assert.equal(partialE01.no_evaluable,4);
  assert.equal(partial.report.cobertura.estado,'parcial');
  console.log('Revisión parcial: 4 resultados evaluables y 4 no evaluables conservados');

  const empty=invoke('sin-contenido',join(root,'contratos','ejemplos','sin-contenido'),
    join(root,'motor','controles-e01-completa','base','perfil.json'),0,'informe');
  assert.equal(empty.report.ejecucion.estado,'detenida');
  assert.equal(empty.report.cobertura.estado,'sin_contenido');
  assert.equal(empty.report.resultados.length,0);
  assert.ok(empty.report.diagnosticos_entrada.length>0);
  console.log('Modelo sin contenido utilizable: informe detenido, diagnósticos y cero resultados');

  invoke('perfil-invalido',join(root,'motor','controles-e01-completa','base'),
    join(root,'contratos','ejemplos','perfil-invalido.json'),2,'rechazada','PERFIL_INVALIDO');
  console.log('Perfil inválido: respuesta pactada, código de salida 2, sin artefactos');

  invoke('instalacion-invalida',join(root,'motor','controles-e01-completa','base'),
    join(root,'motor','controles-e01-completa','base','perfil.json'),3,'fallida','INSTALACION_INVALIDA',join(work,'jar-inexistente.jar'));
  console.log('Instalación inválida: respuesta pactada, código de salida 3, sin artefactos');

  const withE02=read(join(root,'motor','controles-e01-completa','base','perfil.json'));
  withE02.reglas_activas.E02=true;
  const withE02Path=join(work,'perfil-e02.json');
  writeFileSync(withE02Path,JSON.stringify(withE02));
  const e02=invoke('motor-e02',join(root,'motor','controles-e01-completa','base'),withE02Path,0,'informe');
  assert.ok(e02.report.resultados.some(r=>r.regla==='E02'));
  assert.equal(e02.report.fallos.length,0);
  console.log('E02 activa: informe válido, resultados E02 y ningún fallo interno');
}finally{
  rmSync(work,{recursive:true,force:true});
}
