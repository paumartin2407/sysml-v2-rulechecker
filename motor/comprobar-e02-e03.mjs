import {mkdtempSync,readFileSync,writeFileSync,cpSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
if(process.argv.length<4||process.argv.length>5)throw new Error('Uso: node motor/comprobar-e02-e03.mjs JAR BIBLIOTECA [CASO]');
const [jar,lib]=process.argv.slice(2,4).map(x=>resolve(x));
const tmp=mkdtempSync(join(tmpdir(),'sysml-e02-e03-'));
const cases=[['base',null],['sin_extremos','connection enlace;'],['categoria','connection enlace connect control to masa;'],['sin_resolver','connection enlace connect control to extremoInexistente;'],['sintaxis','connection enlace connect control to ;'],['rechazado','connessione enlace connect control to motor;'],['dependencia',null],['requisitos_ausentes',null],['error_independiente',null]];
const run=(script,args)=>execFileSync(process.execPath,[script,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe'],maxBuffer:20_000_000});
try {
 const selected=process.argv[4]?cases.filter(([name])=>name===process.argv[4]):cases;
 assert.ok(selected.length,'Caso desconocido');
 for(const [name,replacement] of selected){
  const source=name==='dependencia'?'tipos_ausentes':name==='requisitos_ausentes'?name:name==='error_independiente'?'tipo_part_invalido':'base';
  const dir=join(tmp,name,'entrada'),out=join(tmp,name,'salida');
  cpSync(resolve('motor/controles-e01-completa',source),dir,{recursive:true});
  const profile=JSON.parse(readFileSync(join(dir,'perfil.json')));profile.reglas_activas.E02=true;profile.reglas_activas.E03=true;
  writeFileSync(join(dir,'perfil.json'),JSON.stringify(profile));
  if(replacement){
   const path=join(dir,'arquitectura.sysml'),before=readFileSync(path,'utf8'),after=before.replace('connection enlace connect control to motor;',replacement);
   assert.notEqual(before,after);writeFileSync(path,after);
   const m=JSON.parse(readFileSync(join(dir,'revision.json')));m.archivos.find(f=>f.ruta==='arquitectura.sysml').sha256=createHash('sha256').update(after).digest('hex');
   writeFileSync(join(dir,'revision.json'),JSON.stringify(m,null,2));
  }
  run('motor/adaptar.mjs',[dir,join(dir,'perfil.json'),jar,lib,out]);run('motor/informar.mjs',[out]);
  run('contratos/validar.mjs',['modelo',join(out,'modelo-adaptado.json')]);run('contratos/validar.mjs',['informe',join(out,'informe.json')]);
  const model=JSON.parse(readFileSync(join(out,'modelo-adaptado.json'))),report=JSON.parse(readFileSync(join(out,'informe.json')));
  if(name==='base'){
   const request=join(tmp,name,'solicitud.json'),output=join(tmp,name,'lanzador');
   writeFileSync(request,JSON.stringify({version_esquema:'1.0.0',id_solicitud:'e02-e03',revision_dir:dir,perfil:join(dir,'perfil.json'),salida_dir:output}));
   const response=JSON.parse(run('motor/ejecutar.mjs',['--solicitud',request,'--jar',jar,'--biblioteca',lib]));
   assert.equal(response.estado,'informe');assert.equal(response.ejecucion_estado,'finalizada');
   run('contratos/validar.mjs',['informe',join(output,'informe.json')]);
  }
  const connection=model.relaciones.find(r=>r.clase==='conexion');
  if(name==='rechazado'){
   assert.equal(connection,undefined);assert.ok(model.fragmentos.some(f=>f.clase==='no_interpretable'));
   assert.ok(!report.resultados.some(r=>r.regla==='E02'&&r.evidencia.relaciones_ids.some(id=>id.includes('ConnectionUsage'))));
   console.log('rechazado: diagnóstico y fragmento, sin relación inventada');continue;
  }
  assert.ok(connection,`${name}: conexión semántica`);
  const checks=report.resultados.filter(x=>x.evidencia.relaciones_ids.includes(connection.id));
  const e02=checks.find(x=>x.regla==='E02');const e03=checks.filter(x=>x.regla==='E03');
  assert.equal(e02.estado,name==='sin_extremos'?'incumple':name==='sintaxis'?'no_evaluable':'cumple',`${name}: E02`);
  assert.ok(connection.posicion&&e02.evidencia.valores.roles,`${name}: fuente y roles`);
  if(['sin_extremos','sin_resolver','sintaxis'].includes(name))assert.ok(e02.evidencia.diagnosticos_ids.length,`${name}: diagnósticos`);
  if(name==='categoria')assert.ok(e03.some(x=>x.estado==='incumple'&&x.evidencia.valores.metatipo_observado==='AttributeUsage'));
  if(name==='sin_resolver')assert.ok(e03.some(x=>x.estado==='no_evaluable'&&x.evidencia.valores.rol==='destino'));
  if(name==='sintaxis')assert.ok(e03.some(x=>x.estado==='no_evaluable'));
  if(name==='sin_extremos')assert.ok(e03.some(x=>x.estado==='no_aplicable'));
  if(['base','dependencia','error_independiente'].includes(name))assert.equal(e03.filter(x=>x.estado==='cumple').length,2,`${name}: E03`);
  if(name==='base')assert.equal(report.resultados.filter(x=>x.regla==='E01'&&x.estado==='cumple').length,8);
  if(name==='error_independiente')assert.ok(report.resultados.some(x=>x.regla==='E01'&&x.estado==='incumple'));
  if(name==='requisitos_ausentes'){
   const satisfaction=model.relaciones.find(r=>r.clase==='satisfaccion');
   const matching=report.resultados.filter(x=>x.evidencia.relaciones_ids.includes(satisfaction.id));
   assert.ok(matching.some(x=>x.regla==='E02'&&x.estado==='cumple'));
   assert.ok(matching.some(x=>x.regla==='E03'&&x.estado==='no_evaluable'&&x.evidencia.valores.rol==='requisito'));
  }
  assert.ok(report.resultados.some(x=>x.regla==='E02'&&x.estado==='cumple')||name==='sintaxis');
  console.log(`${name}: E02=${e02.estado}; E03=${e03.map(x=>x.estado).join(',')}`);
 }
} finally {rmSync(tmp,{recursive:true,force:true});}
