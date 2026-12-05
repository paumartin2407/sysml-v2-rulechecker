# Contraste del corpus reservado

Implementación evaluada: `d3a61e900bb495daafea48531340060dadb73758`. Corpus sellado antes de la ejecución: 2026-12-05.
Etiquetas: Codex (propuesta técnica previa a la ejecución final); revisión independiente: no.

Las 15 revisiones produjeron informes; 0 fallos internos.
49/53 etiquetas coinciden en estado; 4 discrepan.
El criterio EV-04 exige coincidencia de todas las etiquetas obligatorias: **la aceptación técnica no queda acreditada para esta batería**.
La correspondencia se fijó por regla, archivo, nombre, rol y texto escrito. No se usó el estado observado para elegir el resultado.

| Regla | Etiquetas | Coinciden | Discrepan |
| --- | ---: | ---: | ---: |
| E01 | 5 | 4 | 1 |
| E02 | 4 | 4 | 0 |
| E03 | 5 | 4 | 1 |
| E04 | 5 | 5 | 0 |
| E05 | 4 | 4 | 0 |
| T01 | 6 | 6 | 0 |
| T02 | 6 | 6 | 0 |
| T03 | 4 | 4 | 0 |
| P01 | 7 | 6 | 1 |
| P02 | 7 | 6 | 1 |

## Discrepancias

- **conexion-sintaxis-e03 (E03)**: esperado `no_evaluable`; observado `sin_contexto`. Contexto: flota.sysml:connection bus, rol destino. No se extrajo el rol destino esperado. E03 emitió no_evaluable para el rol origen de la misma conexión, pero no un resultado atribuible al destino. Resultado: `ninguno`; motivo: `sin resultado`.
- **verificacion-rota-e01 (E01)**: esperado `incumple`; observado `no_evaluable`. Contexto: ensayos.sysml:verify requisitoFantasma.  Resultado: `res:E01:ref:ensayos.sysml#RequirementVerificationMembership@166:requisito`; motivo: `enlace_indeterminado`.
- **definicion-ambigua-p01 (P01)**: esperado `no_evaluable`; observado `incumple`. Contexto: política Flota::Vehiculo. Se empareja la definición inicial por archivo y nombre escrito; no existe un contexto de política ambiguo, y se emitió un incumple concluyente. Resultado: `res:P01:e:flota.sysml#PartDefinition@87`; motivo: `atributo_ausente`.
- **definicion-ambigua-p02 (P02)**: esperado `no_evaluable`; observado `cumple`. Contexto: política Flota::Vehiculo. Se empareja el componente rotor de la primera definición; no existe un contexto de política ambiguo y se emitieron resultados concluyentes para sus componentes. Resultado: `res:P02:e:flota.sysml#PartUsage@146`; motivo: `sin resultado`.

## Recuento de defectos etiquetados

Defectos distintos: 14; TP 13, FN 1, FP 0 en contextos etiquetados concluyentes.
Sensibilidad observada: 92.9 %. Proporción de avisos falsos: 0.0 %.
E01 y E05 pueden señalar la misma referencia; el recuento agrupa por `defecto_origen_id` de la referencia. Los avisos fuera de los contextos etiquetados no entran en estos cocientes.
FP 0 en este denominador no elimina las discrepancias con veredictos concluyentes ante contextos esperados como `no_evaluable`; se informan arriba por separado.

## Tiempo técnico y límites

Tiempo total de análisis: 234299 ms; media 15620 ms por revisión (mínimo 15404, máximo 15906). Equipo: AMD Ryzen AI 7 350 w/ Radeon 860M              , 31 GiB, Node v24.12.0, openjdk version "21.0.13" 2026-10-20 LTS.
Estos datos no estiman ahorro frente a revisión manual. Las etiquetas fueron fijadas por Codex sin revisión independiente. Las discrepancias permanecen en la referencia; no se han usado para ajustar el motor y volver a declarar esta batería ciega.
Las explicaciones de un proveedor real y su revisión humana EV-07 quedan pendientes; la integración de IA se verificó con respuestas controladas y sin clave real.

Los JSON de cada caso, la [comparación completa](comparacion.json) y el [manifiesto de ejecuciones](ejecuciones.json) permiten revisar motivos, evidencia y cobertura.

## Reproducibilidad

2 revisiones repetidas con las mismas entradas y versiones: base, modulos_ausentes. Modelo adaptado, estados, hallazgos, evidencia, diagnósticos y cobertura idénticos. Se excluyeron los IDs de ejecución y tiempos. Véase [reproducibilidad.json](reproducibilidad.json).
