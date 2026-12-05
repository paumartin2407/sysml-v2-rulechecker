# Protocolo de aceptación con corpus reservado

## Referencia y ejecución

Las etiquetas de [`etiquetas.json`](etiquetas.json) fueron fijadas por Codex el 05/12/2026, sin revisión independiente. Las huellas de [`sellado.json`](sellado.json) impiden cambiar silenciosamente fuentes, perfiles o etiquetas después de observar el resultado. Una persona del equipo podrá revisar el etiquetado, pero registrará su nombre, fecha y correcciones como una nueva versión de referencia; la primera queda conservada. No se utilizarán estos casos para ajustar reglas y después declararlos prueba ciega de esa misma versión.

Antes de ejecutar, registrar commit del motor y la aplicación, versiones de Node/JDK/analizador, SHA-256 de JAR y bibliotecas, sistema operativo y navegador. Ejecutar `node evaluacion/verificar-corpus.mjs`; si falla, detener la evaluación. Analizar cada revisión con su propio `perfil.json` mediante la aplicación local. Conservar respuesta, `modelo-adaptado.json`, `informe.json`, HTML, fecha y tiempo técnico de cada ejecución. El caso ausente sigue siendo revisión parcial válida; no se crea un fichero sustituto.

## Correspondencia y discrepancias (EV-02 a EV-05)

Para cada etiqueta, buscar la comprobación por regla y versión, archivo, tipo, nombre cualificado y rol o texto escrito indicado. Usar la posición solo para distinguir ocurrencias dentro de **la misma revisión**; no emparejar revisiones por ID basado en desplazamiento. Si el analizador no entrega el contexto señalado, registrar `sin_contexto` con diagnóstico de entrada, no fabricar un estado. Si hay varias correspondencias posibles, registrar `atribucion_indeterminada`. Para `componente_duplicado` y `definicion_ambigua`, registrar ambas ocurrencias y su propietario.

Contrastar estado, motivo, evidencia citada, cobertura y diagnóstico pertinente. Un `no_evaluable` esperado debe tener bloqueo y no cuenta como incumplimiento; un `no_aplicable` no prueba cumplimiento. Un fallo interno va en `fallos` y se cuenta aparte de los cuatro estados. Una diferencia se registra con los dos valores, artefactos y explicación provisional, sin modificar la etiqueta. Los controles de error independiente deben conservar el resultado del ámbito no afectado.

Un hallazgo `incumple` se empareja con un defecto etiquetado cuando coincide la regla, el contexto y el `defecto_origen_id` previsto. Si E01 y E05 detectan la misma referencia de tipo, se conservan ambos resultados de regla pero se cuenta **un solo defecto de origen** en el recuento de defectos distintos. Los avisos duplicados sobre un defecto se informan aparte. Un hallazgo sin defecto conocido es aviso sin defecto; un defecto etiquetado sin hallazgo correcto es defecto omitido, incluso si la aplicación produjo un fallo interno o `no_evaluable` cuando la etiqueta exigía un resultado concluyente.

Publicar recuentos de verdaderos positivos (TP), defectos omitidos (FN) y avisos sin defecto (FP) sobre el subconjunto etiquetado y evaluable. Sensibilidad observada = `TP/(TP+FN)`; proporción de avisos falsos = `FP/(TP+FP)`. Si el denominador es cero, escribir «no definida». Informar por separado los casos esperados `no_evaluable`, los que el motor dejó inesperadamente sin evaluar, los fallos internos, reglas desactivadas y contextos sin correspondencia. Estos cocientes describen **este corpus**, no rendimiento general ni tiempo ahorrado frente a revisión manual.

## Repetición, presentación y explicaciones (EV-06 y EV-07)

Repetir al menos una revisión completa y una parcial con idénticos archivos, bibliotecas, versiones y perfil. Comparar estados y evidencias deterministas según C-REP, omitiendo IDs de ejecución y tiempos. Registrar tiempos como datos técnicos con equipo, tamaño del modelo y número de repeticiones; no extrapolar desde una sola medición. Comparar pantalla, HTML y JSON de una ejecución completa, una parcial y una fallida: estados, motivos, fallos y cobertura deben coincidir.

Si se habilita IA, evaluar sus explicaciones aparte del motor: qué detectó, qué evidencia cita, por qué puede importar, qué información o acción propone, referencias a elementos realmente identificados y distinción entre hecho, hipótesis y propuesta. Registrar errores o información insuficiente sin convertir texto generado en veredicto. Si no se dispone de IA o de revisión humana independiente, declarar esa parte pendiente y no atribuirle una calidad medida.
