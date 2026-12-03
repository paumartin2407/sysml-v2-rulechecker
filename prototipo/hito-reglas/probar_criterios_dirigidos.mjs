// Repite los controles dirigidos de aceptación con el JAR y la CLI fijados.
// Uso: node probar_criterios_dirigidos.mjs <jar> <biblioteca> <sysmlv2.exe>
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const cases = path.join(here, 'casos');
const [jar, library, toolkit] = process.argv.slice(2).map(p => path.resolve(p));
if (!jar || !library || !toolkit) {
  throw new Error('Uso: node probar_criterios_dirigidos.mjs <jar> <biblioteca> <sysmlv2.exe>');
}
const expected = {
  jar: 'b1ad9d64b1f0c75730facf25a5e2856bc9df2bb4bd39476df2fdf5ae68cd9350',
  toolkit: '8a0ef194021c2a2c28e068d10d9beb8fb94eb7cc134b0e676b79229c37ddb2a9'
};
const sha = data => crypto.createHash('sha256').update(data).digest('hex');
const read = p => fs.readFileSync(p, 'utf8');
const json = p => JSON.parse(read(p));
const write = (p, value) => fs.writeFileSync(p, JSON.stringify(value, null, 2) + '\n');
function run(bin, args, cwd, env = process.env) {
  const result = spawnSync(bin, args, { cwd, env, encoding: 'utf8', timeout: 120000, maxBuffer: 128 * 1024 * 1024 });
  if (result.error) throw result.error;
  return result;
}
function replaceOnce(text, before, after) {
  if (text.split(before).length !== 2) throw new Error(`No hay una coincidencia única de ${before}`);
  return text.replace(before, after);
}
const variants = {
  conexion_destino_inexistente: ['arquitectura.sysml', 'connection enlace connect control to motor;', 'connection enlace connect control to extremoInexistente;'],
  conexion_sintaxis: ['arquitectura.sysml', 'connection enlace connect control to motor;', 'connection enlace connect control to ;'],
  atributo_tipo_invalido: ['arquitectura.sysml', 'attribute masa : Real;', 'attribute masa : TipoInexistente;'],
  propietario_sintaxis: ['arquitectura.sysml', 'part def Dron {', 'part def {']
};
if (sha(fs.readFileSync(jar)) !== expected.jar || sha(fs.readFileSync(toolkit)) !== expected.toolkit) {
  throw new Error('La versión del JAR o de toolkit no coincide con la ensayada');
}
const profile = json(path.join(root, 'config', 'lenguaje.json'));
if (profile.sysml !== '2.1 Beta 2' || profile.kerml !== '1.1 Beta 2') throw new Error('Perfil inesperado');
function filesRecursively(folder) {
  return fs.readdirSync(folder, { withFileTypes: true }).flatMap(x => {
    const p = path.join(folder, x.name);
    return x.isDirectory() ? filesRecursively(p) : [p];
  });
}
const libEntries = filesRecursively(library).filter(p => /\.(sysml|kerml)$/.test(p))
  .map(p => ({ archivo: path.relative(library, p).split(path.sep).join('/'), sha256: sha(fs.readFileSync(p)) }))
  .sort((a, b) => a.archivo < b.archivo ? -1 : a.archivo > b.archivo ? 1 : 0);
if (libEntries.length !== 94 || sha(JSON.stringify(libEntries)) !== profile.biblioteca_sha256_conjunto) {
  throw new Error('Bibliotecas distintas de las fijadas en el perfil');
}
const base = path.join(cases, 'base');
const baseManifest = json(path.join(base, 'revision.json'));
for (const [name, [file, before, after]] of Object.entries(variants)) {
  const folder = path.join(cases, name);
  fs.mkdirSync(folder, { recursive: true });
  for (const f of baseManifest.archivos) {
    const source = read(path.join(base, f)).replace(/^\uFEFF/, '');
    const content = f === file ? replaceOnce(source, before, after) : source;
    fs.writeFileSync(path.join(folder, f), content);
  }
  const manifest = { ...baseManifest, archivos_presentes_sha256: {} };
  for (const f of manifest.archivos) manifest.archivos_presentes_sha256[f] = sha(fs.readFileSync(path.join(folder, f)));
  write(path.join(folder, 'revision.json'), manifest);
}
const inspector = path.join(here, '..', 'evaluacion-piloto', 'Inspector.java');
const classes = fs.mkdtempSync(path.join(os.tmpdir(), 'sysml-criterios-'));
try {
  const build = run('javac', ['-encoding', 'UTF-8', '-cp', jar, '-d', classes, inspector], here);
  if (build.status !== 0) throw new Error(`javac: ${build.stderr}`);
  for (const name of Object.keys(variants)) {
    const folder = path.join(cases, name);
    const manifest = json(path.join(folder, 'revision.json'));
    const files = manifest.archivos.map(f => path.join(folder, f));
    const p = run('java', ['-Xmx2g', '-cp', classes + path.delimiter + jar, 'Inspector', library, ...files], folder);
    const line = p.stdout.split(/\r?\n/).find(x => x.startsWith('RESULT='));
    if (p.status !== 0 || !line) throw new Error(`${name}: piloto: ${p.stderr.slice(-1500)}`);
    const pilot = JSON.parse(line.slice(7));
    const env = { ...process.env, SYSMLV2_LIB_CACHE: 'off' };
    const check = run(toolkit, ['check', '--format', 'json', '--lib', library, ...files], folder, env);
    const checked = JSON.parse(check.stdout);
    const convert = run(toolkit, ['convert', '--to', 'full-json', '--lib', library, ...files], folder, env);
    const graph = convert.status === 0 ? JSON.parse(convert.stdout) : null;
    const output = {
      caso: name, perfil_lenguaje: manifest.perfil_lenguaje,
      archivos: manifest.archivos_presentes_sha256,
      piloto: { diagnosticos: pilot.diagnosticos, elementos: pilot.elementos },
      toolkit: { diagnosticos: checked.findings, resumen: checked.summary,
        convert_exit: convert.status, convert_error: convert.stderr.slice(-1000), elementos: graph }
    };
    write(path.join(folder, 'analizadores.json'), output);
    console.log(name, 'piloto', pilot.diagnosticos.length, 'toolkit', checked.findings.length,
      'grafo toolkit', graph !== null);
  }
} finally {
  fs.rmSync(classes, { recursive: true, force: true });
}
