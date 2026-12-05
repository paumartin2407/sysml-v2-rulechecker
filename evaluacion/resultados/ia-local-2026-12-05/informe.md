# Prueba de ayuda con modelo local

El 05/12/2026 se ejecutó Ollama 0.40.21 en `127.0.0.1:11434`, sin clave API, en una RTX 5070 Laptop con 8151 MiB de VRAM. Los pesos proceden de `qwen3.5:9b-q4_K_M`; el script [`preparar-qwen-local.ps1`](../../../aplicacion/preparar-qwen-local.ps1) crea `qwen3.5:9b-text-q4` a partir de su GGUF de texto, sin el proyector de imagen. El modelo original publica la [licencia Apache 2.0](https://ollama.com/library/qwen3.5:9b-q4_K_M). En la ejecución, Ollama informó `size = size_vram = 5 346 185 707` bytes y contexto de 4096 tokens.

## Despliegue y llamada HTTP

El paquete multimodal 9B cargó solo parte en VRAM (`size_vram = 5 458 456 739` de `6 242 414 097` bytes) y la primera petición agotó el límite de 180 segundos; el [fallo](multimodal-9b-fallo.json) conserva duración y modelo. El 4B Q4 cabía completo y respondió, pero su [primera explicación](comparativa-4b.json) usó referencias no contrastadas y sugirió una relación genérica en lugar del `verify` exigido. Después se ajustaron las instrucciones, por lo que esa comparación no aísla el efecto del tamaño del modelo. La variante 9B de texto cabía completa y fue la seleccionada para esta prueba local. Esto describe este equipo y no garantiza el mismo tiempo en otro.

La [prueba HTTP](http-con-fallo.json) analizó el dron mediante la aplicación, pidió ayuda para un hallazgo T02 y recibió dos entradas en 5448 ms. Después dirigió otra solicitud a un servicio no disponible: devolvió HTTP 503 con `IA_NO_DISPONIBLE`. Las huellas del informe determinista antes de la ayuda, después de la ayuda y después del fallo son iguales. La interfaz ya separaba categorías y mostraba el fallo en su prueba de navegador con respuestas controladas.

También se ejecutó `aplicacion/comprobar-navegador.mjs` con `SYSML_PRUEBA_IA_REAL=1`, Edge sin ventana visible y `qwen3.5:9b-text-q4`. La pantalla mostró la ayuda real del modelo local para un hallazgo del dron y los apartados de hechos contrastados, hipótesis y propuesta. La prueba comprobó la igualdad del informe guardado antes y después de pedir ayuda; después abrió una revisión parcial, comparó las dos ejecuciones, contrastó HTML y JSON y mostró una ejecución fallida sin veredicto. El recorrido con IA simulada se repitió y también pasó. Esta comprobación cubre la presentación de una respuesta real, pero no constituye una evaluación independiente de su calidad.

## Revisión de tres explicaciones reales

Las [respuestas y contextos enviados](muestras/) corresponden a E01 con `verify` roto, T02 con vínculo ausente y T02 con dependencia ausente. El contexto incluye hallazgo, regla, evidencia, cobertura y objetos de la revisión guardada. Las referencias cualificadas presentes en el texto se cruzaron con el modelo guardado; las citas a `Objetivos::alcance` identificaron un único elemento. El nombre escrito `requisitoFantasma` no se convirtió en elemento contrastado.

| Hallazgo | Fidelidad | Claridad | Utilidad aparente | Justificación |
| --- | --- | --- | --- | --- |
| E01, `verify requisitoFantasma` | Satisface | Satisface | Satisface | Describe la imposibilidad de atribuir el caso al requisito pretendido y propone revisar el nombre o la importación; no propone añadir otro vínculo. |
| T02, vínculo ausente | Satisface | Satisface | Satisface | Explica la brecha de trazabilidad formal sin inferir el resultado de una prueba física; propone examinar casos existentes y declarar `verify` si corresponde. |
| T02, `modulos.sysml` ausente | Satisface | Satisface | Satisface | Mantiene la conclusión indeterminada, pide el archivo original o corregir el inventario y repetir el análisis; no aconseja crear un archivo vacío. |

En los tres casos se identifican el problema y la evidencia del informe, se expone por qué puede importar como hipótesis y se propone un paso comprobable. Las categorías generadas son `hipotesis` y `propuesta`; los hechos del informe se presentan por separado. En una revisión inicial, el 4B sugirió un vínculo genérico y una respuesta intermedia del 9B sugirió generar el archivo ausente. Se ajustaron las instrucciones y se repitieron los casos; la tabla valora solo las respuestas guardadas en `muestras/`.

La revisión la hizo Codex, el mismo agente que ajustó las instrucciones. Es una valoración técnica provisional de tres respuestas, no una revisión humana independiente ni una medida general de calidad. La ayuda sigue siendo opcional y no participa en los veredictos de las diez reglas.
