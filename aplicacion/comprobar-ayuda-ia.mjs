import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { AyudaNoDisponible, prepararContexto, solicitarAyuda, construirAyuda } from './ayuda-ia.mjs';

const root=new URL('../contratos/ejemplos/atribucion-completa/',import.meta.url);
const read=name=>JSON.parse(readFileSync(new URL(name,root),'utf8'));
const stored={id_ejecucion:'12345678-1234-1234-1234-123456789abc',
  modelo:read('modelo-adaptado.json'),informe:read('informe-completo.json')};
const original=JSON.stringify(stored.informe);
const id='hallazgo:res:T02:pendiente';
const prepared=prepararContexto(stored,id,'explicacion');
assert.equal(prepared.contexto.revision_id,stored.modelo.revision.id);
assert.equal(prepared.contexto.hallazgo.id,id);
assert.equal(prepared.contexto.regla.id,'T02');
assert.ok(prepared.contexto.modelo.elementos.some(item=>item.id==='e:pendiente'));
assert.ok(prepared.contexto.modelo.busquedas.length>0);
assert.equal(prepararContexto(stored,'inexistente','explicacion'),null);

const generated={entradas:[
  {pregunta:'importancia',categoria:'hipotesis',texto:'Podría quedar sin evidencia de verificación.',
    referencias:[{id:'e:pendiente',nombre_cualificado:'Dron::pendienteVerificacion'}]},
  {pregunta:'abordaje',categoria:'propuesta',texto:'Revisar si hace falta un nuevo caso.',
    referencias:[{id:null,nombre_cualificado:'Dron::pruebaNueva'}]},
  {pregunta:'importancia',categoria:'informacion_insuficiente',texto:'El nombre citado no coincide.',
    referencias:[{id:'e:pendiente',nombre_cualificado:'Dron::pendienteVerificacoin'}]},
  {pregunta:'abordaje',categoria:'decision_pendiente',texto:'Decidir el alcance de la prueba.',referencias:[]},
  {pregunta:'importancia',categoria:'hipotesis',texto:'Revisar Dron::pendienteVerificacion.',referencias:[]}
]};
let sent;
const fetcher=async(url,request)=>{
  assert.equal(String(url),'http://127.0.0.1:9999/v1/responses');
  assert.equal(request.headers.Authorization,'Bearer clave-de-prueba');
  sent=JSON.parse(request.body);
  return new Response(JSON.stringify({status:'completed',output:[{type:'message',content:[
    {type:'output_text',text:JSON.stringify(generated)}]}]}),{status:200});
};
const raw=await solicitarAyuda(prepared,{apiKey:'clave-de-prueba',endpoint:'http://127.0.0.1:9999/v1/responses',fetcher});
assert.equal(sent.store,false);
assert.equal(sent.text.format.type,'json_schema');
assert.equal(sent.text.format.strict,true);
const sentContext=JSON.parse(sent.input[0].content[0].text);
assert.equal(sentContext.hallazgo.id,id);
assert.equal(sentContext.regla.id,'T02');
assert.ok(sentContext.modelo.elementos.some(item=>item.id==='e:pendiente'));
assert.ok(sentContext.cobertura);
const help=construirAyuda(stored,id,'explicacion',raw);
assert.equal(help.revision_id,stored.modelo.revision.id);
assert.equal(help.entradas[0].referencias[0].estado,'contrastada');
assert.equal(help.entradas[1].referencias[0].estado,'no_contrastada');
assert.equal(help.entradas[2].referencias[0].estado,'no_contrastada');
assert.equal(help.entradas[3].categoria,'decision_pendiente');
assert.equal(help.entradas[4].referencias[0].estado,'contrastada');
assert.equal(help.entradas[4].referencias[0].elemento_id,'e:pendiente');
assert.deepEqual(help.hechos.map(item=>item.fuente).slice(0,2),['hallazgo','resultado']);
assert.equal(JSON.stringify(stored.informe),original);
console.log('Ayuda: contexto de revisión, regla, evidencia y cobertura; referencias exactas y no contrastadas');

const local=await solicitarAyuda(prepared,{proveedor:'ollama',model:'qwen3.5:9b-q4_K_M',fetcher:async(url,request)=>{
  assert.equal(String(url),'http://127.0.0.1:11434/api/chat');
  assert.equal(request.headers.Authorization,undefined);
  const body=JSON.parse(request.body);
  assert.equal(body.stream,false);
  assert.equal(body.format.properties.entradas.type,'array');
  assert.equal(JSON.parse(body.messages[1].content).hallazgo.id,id);
  return new Response(JSON.stringify({done:true,message:{content:JSON.stringify(generated)}}),{status:200});
}});
assert.equal(construirAyuda(stored,id,'explicacion',local).entradas[0].referencias[0].estado,'contrastada');
await assert.rejects(()=>solicitarAyuda(prepared,{proveedor:'ollama',endpoint:'https://example.com/api/chat'}),AyudaNoDisponible);
console.log('Ollama local: esquema, contexto y referencias contrastados sin clave');

await assert.rejects(()=>solicitarAyuda(prepared),AyudaNoDisponible);
await assert.rejects(()=>solicitarAyuda(prepared,{apiKey:'test',fetcher:async()=>new Response('error',{status:503})}),AyudaNoDisponible);
assert.equal(JSON.stringify(stored.informe),original);
console.log('Servicio ausente o fallido: informe determinista intacto');

const regression=new URL('../evaluacion/resultados/regresion-2026-12-05/',import.meta.url);
const selected=new Map();
const limited=new Map();
for(const folder of readdirSync(regression,{withFileTypes:true}).filter(item=>item.isDirectory())){
  const dir=new URL(`${folder.name}/`,regression);
  const informe=JSON.parse(readFileSync(new URL('informe.json',dir),'utf8'));
  const modelo=JSON.parse(readFileSync(new URL('modelo-adaptado.json',dir),'utf8'));
  for(const finding of informe.hallazgos){
    const state=informe.resultados.find(item=>item.id===finding.resultado_id)?.estado;
    const target=state==='incumple'?selected:state==='no_evaluable'?limited:null;
    if(target&&!target.has(finding.regla)) target.set(finding.regla,{folder:folder.name,finding,stored:{id_ejecucion:folder.name,modelo,informe}});
  }
}
const rules=['E01','E02','E03','E04','E05','T01','T02','T03','P01','P02'];
for(const rule of rules){
  const caseData=selected.get(rule);
  assert.ok(caseData,`Falta hallazgo concluyente para ${rule}`);
  for(const type of ['explicacion','sugerencia']){
    const prepared=prepararContexto(caseData.stored,caseData.finding.id,type);
    assert.equal(prepared.contexto.regla.id,rule);
    assert.equal(prepared.contexto.resultado.estado,'incumple');
    assert.ok(prepared.contexto.cobertura.comprobacion);
    const reportBefore=JSON.stringify(caseData.stored.informe);
    const mock=async(_url,request)=>{
      const sent=JSON.parse(request.body);
      const context=JSON.parse(sent.input[0].content[0].text);
      assert.equal(context.regla.id,rule);
      assert.ok(sent.instructions.includes(`Guía ${rule}:`),`Falta guía de ${rule}`);
      assert.ok(sent.instructions.includes('Para incumple:'),`Falta orientación de incumplimiento de ${rule}`);
      assert.equal(context.tipo,type);
      assert.equal(context.hallazgo.id,caseData.finding.id);
      assert.deepEqual(context.hallazgo.evidencia,caseData.finding.evidencia);
      const value={entradas:[
        {pregunta:'importancia',categoria:'hipotesis',texto:`Posible efecto del hallazgo ${rule}.`,referencias:[]},
        {pregunta:'abordaje',categoria:'propuesta',texto:`Revisar la evidencia de ${rule}.`,referencias:[]}
      ]};
      return new Response(JSON.stringify({status:'completed',output:[{type:'message',
        content:[{type:'output_text',text:JSON.stringify(value)}]}]}),{status:200});
    };
    const answer=await solicitarAyuda(prepared,{apiKey:'clave-de-prueba',
      endpoint:'http://127.0.0.1:9999/v1/responses',fetcher:mock});
    const presented=construirAyuda(caseData.stored,caseData.finding.id,type,answer);
    assert.equal(presented.revision_id,caseData.stored.modelo.revision.id);
    assert.deepEqual(presented.entradas.map(item=>item.pregunta),['importancia','abordaje']);
    assert.equal(JSON.stringify(caseData.stored.informe),reportBefore);
  }
}
for(const rule of rules){
  const caseData=limited.get(rule);
  assert.ok(caseData,`Falta hallazgo no evaluable para ${rule}`);
  const prepared=prepararContexto(caseData.stored,caseData.finding.id,'explicacion');
  assert.equal(prepared.contexto.resultado.estado,'no_evaluable');
  assert.equal(prepared.contexto.cobertura.comprobacion.estado,'insuficiente');
  assert.ok(prepared.contexto.cobertura.comprobacion.bloqueos.length>0);
  await solicitarAyuda(prepared,{apiKey:'clave-de-prueba',endpoint:'http://127.0.0.1:9999/v1/responses',
    fetcher:async(_url,request)=>{
      const sent=JSON.parse(request.body);
      assert.ok(sent.instructions.includes(`Guía ${rule}:`),`Falta guía de ${rule}`);
      assert.ok(sent.instructions.includes('Para no_evaluable:'),`Falta orientación de cobertura de ${rule}`);
      const raw={entradas:[
        {pregunta:'importancia',categoria:'informacion_insuficiente',texto:'La cobertura impide concluir.',referencias:[]},
        {pregunta:'abordaje',categoria:'decision_pendiente',texto:'Completar la entrada y repetir el análisis.',referencias:[]}
      ]};
      return new Response(JSON.stringify({status:'completed',output:[{type:'message',
        content:[{type:'output_text',text:JSON.stringify(raw)}]}]}),{status:200});
    }});
}
console.log('RF-20/21: diez reglas con guía de incumplimiento y de no evaluable (proveedor controlado)');
