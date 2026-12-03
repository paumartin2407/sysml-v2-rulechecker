"""Comprueba el tipo de biblioteca no incluido en el full-json de toolkit."""
import argparse
import hashlib
import json
import os
import subprocess
from pathlib import Path

HERE = Path(__file__).resolve().parent
FOLDER = HERE/'casos/base'
FILES = ['arquitectura.sysml', 'requisitos.sysml', 'tipos.sysml', 'verificacion.sysml']


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--toolkit', type=Path, required=True)
    parser.add_argument('--biblioteca', type=Path, required=True)
    args = parser.parse_args()
    exe, lib = args.toolkit.resolve(strict=True), args.biblioteca.resolve(strict=True)
    assert hashlib.sha256(exe.read_bytes()).hexdigest() == '8a0ef194021c2a2c28e068d10d9beb8fb94eb7cc134b0e676b79229c37ddb2a9'
    env = os.environ.copy()
    env['SYSMLV2_LIB_CACHE'] = 'off'
    result = subprocess.run([str(exe), 'describe', '--lib', str(lib), *FILES,
                             'Arquitectura::Dron::masa'], cwd=FOLDER, env=env,
                            capture_output=True, text=True, encoding='utf8', errors='replace', timeout=60)
    assert result.returncode == 0, result.stderr
    assert 'owner      Arquitectura::Dron' in result.stdout
    assert 'type       ScalarValues::Real' in result.stdout
    (HERE/'tipo-biblioteca-toolkit.json').write_text(json.dumps({
        'caso': 'base', 'consultado': 'Arquitectura::Dron::masa',
        'ejecutable_sha256': hashlib.sha256(exe.read_bytes()).hexdigest(),
        'salida': result.stdout, 'stderr': result.stderr,
    }, ensure_ascii=False, indent=2)+'\n', encoding='utf8')
    print('ScalarValues::Real resuelto por describe; ID no incluido en full-json')


if __name__ == '__main__':
    main()
