"""Genera controles persistentes a partir del dron de cuatro archivos."""
import argparse
import hashlib
import json
import shutil
from pathlib import Path

BASE = Path(__file__).resolve().parent
CASES = {
    'base': None,
    'conexion_sin_extremos': ('arquitectura.sysml', 'connection enlace connect control to motor;', 'connection enlace;'),
    'conexion_categoria': ('arquitectura.sysml', 'connection enlace connect control to motor;', 'connection enlace connect control to masa;'),
    'duplicado': ('arquitectura.sysml', 'part motor : Motor;', 'part motor : Motor;\n        part motor : Motor;'),
    'tipo_invalido': ('arquitectura.sysml', 'part motor : Motor;', 'part motor : MotorInexistente;'),
    'masa_ausente': ('arquitectura.sysml', '        attribute masa : Real;\n', ''),
    'bateria_conectada': ('arquitectura.sysml', 'connection enlace connect control to motor;', 'connection enlace connect control to motor;\n        connection enlaceBateria connect bateria to control;'),
    'satisfaccion_control': ('verificacion.sysml', 'satisfy autonomia by dron;', 'satisfy autonomia by dron;\n    satisfy controlSeguro by dron;'),
    'huerfana_vinculada': ('verificacion.sysml', 'verification pruebaHuerfana { objective { } }', 'verification pruebaHuerfana { objective { verify autonomia; } }'),
    'tipo_dependencia_ausente': ('tipos.sysml', None, None),
    'verificacion_dependencia_ausente': ('verificacion.sysml', None, None),
    'arquitectura_sintaxis': ('arquitectura.sysml', 'part motor : Motor;', 'part motor : ;'),
    'verificacion_enlace_erroneo': ('verificacion.sysml', 'verify autonomia;', 'verify requisitoInexistente;'),
    'error_independiente': None,
}


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--modelo', type=Path, default=BASE.parent/'evaluacion-piloto/modelo')
    source = parser.parse_args().modelo.resolve(strict=True)
    out = BASE / 'casos'
    out.mkdir(exist_ok=True)
    names = sorted(x.name for x in source.glob('*.sysml'))
    assert len(names) == 4
    for case, mutation in CASES.items():
        folder = out / case
        if folder.exists():
            continue
        folder.mkdir()
        for name in names:
            shutil.copyfile(source / name, folder / name)
        if mutation:
            name, old, new = mutation
            path = folder / name
            if old is None:
                path.unlink()
            else:
                text = path.read_text(encoding='utf-8-sig')
                assert text.count(old) == 1, (case, old)
                path.write_text(text.replace(old, new), encoding='utf8')
        if case == 'error_independiente':
            (folder / 'errores.sysml').write_text('package Errores { part roto : TipoDesconocido; }\n', encoding='utf8')
            names_case = sorted(names + ['errores.sysml'])
        else:
            names_case = names
        manifest = {
            'perfil_lenguaje': 'prototipo_dron_2026_08',
            'archivos': names_case,
            'ambito_completo': True,
            'archivos_presentes_sha256': {n: sha(folder/n) for n in names_case if (folder/n).is_file()},
            'politicas': {
                'E03': {'extremos_conexion': 'PartUsage'},
                'P01': {'Arquitectura::Dron': ['masa']},
                'P02': {'Arquitectura::Dron': ['motor', 'control', 'bateria']},
                'T01': ['Requisitos::autonomia', 'Requisitos::controlSeguro'],
                'T03': ['pruebaAutonomia', 'pruebaControl', 'pruebaHuerfana']
            }
        }
        (folder / 'revision.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf8')
        print(case)


if __name__ == '__main__':
    main()
