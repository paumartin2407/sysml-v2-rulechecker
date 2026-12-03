#!/bin/sh
set -eu
BASE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
: "${WHEEL:?Indique WHEEL con la ruta del wheel sysmlv2 0.11.3}"
: "${BIBLIOTECA:?Indique BIBLIOTECA con la biblioteca piloto}"
TMP=$(mktemp -d /tmp/sysml-ambitos.XXXXXXXX)
trap 'rm -rf "$TMP"' EXIT
python3 -m venv "$TMP/venv"
"$TMP/venv/bin/python" -m pip install --no-index "$WHEEL"
cp -R "$BIBLIOTECA" "$TMP/library"
"$TMP/venv/bin/python" "$BASE/ejecutar.py" --motor toolkit --biblioteca "$TMP/library" --cache "$TMP/cache" --salida "$BASE/resultados-toolkit.json"
