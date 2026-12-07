import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {renderInformeHtml} from '../aplicacion/exportar.mjs';

if(process.argv.length!==4) throw new Error('Uso: node motor/comprobar-importacion-dirigida.mjs JAR BIBLIOTECA');
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const work=mkdtempSync(join(tmpdir(),'sysml-importacion-dirigida-'));
const base=join(root,'motor','controles-e01-completa','base');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const run=(script,...args)=>execFileSync(process.execPath,[join(root,script),...args],{encoding:'utf8'});

try{
  const input=join(work,'revision');
  cpSync(base,input,{recursive:true});
  const source=join(input,'tipos.sysml');
  const text=readFileSync(source,'utf8').replace(/\}\s*$/u,'    item def Telemetria;\n}\n');
  writeFileSync(source,text);
  const manifestPath=join(input,'revision.json');
  const manifest=JSON.parse(readFileSync(manifestPath,'utf8'));
  manifest.archivos.find(item=>item.ruta==='tipos.sysml').sha256=hash(readFileSync(source));
  writeFileSync(manifestPath,JSON.stringify(manifest,null,2));
  const output=join(work,'salida');
  run('motor/adaptar.mjs',input,join(input,'perfil.json'),resolve(process.argv[2]),resolve(process.argv[3]),output);
  run('contratos/validar.mjs','modelo',join(output,'modelo-adaptado.json'));
  run('motor/informar.mjs',output);
  run('contratos/validar.mjs','informe',join(output,'informe.json'));
  const model=JSON.parse(readFileSync(join(output,'modelo-adaptado.json'),'utf8'));
  const report=JSON.parse(readFileSync(join(output,'informe.json'),'utf8'));
  const item=model.fragmentos.find(f=>f.clase==='fuera_alcance'&&f.descripcion.includes('ItemDefinition Telemetria'));
  assert.ok(item,'El elemento reconocido fuera del subconjunto no aparece en el informe');
  assert.equal(item.archivo,'tipos.sysml');
  assert.ok(item.posicion?.linea>0);
  assert.equal(item.diagnostico_id,null);
  assert.equal(model.herramientas.version_adaptador,'0.5.1');
  assert.ok(model.elementos.some(e=>e.nombre==='Motor'),'Las declaraciones admitidas desaparecieron');
  assert.equal(model.importacion.estado,'parcial');
  assert.ok(model.busquedas.some(b=>b.bloqueos.some(block=>block.causa==='forma_no_certificada')));
  assert.equal(report.cobertura.estado,'parcial');
  assert.equal(report.hallazgos.length,0);
  const html=renderInformeHtml({id_ejecucion:'prueba-importacion-dirigida',modelo:model,informe:report});
  for(const label of ['Resumen','Hallazgos','Cobertura y límites','Sin hallazgos','fuera_alcance'])
    assert.ok(html.includes(label),`RF-30: falta ${label} en HTML`);
  assert.ok(html.includes(report.ejecucion.revision_id));
  const htmlPath=join(work,'informe.html');writeFileSync(htmlPath,html);
  const browser=process.env.SYSML_BROWSER??'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
  const opened=spawnSync(browser,['--headless=new','--no-sandbox','--disable-gpu','--no-first-run',
    `--user-data-dir=${join(work,'perfil-navegador')}`,'--dump-dom',pathToFileURL(htmlPath).href],
  {encoding:'utf8',timeout:20_000,windowsHide:true,maxBuffer:2_000_000});
  assert.equal(opened.status,0,opened.stderr);
  assert.match(opened.stdout,/Sin hallazgos/u);
  assert.match(opened.stdout,/fuera_alcance/u);
  const regression=join(root,'evaluacion','resultados','regresion-2026-12-05');
  const complete=JSON.parse(readFileSync(join(regression,'base','modelo-adaptado.json'),'utf8'));
  const syntax=JSON.parse(readFileSync(join(regression,'atributo_sintaxis','modelo-adaptado.json'),'utf8'));
  assert.equal(complete.importacion.estado,'utilizable');
  assert.ok(complete.importacion.elementos_utilizables.length>0);
  assert.ok(syntax.fragmentos.some(f=>f.clase==='no_interpretable'&&f.archivo&&f.posicion&&f.diagnostico_id));
  console.log('RF-30: HTML con cero hallazgos, cobertura parcial y fragmento fuera de alcance');
  console.log('RF-04: contenido utilizable, item def fuera de alcance y sintaxis no interpretable distinguidos');
}finally{
  rmSync(work,{recursive:true,force:true});
}
