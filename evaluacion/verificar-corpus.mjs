import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root=dirname(fileURLToPath(import.meta.url));
const repo=resolve(root,'..');
const sealing=process.argv[2]==='--sellar';
if(process.argv.length>3||process.argv.length===3&&!sealing)
  throw new Error('Uso: node evaluacion/verificar-corpus.mjs [--sellar]');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const json=path=>JSON.parse(readFileSync(path,'utf8'));
const check=(kind,path)=>execFileSync(process.execPath,[join(repo,'contratos','validar.mjs'),kind,path],
  {stdio:['ignore','pipe','pipe']});

execFileSync(process.execPath,[join(root,'crear-revisiones.mjs')],{stdio:['ignore','pipe','pipe']});
const labelPath=join(root,'etiquetas.json'),labels=json(labelPath);
const catalog=json(join(repo,'contratos','catalogo-reglas.json'));
assert.equal(labels.version_esquema,'1.0.0');
assert.equal(labels.revision_independiente,false);
assert.ok(labels.etiquetador&&labels.fecha_fijacion);
const rules=new Map(catalog.reglas.map(rule=>[rule.id,rule.version]));
assert.deepEqual(Object.keys(labels.versiones_regla).sort(),[...rules.keys()].sort());
for(const [rule,version] of rules) assert.equal(labels.versiones_regla[rule],version);
const caseIds=new Set(),labelIds=new Set(),states=new Map([...rules.keys()].map(rule=>[rule,new Set()]));
const seal={version_esquema:'1.0.0',fecha_fijacion:labels.fecha_fijacion,
  etiquetas_sha256:hash(readFileSync(labelPath)),casos:[]};
for(const item of labels.casos){
  assert.ok(/^[a-z][a-z0-9_]*$/u.test(item.id)&&!caseIds.has(item.id));
  caseIds.add(item.id);
  const dir=join(root,'casos',item.id),revision=join(dir,'revision.json'),profile=join(dir,'perfil.json');
  check('revision',revision);check('perfil',profile);
  const manifest=json(revision);
  const actual=readdirSync(dir).sort();
  const expected=['revision.json','perfil.json',...manifest.archivos.filter(file=>file.estado==='presente').map(file=>file.ruta)].sort();
  assert.deepEqual(actual,expected,`${item.id}: archivos extra o ausentes`);
  seal.casos.push({id:item.id,revision_sha256:hash(readFileSync(revision)),perfil_sha256:hash(readFileSync(profile))});
  assert.ok(item.etiquetas.length,`${item.id}: sin etiquetas`);
  for(const label of item.etiquetas){
    assert.ok(label.id&&!labelIds.has(label.id),`Etiqueta duplicada ${label.id}`);
    labelIds.add(label.id);
    assert.ok(rules.has(label.regla)&&['cumple','incumple','no_evaluable','no_aplicable'].includes(label.estado));
    assert.ok(label.contexto&&label.dato&&label.justificacion,`${label.id}: falta contexto, dato o justificación`);
    if(['no_evaluable','no_aplicable'].includes(label.estado)) assert.ok(label.motivo,`${label.id}: falta motivo`);
    else assert.equal(label.motivo,null,`${label.id}: motivo inesperado`);
    if(label.estado==='incumple') assert.ok(label.defecto_origen_id,`${label.id}: falta defecto`);
    states.get(label.regla).add(label.estado);
  }
}
assert.deepEqual([...caseIds].sort(),readdirSync(join(root,'casos'),{withFileTypes:true}).filter(entry=>entry.isDirectory()).map(entry=>entry.name).sort());
for(const [rule,observed] of states){
  for(const state of ['cumple','incumple','no_evaluable']) assert.ok(observed.has(state),`${rule}: falta ${state}`);
  if(!['E01','E02'].includes(rule)) assert.ok(observed.has('no_aplicable'),`${rule}: falta no_aplicable`);
}
const sealPath=join(root,'sellado.json');
if(sealing){
  assert.ok(!existsSync(sealPath),'El corpus ya está sellado');
  writeFileSync(sealPath,`${JSON.stringify(seal,null,2)}\n`);
}else assert.deepEqual(json(sealPath),seal,'El corpus o sus etiquetas cambiaron después del sellado');
console.log(`${caseIds.size} revisiones, ${labelIds.size} etiquetas, diez reglas y huellas verificadas`);
