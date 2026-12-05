import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
