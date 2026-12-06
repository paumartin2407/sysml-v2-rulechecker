import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

if (process.argv.length !== 4) {
  throw new Error('Uso: node motor/verificar-instalacion.mjs <jar-piloto> <sysml.library>');
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const language = JSON.parse(readFileSync(join(root, 'config', 'lenguaje.json'), 'utf8'));
const jar = resolve(process.argv[2]);
const library = resolve(process.argv[3]);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const fail = message => { console.error(message); process.exit(1); };
if (!existsSync(jar) || !statSync(jar).isFile()) fail('No se encuentra el JAR del piloto');
if (!existsSync(library) || !statSync(library).isDirectory()) fail('No se encuentra sysml.library');
const jarHash = hash(readFileSync(jar));
const expectedJarHash = 'b1ad9d64b1f0c75730facf25a5e2856bc9df2bb4bd39476df2fdf5ae68cd9350';

if (jarHash !== expectedJarHash) fail('El JAR no coincide con el piloto 2026-08/0.62.0 fijado');

const visit = folder => readdirSync(folder, { withFileTypes: true }).flatMap(item =>
  item.isDirectory() ? visit(join(folder, item.name)) : [join(folder, item.name)]);
const files = visit(library).filter(file => /\.(sysml|kerml)$/u.test(file))
  .map(file => ({ archivo: relative(library, file).split(sep).join('/'), sha256: hash(readFileSync(file)) }))
  .sort((a, b) => a.archivo < b.archivo ? -1 : a.archivo > b.archivo ? 1 : 0);
const libraryHash = hash(Buffer.from(JSON.stringify(files)));
if (files.length !== 94 || libraryHash !== language.biblioteca_sha256_conjunto) {
  fail('La biblioteca no coincide con los 94 archivos fijados');
}

console.log(JSON.stringify({ distribucion: language.piloto.distribucion,
  jar: language.piloto.jar, jar_sha256: jarHash,
  archivos_biblioteca: files.length, biblioteca_sha256: libraryHash }));
