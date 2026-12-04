import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const read = path => JSON.parse(readFileSync(path, 'utf8'));
const profile = read(join(root, 'perfil-informe.json'));
const rules = ['E01', 'E02', 'E03', 'E04', 'E05', 'T01', 'T02', 'T03', 'P01', 'P02'];
const emptyEvidence = () => ({ elementos_ids: [], relaciones_ids: [], referencias_ids: [], busquedas_ids: [],
  diagnosticos_ids: [], parametros: {}, valores: {} });
const gate = (estado, busquedas_ids = [], diagnosticos_ids = [], bloqueos = []) =>
  ({ estado, busquedas_ids, diagnosticos_ids, bloqueos });

function makeReport(folder, mode) {
  const model = read(join(root, folder, 'modelo-adaptado.json'));
  const full = folder === 'atribucion-completa';
  const failed = mode === 'fallido';
  const element = id => model.elementos.find(item => item.id === id);
  const context = (id, elementId) => {
    const item = element(elementId);
    return { id, clase: 'elemento', id_local: item.id, id_persistente: null, tipo: item.metatipo,
      nombre: item.nombre, nombre_cualificado: item.nombre_cualificado, archivo: item.archivo,
      posicion: item.posicion, relaciones_ids: elementId === 'e:autonomia' && full ? ['r:verify'] : [] };
  };
  const contexts = [context('c:autonomia', 'e:autonomia'), context('c:pendiente', 'e:pendiente'),
    context('c:Vehiculo', 'e:Vehiculo')];
  const result = (id, regla, contexto_id, estado, motivo, evidencia, cobertura) =>
    ({ id, regla, version_regla: '1.0.0', contexto_id, estado, motivo, evidencia, cobertura });
  const attributeEvidence = emptyEvidence();
  attributeEvidence.elementos_ids = ['e:Vehiculo', 'e:masa'];
  attributeEvidence.busquedas_ids = ['b:atributos:Vehiculo'];
  attributeEvidence.parametros = { atributos_requeridos: ['masa'] };
  attributeEvidence.valores = { atributos_observados: ['masa'] };
  const results = [
    result('res:P01:Vehiculo', 'P01', 'c:Vehiculo', 'cumple', null, attributeEvidence,
      gate('suficiente', ['b:atributos:Vehiculo'])),
    result('res:P02:Vehiculo', 'P02', 'c:Vehiculo', 'no_aplicable',
      { codigo: 'sin_politica', descripcion: 'La definición no está sujeta a P02' },
      { ...emptyEvidence(), elementos_ids: ['e:Vehiculo'], parametros: { componentes_sujetos: [] } },
      gate('no_requerida'))
  ];
  const verification = model.busquedas.find(item => item.forma === 'verificaciones');
  if (full) {
    results.push(result('res:T02:autonomia', 'T02', 'c:autonomia', 'cumple', null,
      { ...emptyEvidence(), elementos_ids: ['e:autonomia', 'e:prueba'], relaciones_ids: ['r:verify'],
        referencias_ids: ['ref:requisito'], parametros: { requisito_sujeto: 'Dron::autonomia' },
        valores: { recuento: 1 } }, gate('suficiente')));
    if (!failed) results.push(result('res:T02:pendiente', 'T02', 'c:pendiente', 'incumple',
      { codigo: 'sin_verificacion_explicita', descripcion: 'No se encontró un vínculo admitido en el ámbito certificado' },
      { ...emptyEvidence(), elementos_ids: ['e:pendiente'], busquedas_ids: [verification.id],
        parametros: { requisito_sujeto: 'Dron::pendienteVerificacion' }, valores: { recuento: 0 } },
      gate('suficiente', [verification.id])));
  } else {
    for (const [id, qualified] of [['autonomia', 'Dron::autonomia'], ['pendiente', 'Dron::pendienteVerificacion']]) {
      results.push(result(`res:T02:${id}`, 'T02', `c:${id}`, 'no_evaluable',
        { codigo: 'archivo_esperado_ausente', descripcion: 'Falta un archivo que podría contener el vínculo' },
        { ...emptyEvidence(), elementos_ids: [`e:${id}`], busquedas_ids: [verification.id],
          diagnosticos_ids: ['diag:archivo-ausente'], parametros: { requisito_sujeto: qualified },
          valores: { vinculos_resueltos_observados: 0 } },
        gate('insuficiente', [verification.id], ['diag:archivo-ausente'], verification.bloqueos)));
    }
  }
  const findings = results.filter(item => item.estado === 'incumple' || item.estado === 'no_evaluable').map(item => {
    const ctx = contexts.find(x => x.id === item.contexto_id);
    return { id: `hallazgo:${item.id}`, resultado_id: item.id, diagnostico_id: null,
      regla: item.regla, version_regla: item.version_regla, categoria: 'trazabilidad',
      contexto_id: item.contexto_id, severidad: item.estado === 'incumple' ? 'advertencia' : 'informacion',
      mensaje: item.motivo.descripcion, condiciones_aplicacion: 'Requisito incluido en la política T02',
      evidencia: item.evidencia, archivo: ctx.archivo, posicion: ctx.posicion,
      defecto_origen_id: item.estado === 'incumple' ? 'defecto:verificacion-pendiente' : null };
  });
  const failures = failed ? [{ id: 'fallo:T02:pendiente', etapa: 'motor', regla: 'T02',
    contexto_id: 'c:pendiente', codigo: 'EVALUACION_INTERRUMPIDA',
    mensaje: 'La comprobación se interrumpió por un fallo interno controlado' }] : [];
  const counts = list => Object.fromEntries(['cumple', 'incumple', 'no_evaluable', 'no_aplicable']
    .map(state => [state, list.filter(item => item.estado === state).length]));
  const selectedOff = rules.filter(rule => !profile.reglas_activas[rule]);
  const report = {
    version_esquema: '1.0.0', procedencia: 'fixture',
    ejecucion: { id: `fixture:${mode}`, inicio_utc: '2026-12-03T00:00:00Z', fin_utc: '2026-12-03T00:00:01Z',
      estado: failed ? 'fallida' : 'finalizada', revision_id: model.revision.id,
      manifiesto_sha256: model.revision.manifiesto_sha256,
      versiones: { analizador: `${model.herramientas.analizador}/${model.herramientas.version_analizador}`,
        jar_sha256: model.herramientas.jar_sha256, biblioteca_sha256: model.herramientas.biblioteca_sha256,
        adaptador: model.herramientas.version_adaptador, motor: 'contrato-ilustrativo', catalogo: '1.0.0' } },
    configuracion_efectiva: profile,
    contextos: contexts, resultados: results, reglas_no_seleccionadas: selectedOff,
    hallazgos: findings,
    diagnosticos_entrada: model.diagnosticos.map(item => ({ id: item.id, origen: item.origen,
      codigo: item.codigo, clase: item.clase, severidad: item.severidad, mensaje: item.mensaje,
      archivo: item.archivo, posicion: item.posicion, afectaciones_ids: item.afectaciones.map(x => x.id) })),
    fallos: failures,
    cobertura: { estado: full ? 'completa' : 'parcial', archivos: model.revision.archivos,
      busquedas: model.busquedas.map(item => ({ id: item.id, forma: item.forma, ambito_id: item.ambito_id,
        estado: item.estado, bloqueos: item.bloqueos })),
      fragmentos: model.fragmentos.map(item => ({ archivo: item.archivo, posicion: item.posicion,
        clase: item.clase, descripcion: item.descripcion })),
      limites: full ? [] : ['verificacion.sysml declarado pero ausente'] },
    resumen: { estados: counts(results), hallazgos: findings.length, fallos: failures.length,
      reglas_no_seleccionadas: selectedOff.length,
      por_regla: rules.map(regla => ({ regla, estados: counts(results.filter(item => item.regla === regla)) })) }
  };
  const filename = failed ? 'informe-fallido.json' : `informe-${mode}.json`;
  writeFileSync(join(root, folder, filename), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
}

makeReport('atribucion-completa', 'completo');
makeReport('atribucion-parcial', 'parcial');
makeReport('atribucion-completa', 'fallido');
