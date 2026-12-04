import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

if(process.argv.length!==4) throw new Error('Uso: node motor/comprobar-t01-t03.mjs <jar-piloto> <sysml.library>');
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const base=join(root,'motor','controles-e01-completa','base');
const work=mkdtempSync(join(tmpdir(),'sysml-t01-t03-'));
const jar=resolve(process.argv[2]),library=resolve(process.argv[3]);
const read=path=>JSON.parse(readFileSync(path,'utf8'));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const policy=['Requisitos::autonomia','Requisitos::pendienteVerificacion'];

function profile(names=policy){
  const value=read(join(base,'perfil.json'));
  value.nombre='controles-t01-t03';
  value.reglas_activas.T01=true; value.reglas_activas.T03=true;
  value.politicas.T01=names; value.politicas.T03=['Validacion::pruebaAutonomia','Validacion::pruebaHuerfana'];
  return value;
}
function variant(name,edit){
  const target=join(work,name,'revision');
  mkdirSync(dirname(target),{recursive:true});
  cpSync(base,target,{recursive:true});
  const manifest=read(join(target,'revision.json'));
  edit(target,manifest);
  for(const entry of manifest.archivos.filter(item=>item.estado==='presente')){
    entry.sha256=sha(readFileSync(join(target,entry.ruta)));
  }
  writeFileSync(join(target,'revision.json'),`${JSON.stringify(manifest,null,2)}\n`);
  return target;
}
function run(name,revision,config){
  const dir=join(work,name),profilePath=join(dir,'perfil.json'),requestPath=join(dir,'solicitud.json');
  const output=join(dir,'salida');
  mkdirSync(dir,{recursive:true});
  writeFileSync(profilePath,`${JSON.stringify(config,null,2)}\n`);
  writeFileSync(requestPath,JSON.stringify({version_esquema:'1.0.0',id_solicitud:name,
    revision_dir:revision,perfil:profilePath,salida_dir:output}));
  const execution=spawnSync(process.execPath,[join(root,'motor','ejecutar.mjs'),'--solicitud',requestPath,
    '--jar',jar,'--biblioteca',library],{encoding:'utf8',maxBuffer:32_000_000});
  assert.ifError(execution.error);
  assert.equal(execution.status,0,`${name}: ${execution.stderr}\n${execution.stdout}`);
  const lines=execution.stdout.trim().split(/\r?\n/u);
  assert.equal(lines.length,1,`${name}: respuesta stdout`);
  const response=JSON.parse(lines[0]);
  assert.equal(response.estado,'informe');
  const model=read(join(output,'modelo-adaptado.json'));
  const report=read(join(output,'informe.json'));
  const check=spawnSync(process.execPath,[join(root,'contratos','validar.mjs'),'informe',join(output,'informe.json')],
    {encoding:'utf8'});
  assert.equal(check.status,0,`${name}: ${check.stderr}`);
  return {model,report};
}
function result(data,rule,name){
  const matches=data.report.resultados.filter(item=>item.regla===rule&&
    data.report.contextos.find(ctx=>ctx.id===item.contexto_id)?.nombre_cualificado===name);
  assert.equal(matches.length,1,`Resultado de ${name}`);
  return matches[0];
}
function checkEvidence(data,item){
  const ids=new Set([...data.model.elementos,...data.model.relaciones,...data.model.referencias,
    ...data.model.busquedas,...data.model.diagnosticos].map(value=>value.id));
  for(const field of ['elementos_ids','relaciones_ids','referencias_ids','busquedas_ids','diagnosticos_ids']){
    for(const id of item.evidencia[field]) assert.ok(ids.has(id),`Evidencia inexistente ${id}`);
  }
  if(item.estado==='no_evaluable'){
    assert.ok(item.motivo?.codigo);
    assert.ok(item.cobertura.bloqueos.length);
  }
}

try{
 const complete=run('completo',base,profile());
 for(const [rule,name,state] of [['T01','Requisitos::autonomia','cumple'],['T01','Requisitos::pendienteVerificacion','incumple'],['T01','Requisitos::controlSeguro','no_aplicable'],['T03','Validacion::pruebaAutonomia','cumple'],['T03','Validacion::pruebaHuerfana','incumple'],['T03','Validacion::pruebaControl','no_aplicable']]){
   const x=result(complete,rule,name);assert.equal(x.estado,state,rule+' '+name);checkEvidence(complete,x);
   if(state==='incumple') assert.equal(complete.model.busquedas.find(b=>b.id===x.evidencia.busquedas_ids[0]).estado,'exhaustiva');
   if(state==='cumple') {assert.ok(x.evidencia.relaciones_ids.length);assert.ok(x.evidencia.referencias_ids.length);assert.equal(x.evidencia.valores.extremos_observados.length,2);}
 }
 console.log('Dron: v?nculos, ausencias y exclusiones');
 const partial=run('parcial',join(root,'motor','controles-e01-completa','tipos_ausentes'),profile());
 assert.equal(result(partial,'T01','Requisitos::pendienteVerificacion').estado,'no_evaluable');
 assert.equal(result(partial,'T03','Validacion::pruebaHuerfana').estado,'incumple');
 const brokenRevision=variant('rotos',dir=>{
  const path=join(dir,'verificacion.sysml');let text=readFileSync(path,'utf8').replace('satisfy autonomia by dron','satisfy autonomia by inexistente').replace('verify autonomia;','verify inexistente;');writeFileSync(path,text);
 });
 const broken=run('rotos',brokenRevision,profile());
 assert.equal(result(broken,'T01','Requisitos::autonomia').estado,'no_evaluable');
 assert.equal(result(broken,'T03','Validacion::pruebaAutonomia').estado,'no_evaluable');
 assert.equal(result(broken,'T03','Validacion::pruebaHuerfana').estado,'incumple');
 console.log('Dependencia y enlaces rotos: bloqueos acotados');
 const syntaxRevision=variant('sintaxis-local',dir=>{
  const path=join(dir,'verificacion.sysml');let text=readFileSync(path,'utf8');
  text=text.replace('    verification pruebaHuerfana { objective { } }\n','');
  text=text.replace('    verification pruebaAutonomia', '    verification pruebaHuerfana { objective { } }\n    verification pruebaAutonomia');
  writeFileSync(path,text.replace('verify autonomia;','verify ;'));
 });
 const syntaxProfile=profile();syntaxProfile.politicas.T03.push('Validacion::pruebaControl');
 const syntax=run('sintaxis-local',syntaxRevision,syntaxProfile);
 assert.ok(syntax.model.diagnosticos.some(d=>d.clase==='sintaxis'&&d.severidad==='error'));
 assert.equal(result(syntax,'T03','Validacion::pruebaAutonomia').estado,'no_evaluable');
 assert.equal(result(syntax,'T03','Validacion::pruebaHuerfana').estado,'incumple');
 const lost=result(syntax,'T03','Validacion::pruebaControl');
 assert.equal(lost.estado,'no_evaluable'); assert.ok(lost.cobertura.bloqueos.length);
 assert.ok(lost.evidencia.diagnosticos_ids.some(id=>syntax.model.diagnosticos.find(d=>d.id===id)?.clase==='sintaxis'));
 const commentRevision=variant('comentario',dir=>{
  const path=join(dir,'verificacion.sysml');writeFileSync(path,readFileSync(path,'utf8').replace('verification pruebaHuerfana {','verification pruebaHuerfana { /* verify */'));
 });
 const comment=run('comentario',commentRevision,profile());
 assert.equal(result(comment,'T03','Validacion::pruebaHuerfana').estado,'no_evaluable');
 const absent=profile(['Requisitos::fantasma']);absent.politicas.T03=['Validacion::fantasma'];
 const absentReport=run('politica-ausente',base,absent);
 for(const [rule,name] of [['T01','Requisitos::fantasma'],['T03','Validacion::fantasma']]) assert.equal(result(absentReport,rule,name).estado,'no_evaluable');
 const ambiguousRevision=variant('ambigua',(dir,manifest)=>{
  writeFileSync(join(dir,'duplicado.sysml'),'package Requisitos { requirement autonomia; }\npackage Validacion { verification pruebaAutonomia; }\n');
  manifest.archivos.push({ruta:'duplicado.sysml',estado:'presente',sha256:null});
 });
 const amb=profile(['Requisitos::autonomia']);amb.politicas.T03=['Validacion::pruebaAutonomia'];
 const ambiguous=run('ambigua',ambiguousRevision,amb);
 for(const [rule,name] of [['T01','Requisitos::autonomia'],['T03','Validacion::pruebaAutonomia']]) {const x=result(ambiguous,rule,name);assert.equal(x.estado,'no_evaluable');assert.equal(x.evidencia.elementos_ids.length,2);}
 console.log('Pol?ticas ausentes y ambiguas');
 const otherBrokenRevision=variant('otra-satisfaccion-rota',dir=>{
  const path=join(dir,'verificacion.sysml');writeFileSync(path,readFileSync(path,'utf8').replace('satisfy autonomia by dron','satisfy controlSeguro by inexistente'));
 });
 const otherBroken=run('otra-satisfaccion-rota',otherBrokenRevision,profile());
 assert.equal(result(otherBroken,'T01','Requisitos::autonomia').estado,'incumple');
 assert.equal(result(otherBroken,'T01','Requisitos::pendienteVerificacion').estado,'incumple');
 const independent=run('independiente',join(root,'motor','controles-e01-completa','tipo_part_invalido'),profile());
 assert.equal(result(independent,'T01','Requisitos::pendienteVerificacion').estado,'incumple');
 assert.equal(result(independent,'T03','Validacion::pruebaHuerfana').estado,'incumple');
 console.log('Error independiente: ausencias siguen evaluables');
} finally {rmSync(work,{recursive:true,force:true});}
