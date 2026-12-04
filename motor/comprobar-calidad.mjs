import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

if (process.argv.length !== 4) throw new Error('Uso: node motor/comprobar-calidad.mjs <jar-piloto> <sysml.library>');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const work = mkdtempSync(join(tmpdir(), 'sysml-calidad-'));
const jar = resolve(process.argv[2]), library = resolve(process.argv[3]);
const revision = join(root, 'motor', 'controles-e01-completa', 'base');
const profile = JSON.parse(readFileSync(join(root, 'contratos', 'ejemplos', 'perfil-valido.json'), 'utf8'));
const read = path => JSON.parse(readFileSync(path, 'utf8'));
const run = (script, args) => {
  const result = spawnSync(process.execPath, [join(root, script), ...args], { encoding: 'utf8', maxBuffer: 32_000_000 });
  assert.ifError(result.error);
  assert.equal(result.status, 0, `${script}: ${result.stderr}\n${result.stdout}`);
  return result;
};
const sorted = values => values.map(canonical).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
  return value;
}
function comparable(report, model) {
  const origins = new Map();
  for (const element of model.elementos) origins.set(element.id, ['elemento', element.archivo, element.posicion, element.metatipo, element.nombre_cualificado]);
  for (const relation of model.relaciones) origins.set(relation.id, ['relacion', relation.archivo, relation.posicion, relation.clase, relation.nombre]);
  for (const reference of model.referencias) origins.set(reference.id, ['referencia', reference.archivo, reference.posicion, reference.clase, reference.texto_escrito]);
  for (const diagnostic of model.diagnosticos) origins.set(diagnostic.id, ['diagnostico', diagnostic.archivo, diagnostic.posicion, diagnostic.codigo, diagnostic.mensaje]);
  for (const search of model.busquedas) origins.set(search.id, ['busqueda', search.forma, search.ambito_id, sorted(search.archivos_consultados)]);
  for (const context of report.contextos) origins.set(context.id, context.id_local ? origins.get(context.id_local) : ['politica', context.nombre_cualificado]);
  const replace = value => {
    if (typeof value === 'string') return origins.get(value) ?? value;
    if (Array.isArray(value)) return value.map(replace);
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, replace(item)]));
    return value;
  };
  const evidence = value => ({ ...replace(value),
    elementos_ids: sorted(replace(value.elementos_ids)), relaciones_ids: sorted(replace(value.relaciones_ids)),
    referencias_ids: sorted(replace(value.referencias_ids)), busquedas_ids: sorted(replace(value.busquedas_ids)),
    diagnosticos_ids: sorted(replace(value.diagnosticos_ids)) });
  return canonical({ revision: report.ejecucion.revision_id, versiones: report.ejecucion.versiones,
    configuracion: report.configuracion_efectiva, reglas_no_seleccionadas: sorted(report.reglas_no_seleccionadas),
    resultados: sorted(report.resultados.map(item => ({ regla: item.regla, version: item.version_regla,
      contexto: replace(item.contexto_id), estado: item.estado, motivo: item.motivo,
      evidencia: evidence(item.evidencia), cobertura: replace(item.cobertura) }))),
    fallos: sorted(report.fallos.map(item => ({ ...replace(item), id: undefined }))),
    cobertura: replace(report.cobertura), resumen: report.resumen });
}
function launch(name, selectedProfile) {
  const dir = join(work, name), request = join(dir, 'solicitud.json'), profilePath = join(dir, 'perfil.json'), output = join(dir, 'salida');
  mkdirSync(dir, { recursive: true });
  writeFileSync(profilePath, JSON.stringify(selectedProfile));
  writeFileSync(request, JSON.stringify({ version_esquema: '1.0.0', id_solicitud: name,
    revision_dir: revision, perfil: profilePath, salida_dir: output }));
  const process = run('motor/ejecutar.mjs', ['--solicitud', request, '--jar', jar, '--biblioteca', library]);
  assert.equal(JSON.parse(process.stdout).estado, 'informe');
  run('contratos/validar.mjs', ['informe', join(output, 'informe.json')]);
  return { report: read(join(output, 'informe.json')), model: read(join(output, 'modelo-adaptado.json')) };
}

try {
  const first = launch('repeticion-1', profile), second = launch('repeticion-2', profile);
  assert.deepEqual(comparable(first.report, first.model), comparable(second.report, second.model));
  assert.equal(first.report.ejecucion.estado, 'finalizada');
  console.log(`C-REP: dos ejecuciones de la misma revisión; ${first.report.resultados.length} estados y evidencias iguales`);

  const changedProfile = structuredClone(profile);
  changedProfile.politicas.P01[0].atributos.push('velocidad');
  const changed = launch('parametro-distinto', changedProfile);
  assert.notDeepEqual(comparable(first.report, first.model), comparable(changed.report, changed.model));
  const p01 = report => report.resultados.find(item => item.regla === 'P01' &&
    report.contextos.find(context => context.id === item.contexto_id)?.nombre_cualificado === 'Arquitectura::Dron');
  assert.equal(p01(first.report).estado, 'cumple');
  assert.equal(p01(changed.report).estado, 'incumple');
  console.log('C-REP: añadir el atributo requerido velocidad cambia la configuración y P01 de cumple a incumple');

  const faultDir = join(work, 'fallo-comprobacion');
  cpSync(revision, faultDir, { recursive: true });
  const faultModel = structuredClone(first.model);
  const ref = faultModel.referencias.find(item => item.clase === 'extremo');
  assert.ok(ref);
  faultModel.busquedas = faultModel.busquedas.filter(item => item.id !== `b:resolver:${ref.id}`);
  writeFileSync(join(faultDir, 'modelo-adaptado.json'), JSON.stringify(faultModel));
  writeFileSync(join(faultDir, 'perfil.json'), JSON.stringify(profile));
  run('motor/informar.mjs', [faultDir]);
  run('contratos/validar.mjs', ['informe', join(faultDir, 'informe.json')]);
  const faultReport = read(join(faultDir, 'informe.json'));
  assert.equal(faultReport.ejecucion.estado, 'fallida');
  assert.equal(faultReport.fallos.length, 1);
  assert.equal(faultReport.fallos[0].regla, 'E01');
  assert.equal(faultReport.fallos[0].contexto_id, `c:${ref.id}`);
  assert.ok(faultReport.fallos[0].mensaje.includes('Sin certificado E01'));
  assert.equal(faultReport.resultados.filter(item => item.regla === 'E01').length,
    faultModel.referencias.filter(item => ['extremo', 'tipo_escrito'].includes(item.clase) &&
      !faultModel.relaciones.some(relation => relation.id === item.origen_id && relation.clase === 'conexion')).length - 1);
  assert.ok(!faultReport.resultados.some(item => item.regla === 'E01' && item.contexto_id === `c:${ref.id}`));
  assert.equal(faultReport.resumen.fallos, 1);
  assert.equal(faultReport.resultados.length, first.report.resultados.length - 1);
  for (const rule of Object.keys(profile.reglas_activas).filter(item => item !== 'E01')) {
    assert.deepEqual(faultReport.resultados.filter(item => item.regla === rule),
      first.report.resultados.filter(item => item.regla === rule), `${rule}: resultado independiente alterado`);
  }
  console.log('RF-15: certificado ausente en una E01; un fallo registrado, ningún veredicto para ella y otras nueve reglas conservadas');
} finally {
  rmSync(work, { recursive: true, force: true });
}
