# Trazabilidad de requisitos y pruebas

**Revisión:** 07/12/2026. Esta matriz contrasta los criterios de [requisitos.md](requisitos.md) con código y pruebas ejecutadas. «Verificado» significa que existe una comprobación directa dentro del subconjunto declarado; «verificado con límite» identifica la condición concreta en que se obtuvo la evidencia. No se extrapolan los resultados del corpus a todo SysML v2.

Pruebas citadas: [integración HTTP](https://github.com/paumartin2407/sysml-v2-rulechecker/blob/main/aplicacion/comprobar-integracion.mjs), [navegador](https://github.com/paumartin2407/sysml-v2-rulechecker/blob/main/aplicacion/comprobar-navegador.mjs), [vista de resultados](https://github.com/paumartin2407/sysml-v2-rulechecker/blob/main/aplicacion/comprobar-resultados.mjs), [salidas dirigidas](https://github.com/paumartin2407/sysml-v2-rulechecker/blob/main/aplicacion/comprobar-salidas-dirigidas.mjs), [comparación y HTML](https://github.com/paumartin2407/sysml-v2-rulechecker/blob/main/aplicacion/comprobar-comparacion-exportacion.mjs), [ayuda de IA](https://github.com/paumartin2407/sysml-v2-rulechecker/blob/main/aplicacion/comprobar-ayuda-ia.mjs), [importación dirigida](https://github.com/paumartin2407/sysml-v2-rulechecker/blob/main/motor/comprobar-importacion-dirigida.mjs), [lanzador](https://github.com/paumartin2407/sysml-v2-rulechecker/blob/main/motor/comprobar-lanzador.mjs), [diez reglas](https://github.com/paumartin2407/sysml-v2-rulechecker/blob/main/motor/comprobar-diez-reglas.mjs), [calidad del motor](https://github.com/paumartin2407/sysml-v2-rulechecker/blob/main/motor/comprobar-calidad.mjs), [corpus contrastado](https://github.com/paumartin2407/sysml-v2-rulechecker/blob/main/evaluacion/resultados/regresion-2026-12-05/informe.md) y [prueba local de IA](https://github.com/paumartin2407/sysml-v2-rulechecker/blob/main/evaluacion/resultados/ia-local-2026-12-05/informe.md). Los controles específicos de cada regla están enumerados en el [manual del motor](https://github.com/paumartin2407/sysml-v2-rulechecker/blob/main/motor/README.md).

## Funciones

| Requisito | Estado | Evidencia y límite observado |
| --- | --- | --- |
| RF-01 · Archivos y dependencias | Verificado | Integración HTTP: archivo único, dron de cuatro archivos y dependencia declarada ausente. |
| RF-02 · Diagnósticos | Verificado | Navegador: el diagnóstico real `ARCHIVO_AUSENTE` muestra origen, código, mensaje y «Posición no disponible», sin enlace de fuente ficticio; los diagnósticos con posición conservan su ubicación. |
| RF-03 · Referencias no resueltas | Verificado | Controles E01 del motor: destino inválido acreditado, dependencia ausente y causa indeterminada; el informe conserva la causa. |
| RF-04 · Informe de importación | Verificado en el subconjunto | Importación dirigida con el piloto: `item def Telemetria` se reconoce como `fuera_alcance` con archivo y posición; declaraciones admitidas siguen utilizables y la cobertura es parcial. El corpus conserva un error de sintaxis como `no_interpretable` con diagnóstico; la base demuestra contenido utilizable. Las construcciones no entregadas por el piloto no se inventan como elementos. |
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
| RF-17 · Filtros combinables | Verificado | Navegador: acciona severidad, categoría, regla y elemento por separado y regla más severidad conjuntamente; coteja las filas visibles y el contador. La función comprueba «o» dentro de cada campo y «y» entre campos. |
| RF-18 · Contexto y fuente | Verificado con límite | El hallazgo muestra un desplegable con identidad, nombre, tipo, fuente y relaciones interpretadas; el navegador abre el archivo y la línea para un elemento posicionado. El fixture contractual de elemento sin posición muestra explícitamente su ausencia, sin enlace inventado. Esa variante sin posición se comprobó en el renderizador, no surgió de Xtext en el dron. |
| RF-19 · Resumen y fallo | Verificado | Vista y navegador distinguen revisión completa, parcial y fallida, cobertura, reglas no seleccionadas y fallo sin veredicto. |
| RF-20 · Explicar hallazgo | Verificado con límite | Diez hallazgos concluyentes, uno por regla, recorren solicitud de explicación, contexto guardado, evidencia, cobertura, cuatro preguntas y respuesta con proveedor controlado; se comprueba además la preparación de contexto de tres límites `no_evaluable`. Las explicaciones reales guardadas corresponden solo a E01 y T02 no evaluable; la calidad de las otras reglas no está medida con un modelo real. |
| RF-21 · Sugerir revisión | Verificado con límite | Diez hallazgos concluyentes, incluido E01 con referencia no resuelta y T02 sin `verify`, recorren solicitud de sugerencia y contraste del contexto con proveedor controlado. La sugerencia real guardada corresponde a T02; no se atribuye calidad medida a otras reglas. |
| RF-22 · Contrastar referencias de IA | Verificado | Ayuda de IA: ID exacto, nombre parecido y elemento inexistente; el contraste en las muestras locales conserva `Objetivos::alcance`. |
| RF-23 · Categorías de IA | Verificado | Vista de navegador con proveedor controlado: hechos, hipótesis, propuesta, decisión pendiente, información insuficiente y referencia no contrastada. |
| RF-24 · Motor sin IA | Verificado | Integración HTTP ejecuta reglas sin servicio generativo; la prueba HTTP de IA comprueba independencia del informe. |
| RF-25 · Informe tras fallo de IA | Verificado | Prueba HTTP real: informe idéntico antes de ayuda, después de ayuda y tras respuesta 503. |
| RF-26 · Aviso de IA no disponible | Verificado | Navegador con servicio controlado y prueba HTTP real muestran aviso asociado a la solicitud fallida. |
| RF-27 · Identidad de otra revisión | Verificado | Navegador: añade un cambio a `tipos.sysml`, vuelve a cargarlo y obtiene otra identidad; recupera la fuente original de la ejecución antigua sin alteración. |
| RF-28 · Comparar ejecuciones | Verificado | Comparación: persistente, resuelto, nuevo e indeterminado; desplazamiento, renombrado, ambigüedad, política y cobertura. Navegador compara dos informes guardados. |
| RF-29 · Aviso de revisión diferente | Verificado | Navegador: seleccionar el archivo cambiado sin analizar activa el aviso al volver al informe antiguo; restaurar los bytes originales restablece la identidad y oculta el aviso. |
| RF-30 · HTML | Verificado | El piloto y motor producen un informe parcial con `item def` fuera de alcance y cero hallazgos; el HTML conserva revisión, cobertura y «Sin hallazgos» y se abre en Edge. Se mantienen los controles de informes con hallazgos y fallo. |
| RF-31 · JSON | Verificado | Se validan informes con hallazgos y `no_evaluable`, y el caso real de RF-30 con cero hallazgos y cobertura parcial. El [criterio de prueba](requisitos.md) se corrigió: C-RES exige un hallazgo por cada `no_evaluable`, así que la combinación anterior era contradictoria y el validador la rechaza. |
| RF-32 · Interfaz local | Verificado con límite | Navegador local recorre carga, análisis, historial, comparación, exportación y ayuda. `iniciar-local.ps1 -Paquete ... -SoloPreparar` comprobó el JAR 0.62.0 y 94 bibliotecas; la descarga automática en otro equipo aún no se ha ensayado. |

## Calidad y evaluación

| Criterio | Estado | Evidencia y límite observado |
| --- | --- | --- |
| RNF-01 · Reproducibilidad | Verificado | Calidad del motor y repetición de `base` y `modulos_ausentes`: estados y evidencias iguales; cambiar P01 cambia resultado y configuración. |
| RNF-02 · Identidades de origen | Verificado | Informes y modelos guardados relacionan ejecución, revisión, regla, contexto, archivo y posición disponible; integración comprueba las copias por ejecución. |
| RNF-03 · Pantalla, HTML y JSON | Verificado con límite | Salidas dirigidas: el motor sobre una revisión con dependencia ausente y un fallo inyectado genera un informe válido, parcial, con `no_evaluable` y fallo sin veredicto; pantalla, HTML y JSON conservan estados, motivos y cobertura. La inyección deliberada acredita el tratamiento del fallo, no una frecuencia de fallos espontáneos. |
| EV-01 · Trabajos relacionados | Verificado con límite | El [planteamiento](planteamiento.md) documenta cuatro artículos y dos herramientas o artefactos; se contrastaron metadatos y registros de IEEE Xplore y Wiley/INCOSE y los DOI o URL de los seis. La localización partió de búsqueda web, sin búsqueda avanzada ni revisión sistemática de exhaustividad. |
| EV-02 · Ejemplos por regla | Verificado | Controles del motor y matriz de 15 revisiones con estados favorables, desfavorables y limitados. |
| EV-03 · Referencia previa | Verificado con límite | Corpus y 53 etiquetas sellados antes de la primera ejecución; se declara que Codex fijó las etiquetas sin revisión independiente. |
| EV-04 · Concordancia | Verificado como regresión | Primera evaluación 49/53; tras corregir cuatro discrepancias, mismo corpus 53/53. No es una segunda prueba ciega. |
| EV-05 · Defectos y avisos | Verificado para el corpus | 14 TP, 0 FN y 0 FP en contextos concluyentes predefinidos, con duplicados por defecto de origen agrupados. |
| EV-06 · Repetición y tiempo | Verificado para el corpus | Dos revisiones repetidas y tiempos técnicos documentados; sin comparación con revisión manual. |
| EV-07 · Calidad de explicaciones | Aceptación externa comunicada; registro incompleto | El equipo confirmó el 07/12/2026 que una tercera persona aceptó las tres respuestas reales. El formulario local facilitado sigue sin puntuaciones ni justificaciones por dimensión; no se inventan ni se afirma una evaluación auditable hasta registrar ese detalle. La muestra no permite generalizar a otras reglas o modelos. |

## Uso de esta revisión

La aceptación técnica del motor corresponde al subconjunto y corpus ensayados. Los límites de RF-18, RF-20, RF-21, RF-32 y RNF-03 describen la forma de prueba o el entorno, y no autorizan conclusiones generales sobre todo SysML v2, otros proveedores de IA o instalaciones ajenas. EV-07 conserva una reserva documental: hay aceptación comunicada por el equipo, pero falta el registro por dimensión exigido para auditarla. El [estado de aceptación](aceptacion-implementacion.md) conserva los resultados cuantitativos y las discrepancias originales.
