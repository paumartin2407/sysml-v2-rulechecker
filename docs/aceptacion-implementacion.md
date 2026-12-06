# Estado de aceptación de la implementación

La [trazabilidad de requisitos](trazabilidad-requisitos.md) distingue las capacidades verificadas de los criterios que todavía tienen evidencia parcial. Esta aceptación técnica se refiere al subconjunto y a la batería ensayados; no declara cerrados automáticamente todos los criterios funcionales.

La primera evaluación del 05/12/2026 se conserva [sin cambios](../evaluacion/resultados/aceptacion-2026-12-05/informe.md): 49 de 53 etiquetas coincidieron. Se corrigieron las cuatro discrepancias de E01, E03, P01 y P02 y se repitió el mismo corpus sellado sobre `ee9120f`. La [regresión](../evaluacion/resultados/regresion-2026-12-05/informe.md) obtuvo **53/53**, sin fallos internos. Es una comprobación posterior a las correcciones, no una nueva prueba ciega.

| Criterio | Evidencia actual | Estado |
| --- | --- | --- |
| Revisión, perfil e historial | `aplicacion/comprobar-integracion.mjs`: cuatro archivos, ausencia declarada, perfil de diez reglas, rechazo de perfil inválido y entradas guardadas | Verificado |
| Pantalla, comparación y exportaciones | `aplicacion/comprobar-navegador.mjs`: completa, parcial y fallida; HTML y JSON coherentes; fallo sin veredicto | Verificado |
| EV-04, estados del corpus | [53/53 etiquetas](../evaluacion/resultados/regresion-2026-12-05/comparacion.json), 0 fallos internos | Superado como regresión |
| Controles adicionales | [6/6 estados](../evaluacion/resultados/controles-adicionales-2026-12-05/informe.md) con nombres y posiciones distintos, fijados antes de ejecutarlos | Verificados; derivados de fallos conocidos |
| EV-05, defectos etiquetados | 14 TP, 0 FN y 0 FP en los contextos concluyentes predefinidos | Documentado para este corpus |
| EV-06, reproducibilidad | [`base` y `modulos_ausentes`](../evaluacion/resultados/regresion-2026-12-05/reproducibilidad.json) repetidos con modelo, resultados y cobertura idénticos | Verificado en dos revisiones |
| Ayuda de IA real | [Ollama y Qwen3.5-9B Q4 de texto](../evaluacion/resultados/ia-local-2026-12-05/informe.md): tres hallazgos, ruta HTTP, pantalla en Edge, fallo 503 e informe intacto | Integración verificada |
| EV-07, calidad de explicaciones | Tres respuestas valoradas por fidelidad, claridad y utilidad aparente por Codex, el mismo agente que ajustó las instrucciones | Revisión provisional; falta revisión humana independiente |

## Alcance de la conclusión

El motor supera los criterios deterministas ensayados en la batería y la ayuda local funciona sin clave API. El 9B multimodal no resultó práctico en 8 GB de VRAM; la variante de texto sí quedó completa en la GPU. El [manual](manual-usuario.md) explica cómo reproducir esa instalación y elegir el 4B si falta memoria libre.

La calidad de la ayuda no se declara medida de forma independiente. La revisión de tres respuestas no garantiza la calidad de otras reglas o modelos. Los cuatro controles adicionales aumentan la confianza en las correcciones, pero se diseñaron después de conocer los fallos y no sustituyen una batería independiente ni la revisión del etiquetado. Ninguna de estas pruebas estima ahorro de tiempo frente a la revisión manual. La aceptación técnica del motor para el alcance declarado está acreditada; el cierre de aceptación de las explicaciones queda pendiente de una persona revisora ajena a estos ajustes.
