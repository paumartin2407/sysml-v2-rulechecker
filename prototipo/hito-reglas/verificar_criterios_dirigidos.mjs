// Verifica hechos observados, no implementa las diez reglas.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const sha = p => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const load = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const assert = (ok, message) => { if (!ok) throw new Error(message); };
const names = ['conexion_destino_inexistente', 'conexion_sintaxis', 'atributo_tipo_invalido', 'propietario_sintaxis'];
const output = [];
const baseFolder = path.join(here, 'casos', 'base');
const base = load(path.join(baseFolder, 'analizadores.json'));
const baseGraph = base.toolkit.elementos;
const baseByid = new Map(baseGraph.map(x => [x['@id'], x]));
const satisfyPilot = base.piloto.elementos.find(x => x.tipo === 'SatisfyRequirementUsage');
const verifyPilot = base.piloto.elementos.find(x => x.tipo === 'RequirementVerificationMembership'
  && x.caso_verificacion?.nombre === 'Validacion::pruebaAutonomia');
const satisfyToolkit = baseGraph.find(x => x['@type'] === 'SatisfyRequirementUsage');
const verifyToolkit = baseGraph.find(x => x['@type'] === 'RequirementVerificationMembership'
  && baseByid.get(x.verifiedRequirement?.['@id'])?.qualifiedName === 'Requisitos::autonomia');
const motorPilot = base.piloto.elementos.find(x => x.tipo === 'PartUsage' && x.cualificado === 'Arquitectura::Dron::motor');
const motorToolkit = baseGraph.find(x => x['@type'] === 'PartUsage' && x.qualifiedName === 'Arquitectura::Dron::motor');
assert(satisfyPilot?.requisito_satisfecho?.tipo === 'RequirementUsage'
  && satisfyPilot?.satisfactor?.tipo === 'PartUsage', 'Piloto: extremos de satisfacción');
assert(verifyPilot?.requisito_verificado?.tipo === 'RequirementUsage'
  && verifyPilot?.caso_verificacion?.tipo === 'VerificationCaseUsage', 'Piloto: extremos de verificación');
assert(baseByid.get(satisfyToolkit?.satisfiedRequirement?.['@id'])?.['@type'] === 'RequirementUsage'
  && baseByid.get(satisfyToolkit?.satisfyingFeature?.['@id'])?.['@type'] === 'PartUsage', 'Toolkit: extremos de satisfacción');
const objective = baseByid.get(verifyToolkit?.source?.[0]?.['@id']);
const verificationCase = baseByid.get(objective?.owner?.['@id']);
assert(baseByid.get(verifyToolkit?.verifiedRequirement?.['@id'])?.['@type'] === 'RequirementUsage'
  && verificationCase?.['@type'] === 'VerificationCaseUsage', 'Toolkit: extremos de verificación');
assert(motorPilot?.type?.some(x => x.nombre === 'TiposDron::Motor')
  && motorToolkit?.type?.some(x => baseByid.get(x['@id'])?.qualifiedName === 'TiposDron::Motor'),
  'Tipo explícito entre archivos');
output.push({ caso: 'base_relaciones_y_tipo',
  dato: {
    piloto: { satisfaccion: [satisfyPilot.requisito_satisfecho, satisfyPilot.satisfactor],
      verificacion: [verifyPilot.caso_verificacion, verifyPilot.requisito_verificado],
      motor_tipo: motorPilot.type.find(x => x.nombre === 'TiposDron::Motor') },
    toolkit: { satisfaccion: [baseByid.get(satisfyToolkit.satisfiedRequirement['@id'])?.['@type'],
      baseByid.get(satisfyToolkit.satisfyingFeature['@id'])?.['@type']],
      verificacion: [verificationCase['@type'], baseByid.get(verifyToolkit.verifiedRequirement['@id'])?.['@type']],
      motor_tipo: 'TiposDron::Motor' }
  },
  ambito: 'Los cuatro archivos declarados y las 94 bibliotecas están presentes; no hay diagnósticos en base.' });
for (const name of names) {
  const folder = path.join(here, 'casos', name);
  const manifest = load(path.join(folder, 'revision.json'));
  const data = load(path.join(folder, 'analizadores.json'));
  assert(data.caso === name, `${name}: nombre de caso`);
  for (const [file, digest] of Object.entries(manifest.archivos_presentes_sha256)) {
    assert(sha(path.join(folder, file)) === digest && data.archivos[file] === digest, `${name}: ${file} cambió`);
  }
  const pilot = data.piloto.elementos;
  const toolkit = data.toolkit.elementos;
  const byid = new Map((toolkit || []).map(x => [x['@id'], x]));
  const p = (type, name) => pilot.find(x => x.tipo === type && x.nombre === name && x.archivo === 'arquitectura.sysml');
  const t = (type, name) => (toolkit || []).find(x => x['@type'] === type && x.declaredName === name);
  const pd = data.piloto.diagnosticos.filter(x => x.archivo === 'arquitectura.sysml');
  const td = data.toolkit.diagnosticos.filter(x => path.basename(x.unitName || '') === 'arquitectura.sysml');
  const evidence = { caso: name, archivos: manifest.archivos_presentes_sha256,
    diagnosticos: {
      piloto: pd.map(x => ({ linea: x.linea, columna: x.columna, codigo: x.codigo, mensaje: x.mensaje })),
      toolkit: td.map(x => ({ linea: x.line, columna: x.col, fase: x.stage, mensaje: x.message }))
    }};
  if (name === 'conexion_destino_inexistente') {
    const pc = p('ConnectionUsage', 'enlace'), tc = t('ConnectionUsage', 'enlace');
    assert(pc?.source?.[0]?.nombre === 'Arquitectura::Dron::control' && pc.target.length === 1 && pc.target[0].proxy === true, 'Piloto: extremo roto es proxy');
    const target = tc?.target?.[0]?.['@id'];
    assert(target && !byid.has(target), 'Toolkit: extremo no resuelto debe ser ID huérfano');
    assert(pd.some(x => x.linea === 9 && x.columna === 46 && x.mensaje.includes('extremoInexistente')), 'Piloto: diagnóstico de extremo');
    assert(td.some(x => x.line === 9 && x.col === 46 && x.message.includes('extremoInexistente')), 'Toolkit: diagnóstico de extremo');
    evidence.dato = { piloto: { source: pc.source[0].nombre, target: pc.target },
      toolkit: { target_id: target, target_resuelto: false } };
    evidence.ambito = 'Referencia del destino no resuelta: E03/P02 no pueden asignarle tipo ni probar aislamiento.';
  } else if (name === 'conexion_sintaxis') {
    const pc = p('ConnectionUsage', 'enlace');
    assert(pc && pd.some(x => (x.codigo || '').endsWith('.Syntax')), 'Piloto: sintaxis de conexión');
    assert(toolkit === null && td.some(x => x.stage === 'parse'), 'Toolkit: grafo bloqueado por parseo');
    evidence.dato = { piloto: { source: pc.source?.map(x => x.nombre), target: pc.target }, toolkit: null };
    evidence.ambito = 'El fragmento de conexión no se interpreta de forma fiable: E02 no evaluable pese al objeto parcial del piloto.';
  } else if (name === 'atributo_tipo_invalido') {
    const pa = p('AttributeUsage', 'masa'), ta = t('AttributeUsage', 'masa');
    const typeId = ta?.type?.[0]?.['@id'];
    assert(pa?.type?.[0]?.nombre === 'Base::DataValue', 'Piloto: tipo implícito observado');
    assert(typeId && !byid.has(typeId), 'Toolkit: ID de tipo sin elemento');
    assert(pd.some(x => x.linea === 5 && x.mensaje.includes('TipoInexistente')), 'Piloto: tipo escrito roto');
    assert(td.some(x => x.line === 5 && x.message.includes('TipoInexistente')), 'Toolkit: tipo escrito roto');
    evidence.dato = { tipo_escrito: 'TipoInexistente', piloto: pa.type.map(x => x.nombre),
      toolkit: { type_id: typeId, tipo_resuelto: false } };
    evidence.ambito = 'El nombre masa existe, pero su tipo escrito no se resuelve: la obligación de presencia se puede ver; una política que exige tipo válido no se puede certificar.';
  } else {
    const pm = p('PartUsage', 'motor'), tm = t('PartUsage', 'motor');
    const owner = byid.get(tm?.owner?.['@id']);
    assert(pm?.owner?.nombre === null && pm.cualificado === null, 'Piloto: propietario sin nombre');
    assert(owner?.['@type'] === 'PartDefinition' && owner.declaredName === null, 'Toolkit: definición anónima identificada');
    evidence.dato = { piloto: { motor: pm.nombre, owner: pm.owner, nombre_cualificado: pm.cualificado },
      toolkit: { motor_id: tm['@id'], owner_id: owner['@id'], owner_nombre: owner.declaredName } };
    evidence.ambito = 'No se puede asociar esta definición anónima a la política nombrada Arquitectura::Dron. Toolkit conserva identidad de propietario; el JSON piloto ensayado no la conserva.';
  }
  output.push(evidence);
}
fs.writeFileSync(path.join(here, 'evidencia-dirigida.json'), JSON.stringify({
  nota: 'Hechos extraídos y comprobados; no son resultados de las diez reglas',
  controles: output
}, null, 2) + '\n');
console.log(`${output.length} controles verificados en ambos analizadores`);
