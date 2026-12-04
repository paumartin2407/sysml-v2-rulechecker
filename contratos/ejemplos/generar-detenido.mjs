import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const dir = join(root, 'sin-contenido');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const write = (name, value) => writeFileSync(join(dir, name), `${JSON.stringify(value, null, 2)}\n`, 'utf8');
mkdirSync(dir, { recursive: true });
const source = Buffer.from('%%%\n', 'utf8');
writeFileSync(join(dir, 'modelo.sysml'), source);
const file = { ruta: 'modelo.sysml', estado: 'presente', sha256: hash(source) };
const manifest = { version_esquema: '1.0.0', perfil_lenguaje: 'prototipo_dron_2026_08',
  ambito_declarado_completo: true, archivos: [file], dependencias: [] };
write('revision.json', manifest);
const manifestBytes = readFileSync(join(dir, 'revision.json'));
const revisionId = `sha256:${hash(Buffer.from(`${file.ruta}\t${file.estado}\t${file.sha256}\n`))}`;
const diagnostic = { id: 'diag:sin-contenido', origen: 'entrada', codigo: 'SIN_CONTENIDO_UTILIZABLE',
  clase: 'interpretacion', severidad: 'error', mensaje: 'No se obtuvo ningún elemento utilizable del archivo',
  archivo: file.ruta, posicion: null,
  afectaciones: [{ clase: 'ambito', id: 'a:archivo:modelo.sysml', certeza: 'posible', metodo: 'indeterminada' }] };
const model = { version_esquema: '1.0.0', procedencia: 'fixture',
  revision: { id: revisionId, manifiesto_sha256: hash(manifestBytes),
    perfil_lenguaje: manifest.perfil_lenguaje, ambito_declarado_completo: true, archivos: [file] },
  herramientas: { analizador: 'piloto-sysml-v2', version_analizador: '2026-08/0.62.0',
    jar_sha256: 'b1ad9d64b1f0c75730facf25a5e2856bc9df2bb4bd39476df2fdf5ae68cd9350',
    biblioteca_sha256: '4a75a8dbf1d8f392cf3e030a6f561a21d78e3a8a3177422329fc06a0dd052a2f',
    version_adaptador: 'contrato-ilustrativo' },
  importacion: { estado: 'sin_contenido', biblioteca_cargada: true, elementos_utilizables: [] },
  ambitos: [{ id: 'a:revision', clase: 'revision', padre_id: null, objeto_id: null, archivo: null },
    { id: 'a:archivo:modelo.sysml', clase: 'archivo', padre_id: 'a:revision', objeto_id: null, archivo: file.ruta }],
  elementos: [], relaciones: [], referencias: [], dependencias: [], diagnosticos: [diagnostic], busquedas: [],
  fragmentos: [{ archivo: file.ruta, posicion: null, clase: 'no_interpretable',
    descripcion: 'No se reconoció contenido utilizable', diagnostico_id: diagnostic.id }] };
write('modelo-adaptado.json', model);
const profile = JSON.parse(readFileSync(join(root, 'perfil-informe.json'), 'utf8'));
const rules = ['E01', 'E02', 'E03', 'E04', 'E05', 'T01', 'T02', 'T03', 'P01', 'P02'];
const zero = () => ({ cumple: 0, incumple: 0, no_evaluable: 0, no_aplicable: 0 });
const notSelected = rules.filter(rule => !profile.reglas_activas[rule]);
const report = { version_esquema: '1.0.0', procedencia: 'fixture',
  ejecucion: { id: 'fixture:detenido', inicio_utc: '2026-12-03T00:00:00Z',
    fin_utc: '2026-12-03T00:00:01Z', estado: 'detenida', revision_id: revisionId,
    manifiesto_sha256: model.revision.manifiesto_sha256,
    versiones: { analizador: 'piloto-sysml-v2/2026-08/0.62.0',
      jar_sha256: model.herramientas.jar_sha256, biblioteca_sha256: model.herramientas.biblioteca_sha256,
      adaptador: model.herramientas.version_adaptador, motor: 'contrato-ilustrativo', catalogo: '1.0.0' } },
  configuracion_efectiva: profile, contextos: [], resultados: [], reglas_no_seleccionadas: notSelected,
  hallazgos: [], diagnosticos_entrada: [{ id: diagnostic.id, origen: diagnostic.origen,
    codigo: diagnostic.codigo, clase: diagnostic.clase, severidad: diagnostic.severidad,
    mensaje: diagnostic.mensaje, archivo: diagnostic.archivo, posicion: diagnostic.posicion,
    afectaciones_ids: ['a:archivo:modelo.sysml'] }], fallos: [],
  cobertura: { estado: 'sin_contenido', archivos: [file], busquedas: [],
    fragmentos: [{ archivo: file.ruta, posicion: null, clase: 'no_interpretable',
      descripcion: 'No se reconoció contenido utilizable' }],
    limites: ['Sin elementos utilizables; no se iniciaron comprobaciones'] },
  resumen: { estados: zero(), hallazgos: 0, fallos: 0,
    reglas_no_seleccionadas: notSelected.length,
    por_regla: rules.map(regla => ({ regla, estados: zero() })) } };
write('informe-detenido.json', report);
