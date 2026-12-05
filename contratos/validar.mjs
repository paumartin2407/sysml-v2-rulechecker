import { createHash } from 'node:crypto';
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const revisionSchema = readJson(resolve(root, 'revision.schema.json'));
const profileSchema = readJson(resolve(root, 'perfil.schema.json'));
const modelSchema = readJson(resolve(root, 'modelo-adaptado.schema.json'));
const reportSchema = readJson(resolve(root, 'informe.schema.json'));
const catalogSchema = readJson(resolve(root, 'catalogo.schema.json'));
const requestSchema = readJson(resolve(root, 'solicitud-analisis.schema.json'));
const responseSchema = readJson(resolve(root, 'respuesta-analisis.schema.json'));

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function same(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function schemaErrors(value, schema, at, document) {
  if (schema.$ref) {
    if (schema.$ref === 'perfil.schema.json') return schemaErrors(value, profileSchema, at, profileSchema);
    const parts = schema.$ref.split('/');
    if (parts[0] !== '#' || parts[1] !== '$defs' || parts.length !== 3) {
      throw new Error(`Referencia de esquema no admitida: ${schema.$ref}`);
    }
    return schemaErrors(value, document.$defs[parts[2]], at, document);
  }
  const errors = [];
  const type = value === null ? 'null' : Array.isArray(value) ? 'array' : Number.isInteger(value) ? 'integer' : typeof value;
  if (schema.type && type !== schema.type) errors.push(`${at}: se esperaba ${schema.type}, se recibió ${type}`);
  if (schema.minimum !== undefined && typeof value === 'number' && value < schema.minimum) errors.push(`${at}: número inferior al mínimo`);
  if (Object.hasOwn(schema, 'const') && !same(value, schema.const)) errors.push(`${at}: valor distinto del obligatorio`);
  if (schema.enum && !schema.enum.some(candidate => same(value, candidate))) errors.push(`${at}: valor fuera del dominio`);
  if (type === 'string') {
    if (schema.minLength !== undefined && value.length < schema.minLength) errors.push(`${at}: texto demasiado corto`);
    if (schema.pattern && !new RegExp(schema.pattern, 'u').test(value)) errors.push(`${at}: formato de texto no admitido`);
  }
  if (type === 'array') {
    if (schema.minItems !== undefined && value.length < schema.minItems) errors.push(`${at}: faltan entradas`);
    if (schema.maxItems !== undefined && value.length > schema.maxItems) errors.push(`${at}: sobran entradas`);
    if (schema.uniqueItems && new Set(value.map(item => JSON.stringify(item))).size !== value.length) errors.push(`${at}: entradas repetidas`);
    if (schema.items) value.forEach((item, index) => errors.push(...schemaErrors(item, schema.items, `${at}[${index}]`, document)));
  }
  if (type === 'object') {
    for (const key of schema.required ?? []) if (!Object.hasOwn(value, key)) errors.push(`${at}: falta ${key}`);
    for (const [key, item] of Object.entries(value)) {
      if (schema.properties?.[key]) errors.push(...schemaErrors(item, schema.properties[key], `${at}.${key}`, document));
      else if (schema.additionalProperties === false) errors.push(`${at}: campo no admitido ${key}`);
    }
  }
  if (schema.oneOf) {
    const count = schema.oneOf.filter(choice => schemaErrors(value, choice, at, document).length === 0).length;
    if (count !== 1) errors.push(`${at}: no satisface exactamente una variante del esquema`);
  }
  return errors;
}

function requireSchema(value, schema) {
  const errors = schemaErrors(value, schema, '$', schema);
  if (errors.length) throw new Error(errors.join('\n'));
}

function relativeSysmlPath(path) {
  return typeof path === 'string' && !isAbsolute(path) && !path.includes('\\') &&
    !path.includes(':') && !/[\r\n\t\0]/u.test(path) && path.endsWith('.sysml') &&
    path.split('/').every(part => part && part !== '.' && part !== '..');
}

function inside(base, path) {
  const rel = relative(base, path);
  return rel !== '' && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}

function validateRevision(path) {
  const manifest = readJson(path);
  requireSchema(manifest, revisionSchema);
  const base = realpathSync(dirname(resolve(path)));
  const routes = new Set();
  const absent = [];
  for (const file of manifest.archivos) {
    if (!relativeSysmlPath(file.ruta)) throw new Error(`Ruta relativa no admitida: ${file.ruta}`);
    if (routes.has(file.ruta)) throw new Error(`Ruta repetida: ${file.ruta}`);
    routes.add(file.ruta);
    const target = resolve(base, ...file.ruta.split('/'));
    if (!inside(base, target)) throw new Error(`Ruta fuera de la revisión: ${file.ruta}`);
    if (file.estado === 'ausente') {
      if (existsSync(target)) throw new Error(`Se declaró ausente un archivo presente: ${file.ruta}`);
      absent.push(file.ruta);
      continue;
    }
    if (!existsSync(target)) throw new Error(`Falta un archivo declarado presente: ${file.ruta}`);
    if (!inside(base, realpathSync(target))) throw new Error(`Enlace fuera de la revisión: ${file.ruta}`);
    if (!statSync(target).isFile()) throw new Error(`No es un archivo: ${file.ruta}`);
    const hash = createHash('sha256').update(readFileSync(target)).digest('hex');
    if (hash !== file.sha256) throw new Error(`SHA-256 incorrecto: ${file.ruta}`);
  }
  const edges = new Set();
  for (const dep of manifest.dependencias) {
    if (!routes.has(dep.origen) || !routes.has(dep.destino)) throw new Error(`Dependencia fuera del inventario: ${dep.origen} -> ${dep.destino}`);
    if (dep.origen === dep.destino) throw new Error(`Dependencia sobre el mismo archivo: ${dep.origen}`);
    if (dep.tipo === 'declarada' && Object.hasOwn(dep, 'paquete')) throw new Error(`Dependencia declarada con paquete: ${dep.origen}`);
    const key = `${dep.origen}\0${dep.destino}\0${dep.tipo}\0${dep.paquete ?? ''}`;
    if (edges.has(key)) throw new Error(`Dependencia repetida: ${dep.origen} -> ${dep.destino}`);
    edges.add(key);
  }
  return { archivos: manifest.archivos.length, ausentes: absent, ambito_declarado_completo: manifest.ambito_declarado_completo };
}

function validateProfile(path) {
  const profile = readJson(path);
  requireSchema(profile, profileSchema);
  if (!profile.nombre.trim()) throw new Error('El nombre del perfil no puede estar vacío');
  for (const rule of ['P01', 'P02']) {
    const definitions = profile.politicas[rule].map(policy => policy.definicion);
    if (new Set(definitions).size !== definitions.length) throw new Error(`Definición repetida en ${rule}`);
  }
  return { reglas_activas: Object.values(profile.reglas_activas).filter(Boolean).length };
}

function validateCatalog(path) {
  const catalog = readJson(path);
  requireSchema(catalog, catalogSchema);
  const ids = ['E01', 'E02', 'E03', 'E04', 'E05', 'T01', 'T02', 'T03', 'P01', 'P02'];
  if (!sameSet(catalog.reglas.map(rule => rule.id), ids) || new Set(catalog.reglas.map(rule => rule.id)).size !== 10) {
    throw new Error('El catálogo debe contener una ficha por cada una de las diez reglas');
  }
  const repo = resolve(root, '..');
  const prototypeEvidence = readJson(resolve(repo, 'prototipo/hito-reglas/evidencia.json'));
  for (const rule of catalog.reglas) {
    if (rule.id[0] === 'E' && (rule.categoria !== 'estructura' || rule.severidad_incumple !== 'error') ||
        rule.id[0] === 'T' && (rule.categoria !== 'trazabilidad' || rule.severidad_incumple !== 'advertencia') ||
        rule.id[0] === 'P' && (rule.categoria !== 'propiedades' || rule.severidad_incumple !== 'advertencia')) {
      throw new Error(`Categoría o severidad incoherente en ${rule.id}`);
    }
    for (const proof of rule.pruebas_datos) {
      const expected = proof.fuente === 'motor' ? 'motor/' : 'prototipo/hito-reglas/casos/';
      if (!proof.caso.startsWith(expected) || proof.caso.includes('..') || !existsSync(resolve(repo, proof.caso, 'revision.json'))) {
        throw new Error(`Prueba de datos no localizable en ${rule.id}: ${proof.caso}`);
      }
      if (proof.fuente === 'motor' && !existsSync(resolve(repo, proof.caso, 'informe.json'))) {
        throw new Error(`Falta informe real de ${rule.id}: ${proof.caso}`);
      }
      if (proof.fuente === 'prototipo' && !prototypeEvidence.controles.some(control =>
          control.regla === rule.id && control.caso === proof.caso.split('/').at(-1))) {
        throw new Error(`No hay extracción controlada de ${rule.id}: ${proof.caso}`);
      }
    }
  }
  return { reglas: catalog.reglas.length, pruebas_datos: catalog.reglas.reduce((n, rule) => n + rule.pruebas_datos.length, 0) };
}

function validateRequest(path) {
  const request = readJson(path);
  requireSchema(request, requestSchema);
  const base = dirname(resolve(path));
  validateRevision(resolve(base, request.revision_dir, 'revision.json'));
  validateProfile(resolve(base, request.perfil));
  if (existsSync(resolve(base, request.salida_dir))) throw new Error('La salida de la solicitud ya existe');
  return { id_solicitud: request.id_solicitud };
}

function validateResponse(path) {
  const response = readJson(path);
  requireSchema(response, responseSchema);
  if (response.estado === 'informe') {
    if (response.artefactos === null || response.error !== null || response.ejecucion_estado === null) {
      throw new Error('Respuesta con informe incongruente');
    }
  } else if (response.artefactos !== null || response.error === null || response.ejecucion_estado !== null) {
    throw new Error('Respuesta de error con artefactos o estado de ejecución');
  }
  if (response.estado === 'rechazada' && (response.error.etapa !== 'entrada' ||
      !['SOLICITUD_INVALIDA', 'REVISION_INVALIDA', 'PERFIL_INVALIDO'].includes(response.error.codigo))) {
    throw new Error('Rechazo con etapa o código incorrecto');
  }
  if (response.estado === 'fallida' && !['INSTALACION_INVALIDA', 'ANALISIS_FALLIDO', 'MOTOR_FALLIDO', 'INFORME_INVALIDO'].includes(response.error.codigo)) {
    throw new Error('Fallo de proceso con código incorrecto');
  }
  if (response.error !== null) {
    const stage = {
      SOLICITUD_INVALIDA: 'entrada', REVISION_INVALIDA: 'entrada', PERFIL_INVALIDO: 'entrada',
      INSTALACION_INVALIDA: 'adaptador', ANALISIS_FALLIDO: 'adaptador',
      MOTOR_FALLIDO: 'motor', INFORME_INVALIDO: 'motor'
    }[response.error.codigo];
    if (response.error.etapa !== stage) throw new Error('Código y etapa de error incongruentes');
  }
  return { estado: response.estado, ejecucion_estado: response.ejecucion_estado };
}

function revisionId(files) {
  const canonical = files.slice().sort((a, b) => Buffer.compare(Buffer.from(a.ruta), Buffer.from(b.ruta)))
    .map(file => [file.ruta, file.estado, file.sha256 ?? '-'].join('\t') + '\n').join('');
  return `sha256:${createHash('sha256').update(Buffer.from(canonical, 'utf8')).digest('hex')}`;
}

function uniqueMap(items, label) {
  const map = new Map();
  for (const item of items) {
    if (map.has(item.id)) throw new Error(`ID repetido en ${label}: ${item.id}`);
    map.set(item.id, item);
  }
  return map;
}

function requiredId(map, id, label) {
  if (!map.has(id)) throw new Error(`${label}: ID no encontrado ${id}`);
}

function validateModel(path) {
  const model = readJson(path);
  requireSchema(model, modelSchema);
  const manifestPath = resolve(dirname(path), 'revision.json');
  validateRevision(manifestPath);
  const manifestBytes = readFileSync(manifestPath);
  const manifest = JSON.parse(manifestBytes);
  const manifestHash = createHash('sha256').update(manifestBytes).digest('hex');
  if (model.revision.manifiesto_sha256 !== manifestHash ||
      model.revision.id !== revisionId(manifest.archivos) ||
      model.revision.perfil_lenguaje !== manifest.perfil_lenguaje ||
      model.revision.ambito_declarado_completo !== manifest.ambito_declarado_completo ||
      !same(model.revision.archivos, manifest.archivos)) throw new Error('La revisión adaptada no corresponde al manifiesto');

  const files = new Map(manifest.archivos.map(file => [file.ruta, file]));
  const scopes = uniqueMap(model.ambitos, 'ámbitos');
  const elements = uniqueMap(model.elementos, 'elementos');
  const relations = uniqueMap(model.relaciones, 'relaciones');
  const references = uniqueMap(model.referencias, 'referencias');
  const dependencies = uniqueMap(model.dependencias, 'dependencias');
  const diagnostics = uniqueMap(model.diagnosticos, 'diagnósticos');
  const searches = uniqueMap(model.busquedas, 'búsquedas');
  const allIds = new Set([...scopes.keys(), ...elements.keys(), ...relations.keys(),
    ...references.keys(), ...dependencies.keys(), ...diagnostics.keys(), ...searches.keys()]);
  const count = [...scopes, ...elements, ...relations, ...references, ...dependencies, ...diagnostics, ...searches].length;
  if (allIds.size !== count) throw new Error('Un ID se reutilizó entre clases de registro');
  const mustFile = (file, label) => { if (!files.has(file)) throw new Error(`${label}: archivo fuera de la revisión ${file}`); };
  const presentFile = (file, label) => {
    mustFile(file, label);
    if (files.get(file).estado !== 'presente') throw new Error(`${label}: archivo no disponible ${file}`);
  };

  const roots = model.ambitos.filter(scope => scope.clase === 'revision' && scope.padre_id === null);
  if (roots.length !== 1) throw new Error('Debe existir un único ámbito raíz de revisión');
  for (const scope of model.ambitos) {
    if (scope.padre_id !== null) requiredId(scopes, scope.padre_id, scope.id);
    if (scope.objeto_id !== null) requiredId(elements, scope.objeto_id, scope.id);
    if (scope.archivo !== null) mustFile(scope.archivo, scope.id);
    const seen = new Set([scope.id]);
    let parent = scope.padre_id;
    while (parent !== null) {
      if (seen.has(parent)) throw new Error(`Ciclo de ámbitos en ${scope.id}`);
      seen.add(parent);
      parent = scopes.get(parent).padre_id;
    }
  }
  for (const element of model.elementos) {
    presentFile(element.archivo, element.id);
    requiredId(scopes, element.ambito_id, element.id);
    if (element.propietario_id !== null) requiredId(elements, element.propietario_id, element.id);
    if (element.tipo_escrito_referencia_id !== null) {
      requiredId(references, element.tipo_escrito_referencia_id, element.id);
      const ref = references.get(element.tipo_escrito_referencia_id);
      if (ref.clase !== 'tipo_escrito' || ref.origen_id !== element.id) throw new Error(`Tipo escrito incoherente en ${element.id}`);
    }
  }
  for (const relation of model.relaciones) {
    presentFile(relation.archivo, relation.id);
    requiredId(scopes, relation.ambito_id, relation.id);
    if (relation.propietario_id !== null) requiredId(elements, relation.propietario_id, relation.id);
    const roles = new Set();
    for (const end of relation.extremos) {
      if (roles.has(end.rol)) throw new Error(`Rol de extremo repetido en ${relation.id}`);
      roles.add(end.rol);
      if (end.referencia_id === null) {
        if (end.destino_id === null || relation.propietario_id !== end.destino_id) throw new Error(`Extremo implícito incoherente en ${relation.id}`);
        requiredId(elements, end.destino_id, relation.id);
        continue;
      }
      requiredId(references, end.referencia_id, relation.id);
      const ref = references.get(end.referencia_id);
      if (ref.clase !== 'extremo' || ref.origen_id !== relation.id || ref.rol !== end.rol || ref.destino_id !== end.destino_id) {
        throw new Error(`Extremo incoherente en ${relation.id}`);
      }
      if (end.destino_id !== null) requiredId(elements, end.destino_id, relation.id);
    }
  }
  const origins = { elemento: elements, relacion: relations, ambito: scopes };
  for (const ref of model.referencias) {
    presentFile(ref.archivo, ref.id);
    requiredId(origins[ref.origen_clase], ref.origen_id, ref.id);
    for (const id of ref.diagnosticos_ids) requiredId(diagnostics, id, ref.id);
    if (ref.estado === 'resuelta_modelo') {
      if (ref.destino_id === null || ref.destino_biblioteca !== null || ref.causa !== null) throw new Error(`Resolución incoherente en ${ref.id}`);
      requiredId(elements, ref.destino_id, ref.id);
    } else if (ref.estado === 'resuelta_biblioteca') {
      if (ref.destino_biblioteca === null || ref.destino_id !== null || ref.causa !== null) throw new Error(`Biblioteca incoherente en ${ref.id}`);
    } else if (ref.destino_id !== null || ref.destino_biblioteca !== null || ref.causa === null) {
      throw new Error(`Referencia pendiente incoherente en ${ref.id}`);
    }
  }
  for (const dep of model.dependencias) {
    requiredId(scopes, dep.origen_ambito_id, dep.id);
    if (dep.destino_ambito_id !== null) requiredId(scopes, dep.destino_ambito_id, dep.id);
    if (dep.archivo_esperado !== null) mustFile(dep.archivo_esperado, dep.id);
    if (dep.referencia_id !== null) requiredId(references, dep.referencia_id, dep.id);
    if (dep.estado === 'resuelta' && dep.destino_ambito_id === null) throw new Error(`Dependencia resuelta sin destino: ${dep.id}`);
  }
  for (const diag of model.diagnosticos) {
    if (diag.archivo !== null) mustFile(diag.archivo, diag.id);
    if (diag.posicion !== null && diag.archivo === null) throw new Error(`Posición sin archivo en ${diag.id}`);
    for (const impact of diag.afectaciones) {
      const table = { elemento: elements, relacion: relations, referencia: references, ambito: scopes }[impact.clase];
      requiredId(table, impact.id, diag.id);
    }
  }
  for (const search of model.busquedas) {
    requiredId(scopes, search.ambito_id, search.id);
    for (const file of search.archivos_consultados) presentFile(file, search.id);
    for (const file of search.pruebas.archivos_verificados) {
      presentFile(file, search.id);
      if (!search.archivos_consultados.includes(file)) throw new Error(`Prueba de archivo fuera de búsqueda: ${search.id}`);
    }
    for (const id of search.dependencias_consultadas) requiredId(dependencies, id, search.id);
    for (const id of search.pruebas.dependencias_resueltas) {
      requiredId(dependencies, id, search.id);
      if (!search.dependencias_consultadas.includes(id) || dependencies.get(id).estado !== 'resuelta') throw new Error(`Prueba de dependencia incoherente: ${search.id}`);
    }
    for (const id of search.pruebas.ambitos_recorridos) requiredId(scopes, id, search.id);
    for (const id of search.candidatos) {
      if (!elements.has(id) && !relations.has(id) && !references.has(id)) throw new Error(`Candidato inexistente: ${id}`);
    }
    for (const id of search.diagnosticos_relevantes) requiredId(diagnostics, id, search.id);
    for (const block of search.bloqueos) if (block.id !== null) requiredId(new Map([...scopes, ...elements, ...relations, ...references, ...dependencies, ...diagnostics]), block.id, search.id);
    if (search.estado === 'exhaustiva') {
      if (search.bloqueos.length || search.diagnosticos_relevantes.length) throw new Error(`Búsqueda exhaustiva bloqueada: ${search.id}`);
      if (search.archivos_consultados.some(file => !search.pruebas.archivos_verificados.includes(file))) throw new Error(`Archivo sin prueba de huella: ${search.id}`);
      if (search.dependencias_consultadas.some(id => !search.pruebas.dependencias_resueltas.includes(id))) throw new Error(`Dependencia sin prueba de resolución: ${search.id}`);
      if (scopes.get(search.ambito_id).clase === 'revision') {
        if (!manifest.ambito_declarado_completo || manifest.archivos.some(file => file.estado !== 'presente' || !search.archivos_consultados.includes(file.ruta))) {
          throw new Error(`Búsqueda global sin revisión completa: ${search.id}`);
        }
      }
    } else if (search.bloqueos.length === 0) throw new Error(`Búsqueda no exhaustiva sin motivo: ${search.id}`);
  }
  for (const fragment of model.fragmentos) {
    mustFile(fragment.archivo, 'fragmento');
    if (fragment.diagnostico_id !== null) requiredId(diagnostics, fragment.diagnostico_id, 'fragmento');
  }
  for (const id of model.importacion.elementos_utilizables) requiredId(elements, id, 'importación');
  if (model.importacion.estado === 'sin_contenido' && model.importacion.elementos_utilizables.length) throw new Error('Importación sin contenido con elementos utilizables');
  if (model.procedencia === 'extraccion' && model.herramientas.version_adaptador === 'contrato-ilustrativo') throw new Error('Una extracción real no puede usar la versión del fixture');
  return { elementos: elements.size, relaciones: relations.size, diagnosticos: diagnostics.size,
    busquedas: searches.size, ausentes: manifest.archivos.filter(file => file.estado === 'ausente').map(file => file.ruta) };
}

const allRules = ['E01', 'E02', 'E03', 'E04', 'E05', 'T01', 'T02', 'T03', 'P01', 'P02'];
const states = ['cumple', 'incumple', 'no_evaluable', 'no_aplicable'];
const counts = items => Object.fromEntries(states.map(state => [state, items.filter(item => item.estado === state).length]));
const sameSet = (left, right) => same([...left].sort(), [...right].sort());

function validateReport(path) {
  const report = readJson(path);
  requireSchema(report, reportSchema);
  requireSchema(report.configuracion_efectiva, profileSchema);
  const catalog = readJson(resolve(root, 'catalogo-reglas.json'));
  if (report.ejecucion.versiones.catalogo !== catalog.version_esquema) {
    throw new Error('El informe no corresponde a la versión del catálogo');
  }
  const modelPath = resolve(dirname(path), 'modelo-adaptado.json');
  validateModel(modelPath);
  const model = readJson(modelPath);
  const profile = report.configuracion_efectiva;
  for (const rule of ['P01', 'P02']) {
    const definitions = profile.politicas[rule].map(policy => policy.definicion);
    if (new Set(definitions).size !== definitions.length) throw new Error(`Perfil efectivo con definición repetida en ${rule}`);
  }
  if (report.ejecucion.revision_id !== model.revision.id ||
      report.ejecucion.manifiesto_sha256 !== model.revision.manifiesto_sha256 ||
      report.ejecucion.versiones.jar_sha256 !== model.herramientas.jar_sha256 ||
      report.ejecucion.versiones.biblioteca_sha256 !== model.herramientas.biblioteca_sha256 ||
      report.ejecucion.versiones.adaptador !== model.herramientas.version_adaptador) {
    throw new Error('El informe no corresponde al modelo adaptado y sus versiones');
  }
  const notSelected = allRules.filter(rule => !profile.reglas_activas[rule]);
  if (!sameSet(report.reglas_no_seleccionadas, notSelected)) throw new Error('Reglas no seleccionadas distintas del perfil efectivo');
  const contexts = uniqueMap(report.contextos, 'contextos');
  const results = uniqueMap(report.resultados, 'resultados');
  const findings = uniqueMap(report.hallazgos, 'hallazgos');
  const diagnostics = uniqueMap(report.diagnosticos_entrada, 'diagnósticos de entrada');
  const failures = uniqueMap(report.fallos, 'fallos');
  const elements = uniqueMap(model.elementos, 'elementos de modelo');
  const relations = uniqueMap(model.relaciones, 'relaciones de modelo');
  const references = uniqueMap(model.referencias, 'referencias de modelo');
  const searches = uniqueMap(model.busquedas, 'búsquedas de modelo');
  const modelDiagnostics = uniqueMap(model.diagnosticos, 'diagnósticos de modelo');
  if (!sameSet(diagnostics.keys(), modelDiagnostics.keys())) throw new Error('Diagnósticos de entrada omitidos o añadidos');
  for (const diagnostic of report.diagnosticos_entrada) {
    const original = modelDiagnostics.get(diagnostic.id);
    for (const field of ['origen', 'codigo', 'clase', 'severidad', 'mensaje', 'archivo', 'posicion']) {
      if (!same(diagnostic[field], original[field])) throw new Error(`Diagnóstico alterado: ${diagnostic.id}.${field}`);
    }
    if (!sameSet(diagnostic.afectaciones_ids, original.afectaciones.map(item => item.id))) throw new Error(`Afectaciones alteradas: ${diagnostic.id}`);
  }
  const originTables = { elemento: elements, relacion: relations, referencia: references };
  for (const ctx of report.contextos) {
    if (ctx.clase !== 'politica') {
      if (ctx.id_local === null) throw new Error(`Contexto sin origen local: ${ctx.id}`);
      requiredId(originTables[ctx.clase], ctx.id_local, ctx.id);
      const original = originTables[ctx.clase].get(ctx.id_local);
      if (ctx.tipo !== (original.metatipo ?? original.clase) || ctx.archivo !== original.archivo) throw new Error(`Contexto alterado: ${ctx.id}`);
    }
    for (const id of ctx.relaciones_ids) requiredId(relations, id, ctx.id);
  }
  const evidenceCheck = (evidence, label) => {
    for (const [field, table] of [['elementos_ids', elements], ['relaciones_ids', relations],
      ['referencias_ids', references], ['busquedas_ids', searches], ['diagnosticos_ids', modelDiagnostics]]) {
      for (const id of evidence[field]) requiredId(table, id, `${label}.${field}`);
    }
  };
  const pairs = new Set();
  for (const result of report.resultados) {
    requiredId(contexts, result.contexto_id, result.id);
    if (result.version_regla !== catalog.reglas.find(rule => rule.id === result.regla)?.version) {
      throw new Error(`Versión de regla distinta del catálogo: ${result.id}`);
    }
    if (!profile.reglas_activas[result.regla]) throw new Error(`Resultado de regla no seleccionada: ${result.regla}`);
    // E03 comprueba cada rol por separado. Ambos roles pueden carecer de
    // referencia extraída y compartir el contexto de la relación.
    const role = result.regla === 'E03' ? result.evidencia.valores?.rol : '';
    if(result.regla === 'E03' && !['origen','destino','requisito','componente','caso_verificacion'].includes(role))
      throw new Error(`Rol E03 ausente o inválido: ${result.id}`);
    const pair = `${result.regla}\0${result.contexto_id}\0${role}`;
    if (pairs.has(pair)) throw new Error(`Comprobación duplicada: ${pair}`);
    pairs.add(pair);
    evidenceCheck(result.evidencia, result.id);
    for (const id of result.cobertura.busquedas_ids) {
      requiredId(searches, id, result.id);
      if (result.cobertura.estado === 'suficiente' && searches.get(id).estado !== 'exhaustiva') {
        throw new Error(`Cobertura suficiente con búsqueda no exhaustiva: ${result.id}`);
      }
    }
    for (const id of result.cobertura.diagnosticos_ids) requiredId(modelDiagnostics, id, result.id);
    if (result.estado === 'no_evaluable' && (result.motivo === null || result.cobertura.estado !== 'insuficiente' ||
        result.cobertura.bloqueos.length === 0)) throw new Error(`No evaluable sin motivo y bloqueo: ${result.id}`);
    if (result.estado === 'no_aplicable' && (result.motivo === null || result.cobertura.estado !== 'no_requerida')) {
      throw new Error(`No aplicable sin motivo o con cobertura exigida: ${result.id}`);
    }
    if (['cumple', 'incumple'].includes(result.estado) && result.cobertura.estado !== 'suficiente') {
      throw new Error(`Veredicto sin cobertura suficiente: ${result.id}`);
    }
  }
  const findingsByResult = new Map();
  for (const finding of report.hallazgos) {
    if ((finding.resultado_id === null) === (finding.diagnostico_id === null)) throw new Error(`Hallazgo sin origen único: ${finding.id}`);
    evidenceCheck(finding.evidencia, finding.id);
    if (finding.contexto_id !== null) requiredId(contexts, finding.contexto_id, finding.id);
    if (finding.resultado_id !== null) {
      requiredId(results, finding.resultado_id, finding.id);
      const result = results.get(finding.resultado_id);
      if (!['incumple', 'no_evaluable'].includes(result.estado) || finding.regla !== result.regla ||
          finding.version_regla !== result.version_regla || finding.contexto_id !== result.contexto_id ||
          !same(finding.evidencia, result.evidencia)) throw new Error(`Hallazgo incongruente: ${finding.id}`);
      if (result.estado === 'no_evaluable' && finding.severidad !== 'informacion') throw new Error(`Limitación sin severidad informativa: ${finding.id}`);
      findingsByResult.set(result.id, (findingsByResult.get(result.id) ?? 0) + 1);
    } else requiredId(diagnostics, finding.diagnostico_id, finding.id);
  }
  for (const result of report.resultados) {
    if (['incumple', 'no_evaluable'].includes(result.estado) && !findingsByResult.has(result.id)) {
      throw new Error(`Falta hallazgo para ${result.id}`);
    }
  }
  for (const failure of report.fallos) {
    if (failure.contexto_id !== null) requiredId(contexts, failure.contexto_id, failure.id);
    if (failure.regla !== null && failure.contexto_id !== null && pairs.has(`${failure.regla}\0${failure.contexto_id}`)) {
      throw new Error(`Fallo tratado también como resultado: ${failure.id}`);
    }
  }
  if (report.ejecucion.estado === 'fallida' && failures.size === 0) throw new Error('Ejecución fallida sin fallo interno');
  if (report.ejecucion.estado === 'finalizada' && failures.size > 0) throw new Error('Ejecución finalizada con fallo interno');
  if (report.ejecucion.estado === 'detenida' && (results.size > 0 || report.cobertura.estado !== 'sin_contenido')) {
    throw new Error('Ejecución detenida con veredictos o contenido utilizable');
  }
  if ((report.ejecucion.estado === 'detenida') !== (model.importacion.estado === 'sin_contenido') ||
      report.ejecucion.estado === 'detenida' && failures.size > 0) {
    throw new Error('Ejecución detenida incongruente con la importación o con fallos internos');
  }
  if (!same(report.cobertura.archivos, model.revision.archivos)) throw new Error('Archivos de cobertura distintos de la revisión');
  if (!sameSet(report.cobertura.busquedas.map(item => item.id), searches.keys())) throw new Error('Búsquedas de cobertura omitidas');
  for (const item of report.cobertura.busquedas) {
    const source = searches.get(item.id);
    if (item.forma !== source.forma || item.ambito_id !== source.ambito_id ||
        item.estado !== source.estado || !same(item.bloqueos, source.bloqueos)) throw new Error(`Búsqueda alterada: ${item.id}`);
  }
  if (report.cobertura.estado === 'completa' && model.revision.archivos.some(file => file.estado === 'ausente')) {
    throw new Error('Cobertura completa con archivo ausente');
  }
  if (!same(report.resumen.estados, counts(report.resultados)) ||
      report.resumen.hallazgos !== findings.size || report.resumen.fallos !== failures.size ||
      report.resumen.reglas_no_seleccionadas !== notSelected.length ||
      !sameSet(report.resumen.por_regla.map(item => item.regla), allRules)) throw new Error('Resumen incongruente');
  for (const item of report.resumen.por_regla) {
    if (!same(item.estados, counts(report.resultados.filter(result => result.regla === item.regla)))) {
      throw new Error(`Resumen por regla incongruente: ${item.regla}`);
    }
  }
  return { estado: report.ejecucion.estado, cobertura: report.cobertura.estado,
    resultados: results.size, hallazgos: findings.size, fallos: failures.size };
}

function examples() {
  const folder = resolve(root, 'ejemplos');
  const catalog = validateCatalog(resolve(root, 'catalogo-reglas.json'));
  const request = validateRequest(resolve(folder, 'solicitud-analisis.json'));
  let invalidRequestReason;
  try { validateRequest(resolve(folder, 'solicitud-perfil-invalido.json')); }
  catch (error) { invalidRequestReason = error.message; }
  if (!invalidRequestReason?.includes('T02')) throw new Error('La solicitud con perfil inválido no fue rechazada');
  for (const name of ['respuesta-finalizada.json', 'respuesta-detenida.json', 'respuesta-rechazada.json',
    'respuesta-fallida.json', 'respuesta-informe-fallido.json']) validateResponse(resolve(folder, name));
  if (readJson(resolve(folder, 'respuesta-finalizada.json')).id_solicitud !== request.id_solicitud) {
    throw new Error('La respuesta de ejemplo no corresponde a la solicitud');
  }
  const complete = validateRevision(resolve(folder, 'dron-completo/revision.json'));
  const partial = validateRevision(resolve(folder, 'dron-parcial/revision.json'));
  const profile = validateProfile(resolve(folder, 'perfil-valido.json'));
  if (complete.ausentes.length !== 0 || !complete.ambito_declarado_completo) throw new Error('El ejemplo completo dejó de estar completo');
  if (!same(partial.ausentes, ['verificacion.sysml']) || !partial.ambito_declarado_completo) throw new Error('El ejemplo parcial perdió su dependencia ausente');
  let invalidReason;
  try { validateProfile(resolve(folder, 'perfil-invalido.json')); }
  catch (error) { invalidReason = error.message; }
  if (!invalidReason?.includes('T02')) throw new Error('El perfil inválido no fue rechazado por T02');
  const adaptedComplete = validateModel(resolve(folder, 'atribucion-completa/modelo-adaptado.json'));
  const adaptedPartial = validateModel(resolve(folder, 'atribucion-parcial/modelo-adaptado.json'));
  const adaptedBroken = validateModel(resolve(folder, 'atribucion-enlace-roto/modelo-adaptado.json'));
  validateProfile(resolve(folder, 'perfil-atribucion.json'));
  validateProfile(resolve(folder, 'perfil-informe.json'));
  const reportComplete = validateReport(resolve(folder, 'atribucion-completa/informe-completo.json'));
  const reportPartial = validateReport(resolve(folder, 'atribucion-parcial/informe-parcial.json'));
  const partialReport = readJson(resolve(folder, 'atribucion-parcial/informe-parcial.json'));
  if (partialReport.resultados.filter(result => result.regla === 'T02' && result.estado === 'no_evaluable').length !== 2 ||
      partialReport.resultados.some(result => result.regla === 'T02' && result.estado === 'cumple')) {
    throw new Error('El ejemplo parcial convirtió una ausencia de cobertura en cumplimiento T02');
  }
  const reportFailed = validateReport(resolve(folder, 'atribucion-completa/informe-fallido.json'));
  const stoppedModel = validateModel(resolve(folder, 'sin-contenido/modelo-adaptado.json'));
  const reportStopped = validateReport(resolve(folder, 'sin-contenido/informe-detenido.json'));
  if (stoppedModel.elementos !== 0 || reportStopped.estado !== 'detenida' || reportStopped.resultados !== 0) {
    throw new Error('El ejemplo detenido contiene veredictos o elementos utilizables');
  }
  const partialData = readJson(resolve(folder, 'atribucion-parcial/modelo-adaptado.json'));
  const ownAttributes = partialData.busquedas.find(item => item.id === 'b:atributos:Vehiculo');
  const verification = partialData.busquedas.find(item => item.id === 'b:verificaciones:revision');
  if (ownAttributes?.estado !== 'exhaustiva' || ownAttributes.candidatos[0] !== 'e:masa' ||
      verification?.estado !== 'incompleta' || !verification.diagnosticos_relevantes.includes('diag:archivo-ausente')) {
    throw new Error('Los ejemplos de atribución no conservan la independencia esperada');
  }
  const brokenData = readJson(resolve(folder, 'atribucion-enlace-roto/modelo-adaptado.json'));
  const brokenRef = brokenData.referencias.find(item => item.id === 'ref:requisito');
  const brokenDiag = brokenData.diagnosticos.find(item => item.id === 'diag:enlace');
  if (brokenRef?.causa !== 'indeterminada' || brokenDiag?.afectaciones[0]?.id !== brokenRef.id ||
      brokenData.busquedas.find(item => item.forma === 'verificaciones')?.estado !== 'indeterminada' ||
      brokenData.busquedas.find(item => item.forma === 'atributos_propios')?.estado !== 'exhaustiva') {
    throw new Error('El ejemplo de enlace roto no conserva la atribución esperada');
  }
  console.log(`Revisión completa: ${complete.archivos} archivos presentes`);
  console.log(`Revisión parcial: ${partial.archivos - partial.ausentes.length} presentes; ausente ${partial.ausentes.join(', ')}`);
  console.log(`Perfil válido: ${profile.reglas_activas} reglas activas`);
  console.log(`Perfil inválido: rechazo esperado en T02`);
  console.log(`Modelo completo: ${adaptedComplete.elementos} elementos, ${adaptedComplete.busquedas} búsquedas`);
  console.log(`Modelo parcial: ${adaptedPartial.elementos} elementos; atributos locales exhaustivos y verificación incompleta`);
  console.log(`Referencia rota: ${adaptedBroken.diagnosticos} diagnóstico directo; verificación indeterminada`);
  console.log(`Informes: completo ${reportComplete.resultados} resultados, parcial ${reportPartial.resultados} resultados, fallido ${reportFailed.fallos} fallo`);
  console.log(`Detenido: ${reportStopped.resultados} resultados; catálogo ${catalog.reglas} fichas y ${catalog.pruebas_datos} pruebas de datos`);
  console.log('Frontera local: solicitud válida, rechazo esperado y cinco respuestas válidas');
}

try {
  const [kind, path] = process.argv.slice(2);
  if (kind === 'ejemplos' && !path) examples();
  else if (kind === 'revision' && path) console.log(JSON.stringify(validateRevision(resolve(path)), null, 2));
  else if (kind === 'perfil' && path) console.log(JSON.stringify(validateProfile(resolve(path)), null, 2));
  else if (kind === 'modelo' && path) console.log(JSON.stringify(validateModel(resolve(path)), null, 2));
  else if (kind === 'informe' && path) console.log(JSON.stringify(validateReport(resolve(path)), null, 2));
  else if (kind === 'catalogo' && path) console.log(JSON.stringify(validateCatalog(resolve(path)), null, 2));
  else if (kind === 'solicitud' && path) console.log(JSON.stringify(validateRequest(resolve(path)), null, 2));
  else if (kind === 'respuesta' && path) console.log(JSON.stringify(validateResponse(resolve(path)), null, 2));
  else throw new Error('Uso: node contratos/validar.mjs ejemplos | revision RUTA | perfil RUTA | modelo RUTA | informe RUTA | catalogo RUTA | solicitud RUTA | respuesta RUTA');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
