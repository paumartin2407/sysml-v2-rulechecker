# Manual de la aplicación local

## Preparación

La aplicación analiza el subconjunto declarado de SysML 2.1 Beta 2 y KerML 1.1 Beta 2 con el piloto **2026-08/0.62.0**. Necesita Node.js y JDK 21 (`java` y `javac`). En Windows, desde la raíz del repositorio:

```powershell
.\aplicacion\iniciar-local.ps1
```

En el primer uso, el lanzador descarga la [distribución oficial 2026-08](https://github.com/Systems-Modeling/SysML-v2-Pilot-Implementation/releases/tag/2026-08), comprueba su integridad y prepara el JAR y las bibliotecas. Después reutiliza esa copia. No instala Java ni Node.js. Use `-SoloPreparar` para comprobar el paquete sin abrir el servidor.

El JAR y las bibliotecas no se incluyen en el repositorio. El lanzador y el motor comprueban las huellas SHA-256 y los 94 archivos `.sysml`/`.kerml` antes de usarlos. Las versiones y huellas esperadas están en [`config/lenguaje.json`](https://github.com/paumartin2407/sysml-v2-rulechecker/blob/main/config/lenguaje.json).

Si ya tiene el paquete oficial extraído, puede indicar su carpeta raíz sin copiarlo ni descargarlo otra vez:

```powershell
.\aplicacion\iniciar-local.ps1 -Paquete 'C:\ruta\paquete-extraido'
```

También puede iniciar el servidor con `node aplicacion/servidor.mjs --jar <ruta-al-jar> --biblioteca <ruta-a-sysml.library>`. El [manual del motor](https://github.com/paumartin2407/sysml-v2-rulechecker/blob/main/motor/README.md) explica cómo comprobar el paquete por separado.

Abra la dirección que muestra el servidor (por defecto `http://127.0.0.1:8765`). La aplicación solo escucha en el equipo. Guarda las ejecuciones en `~/.sysml-v2-rulechecker/ejecuciones`; use `--datos <directorio>` para cambiarlo.

## Preparar y analizar una revisión

1. Seleccione uno o varios `.sysml`, o una carpeta que los contenga. El ejemplo de cuatro archivos está en [`contratos/ejemplos/dron-completo/`](https://github.com/paumartin2407/sysml-v2-rulechecker/tree/main/contratos/ejemplos/dron-completo/).
2. Escriba los nombres de archivos esperados que faltan, uno por línea. No cree un archivo vacío en su lugar. Las rutas deben ser relativas y acabar en `.sysml`.
3. Declare las dependencias conocidas como arreglo JSON conforme al [manifiesto de revisión](https://github.com/paumartin2407/sysml-v2-rulechecker/blob/main/contratos/README.md). Marque «El inventario declarado es completo» solo cuando haya enumerado todos los archivos previstos, incluidos los ausentes.
4. Edite el perfil JSON y pulse «Guardar perfil». Un valor inválido se rechaza sin reemplazar el último perfil válido. El [perfil de ejemplo](https://github.com/paumartin2407/sysml-v2-rulechecker/blob/main/contratos/ejemplos/perfil-valido.json) activa las diez reglas.
5. Pulse «Analizar revisión». Cada ejecución conserva una copia de archivos, manifiesto, perfil, modelo adaptado e informe. Puede reabrirla desde «Ejecuciones guardadas» después de reiniciar el servidor.

Un archivo ausente o un error de enlace puede dejar algunas comprobaciones `no_evaluable` sin impedir resultados independientes. Un fallo interno aparece separado de `cumple`, `incumple`, `no_evaluable` y `no_aplicable`.

## Leer, comparar y exportar

Cada ejecución muestra un resumen por regla, hallazgos, diagnósticos, cobertura y fallos. Puede combinar filtros de hallazgos por categoría, regla y elemento. «Abrir fuente» muestra el archivo y la línea guardados en esa ejecución, aunque el modelo haya cambiado después.

«Comparar ejecuciones» muestra qué hallazgos persisten, se resuelven, son nuevos o tienen correspondencia indeterminada. Una cobertura incompleta impide dar por resuelto un hallazgo. Puede descargar el informe en JSON o abrirlo en HTML; ambos reflejan la ejecución guardada.

## Ayuda de IA

La ayuda de IA es opcional. Para usar la API de OpenAI, configure `OPENAI_API_KEY` en el entorno del servidor antes de iniciarlo. Puede elegir el modelo con `SYSML_IA_MODELO`. La clave no se introduce en el navegador ni se guarda con las ejecuciones.

Si no dispone de una clave API, despliegue un servicio de inferencia local compatible con la API `/api/chat` de Ollama y cargue el modelo que considere adecuado. Configure `SYSML_IA_PROVEEDOR=ollama` y `SYSML_IA_MODELO` en el entorno del servidor. Por defecto, la aplicación se conecta a `http://127.0.0.1:11434/api/chat`; para otro puerto local, defina `SYSML_IA_ENDPOINT`. El servicio debe escuchar en `localhost` o `127.0.0.1`.

Cada hallazgo ofrece «Ayuda con IA» bajo demanda. La aplicación envía al servicio la regla, la evidencia, la cobertura y el contexto relacionado de la revisión guardada. La ayuda aparece debajo del hallazgo y separa los hechos contrastados del informe de las hipótesis, propuestas e información insuficiente generadas. Solo presenta como contrastadas las referencias a elementos que puede verificar. Revise las sugerencias antes de aplicarlas.

La ayuda de IA **no modifica los veredictos**. Si falta la clave, falla el servicio o la respuesta es inválida, el informe permanece accesible.

## Reproducir comprobaciones

```powershell
node aplicacion/comprobar-ayuda-ia.mjs
node aplicacion/comprobar-resultados.mjs
node aplicacion/comprobar-comparacion-exportacion.mjs
node aplicacion/comprobar-integracion.mjs <ruta-al-jar> <ruta-a-sysml.library>
node aplicacion/comprobar-navegador.mjs <ruta-al-jar> <ruta-a-sysml.library>
```

La prueba de navegador usa Edge y simula el servicio de IA. Para probar un servicio local ya iniciado, defina `$env:SYSML_PRUEBA_IA_REAL='1'` antes de ejecutarla. Las reglas están descritas en el [catálogo](https://github.com/paumartin2407/sysml-v2-rulechecker/blob/main/contratos/catalogo-reglas.md) y el corpus de aceptación en [`evaluacion/`](https://github.com/paumartin2407/sysml-v2-rulechecker/tree/main/evaluacion/).
