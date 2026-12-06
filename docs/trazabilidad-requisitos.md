# Trazabilidad de requisitos y pruebas

**Revisión:** 06/12/2026 · Rama de integración de la aplicación local. Esta matriz contrasta los criterios de [01-requisitos.md](01-requisitos.md) con código y pruebas disponibles. «Verificado» significa que existe una comprobación directa dentro del subconjunto declarado; «parcial» indica que la función existe o hay controles relacionados, pero falta demostrar exactamente el criterio de la fila. No se extrapolan los resultados del corpus a todo SysML v2.

Pruebas citadas: [integración HTTP](../aplicacion/comprobar-integracion.mjs), [navegador](../aplicacion/comprobar-navegador.mjs), [vista de resultados](../aplicacion/comprobar-resultados.mjs), [comparación y HTML](../aplicacion/comprobar-comparacion-exportacion.mjs), [ayuda de IA](../aplicacion/comprobar-ayuda-ia.mjs), [lanzador](../motor/comprobar-lanzador.mjs), [diez reglas](../motor/comprobar-diez-reglas.mjs), [calidad del motor](../motor/comprobar-calidad.mjs), [corpus contrastado](../evaluacion/resultados/regresion-2026-12-05/informe.md) y [prueba local de IA](../evaluacion/resultados/ia-local-2026-12-05/informe.md). Los controles específicos de cada regla están enumerados en el [manual del motor](../motor/README.md).

## Funciones

| Requisito | Estado | Evidencia y límite observado |
| --- | --- | --- |
| RF-01 · Archivos y dependencias | Verificado | Integración HTTP: archivo único, dron de cuatro archivos y dependencia declarada ausente. |
| RF-02 · Diagnósticos | Parcial | El modelo y la vista conservan origen, código, mensaje y posición cuando existe; se muestran diagnósticos de archivo ausente y enlace. Falta un control de pantalla específico con diagnóstico sin posición. |
| RF-03 · Referencias no resueltas | Verificado | Controles E01 del motor: destino inválido acreditado, dependencia ausente y causa indeterminada; el informe conserva la causa. |
| RF-04 · Informe de importación | Parcial | El modelo registra contenido utilizable y fragmentos `no_interpretable`; la vista muestra importación y fragmentos. Falta demostrar con un modelo real la clasificación `fuera_alcance` exigida por C-ENT. |
| RF-05 · Entrada parcial | Verificado | Lanzador, diez reglas y corpus: resultados independientes conservados, dependientes `no_evaluable`. |
| RF-06 · Sin contenido utilizable | Verificado | Lanzador y vista de resultados: ejecución detenida, diagnósticos y cero veredictos. |
| RF-07 · Reglas activas | Verificado | Integración HTTP y diez reglas: perfil inicial, activación de las diez y reglas no seleccionadas en el informe. |
| RF-08 · Dominios del perfil | Verificado | Contrato del perfil e integración HTTP: valor válido persistido, inválido rechazado y último perfil válido conservado. |
| RF-09 · Configuración por ejecución | Verificado | Integración HTTP: copia de perfil y archivos por ejecución, recuperables tras cambiar perfil y reiniciar. |
| RF-10 · Iniciar análisis | Verificado | Integración HTTP: solicitud única al motor, resultados de reglas activas y reglas no seleccionadas. |
| RF-11 · Fichas de reglas | Verificado | Catálogo versionado y vista de resultados: las diez fichas están disponibles en el informe. |
| RF-12 · Diez reglas | Verificado en el subconjunto | Controles específicos, prueba conjunta y corpus: casos favorables, desfavorables y no evaluables según cada ficha. |
| RF-13 · Cuatro estados | Verificado | Contratos, vista y corpus incluyen `cumple`, `incumple`, `no_evaluable` y `no_aplicable`. |
| RF-14 · Motivos de límite | Verificado | Informe y corpus conservan motivos de no evaluación y de no aplicación. |
| RF-15 · Fallo interno separado | Verificado | Calidad del motor elimina un certificado E01 y comprueba fallo sin veredicto, con las otras reglas conservadas. |
| RF-16 · Campos y evidencia del hallazgo | Verificado | Validador de informe, vista y corpus conservan regla, contexto, motivo, evidencia, cobertura y fuente. |
| RF-17 · Filtros combinables | Parcial | La función de filtrado comprueba OR dentro de campo y AND entre campos; el navegador comprueba que los filtros existen. Falta accionar dos filtros combinados en el navegador y cotejar filas. |
| RF-18 · Contexto y fuente | Parcial | La vista y el navegador abren fuente y línea cuando hay posición; el modelo conserva tipo y relaciones. Falta una comprobación visual dirigida de un elemento sin posición. |
| RF-19 · Resumen y fallo | Verificado | Vista y navegador distinguen revisión completa, parcial y fallida, cobertura, reglas no seleccionadas y fallo sin veredicto. |
| RF-20 · Explicar hallazgo | Parcial | IA local: explicaciones reales de E01 y T02 no evaluable; la tercera muestra T02 con ausencia es una **sugerencia**. Falta una explicación solicitada para un T02 concluyente. |
| RF-21 · Sugerir revisión | Parcial | IA local: sugerencia real para T02 sin vínculo. Falta una sugerencia real para E01 con referencia no resuelta. |
| RF-22 · Contrastar referencias de IA | Verificado | Ayuda de IA: ID exacto, nombre parecido y elemento inexistente; el contraste en las muestras locales conserva `Objetivos::alcance`. |
| RF-23 · Categorías de IA | Verificado | Vista de navegador con proveedor controlado: hechos, hipótesis, propuesta, decisión pendiente, información insuficiente y referencia no contrastada. |
| RF-24 · Motor sin IA | Verificado | Integración HTTP ejecuta reglas sin servicio generativo; la prueba HTTP de IA comprueba independencia del informe. |
| RF-25 · Informe tras fallo de IA | Verificado | Prueba HTTP real: informe idéntico antes de ayuda, después de ayuda y tras respuesta 503. |
| RF-26 · Aviso de IA no disponible | Verificado | Navegador con servicio controlado y prueba HTTP real muestran aviso asociado a la solicitud fallida. |
| RF-27 · Identidad de otra revisión | Parcial | La identidad se calcula con rutas y huellas; las copias guardadas no se alteran. Falta un recorrido de interfaz que cambie un archivo y compruebe ambas identidades e historiales. |
| RF-28 · Comparar ejecuciones | Verificado | Comparación: persistente, resuelto, nuevo e indeterminado; desplazamiento, renombrado, ambigüedad, política y cobertura. Navegador compara dos informes guardados. |
| RF-29 · Aviso de revisión diferente | Parcial | La función de aviso se comprueba con IDs iguales y distintos; falta seleccionar archivos modificados en el navegador, comprobar el aviso y volver a los originales. |
| RF-30 · HTML | Parcial | Exportación y navegador comprueban HTML completo, parcial y fallido. Falta el caso dirigido de informe **sin hallazgos y con cobertura parcial** pedido por el requisito. |
| RF-31 · JSON | Parcial | Esquema e integración validan informes con hallazgos y resultados parciales. Falta el caso dirigido que combine **cero hallazgos** con resultados `no_evaluable`. |
| RF-32 · Interfaz local | Verificado en equipo de desarrollo | Navegador recorre carga, análisis, historial, comparación, exportación y ayuda. Queda pendiente repetir el arranque automático desde una instalación limpia. |

## Calidad y evaluación

| Criterio | Estado | Evidencia y límite observado |
| --- | --- | --- |
| RNF-01 · Reproducibilidad | Verificado | Calidad del motor y repetición de `base` y `modulos_ausentes`: estados y evidencias iguales; cambiar P01 cambia resultado y configuración. |
| RNF-02 · Identidades de origen | Verificado | Informes y modelos guardados relacionan ejecución, revisión, regla, contexto, archivo y posición disponible; integración comprueba las copias por ejecución. |
| RNF-03 · Pantalla, HTML y JSON | Parcial | Vistas, navegador y exportación conservan estados y cobertura en casos completos, parciales y fallidos. Falta el contraste conjunto exigido de una misma revisión parcial con fallo interno y regla no evaluable en las tres salidas. |
| EV-01 · Trabajos relacionados | Parcial | El [planteamiento](00-planteamiento.md) reúne seis trabajos y enlaces; la consulta de dos bases y la comprobación bibliográfica requieren revisión del equipo. |
| EV-02 · Ejemplos por regla | Verificado | Controles del motor y matriz de 15 revisiones con estados favorables, desfavorables y limitados. |
| EV-03 · Referencia previa | Verificado con límite | Corpus y 53 etiquetas sellados antes de la primera ejecución; se declara que Codex fijó las etiquetas sin revisión independiente. |
| EV-04 · Concordancia | Verificado como regresión | Primera evaluación 49/53; tras corregir cuatro discrepancias, mismo corpus 53/53. No es una segunda prueba ciega. |
| EV-05 · Defectos y avisos | Verificado para el corpus | 14 TP, 0 FN y 0 FP en contextos concluyentes predefinidos, con duplicados por defecto de origen agrupados. |
| EV-06 · Repetición y tiempo | Verificado para el corpus | Dos revisiones repetidas y tiempos técnicos documentados; sin comparación con revisión manual. |
| EV-07 · Calidad de explicaciones | Provisional | Tres respuestas reales valoradas por quien ajustó las instrucciones. Falta la revisión del equipo con justificación por dimensión; no se atribuye calidad medida de forma independiente. |

## Uso de esta revisión

La aceptación técnica del motor corresponde al subconjunto y corpus ensayados. Los estados «parcial» identifican pruebas dirigidas o capacidades que faltan para afirmar el cumplimiento completo del criterio literal; no se convierten en `cumple` por disponer de una prueba relacionada. La instalación desde cero y la revisión de IA se mantienen fuera del cierre de esta integración y deberán registrarse cuando se realicen. El [estado de aceptación](aceptacion-implementacion.md) conserva los resultados cuantitativos y las discrepancias originales.
