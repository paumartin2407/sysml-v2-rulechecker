// Complementa el ensayo aislado si Windows bloquea la copia del ejecutable.
// Uso: node medir_toolkit_original.mjs <sysmlv2.exe-original> <entorno-aislado>
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const [binary, environment] = process.argv.slice(2).map(p => path.resolve(p));
if (!binary || !environment) throw new Error('Faltan argumentos');
const reportFile = path.join(here, 'instalacion-limpia.json');
const report = JSON.parse(fs.readFileSync(reportFile, 'utf8'));
const hash = p => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
if (hash(binary) !== report.archivos.toolkit_sha256) throw new Error('Ejecutable original diferente');
const model = path.join(environment, 'modelo');
const library = path.join(environment, 'bundle', 'sysml.library');
const inputs = Object.keys(report.archivos.modelo).map(f => path.join(model, f));
function run(args) {
  const start = performance.now();
  const r = spawnSync(binary, args, { cwd: environment, encoding: 'utf8', timeout: 120000,
    maxBuffer: 128 * 1024 * 1024, env: { ...process.env, SYSMLV2_LIB_CACHE: 'off' } });
  if (r.error) throw r.error;
  return { ...r, seconds: (performance.now() - start) / 1000 };
}
const check = run(['check', '--format', 'json', '--lib', library, ...inputs]);
const findings = JSON.parse(check.stdout).findings;
const convert = run(['convert', '--to', 'full-json', '--lib', library, ...inputs]);
if (convert.status !== 0) throw new Error(convert.stderr.slice(-1000));
const graph = JSON.parse(convert.stdout);
if (findings.length || !graph.some(x => x['@type'] === 'ConnectionUsage' && x.declaredName === 'enlace')) {
  throw new Error('Dron base no reconocido');
}
report.contraste_toolkit_ejecutable_original = {
  alcance: 'El ejecutable se ejecutó desde su ubicación original; modelo y bibliotecas son los copiados en el entorno aislado.',
  check_segundos: check.seconds, convert_segundos: convert.seconds,
  diagnosticos: findings.length, elementos: graph.length
};
fs.writeFileSync(reportFile, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report.contraste_toolkit_ejecutable_original, null, 2));
