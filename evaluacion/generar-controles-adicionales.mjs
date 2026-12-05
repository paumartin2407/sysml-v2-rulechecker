import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const target=join(root,'evaluacion','controles-adicionales-2026-12-05');
if(existsSync(target))throw new Error('Los controles ya están fijados; no se sobrescriben');
const read=path=>JSON.parse(readFileSync(path,'utf8'));
const write=(path,data)=>{mkdirSync(dirname(path),{recursive:true});writeFileSync(path,data);};
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const variants=[
  {id:'verificacion_otro_nombre',source:'verificacion_rota',change:(name,text)=>name==='ensayos.sysml'?
    '\n'+text.replace('verify requisitoFantasma;','verify requisitoInexistente;'):text},
  {id:'conexion_otro_nombre',source:'conexion_sintaxis',change:(name,text)=>name==='flota.sysml'?
    '\n'+text.replace('connection bus connect rotor to ;','connection red connect rotor to ;'):text},
  {id:'definicion_ambigua_otro_nombre',source:'definicion_ambigua',change:(name,text)=>name==='flota.sysml'?
    '\n'+text.replaceAll('Vehiculo','Plataforma'):text,renamePolicy:true},
  {id:'definicion_unica_otro_nombre',source:'base',change:(name,text)=>name==='flota.sysml'?
    '\n'+text.replaceAll('Vehiculo','Plataforma'):text,renamePolicy:true}
];
const labels=[
  {caso:'verificacion_otro_nombre',regla:'E01',selector:{clase:'referencia',texto_escrito:'requisitoInexistente'},estado:'incumple'},
  {caso:'conexion_otro_nombre',regla:'E03',selector:{clase:'relacion',nombre:'red',rol:'destino'},estado:'no_evaluable'},
  {caso:'definicion_ambigua_otro_nombre',regla:'P01',selector:{clase:'politica',nombre:'Flota::Plataforma'},estado:'no_evaluable'},
  {caso:'definicion_ambigua_otro_nombre',regla:'P02',selector:{clase:'politica',nombre:'Flota::Plataforma'},estado:'no_evaluable'},
  {caso:'definicion_unica_otro_nombre',regla:'P01',selector:{clase:'elemento',nombre_cualificado:'Flota::Plataforma'},estado:'incumple'},
  {caso:'definicion_unica_otro_nombre',regla:'P02',selector:{clase:'elemento',nombre_cualificado:'Flota::Plataforma::rotor'},estado:'cumple'}
];
const files=[];
for(const variant of variants){
  const source=join(root,'evaluacion','casos',variant.source),dest=join(target,'casos',variant.id);
  const manifest=read(join(source,'revision.json')),profile=read(join(source,'perfil.json'));
  for(const entry of manifest.archivos.filter(f=>f.estado==='presente')){
    const text=readFileSync(join(source,entry.ruta),'utf8'),changed=variant.change(entry.ruta,text);
    if(changed===text&&((variant.id==='verificacion_otro_nombre'&&entry.ruta==='ensayos.sysml')||
      (variant.id!=='verificacion_otro_nombre'&&entry.ruta==='flota.sysml')))
      throw new Error(`No se aplicó la variante: ${variant.id}`);
    const bytes=Buffer.from(changed);
    entry.sha256=sha(bytes);
    const relative=`casos/${variant.id}/${entry.ruta}`;
    write(join(target,relative),bytes);files.push({ruta:relative,sha256:sha(bytes)});
  }
  if(variant.renamePolicy)for(const rule of ['P01','P02'])for(const policy of profile.politicas[rule])
    policy.definicion=policy.definicion.replace('Flota::Vehiculo','Flota::Plataforma');
  for(const [name,value] of [['revision.json',manifest],['perfil.json',profile]]){
    const relative=`casos/${variant.id}/${name}`,bytes=Buffer.from(JSON.stringify(value,null,2)+'\n');
    write(join(target,relative),bytes);files.push({ruta:relative,sha256:sha(bytes)});
  }
}
const labelBytes=Buffer.from(JSON.stringify({version:'1.0.0',fecha_fijacion:'2026-12-05',
  origen:'Controles adicionales diseñados después de observar las discrepancias originales; no son batería ciega.',
  etiquetas:labels},null,2)+'\n');
write(join(target,'etiquetas.json'),labelBytes);files.push({ruta:'etiquetas.json',sha256:sha(labelBytes)});
write(join(target,'sellado.json'),JSON.stringify({version:'1.0.0',archivos:files.sort((a,b)=>a.ruta.localeCompare(b.ruta))},null,2)+'\n');
console.log(`${variants.length} variantes y ${labels.length} resultados esperados fijados`);
