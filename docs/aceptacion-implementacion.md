# Estado de aceptación de la implementación

La evaluación técnica del 05/12/2026 se ejecutó sobre `d3a61e9`, después de fijar la aplicación con ayuda de IA. El [informe del corpus](../evaluacion/resultados/aceptacion-2026-12-05/informe.md) conserva 15 revisiones, 53 etiquetas, los JSON originales, la atribución de cada etiqueta y cuatro discrepancias. Las etiquetas y fuentes permanecen selladas sin correcciones posteriores.

| Comprobación | Evidencia | Resultado |
| --- | --- | --- |
| Revisión y perfil | Carga de cuatro archivos, ausencia declarada, perfil de diez reglas, rechazo de perfil inválido e historial tras reinicio en `aplicacion/comprobar-integracion.mjs` | Verificada |
| Pantalla y exportaciones | Revisión completa, parcial y fallo de proceso; comparación, fuente, HTML y JSON en `aplicacion/comprobar-navegador.mjs`; informe fallido con fallo interno en pruebas de vista y exportación | Verificada en los casos indicados |
| Ayuda de IA | Hallazgo, regla, evidencia, cobertura y contexto enviados a proveedor simulado; referencias exactas y falsas contrastadas; caída del servicio sin alterar resultados | Integración verificada; proveedor real no ensayado |
| Corpus reservado, EV-04 | [49 de 53 etiquetas coinciden](../evaluacion/resultados/aceptacion-2026-12-05/informe.md); cuatro discrepancias documentadas | **No superada** |
| Defectos etiquetados, EV-05 | 13 TP, 1 FN y 0 FP en contextos etiquetados concluyentes; 14 defectos distintos. Sensibilidad observada 92,9 % y proporción de avisos falsos 0 % en ese denominador | Documentada; no generalizable |
| Reproducibilidad, EV-06 | [`base` y `modulos_ausentes`](../evaluacion/resultados/aceptacion-2026-12-05/reproducibilidad.json) repetidos con entradas y versiones iguales; estados y evidencias idénticos | Verificada para esas dos revisiones |
| Explicaciones reales, EV-07 | No había `OPENAI_API_KEY` ni revisión humana independiente durante esta ejecución | Pendiente |

## Discrepancias que requieren resolución

1. **E03, conexión con sintaxis parcial:** se esperaba `no_evaluable` para el destino; el motor no emitió contexto para ese rol, aunque sí registró el origen indeterminado.
2. **E01, `verify` roto:** se esperaba `incumple`; el motor emitió `no_evaluable`. Su certificado registra otro diagnóstico en el cierre de la referencia y un destino del piloto sin candidato visible único; no acreditó una atribución directa suficiente.
3. **P01, definición ambigua:** se esperaba `no_evaluable`; el motor emitió `incumple` para una de las definiciones `Vehiculo`.
4. **P02, definición ambigua:** se esperaba `no_evaluable`; el motor emitió resultados concluyentes para componentes de una de las definiciones, incluido `cumple` para `rotor`.

Las dos últimas discrepancias son prioritarias porque un nombre de política ambiguo no debe producir un veredicto concluyente. El modelo adaptado conserva dos `PartDefinition` llamadas `Vehiculo` con el mismo propietario; la segunda carece de nombre cualificado, de modo que la búsqueda de política por nombre cualificado solo encontró la primera. Los valores esperados no se han cambiado para hacer coincidir la batería. Si se corrige el motor, esta misma batería podrá medir la regresión, pero ya no será una nueva prueba ciega; habrá que reservar variantes adicionales para sostener una aceptación independiente.

## Alcance de la conclusión

La aplicación local y la integración opcional de IA están implementadas y probadas con un proveedor simulado. **No se declara aceptada la implementación final**: EV-04 exige que coincidan todas las etiquetas obligatorias. La integración con un servicio real, la revisión independiente de las etiquetas y la evaluación humana de explicaciones siguen pendientes. Los tiempos registrados son técnicos en un solo equipo y no miden ahorro frente a revisión manual.

El [manual de usuario](manual-usuario.md) permite instalar y repetir las funciones locales. El [protocolo del corpus](../evaluacion/protocolo.md) define correspondencia, recuento y tratamiento de discrepancias.
