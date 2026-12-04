import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const examples = process.argv[2] ? resolve(process.argv[2]) : join(here, 'ejemplos');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = path => JSON.parse(readFileSync(path, 'utf8'));
const check = (condition, message) => { if (!condition) throw new Error(message); };
const snapshotsSha = {
  completo: 'a9fb40dfc73ae5b357fad4c5b5315220569a968390737c4191f34023469b8746',
  parcial: '1581fc993efd7dbfa12cb5af5c78835a948fa1ab1757458f1ee94f5772241188',
  'enlace-roto': '0d1a4cd0b41d478dbbb65ec5b4fa64a5740be0a4e90f07346b366a047756ac8d'
};

function load(name, evidenceName) {
  const folder = join(examples, `atribucion-${name}`);
  const manifest = json(join(folder, 'revision.json'));
  const evidenceBytes = readFileSync(join(examples, 'evidencia-piloto', `${evidenceName}.json`));
  check(sha(evidenceBytes) === snapshotsSha[evidenceName], `${name}: cambió la evidencia piloto conservada`);
  const raw = JSON.parse(evidenceBytes);
  const present = manifest.archivos.filter(file => file.estado === 'presente');
  check(raw.bibliotecas_cargadas === 94, `${name}: biblioteca incompleta`);
  check(raw.archivos_fuente.length === present.length, `${name}: archivos cargados distintos del manifiesto`);
  for (const file of present) {
    const bytes = readFileSync(join(folder, file.ruta));
    check(sha(bytes) === file.sha256, `${name}: huella incorrecta en ${file.ruta}`);
    check(raw.archivos_fuente.some(source => source.archivo === file.ruta && source.sha256 === file.sha256),
      `${name}: extracción sin huella de ${file.ruta}`);
  }
  const roots = raw.ambitos.filter(item => item.tipo === 'Package' && item.dueno === null);
  check(roots.length === present.length, `${name}: no hay un paquete raíz por archivo presente`);
  check(raw.miembros.some(item => item.tipo === 'AttributeUsage' && item.nombre === 'masa' &&
    item.dueno === 'Dron::Vehiculo' && item.archivo === 'modelo.sysml'),
  `${name}: atributo propio masa no observado`);
  return { folder, manifest, raw };
}

const complete = load('completa', 'completo');
const partial = load('parcial', 'parcial');
const broken = load('enlace-roto', 'enlace-roto');

function importResolved(data) {
  return data.raw.importaciones.length === 1 &&
    data.raw.importaciones[0].tipo === 'NamespaceImport' &&
    data.raw.importaciones[0].destino === 'Dron' &&
    data.raw.importaciones[0].destino_archivo === 'modelo.sysml' &&
    data.raw.importaciones[0].recursiva === false;
}

check(complete.manifest.ambito_declarado_completo && complete.manifest.archivos.every(file => file.estado === 'presente'),
  'Completo: la revisión no está presente');
check(complete.raw.diagnosticos.length === 0 && importResolved(complete),
  'Completo: importación o diagnósticos inesperados');
check(complete.raw.relaciones.length === 1 && complete.raw.relaciones[0].tipo === 'verificacion' &&
  complete.raw.relaciones[0].requisito === complete.raw.elementos.find(item => item.nombre === 'autonomia')?.id &&
  complete.raw.relaciones[0].caso_verificacion === complete.raw.elementos.find(item => item.nombre === 'pruebaAutonomia')?.id,
  'Completo: vínculo de verificación no resuelto');
check(complete.raw.referencias.length === 1 && complete.raw.referencias[0].estado === 'resuelta',
  'Completo: referencia de verify no resuelta');

check(partial.manifest.archivos.some(file => file.ruta === 'verificacion.sysml' && file.estado === 'ausente'),
  'Parcial: falta declarar el archivo ausente');
check(partial.raw.diagnosticos.length === 0 && partial.raw.relaciones.length === 0 &&
  partial.raw.elementos.filter(item => item.tipo === 'RequirementUsage').length === 2,
  'Parcial: datos presentes inesperados');

check(importResolved(broken), 'Enlace roto: importación no resuelta');
const diagnostic = broken.raw.diagnosticos.find(item => item.codigo?.endsWith('.Linking'));
const relation = broken.raw.relaciones.find(item => item.tipo === 'verificacion');
const unresolved = broken.raw.referencias.filter(item => item.relacion === relation?.id && item.estado === 'no_resuelta');
check(broken.raw.diagnosticos.length === 1 && diagnostic && relation && unresolved.length === 1,
  'Enlace roto: diagnóstico o referencia no atribuibles de forma única');
const issue = diagnostic.posicion;
const owner = relation.posicion;
check(issue && owner && diagnostic.archivo === relation.archivo &&
  owner.desplazamiento <= issue.desplazamiento &&
  issue.desplazamiento + issue.longitud <= owner.desplazamiento + owner.longitud,
  'Enlace roto: el diagnóstico no cae dentro de la relación');
const source = readFileSync(join(broken.folder, diagnostic.archivo), 'utf8');
check(source.slice(issue.desplazamiento, issue.desplazamiento + issue.longitud) === 'inexistente' &&
  unresolved[0].texto_fuente.includes('verify inexistente;'),
  'Enlace roto: el diagnóstico no señala el nombre escrito');

console.log(JSON.stringify({
  completo: { elementos_directos: complete.raw.elementos.length, atributos_en_miembros: 1,
    verificacion_resuelta: true, busqueda_verificaciones_del_caso: 'cerrable_para_forma_explicita_ensayada' },
  parcial: { requisitos_conservados: 2, diagnosticos_xtext: 0, archivo_esperado_ausente: 'verificacion.sysml',
    busqueda_verificaciones: 'incompleta', atributo_local: 'observado' },
  enlace_roto: { codigo: diagnostic.codigo, archivo: diagnostic.archivo, posicion: issue,
    referencia_no_resuelta_unica: unresolved[0].id, atribucion: 'directa_por_rango_y_unicidad',
    busqueda_verificaciones: 'indeterminada' }
}, null, 2));
