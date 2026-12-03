"""Comprueba controles reales y aplica la puerta experimental conservadora."""
import hashlib
import json
from pathlib import Path
from atribucion import evaluar

HERE = Path(__file__).resolve().parent
pilot = json.loads((HERE / 'resultados-piloto.json').read_text(encoding='utf8'))['casos']
toolkit = json.loads((HERE / 'resultados-toolkit.json').read_text(encoding='utf8'))['casos']
assert set(pilot) == set(toolkit)
for case in pilot:
    assert pilot[case]['sha256_archivos'] == toolkit[case]['sha256_archivos'], case
    assert pilot[case]['archivos_faltantes'] == toolkit[case]['archivos_faltantes'], case
    for filename, digest in pilot[case]['sha256_archivos'].items():
        assert hashlib.sha256((HERE / 'casos' / case / filename).read_bytes()).hexdigest() == digest

def pilot_component(case):
    return next(x['destino_observado'] for x in pilot[case]['referencias'] if x['rol'] == 'componente')

def toolkit_component(case):
    return toolkit[case]['satisfacciones'][0]['componente']

assert pilot_component('colision') == 'A::dron'
assert pilot_component('colision_invertida') == 'B::dron'
for case in ['colision', 'colision_invertida']:
    assert toolkit_component(case) == {'no_resuelta': 'dron'}
    assert any('ambiguous reference' in x['mensaje'] for x in toolkit[case]['diagnosticos'])
assert pilot_component('nombre_cualificado') == 'A::dron'
assert toolkit_component('nombre_cualificado') == {'nombre_cualificado': 'A::dron'}
for case in ['importacion_simple', 'importaciones_disjuntas', 'publica_reexportada']:
    assert pilot_component(case) == 'A::dron'
    assert toolkit_component(case) == {'nombre_cualificado': 'A::dron'}
    assert not pilot[case]['diagnosticos'] and not toolkit[case]['diagnosticos']
assert pilot_component('privada_no_reexportada') is None
assert toolkit_component('privada_no_reexportada') == {'no_resuelta': 'dron'}
assert pilot['dependencia_ausente']['archivos_faltantes'] == ['b.sysml']
assert any('requisitoInexistente' in x['mensaje'] for x in pilot['error_verificacion']['diagnosticos'])
assert any('requisitoInexistente' in x['mensaje'] for x in toolkit['error_verificacion']['diagnosticos'])
assert any('ambiguous reference' in x['mensaje'] for x in toolkit['colision_requisito']['diagnosticos'])
assert any(x['regla'] == 'T02' and x['estado'] == 'incumple' for x in pilot['colision_requisito']['resultados_version_anterior'])

# El extractor actual no demuestra ni grafo exhaustivo ni atribución: todos los
# controles reales se bloquean. Los permisos positivos solo se ejercitan en las
# pruebas unitarias con un certificado simulado, nunca con estos datos reales.
output = {}
for case in sorted(pilot):
    revision = hashlib.sha256(json.dumps(pilot[case]['sha256_archivos'], sort_keys=True).encode()).hexdigest()
    graph = {'revision': revision, 'extraccion_exhaustiva_verificada': False,
             'atribucion_diagnosticos_verificada': False,
             'universo_busqueda_verificado': False,
             'ambitos': {'revision': {'completo': not pilot[case]['archivos_faltantes'],
                                      'dependencias_exhaustivas': False, 'depende_de': []}}}
    query = {'revision': revision, 'raices': ['revision']}
    output[case] = {rule: evaluar(dict(query, busqueda_ausencia=(rule == 'T02')), graph)
                    for rule in ('E01', 'T02')}
    assert all(not x['evaluable'] for x in output[case].values())

(HERE / 'resultados-puerta-experimental.json').write_text(
    json.dumps({'nota': 'Grafo real aún no certificado; no sustituye al adaptador.', 'casos': output},
               ensure_ascii=False, indent=2) + '\n', encoding='utf8')
print(f'{len(pilot)} casos comparados; puerta conservadora aplicada a E01 y T02')
