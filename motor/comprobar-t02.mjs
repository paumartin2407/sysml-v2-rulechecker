import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

if(process.argv.length!==4) throw new Error('Uso: node motor/comprobar-t02.mjs <jar-piloto> <sysml.library>');
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const base=join(root,'motor','controles-e01-completa','base');
const work=mkdtempSync(join(tmpdir(),'sysml-t02-'));
const jar=resolve(process.argv[2]),library=resolve(process.argv[3]);
const read=path=>JSON.parse(readFileSync(path,'utf8'));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const policy=['Requisitos::autonomia','Requisitos::pendienteVerificacion'];

function profile(names=policy){
  const value=read(join(base,'perfil.json'));
  value.nombre='controles-t02';
  value.reglas_activas.T02=true;
  value.politicas.T02=names;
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
function result(data,name){
  const matches=data.report.resultados.filter(item=>item.regla==='T02'&&
    data.report.contextos.find(ctx=>ctx.id===item.contexto_id)?.nombre_cualificado===name);
  assert.equal(matches.length,1,`Resultado T02 de ${name}`);
  return matches[0];
}
function search(data,subject){
  const req=data.model.elementos.find(item=>item.metatipo==='RequirementUsage'&&item.nombre_cualificado===subject);
  assert.ok(req,`Requisito ${subject}`);
  const proof=data.model.busquedas.find(item=>item.id===`b:verify:req:${req.id}`);
  assert.ok(proof,`Certificado T02 para ${subject}`);
  return proof;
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
  const positive=result(complete,'Requisitos::autonomia');
  assert.equal(positive.estado,'cumple');
  assert.equal(positive.evidencia.relaciones_ids.length,1);
  assert.equal(positive.evidencia.referencias_ids.length,1);
  assert.equal(positive.evidencia.valores.extremos_resueltos.length,2);
  assert.ok(positive.evidencia.elementos_ids.some(id=>complete.model.elementos.find(e=>e.id===id)?.metatipo==='VerificationCaseUsage'));
  const witness=complete.model.relaciones.find(relation=>relation.id===positive.evidencia.relaciones_ids[0]);
  const requirementEnd=witness.extremos.find(end=>end.rol==='requisito');
  const caseEnd=witness.extremos.find(end=>end.rol==='caso_verificacion');
  assert.equal(complete.model.elementos.find(e=>e.id===requirementEnd.destino_id)?.nombre_cualificado,'Requisitos::autonomia');
  assert.equal(complete.model.elementos.find(e=>e.id===caseEnd.destino_id)?.metatipo,'VerificationCaseUsage');
  assert.equal(complete.model.referencias.find(ref=>ref.id===requirementEnd.referencia_id)?.estado,'resuelta_modelo');
  checkEvidence(complete,positive);
  const absent=result(complete,'Requisitos::pendienteVerificacion');
  assert.equal(absent.estado,'incumple');
  const closure=search(complete,'Requisitos::pendienteVerificacion');
  assert.equal(closure.estado,'exhaustiva');
  assert.equal(closure.candidatos.length,0);
  assert.equal(closure.archivos_consultados.length,4);
  assert.equal(closure.pruebas.dependencias_resueltas.length,closure.dependencias_consultadas.length);
  assert.deepEqual(absent.evidencia.busquedas_ids,[closure.id]);
  checkEvidence(complete,absent);
  const outside=result(complete,'Requisitos::controlSeguro');
  assert.equal(outside.estado,'no_aplicable');
  assert.equal(outside.motivo.codigo,'fuera_politica');
  assert.equal(outside.cobertura.estado,'no_requerida');
  console.log('Dron completo: vínculo probado, ausencia certificada y requisito fuera de política');

  const partial=run('dependencia-ausente',join(root,'motor','controles-e01-completa','tipos_ausentes'),profile());
  assert.equal(result(partial,'Requisitos::autonomia').estado,'cumple');
  const partialMissing=result(partial,'Requisitos::pendienteVerificacion');
  assert.equal(partialMissing.estado,'no_evaluable');
  assert.ok(partialMissing.cobertura.bloqueos.some(block=>block.causa==='archivo_ausente'));
  assert.ok(partialMissing.evidencia.diagnosticos_ids.some(id=>partial.model.diagnosticos.find(d=>d.id===id)?.codigo==='ARCHIVO_AUSENTE'));
  checkEvidence(partial,partialMissing);
  console.log('Dron parcial: vínculo positivo conservado y ausencia no evaluable por archivo');

  const brokenRevision=variant('enlace-roto',(dir)=>{
    const path=join(dir,'verificacion.sysml');
    const text=readFileSync(path,'utf8').replace('verify autonomia;','verify inexistente;');
    writeFileSync(path,text);
  });
  const broken=run('enlace-roto',brokenRevision,profile());
  const brokenResult=result(broken,'Requisitos::autonomia');
  assert.equal(brokenResult.estado,'no_evaluable');
  assert.ok(brokenResult.cobertura.bloqueos.some(block=>block.causa==='atribucion_indeterminada'));
  assert.ok(brokenResult.evidencia.referencias_ids.some(id=>broken.model.referencias.find(ref=>ref.id===id)?.texto_escrito==='inexistente'));
  checkEvidence(broken,brokenResult);
  console.log('Enlace verify roto: diagnóstico, referencia y bloqueo conservados');

  const absentPolicy=run('politica-ausente',base,profile(['Requisitos::fantasma']));
  const absentName=result(absentPolicy,'Requisitos::fantasma');
  assert.equal(absentName.estado,'no_evaluable');
  assert.equal(absentPolicy.report.contextos.find(ctx=>ctx.id===absentName.contexto_id)?.clase,'politica');
  checkEvidence(absentPolicy,absentName);
  console.log('Nombre de política ausente: no evaluable sin fallo interno');

  const ambiguousRevision=variant('politica-ambigua',(dir,manifest)=>{
    writeFileSync(join(dir,'requisitos2.sysml'),'package Requisitos { requirement autonomia; }\n');
    manifest.archivos.push({ruta:'requisitos2.sysml',estado:'presente',sha256:null});
  });
  const ambiguous=run('politica-ambigua',ambiguousRevision,profile(['Requisitos::autonomia']));
  const ambiguousName=result(ambiguous,'Requisitos::autonomia');
  assert.equal(ambiguousName.estado,'no_evaluable');
  assert.equal(ambiguousName.motivo.codigo,'requisito_politica_ambiguo');
  assert.equal(ambiguousName.evidencia.elementos_ids.length,2);
  checkEvidence(ambiguous,ambiguousName);
  console.log('Nombre de política ambiguo: dos candidatos y bloqueo explícito');

  const independent=run('error-independiente',join(root,'motor','controles-e01-completa','tipo_part_invalido'),profile());
  const independentAbsence=result(independent,'Requisitos::pendienteVerificacion');
  assert.equal(independentAbsence.estado,'incumple');
  assert.equal(search(independent,'Requisitos::pendienteVerificacion').estado,'exhaustiva');
  assert.ok(independent.model.diagnosticos.some(diag=>diag.clase==='enlace'));
  assert.ok(independent.model.diagnosticos.filter(diag=>diag.codigo?.startsWith('validate'))
    .every(diag=>diag.afectaciones[0]?.clase==='elemento'));
  assert.ok(independent.report.resultados.some(item=>item.regla==='E01'&&item.estado==='incumple'&&
    independent.model.referencias.find(ref=>ref.id===independent.report.contextos.find(ctx=>ctx.id===item.contexto_id)?.id_local)?.texto_escrito==='MotorInexistente'));
  checkEvidence(independent,independentAbsence);
  console.log('Error de tipo independiente: T02 sigue afirmando la ausencia demostrada');
}finally{
  rmSync(work,{recursive:true,force:true});
}
