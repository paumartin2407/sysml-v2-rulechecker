"""Contratos observables para ocho reglas; no es un motor de reglas general."""
import hashlib
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
EXPECTED_CASES = {'base', 'conexion_sin_extremos', 'conexion_categoria', 'duplicado',
                  'tipo_invalido', 'masa_ausente', 'bateria_conectada',
                  'satisfaccion_control', 'huerfana_vinculada', 'tipo_dependencia_ausente',
                  'verificacion_dependencia_ausente', 'arquitectura_sintaxis',
                  'verificacion_enlace_erroneo', 'error_independiente'}
CASES = [x for x in sorted((HERE/'casos').iterdir()) if x.is_dir() and x.name in EXPECTED_CASES]


def load(case):
    folder = HERE/'casos'/case
    manifest = json.loads((folder/'revision.json').read_text(encoding='utf8'))
    data = json.loads((folder/'analizadores.json').read_text(encoding='utf8'))
    assert data['caso'] == case and data['archivos'] == manifest['archivos_presentes_sha256']
    for file, digest in data['archivos'].items():
        assert hashlib.sha256((folder/file).read_bytes()).hexdigest() == digest, (case, file)
    return manifest, data


def pilot(data, kind, qualified):
    return [e for e in data['piloto']['elementos']
            if e['tipo'] == kind and e.get('cualificado') == qualified]


def graph(data):
    g = data['toolkit']['elementos']
    assert isinstance(g, list)
    return g, {e['@id']: e for e in g}


def toolkit(data, kind, qualified):
    g, _ = graph(data)
    return [e for e in g if e['@type'] == kind and e.get('qualifiedName') == qualified]


def endpoints(data, engine):
    if engine == 'piloto':
        c = pilot(data, 'ConnectionUsage', 'Arquitectura::Dron::enlace')
        assert len(c) == 1
        return [(x['tipo'], x['nombre']) for key in ('source', 'target') for x in c[0][key]]
    c = toolkit(data, 'ConnectionUsage', 'Arquitectura::Dron::enlace')
    assert len(c) == 1
    _, byid = graph(data)
    return [(byid[x['@id']]['@type'], byid[x['@id']].get('qualifiedName'))
            for key in ('source', 'target') for x in c[0][key]]


def motor_types(data, engine):
    if engine == 'piloto':
        x = pilot(data, 'PartUsage', 'Arquitectura::Dron::motor')
        assert len(x) == 1
        return [t['nombre'] for t in x[0]['type']]
    x = toolkit(data, 'PartUsage', 'Arquitectura::Dron::motor')
    assert len(x) == 1
    _, byid = graph(data)
    return [byid[t['@id']].get('qualifiedName') if t['@id'] in byid else 'ID_SIN_ELEMENTO'
            for t in x[0]['type']]


def satisfactions(data, engine):
    if engine == 'piloto':
        return [(x['requisito_satisfecho']['nombre'], x['satisfactor']['nombre'])
                for x in data['piloto']['elementos'] if x['tipo'] == 'SatisfyRequirementUsage'
                and x.get('requisito_satisfecho') and x.get('satisfactor')]
    g, byid = graph(data)
    return [(byid[x['satisfiedRequirement']['@id']]['qualifiedName'],
             byid[x['satisfyingFeature']['@id']]['qualifiedName'])
            for x in g if x['@type'] == 'SatisfyRequirementUsage'
            and x.get('satisfiedRequirement', {}).get('@id') in byid
            and x.get('satisfyingFeature', {}).get('@id') in byid]


def verifications(data, engine):
    if engine == 'piloto':
        return [(x['caso_verificacion']['nombre'], x['requisito_verificado']['nombre'])
                for x in data['piloto']['elementos'] if x['tipo'] == 'RequirementVerificationMembership'
                and x.get('caso_verificacion') and x.get('requisito_verificado')]
    g, byid = graph(data)
    out = []
    for x in g:
        if x['@type'] != 'RequirementVerificationMembership':
            continue
        req = byid.get((x.get('verifiedRequirement') or {}).get('@id'))
        src = byid.get((x.get('source') or [{}])[0].get('@id'))
        case = byid.get((src.get('owner') or {}).get('@id')) if src else None
        if req and case:
            out.append((case.get('qualifiedName'), req.get('qualifiedName')))
    return out


def diag(data):
    return {'piloto': [{'archivo': d['archivo'], 'severidad': d['severidad'],
                        'codigo': d['codigo'], 'mensaje': d['mensaje'],
                        'linea': d['linea'], 'columna': d['columna']}
                       for d in data['piloto']['diagnosticos']],
            'toolkit': [{'archivo': d.get('unitName'), 'severidad': d.get('severity'),
                         'fase': d.get('stage'), 'mensaje': d.get('message'),
                         'linea': d.get('line'), 'columna': d.get('col')}
                        for d in data['toolkit']['diagnosticos']]}


def selected(rule, raw, engine):
    if engine == 'toolkit' and raw['toolkit']['elementos'] is None:
        return {'extraccion_semantica': 'no_disponible_por_error_de_parseo'}
    if rule in ('E02', 'E03'):
        return {'extremos_enlace': endpoints(raw, engine)}
    if rule == 'E04':
        if engine == 'piloto':
            items = [x for x in raw['piloto']['elementos'] if x['tipo'] == 'PartUsage'
                     and x['nombre'] == 'motor' and x['owner']['nombre'] == 'Arquitectura::Dron']
            return {'motores_en_Dron': len(items), 'nombres_cualificados': [x.get('cualificado') for x in items]}
        g, _ = graph(raw)
        owner = toolkit(raw, 'PartDefinition', 'Arquitectura::Dron')
        ids = [x['@id'] for x in g if x['@type'] == 'PartUsage' and x.get('declaredName') == 'motor'
               and owner and (x.get('owner') or {}).get('@id') == owner[0]['@id']]
        return {'motores_en_Dron': len(ids), 'identidades': ids}
    if rule == 'E05':
        return {'tipo_semantico_motor': motor_types(raw, engine),
                'tipo_escrito': 'MotorInexistente' if raw['caso'] == 'tipo_invalido' else 'Motor'}
    if rule == 'T01':
        return {'satisfacciones': satisfactions(raw, engine)}
    if rule == 'T03':
        return {'verificaciones': verifications(raw, engine)}
    if rule == 'P01':
        if engine == 'piloto':
            attrs = [x for x in raw['piloto']['elementos'] if x['tipo'] == 'AttributeUsage'
                     and isinstance(x.get('owner'), dict) and x['owner'].get('nombre') == 'Arquitectura::Dron']
            return {'atributos_propios_Dron': [(x['nombre'], [t['nombre'] for t in x.get('type', [])]) for x in attrs]}
        g, byid = graph(raw)
        owner = toolkit(raw, 'PartDefinition', 'Arquitectura::Dron')
        attrs = [x for x in g if x['@type'] == 'AttributeUsage'
                 and owner and (x.get('owner') or {}).get('@id') == owner[0]['@id']]
        return {'atributos_propios_Dron': [(x['declaredName'],
                 [byid[t['@id']].get('qualifiedName') if t['@id'] in byid else 'ID_BIBLIOTECA_O_NO_REPRESENTADO'
                  for t in x.get('type', [])]) for x in attrs]}
    if rule == 'P02':
        if engine == 'piloto':
            parts = [x['nombre'] for x in raw['piloto']['elementos'] if x['tipo'] == 'PartUsage'
                     and isinstance(x.get('owner'), dict) and x['owner'].get('nombre') == 'Arquitectura::Dron']
            cons = [(x['nombre'], [v['nombre'] for v in x.get('source', [])],
                     [v['nombre'] for v in x.get('target', [])]) for x in raw['piloto']['elementos']
                    if x['tipo'] == 'ConnectionUsage']
            return {'componentes_Dron': parts, 'conexiones': cons}
        g, byid = graph(raw)
        owner = toolkit(raw, 'PartDefinition', 'Arquitectura::Dron')
        parts = [x['declaredName'] for x in g if x['@type'] == 'PartUsage'
                 and owner and (x.get('owner') or {}).get('@id') == owner[0]['@id']]
        cons = [(x.get('declaredName'),
                 [byid[v['@id']].get('declaredName') for v in x.get('source', []) if v['@id'] in byid],
                 [byid[v['@id']].get('declaredName') for v in x.get('target', []) if v['@id'] in byid])
                for x in g if x['@type'] == 'ConnectionUsage']
        return {'componentes_Dron': parts, 'conexiones': cons}
    raise ValueError(rule)


def scope_reason(state, case):
    if state != 'no_evaluable':
        if case == 'conexion_sin_extremos':
            return 'La conexion existe con cero extremos; el error local del piloto no impide contar los extremos.'
        if case == 'tipo_invalido':
            return 'El tipo escrito y el diagnostico local prueban el fallo; el tipo implicito del piloto no sustituye al explicito.'
        if case == 'duplicado':
            return 'Dos declaraciones conservan propietario Dron e identidad diferenciada.'
        if case == 'masa_ausente':
            return 'El aviso de importacion ScalarValues no usada de toolkit no altera la lista de atributos propios.'
        return 'Todos los archivos declarados estan presentes; el dato pertinente se extrae sin error que cambie este control.'
    return {
        'arquitectura_sintaxis': 'Un error sintactico en arquitectura.sysml impide acreditar exhaustividad estructural.',
        'tipo_dependencia_ausente': 'tipos.sysml esta declarado pero no se entrego a ninguno de los analizadores.',
        'verificacion_dependencia_ausente': 'verificacion.sysml esta declarado pero no se entrego; su ausencia de vinculos no prueba incumplimiento.',
        'verificacion_enlace_erroneo': 'El objetivo verify no se resuelve; el caso no acredita un requisito verificable.'
    }[case]


CONTROLS = {
    'E02': [('cumple', 'base', 'enlace con control y motor'),
            ('incumple', 'conexion_sin_extremos', 'enlace con cero extremos'),
            ('no_evaluable', 'arquitectura_sintaxis', 'error sintactico en el archivo de la conexion')],
    'E03': [('cumple', 'base', 'dos extremos PartUsage'),
            ('incumple', 'conexion_categoria', 'masa es AttributeUsage, fuera de la politica de extremos'),
            ('no_evaluable', 'arquitectura_sintaxis', 'conexion en archivo con parseo fallido')],
    'E04': [('cumple', 'base', 'un motor en Dron'),
            ('incumple', 'duplicado', 'dos motor en el mismo propietario Dron'),
            ('no_evaluable', 'arquitectura_sintaxis', 'declaraciones en archivo con parseo fallido')],
    'E05': [('cumple', 'base', 'motor escrito : Motor y resuelto en tipos.sysml'),
            ('incumple', 'tipo_invalido', 'MotorInexistente escrito, diagnostico de enlace'),
            ('no_evaluable', 'tipo_dependencia_ausente', 'tipos.sysml declarado y ausente')],
    'T01': [('cumple', 'base', 'autonomia satisfecha por dron'),
            ('incumple', 'base', 'controlSeguro sin satisfaccion explicita'),
            ('no_evaluable', 'verificacion_dependencia_ausente', 'verificacion.sysml declarado y ausente')],
    'T03': [('cumple', 'base', 'pruebaAutonomia verifica autonomia'),
            ('incumple', 'base', 'pruebaHuerfana sin objetivo verify'),
            ('no_evaluable', 'verificacion_enlace_erroneo', 'objetivo de pruebaAutonomia no resuelto')],
    'P01': [('cumple', 'base', 'masa propia de Dron presente'),
            ('incumple', 'masa_ausente', 'masa obligatoria omitida de Dron'),
            ('no_evaluable', 'arquitectura_sintaxis', 'definicion Dron en archivo con parseo fallido')],
    'P02': [('cumple', 'base', 'motor conectado por enlace'),
            ('incumple', 'base', 'bateria aislada segun politica declarada'),
            ('no_evaluable', 'arquitectura_sintaxis', 'componentes y conexion en archivo con parseo fallido')],
}


def main():
    assert {x.name for x in CASES} == EXPECTED_CASES
    profile_path = HERE.parent.parent/'config/lenguaje.json'
    if not profile_path.is_file():
        profile_path = HERE/'lenguaje.json'
    profile = json.loads(profile_path.read_text(encoding='utf8'))
    assert profile['sysml'] == '2.1 Beta 2' and profile['kerml'] == '1.1 Beta 2'
    reports = {x.name: load(x.name) for x in CASES}
    b = reports['base'][1]
    base_text = (HERE/'casos/base/arquitectura.sysml').read_text(encoding='utf-8-sig')
    bad_type_text = (HERE/'casos/tipo_invalido/arquitectura.sysml').read_text(encoding='utf8')
    assert 'part motor : Motor;' in base_text
    assert 'part motor : MotorInexistente;' in bad_type_text
    assert 'attribute masa : Real;' in base_text
    policy = reports['base'][0]['politicas']
    assert policy['E03']['extremos_conexion'] == 'PartUsage'
    assert policy['P01']['Arquitectura::Dron'] == ['masa']
    assert policy['P02']['Arquitectura::Dron'] == ['motor', 'control', 'bateria']
    assert not b['piloto']['diagnosticos'] and not b['toolkit']['diagnosticos']
    expected_ends = [('PartUsage', 'Arquitectura::Dron::control'),
                     ('PartUsage', 'Arquitectura::Dron::motor')]
    for engine in ('piloto', 'toolkit'):
        assert endpoints(b, engine) == expected_ends
        assert endpoints(reports['conexion_sin_extremos'][1], engine) == []
        assert endpoints(reports['conexion_categoria'][1], engine)[1] == ('AttributeUsage', 'Arquitectura::Dron::masa')
        assert 'TiposDron::Motor' in motor_types(b, engine)
        assert ('Requisitos::autonomia', 'Arquitectura::dron') in satisfactions(b, engine)
        assert not any(x[0] == 'Requisitos::controlSeguro' for x in satisfactions(b, engine))
        assert ('Requisitos::controlSeguro', 'Arquitectura::dron') in satisfactions(reports['satisfaccion_control'][1], engine)
        assert ('Validacion::pruebaAutonomia', 'Requisitos::autonomia') in verifications(b, engine)
        assert not any(x[0] == 'Validacion::pruebaHuerfana' for x in verifications(b, engine))
        assert ('Validacion::pruebaHuerfana', 'Requisitos::autonomia') in verifications(reports['huerfana_vinculada'][1], engine)
    invalid = reports['tipo_invalido'][1]
    assert any('MotorInexistente' in x['mensaje'] for x in diag(invalid)['piloto'])
    assert any('MotorInexistente' in x['mensaje'] for x in diag(invalid)['toolkit'])
    assert motor_types(invalid, 'piloto') == ['Parts::Part']
    assert motor_types(invalid, 'toolkit') == ['ID_SIN_ELEMENTO']
    duplicate = reports['duplicado'][1]
    assert sum(x['tipo'] == 'PartUsage' and x['nombre'] == 'motor' and
               x['owner']['nombre'] == 'Arquitectura::Dron'
               for x in duplicate['piloto']['elementos']) == 2
    g, byid = graph(duplicate)
    dron = toolkit(duplicate, 'PartDefinition', 'Arquitectura::Dron')[0]
    assert sum(x['@type'] == 'PartUsage' and x.get('declaredName') == 'motor' and
               (x.get('owner') or {}).get('@id') == dron['@id'] for x in g) == 2
    assert any('Duplicate' in x['mensaje'] for x in diag(duplicate)['piloto'])
    assert any('already used' in x['mensaje'] for x in diag(duplicate)['toolkit'])
    no_ends = reports['conexion_sin_extremos'][1]
    assert any('at least two related elements' in x['mensaje'] for x in diag(no_ends)['piloto'])
    assert not diag(no_ends)['toolkit']
    assert len(pilot(b, 'AttributeUsage', 'Arquitectura::Dron::masa')) == 1
    assert len(toolkit(b, 'AttributeUsage', 'Arquitectura::Dron::masa')) == 1
    assert not pilot(reports['masa_ausente'][1], 'AttributeUsage', 'Arquitectura::Dron::masa')
    assert not toolkit(reports['masa_ausente'][1], 'AttributeUsage', 'Arquitectura::Dron::masa')
    battery = reports['bateria_conectada'][1]
    for engine in ('piloto', 'toolkit'):
        base_parts = selected('P02', b, engine)
        assert 'bateria' in base_parts['componentes_Dron']
        assert not any(name.endswith('bateria') for con in base_parts['conexiones']
                       for group in con[1:] for name in group)
        connections = selected('P02', battery, engine)['conexiones']
        assert any(x[0] == 'enlaceBateria' and x[1][0].endswith('bateria')
                   and x[2][0].endswith('control') for x in connections)
    for case, missing in [('tipo_dependencia_ausente', 'tipos.sysml'),
                          ('verificacion_dependencia_ausente', 'verificacion.sysml')]:
        m, _ = reports[case]
        assert missing in m['archivos'] and missing not in m['archivos_presentes_sha256']
    arch = reports['arquitectura_sintaxis'][1]
    assert any((x['codigo'] or '').endswith('.Syntax') for x in diag(arch)['piloto'])
    assert arch['toolkit']['elementos'] is None
    bad_verify = reports['verificacion_enlace_erroneo'][1]
    assert any('requisitoInexistente' in x['mensaje'] for x in diag(bad_verify)['piloto'])
    assert any('requisitoInexistente' in x['mensaje'] for x in diag(bad_verify)['toolkit'])
    independent = reports['error_independiente'][1]
    for engine in ('piloto', 'toolkit'):
        assert endpoints(independent, engine) == expected_ends
        assert ('Validacion::pruebaAutonomia', 'Requisitos::autonomia') in verifications(independent, engine)
    assert any(x['archivo'] == 'errores.sysml' for x in diag(independent)['piloto'])
    assert any(x['archivo'] == 'errores.sysml' for x in diag(independent)['toolkit'])
    library_probe = json.loads((HERE/'tipo-biblioteca-toolkit.json').read_text(encoding='utf8'))
    assert 'type       ScalarValues::Real' in library_probe['salida']
    rows = []
    for rule, controls in CONTROLS.items():
        for state, case, reason in controls:
            manifest, raw = reports[case]
            rows.append({'regla': rule, 'estado_control': state, 'caso': case,
                         'dato_y_politica': reason,
                         'dato_extraido': {engine: selected(rule, raw, engine)
                                          for engine in ('piloto', 'toolkit')},
                         'razon_ambito': scope_reason(state, case),
                         'archivos_declarados': manifest['archivos'],
                         'archivos_ausentes': sorted(set(manifest['archivos'])-set(manifest['archivos_presentes_sha256'])),
                         'diagnosticos': diag(raw)})
    assert len(rows) == 24
    (HERE/'evidencia.json').write_text(json.dumps({'perfil': profile,
        'controles': rows, 'nota': 'Estados de controles concretos; no implementacion general de ocho reglas'},
        ensure_ascii=False, indent=2)+'\n', encoding='utf8')
    print('14 revisiones, 24 controles por analizador; contratos de datos verificados')


if __name__ == '__main__':
    main()
