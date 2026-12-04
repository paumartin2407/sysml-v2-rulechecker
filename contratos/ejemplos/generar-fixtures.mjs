import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

function revision(folder) {
  const bytes = readFileSync(join(root, folder, 'revision.json'));
  const manifest = JSON.parse(bytes);
  const canonical = manifest.archivos.slice()
    .sort((a, b) => Buffer.compare(Buffer.from(a.ruta), Buffer.from(b.ruta)))
    .map(file => [file.ruta, file.estado, file.sha256 ?? '-'].join('\t') + '\n').join('');
  return {
    id: `sha256:${sha256(Buffer.from(canonical, 'utf8'))}`,
    manifiesto_sha256: sha256(bytes),
    perfil_lenguaje: manifest.perfil_lenguaje,
    ambito_declarado_completo: manifest.ambito_declarado_completo,
    archivos: manifest.archivos
  };
}

const scope = (id, clase, padre_id, objeto_id, archivo) => ({ id, clase, padre_id, objeto_id, archivo });
const element = (id, metatipo, nombre, nombre_cualificado, propietario_id, ambito_id, archivo) => ({
  id, metatipo, nombre, nombre_cualificado, propietario_id, ambito_id, archivo,
  posicion: null, integridad: 'completa', tipo_escrito_referencia_id: null
});
const search = (id, forma, ambito_id, estado, archivos_consultados, dependencias_consultadas,
  candidatos, diagnosticos_relevantes, pruebas, bloqueos) => ({
  id, forma, ambito_id, estado, metodo: 'paquete_raiz_importaciones_simples',
  archivos_consultados, dependencias_consultadas, candidatos, diagnosticos_relevantes,
  pruebas, bloqueos
});

function fixture(folder, complete) {
  const broken = folder === 'atribucion-enlace-roto';
  const data = {
    version_esquema: '1.0.0',
    procedencia: 'fixture',
    revision: revision(folder),
    herramientas: {
      analizador: 'piloto-sysml-v2', version_analizador: '2026-08/0.62.0',
      jar_sha256: 'b1ad9d64b1f0c75730facf25a5e2856bc9df2bb4bd39476df2fdf5ae68cd9350',
      biblioteca_sha256: '4a75a8dbf1d8f392cf3e030a6f561a21d78e3a8a3177422329fc06a0dd052a2f',
      version_adaptador: 'contrato-ilustrativo'
    },
    importacion: { estado: complete ? 'utilizable' : 'parcial', biblioteca_cargada: true, elementos_utilizables: [] },
    ambitos: [
      scope('a:revision', 'revision', null, null, null),
      scope('a:archivo:modelo', 'archivo', 'a:revision', null, 'modelo.sysml'),
      scope('a:archivo:verificacion', 'archivo', 'a:revision', null, 'verificacion.sysml'),
      scope('a:paquete:Dron', 'paquete', 'a:archivo:modelo', 'e:Dron', 'modelo.sysml'),
      scope('a:propietario:Vehiculo', 'propietario', 'a:paquete:Dron', 'e:Vehiculo', 'modelo.sysml')
    ],
    elementos: [
      element('e:Dron', 'Package', 'Dron', 'Dron', null, 'a:archivo:modelo', 'modelo.sysml'),
      element('e:Vehiculo', 'PartDefinition', 'Vehiculo', 'Dron::Vehiculo', 'e:Dron', 'a:paquete:Dron', 'modelo.sysml'),
      element('e:masa', 'AttributeUsage', 'masa', 'Dron::Vehiculo::masa', 'e:Vehiculo', 'a:propietario:Vehiculo', 'modelo.sysml'),
      element('e:autonomia', 'RequirementUsage', 'autonomia', 'Dron::autonomia', 'e:Dron', 'a:paquete:Dron', 'modelo.sysml'),
      element('e:pendiente', 'RequirementUsage', 'pendienteVerificacion', 'Dron::pendienteVerificacion', 'e:Dron', 'a:paquete:Dron', 'modelo.sysml')
    ],
    relaciones: [], referencias: [], dependencias: [], diagnosticos: [], busquedas: [], fragmentos: []
  };
  data.importacion.elementos_utilizables = data.elementos.map(item => item.id);
  data.busquedas.push(search(
    'b:atributos:Vehiculo', 'atributos_propios', 'a:propietario:Vehiculo', 'exhaustiva',
    ['modelo.sysml'], [], ['e:masa'], [],
    { archivos_verificados: ['modelo.sysml'], dependencias_resueltas: [], ambitos_recorridos: ['a:propietario:Vehiculo'] }, []
  ));

  if (complete || broken) {
    data.ambitos.push(
      scope('a:paquete:Validacion', 'paquete', 'a:archivo:verificacion', 'e:Validacion', 'verificacion.sysml'),
      scope('a:propietario:prueba', 'propietario', 'a:paquete:Validacion', 'e:prueba', 'verificacion.sysml')
    );
    data.elementos.push(
      element('e:Validacion', 'Package', 'Validacion', 'Validacion', null, 'a:archivo:verificacion', 'verificacion.sysml'),
      element('e:prueba', 'VerificationCaseUsage', 'pruebaAutonomia', 'Validacion::pruebaAutonomia', 'e:Validacion', 'a:paquete:Validacion', 'verificacion.sysml')
    );
    data.importacion.elementos_utilizables.push('e:Validacion', 'e:prueba');
    data.relaciones.push({
      id: 'r:verify', clase: 'verificacion', metatipo: 'RequirementVerificationMembership', nombre: null,
      propietario_id: 'e:prueba', ambito_id: 'a:propietario:prueba', archivo: 'verificacion.sysml',
      posicion: null, integridad: 'completa', extremos: [
        { rol: 'caso_verificacion', referencia_id: null, destino_id: 'e:prueba' },
        { rol: 'requisito', referencia_id: 'ref:requisito', destino_id: 'e:autonomia' }
      ]
    });
    data.referencias.push(
      { id: 'ref:requisito', clase: 'extremo', origen_clase: 'relacion', origen_id: 'r:verify', rol: 'requisito',
        texto_escrito: 'autonomia', estado: 'resuelta_modelo', destino_id: 'e:autonomia', destino_biblioteca: null,
        causa: null, archivo: 'verificacion.sysml', posicion: null, diagnosticos_ids: [] },
      { id: 'ref:importacion', clase: 'importacion', origen_clase: 'ambito', origen_id: 'a:paquete:Validacion', rol: 'paquete',
        texto_escrito: 'Dron::*', estado: 'resuelta_modelo', destino_id: 'e:Dron', destino_biblioteca: null,
        causa: null, archivo: 'verificacion.sysml', posicion: null, diagnosticos_ids: [] }
    );
    data.dependencias.push({
      id: 'dep:importacion', tipo: 'importacion_paquete', origen_ambito_id: 'a:paquete:Validacion',
      destino_ambito_id: 'a:paquete:Dron', archivo_esperado: 'modelo.sysml', estado: 'resuelta',
      visibilidad: 'privada', referencia_id: 'ref:importacion'
    });
    data.busquedas.push(search(
      'b:verificaciones:revision', 'verificaciones', 'a:revision', 'exhaustiva',
      ['modelo.sysml', 'verificacion.sysml'], ['dep:importacion'], ['r:verify'], [],
      { archivos_verificados: ['modelo.sysml', 'verificacion.sysml'], dependencias_resueltas: ['dep:importacion'],
        ambitos_recorridos: ['a:revision', 'a:paquete:Dron', 'a:paquete:Validacion', 'a:propietario:prueba'] }, []
    ));
  } else {
    data.dependencias.push({
      id: 'dep:declarada', tipo: 'declarada', origen_ambito_id: 'a:archivo:verificacion',
      destino_ambito_id: 'a:archivo:modelo', archivo_esperado: 'modelo.sysml', estado: 'indeterminada',
      visibilidad: null, referencia_id: null
    });
    data.diagnosticos.push({
      id: 'diag:archivo-ausente', origen: 'entrada', codigo: 'ARCHIVO_AUSENTE', clase: 'dependencia',
      severidad: 'error', mensaje: 'verificacion.sysml está declarado pero no se entregó',
      archivo: 'verificacion.sysml', posicion: null, afectaciones: [
        { clase: 'ambito', id: 'a:archivo:verificacion', certeza: 'directa', metodo: 'dependencia' }
      ]
    });
    data.busquedas.push(search(
      'b:verificaciones:revision', 'verificaciones', 'a:revision', 'incompleta',
      ['modelo.sysml'], ['dep:declarada'], [], ['diag:archivo-ausente'],
      { archivos_verificados: ['modelo.sysml'], dependencias_resueltas: [],
        ambitos_recorridos: ['a:revision', 'a:archivo:modelo', 'a:archivo:verificacion'] }, [
        { causa: 'archivo_ausente', id: 'a:archivo:verificacion', detalle: 'Puede contener un vínculo verify' },
        { causa: 'diagnostico', id: 'diag:archivo-ausente', detalle: 'Archivo esperado no disponible' }
      ]
    ));
  }
  if (broken) {
    data.relaciones[0].extremos.find(end => end.rol === 'requisito').destino_id = null;
    const ref = data.referencias.find(item => item.id === 'ref:requisito');
    ref.texto_escrito = 'inexistente';
    ref.estado = 'no_resuelta';
    ref.destino_id = null;
    ref.causa = 'indeterminada';
    ref.posicion = { linea: 3, columna: 55, desplazamiento: 103, longitud: 11 };
    ref.diagnosticos_ids = ['diag:enlace'];
    data.diagnosticos.push({
      id: 'diag:enlace', origen: 'analizador', codigo: 'org.eclipse.xtext.diagnostics.Diagnostic.Linking',
      clase: 'enlace', severidad: 'error', mensaje: "Couldn't resolve reference to Feature 'inexistente'.",
      archivo: 'verificacion.sysml', posicion: { linea: 3, columna: 55, desplazamiento: 103, longitud: 11 },
      afectaciones: [{ clase: 'referencia', id: 'ref:requisito', certeza: 'directa', metodo: 'rango_fuente' }]
    });
    const verification = data.busquedas.find(item => item.forma === 'verificaciones');
    verification.estado = 'indeterminada';
    verification.diagnosticos_relevantes = ['diag:enlace'];
    verification.bloqueos = [{ causa: 'diagnostico', id: 'diag:enlace', detalle: 'El objetivo verify puede afectar al requisito buscado' }];
  }
  writeFileSync(join(root, folder, 'modelo-adaptado.json'), `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

fixture('atribucion-completa', true);
fixture('atribucion-parcial', false);
fixture('atribucion-enlace-roto', false);
