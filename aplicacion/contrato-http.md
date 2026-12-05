# Frontera HTTP de la aplicación local

El servidor escucha solo en `127.0.0.1`. [`rutas.mjs`](rutas.mjs) centraliza los nombres de ruta, valida los UUID de ejecución y reconoce método, identificador y parámetros. Los clientes usan esas rutas; el motor se invoca exclusivamente mediante [`contratos/invocacion-local.md`](../contratos/invocacion-local.md). Los estados y la evidencia del informe se conservan sin reinterpretarlos.

| Método y ruta | Respuesta | Estado en esta rama base |
|---|---|---|
| `GET /`, `GET /app.js` | Formulario y script de entrada | Operativa |
| `POST /api/analisis` | `{id_ejecucion, url, respuesta}`; cuerpo con `archivos`, `archivos_ausentes`, `dependencias`, `ambito_declarado_completo` y `perfil` | Operativa; persiste revisión y perfil por ejecución |
| `GET /api/perfil` | Perfil JSON inicial válido | Operativa; la edición persistente queda pendiente |
| `PUT /api/perfil` | Perfil validado y guardado, o error 400 sin perder el último válido | Reservada |
| `GET /api/ejecuciones` | `{ejecuciones: ficha[]}`, ordenadas por `id_ejecucion` | Operativa |
| `GET /api/ejecuciones/:id` | `{id_ejecucion, respuesta, modelo, informe, perfil, revision}`; modelo e informe son `null` si no existen | Operativa |
| `GET /api/ejecuciones/:id/fuente?archivo=<ruta>` | Texto del archivo presente en la revisión guardada; 404 si está ausente | Reservada |
| `GET /ejecuciones/:id` | Página de la ejecución guardada | Operativa |
| `GET /ejecuciones/:id/informe.json`, `GET /ejecuciones/:id/modelo-adaptado.json` | Artefacto original; 404 si no existe | Operativas |
| `GET /ejecuciones/:id/informe.html` | HTML generado desde el mismo informe guardado que alimenta la página | Reservada |
| `GET /api/comparacion?anterior=<id>&actual=<id>` | Comparación de dos ejecuciones guardadas conforme a C-COMP | Reservada |
| `GET /resultados.js` | Script de filtros y navegación de resultados | Reservada |

Las rutas reservadas responden **501** con `codigo: PENDIENTE_IMPLEMENTACION` hasta que se incorpore su servicio. Los parámetros de comparación o de fuente ausentes o mal formados responden **400**; un ID inexistente responde **404**. Una respuesta del motor con código 0 y `ejecucion_estado: fallida` sigue siendo un informe consultable, con sus resultados y `fallos`. Una respuesta sin informe válido conserva su error de proceso y no crea veredictos.

## Funciones compartidas y propiedad de archivos

- [`plantilla.mjs`](plantilla.mjs) contiene escape HTML, estructura de página y formato común. La vista del formulario está en [`vistas-inicio.mjs`](vistas-inicio.mjs); la de resultados, en [`vistas-resultado.mjs`](vistas-resultado.mjs). [`vistas.mjs`](vistas.mjs) mantiene las dos exportaciones existentes. Así, formulario y resultados pueden evolucionar en ramas separadas.
- [`datos-ejecucion.mjs`](datos-ejecucion.mjs) exporta `fichaEjecucion(id, respuesta, informe, perfil)` y `detalleEjecucion(id, respuesta, modelo, informe, perfil, revision)`. Ambas son proyecciones puras de copias ya guardadas; ninguna calcula veredictos ni modifica la revisión.
- El módulo de comparación implementará `compararEjecuciones(anterior, actual)`, con cada argumento `{id_ejecucion, modelo, informe}`. Devolverá `{anterior_id, actual_id, correspondencias, avisos}`. Cada correspondencia identifica los hallazgos de origen y destino, su clase `persistente`, `resuelto`, `nuevo` o `indeterminada` y su motivo. `resuelto` requiere una comprobación concluyente del contexto correspondiente; un aviso ausente por cobertura insuficiente no basta.
- El módulo de exportación implementará `renderInformeHtml({id_ejecucion, modelo, informe})` y devolverá una cadena HTML completa. Recibe el informe validado y guardado; no invoca el analizador ni altera estados, motivos o cobertura.

Las firmas de comparación y exportación son la interfaz de integración acordada para los módulos que faltan. La ruta HTTP solo las llamará después de cargar y verificar las dos ejecuciones o el informe solicitado. Los casos de referencia y estados siguen los contratos [`informe.md`](../contratos/informe.md) y [`01-requisitos.md`](../docs/01-requisitos.md).
