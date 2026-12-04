import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

if(process.argv.length!==4) throw new Error('Uso: node motor/comprobar-diez-reglas.mjs <jar-piloto> <sysml.library>');
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const work=mkdtempSync(join(tmpdir(),'sysml-diez-reglas-'));
const jar=resolve(process.argv[2]),library=resolve(process.argv[3]);
const rules=['E01','E02','E03','E04','E05','T01','T02','T03','P01','P02'];
const read=path=>JSON.parse(readFileSync(path,'utf8'));

function run(name,revision){
  const dir=join(work,name),requestPath=join(dir,'solicitud.json'),output=join(dir,'salida');
  const profile=join(root,'contratos','ejemplos','perfil-valido.json');
  mkdirSync(dir,{recursive:true});
  writeFileSync(requestPath,JSON.stringify({version_esquema:'1.0.0',id_solicitud:name,
    revision_dir:revision,perfil:profile,salida_dir:output}));
  const execution=spawnSync(process.execPath,[join(root,'motor','ejecutar.mjs'),'--solicitud',requestPath,
    '--jar',jar,'--biblioteca',library],{encoding:'utf8',maxBuffer:32_000_000});
  assert.ifError(execution.error);
  assert.equal(execution.status,0,`${name}: ${execution.stderr}\n${execution.stdout}`);
  const lines=execution.stdout.trim().split(/\r?\n/u);
  assert.equal(lines.length,1);
  const response=JSON.parse(lines[0]);
  assert.equal(response.estado,'informe');
  const report=read(join(output,'informe.json')),model=read(join(output,'modelo-adaptado.json'));
  const valid=spawnSync(process.execPath,[join(root,'contratos','validar.mjs'),'informe',join(output,'informe.json')],
    {encoding:'utf8'});
  assert.equal(valid.status,0,`${name}: ${valid.stderr}`);
  assert.equal(report.ejecucion.estado,'finalizada');
  assert.equal(report.ejecucion.revision_id,model.revision.id);
  assert.deepEqual(report.reglas_no_seleccionadas,[]);
  for(const rule of rules) assert.ok(report.resultados.some(item=>item.regla===rule),`${name}: falta ${rule}`);
  return {report,model};
}
function subject(data,rule,name){
  const matches=data.report.resultados.filter(item=>item.regla===rule&&
    data.report.contextos.find(ctx=>ctx.id===item.contexto_id)?.nombre_cualificado===name);
  assert.equal(matches.length,1,`${rule} ${name}: resultado único`);
  return matches[0];
}

try{
  const base=run('dron-completo',join(root,'motor','controles-e01-completa','base'));
  for(const rule of ['E01','E02','E03','E04','E05']){
    assert.ok(base.report.resultados.some(item=>item.regla===rule&&item.estado==='cumple'),`${rule}: falta control favorable`);
  }
  assert.equal(subject(base,'T01','Requisitos::autonomia').estado,'cumple');
  assert.equal(subject(base,'T01','Requisitos::controlSeguro').estado,'incumple');
  assert.equal(subject(base,'T02','Requisitos::autonomia').estado,'cumple');
  assert.equal(subject(base,'T02','Requisitos::pendienteVerificacion').estado,'incumple');
  assert.equal(subject(base,'T03','Validacion::pruebaAutonomia').estado,'cumple');
  assert.equal(subject(base,'T03','Validacion::pruebaHuerfana').estado,'incumple');
  assert.equal(subject(base,'P01','Arquitectura::Dron').estado,'cumple');
  for(const name of ['motor','control']) assert.equal(subject(base,'P02',`Arquitectura::Dron::${name}`).estado,'cumple');
  assert.equal(subject(base,'P02','Arquitectura::Dron::bateria').estado,'incumple');
  console.log('Dron completo: diez reglas activas, vínculos y ausencias con estados esperados');

  const partial=run('dron-parcial',join(root,'motor','controles-e01-completa','tipos_ausentes'));
  assert.equal(subject(partial,'T02','Requisitos::autonomia').estado,'cumple');
  assert.equal(subject(partial,'T02','Requisitos::pendienteVerificacion').estado,'no_evaluable');
  assert.ok(partial.report.resultados.some(item=>item.regla==='E05'&&item.estado==='no_evaluable'));
  assert.ok(partial.report.resultados.some(item=>item.estado==='cumple'));
  assert.equal(partial.report.cobertura.estado,'parcial');
  console.log('Dron parcial: resultados demostrables conservados y dependencias bloqueadas');

  const independent=run('error-independiente',join(root,'motor','controles-e01-completa','tipo_part_invalido'));
  assert.equal(subject(independent,'T02','Requisitos::pendienteVerificacion').estado,'incumple');
  assert.equal(subject(independent,'P01','Arquitectura::Dron').estado,'cumple');
  assert.ok(independent.report.resultados.some(item=>item.regla==='E05'&&item.estado==='incumple'));
  console.log('Error independiente: T02 y P01 siguen evaluándose sin falsos bloqueos');
}finally{
  rmSync(work,{recursive:true,force:true});
}
