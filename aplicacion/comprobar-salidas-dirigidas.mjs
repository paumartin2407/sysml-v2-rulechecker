import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {renderResultado} from './vistas-resultado.mjs';
import {renderInformeHtml} from './exportar.mjs';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const work=mkdtempSync(join(tmpdir(),'sysml-salidas-dirigidas-'));
const source=join(root,'contratos','ejemplos','atribucion-parcial');
const read=path=>JSON.parse(readFileSync(path,'utf8'));
const executionId='12345678-1234-1234-1234-123456789abc';
const check=path=>execFileSync(process.execPath,[join(root,'contratos','validar.mjs'),'informe',path],{encoding:'utf8'});

try{
  cpSync(source,work,{recursive:true});
  const model=read(join(work,'modelo-adaptado.json'));
  const partial=read(join(source,'informe-parcial.json'));
  const combined=structuredClone(partial);
  combined.ejecucion.estado='fallida';
  combined.fallos.push({id:'fallo:dirigido',etapa:'motor',regla:'E01',contexto_id:null,
    codigo:'EVALUACION_INTERRUMPIDA',mensaje:'Fallo interno dirigido sin veredicto'});
  combined.resumen.fallos=1;
  const path=join(work,'informe.json');
  writeFileSync(path,JSON.stringify(combined,null,2));
  check(path);
  const screen=renderResultado(executionId,{estado:'informe',ejecucion_estado:'fallida',error:null},model,combined);
  const html=renderInformeHtml({id_ejecucion:executionId,modelo:model,informe:combined});
  const json=read(path);
  for(const output of [screen,html]){
    for(const text of ['no_evaluable','Falta un archivo que podría contener el vínculo','EVALUACION_INTERRUMPIDA','parcial'])
      assert.ok(output.includes(text),`La salida omite ${text}`);
    assert.ok(output.includes(combined.ejecucion.revision_id));
  }
  assert.equal(json.fallos.length,1);
  assert.equal(json.resumen.fallos,1);
  assert.equal(json.cobertura.estado,'parcial');
  assert.equal(json.resultados.filter(item=>item.estado==='no_evaluable').length,2);
  assert.ok(json.hallazgos.every(item=>item.resultado_id!==null));
  assert.equal(json.hallazgos.length,2);
  console.log('RNF-03: mismo informe parcial, no evaluable y con fallo en pantalla, HTML y JSON');

  const actualDir=join(work,'motor-parcial');
  cpSync(join(root,'motor','controles-e01-completa','tipos_ausentes'),actualDir,{recursive:true});
  const actualModel=read(join(actualDir,'modelo-adaptado.json'));
  const before=read(join(actualDir,'informe.json'));
  const fulfilled=before.resultados.find(item=>item.regla==='E01'&&item.estado==='cumple');
  const reference=actualModel.referencias.find(item=>`c:${item.id}`===fulfilled.contexto_id);
  actualModel.busquedas=actualModel.busquedas.filter(item=>item.id!==`b:resolver:${reference.id}`);
  writeFileSync(join(actualDir,'modelo-adaptado.json'),JSON.stringify(actualModel));
  execFileSync(process.execPath,[join(root,'motor','informar.mjs'),actualDir]);
  check(join(actualDir,'informe.json'));
  const actualReport=read(join(actualDir,'informe.json'));
  assert.equal(actualReport.ejecucion.estado,'fallida');
  assert.equal(actualReport.cobertura.estado,'parcial');
  assert.equal(actualReport.fallos.length,1);
  assert.ok(actualReport.resultados.some(item=>item.estado==='no_evaluable'));
  const actualScreen=renderResultado(executionId,{estado:'informe',ejecucion_estado:'fallida',error:null},actualModel,actualReport);
  const actualHtml=renderInformeHtml({id_ejecucion:executionId,modelo:actualModel,informe:actualReport});
  for(const output of [actualScreen,actualHtml]){
    assert.ok(output.includes(actualReport.ejecucion.revision_id));
    assert.ok(output.includes('no_evaluable'));
    assert.ok(output.includes('parcial'));
    assert.ok(output.includes(actualReport.fallos[0].codigo));
  }
  console.log('RNF-03: motor con dependencia ausente y fallo inyectado; informe válido conservado en las tres salidas');

  const impossible=structuredClone(partial);
  impossible.hallazgos=[];
  impossible.resumen.hallazgos=0;
  writeFileSync(path,JSON.stringify(impossible,null,2));
  const invalid=spawnSync(process.execPath,[join(root,'contratos','validar.mjs'),'informe',path],{encoding:'utf8'});
  assert.notEqual(invalid.status,0);
  assert.match(invalid.stderr,/Falta hallazgo para/u);
  console.log('RF-31: el contrato rechaza cero hallazgos junto a un resultado no evaluable');
}finally{
  rmSync(work,{recursive:true,force:true});
}
