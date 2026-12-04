# Frontera de ejecución local

Este contrato fija la llamada que utilizará la aplicación y la respuesta que recibirá. La implementación actual de [`motor/`](../motor/) ofrece comandos separados de extracción e informe; el lanzador único descrito aquí es la interfaz que se conectará durante la integración. Los [ejemplos de solicitud y respuesta](ejemplos/) permiten desarrollar esa conexión antes de disponer del lanzador. La aplicación no debe interpretar texto de `stderr` como resultado de regla.

## Llamada

```text
node motor/ejecutar.mjs --solicitud <solicitud.json> --jar <piloto.jar> --biblioteca <sysml.library>
```

El proceso recibe **una solicitud por invocación**. `--jar` y `--biblioteca` son rutas de la instalación local elegida, cuya versión y huellas se verifican antes del análisis. La solicitud cumple [`solicitud-analisis.schema.json`](solicitud-analisis.schema.json): `revision_dir` contiene `revision.json` y los `.sysml`; `perfil` apunta al perfil JSON; `salida_dir` designa un directorio nuevo para los artefactos; `id_solicitud` permite emparejar la respuesta. Las tres rutas de la solicitud se resuelven desde el directorio que contiene `solicitud.json`, tanto si son relativas como absolutas. El lanzador rechaza una salida que sobrescribiría artefactos existentes. La aplicación conserva por ejecución una copia inmutable del perfil validado y de los archivos declarados.

Antes de invocar el piloto se validan solicitud, manifiesto, archivos, huellas y perfil. Una revisión **parcial declarada** es válida: un archivo `ausente` puede dar lugar a resultados `no_evaluable`. Una revisión con una huella falsa o un perfil fuera de dominio se **rechaza** y no crea veredictos. Si el analizador entrega un modelo sin elementos utilizables, se crea un informe `detenida` con cobertura `sin_contenido`, diagnósticos y cero resultados; no se presenta como fallo interno.

## Respuesta y errores

El proceso escribe en `stdout` **una única línea JSON** conforme a [`respuesta-analisis.schema.json`](respuesta-analisis.schema.json). Los registros técnicos van a `stderr` y no forman parte del contrato. La respuesta nunca incluye texto del modelo ni rutas absolutas: `artefactos` contiene los nombres fijos `modelo-adaptado.json` e `informe.json` dentro de `salida_dir`. El informe se valida con [`informe.schema.json`](informe.schema.json) antes de devolverlo.

| Salida del proceso | `estado` | Significado para la aplicación |
| --- | --- | --- |
| Código `0` | `informe` | Existen y validan ambos artefactos. `ejecucion_estado` toma `finalizada`, `detenida` o `fallida` del informe. Una ejecución `fallida` puede conservar resultados ya terminados; las comprobaciones interrumpidas figuran en `fallos`. |
| Código `2` | `rechazada` | Solicitud, revisión o perfil inválidos. `ejecucion_estado` y `artefactos` son `null`; `error` identifica la etapa `entrada` y el código estable. |
| Código `3` | `fallida` | Fallo de instalación, adaptador o motor sin informe válido. `ejecucion_estado` y `artefactos` son `null`; `error` identifica etapa y código estable. |

Los códigos estables son `SOLICITUD_INVALIDA`, `REVISION_INVALIDA` y `PERFIL_INVALIDO` para la etapa `entrada`; `INSTALACION_INVALIDA` y `ANALISIS_FALLIDO` para `adaptador`; `MOTOR_FALLIDO` e `INFORME_INVALIDO` para `motor`. `mensaje` explica el caso y puede cambiar; la aplicación decide por código y etapa. Un proceso que termine sin respuesta JSON válida o con una combinación de código y `estado` incoherente se trata como `ANALISIS_FALLIDO` local y se registra sin inventar informe. Un diagnóstico del modelo va en `diagnosticos_entrada` del informe, incluso cuando hay resultados `no_evaluable`.

Los ejemplos son [`solicitud-analisis.json`](ejemplos/solicitud-analisis.json), [`solicitud-perfil-invalido.json`](ejemplos/solicitud-perfil-invalido.json), [`respuesta-finalizada.json`](ejemplos/respuesta-finalizada.json), [`respuesta-detenida.json`](ejemplos/respuesta-detenida.json), [`respuesta-rechazada.json`](ejemplos/respuesta-rechazada.json), [`respuesta-fallida.json`](ejemplos/respuesta-fallida.json) y [`respuesta-informe-fallido.json`](ejemplos/respuesta-informe-fallido.json). `respuesta-detenida` corresponde a la forma de [`informe-detenido.json`](ejemplos/sin-contenido/informe-detenido.json); los IDs de solicitud de los ejemplos son ilustrativos. Se validan con `node contratos/validar.mjs ejemplos`.
