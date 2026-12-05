import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

if(process.argv.length!==3) throw new Error('Uso: node evaluacion/inspeccionar-etiquetas.mjs <directorio-de-resultados>');
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const output=resolve(process.argv[2]),read=path=>JSON.parse(readFileSync(path,'utf8'));
const labels=read(join(root,'evaluacion','etiquetas.json'));

for(const test of labels.casos){
  const dir=join(output,test.id),model=read(join(dir,'modelo-adaptado.json')),
    report=read(join(dir,'informe.json'));
  const objects=new Map([...model.elementos,...model.relaciones,...model.referencias].map(item=>[item.id,item]));
  console.log(`\n## ${test.id}`);
  for(const label of test.etiquetas){
    const qualified=[...label.contexto.matchAll(/[A-Za-z_][A-Za-z0-9_]*(?:::[A-Za-z_][A-Za-z0-9_]*)+/gu)]
      .map(match=>match[0]);
    const simple=[...label.contexto.matchAll(/(?:connection|tipo escrito|rol)\s+([A-Za-z_][A-Za-z0-9_]*)/gu)]
      .map(match=>match[1]);
    const file=label.contexto.split(':')[0];
    const all=report.resultados.filter(item=>item.regla===label.regla).map(item=>{
      const evidence=item.evidencia??{};
      const related=[...(evidence.elementos_ids??[]),...(evidence.relaciones_ids??[]),
        ...(evidence.referencias_ids??[])].map(id=>objects.get(id)).filter(Boolean);
      const desc=related.map(obj=>obj.nombre_cualificado??obj.nombre??obj.texto_escrito??obj.id).join(', ');
      const search=`${item.contexto_id} ${desc}`;
      const score=(item.contexto_id.includes(file)?2:0)+
        qualified.reduce((sum,name)=>sum+(search.includes(name)?5:0),0)+
        simple.reduce((sum,name)=>sum+(search.includes(name)?2:0),0);
      return {item,desc,score};
    }).sort((a,b)=>b.score-a.score);
    console.log(`${label.id} ${label.regla} ${label.estado} :: ${label.contexto}`);
    for(const candidate of all.slice(0,Math.min(all.length,all[0]?.score?5:3)))
      console.log(`  ${candidate.score} ${candidate.item.estado} ${candidate.item.id} | ${candidate.desc} | ${candidate.item.motivo?.codigo??''}`);
  }
}
