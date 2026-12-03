#!/bin/sh
set -eu
BASE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
: "${WHEEL:?Indique WHEEL con la ruta del wheel fijado}"
: "${BIBLIOTECA:?Indique BIBLIOTECA con sysml.library}"
: "${ANTERIORES:?Indique ANTERIORES con los nueve casos previos}"
EXPECTED=e7b4efed4f8ca2ea8208c9ca2f15d75543249182798a433d9314717e7ba3d553
ACTUAL=$(sha256sum "$WHEEL" | cut -d ' ' -f 1)
[ "$ACTUAL" = "$EXPECTED" ] || { echo 'El wheel no coincide con sysmlv2 0.11.3 fijado' >&2; exit 1; }
TMP=$(mktemp -d /tmp/toolkit-cert.XXXXXXXX)
trap 'rm -rf "$TMP"' EXIT
python3 -m venv "$TMP/venv"
"$TMP/venv/bin/python" -m pip install --no-index "$WHEEL" >/dev/null
cp -R "$BIBLIOTECA" "$TMP/library"
"$TMP/venv/bin/python" "$BASE/probar_certificados_toolkit.py" --biblioteca "$TMP/library" \
  --anteriores "$ANTERIORES" --cache "$TMP/cache" --salida "$BASE/resultados-certificados-toolkit.json" \
  --wheel-sha256 "$ACTUAL" "$@"
"$TMP/venv/bin/python" "$BASE/probar_sitios_toolkit.py" \
  "$BASE/casos/nombre_cualificado" "$TMP/library" > "$BASE/referencias-resueltas-toolkit.txt"
