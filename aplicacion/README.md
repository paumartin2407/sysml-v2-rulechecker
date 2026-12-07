# Aplicación local

Las [rutas HTTP y funciones compartidas](contrato-http.md) conectan revisiones, resultados, comparación y exportación.

La aplicación abre un formulario en el navegador para cargar archivos `.sysml`, declarar archivos esperados ausentes y dependencias, e introducir el perfil JSON. El servidor calcula las huellas SHA-256, crea `revision.json`, conserva el perfil y genera `solicitud.json`. Después invoca una sola vez [`motor/ejecutar.mjs`](../motor/ejecutar.mjs), valida la respuesta y los artefactos, y muestra resultados, cobertura y diagnósticos. Un rechazo de entrada y un fallo interno tienen páginas distintas y nunca se convierten en veredictos del modelo.

Requiere Node.js y JDK 21. El [manual del motor](../motor/README.md) describe la distribución fijada del piloto. Desde la raíz del repositorio:

```powershell
.\aplicacion\iniciar-local.ps1
```

El script descarga y comprueba el paquete oficial 2026-08 si falta, calcula las rutas del JAR y de `sysml.library` y las pasa al servidor. Puede usarse `-Paquete <carpeta-extraída>` para una copia existente o invocar `node aplicacion/servidor.mjs --jar <jar-piloto> --biblioteca <sysml.library>` de forma manual. Las dependencias externas no se guardan en este repositorio.

El proceso imprime la URL local, por defecto `http://127.0.0.1:8765`. Escucha solo en el equipo. Las ejecuciones se guardan en `~/.sysml-v2-rulechecker/ejecuciones`; `--datos <directorio>` permite elegir otra ubicación y `--puerto 0` solicita un puerto libre. Cada ejecución conserva los archivos aportados, el manifiesto generado, el perfil, la solicitud, la respuesta y, cuando existen, los JSON del modelo y del informe. El formulario lista las ejecuciones anteriores y permite volver a abrirlas incluso después de reiniciar el servidor.

El selector admite archivos sueltos o una carpeta. Las rutas que escriba en “archivos esperados ausentes” deben ser relativas y acabar en `.sysml`. Las dependencias se introducen como el arreglo JSON definido en [`contratos/revision.schema.json`](../contratos/revision.schema.json). El perfil único se edita conforme a [`contratos/perfil.schema.json`](../contratos/perfil.schema.json) y se guarda en `perfil-actual.json` dentro de `--datos`; un valor inválido no sustituye al último válido. Analizar guarda el perfil antes de enviar la revisión. Cada ejecución conserva una copia independiente: cambiar el perfil actual no altera informes anteriores. El ejemplo inicial activa E01; las diez reglas ya están implementadas en el motor y pueden activarse en el perfil.

`GET /api/ejecuciones/:id/fuente?archivo=<ruta>` permite consultar únicamente un `.sysml` presente en el manifiesto de esa ejecución. Un archivo declarado ausente devuelve 404. La comprobación de cambio de revisión en el navegador usa la identidad de archivos de `motor/adaptar.mjs`, calculada a partir de rutas, estados y hashes; esa identidad no incluye la lista de dependencias.

La vista de resultados distingue `cumple`, `incumple`, `no_evaluable` y `fallida`, además de reglas no seleccionadas, diagnósticos, cobertura y fallos internos. Permite combinar filtros y abrir la fuente cuando hay posición. Desde una ejecución con informe se puede comparar con otra guardada y descargar los formatos JSON y HTML. La comparación conserva estados y motivos; ante cobertura insuficiente no declara que un hallazgo se haya resuelto.

Cada hallazgo ofrece explicación y sugerencia de revisión bajo demanda. El servidor toma el contexto de la revisión guardada y usa OpenAI o un Ollama local con salida JSON estructurada; no acepta texto libre del navegador como evidencia. La aplicación presenta los hechos del informe por separado del contenido generado y comprueba IDs y nombres cualificados exactos antes de marcar una referencia como contrastada. Para OpenAI, defina `OPENAI_API_KEY` en el entorno del servidor. Para Ollama, prepare el modelo según el [manual](../docs/manual-usuario.md) y defina `SYSML_IA_PROVEEDOR=ollama`. El servidor no guarda la clave ni altera el informe al usar IA. La petición envía al proveedor configurado el hallazgo, la regla, su evidencia, cobertura, configuración y los objetos relacionados del modelo adaptado; el formulario avisa antes de solicitarla. Si el servicio falla, las reglas y los informes siguen funcionando.

En modo OpenAI y para pruebas controladas, `SYSML_IA_ENDPOINT` puede apuntar a un servicio compatible con Responses; se exige HTTPS, salvo `localhost` y `127.0.0.1`. En modo Ollama, el endpoint local usa `/api/chat`, según el [manual](../docs/manual-usuario.md). El comportamiento de Responses y de las salidas estructuradas se tomó de la [referencia oficial](https://developers.openai.com/api/reference/resources/responses/methods/create) y la [guía de salidas estructuradas](https://developers.openai.com/api/docs/guides/structured-outputs?api-mode=responses).

La prueba de extremo a extremo usa un archivo único, el dron de cuatro archivos completo y parcial, un perfil inválido, E02 activa y un perfil con las diez reglas. Comprueba también la persistencia del perfil y de las ejecuciones tras reiniciar:

```powershell
node aplicacion/comprobar-integracion.mjs <jar-piloto> <sysml.library>
```

La prueba inicia el servidor en un puerto libre, envía los archivos por HTTP, verifica la solicitud y las copias guardadas, consulta las páginas y los artefactos JSON, y elimina sus datos temporales al terminar.

La prueba de navegador ejecuta el formulario en Edge sin interfaz visible, carga el dron completo y parcial, acciona los filtros, muestra un diagnóstico sin posición, cambia y restaura un archivo para comprobar identidad y aviso, consulta el historial, compara ejecuciones y verifica HTML/JSON. También provoca una ejecución fallida con una instalación del piloto inexistente y comprueba que la pantalla no emita veredictos. Puede indicarse otro ejecutable Chromium mediante `SYSML_BROWSER`:

```powershell
node aplicacion/comprobar-navegador.mjs <jar-piloto> <sysml.library>
```

Las funciones de comparación y exportación, y la vista de resultados, tienen comprobaciones independientes en `comprobar-comparacion-exportacion.mjs`, `comprobar-resultados.mjs` y `comprobar-salidas-dirigidas.mjs`. La última contrasta una misma ejecución parcial con fallo inyectado y resultados no evaluables en pantalla, HTML y JSON. El corpus reservado y su protocolo están en [`evaluacion/`](../evaluacion/).

```powershell
node aplicacion/comprobar-ayuda-ia.mjs
node aplicacion/comprobar-salidas-dirigidas.mjs
```

La prueba de IA usa un proveedor simulado y comprueba el contexto enviado, el contraste de referencias, la independencia del informe cuando el servicio falla y una explicación y sugerencia para un hallazgo concluyente de cada regla. Esto verifica la integración funcional; las respuestas reales guardadas de E01 y T02 siguen siendo la muestra de calidad disponible. `comprobar-navegador.mjs` también cubre la interacción de ayuda en la página con un proveedor simulado.
