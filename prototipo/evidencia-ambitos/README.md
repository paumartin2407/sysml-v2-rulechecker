# Controles de visibilidad y prueba de atribución

Esta carpeta es una investigación independiente y **no sustituye ni protege la salida del adaptador existente**. La primera puerta `atribucion.py` no certificaba modelos reales; se conserva como antecedente. Véase el [resumen de ensayos](../../docs/ensayos-del-prototipo.md).

La ampliación posterior `ExtractScope.java` + `certificar.py` sí produce un certificado para el subconjunto delimitado en la [batería de datos](../../docs/bateria-aceptacion-datos.md). La puerta original `atribucion.py` sigue aquí como experimento histórico. La ampliación se ejecuta con:

```powershell
python probar_certificados.py --jar <ruta-al-jar> --biblioteca <ruta-a-sysml.library> --adaptador ../adaptador/analizar.py --anteriores ../errores-parciales/casos --salida resultados-certificados.json
python verificar_certificados.py
python -m unittest -v test_certificacion_real
```

Si solo cambia la lógica de decisión y se conserva la extracción EMF, `python recalcular_certificados.py` rehace los resultados y rechaza datos extraídos de otra revisión. La reproducción completa sigue siendo `probar_certificados.py`.

`comparar_especificaciones.py` descarga los PDFs oficiales de KerML 1.0 y KerML 1.1 Beta 2, valida los SHA-256 y compara las cláusulas relevantes. Requiere `pypdf`:

```powershell
python -m pip install pypdf
python comparar_especificaciones.py
```

`casos/` contiene once revisiones autocontenidas. `resultados-piloto.json` y `resultados-toolkit.json` registran los archivos usados con sus SHA-256, referencias y diagnósticos. `resultados-puerta-experimental.json` es el resultado conservador y `atribucion.py` es un prototipo del contrato para recorrer dependencias. Sus banderas de verificación son **precondiciones del productor**, no pruebas producidas por este código; nunca deben proceder simplemente de un manifiesto del usuario. Las pruebas unitarias usan datos simulados.

Reproducción desde esta carpeta, con Python 3.9+ y la distribución piloto 2026-08 (mismo JAR y mismas 94 bibliotecas que el adaptador anterior):

```powershell
python crear_casos.py
python ejecutar.py --motor piloto --adaptador ../adaptador/analizar.py --jar <ruta-al-jar> --biblioteca <ruta-a-sysml.library> --salida resultados-piloto.json
python -m unittest -v test_atribucion
```

La comparación Python de toolkit se ejecutó en Ubuntu WSL con un wheel **compilado localmente** de `sysmlv2` 0.11.3; no se presupone su disponibilidad en PyPI. El wheel de esta prueba tiene SHA-256 `e7b4efed4f8ca2ea8208c9ca2f15d75543249182798a433d9314717e7ba3d553`. En WSL, con `WHEEL` y `BIBLIOTECA` apuntando a ese wheel y a la biblioteca piloto:

```sh
WHEEL=/ruta/al/sysmlv2-0.11.3-cp39-abi3-manylinux_2_39_x86_64.whl \
BIBLIOTECA=/ruta/a/sysml.library sh ejecutar_toolkit_wsl.sh
python3 comprobar.py
```

La prueba reutiliza la biblioteca del piloto con ambos analizadores, para hacer comparables los controles; no demuestra la compatibilidad integral de dicha biblioteca con la versión formal que implementa toolkit. `comprobar.py` verifica los hashes de los archivos actuales y las diferencias esperadas antes de escribir la salida de la puerta. Una revisión modificada requiere repetir ambas ejecuciones.
