import {mkdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {prepararContexto,solicitarAyuda,construirAyuda} from '../aplicacion/ayuda-ia.mjs';

if(![4,5].includes(process.argv.length))
  throw new Error('Uso: node evaluacion/probar-ia-local.mjs <resultados-corpus> <salida-nueva> [--solo=base]');
const root=resolve(process.argv[2]),output=resolve(process.argv[3]),only=process.argv[4]?.replace(/^--solo=/u,'');
if(existsSync(output))throw new Error('La salida ya existe');
const model=process.env.SYSML_IA_MODELO||'qwen3.5:9b-text-q4';
const cases=[
  {caso:'verificacion_rota',regla:'E01',estado:'incumple',tipo:'explicacion'},
  {caso:'base',regla:'T02',estado:'incumple',tipo:'sugerencia'},
  {caso:'modulos_ausentes',regla:'T02',estado:'no_evaluable',tipo:'explicacion'}
].filter(item=>!only||item.caso===only);
if(!cases.length)throw new Error('Caso no reconocido');
mkdirSync(output,{recursive:true});
const read=path=>JSON.parse(readFileSync(path,'utf8'));
const results=[];
for(const item of cases){
  const dir=join(root,item.caso),stored={id_ejecucion:item.caso,
    modelo:read(join(dir,'modelo-adaptado.json')),informe:read(join(dir,'informe.json'))};
  const original=JSON.stringify(stored.informe);
  const finding=stored.informe.hallazgos.find(h=>h.regla===item.regla&&
    stored.informe.resultados.find(r=>r.id===h.resultado_id)?.estado===item.estado);
  if(!finding)throw new Error(`Sin hallazgo ${item.caso}/${item.regla}/${item.estado}`);
  const prepared=prepararContexto(stored,finding.id,item.tipo),started=performance.now();
  try{
    const raw=await solicitarAyuda(prepared,{proveedor:'ollama',model});
    const help=construirAyuda(stored,finding.id,item.tipo,raw,model);
    const process=await fetch('http://127.0.0.1:11434/api/ps').then(r=>r.json()).catch(()=>null);
    const result={...item,modelo:model,duracion_ms:Math.round(performance.now()-started),
      informe_intacto:JSON.stringify(stored.informe)===original,
      proceso:process?.models?.find(m=>m.name===model)??null,
      contexto_enviado:prepared.contexto,respuesta:help};
    results.push({caso:item.caso,estado:'generada',duracion_ms:result.duracion_ms});
    writeFileSync(join(output,`${item.caso}-${item.regla}.json`),JSON.stringify(result,null,2)+'\n');
    console.log(`${item.caso}/${item.regla}: generada en ${result.duracion_ms} ms`);
  }catch(error){
    results.push({caso:item.caso,estado:'fallo',duracion_ms:Math.round(performance.now()-started),
      mensaje:error?.message??String(error)});
    console.error(`${item.caso}/${item.regla}: ${error?.message??String(error)}`);
  }
  writeFileSync(join(output,'resumen.json'),JSON.stringify({modelo:model,resultados:results},null,2)+'\n');
}
if(results.some(item=>item.estado==='fallo'))process.exitCode=1;
