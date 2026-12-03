"""Certificación conservadora de E01/T02 desde la API Python de toolkit 0.11.3.

La API no expone la posición de cada declaración en Session. La atribución se
limita por ello al paquete raíz, que ocupa exactamente un archivo en este
subconjunto. Los errores de enlace no se atribuyen a un extremo individual.
"""
import argparse
import hashlib
import importlib.metadata
import json
import os
import re
from collections import defaultdict
from pathlib import Path

import sysmlv2
from certificar import certificar, evaluar

HERE = Path(__file__).resolve().parent
LIB_SHA256 = '4a75a8dbf1d8f392cf3e030a6f561a21d78e3a8a3177422329fc06a0dd052a2f'


def sha(data):
    return hashlib.sha256(data).hexdigest()


def library_hash(folder):
    paths = sorted((x for x in folder.rglob('*') if x.is_file() and x.suffix in ('.sysml', '.kerml')),
                   key=lambda x: x.relative_to(folder).as_posix())
    entries = [{'archivo': x.relative_to(folder).as_posix(), 'sha256': sha(x.read_bytes())} for x in paths]
    digest = sha(json.dumps(entries, sort_keys=True, ensure_ascii=False, separators=(',', ':')).encode())
    if len(entries) != 94 or digest != LIB_SHA256:
        raise ValueError('La biblioteca no coincide con la distribución verificada')
    return digest


def offset(text, line, col):
    lines = text.splitlines(keepends=True)
    if not isinstance(line, int) or not isinstance(col, int) or line < 1 or col < 1 or line > len(lines):
        return None
    return sum(len(x) for x in lines[:line - 1]) + col - 1


def refid(value):
    return value.get('@id') if isinstance(value, dict) else None


def extract(folder, manifest, library):
    files = [f for f in sorted(manifest['archivos']) if (folder / f).is_file()]
    raw = {f: (folder / f).read_bytes() for f in files}
    sources = [(f, raw[f].decode('utf-8-sig')) for f in files]
    findings = sysmlv2.check(sources, lib=str(library))
    parse_bad = {d.unit for d in findings if d.stage == 'parse'}
    kept = [(f, text) for f, text in sources if f not in parse_bad]
    model = {'archivos_fuente': [{'archivo': f, 'sha256': sha(raw[f])} for f in files],
             'bibliotecas_cargadas': 94, 'ambitos': [], 'importaciones': [],
             'miembros': [], 'elementos': [], 'relaciones': [], 'referencias': [],
             'diagnosticos': [], 'bloqueos_extraccion': []}
    if parse_bad:
        model['bloqueos_extraccion'].append('archivos_excluidos_por_error_de_parseo')
    by_text = dict(sources)
    for d in findings:
        pos = offset(by_text.get(d.unit, ''), d.line, d.col)
        # Toolkit 0.11.3 clasifica referencias sin resolver como warning. Para
        # probar ausencia de vínculos, toda advertencia de check es incertidumbre.
        model['diagnosticos'].append({'origen': 'toolkit.check', 'severidad': 'ERROR',
            'severidad_analizador': d.severity.upper(),
            'codigo': 'toolkit.Syntax' if d.stage == 'parse' else 'toolkit.Linking' if d.stage == 'referential' else 'toolkit.' + d.stage,
            'regla': d.rule, 'fase': d.stage, 'mensaje': d.message, 'archivo': d.unit,
            'posicion': {'linea': d.line, 'columna': d.col, 'desplazamiento': pos, 'longitud': 1}})
    if not kept:
        model['bloqueos_extraccion'].append('sin_archivos_analizados')
        return model
    session = sysmlv2.Session.from_sources(kept)
    session.load_library(str(library))
    if {name: text for _, name, text in session.units()} != dict(kept):
        model['bloqueos_extraccion'].append('unidades_sesion_no_coinciden')
    graph = json.loads(session.to_full_json())
    byid = {e['@id']: e for e in graph}

    # Solo un paquete raíz identificable por archivo. El nombre obtenido del
    # texto se valida contra los paquetes semánticos de Session y del JSON.
    root_names = {}
    package_ids = {}
    for f, text in kept:
        names = re.findall(r'(?m)^\s*package\s+([A-Za-z_][A-Za-z_0-9]*)\s*\{', text)
        if len(names) != 1:
            model['bloqueos_extraccion'].append('paquete_raiz_no_unico:' + f)
            continue
        name = names[0]
        handle = session.resolve(name)
        if handle is None or session.metaclass(handle) != 'Package' or session.qualified_name(handle) != name:
            model['bloqueos_extraccion'].append('paquete_no_concuerda_con_sesion:' + f)
            continue
        if name in root_names:
            model['bloqueos_extraccion'].append('paquete_duplicado:' + name)
        root_names[name] = f
        package_ids[session.element_id(handle)] = (name, f)

    def origin(e):
        """Paquete propietario por cadena semántica, sin inferirlo de un nombre."""
        seen = set()
        while e is not None:
            eid = e.get('@id')
            if eid in package_ids:
                return package_ids[eid]
            if eid in seen:
                return None
            seen.add(eid)
            parent = refid(e.get('owner')) or refid(e.get('importOwningNamespace')) or refid(e.get('membershipOwningNamespace'))
            if parent is None:
                source = e.get('source') or []
                parent = refid(source[0]) if source else None
            e = byid.get(parent)
        return None

    for e in graph:
        if e.get('@type') != 'Package':
            continue
        root = origin(e)
        if root is None:
            continue
        name, f = root
        own = byid.get(refid(e.get('owner')))
        owner_name = own.get('qualifiedName') if own and own.get('@type') == 'Package' else None
        model['ambitos'].append({'nombre': e.get('qualifiedName'), 'tipo': 'Package', 'archivo': f,
            'dueno': owner_name, 'posicion': {'desplazamiento': 0, 'longitud': len(by_text[f]) + 1}})

    membership_visibility = {}
    for e in graph:
        if e.get('@type') == 'OwningMembership':
            child = refid(e.get('memberElement'))
            if child:
                membership_visibility[child] = e.get('visibility')
    for e in graph:
        q = e.get('qualifiedName')
        name = e.get('declaredName')
        root = origin(e)
        if root is None or not name:
            continue
        _, f = root
        owner = byid.get(refid(e.get('owner')))
        owner_name = owner.get('qualifiedName') if owner else None
        member = {'nombre': name, 'nombre_cualificado': q, 'tipo': e.get('@type'), 'archivo': f,
            'dueno': owner_name, 'visibilidad': membership_visibility.get(e['@id']),
            'posicion': {'desplazamiento': 0, 'longitud': 0}}
        model['miembros'].append(member)
        if e.get('@type') in ('PartUsage', 'RequirementUsage', 'VerificationCaseUsage'):
            model['elementos'].append({'id': e['@id'], 'tipo': e['@type'], 'nombre': name,
                'nombre_cualificado': q, 'archivo': f, 'posicion': member['posicion']})

    scalar = session.resolve('ScalarValues')
    scalar_id = session.element_id(scalar) if scalar is not None else None
    for e in graph:
        if e.get('@type') not in ('NamespaceImport', 'MembershipImport'):
            continue
        root = origin(e)
        if root is None:
            continue
        _, f = root
        owner = byid.get(refid(e.get('importOwningNamespace')))
        target = byid.get(refid(e.get('importedNamespace')))
        imported_id = refid(e.get('importedNamespace'))
        dest = target.get('qualifiedName') if target else 'ScalarValues' if imported_id and imported_id == scalar_id else None
        dest_file = root_names.get(dest) if dest else None
        if dest and dest_file is None:
            dest_file = '../biblioteca' if dest == 'ScalarValues' else None
        model['importaciones'].append({'tipo': e['@type'], 'archivo': f,
            'posicion': {'desplazamiento': 0, 'longitud': 0},
            'dueno': owner.get('qualifiedName') if owner else None,
            'destino': dest, 'destino_archivo': dest_file, 'visibilidad': e.get('visibility'),
            'recursiva': e.get('isRecursive'), 'importar_todo': e.get('isImportAll')})

    element_ids = {e['id'] for e in model['elementos']}
    def endpoint(value):
        if value is None or hasattr(value, 'spelling'):
            return None, None, 'no_resuelta'
        ident = session.element_id(value)
        return (ident if ident in element_ids else None, session.qualified_name(value),
                'resuelta' if ident in element_ids else 'no_representada')

    def make_ref(relation, role, value):
        ident, q, state = endpoint(value)
        model['referencias'].append({'id': relation['id'] + '/' + role, 'relacion': relation['id'],
            'rol': role, 'destino': ident, 'estado': state, 'destino_observado': q,
            'archivo': relation['archivo'], 'posicion': relation['posicion'], 'texto_fuente': None})
        return ident

    for kind in ('SatisfyRequirementUsage', 'RequirementVerificationMembership'):
        for h in session.elements_of_metaclass(kind):
            if session.is_library_element(h):
                continue
            eid = session.element_id(h)
            root = origin(byid.get(eid))
            if root is None:
                model['bloqueos_extraccion'].append('relacion_sin_paquete:' + eid)
                continue
            _, f = root
            relation = {'id': eid, 'tipo': 'satisfaccion' if kind == 'SatisfyRequirementUsage' else 'verificacion',
                        'archivo': f, 'posicion': {'desplazamiento': 0, 'longitud': 0}}
            if kind == 'SatisfyRequirementUsage':
                relation['requisito'] = make_ref(relation, 'requisito', session.derived(h, 'satisfiedRequirement'))
                relation['componente'] = make_ref(relation, 'componente', session.derived(h, 'satisfyingFeature'))
            else:
                relation['requisito'] = make_ref(relation, 'requisito_verificado', session.derived(h, 'verifiedRequirement'))
                case = session.owner(h)
                while case is not None and session.metaclass(case) != 'VerificationCaseUsage':
                    case = session.owner(case)
                relation['caso_verificacion'] = session.element_id(case) if case else None
            model['relaciones'].append(relation)
    return model


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--biblioteca', type=Path, required=True)
    p.add_argument('--anteriores', type=Path, required=True)
    p.add_argument('--salida', type=Path, required=True)
    p.add_argument('--cache', type=Path, required=True)
    p.add_argument('--casos', nargs='+')
    p.add_argument('--wheel-sha256', required=True)
    args = p.parse_args()
    if importlib.metadata.version('sysmlv2') != '0.11.3':
        raise ValueError('Se requiere sysmlv2 0.11.3')
    args.cache.mkdir(parents=True, exist_ok=True)
    os.environ['SYSMLV2_CACHE_DIR'] = str(args.cache)
    libhash = library_hash(args.biblioteca)
    script_hash = sha(Path(__file__).read_bytes())
    reports = {}
    for folder in sorted(list((HERE / 'casos').iterdir()) + list(args.anteriores.iterdir())):
        if not folder.is_dir() or not (folder / 'revision.json').is_file():
            continue
        if args.casos and folder.name not in args.casos:
            continue
        manifest = folder / 'revision.json'
        policy = json.loads(manifest.read_text(encoding='utf8'))
        model = extract(folder, policy, args.biblioteca)
        certificate = certificar(manifest, model, jar_sha256=None,
            library_sha256=libhash, extractor_sha256=script_hash)
        certificate['bloqueos'] = sorted(set(certificate['bloqueos'] + model['bloqueos_extraccion']))
        results = evaluar(certificate, policy['politica_t02'])
        public = {k: v for k, v in certificate.items() if not k.startswith('_')}
        reports[folder.name] = {'modelo': model, 'certificado': public, 'resultados': results}
        print(folder.name, public['bloqueos'], [(x['regla'], x['estado']) for x in results], flush=True)
    args.salida.write_text(json.dumps({'esquema': 1, 'motor': 'sysml-toolkit-python',
        'version': '0.11.3', 'wheel_sha256': args.wheel_sha256, 'biblioteca_sha256': libhash,
        'casos': reports}, ensure_ascii=False, indent=2) + '\n', encoding='utf8')


if __name__ == '__main__':
    main()
