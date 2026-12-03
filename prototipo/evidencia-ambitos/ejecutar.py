"""Ensayo de los mismos controles con el adaptador piloto o la API Python del toolkit."""
import argparse
import hashlib
import importlib.util
import json
import os
from pathlib import Path

HERE = Path(__file__).resolve().parent
p = argparse.ArgumentParser()
p.add_argument('--motor', choices=['piloto', 'toolkit'], required=True)
p.add_argument('--biblioteca', required=True)
p.add_argument('--adaptador')
p.add_argument('--jar')
p.add_argument('--java', default='java')
p.add_argument('--javac', default='javac')
p.add_argument('--salida', required=True)
p.add_argument('--cache')
p.add_argument('--casos', nargs='+')
a = p.parse_args()
lib = Path(a.biblioteca).resolve(strict=True)
if a.motor == 'piloto':
    spec = importlib.util.spec_from_file_location('adapter', a.adaptador)
    adapter = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(adapter)
    adapter.verify_distribution(Path(a.jar), lib)
else:
    import sysmlv2
    os.environ['SYSMLV2_CACHE_DIR'] = a.cache

results = {}
for folder in sorted((HERE / 'casos').iterdir()):
    if not folder.is_dir():
        continue
    if a.casos and folder.name not in a.casos:
        continue
    manifest = json.loads((folder / 'revision.json').read_text(encoding='utf8'))
    files = [f for f in manifest['archivos'] if (folder / f).is_file()]
    hashes = {f: hashlib.sha256((folder / f).read_bytes()).hexdigest() for f in files}
    if a.motor == 'piloto':
        model = adapter.extract(folder, files, Path(a.jar), lib, a.java, a.javac)
        _, _, _, scope = adapter.prepare(folder / 'revision.json')
        rule_results, _ = adapter.evaluate(model, scope, manifest['politica_t02'])
        result = {'diagnosticos': model['diagnosticos'], 'referencias': model['referencias'],
                  'relaciones': model['relaciones'], 'resultados_version_anterior': rule_results}
    else:
        source = [(f, (folder / f).read_text(encoding='utf8')) for f in files]
        diagnostics = sysmlv2.check(source, lib=str(lib))
        session = sysmlv2.Session.from_sources(source)
        session.load_library(str(lib))
        relations, verifications = [], []
        for element in session.elements_of_metaclass('SatisfyRequirementUsage'):
            if session.is_library_element(element):
                continue
            endpoint = session.derived(element, 'satisfyingFeature')
            if endpoint is None:
                target = None
            elif hasattr(endpoint, 'spelling'):
                target = {'no_resuelta': endpoint.spelling}
            else:
                target = {'nombre_cualificado': session.qualified_name(endpoint)}
            relations.append({'componente': target})
        for element in session.elements_of_metaclass('RequirementVerificationMembership'):
            if session.is_library_element(element):
                continue
            endpoint = session.derived(element, 'verifiedRequirement')
            if endpoint is None:
                target = None
            elif hasattr(endpoint, 'spelling'):
                target = {'no_resuelta': endpoint.spelling}
            else:
                target = {'nombre_cualificado': session.qualified_name(endpoint)}
            verifications.append({'requisito': target})
        result = {'diagnosticos': [{'archivo': d.unit, 'linea': d.line, 'columna': d.col,
                                     'fase': d.stage, 'codigo': d.rule, 'mensaje': d.message}
                                    for d in diagnostics], 'satisfacciones': relations,
                  'verificaciones': verifications}
    result['sha256_archivos'] = hashes
    result['archivos_faltantes'] = sorted(set(manifest['archivos']) - set(files))
    results[folder.name] = result
    print(a.motor, folder.name, flush=True)
Path(a.salida).write_text(json.dumps({'motor': a.motor, 'casos': results}, ensure_ascii=False, indent=2)+'\n', encoding='utf8')
