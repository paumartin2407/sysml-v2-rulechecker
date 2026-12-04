import {mkdtempSync,readFileSync,writeFileSync,mkdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const [jar,lib]=process.argv.slice(2); if(!jar||!lib)throw new Error('Uso: node motor/comprobar-e04-e05.mjs JAR BIBLIOTECA');
const tmp=mkdtempSync(join(tmpdir(),'reglas-e04-e05-'));
const run=(file,args)=>execFileSync(process.execPath,[file,...args],{stdio:'pipe',maxBuffer:10_000_000});
const load=f=>JSON.parse(readFileSync(f,'utf8'));
const check=(condition,message)=>{if(!condition)throw new Error(message);};
const profile=load('motor/controles-e01-completa/base/perfil.json');profile.reglas_activas.E04=true;profile.reglas_activas.E05=true;
const pf=join(tmp,'perfil.json');writeFileSync(pf,JSON.stringify(profile));
function execute(name,source){
  const out=join(tmp,`${name}-salida`);
  const req=join(tmp,name+'-solicitud.json');
  writeFileSync(req,JSON.stringify({version_esquema:'1.0.0',id_solicitud:name,revision_dir:resolve(source),perfil:pf,salida_dir:out}));
  run('motor/ejecutar.mjs',['--solicitud',req,'--jar',resolve(jar),'--biblioteca',resolve(lib)]);
  run('contratos/validar.mjs',['modelo',join(out,'modelo-adaptado.json')]);
  run('contratos/validar.mjs',['informe',join(out,'informe.json')]);
  return {model:load(join(out,'modelo-adaptado.json')),report:load(join(out,'informe.json'))};
}
function casesSource(name,content){
  const dir=join(tmp,name);mkdirSync(dir);writeFileSync(join(dir,'modelo.sysml'),content);
  const sha256=createHash('sha256').update(content).digest('hex');
  writeFileSync(join(dir,'revision.json'),JSON.stringify({version_esquema:'1.0.0',perfil_lenguaje:'prototipo_dron_2026_08',ambito_declarado_completo:true,archivos:[{ruta:'modelo.sysml',estado:'presente',sha256}],dependencias:[]}));return dir;
}
function results(data,rule){return data.report.resultados.filter(r=>r.regla===rule);}
function hit(data,rule,predicate){return results(data,rule).find(r=>predicate(data.report.contextos.find(c=>c.id===r.contexto_id),r));}
try{
  const anon=execute('anonimo',casesSource('anonimo','package Prueba { part def { part x; part x; connection enlace; connection enlace; } part def Otro { part x; attribute x; } }'));
  const dup=results(anon,'E04').filter(r=>r.estado==='incumple');
  check(dup.length===4,'Duplicados de part y connection en propietario anónimo no detectados');
  check(dup.some(r=>{const owner=r.evidencia.parametros.propietario_id;return anon.model.busquedas.find(b=>b.id===`b:directas:${owner}`)?.estado!=='exhaustiva';}),'No se probó duplicado demostrado con búsqueda parcial');
  for(const r of dup){const declarations=r.evidencia.valores.declaraciones;check(declarations.length===2&&declarations.every(d=>d.id&&d.posicion),'Duplicado sin ambas identidades y posiciones');}
  check(results(anon,'E04').filter(r=>r.estado==='cumple').length>=3,'Propietarios o categorías diferentes mezclados');
  check(results(anon,'E04').some(r=>r.estado==='no_aplicable'),'Falta no_aplicable E04');
  const packages=execute('paquete',casesSource('paquete',`package Prueba {
    part def DefDuplicada; part def DefDuplicada; part def DefUnica;
    part parteDuplicada; part parteDuplicada; part parteUnica;
    requirement reqDuplicado; requirement reqDuplicado; requirement reqUnico;
    verification verDuplicada; verification verDuplicada; verification verUnica;
  }`));
  for(const [type,duplicate,unique] of [
    ['PartDefinition','DefDuplicada','DefUnica'],['PartUsage','parteDuplicada','parteUnica'],
    ['RequirementUsage','reqDuplicado','reqUnico'],['VerificationCaseUsage','verDuplicada','verUnica']]) {
    const matching=results(packages,'E04').filter(r=>{
      const c=packages.report.contextos.find(x=>x.id===r.contexto_id);
      return c?.tipo===type && c.nombre===duplicate;
    });
    check(matching.length===2&&matching.every(r=>r.estado==='incumple'&&r.evidencia.valores.declaraciones.length===2),`${type}: duplicado en paquete sin evidencia`);
    const single=hit(packages,'E04',c=>c.tipo===type&&c.nombre===unique);
    check(single?.estado==='cumple'&&single.evidencia.busquedas_ids.length===1,`${type}: miembro único en paquete sin certificado`);
  }
  const broken=execute('error',casesSource('error','package Prueba { part def Mala { part x; part y : ; } part def Buena { part z; } }'));
  const badOwner=broken.model.elementos.find(e=>e.nombre==='Mala');
  const goodOwner=broken.model.elementos.find(e=>e.nombre==='Buena');
  const local=(name,owner)=>hit(broken,'E04',(ctx)=>{const e=broken.model.elementos.find(x=>x.id===ctx.id_local);return e?.nombre===name&&e.propietario_id===owner?.id;});
  check(local('x',badOwner)?.estado==='no_evaluable','Error local no bloquea la unicidad afectada');
  check(local('z',goodOwner)?.estado==='cumple','Error independiente bloquea otro propietario');
  check(local('x',badOwner).cobertura.bloqueos.length,'Falta bloqueo de error local');
  for(const [name,written,state] of (process.argv.includes('--local')?[]:[['base','Motor','cumple'],['tipo_part_invalido','MotorInexistente','incumple'],['tipos_ausentes','Motor','no_evaluable'],['tipo_ambiguo','Motor','no_evaluable'],['tipo_atributo_invalido','TipoInexistente','incumple']])){
    const data=execute(name,`motor/controles-e01-completa/${name}`);
    const r=hit(data,'E05',(ctx)=>data.model.referencias.find(x=>x.id===ctx.id_local)?.texto_escrito===written);
    check(r?.estado===state,`${name}: E05 no es ${state}`);
    check(r.evidencia.referencias_ids.length===1&&r.evidencia.busquedas_ids.length===1,`${name}: falta evidencia`);
    if(state==='no_evaluable')check(r.cobertura.bloqueos.length,`${name}: faltan bloqueos`);
    if(state==='incumple'){
      const ref=r.evidencia.referencias_ids[0];
      const findings=data.report.hallazgos.filter(h=>['E01','E05'].includes(h.regla)&&h.defecto_origen_id===ref);
      check(findings.length===2,`${name}: defecto compartido E01/E05 no acreditado`);
    }
    if(name==='base'){
      check(results(data,'E05').some(x=>x.estado==='no_aplicable'),'Falta no_aplicable E05');
      check(results(data,'E01').length===8&&results(data,'E01').every(x=>x.estado==='cumple'),'Regresión E01 en el dron');
      check(data.model.referencias.some(x=>x.texto_escrito==='Real'&&x.estado==='resuelta_biblioteca'),'Real no resuelto en biblioteca');
      const connection=hit(data,'E04',c=>c.tipo==='ConnectionUsage'&&c.nombre==='enlace');
      check(connection?.estado==='cumple'&&connection.evidencia.busquedas_ids.length===1,'Conexión única sin certificado de unicidad');
      check(data.model.diagnosticos.filter(d=>d.severidad==='error').length===0,'La conexión válida tiene errores');
    }
  }
  console.log('E04/E05: piloto real, identidad anónima, cuatro estados, cobertura y contratos verificados');
} finally {rmSync(tmp,{recursive:true,force:true});}
