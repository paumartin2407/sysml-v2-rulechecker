"""Crea controles de importación independientes, sin modificar los ejemplos previos."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent / 'casos'
CASES = {
    'importacion_simple': ('private import A::*;', '', 'dron'),
    'importaciones_disjuntas': ('private import A::*; private import B::*;', '', 'dron'),
    'colision': ('private import A::*; private import B::*;', 'part dron;', 'dron'),
    'colision_invertida': ('private import B::*; private import A::*;', 'part dron;', 'dron'),
    'nombre_cualificado': ('private import A::*; private import B::*;', 'part dron;', 'A::dron'),
    'dependencia_ausente': ('private import A::*; private import B::*;', None, 'dron'),
    'privada_no_reexportada': ('private import Intermedio::*;', 'part otro;', 'dron'),
    'publica_reexportada': ('private import Intermedio::*;', 'part otro;', 'dron'),
    'error_en_vinculo': ('private import A::*; private import B::*;', 'part otro;', 'inexistente'),
    'error_verificacion': ('private import A::*; private import B::*;', 'part otro;', 'dron'),
    'colision_requisito': ('private import A::*; private import B::*; private import R2::*;', 'part otro;', 'dron'),
}
for name, (imports, b, target) in CASES.items():
    folder = ROOT / name
    folder.mkdir(parents=True, exist_ok=True)
    (folder / 'a.sysml').write_text('package A { part dron; }\n', encoding='utf8')
    (folder / 'requisitos.sysml').write_text('package R { requirement autonomia; }\n', encoding='utf8')
    files = ['a.sysml', 'b.sysml', 'requisitos.sysml', 'validacion.sysml']
    if b is not None:
        (folder / 'b.sysml').write_text('package B { ' + b + ' }\n', encoding='utf8')
    if 'reexportada' in name:
        visibility = 'private' if name.startswith('privada') else 'public'
        (folder / 'intermedio.sysml').write_text(f'package Intermedio {{ {visibility} import A::*; }}\n', encoding='utf8')
        files.append('intermedio.sysml')
    text = f'package Validacion {{ {imports} private import R::*; satisfy autonomia by {target}; verification prueba {{ objective {{ verify autonomia; }} }} }}\n'
    if name == 'error_verificacion':
        text = text.replace('verify autonomia', 'verify requisitoInexistente')
    if name == 'colision_requisito':
        (folder / 'r2.sysml').write_text('package R2 { requirement autonomia; }\n', encoding='utf8')
        files.append('r2.sysml')
    (folder / 'validacion.sysml').write_text(text, encoding='utf8')
    manifest = {'archivos': files, 'ambito_completo': True, 'politica_t02': ['R::autonomia']}
    (folder / 'revision.json').write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf8')
