# sysml-v2-rulechecker

Aplicación local para revisar modelos SysML v2 mediante reglas de estructura y trazabilidad. El proyecto combina resultados reproducibles y localizables con explicaciones basadas en la evidencia, asistidas por inteligencia artificial.

Proyecto de **Digitalización de Ingeniería de Sistemas Complejos · UC3M**, centrado en la verificación y validación inteligente de modelos SysML v2.

> **Analizador seleccionado:** el piloto 2026-08 se integra dentro del subconjunto certificado. El motor local implementa las diez reglas del catálogo y la aplicación local permite analizarlas, consultar resultados y solicitar ayuda de IA bajo demanda. [Decisión y límites](docs/04-bateria-aceptacion-datos.md).

**Implementación actual:** E01–E05, T01–T03 y P01–P02 tienen ejecución y controles reales en el [motor](motor/README.md), limitados a las construcciones certificadas. La [aplicación local](aplicacion/README.md) conserva revisiones, presenta informes, compara ejecuciones, exporta HTML/JSON y ofrece ayuda de IA cuando se configura el servicio. La [aceptación técnica](docs/aceptacion-implementacion.md) registra el contraste con el corpus y sus límites.

En Windows, con Node.js y JDK 21 instalados, `.\aplicacion\iniciar-local.ps1` descarga y verifica el piloto oficial en el primer uso y arranca la aplicación sin introducir rutas. La descarga automática se comprobará en la instalación limpia. Véase el [manual](docs/manual-usuario.md) para el resto del procedimiento.

## Funciones

La aplicación local, accesible desde el navegador, permite:

- Cargar archivos `.sysml` y analizar un subconjunto declarado de SysML v2.
- Aplicar diez reglas configurables de estructura, trazabilidad y propiedades.
- Consultar hallazgos con su regla, elemento afectado, evidencia y ubicación cuando esté disponible, así como las limitaciones del análisis.
- Solicitar explicaciones y sugerencias de revisión asistidas por IA.
- Comparar ejecuciones y exportar los resultados en HTML y JSON.

El motor de reglas determinará los resultados; la IA ayudará a interpretarlos. Las reglas de calidad del proyecto se distinguirán de las obligaciones del lenguaje. La aplicación no incluirá un editor completo, corrección automática ni simulación física, y no demostrará por sí sola que el sistema satisfaga las necesidades reales.

El [manual de usuario](docs/manual-usuario.md) explica la instalación, la carga de revisiones, la lectura de resultados y la ayuda de IA.

## Objetivo e hipótesis

El objetivo general es desarrollar y evaluar una herramienta que detecte problemas de estructura y trazabilidad en modelos SysML v2 mediante reglas reproducibles y facilite su revisión con explicaciones basadas en evidencias.

La hipótesis técnica propone que, dentro del subconjunto SysML v2 declarado, la herramienta clasifique correctamente casos previamente etiquetados, aporte evidencia reproducible y declare `no_evaluable` cuando falten datos necesarios. La sensibilidad, los avisos falsos y el tiempo de ejecución se documentarán para los modelos ensayados, sin afirmar mejoras de productividad.

La batería del dron contiene modelos correctos, defectuosos e incompletos con estados fijados antes de su primera ejecución. La primera evaluación obtuvo 49/53 coincidencias; tras corregir cuatro discrepancias, la regresión del mismo conjunto obtuvo 53/53. Esa regresión no es una nueva prueba ciega. No se realizó un estudio cronometrado con participantes; las conclusiones se limitan a los modelos y construcciones ensayados.

## Documentación

- [02 · Criterios de aceptación](docs/02-criterios-aceptacion-analizador.md): datos que debe entregar cualquier analizador candidato.
- [03 · Ensayos del prototipo](docs/03-ensayos-del-prototipo.md): nueve pruebas y sus observaciones principales.
- [04 · Batería de datos y decisión](docs/04-bateria-aceptacion-datos.md): controles de las diez reglas, límites y analizador seleccionado.
- [Inventario de licencias del JAR](docs/inventario-licencias-jar.md): metadatos transitivos observados y verificaciones pendientes para redistribución.
- [Planteamiento de la investigación](docs/00-planteamiento.md): contexto, objetivos, antecedentes y propuesta de evaluación.
- [Requisitos de la aplicación](docs/01-requisitos.md): alcance, funciones, catálogo inicial de reglas y criterios de verificación.
- [Manual de usuario](docs/manual-usuario.md): instalación y uso de la aplicación local.
- [Estado de aceptación](docs/aceptacion-implementacion.md): contraste del corpus reservado, discrepancias y trabajo pendiente.
- [Trazabilidad de requisitos](docs/trazabilidad-requisitos.md): evidencia de verificación y límites pendientes por requisito.
- [Página web de la entrega](https://paumartin2407.github.io/sysml-v2-rulechecker/).
