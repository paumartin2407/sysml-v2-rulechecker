# Estado de aceptación de la implementación

La [trazabilidad de requisitos](trazabilidad-requisitos.md) registra las pruebas dirigidas añadidas el 07/12/2026 y sus límites. Esta aceptación técnica se refiere al subconjunto y a la batería ensayados; no extrapola los resultados a todo SysML v2 ni a cualquier proveedor de IA.

La primera evaluación del 05/12/2026 se conserva [sin cambios](https://github.com/paumartin2407/sysml-v2-rulechecker/blob/main/evaluacion/resultados/aceptacion-2026-12-05/informe.md): 49 de 53 etiquetas coincidieron. Se corrigieron las cuatro discrepancias de E01, E03, P01 y P02 y se repitió el mismo corpus sellado sobre `ee9120f`. La [regresión](https://github.com/paumartin2407/sysml-v2-rulechecker/blob/main/evaluacion/resultados/regresion-2026-12-05/informe.md) obtuvo **53/53**, sin fallos internos. Es una comprobación posterior a las correcciones, no una nueva prueba ciega.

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
| EV-07, calidad de explicaciones | El equipo comunicó el 07/12/2026 que una tercera persona aceptó las tres respuestas reales; el formulario local aún no contiene la valoración por dimensión | Aceptación externa comunicada, pendiente de registro auditable |

## Alcance de la conclusión

El motor supera los criterios deterministas ensayados en la batería y la ayuda local funciona sin clave API. El 9B multimodal no resultó práctico en 8 GB de VRAM; la variante de texto sí quedó completa en la GPU. El [manual](manual-usuario.md) explica cómo reproducir esa instalación y elegir el 4B si falta memoria libre.

La aceptación externa de las tres respuestas se registra según la comunicación del equipo; faltan sus puntuaciones y justificaciones por dimensión para que sea auditable. Esa muestra no garantiza la calidad de otras reglas o modelos. Las pruebas nuevas de IA usan un proveedor controlado para comprobar el recorrido de las diez reglas y no constituyen una valoración de sus textos reales. Los cuatro controles adicionales del motor aumentan la confianza en las correcciones, pero se diseñaron después de conocer los fallos y no sustituyen una batería independiente ni la revisión del etiquetado. Ninguna de estas pruebas estima ahorro de tiempo frente a la revisión manual. La descarga automática del piloto en otro equipo sigue sin ensayarse.
