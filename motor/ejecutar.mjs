import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const validator = resolve(here, '../contratos/validar.mjs');
const jarHash = 'b1ad9d64b1f0c75730facf25a5e2856bc9df2bb4bd39476df2fdf5ae68cd9350';
const libraryHash = '4a75a8dbf1d8f392cf3e030a6f561a21d78e3a8a3177422329fc06a0dd052a2f';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const failure = (codigo, etapa, mensaje) => ({ codigo, etapa, mensaje });
const response = (id_solicitud, estado, ejecucion_estado = null, artefactos = null, error = null) =>
  ({ version_esquema: '1.0.0', id_solicitud, estado, ejecucion_estado, artefactos, error });
const emit = (value, code) => {
  process.stdout.write(`${JSON.stringify(value)}\n`);
  process.exitCode = code;
};
const reject = (codigo, etapa, mensaje) => { throw failure(codigo, etapa, mensaje); };

function parseArgs(args) {
  const parsed = {};
  for (let i = 0; i < args.length; i += 2) {
    const key = args[i];
    if (!['--solicitud', '--jar', '--biblioteca'].includes(key) || !args[i + 1] || parsed[key]) {
      reject('SOLICITUD_INVALIDA', 'entrada', 'Se requieren --solicitud, --jar y --biblioteca una sola vez');
    }
    parsed[key] = args[i + 1];
  }
  if (args.length !== 6 || Object.keys(parsed).length !== 3) {
    reject('SOLICITUD_INVALIDA', 'entrada', 'Argumentos de invocación inválidos');
  }
  return parsed;
}

function readRequest(path) {
  let value;
  try { value = JSON.parse(readFileSync(path, 'utf8')); }
  catch { reject('SOLICITUD_INVALIDA', 'entrada', 'No se pudo leer la solicitud JSON'); }
  const keys = ['version_esquema', 'id_solicitud', 'revision_dir', 'perfil', 'salida_dir'];
  if (!value || Array.isArray(value) || typeof value !== 'object' ||
      Object.keys(value).length !== keys.length || keys.some(key => !Object.hasOwn(value, key)) ||
      value.version_esquema !== '1.0.0' ||
      keys.slice(1).some(key => typeof value[key] !== 'string' || value[key].trim() === '')) {
    reject('SOLICITUD_INVALIDA', 'entrada', 'La solicitud no satisface su esquema');
  }
  return value;
}

function runNode(script, args) {
  const result = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', maxBuffer: 32_000_000 });
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.error) process.stderr.write(`${result.error.message}\n`);
  if (result.status !== 0 && result.stdout) process.stderr.write(result.stdout);
  return result.status === 0 && !result.error;
}

function checkInstallation(jar, library) {
  try {
    if (!statSync(jar).isFile() || hash(readFileSync(jar)) !== jarHash || !statSync(library).isDirectory()) {
      reject('INSTALACION_INVALIDA', 'adaptador', 'El JAR o la biblioteca no coinciden con la distribución fijada');
    }
    const visit = folder => readdirSync(folder, { withFileTypes: true }).flatMap(item =>
      item.isDirectory() ? visit(join(folder, item.name)) : [join(folder, item.name)]);
    const files = visit(library).filter(file => /\.(sysml|kerml)$/u.test(file))
      .map(file => ({ archivo: relative(library, file).split(sep).join('/'), sha256: hash(readFileSync(file)) }))
      .sort((a, b) => a.archivo < b.archivo ? -1 : a.archivo > b.archivo ? 1 : 0);
    if (files.length !== 94 || hash(Buffer.from(JSON.stringify(files))) !== libraryHash) {
      reject('INSTALACION_INVALIDA', 'adaptador', 'Las bibliotecas SysML/KerML no coinciden con la distribución fijada');
    }
  } catch (error) {
    if (error?.codigo) throw error;
    reject('INSTALACION_INVALIDA', 'adaptador', 'No se pudo leer la distribución del analizador');
  }
  const java = spawnSync('java', ['-version'], { encoding: 'utf8' });
  const javac = spawnSync('javac', ['-version'], { encoding: 'utf8' });
  if (java.error || javac.error || java.status !== 0 || javac.status !== 0 ||
      !/(?:openjdk|java) version "21(?:\.|\")/.test(`${java.stdout}${java.stderr}`) ||
      !/^javac 21(?:\.|\s|$)/u.test(`${javac.stdout}${javac.stderr}`.trim())) {
    reject('INSTALACION_INVALIDA', 'adaptador', 'Se requiere JDK 21 con java y javac disponibles');
  }
}

let id = 'solicitud-desconocida';
let scratch = null;
try {
  const args = parseArgs(process.argv.slice(2));
  const requestPath = resolve(args['--solicitud']);
  const request = readRequest(requestPath);
  id = request.id_solicitud;
  const base = dirname(requestPath);
  const revision = resolve(base, request.revision_dir);
  const profile = resolve(base, request.perfil);
  const output = resolve(base, request.salida_dir);
  if (existsSync(output)) reject('SOLICITUD_INVALIDA', 'entrada', 'El directorio de salida ya existe');
  const fromRevision = relative(revision, output);
  if (fromRevision === '' || fromRevision === '..' || (!fromRevision.startsWith(`..${sep}`) && !isAbsolute(fromRevision))) {
    reject('SOLICITUD_INVALIDA', 'entrada', 'La salida no puede estar dentro de la revisión');
  }
  if (!runNode(validator, ['revision', join(revision, 'revision.json')])) {
    reject('REVISION_INVALIDA', 'entrada', 'La revisión, sus archivos o sus huellas no son válidos');
  }
  if (!runNode(validator, ['perfil', profile])) {
    reject('PERFIL_INVALIDO', 'entrada', 'El perfil no satisface su esquema o sus dominios');
  }
  const jar = resolve(args['--jar']);
  const library = resolve(args['--biblioteca']);
  checkInstallation(jar, library);
  mkdirSync(dirname(output), { recursive: true });
  scratch = mkdtempSync(join(dirname(output), '.analisis-'));
  if (!runNode(join(here, 'adaptar.mjs'), [revision, profile, jar, library, scratch]) ||
      !runNode(validator, ['modelo', join(scratch, 'modelo-adaptado.json')])) {
    reject('ANALISIS_FALLIDO', 'adaptador', 'El adaptador no entregó un modelo válido');
  }
  if (!runNode(join(here, 'informar.mjs'), [scratch])) {
    reject('MOTOR_FALLIDO', 'motor', 'El motor no terminó la evaluación');
  }
  if (!runNode(validator, ['informe', join(scratch, 'informe.json')])) {
    reject('INFORME_INVALIDO', 'motor', 'El informe no satisface el contrato de resultados');
  }
  const report = JSON.parse(readFileSync(join(scratch, 'informe.json'), 'utf8'));
  if (existsSync(output)) reject('SOLICITUD_INVALIDA', 'entrada', 'La salida apareció durante el análisis');
  renameSync(scratch, output);
  scratch = null;
  emit(response(id, 'informe', report.ejecucion.estado,
    { modelo: 'modelo-adaptado.json', informe: 'informe.json' }), 0);
} catch (error) {
  if (scratch !== null && existsSync(scratch)) rmSync(scratch, { recursive: true, force: true });
  const known = error && typeof error.codigo === 'string' ? error :
    failure('ANALISIS_FALLIDO', 'adaptador', 'La ejecución local terminó inesperadamente');
  if (!error?.codigo) process.stderr.write(`${error?.stack ?? error}\n`);
  emit(response(id, known.etapa === 'entrada' ? 'rechazada' : 'fallida', null, null, known),
    known.etapa === 'entrada' ? 2 : 3);
}
