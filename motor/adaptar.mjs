import {certificarE04} from './e04.mjs';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, realpathSync, mkdtempSync, rmSync } from 'node:fs';
import { join, resolve, dirname, relative, sep, isAbsolute } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { certificarE01 } from './certificar-e01.mjs';
import { certificarT02 } from './certificar-t02.mjs';
import { certificarT01 } from './certificar-t01.mjs';
import { certificarT03 } from './certificar-t03.mjs';
import { normalizarReferencias } from './normalizar-referencias.mjs';
import { normalizarConexiones } from './normalizar-conexiones.mjs';
import { certificarExtremos } from './certificar-extremos.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const [caseDirArg, profileArg, jarArg, libraryArg, outputArg] = process.argv.slice(2);
if (![caseDirArg, profileArg, jarArg, libraryArg, outputArg].every(Boolean)) {
  throw new Error('Uso: node adaptar.mjs CASO PERFIL JAR BIBLIOTECA SALIDA');
}
const caseDir = resolve(caseDirArg), output = resolve(outputArg);
const manifestBytes = readFileSync(join(caseDir, 'revision.json'));
const manifest = JSON.parse(manifestBytes), profile = JSON.parse(readFileSync(resolve(profileArg)));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const toolHash = hash(readFileSync(resolve(jarArg)));
const requiredJarHash = 'b1ad9d64b1f0c75730facf25a5e2856bc9df2bb4bd39476df2fdf5ae68cd9350';
if (toolHash !== requiredJarHash) throw new Error('La huella del JAR piloto no coincide');
const library=resolve(libraryArg);
const walk=folder=>readdirSync(folder,{withFileTypes:true}).flatMap(entry=>entry.isDirectory()?walk(join(folder,entry.name)):[join(folder,entry.name)]);
const libEntries=walk(library).filter(p=>/\.(sysml|kerml)$/u.test(p)).map(p=>({archivo:relative(library,p).split(sep).join('/'),sha256:hash(readFileSync(p))}))
  .sort((a,b)=>a.archivo<b.archivo?-1:a.archivo>b.archivo?1:0);
const libraryHash=hash(Buffer.from(JSON.stringify(libEntries)));
if(libEntries.length!==94 || libraryHash!=='4a75a8dbf1d8f392cf3e030a6f561a21d78e3a8a3177422329fc06a0dd052a2f') throw new Error('Biblioteca piloto incorrecta');
const present = manifest.archivos.filter(f => f.estado === 'presente');
for(const f of manifest.archivos) if(isAbsolute(f.ruta)||f.ruta.includes('\\')||f.ruta.includes(':')||f.ruta.split('/').some(part=>!part||part==='.'||part==='..')||!f.ruta.endsWith('.sysml')) throw new Error(`Ruta no admitida: ${f.ruta}`);
const realRoot=realpathSync(caseDir);
for (const f of present) {
  const target=realpathSync(join(caseDir,f.ruta));
  const rel=relative(realRoot,target);
  if(rel===''||rel==='..'||rel.startsWith(`..${sep}`)||isAbsolute(rel)) throw new Error(`Archivo fuera de la revisión: ${f.ruta}`);
  if (hash(readFileSync(target)) !== f.sha256) throw new Error(`Huella incorrecta: ${f.ruta}`);
}
for (const f of manifest.archivos.filter(f => f.estado === 'ausente')) if (existsSync(join(caseDir, f.ruta))) throw new Error(`Archivo declarado ausente presente: ${f.ruta}`);
const sorted = [...manifest.archivos].sort((a,b) => Buffer.compare(Buffer.from(a.ruta), Buffer.from(b.ruta)));
const revisionId = 'sha256:' + hash(Buffer.from(sorted.map(f => `${f.ruta}\t${f.estado}\t${f.sha256 ?? '-'}\n`).join('')));
const build=mkdtempSync(join(tmpdir(),'sysml-adaptador-'));
let stdout;
try {
  const compile=spawnSync('javac',['-cp',resolve(jarArg),'-d',build,join(here,'ExtractScope.java')],{encoding:'utf8',maxBuffer:4_000_000});
  if(!existsSync(join(build,'ExtractScope.class'))) throw new Error(`No se compiló el extractor: ${compile.stderr}`);
  const cp = `${build};${resolve(jarArg)}`;
  stdout = execFileSync('java', ['-Xmx2g','-cp',cp,'ExtractScope',library,caseDir,...present.map(f => f.ruta)], {encoding:'utf8',maxBuffer:20_000_000});
} finally { if(resolve(build).startsWith(resolve(tmpdir())+sep)) rmSync(build,{recursive:true,force:true}); }
const rawLine = stdout.split(/\r?\n/).find(s => s.startsWith('ADAPTER_JSON='));
if (!rawLine) throw new Error('El piloto no entregó JSON');
const raw = JSON.parse(rawLine.slice('ADAPTER_JSON='.length));
if (raw.bibliotecas_cargadas !== 94) throw new Error('Biblioteca piloto incompleta');
if (raw.relaciones.some(r=>!['verificacion','satisfaccion','conexion'].includes(r.tipo))) throw new Error('El vínculo está fuera del subconjunto de este ejecutable');
for (const f of present) if (!raw.archivos_fuente.some(x => x.archivo === f.ruta && x.sha256 === f.sha256)) throw new Error(`Archivo no cargado: ${f.ruta}`);
const eid = id => id === null || id === undefined ? null : `e:${id}`;
const rid = id => `r:${id}`;
const fid = f => `a:archivo:${f}`;
const sid = id => `a:${id}`;
const pos = p => p && Number.isInteger(p.desplazamiento) ? p : null;
const inRange = (outer, inner) => outer && inner && outer.desplazamiento <= inner.desplazamiento && inner.desplazamiento + inner.longitud <= outer.desplazamiento + outer.longitud;
const rawElements = new Map(raw.elementos.map(e => [e.id,e]));
const namedScopes = new Map(raw.ambitos.filter(s => s.id && rawElements.has(s.id)).map(s => [s.id,s]));
const scopes = [{id:'a:revision',clase:'revision',padre_id:null,objeto_id:null,archivo:null},
  ...manifest.archivos.map(f => ({id:fid(f.ruta),clase:'archivo',padre_id:'a:revision',objeto_id:null,archivo:f.ruta}))];
for (const s of namedScopes.values()) {
  const parent = s.dueno_id && namedScopes.has(s.dueno_id) ? sid(s.dueno_id) : fid(s.archivo);
  scopes.push({id:sid(s.id),clase:s.tipo === 'Package' ? 'paquete':'propietario',padre_id:parent,objeto_id:eid(s.id),archivo:s.archivo});
}
const scopeForOwner = (owner, file) => owner && namedScopes.has(owner) ? sid(owner) : fid(file);
const elements = raw.elementos.map(e => ({id:eid(e.id),metatipo:e.tipo,nombre:e.nombre,nombre_cualificado:e.nombre_cualificado,
  propietario_id:eid(e.dueno_id),ambito_id:scopeForOwner(e.dueno_id,e.archivo),archivo:e.archivo,posicion:pos(e.posicion),
  integridad:'completa',tipo_escrito_referencia_id:null}));
const libraryFiles=new Set(libEntries.map(x=>resolve(library,x.archivo)));
const rawE01={...raw,relaciones:raw.relaciones.filter(r=>r.tipo!=='conexion')};
const {relations,refs}=normalizarReferencias({raw:rawE01,caseDir,elements,scopeForOwner,libraryFiles});
const conexiones=normalizarConexiones({raw,caseDir,scopeForOwner});
relations.push(...conexiones.relations); refs.push(...conexiones.refs);
const deps=[],diags=[];
for (const [i, imp] of raw.importaciones.entries()) {
  const depId=`dep:import:${i}`, refId=`ref:import:${i}`;
  const source=readFileSync(join(caseDir,imp.archivo),'utf8');
  const written=pos(imp.posicion) ? source.slice(imp.posicion.desplazamiento,imp.posicion.desplazamiento+imp.posicion.longitud).match(/import\s+([^;]+);/u)?.[1]?.trim() ?? null : null;
  const packageMatches=raw.elementos.filter(e=>e.tipo==='Package'&&e.nombre_cualificado===imp.destino&&e.archivo===imp.destino_archivo);
  const targetRawId=imp.destino_id && rawElements.has(imp.destino_id)?imp.destino_id:packageMatches.length===1?packageMatches[0].id:null;
  const target=eid(targetRawId);
  const libraryTarget=!target && imp.destino && imp.destino_archivo && libraryFiles.has(resolve(caseDir,imp.destino_archivo))?imp.destino:null;
  refs.push({id:refId,clase:'importacion',origen_clase:'ambito',origen_id:scopeForOwner(imp.dueno_id,imp.archivo),rol:'paquete',texto_escrito:written,
    estado:target?'resuelta_modelo':libraryTarget?'resuelta_biblioteca':'no_resuelta',destino_id:target,destino_biblioteca:libraryTarget,
    causa:target||libraryTarget?null:'indeterminada',
    archivo:imp.archivo,posicion:pos(imp.posicion),diagnosticos_ids:[]});
  if(!libraryTarget)deps.push({id:depId,tipo:'importacion_paquete',origen_ambito_id:scopeForOwner(imp.dueno_id,imp.archivo),
    destino_ambito_id:target?sid(targetRawId):null,archivo_esperado:imp.destino_archivo,
    estado:target?'resuelta':'indeterminada',visibilidad:imp.visibilidad === 'private'?'privada':'publica',referencia_id:refId});
}
for (const [i,d] of manifest.dependencias.entries()) {
  const observed=raw.importaciones.some(imp => d.tipo==='importacion_paquete' && imp.archivo===d.origen &&
    imp.destino_archivo===d.destino && imp.destino===d.paquete);
  if (!observed) deps.push({id:`dep:manifest:${i}`,tipo:d.tipo,origen_ambito_id:fid(d.origen),destino_ambito_id:fid(d.destino),
    archivo_esperado:d.destino,estado:[d.origen,d.destino].some(route=>manifest.archivos.find(f=>f.ruta===route)?.estado==='ausente')?'ausente':'indeterminada',
    visibilidad:null,referencia_id:null});
}
for (const [i,f] of manifest.archivos.entries()) if (f.estado==='ausente') diags.push({id:`diag:missing:${i}`,origen:'entrada',codigo:'ARCHIVO_AUSENTE',clase:'dependencia',severidad:'error',
  mensaje:`${f.ruta} está declarado pero no se entregó`,archivo:f.ruta,posicion:null,
  afectaciones:[{clase:'ambito',id:fid(f.ruta),certeza:'directa',metodo:'dependencia'}]});
for (const [i,d] of raw.diagnosticos.entries()) {
  const id=`diag:pilot:${i}`, position=pos(d.posicion);
  const containing=relations.filter(r=>r.archivo===d.archivo && inRange(r.posicion,position));
  const source=position ? readFileSync(join(caseDir,d.archivo),'utf8').slice(position.desplazamiento,position.desplazamiento+position.longitud):null;
  const pending=refs.filter(ref=>ref.archivo===d.archivo && !['resuelta_modelo','resuelta_biblioteca'].includes(ref.estado) &&
    inRange(ref.posicion,position) && ref.texto_escrito===source);
  const direct=d.codigo?.endsWith('.Linking') && pending.length===1;
  const containingElements=elements.filter(e=>e.archivo===d.archivo&&inRange(e.posicion,position))
    .sort((a,b)=>a.posicion.longitud-b.posicion.longitud);
  const localValidation=d.codigo?.startsWith('validate')&&containingElements.length>0&&
    (containingElements.length===1||containingElements[0].posicion.longitud<containingElements[1].posicion.longitud);
  const affects=direct ? [{clase:'referencia',id:pending[0].id,certeza:'directa',metodo:'rango_fuente'}] :
    localValidation ? [{clase:'elemento',id:containingElements[0].id,certeza:'directa',metodo:'rango_fuente'}] :
    containing.length===1 ? [{clase:'relacion',id:containing[0].id,certeza:'posible',metodo:'rango_fuente'}] :
    [{clase:'ambito',id:fid(d.archivo),certeza:'posible',metodo:'indeterminada'}];
  diags.push({id,origen:'analizador',codigo:d.codigo,clase:d.codigo?.endsWith('.Linking')?'enlace':d.codigo?.endsWith('.Syntax')?'sintaxis':'otro',
    severidad:d.severidad==='ERROR'?'error':d.severidad==='WARNING'?'advertencia':'informacion',mensaje:d.mensaje,
    archivo:d.archivo,posicion:position,afectaciones:affects});
  if (direct) { pending[0].posicion=position; pending[0].diagnosticos_ids.push(id); }
}
const errors=diags.filter(d=>d.severidad==='error');
const verifiedFiles=raw.archivos_fuente.map(f=>f.archivo);
const rootsOk=present.every(f=>namedScopes.size && [...namedScopes.values()].filter(s=>s.archivo===f.ruta && s.tipo==='Package' && s.dueno_id===null).length===1);
const supportedMembers=new Set(['Package','PartDefinition','AttributeDefinition','PartUsage','AttributeUsage','RequirementUsage','VerificationCaseUsage','ConnectionUsage']);
const supported=raw.importaciones.every(i=>i.tipo==='NamespaceImport' && !i.recursiva &&
  (i.destino_id || i.destino_archivo && libraryFiles.has(resolve(caseDir,i.destino_archivo)) ||
    raw.elementos.filter(e=>e.tipo==='Package'&&e.nombre_cualificado===i.destino&&e.archivo===i.destino_archivo).length===1)) &&
  raw.miembros.every(m=>supportedMembers.has(m.tipo)) && raw.relaciones.every(r=>['verificacion','satisfaccion','conexion'].includes(r.tipo));
const e01Refs=refs.filter(ref=>!conexiones.refs.includes(ref));
const searches=certificarE01({raw:rawE01,manifest,elements,relations,refs:e01Refs,deps,diags,verifiedFiles,rootsOk,libraryFiles,caseDir});
const mkSearch=(id,forma,scope,files,dependencyIds,candidates,relevant,blocks,walked) => ({id,forma,ambito_id:scope,
  estado:blocks.length ? blocks.some(b=>b.causa==='archivo_ausente')?'incompleta':'indeterminada':'exhaustiva',
  metodo:'emf_identidad_y_manifest_0.1.0',archivos_consultados:files,dependencias_consultadas:dependencyIds,candidatos:candidates,
  diagnosticos_relevantes:relevant,pruebas:{archivos_verificados:files,dependencias_resueltas:dependencyIds.filter(id=>deps.find(d=>d.id===id)?.estado==='resuelta'),ambitos_recorridos:walked},bloqueos:blocks});
searches.push(...certificarE04({raw,elements,diags,rootsOk,createSearch:mkSearch}));
searches.push(...certificarExtremos({relations,refs,elements,diags,createSearch:mkSearch}));
for (const owner of elements.filter(e=>e.metatipo==='PartDefinition')) {
  const localErrors=errors.filter(d=>d.archivo===owner.archivo && d.posicion && inRange(owner.posicion,d.posicion));
  const blocks=localErrors.map(d=>({causa:'diagnostico',id:d.id,detalle:'Error dentro de la definición'}));
  if (!owner.posicion || !rootsOk) blocks.push({causa:'forma_no_certificada',id:null,detalle:'Contención local no certificada'});
  searches.push(mkSearch(`b:attrs:${owner.id}`,'atributos_propios',sid(owner.id.slice(2)),[owner.archivo],[],
    elements.filter(e=>e.propietario_id===owner.id && e.metatipo==='AttributeUsage').map(e=>e.id),localErrors.map(d=>d.id),blocks,[sid(owner.id.slice(2))]));
}
const globalBlocks=[];
for (const f of manifest.archivos.filter(f=>f.estado==='ausente')) globalBlocks.push({causa:'archivo_ausente',id:fid(f.ruta),detalle:'Puede contener vínculos explícitos'});
if (!manifest.ambito_declarado_completo || !rootsOk) globalBlocks.push({causa:'forma_no_certificada',id:null,detalle:'Revisión o paquetes raíz sin cierre certificado'});
for (const d of deps.filter(d=>d.estado!=='resuelta' && d.estado!=='ausente')) globalBlocks.push({causa:'importacion_pendiente',id:d.id,detalle:'Dependencia sin destino resuelto'});
if (!supported) globalBlocks.push({causa:'forma_no_certificada',id:null,detalle:'Construcción fuera del subconjunto certificado'});
for (const d of errors.filter(d=>d.origen==='analizador')) globalBlocks.push({causa:'diagnostico',id:d.id,detalle:'Error que puede afectar a vínculos'});
for (const ref of refs.filter(r=>!['resuelta_modelo','resuelta_biblioteca'].includes(r.estado))) globalBlocks.push({causa:'atribucion_indeterminada',id:ref.id,detalle:'Referencia sin destino semántico acreditado'});
const globalSearch=mkSearch('b:verify:revision','verificaciones','a:revision',verifiedFiles,deps.map(d=>d.id),relations.filter(r=>r.clase==='verificacion').map(r=>r.id),
  errors.map(d=>d.id),globalBlocks,['a:revision',...scopes.filter(s=>s.clase==='paquete'||s.clase==='propietario').map(s=>s.id)]);
searches.push(globalSearch);
searches.push(...certificarT02({manifest,elements,relations,refs,deps,diags,verifiedFiles,rootsOk,supported,scopes,caseDir,createSearch:mkSearch}));
searches.push(...certificarT01({manifest,elements,relations,refs,deps,diags,verifiedFiles,rootsOk,supported,scopes,caseDir,createSearch:mkSearch}));
searches.push(...certificarT03({elements,relations,refs,diags,verifiedFiles,scopes,caseDir,createSearch:mkSearch}));
const usableElements=elements.filter(e=>e.metatipo!=='Package');
const noContent=usableElements.length===0 && relations.length===0;
const fragments=diags.filter(d=>d.clase==='sintaxis'&&d.archivo&&
  !relations.some(r=>r.archivo===d.archivo&&inRange(r.posicion,d.posicion)))
  .map(d=>({archivo:d.archivo,posicion:d.posicion,clase:'no_interpretable',descripcion:d.mensaje,diagnostico_id:d.id}));
const model={version_esquema:'1.0.0',procedencia:'extraccion',revision:{id:revisionId,manifiesto_sha256:hash(manifestBytes),
  perfil_lenguaje:manifest.perfil_lenguaje,ambito_declarado_completo:manifest.ambito_declarado_completo,archivos:manifest.archivos},
  herramientas:{analizador:'piloto-sysml-v2',version_analizador:'2026-08/0.62.0',jar_sha256:toolHash,
    biblioteca_sha256:libraryHash,version_adaptador:'0.5.0'},
  importacion:{estado:noContent?'sin_contenido':globalBlocks.length?'parcial':'utilizable',biblioteca_cargada:true,
    elementos_utilizables:noContent?[]:elements.map(e=>e.id)},
  ambitos:scopes,elementos:elements,relaciones:relations,referencias:refs,dependencias:deps,diagnosticos:diags,busquedas:searches,fragmentos:fragments};
mkdirSync(output,{recursive:true});
for (const f of present) writeFileSync(join(output,f.ruta),readFileSync(join(caseDir,f.ruta)));
writeFileSync(join(output,'revision.json'),manifestBytes);
writeFileSync(join(output,'modelo-adaptado.json'),JSON.stringify(model,null,2)+'\n');
writeFileSync(join(output,'perfil.json'),JSON.stringify(profile,null,2)+'\n');
writeFileSync(join(output,'extraccion-piloto.json'),JSON.stringify(raw,null,2)+'\n');
console.log(JSON.stringify({salida:output,elementos:elements.length,relaciones:relations.length,diagnosticos:diags.length,busqueda:globalSearch.estado}));
