"""Ejecuta los mismos 13 controles con el piloto y la CLI de toolkit."""
import argparse
import hashlib
import json
import os
import subprocess
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
EXPECTED = {'jar': 'b1ad9d64b1f0c75730facf25a5e2856bc9df2bb4bd39476df2fdf5ae68cd9350',
            'toolkit': '8a0ef194021c2a2c28e068d10d9beb8fb94eb7cc134b0e676b79229c37ddb2a9',
            'biblioteca': '4a75a8dbf1d8f392cf3e030a6f561a21d78e3a8a3177422329fc06a0dd052a2f'}


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def run(cmd, folder):
    result = subprocess.run([str(x) for x in cmd], cwd=folder, capture_output=True,
                            text=True, encoding='utf8', errors='replace', timeout=120)
    return result


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--jar', type=Path, required=True)
    parser.add_argument('--biblioteca', type=Path, required=True)
    parser.add_argument('--toolkit', type=Path, required=True)
    parser.add_argument('--inspector', type=Path, default=HERE.parent/'evaluacion-piloto/Inspector.java')
    args = parser.parse_args()
    jar, lib, toolkit, inspector = (x.resolve(strict=True) for x in
                                    (args.jar, args.biblioteca, args.toolkit, args.inspector))
    assert sha(jar) == EXPECTED['jar']
    assert sha(toolkit) == EXPECTED['toolkit']
    lib_paths = sorted((x for x in lib.rglob('*') if x.is_file() and x.suffix in ('.sysml', '.kerml')),
                       key=lambda x: x.relative_to(lib).as_posix())
    lib_entries = [{'archivo': x.relative_to(lib).as_posix(), 'sha256': sha(x)} for x in lib_paths]
    assert len(lib_entries) == 94
    assert hashlib.sha256(json.dumps(lib_entries, sort_keys=True, ensure_ascii=False,
                                     separators=(',', ':')).encode()).hexdigest() == EXPECTED['biblioteca']
    with tempfile.TemporaryDirectory(prefix='reglas-java-', dir=HERE) as classes:
        build = run(['javac', '-encoding', 'UTF-8', '-cp', jar, '-d', classes, inspector], HERE)
        if build.returncode:
            raise RuntimeError(build.stderr)
        for folder in sorted((HERE/'casos').iterdir()):
            if not folder.is_dir():
                continue
            result_path = folder / 'analizadores.json'
            if result_path.exists():
                continue
            manifest = json.loads((folder/'revision.json').read_text(encoding='utf8'))
            present = [f for f in manifest['archivos'] if (folder/f).is_file()]
            assert {f: sha(folder/f) for f in present} == manifest['archivos_presentes_sha256']
            pilot = run(['java', '-Xmx2g', '-cp', classes+os.pathsep+str(jar),
                         'Inspector', lib, *[folder/f for f in present]], folder)
            outputs = [line.removeprefix('RESULT=') for line in pilot.stdout.splitlines()
                       if line.startswith('RESULT=')]
            if pilot.returncode or len(outputs) != 1:
                raise RuntimeError(f'{folder.name}: piloto {pilot.returncode}: {pilot.stderr[-1500:]}')
            p_data = json.loads(outputs[0])
            env = os.environ.copy()
            env['SYSMLV2_LIB_CACHE'] = 'off'
            check = subprocess.run([str(toolkit), 'check', '--format', 'json', '--lib', str(lib), *present],
                                   cwd=folder, env=env, capture_output=True, text=True,
                                   encoding='utf8', errors='replace', timeout=120)
            try:
                c_data = json.loads(check.stdout)
            except ValueError as exc:
                raise RuntimeError(f'{folder.name}: toolkit check {check.returncode}: {check.stderr[-1500:]}') from exc
            convert = subprocess.run([str(toolkit), 'convert', '--to', 'full-json', '--lib', str(lib), *present],
                                     cwd=folder, env=env, capture_output=True, text=True,
                                     encoding='utf8', errors='replace', timeout=120)
            graph = json.loads(convert.stdout) if convert.returncode == 0 else None
            output = {'caso': folder.name, 'perfil_lenguaje': manifest['perfil_lenguaje'],
                      'archivos': manifest['archivos_presentes_sha256'],
                      'piloto': {'diagnosticos': p_data['diagnosticos'], 'elementos': p_data['elementos']},
                      'toolkit': {'diagnosticos': c_data['findings'], 'resumen': c_data['summary'],
                                  'convert_exit': convert.returncode, 'convert_error': convert.stderr[-1000:],
                                  'elementos': graph}}
            result_path.write_text(json.dumps(output, ensure_ascii=False, indent=2)+'\n', encoding='utf8')
            print(folder.name, 'piloto', len(p_data['diagnosticos']), 'toolkit', len(c_data['findings']),
                  'graph', graph is not None, flush=True)


if __name__ == '__main__':
    main()
