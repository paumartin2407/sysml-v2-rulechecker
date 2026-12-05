# Regresión del corpus sellado

Implementación evaluada: `ee9120f0507c958cb27d276619ee9a3046ad554a`. Se reutilizaron sin modificarlos los 15 modelos y las 53 etiquetas selladas el 05/12/2026. La [evaluación original](../aceptacion-2026-12-05/informe.md) obtuvo 49/53; las cuatro discrepancias se estudiaron y el motor se corrigió antes de esta ejecución. **Esta regresión no es una segunda prueba ciega ni cuenta con revisión independiente del etiquetado.**

Las 15 revisiones produjeron informes, con 0 fallos internos. Coinciden **53/53** etiquetas en estado; no hay discrepancias. EV-04 queda satisfecho para esta batería como prueba de regresión. Las etiquetas originales conservan sus estados esperados; en [`correspondencias.json`](correspondencias.json) se actualizaron tres IDs para asociarlos a los contextos E03, P01 y P02 que ahora emite el motor.

| Regla | Coinciden / etiquetas |
| --- | ---: |
| E01 | 5 / 5 |
| E02 | 4 / 4 |
| E03 | 5 / 5 |
| E04 | 5 / 5 |
| E05 | 4 / 4 |
| T01 | 6 / 6 |
| T02 | 6 / 6 |
| T03 | 4 / 4 |
| P01 | 7 / 7 |
| P02 | 7 / 7 |

## Resolución de las discrepancias

- E01: un diagnóstico Xtext de enlace sobre el token prevalece sobre el objeto provisional que entrega EMF. `verify requisitoFantasma` obtiene diagnóstico directamente atribuido, búsqueda exhaustiva y `incumple`.
- E03: el origen y el destino de una conexión parcialmente recuperada tienen resultados separados. El destino de `connection bus connect rotor to ;` queda `no_evaluable`, con bloqueo del diagnóstico sintáctico.
- P01 y P02: la política detecta las dos definiciones `Vehiculo` por nombre escrito y propietario, aunque una carezca de nombre cualificado. Ambas reglas quedan `no_evaluable` para esa política, sin veredictos de sus miembros ambiguos.

## Defectos, repetición y límites

En los contextos etiquetados concluyentes hay 14 defectos distintos: 14 TP, 0 FN y 0 FP. Sensibilidad observada: 100 %; proporción de avisos falsos observada: 0 %. E01 y E05 se agrupan por defecto de origen cuando señalan la misma referencia. Estas tasas describen solo este corpus y el denominador fijado en el [protocolo](../../protocolo.md).

El análisis tardó 235 059 ms en total, 15 671 ms de media por revisión (mínimo 15 186, máximo 16 108). Equipo: AMD Ryzen AI 7 350, 31 GiB RAM, Node v24.12.0 y JDK 21.0.13. No se comparó con una revisión manual. La [repetición](reproducibilidad.json) de `base` y `modulos_ausentes` produjo el mismo modelo adaptado, estados, hallazgos, evidencia, diagnósticos y cobertura, excluidos los IDs de ejecución y tiempos.

La [comparación completa](comparacion.json), el [manifiesto de ejecuciones](ejecuciones.json) y los informes JSON de cada caso permiten inspeccionar la evidencia. La ayuda con un proveedor local y la revisión provisional de sus explicaciones figuran [por separado](../ia-local-2026-12-05/informe.md).
