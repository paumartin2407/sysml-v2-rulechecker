# sysml-v2-rulechecker

Aplicación local que revisa modelos SysML v2 con reglas de estructura, trazabilidad y propiedades. Muestra la evidencia de cada resultado y ofrece ayuda de IA para interpretarlo.

Proyecto de **Digitalización de Ingeniería de Sistemas Complejos · UC3M**, centrado en la verificación y validación inteligente de modelos SysML v2.

> **Analizador seleccionado:** piloto SysML v2 2026-08 para el subconjunto probado. [Decisión y límites](docs/bateria-aceptacion-datos.md).

El [motor](motor/README.md) ejecuta las diez reglas dentro del alcance documentado. La [aplicación](aplicacion/README.md) guarda revisiones, muestra informes, compara ejecuciones y exporta HTML y JSON. La ayuda de IA es opcional. Los resultados y sus límites figuran en la [aceptación técnica](docs/aceptacion-implementacion.md).

En Windows, con Node.js y JDK 21 instalados, `.\aplicacion\iniciar-local.ps1` prepara el piloto oficial y arranca la aplicación. La descarga automática en otro equipo aún no se ha probado. Véase el [manual](docs/manual-usuario.md).

## Funciones

La aplicación local, accesible desde el navegador, permite:

- Cargar archivos `.sysml` y analizar un subconjunto declarado de SysML v2.
- Aplicar diez reglas configurables de estructura, trazabilidad y propiedades.
- Consultar hallazgos con su regla, elemento afectado, evidencia y ubicación cuando esté disponible, así como las limitaciones del análisis.
- Solicitar explicaciones y sugerencias de revisión asistidas por IA.
- Comparar ejecuciones y exportar los resultados en HTML y JSON.

El motor decide los resultados; la IA ayuda a interpretarlos. Las reglas de calidad del proyecto no son obligaciones generales del lenguaje. La aplicación no edita modelos, corrige automáticamente ni simula el sistema.

El [manual de usuario](docs/manual-usuario.md) explica la instalación, la carga de revisiones, la lectura de resultados y la ayuda de IA.

## Objetivo e hipótesis

El objetivo es detectar problemas de estructura y trazabilidad con reglas reproducibles y facilitar su revisión con evidencia clara.

La hipótesis es que, en el subconjunto declarado de SysML v2, la herramienta clasifica los casos etiquetados, conserva evidencia reproducible y usa `no_evaluable` cuando faltan datos. Se documentan sensibilidad, avisos falsos y tiempo de ejecución solo para los modelos probados.

La batería del dron contiene modelos correctos, defectuosos e incompletos con estados fijados antes de su primera ejecución. La primera evaluación obtuvo 49/53 coincidencias; tras corregir cuatro discrepancias, la regresión del mismo conjunto obtuvo 53/53. Esa regresión no es una nueva prueba ciega. No se realizó un estudio cronometrado con participantes; las conclusiones se limitan a los modelos y construcciones ensayados.

## Documentación

- [Criterios de aceptación del analizador](docs/criterios-aceptacion-analizador.md): datos que debe entregar cualquier candidato.
- [Ensayos del prototipo](docs/ensayos-del-prototipo.md): once pruebas y sus observaciones principales.
- [Batería de datos y decisión](docs/bateria-aceptacion-datos.md): controles de las diez reglas, límites y analizador seleccionado.
- [Inventario de licencias del JAR](docs/inventario-licencias-jar.md): metadatos transitivos observados y verificaciones pendientes para redistribución.
- [Planteamiento de la investigación](docs/planteamiento.md): contexto, objetivos, antecedentes y propuesta de evaluación.
- [Requisitos de la aplicación](docs/requisitos.md): alcance, funciones, catálogo inicial de reglas y criterios de verificación.
- [Manual de usuario](docs/manual-usuario.md): instalación y uso de la aplicación local.
- [Estado de aceptación](docs/aceptacion-implementacion.md): contraste del corpus reservado, discrepancias y trabajo pendiente.
- [Trazabilidad de requisitos](docs/trazabilidad-requisitos.md): evidencia de verificación y límites pendientes por requisito.
- [Página web de la entrega](https://paumartin2407.github.io/sysml-v2-rulechecker/).
