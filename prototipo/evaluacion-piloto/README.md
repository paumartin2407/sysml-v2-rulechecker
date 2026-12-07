# Evaluación ampliada del piloto

Ensayo reproducible de la implementación piloto 2026-08 / JAR 0.62.0. La decisión, matriz y límites están en la [batería de datos](../../docs/bateria-aceptacion-datos.md). La carpeta `modelo/` contiene un dron textual repartido en cuatro archivos. Los demás casos se crean temporalmente aplicando una modificación explícita a esa base; el script comprueba que sus precondiciones se cumplen y no modifica los archivos originales.

La base contiene deliberadamente problemas de calidad: el requisito `pendienteVerificacion` carece de vínculo de verificación, el caso `pruebaHuerfana` carece de requisito y `bateria` no tiene conexión representada en la definición del dron. Son defectos **respecto a políticas de revisión que se definan**; no son necesariamente errores del lenguaje. La parte estructural permite además observar un atributo tipado, componentes y una conexión entre ellos. La definición de los ámbitos y propiedades exigibles sigue pendiente.

## Ejecución

Descargar y descomprimir la [distribución oficial 2026-08](https://github.com/Systems-Modeling/SysML-v2-Pilot-Implementation/releases/tag/2026-08). Se requieren Python 3.9+, JDK 21, el JAR y las bibliotecas originales. Desde la raíz del repositorio:

```powershell
python prototipo/evaluacion-piloto/evaluar.py --jar "C:/ruta/sysml/jupyter-sysml-kernel-0.62.0-all.jar" --biblioteca "C:/ruta/sysml/sysml.library" --salida evaluacion.json
python prototipo/evaluacion-piloto/parcial.py --jar "C:/ruta/sysml/jupyter-sysml-kernel-0.62.0-all.jar" --biblioteca "C:/ruta/sysml/sysml.library" --salida parcial.json
python -m unittest discover -s prototipo/evaluacion-piloto/tests -v
```

Si Java no está en el PATH, añadir `--java "C:/ruta/jdk/bin/java.exe" --javac "C:/ruta/jdk/bin/javac.exe"` a los dos primeros comandos. El directorio actual debe permitir archivos temporales. Los scripts no requieren bibliotecas Python adicionales. `evaluar.py` contrasta las huellas de la distribución y acepta `--casos base duplicado` para ejecutar una selección. Cada caso inicia una máquina Java y carga las bibliotecas; los tiempos son orientativos, no un benchmark.

`resultados.json` recoge los nueve casos y los datos devueltos por el inspector, obtenidos en dos ejecuciones de los mismos comandos. `parcial-resultados.json` recoge dos análisis con el adaptador y el análisis del desplazamiento. `duplicado-antes.json` y `duplicado-despues.json` conservan la evidencia de la regresión corregida.

El inspector es un instrumento de investigación, no el adaptador de producción. Expone algunas propiedades derivadas de EMF; una propiedad calculada o heredada no demuestra por sí sola que se haya escrito explícitamente en el modelo. Si un extremo apunta a un atributo, se muestra su categoría aunque la regla del proyecto aún no establezca si está permitida.

## Comparación de identidades

`comparar.py informe-anterior.json informe-posterior.json --salida comparacion.json` acepta informes del adaptador y genera **correspondencias candidatas** por tipo y nombre cualificado, con controles conservadores para nombres ausentes o ambiguos. No establece identidad persistente: eliminar y crear de nuevo un elemento con el mismo nombre podría dar una coincidencia. Tampoco compara resultados ni hallazgos, ni determina que un defecto esté resuelto. Nombres cambiados, elementos sin nombre y colisiones quedan indeterminados. Las pruebas unitarias incluyen desplazamiento, colisiones con y sin nombre cualificado y renombre.
