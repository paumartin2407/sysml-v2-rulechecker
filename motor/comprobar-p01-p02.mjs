import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {cpSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
if(process.argv.length!==4) throw Error('Uso: node motor/comprobar-p01-p02.mjs <jar> <biblioteca>');
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),base=join(root,'motor/controles-e01-completa/base'),work=mkdtempSync(join(tmpdir(),'sysml-p01-p02-'));
const read=p=>JSON.parse(readFileSync(p,'utf8')),sha=b=>createHash('sha256').update(b).digest('hex');
function run(name,{source=base,edit=()=>{},p01=[],p02=[]}={}) {
 const dir=join(work,name),revision=join(dir,'revision'),output=join(dir,'salida');mkdirSync(dir,{recursive:true});cpSync(source,revision,{recursive:true});
 const manifest=read(join(revision,'revision.json'));edit(revision,manifest);
 for(const f of manifest.archivos.filter(f=>f.estado==='presente')) f.sha256=sha(readFileSync(join(revision,f.ruta)));
 writeFileSync(join(revision,'revision.json'),JSON.stringify(manifest));
 const profile=read(join(base,'perfil.json'));profile.reglas_activas.P01=true;profile.reglas_activas.P02=true;profile.politicas.P01=p01;profile.politicas.P02=p02;
 const pp=join(dir,'perfil.json'),request=join(dir,'solicitud.json');writeFileSync(pp,JSON.stringify(profile));writeFileSync(request,JSON.stringify({version_esquema:'1.0.0',id_solicitud:name,revision_dir:revision,perfil:pp,salida_dir:output}));
 const result=spawnSync(process.execPath,[join(root,'motor/ejecutar.mjs'),'--solicitud',request,'--jar',resolve(process.argv[2]),'--biblioteca',resolve(process.argv[3])],{encoding:'utf8',maxBuffer:32000000});
 assert.equal(result.status,0,`${name}: ${result.stderr} ${result.stdout}`);
 for(const type of ['modelo','informe']) {const check=spawnSync(process.execPath,[join(root,'contratos/validar.mjs'),type,join(output,type==='modelo'?'modelo-adaptado.json':'informe.json')],{encoding:'utf8'});assert.equal(check.status,0,check.stderr);}
 return {model:read(join(output,'modelo-adaptado.json')),report:read(join(output,'informe.json'))};
}
function result(data,rule,name){const results=data.report.resultados.filter(r=>r.regla===rule&&data.report.contextos.find(c=>c.id===r.contexto_id)?.nombre_cualificado===name);assert.equal(results.length,1,`${rule} ${name}`);return results[0];}
const policy=names=>[{definicion:'Arquitectura::Dron',atributos:names}];
try {
 const baseResult=run('base',{p01:policy(['masa']),p02:[{definicion:'Arquitectura::Dron',componentes:['motor','control','bateria']}]});
 assert.equal(result(baseResult,'P01','TiposDron::Motor').estado,'no_aplicable');const positive=result(baseResult,'P01','Arquitectura::Dron');assert.equal(positive.estado,'cumple');assert.ok(positive.evidencia.elementos_ids.some(id=>baseResult.model.elementos.find(e=>e.id===id)?.nombre==='masa'));
 for(const name of ['motor','control']) {const item=result(baseResult,'P02',`Arquitectura::Dron::${name}`);assert.equal(item.estado,'cumple');assert.equal(item.evidencia.relaciones_ids.length,1);assert.equal(item.evidencia.referencias_ids.length,2);}const motorResult=result(baseResult,'P02','Arquitectura::Dron::motor'), connection=baseResult.model.relaciones.find(r=>r.id===motorResult.evidencia.relaciones_ids[0]);const owner=baseResult.model.elementos.find(e=>e.nombre_cualificado==='Arquitectura::Dron');assert.equal(connection.propietario_id,owner.id);assert.ok(connection.posicion);for(const end of connection.extremos) {const part=baseResult.model.elementos.find(e=>e.id===end.destino_id),ref=baseResult.model.referencias.find(r=>r.id===end.referencia_id);assert.equal(part.propietario_id,owner.id);assert.ok(ref.posicion);assert.equal(ref.destino_id,part.id);} const battery=result(baseResult,'P02','Arquitectura::Dron::bateria');assert.equal(battery.estado,'incumple');assert.ok(battery.evidencia.busquedas_ids.length);
 const missing=run('atributo-ausente',{p01:policy(['volumen'])});const absent=result(missing,'P01','Arquitectura::Dron');assert.equal(absent.estado,'incumple');assert.equal(absent.cobertura.estado,'suficiente');assert.ok(absent.evidencia.busquedas_ids.length);
 const outside=result(missing,'P02','Arquitectura::Dron::motor');assert.equal(outside.estado,'no_aplicable');
 const unknown=run('politica-ausente',{p01:[{definicion:'Arquitectura::Fantasma',atributos:['masa']}]});assert.equal(result(unknown,'P01','Arquitectura::Fantasma').estado,'no_evaluable');
 const independent=run('tipo-independiente',{source:join(root,'motor/controles-e01-completa/tipo_part_invalido'),p01:policy(['masa'])});assert.equal(result(independent,'P01','Arquitectura::Dron').estado,'cumple');
 const partial=run('dependencia-parcial',{source:join(root,'motor/controles-e01-completa/tipos_ausentes'),p01:policy(['masa'])});assert.equal(result(partial,'P01','Arquitectura::Dron').estado,'cumple');
 const syntax=run('sintaxis-local',{p01:[...policy(['volumen']),{definicion:'Arquitectura::Fantasma',atributos:['masa']}],edit:(dir)=>{const path=join(dir,'arquitectura.sysml');writeFileSync(path,readFileSync(path,'utf8').replace('attribute masa : Real;','attribute masa : ;'));}});const uncertain=result(syntax,'P01','Arquitectura::Dron');assert.equal(uncertain.estado,'no_evaluable');assert.ok(uncertain.cobertura.bloqueos.length);assert.ok(uncertain.evidencia.diagnosticos_ids.length);const unknownSyntax=result(syntax,'P01','Arquitectura::Fantasma');assert.equal(unknownSyntax.estado,'no_evaluable');assert.ok(unknownSyntax.evidencia.diagnosticos_ids.length);
 const p02=[{definicion:'Arquitectura::Dron',componentes:['motor','control','bateria']}];
 const broken=run('conexion-rota',{p02,edit:dir=>{const p=join(dir,'arquitectura.sysml');writeFileSync(p,readFileSync(p,'utf8').replace('connect control to motor','connect control to inexistente'));}});
 for(const name of ['motor','control','bateria']) {const item=result(broken,'P02',`Arquitectura::Dron::${name}`);assert.equal(item.estado,'no_evaluable');assert.ok(item.cobertura.bloqueos.length);}
 const mixed=run('conexion-rota-independiente',{p02,edit:dir=>{const p=join(dir,'arquitectura.sysml');writeFileSync(p,readFileSync(p,'utf8').replace('connection enlace connect control to motor;','connection enlace connect control to motor;\n        connection otra connect bateria to inexistente;'));}});
 for(const name of ['motor','control']) assert.equal(result(mixed,'P02',`Arquitectura::Dron::${name}`).estado,'cumple');assert.equal(result(mixed,'P02','Arquitectura::Dron::bateria').estado,'no_evaluable');
 const independentP02=run('tipo-independiente-p02',{source:join(root,'motor/controles-e01-completa/tipo_part_invalido'),p02});assert.equal(result(independentP02,'P02','Arquitectura::Dron::motor').estado,'cumple');assert.equal(result(independentP02,'P02','Arquitectura::Dron::bateria').estado,'incumple');
 const partialConnection=run('conexion-parcial',{p02,edit:dir=>{const p=join(dir,'arquitectura.sysml');writeFileSync(p,readFileSync(p,'utf8').replace('connect control to motor','connect control to'));}});
 assert.equal(result(partialConnection,'P02','Arquitectura::Dron::bateria').estado,'no_evaluable');
 const partialP02=run('dependencia-parcial-p02',{source:join(root,'motor/controles-e01-completa/tipos_ausentes'),p02});assert.equal(result(partialP02,'P02','Arquitectura::Dron::motor').estado,'cumple');assert.equal(result(partialP02,'P02','Arquitectura::Dron::bateria').estado,'incumple');
 const independentSyntax=run('sintaxis-independiente',{p01:policy(['masa']),p02,edit:dir=>{const p=join(dir,'verificacion.sysml');writeFileSync(p,readFileSync(p,'utf8').replace('verify autonomia;','verify ;'));}});
 assert.equal(result(independentSyntax,'P01','Arquitectura::Dron').estado,'cumple');assert.equal(result(independentSyntax,'P02','Arquitectura::Dron::motor').estado,'cumple');assert.equal(result(independentSyntax,'P02','Arquitectura::Dron::bateria').estado,'incumple');
 const noOwner=run('politica-p02-ausente',{p02:[{definicion:'Arquitectura::Fantasma',componentes:['motor']}]});assert.equal(result(noOwner,'P02','Arquitectura::Fantasma').estado,'no_evaluable');
 const noPart=run('componente-ausente',{p02:[{definicion:'Arquitectura::Dron',componentes:['fantasma']}]});assert.equal(result(noPart,'P02','Arquitectura::Dron::fantasma').estado,'no_evaluable');
 const ambiguous=run('politica-ambigua',{p01:policy(['masa']),p02,edit:(dir,m)=>{writeFileSync(join(dir,'duplicado.sysml'),'package Arquitectura { part def Dron { attribute masa; } }');m.archivos.push({ruta:'duplicado.sysml',estado:'presente',sha256:null});}});assert.equal(result(ambiguous,'P01','Arquitectura::Dron').estado,'no_evaluable');assert.equal(result(ambiguous,'P02','Arquitectura::Dron').estado,'no_evaluable');
 const duplicatePart=run('componente-ambiguo',{p02,edit:dir=>{const p=join(dir,'arquitectura.sysml');writeFileSync(p,readFileSync(p,'utf8').replace('part bateria;','part bateria;\n        part bateria;'));}});assert.equal(result(duplicatePart,'P02','Arquitectura::Dron::bateria').estado,'no_evaluable');
 console.log('P01 y P02: estados, politicas, diagnosticos, evidencia y cobertura comprobados.');
} finally {rmSync(work,{recursive:true,force:true});}
