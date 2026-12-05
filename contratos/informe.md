# Informe JSON de ejecución

El [motor restringido](../motor/README.md) ya genera informes con `procedencia: ejecucion` para los tres modelos de control. Los informes enlazados más abajo en `contratos/ejemplos/` se conservan como fixtures del formato; los informes obtenidos del piloto están en `motor/ejemplos/`.

El [esquema `informe.schema.json`](informe.schema.json) define el documento que la aplicación guarda, presenta y exporta. Desarrolla C-RES, C-SAL y C-REP de [los requisitos](../docs/01-requisitos.md). La versión `1.0.0` identifica **el formato del informe**. La ayuda generada por IA se almacena y presenta como contenido separado; nunca altera los campos deterministas de este documento.

El informe es autocontenido para la interfaz: incluye revisión y manifiesto de origen, copia del perfil efectivo, versiones, contextos de los elementos, resultados, reglas no seleccionadas, hallazgos, diagnósticos de entrada, fallos internos, cobertura y resumen. `versiones.catalogo` y cada `version_regla` deben coincidir con las [fichas publicadas](catalogo-reglas.json). `procedencia: fixture` identifica los ejemplos de diseño; la aplicación usará `procedencia: ejecucion` al producir datos reales.

## Estados que la interfaz debe distinguir

| Registro | Estados y lectura |
| --- | --- |
| `ejecucion.estado` | `finalizada`: el motor terminó; `detenida`: no hubo contenido utilizable y no se emitieron veredictos; `fallida`: ocurrió un fallo interno, aunque se pueden conservar comprobaciones ya terminadas. |
| `cobertura.estado` | `completa`, `parcial` o `sin_contenido` describe la entrada y sus límites. Una ejecución `finalizada` puede tener cobertura `parcial`; un fallo interno puede ocurrir con cobertura `completa`. |
| `resultado.estado` | `cumple`, `incumple`, `no_evaluable`, `no_aplicable`. Cada resultado identifica regla, versión y contexto. `no_evaluable` lleva motivo y bloqueo de cobertura; `no_aplicable` lleva la condición por la que no hay obligación. |
| `reglas_no_seleccionadas` | Lista de reglas desactivadas en la copia del perfil. No se convierte en resultados favorables ni cuenta entre los cuatro estados. |
| `fallos` | Errores internos por etapa, regla y contexto cuando se conocen. Una comprobación interrumpida por fallo no recibe resultado. Los diagnósticos del modelo figuran en `diagnosticos_entrada`. |

E03 comprueba cada rol de una relación. Cuando faltan las referencias de dos roles, ambos resultados pueden compartir el contexto de la relación; `evidencia.valores.rol` los distingue para validar y comparar comprobaciones.

Cada `incumple` genera al menos un hallazgo con severidad correspondiente a la ficha de la regla; cada `no_evaluable` genera un hallazgo **informativo**. El hallazgo conserva categoría, mensaje, condiciones de aplicación, posición disponible, evidencia y vínculo a su resultado o al diagnóstico de entrada. `defecto_origen_id` permite reconocer un mismo defecto observado por varias reglas, por ejemplo una referencia común a E01 y E05. Un resultado `cumple` o `no_aplicable` sigue consultable aunque no genere hallazgo.

La evidencia referencia IDs del modelo adaptado para elementos, relaciones, referencias, búsquedas y diagnósticos; `parametros` conserva la política aplicada y `valores` los datos usados, como un recuento. La cobertura de cada resultado indica si esos datos bastaron. La cobertura general conserva archivos presentes o ausentes, búsquedas y bloqueos, fragmentos fuera de alcance y límites comunicables. El resumen cuenta **comprobaciones**, hallazgos, fallos y reglas no seleccionadas por separado, con desglose por regla.

`contextos` permite navegar desde un resultado hasta tipo, nombre, relaciones y fuente. `id_local` identifica el objeto solo dentro de la revisión. `id_persistente` se utiliza únicamente cuando exista de verdad; de lo contrario queda `null`. Un nombre cualificado sirve para comparar revisiones solo si no es ambiguo, conforme a C-COMP. Archivo o posición ausentes quedan `null`.

## Ejemplos

Los tres ejemplos utilizan el [perfil de informe](ejemplos/perfil-informe.json) y los modelos contractuales de `ejemplos/atribucion-*`. Son **fixtures**, no ejecuciones del motor completo:

| Ejemplo | Resultados | Hallazgos, diagnósticos y fallos |
| --- | --- | --- |
| [`informe-completo.json`](ejemplos/atribucion-completa/informe-completo.json) | T02 sobre `autonomia` cumple; T02 sobre `pendienteVerificacion` incumple; P01 cumple; P02 no aplica. | Un hallazgo de trazabilidad. Sin diagnósticos ni fallos. |
| [`informe-parcial.json`](ejemplos/atribucion-parcial/informe-parcial.json) | P01 cumple y P02 no aplica; las dos comprobaciones T02 son no evaluables porque puede faltar un vínculo en `verificacion.sysml`. | Dos hallazgos informativos y un diagnóstico de entrada por archivo ausente; ningún fallo interno. |
| [`informe-fallido.json`](ejemplos/atribucion-completa/informe-fallido.json) | Conserva T02 sobre `autonomia`, P01 y P02; **no** asigna estado a T02 sobre `pendienteVerificacion`. | Un fallo interno de motor para ese contexto, separado de los resultados; lista de hallazgos vacía. |

El [informe detenido](ejemplos/sin-contenido/informe-detenido.json) representa una entrada sin elementos utilizables: `ejecucion.estado: detenida`, `cobertura.estado: sin_contenido`, diagnóstico de entrada disponible y listas de resultados, hallazgos y fallos internos vacías. Su [modelo adaptado](ejemplos/sin-contenido/modelo-adaptado.json) conserva el fragmento no interpretable sin inventar elementos. Es un fixture de contrato, no una extracción atribuida al piloto. La aplicación no debe interpretar una lista de hallazgos vacía como cumplimiento.

Los ejemplos y sus referencias a manifiesto, perfil, modelo, diagnósticos y resumen se comprueban con:

```powershell
node contratos/validar.mjs ejemplos
node contratos/validar.mjs informe contratos/ejemplos/atribucion-parcial/informe-parcial.json
```

## Repetición y comparación

Para dos ejecuciones con los mismos archivos, dependencias, perfil y versiones se excluyen `ejecucion.id`, `inicio_utc` y `fin_utc`. Los IDs creados solo para la presentación (`contextos.id`, `resultados.id`, `hallazgos.id` y `fallos.id`) se sustituyen por claves de origen: regla y versión, elemento o referencia de la revisión y contexto de aplicación. Los IDs de evidencia se sustituyen por su objeto de origen del modelo adaptado. Los mapas se comparan sin el orden de sus claves; **todas las listas de este formato representan conjuntos** y se ordenan por identidad antes de comparar. No hay secuencias con orden semántico en este esquema. Si se añade una secuencia ordenada, deberá declararse en una revisión del esquema.

La comparación incluye estados, motivos, parámetros, valores de evidencia, cobertura, reglas no seleccionadas y fallos, además de las versiones y la revisión. La salida de IA y el tiempo empleado no intervienen. Si cambia un parámetro, regla, catálogo, analizador, adaptador o motor, las ejecuciones ya no son una repetición bajo las mismas condiciones; B podrá mostrarlas como ejecuciones distintas, pero no atribuir un cambio de hallazgo a una reparación sin aplicar C-COMP.
