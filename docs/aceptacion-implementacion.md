# Estado de aceptación de la implementación

Esta aceptación se basa en el subconjunto y la batería probados. La [trazabilidad](trazabilidad-requisitos.md) recoge las pruebas dirigidas y sus límites.

En la [primera evaluación](https://github.com/paumartin2407/sysml-v2-rulechecker/blob/main/evaluacion/resultados/aceptacion-2026-12-05/informe.md), del 05/12/2026, coincidieron **49 de 53** etiquetas. Tras corregir E01, E03, P01 y P02, la [regresión](https://github.com/paumartin2407/sysml-v2-rulechecker/blob/main/evaluacion/resultados/regresion-2026-12-05/informe.md) del mismo corpus obtuvo **53/53**, sin fallos internos. Es una repetición tras las correcciones, no otra prueba ciega.

| Criterio | Evidencia actual | Estado |
| --- | --- | --- |
| Revisión, perfil e historial | `aplicacion/comprobar-integracion.mjs`: cuatro archivos, ausencia declarada, perfil de diez reglas, rechazo de perfil inválido y entradas guardadas | Verificado |
| Pantalla, comparación y exportaciones | `aplicacion/comprobar-navegador.mjs`: completa, parcial y fallida; HTML y JSON coherentes; fallo sin veredicto | Verificado |
| Criterios dirigidos de entrada, interfaz y salidas | `motor/comprobar-importacion-dirigida.mjs`, `aplicacion/comprobar-navegador.mjs`, `comprobar-resultados.mjs` y `comprobar-salidas-dirigidas.mjs`: fuera de alcance real, filtros, identidad, informe sin hallazgos y cobertura parcial, fallo más no evaluable | Verificados en los casos descritos en la matriz |
| EV-04, estados del corpus | [53/53 etiquetas](https://github.com/paumartin2407/sysml-v2-rulechecker/blob/main/evaluacion/resultados/regresion-2026-12-05/comparacion.json), 0 fallos internos | Superado como regresión |
| Controles adicionales | [6/6 estados](https://github.com/paumartin2407/sysml-v2-rulechecker/blob/main/evaluacion/resultados/controles-adicionales-2026-12-05/informe.md) con nombres y posiciones distintos, fijados antes de ejecutarlos | Verificados; derivados de fallos conocidos |
| EV-05, defectos etiquetados | 14 TP, 0 FN y 0 FP en los contextos concluyentes predefinidos | Documentado para este corpus |
| EV-06, reproducibilidad | [`base` y `modulos_ausentes`](https://github.com/paumartin2407/sysml-v2-rulechecker/blob/main/evaluacion/resultados/regresion-2026-12-05/reproducibilidad.json) repetidos con modelo, resultados y cobertura idénticos | Verificado en dos revisiones |
| Ayuda de IA real | [Ollama y Qwen3.5-9B Q4 de texto](https://github.com/paumartin2407/sysml-v2-rulechecker/blob/main/evaluacion/resultados/ia-local-2026-12-05/informe.md): tres hallazgos, ruta HTTP, pantalla en Edge, fallo 503 e informe intacto | Integración verificada |
| RF-20/21, ayuda bajo demanda | `aplicacion/comprobar-ayuda-ia.mjs`: explicación y sugerencia para un hallazgo concluyente de cada una de las diez reglas con proveedor controlado; tres respuestas reales E01/T02 conservadas | Función verificada; calidad real medida solo en la muestra guardada |
| EV-07, explicaciones | Según informó el equipo, una tercera persona aceptó las tres respuestas reales del modelo probado | Verificado para esa muestra |

## Alcance de la conclusión

El motor supera los controles deterministas de la batería. La ayuda local funciona sin clave API. Los detalles del ensayo con el modelo local están en su [informe](https://github.com/paumartin2407/sysml-v2-rulechecker/blob/main/evaluacion/resultados/ia-local-2026-12-05/informe.md); el [manual](manual-usuario.md) explica cómo conectar un servicio de IA.

La revisión de tres respuestas no permite juzgar otras reglas o modelos. Las pruebas de IA para las diez reglas comprueban el recorrido con un proveedor controlado, no la calidad de sus textos reales. Los controles adicionales del motor se diseñaron después de detectar los fallos y no sustituyen una batería independiente. Tampoco se ha medido el ahorro de tiempo frente a la revisión manual ni se ha probado la descarga automática del piloto en otro equipo.
