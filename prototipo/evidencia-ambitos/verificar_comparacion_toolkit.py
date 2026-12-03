"""Verifica el informe Python de toolkit y lo compara con el certificado piloto."""
import argparse
import hashlib
import json
from collections import Counter
from pathlib import Path

from certificar import certificar, evaluar


def sha(data):
    return hashlib.sha256(data).hexdigest()


def estado(report, rule, context):
    found = [r['estado'] for r in report['resultados']
             if r['regla'] == rule and r['contexto'] == context]
    assert len(found) == 1, (rule, context, found)
    return found[0]


def estados_rol(report, role):
    return [r['estado'] for r in report['resultados']
            if r['regla'] == 'E01' and r['contexto'].endswith('/' + role)]


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--piloto', type=Path, required=True)
    p.add_argument('--anteriores', type=Path, required=True)
    args = p.parse_args()
    here = Path(__file__).resolve().parent
    toolkit = json.loads((here / 'resultados-certificados-toolkit.json').read_text(encoding='utf8'))
    pilot = json.loads(args.piloto.read_text(encoding='utf8'))
    ours, theirs = toolkit['casos'], pilot['casos']
    assert len(ours) == 20 and set(ours) == set(theirs)
    assert toolkit['motor'] == 'sysml-toolkit-python' and toolkit['version'] == '0.11.3'
    assert toolkit['wheel_sha256'] == 'e7b4efed4f8ca2ea8208c9ca2f15d75543249182798a433d9314717e7ba3d553'
    assert toolkit['biblioteca_sha256'] == '4a75a8dbf1d8f392cf3e030a6f561a21d78e3a8a3177422329fc06a0dd052a2f'
    script_hash = sha((here / 'probar_certificados_toolkit.py').read_bytes())
    differences = {}
    for case, report in ours.items():
        manifest = here / 'casos' / case / 'revision.json'
        if not manifest.is_file():
            manifest = args.anteriores / case / 'revision.json'
        config = json.loads(manifest.read_text(encoding='utf8'))
        cert = report['certificado']
        previous = theirs[case]['certificado']
        assert cert['revision'] == previous['revision'], case
        assert cert['procedencia']['archivos'] == previous['procedencia']['archivos'], case
        assert cert['procedencia']['biblioteca_sha256'] == previous['procedencia']['biblioteca_sha256'], case
        assert cert['procedencia']['extractor_sha256'] == script_hash, case
        checked = certificar(manifest, report['modelo'], jar_sha256=None,
                            library_sha256=toolkit['biblioteca_sha256'],
                            extractor_sha256=script_hash)
        checked['bloqueos'] = sorted(set(checked['bloqueos'] + report['modelo']['bloqueos_extraccion']))
        assert {k: v for k, v in checked.items() if not k.startswith('_')} == cert, case
        assert evaluar(checked, config['politica_t02']) == report['resultados'], case
        assert all(x['estado'] in ('cumple', 'incumple', 'no_evaluable') for x in report['resultados'])
        ours_count = Counter((x['regla'], x['estado']) for x in report['resultados'])
        pilot_count = Counter((x['regla'], x['estado']) for x in theirs[case]['resultados'])
        if ours_count != pilot_count:
            differences[case] = {'piloto': dict(pilot_count), 'toolkit': dict(ours_count)}

    assert estado(ours['base'], 'T02', 'Requisitos::autonomia') == 'cumple'
    assert estado(ours['base'], 'T02', 'Requisitos::pendienteVerificacion') == 'incumple'
    assert estado(ours['error_independiente'], 'T02', 'Requisitos::autonomia') == 'cumple'
    assert estado(ours['error_independiente'], 'T02', 'Requisitos::pendienteVerificacion') == 'no_evaluable'
    assert all(x == 'cumple' for x in estados_rol(ours['error_independiente'], 'requisito_verificado'))
    for case in ('dependencia_faltante', 'sintaxis_independiente', 'colision_requisito',
                 'error_verificacion', 'vinculo_no_resuelto'):
        assert all(x['estado'] == 'no_evaluable' for x in ours[case]['resultados'] if x['regla'] == 'T02'), case
    assert all(x == 'no_evaluable' for x in estados_rol(ours['colision'], 'componente'))
    assert all(x == 'cumple' for x in estados_rol(ours['publica_reexportada'], 'componente'))
    assert all(x == 'no_evaluable' for x in estados_rol(ours['privada_no_reexportada'], 'componente'))
    assert len(differences) == 10, differences.keys()
    print(f'{len(ours)} revisiones cotejadas; {len(differences)} con diferencias de cobertura')
    for case in sorted(differences):
        print(case)


if __name__ == '__main__':
    main()
