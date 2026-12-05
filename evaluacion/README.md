# Corpus reservado del dron

Este conjunto se preparó **antes de ejecutar la versión final del motor** sobre él. Contiene 15 revisiones de un dron de cuatro archivos (`flota.sysml`, `objetivos.sysml`, `ensayos.sysml` y `modulos.sysml`), con variaciones dirigidas y 53 [etiquetas](etiquetas.json) por regla y contexto. La sintaxis utiliza el subconjunto declarado de SysML 2.1 Beta 2 / KerML 1.1 Beta 2. No es una copia de los modelos de desarrollo: usa paquetes, elementos, políticas y combinaciones de defectos propios. El etiquetado técnico fue realizado por **Codex**; no hubo revisión independiente. Esa limitación debe constar en la evaluación final.

Los datos esperados se fijan en `etiquetas.json`: estado, contexto textual, dato observable, justificación, motivo de no evaluación/no aplicación y `defecto_origen_id` cuando existe. [`sellado.json`](sellado.json) conserva SHA-256 de las etiquetas y de cada `revision.json` y `perfil.json`; cada manifiesto conserva a su vez la huella de los bytes de sus `.sysml`. Si la implementación discrepa de una etiqueta, se registra la discrepancia: no se altera el corpus sellado para hacerla desaparecer.

```powershell
node evaluacion/verificar-corpus.mjs
```

El verificador comprueba fuentes reproducibles, hashes, manifiestos, perfiles, unicidad de IDs, motivos y cobertura de estados. `crear-revisiones.mjs` solo verifica por defecto; `--crear` fue utilizado una vez para preparar las fuentes. `verificar-corpus.mjs --sellar` solo funciona si aún no existe `sellado.json`.

## Primer contraste de la implementación

La primera ejecución reservada sobre `d3a61e9` está en [`resultados/aceptacion-2026-12-05/`](resultados/aceptacion-2026-12-05/). Conserva los 15 modelos e informes producidos por la aplicación, la correspondencia por contexto, el contraste de etiquetas y un informe breve. Coinciden 49/53 etiquetas; las cuatro discrepancias permanecen documentadas y el criterio EV-04 no queda superado. Dos revisiones se repitieron con estados y evidencias idénticos. Las etiquetas y el sellado no se modificaron.

Para repetir en un directorio nuevo, desde la raíz:

```powershell
node evaluacion/ejecutar-corpus.mjs <jar-piloto> <sysml.library> <directorio-nuevo>
node evaluacion/contrastar-corpus.mjs <directorio-con-correspondencias>
```

`contrastar-corpus.mjs` requiere una `correspondencias.json` explícita para atribuir cada etiqueta a un resultado o a la ausencia de contexto. Esa correspondencia se fija por regla, archivo, nombre, rol y texto escrito; no debe escogerse por el estado observado. [`resultados/aceptacion-2026-12-05/correspondencias.json`](resultados/aceptacion-2026-12-05/correspondencias.json) documenta la primera atribución. Los recuentos se limitan a contextos etiquetados; no estiman rendimiento general.

## Matriz de etiquetas

| Regla | Cumple | Incumple | No evaluable | No aplicable / fuera de política |
|---|---|---|---|---|
| E01 | `base`: Rotor | `requisito_roto`, `tipo_invalido` | `modulos_ausentes` | Sin contexto E01 para tipos implícitos; no se inventa resultado |
| E02 | `base`: bus | `conexion_vacia` | `conexion_sintaxis` | Una declaración sin relación interpretable no crea resultado E02 |
| E03 | `base`: destino sensor | `conexion_categoria` | `conexion_sin_resolver` | `conexion_vacia`: extremo ausente |
| E04 | `base`: rotor único | `componente_duplicado` | `atributo_sintaxis` | `base`: paquete raíz Flota |
| E05 | `base`: tipo Rotor | `tipo_invalido` | `modulos_ausentes` | `base`: reserva sin tipo escrito |
| T01 | `base`: estabilidad | `base`: aterrizaje | `flota_ausente` | `base`: alcance |
| T02 | `base`: estabilidad | `base`: alcance | `verificacion_rota` | `base`: aterrizaje |
| T03 | `base`: pruebaEstabilidad | `base`: pruebaSinObjetivo | `verificacion_rota` | `base`: pruebaAterrizaje |
| P01 | `base`: Carga | `base`: Vehiculo | `atributo_sintaxis` | `base`: Modulos::Rotor |
| P02 | `base`: rotor | `base`: reserva | `conexion_sin_resolver` | `base`: camara |

La tabla nombra una etiqueta representativa por estado; `etiquetas.json` contiene también controles independientes y correlación de defectos. Las variantes `sin_satisfaccion`, `sin_conexion`, `definicion_ambigua` y `conexion_sintaxis` permiten aislar más causas. Los casos con archivo esperado ausente conservan ese archivo en el manifiesto con estado `ausente` y sin fichero físico. El [protocolo](protocolo.md) define cómo contrastar estas etiquetas con la aplicación final y contar discrepancias.
