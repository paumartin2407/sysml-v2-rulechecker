# Pruebas de errores parciales y de la API Python

Esta carpeta contiene nueve revisiones del dron y pruebas con el adaptador piloto 0.1.2 y la API Python de sysml-toolkit 0.11.3. El [resumen de ensayos](../../docs/ensayos-del-prototipo.md) y la [batería de datos](../../docs/bateria-aceptacion-datos.md) explican qué puede y qué no puede concluirse. Las salidas observadas están en `resultados-piloto.json` y `resultados-toolkit-python.json`; `sombra-antes.json` conserva el resultado previo a la corrección del adaptador.

Cada subcarpeta de `casos/` tiene un `revision.json`. Los archivos ausentes están nombrados en el manifiesto pero no existen en la carpeta: es intencional. En `dependencia_recuperada`, el archivo recuperado aporta un vínculo de verificación que cambia la conclusión posible. En `sombra_presente` y `sombra_orden_inverso` se cambia únicamente el orden de dos importaciones potencialmente en conflicto. En `sintaxis_independiente` existe un archivo con sintaxis incorrecta.

## Piloto

Con los requisitos y bibliotecas descritos en `prototipo/adaptador/README.md`, desde la raíz del repositorio:

```powershell
python prototipo/errores-parciales/prueba_piloto.py --jar "C:/ruta/sysml/jupyter-sysml-kernel-0.62.0-all.jar" --biblioteca "C:/ruta/sysml/sysml.library" --salida piloto-parcial.json
```

Añadir `--java` y `--javac` con sus rutas si el JDK no está en PATH. `--casos base error_independiente` selecciona casos. El script usa el adaptador hermano y verifica los estados y evidencias esperados; escribir el JSON requiere un directorio actual con permisos.

## API Python de sysml-toolkit

La prueba se realizó con **Linux Ubuntu 24.04.3 en WSL2**, Python 3.12.3, Rust 1.98.1 y maturin 1.16.0. Se usa la fuente [sysml-toolkit v0.11.3](https://github.com/Open-MBEE/sysml-toolkit/tree/v0.11.3), commit `4d1dc460eed5ebaf773934de383a47c90b00e5fc`. Son necesarios compilador C y cabeceras de Python. En un directorio de trabajo Linux, se puede crear un entorno y descargar la fuente así:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install maturin==1.16.0
git clone --depth 1 --branch v0.11.3 https://github.com/Open-MBEE/sysml-toolkit.git
cd sysml-toolkit/crates/sysmlv2-py
```

Con Rust 1.98.1 disponible y desde `crates/sysmlv2-py`, se ejecutó:

```bash
maturin build --release --locked --interpreter /ruta/al/entorno/bin/python --out /ruta/a/wheels
/ruta/al/entorno/bin/python -m pip install /ruta/a/wheels/sysmlv2-0.11.3-*.whl
```

La compilación puede tardar varios minutos y requiere descargar las dependencias del `Cargo.lock`. En Ubuntu/WSL, con el módulo instalado en el entorno virtual y desde la raíz del repositorio:

```bash
/ruta/al/entorno/bin/python prototipo/errores-parciales/prueba_toolkit_python.py \
  --biblioteca /ruta/sysml/sysml.library \
  --cache /ruta/escribible/cache-sysml \
  --salida toolkit-python-parcial.json
```

Se pueden seleccionar casos con `--casos base error_independiente`. El script exige la versión de módulo 0.11.3 y comprueba la huella de las 94 bibliotecas del piloto; usa únicamente la caché indicada. Registra diagnósticos, propiedades directas, referencias resueltas y evidencias de los vínculos. Si falla una sesión por sintaxis, registra la excepción y vuelve a probar explícitamente solo con las unidades sin error de sintaxis, dejando constancia de las excluidas. La atribución por coincidencia única de texto es una candidata, no un enlace causal garantizado.

Los scripts investigan las capacidades y limitaciones de los analizadores; la prueba toolkit no implementa ni emite estados E01/T02. No se ha demostrado la instalación de la interfaz Python en Windows nativo ni en otro equipo. No se incluyen el wheel, Rust ni dependencias descargadas.
