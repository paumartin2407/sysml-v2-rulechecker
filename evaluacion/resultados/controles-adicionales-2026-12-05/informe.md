# Controles adicionales tras las correcciones

Los cuatro modelos y seis estados esperados quedaron fijados en `5f9bc13`, antes de esta ejecución. [`sellado.json`](../../controles-adicionales-2026-12-05/sellado.json) conserva las huellas de archivos, perfiles y etiquetas. Los casos cambian nombres y posiciones de los modelos que habían revelado las discrepancias; fueron diseñados conociendo esos fallos y **no son una batería ciega independiente**.

| Caso | Resultado esperado y observado |
| --- | --- |
| `verify requisitoInexistente` desplazado | E01 `incumple`; diagnóstico de enlace y ausencia visible acreditada |
| `connection red connect rotor to ;` desplazada | E03 destino `no_evaluable`; seis bloqueos de cobertura |
| Dos definiciones `Plataforma` en `Flota` | P01 y P02 `no_evaluable`; ambigüedad atribuida a la política |
| Una sola definición `Plataforma` | P01 `incumple` por atributo ausente; P02 `cumple` para `rotor` |

**6/6** estados coincidieron; los tres `no_evaluable` llevan bloqueos. Los cuatro informes y modelos adaptados se conservan junto a la [comparación completa](comparacion.json). Estas variantes muestran que los resultados no dependen de los nombres `Vehiculo` o `bus` ni de sus desplazamientos originales. Su origen posterior a las correcciones limita la conclusión a robustez técnica, sin sustituir una revisión independiente del etiquetado.
