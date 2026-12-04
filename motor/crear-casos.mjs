import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
const repo=resolve(process.argv[2]);
const out=resolve(process.argv[3]);
const baseDir=join(repo,'prototipo/hito-reglas/casos/base');
const names=['arquitectura.sysml','requisitos.sysml','tipos.sysml','verificacion.sysml'];
const base=Object.fromEntries(names.map(name=>[name,readFileSync(join(baseDir,name),'utf8')]));
const profile=JSON.parse(readFileSync(join(repo,'motor/controles-e01/nombre-inexistente/perfil.json')));
const variants={
  base:{},
  requisito_invalido:{'verificacion.sysml':base['verificacion.sysml'].replace('satisfy autonomia by dron;','satisfy inexistente by dron;')},
  componente_invalido:{'verificacion.sysml':base['verificacion.sysml'].replace('satisfy autonomia by dron;','satisfy autonomia by fantasma;')},
  tipo_part_invalido:{'arquitectura.sysml':base['arquitectura.sysml'].replace('part motor : Motor;','part motor : MotorInexistente;')},
  tipos_multiples:{'arquitectura.sysml':base['arquitectura.sysml'].replace('part motor : Motor;','part motor : Motor, Control;')},
  tipo_atributo_invalido:{'arquitectura.sysml':base['arquitectura.sysml'].replace('attribute masa : Real;','attribute masa : TipoInexistente;')},
  tipos_ausentes:{'tipos.sysml':null},
  requisitos_ausentes:{'requisitos.sysml':null},
  arquitectura_ausente:{'arquitectura.sysml':null},
  atributo_modelo:{'arquitectura.sysml':base['arquitectura.sysml'].replace('attribute masa : Real;','attribute masa : Energia;'),
    'tipos.sysml':base['tipos.sysml'].replace('part def Control;','part def Control;\n    attribute def Energia;')},
  atributo_modelo_ausente:{'arquitectura.sysml':base['arquitectura.sysml'].replace('attribute masa : Real;','attribute masa : Energia;'),
    'tipos.sysml':null},
  nombres_cualificados:{'arquitectura.sysml':base['arquitectura.sysml'].replace('part motor : Motor;','part motor : TiposDron::Motor;'),
    'verificacion.sysml':base['verificacion.sysml'].replace('satisfy autonomia by dron;','satisfy Requisitos::autonomia by Arquitectura::dron;')
      .replace('verify autonomia;','verify Requisitos::autonomia;')},
  tipo_biblioteca_cualificado:{'arquitectura.sysml':base['arquitectura.sysml'].replace('attribute masa : Real;','attribute masa : ScalarValues::Real;')},
  tipo_cualificado_invalido:{'arquitectura.sysml':base['arquitectura.sysml'].replace('part motor : Motor;','part motor : TiposDron::MotorInexistente;')}
};
const sha=x=>createHash('sha256').update(x).digest('hex');
for(const [variant,changes] of Object.entries(variants)){
  const dir=join(out,variant);mkdirSync(dir,{recursive:true});
  const files=names.map(ruta=>{
    const text=Object.hasOwn(changes,ruta)?changes[ruta]:base[ruta];
    if(text!==null)writeFileSync(join(dir,ruta),text);
    return {ruta,estado:text===null?'ausente':'presente',sha256:text===null?null:sha(Buffer.from(text))};
  });
  const manifest={version_esquema:'1.0.0',perfil_lenguaje:'prototipo_dron_2026_08',ambito_declarado_completo:true,archivos:files,
    dependencias:[{origen:'arquitectura.sysml',destino:'tipos.sysml',tipo:'importacion_paquete',paquete:'TiposDron'},
      {origen:'verificacion.sysml',destino:'arquitectura.sysml',tipo:'importacion_paquete',paquete:'Arquitectura'},
      {origen:'verificacion.sysml',destino:'requisitos.sysml',tipo:'importacion_paquete',paquete:'Requisitos'}]};
  writeFileSync(join(dir,'revision.json'),JSON.stringify(manifest,null,2)+'\n');
  writeFileSync(join(dir,'perfil.json'),JSON.stringify(profile,null,2)+'\n');
}
console.log(`Creados ${Object.keys(variants).length} casos`);

const ambiguous={
  requisito_ambiguo:{
    extra:'package Requisitos2 { requirement autonomia; }\n',extraFile:'requisitos2.sysml',extraPackage:'Requisitos2',
    changed:'verificacion.sysml',old:'private import Requisitos::*;',replacement:'private import Requisitos::*;\n    private import Requisitos2::*;'},
  componente_ambiguo:{
    extra:'package Alternativa { part dron; }\n',extraFile:'alternativa.sysml',extraPackage:'Alternativa',
    changed:'verificacion.sysml',old:'private import Arquitectura::*;',replacement:'private import Arquitectura::*;\n    private import Alternativa::*;'},
  tipo_ambiguo:{
    extra:'package TiposExtra { part def Motor; }\n',extraFile:'tipos_extra.sysml',extraPackage:'TiposExtra',
    changed:'arquitectura.sysml',old:'private import TiposDron::*;',replacement:'private import TiposDron::*;\n    private import TiposExtra::*;'}
};
for(const [name,v] of Object.entries(ambiguous)){
  const dir=join(out,name);mkdirSync(dir,{recursive:true});
  const manifest=JSON.parse(readFileSync(join(out,'base','revision.json')));
  for(const file of manifest.archivos){
    const text=file.ruta===v.changed?base[file.ruta].replace(v.old,v.replacement):base[file.ruta];
    writeFileSync(join(dir,file.ruta),text);file.sha256=sha(Buffer.from(text));
  }
  writeFileSync(join(dir,v.extraFile),v.extra);
  manifest.archivos.push({ruta:v.extraFile,estado:'presente',sha256:sha(Buffer.from(v.extra))});
  manifest.dependencias.push({origen:v.changed,destino:v.extraFile,tipo:'importacion_paquete',paquete:v.extraPackage});
  writeFileSync(join(dir,'revision.json'),JSON.stringify(manifest,null,2)+'\n');
  writeFileSync(join(dir,'perfil.json'),JSON.stringify(profile,null,2)+'\n');
}
console.log(`Creados ${Object.keys(ambiguous).length} casos ambiguos`);
