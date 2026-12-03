// Copia un entorno aislado y analiza el mismo dron de cuatro archivos.
// Uso: node probar_entorno_limpio.mjs <pilot-package> <sysmlv2.exe> <destino-nuevo>
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const [pilotPackage, toolkitBinary, destination] = process.argv.slice(2).map(p => path.resolve(p));
if (!pilotPackage || !toolkitBinary || !destination) throw new Error('Faltan argumentos');
if (fs.existsSync(destination)) throw new Error('El destino debe ser nuevo para esta prueba');
const sha = p => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const readJson = p => JSON.parse(fs.readFileSync(p, 'utf8'));
function run(bin, args, cwd, env = process.env) {
  let result;
  const start = performance.now();
  for (let attempt = 0; attempt < 2; attempt++) {
    result = spawnSync(bin, args, { cwd, env, encoding: 'utf8', timeout: 120000, maxBuffer: 128 * 1024 * 1024 });
    if (!result.error || result.error.code !== 'UNKNOWN') break;
  }
  if (result.error) throw result.error;
  return { ...result, seconds: (performance.now() - start) / 1000 };
}
function filesRecursively(folder) {
  return fs.readdirSync(folder, { withFileTypes: true }).flatMap(x => {
    const p = path.join(folder, x.name);
    return x.isDirectory() ? filesRecursively(p) : [p];
  });
}
const sourceJar = path.join(pilotPackage, 'sysml', 'jupyter-sysml-kernel-0.62.0-all.jar');
const sourceLibrary = path.join(pilotPackage, 'sysml', 'sysml.library');
const pilotLicense = path.join(pilotPackage, 'LICENSE');
const toolkitLicense = path.join(path.dirname(toolkitBinary), 'LICENSE');
for (const p of [sourceJar, sourceLibrary, toolkitBinary, pilotLicense, toolkitLicense]) {
  if (!fs.existsSync(p)) throw new Error(`No existe ${p}`);
}
fs.mkdirSync(destination, { recursive: false });
const bundle = path.join(destination, 'bundle');
fs.mkdirSync(bundle);
const jar = path.join(bundle, 'pilot.jar');
const library = path.join(bundle, 'sysml.library');
const toolkit = path.join(bundle, path.basename(toolkitBinary));
fs.copyFileSync(sourceJar, jar);
fs.cpSync(sourceLibrary, library, { recursive: true });
fs.copyFileSync(toolkitBinary, toolkit);
fs.copyFileSync(pilotLicense, path.join(bundle, 'PILOT-LICENSE'));
fs.copyFileSync(toolkitLicense, path.join(bundle, 'TOOLKIT-LICENSE'));
const model = path.join(destination, 'modelo');
fs.mkdirSync(model);
const manifest = readJson(path.join(here, 'casos', 'base', 'revision.json'));
for (const file of manifest.archivos) fs.copyFileSync(path.join(here, 'casos', 'base', file), path.join(model, file));
const inspector = path.join(destination, 'Inspector.java');
fs.copyFileSync(path.join(here, '..', 'evaluacion-piloto', 'Inspector.java'), inspector);
const classes = path.join(destination, 'classes');
fs.mkdirSync(classes);
const libEntries = filesRecursively(library).filter(p => /\.(sysml|kerml)$/.test(p))
  .map(p => ({ archivo: path.relative(library, p).split(path.sep).join('/'), sha256: sha(p) }))
  .sort((a, b) => a.archivo < b.archivo ? -1 : a.archivo > b.archivo ? 1 : 0);
const libHash = crypto.createHash('sha256').update(JSON.stringify(libEntries.map(x => ({ archivo: x.archivo, sha256: x.sha256 })))).digest('hex');
// El hash de conjunto original se verifica también desde la configuración del prototipo.
const profile = readJson(path.join(here, '..', '..', 'config', 'lenguaje.json'));
if (sha(jar) !== 'b1ad9d64b1f0c75730facf25a5e2856bc9df2bb4bd39476df2fdf5ae68cd9350'
    || sha(toolkit) !== '8a0ef194021c2a2c28e068d10d9beb8fb94eb7cc134b0e676b79229c37ddb2a9'
    || libEntries.length !== 94 || libHash !== profile.biblioteca_sha256_conjunto) {
  throw new Error('Distribución copiada inesperada');
}
for (const [file, digest] of Object.entries(manifest.archivos_presentes_sha256)) {
  if (sha(path.join(model, file)) !== digest) throw new Error(`${file}: modelo cambiado`);
}
const java = run('java', ['-version'], destination);
const javac = run('javac', ['-version'], destination);
let toolkitVersion = null, toolkitBlock = null;
try { toolkitVersion = run(toolkit, ['--version'], destination); }
catch (error) { toolkitBlock = String(error.message); }
const compile = run('javac', ['-encoding', 'UTF-8', '-cp', jar, '-d', classes, inspector], destination);
if (compile.status !== 0) throw new Error(compile.stderr);
const inputs = manifest.archivos.map(x => path.join(model, x));
const pilot = run('java', ['-Xmx2g', '-cp', classes + path.delimiter + jar, 'Inspector', library, ...inputs], destination);
const line = pilot.stdout.split(/\r?\n/).find(x => x.startsWith('RESULT='));
if (pilot.status !== 0 || !line) throw new Error(`Piloto: ${pilot.stderr.slice(-1000)}`);
const p = JSON.parse(line.slice(7));
const env = { ...process.env, SYSMLV2_LIB_CACHE: 'off' };
let check = null, convert = null, c = null, graph = null;
if (!toolkitBlock) {
  check = run(toolkit, ['check', '--format', 'json', '--lib', library, ...inputs], destination, env);
  c = JSON.parse(check.stdout);
  convert = run(toolkit, ['convert', '--to', 'full-json', '--lib', library, ...inputs], destination, env);
  if (convert.status !== 0) throw new Error(`Toolkit convert: ${convert.stderr.slice(-1000)}`);
  graph = JSON.parse(convert.stdout);
}
if (p.diagnosticos.length || !p.elementos.some(x => x.tipo === 'ConnectionUsage' && x.nombre === 'enlace')
    || (c && (c.findings.length || !graph.some(x => x['@type'] === 'ConnectionUsage' && x.declaredName === 'enlace')))) {
  throw new Error('El dron base no se reconoció igual que en los ensayos');
}
const report = {
  alcance: 'Entorno nuevo con copias locales; requiere JDK 21 y Node instalados. Medición única, sin caché de biblioteca toolkit.',
  perfil: { sysml: profile.sysml, kerml: profile.kerml },
  archivos: { jar_sha256: sha(jar), toolkit_sha256: sha(toolkit), bibliotecas: libEntries.length,
    biblioteca_sha256_calculado: libHash, biblioteca_sha256_declarado: profile.biblioteca_sha256_conjunto,
    modelo: manifest.archivos_presentes_sha256 },
  versiones: { java: (java.stderr || java.stdout).trim(), javac: (javac.stdout || javac.stderr).trim(),
    toolkit: toolkitVersion?.stdout?.trim() || null },
  licencias_en_bundle: {
    piloto: fs.readFileSync(path.join(bundle, 'PILOT-LICENSE'), 'utf8').split(/\r?\n/)[0],
    toolkit: fs.readFileSync(path.join(bundle, 'TOOLKIT-LICENSE'), 'utf8').split(/\r?\n/).find(x => x.includes('Apache License')),
    revision_dependencias_transitivas: 'Pendiente de inventario completo del JAR antes de redistribuir'
  },
  tiempos_segundos: { compilacion_inspector: compile.seconds, piloto_analisis: pilot.seconds,
    toolkit_check: check?.seconds ?? null, toolkit_convert: convert?.seconds ?? null },
  resultado: { piloto_diagnosticos: p.diagnosticos.length, piloto_elementos: p.elementos.length,
    toolkit_diagnosticos: c?.findings?.length ?? null, toolkit_elementos: graph?.length ?? null,
    toolkit_copia_ejecutable: toolkitBlock ? 'fallo_de_ejecucion' : 'funciona',
    toolkit_error_ejecucion: toolkitBlock }
};
fs.writeFileSync(path.join(here, 'instalacion-limpia.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ tiempos_segundos: report.tiempos_segundos, resultado: report.resultado }, null, 2));
