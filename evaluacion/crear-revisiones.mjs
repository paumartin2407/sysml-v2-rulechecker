import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root=dirname(fileURLToPath(import.meta.url));
const create=process.argv[2]==='--crear';
if(process.argv.length>3||process.argv.length===3&&!create)
  throw new Error('Uso: node evaluacion/crear-revisiones.mjs [--crear]');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const base={
  'flota.sysml':`package Flota {
    private import ScalarValues::*;
    private import Modulos::*;
    part def Vehiculo {
        attribute peso : Real;
        part rotor : Rotor;
        part sensor : Sensor;
        part reserva;
        part camara : Sensor;
        connection bus connect rotor to sensor;
    }
    part aeronave : Vehiculo;
    part def Carga { attribute volumen : Real; }
}
`,
  'objetivos.sysml':`package Objetivos {
    requirement estabilidad;
    requirement aterrizaje;
    requirement alcance;
}
`,
  'ensayos.sysml':`package Ensayos {
    private import Flota::*;
    private import Objetivos::*;
    satisfy estabilidad by aeronave;
    verification pruebaEstabilidad { objective { verify estabilidad; } }
    verification pruebaAterrizaje { objective { verify aterrizaje; } }
    verification pruebaSinObjetivo { objective { } }
}
`,
  'modulos.sysml':`package Modulos {
    part def Rotor;
    part def Sensor;
}
`
};
const profile={version_esquema:'1.0.0',nombre:'corpus-dron-reservado',
  reglas_activas:Object.fromEntries(['E01','E02','E03','E04','E05','T01','T02','T03','P01','P02'].map(rule=>[rule,true])),
  politicas:{
    T01:['Objetivos::estabilidad','Objetivos::aterrizaje'],
    T02:['Objetivos::estabilidad','Objetivos::alcance'],
    T03:['Ensayos::pruebaEstabilidad','Ensayos::pruebaSinObjetivo'],
    P01:[{definicion:'Flota::Vehiculo',atributos:['peso','autonomia']},{definicion:'Flota::Carga',atributos:['volumen']}],
    P02:[{definicion:'Flota::Vehiculo',componentes:['rotor','sensor','reserva']}]
  }};
const replace=(files,file,from,to)=>{
  assert.ok(files[file].includes(from),`${file}: no se encuentra ${from}`);
  files[file]=files[file].replace(from,to);
};
const variants={
  base:()=>{},
  requisito_roto:files=>replace(files,'ensayos.sysml','satisfy estabilidad by aeronave;','satisfy requisitoFantasma by aeronave;'),
  tipo_invalido:files=>replace(files,'flota.sysml','part rotor : Rotor;','part rotor : RotorAusente;'),
  modulos_ausentes:files=>{delete files['modulos.sysml'];},
  conexion_vacia:files=>replace(files,'flota.sysml','connection bus connect rotor to sensor;','connection bus;'),
  conexion_categoria:files=>replace(files,'flota.sysml','connection bus connect rotor to sensor;','connection bus connect rotor to peso;'),
  conexion_sin_resolver:files=>replace(files,'flota.sysml','connection bus connect rotor to sensor;','connection bus connect rotor to miembroFantasma;'),
  conexion_sintaxis:files=>replace(files,'flota.sysml','connection bus connect rotor to sensor;','connection bus connect rotor to ;'),
  componente_duplicado:files=>replace(files,'flota.sysml','part sensor : Sensor;','part sensor : Sensor;\n        part sensor : Sensor;'),
  atributo_sintaxis:files=>replace(files,'flota.sysml','attribute peso : Real;','attribute peso : ;'),
  sin_satisfaccion:files=>replace(files,'ensayos.sysml','satisfy estabilidad by aeronave;',''),
  verificacion_rota:files=>replace(files,'ensayos.sysml','verify estabilidad;','verify requisitoFantasma;'),
  sin_conexion:files=>replace(files,'flota.sysml','connection bus connect rotor to sensor;',''),
  definicion_ambigua:files=>replace(files,'flota.sysml','part def Carga { attribute volumen : Real; }','part def Carga { attribute volumen : Real; }\n    part def Vehiculo { attribute peso; }'),
  flota_ausente:files=>{delete files['flota.sysml'];}
};
const dependencies=[
  {origen:'flota.sysml',destino:'modulos.sysml',tipo:'importacion_paquete',paquete:'Modulos'},
  {origen:'ensayos.sysml',destino:'flota.sysml',tipo:'importacion_paquete',paquete:'Flota'},
  {origen:'ensayos.sysml',destino:'objetivos.sysml',tipo:'importacion_paquete',paquete:'Objetivos'}
];
const writeOrCheck=(path,text)=>{
  if(existsSync(path)) assert.equal(readFileSync(path,'utf8'),text,`Contenido fijado distinto: ${path}`);
  else if(create) {mkdirSync(dirname(path),{recursive:true});writeFileSync(path,text);}
  else throw new Error(`Falta ${path}; use --crear solo al preparar el corpus`);
};
for(const [name,mutate] of Object.entries(variants)){
  const files=structuredClone(base);
  mutate(files);
  const dir=join(root,'casos',name);
  for(const [path,text] of Object.entries(files)) writeOrCheck(join(dir,path),text);
  const manifest={version_esquema:'1.0.0',perfil_lenguaje:'prototipo_dron_2026_08',ambito_declarado_completo:true,
    archivos:Object.keys(base).sort().map(path=>({ruta:path,estado:Object.hasOwn(files,path)?'presente':'ausente',
      sha256:Object.hasOwn(files,path)?sha(Buffer.from(files[path],'utf8')):null})),dependencias:dependencies};
  writeOrCheck(join(dir,'revision.json'),`${JSON.stringify(manifest,null,2)}\n`);
  writeOrCheck(join(dir,'perfil.json'),`${JSON.stringify(profile,null,2)}\n`);
}
console.log(`Corpus reservado: ${Object.keys(variants).length} revisiones con fuentes y perfiles verificados`);
