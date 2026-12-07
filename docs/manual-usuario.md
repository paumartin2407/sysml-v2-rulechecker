# Manual de la aplicación local

## Preparación

La aplicación analiza el subconjunto declarado de SysML 2.1 Beta 2 y KerML 1.1 Beta 2 con el piloto **2026-08/0.62.0**. Requiere Node.js y JDK 21 con `java` y `javac` disponibles. En Windows, desde la raíz del repositorio, el arranque recomendado es:

```powershell
.\aplicacion\iniciar-local.ps1
```

En el primer uso, el script descarga `jupyter-sysml-kernel-0.62.0.zip` desde la [versión oficial 2026-08 del piloto](https://github.com/Systems-Modeling/SysML-v2-Pilot-Implementation/releases/tag/2026-08), comprueba su huella, lo extrae en la carpeta de datos locales del usuario, comprueba el JAR y la biblioteca, y pasa ambas rutas a la aplicación. En usos posteriores reutiliza la copia verificada. No instala Java ni Node.js. Puede ejecutar `-SoloPreparar` para descargar y comprobar sin abrir el servidor.

El JAR y la biblioteca son dependencias externas y no se incluyen en este repositorio. La huella SHA-256 esperada del archivo descargado es `5a015ed3f2b3d2dae14e9c3fb9602d9e1fef5f9ce33cf396c422329405cc3cb2`; la del JAR extraído es `b1ad9d64b1f0c75730facf25a5e2856bc9df2bb4bd39476df2fdf5ae68cd9350`. La biblioteca debe contener 94 archivos `.sysml`/`.kerml`; la huella conjunta esperada es `4a75a8dbf1d8f392cf3e030a6f561a21d78e3a8a3177422329fc06a0dd052a2f`, calculada sobre rutas relativas y huellas individuales ordenadas. Tanto el script como el motor rechazan una distribución que no coincida. El perfil de lenguaje se conserva en [`config/lenguaje.json`](https://github.com/paumartin2407/sysml-v2-rulechecker/blob/main/config/lenguaje.json).

Si ya tiene el paquete oficial extraído, puede indicar su carpeta raíz sin copiarlo ni descargarlo otra vez:

```powershell
.\aplicacion\iniciar-local.ps1 -Paquete 'C:\ruta\paquete-extraido'
```

El modo manual `node aplicacion/servidor.mjs --jar <ruta-al-jar> --biblioteca <ruta-a-sysml.library>` sigue disponible. El [manual del motor](https://github.com/paumartin2407/sysml-v2-rulechecker/blob/main/motor/README.md) describe la comprobación independiente de la distribución.

Abra la URL que imprime el servidor (por defecto `http://127.0.0.1:8765`). La aplicación escucha solo en el equipo. Las ejecuciones se guardan en `~/.sysml-v2-rulechecker/ejecuciones`; `--datos <directorio>` cambia esa ubicación. La interfaz se comprobó automáticamente con Microsoft Edge en Windows.

## Preparar y analizar una revisión

1. Seleccione uno o varios `.sysml`, o una carpeta que los contenga. El ejemplo de cuatro archivos está en [`contratos/ejemplos/dron-completo/`](https://github.com/paumartin2407/sysml-v2-rulechecker/tree/main/contratos/ejemplos/dron-completo/).
2. Escriba los nombres de archivos esperados que faltan, uno por línea. No cree un archivo vacío en su lugar. Las rutas deben ser relativas y acabar en `.sysml`.
3. Declare las dependencias conocidas como arreglo JSON conforme al [manifiesto de revisión](https://github.com/paumartin2407/sysml-v2-rulechecker/blob/main/contratos/README.md). Marque «El inventario declarado es completo» solo cuando haya enumerado todos los archivos previstos, incluidos los ausentes.
4. Edite el perfil JSON y pulse «Guardar perfil». Un valor inválido se rechaza sin reemplazar el último perfil válido. El [perfil de ejemplo](https://github.com/paumartin2407/sysml-v2-rulechecker/blob/main/contratos/ejemplos/perfil-valido.json) activa las diez reglas.
5. Pulse «Analizar revisión». Cada ejecución conserva una copia de archivos, manifiesto, perfil, modelo adaptado e informe. Puede reabrirla desde «Ejecuciones guardadas» después de reiniciar el servidor.

Un archivo ausente o un error de enlace puede dejar algunas comprobaciones `no_evaluable` sin impedir resultados independientes. Un fallo interno aparece separado de `cumple`, `incumple`, `no_evaluable` y `no_aplicable`.

## Leer, comparar y exportar

La página de una ejecución muestra resumen por regla, hallazgos, resultados favorables, diagnósticos, cobertura y fallos. Los filtros de hallazgos combinan alternativas dentro de cada campo y condiciones entre campos. «Abrir fuente» muestra el archivo y la línea guardados con la revisión; el informe no se reinterpreta con archivos que hayan cambiado después.

«Comparar ejecuciones» contrasta dos informes guardados. `persistente`, `resuelto`, `nuevo` e `indeterminada` indican el grado de correspondencia; una ausencia con cobertura incompleta no se declara resuelta. Los enlaces «Descargar informe JSON» y «Abrir informe HTML» usan el mismo informe guardado. El HTML conserva los estados y motivos; JSON contiene el detalle íntegro.

## Ayuda de IA

La ayuda es opcional. Puede usar un servicio OpenAI o un Ollama local. Para OpenAI, configure `OPENAI_API_KEY` en el entorno **del proceso servidor** antes de iniciarlo. Puede elegir el modelo con `SYSML_IA_MODELO`; el predeterminado es `gpt-6-luna`. La clave no se introduce en el navegador ni se guarda en una ejecución.

Para trabajar sin clave API, instale [Ollama para Windows](https://github.com/ollama/ollama/blob/main/docs/windows.mdx), inicie `ollama serve` si no está activo y prepare el modelo local desde la raíz del repositorio:

```powershell
.\aplicacion\preparar-qwen-local.ps1
$env:SYSML_IA_PROVEEDOR='ollama'
node aplicacion/servidor.mjs --jar <ruta-al-jar> --biblioteca <ruta-a-sysml.library>
```

El script descarga `qwen3.5:9b-q4_K_M` y crea `qwen3.5:9b-text-q4` desde su GGUF de texto, sin el proyector de imagen; no duplica los pesos. Este último es el modelo predeterminado del modo local. Ollama debe escuchar en `127.0.0.1:11434`; el servidor usa `http://127.0.0.1:11434/api/chat` de forma predeterminada. Se puede cambiar con `SYSML_IA_ENDPOINT`, siempre que siga siendo `/api/chat` en `localhost` o `127.0.0.1`. No necesita `OPENAI_API_KEY` en este modo.

En el equipo de prueba con 8 GB de VRAM, el paquete multimodal `qwen3.5:9b-q4_K_M` cargó parte del modelo en RAM y agotó el tiempo de espera. Su variante de texto quedó completa en VRAM. Si otro equipo no dispone de memoria libre suficiente, use `ollama pull qwen3.5:4b-q4_K_M` y configure `$env:SYSML_IA_MODELO='qwen3.5:4b-q4_K_M'` antes de iniciar la aplicación. Una primera respuesta del 4B fue imprecisa; el ensayo no separa el efecto del tamaño del modelo de los ajustes posteriores de las instrucciones. Revise cada sugerencia.

Cada hallazgo ofrece «Explicar con IA» y «Sugerir revisión con IA». Al pulsar uno, la aplicación envía al proveedor configurado el hallazgo, la regla, evidencia, cobertura, configuración y los objetos relacionados del modelo adaptado. No envía la revisión completa. La respuesta separa los hechos extraídos del informe de hipótesis, propuestas, decisiones pendientes e información insuficiente. Una referencia se marca contrastada solo si su ID o nombre cualificado identifica exactamente un elemento del modelo guardado; los nombres parecidos y elementos nuevos no se presentan como hechos existentes.

La ayuda generada **no modifica los veredictos**. Si falta la clave en modo OpenAI, falla el servicio o la respuesta es inválida, aparece un aviso junto al hallazgo y el informe sigue accesible. Las sugerencias requieren revisión humana antes de editar el modelo; un vínculo modelado no demuestra que se haya ejecutado una prueba física.

## Reproducir comprobaciones

```powershell
node aplicacion/comprobar-ayuda-ia.mjs
node aplicacion/comprobar-resultados.mjs
node aplicacion/comprobar-comparacion-exportacion.mjs
node aplicacion/comprobar-integracion.mjs <ruta-al-jar> <ruta-a-sysml.library>
node aplicacion/comprobar-navegador.mjs <ruta-al-jar> <ruta-a-sysml.library>
```

La prueba de navegador usa Edge sin ventana visible y un servicio de IA simulado. No necesita una clave real. Con Ollama y el modelo local ya activos, `$env:SYSML_PRUEBA_IA_REAL='1'` antes del mismo comando sustituye la respuesta simulada por una respuesta real y comprueba que el informe guardado siga idéntico. Los modelos y límites de cada regla están en el [catálogo](https://github.com/paumartin2407/sysml-v2-rulechecker/blob/main/contratos/catalogo-reglas.md); la evaluación reservada y sus etiquetas se documentan en [`evaluacion/`](https://github.com/paumartin2407/sysml-v2-rulechecker/tree/main/evaluacion/).
