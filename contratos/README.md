# Contratos de entrada, modelo e informe

El [ejecutable del subconjunto ensayado](../motor/README.md) ya genera modelos e informes con `procedencia: extraccion` y `procedencia: ejecucion` a partir de los tres controles SysML. Los ejemplos de este directorio siguen siendo fixtures de diseño; las salidas efectivas se conservan en `motor/ejemplos/`.

Estos contratos concretan la entrada declarada por el usuario para la [entrega del proyecto](../docs/alcance-implementacion.md). Son formatos **1.0.0** de datos; ese número no anuncia varias entregas del producto. La [representación del adaptador y su cobertura](modelo-adaptado.md), las [diez fichas de reglas](catalogo-reglas.md), la [frontera de ejecución local](invocacion-local.md) y el [informe de resultados](informe.md) tienen contratos propios.

## Manifiesto de revisión

`revision.schema.json` define un inventario de archivos `.sysml` esperados. El manifiesto se sitúa junto a los archivos que declara. `ruta` es relativa a su directorio, con `/` como separador; se rechazan rutas absolutas, unidades, barras invertidas, segmentos vacíos, `.` o `..` y escapes mediante enlaces simbólicos. Cada ruta aparece una sola vez. La huella SHA-256 se calcula sobre **los bytes del archivo** y se escribe en hexadecimal minúsculo. Un archivo `presente` debe existir y coincidir con su huella; uno `ausente` debe faltar y lleva `sha256: null`. Un archivo esperado pero ausente es una entrada parcial **válida**, no un manifiesto mal formado.

`ambito_declarado_completo` indica que quien aporta la revisión considera exhaustivo el inventario. **No certifica por sí solo** que una regla pueda afirmar ausencia. Archivos ausentes, huellas erróneas, importaciones no resueltas y diagnósticos pertinentes se examinan por comprobación. Una huella incorrecta invalida la carga de esa revisión; un archivo declarado ausente conserva la revisión parcial y su causa de cobertura. `perfil_lenguaje` debe coincidir con `config/lenguaje.json`; las bibliotecas fijadas se cargan como recurso del analizador y no se enumeran entre los archivos del usuario.

`dependencias` declara enlaces dirigidos entre rutas del inventario. `importacion_paquete` lleva el nombre simple del paquete importado; `declarada` expresa una dependencia adicional conocida por quien prepara la revisión y no lleva `paquete`. Se permiten dependencias que involucren un archivo esperado ausente, porque describen la revisión prevista. El adaptador cotejará después las importaciones observadas y su visibilidad con estas declaraciones. La lista no sustituye la resolución semántica del piloto.

La identidad de una revisión depende de nombres relativos y contenido de los archivos; los detalles del identificador y de la copia efectiva de la entrada se fijarán en el contrato de ejecución. La hora y la ruta absoluta de la máquina no forman parte de esa identidad.

## Perfil único

`perfil.schema.json` define el perfil editable. `reglas_activas` enumera las diez reglas y exige un booleano para cada una. Una regla desactivada queda **no seleccionada** en la ejecución; no recibe un resultado favorable. `politicas` contiene únicamente los parámetros editables previstos en C-REG de `docs/01-requisitos.md`:

| Campo | Dominio y significado |
| --- | --- |
| `T01`, `T02` | Conjuntos de nombres cualificados de requisitos sujetos a la política. |
| `T03` | Conjunto de nombres cualificados de casos de verificación sujetos a la política. |
| `P01` | Por cada `part def` cualificada, conjunto no vacío de nombres simples de atributos **propios** requeridos. |
| `P02` | Por cada `part def` cualificada, conjunto no vacío de nombres simples de componentes directos sujetos a conexión. |

En esta entrega, los identificadores de política usan segmentos simples `[A-Za-z_][A-Za-z0-9_]*` separados por `::`; no se admite resolver un nombre abreviado o ambiguo por conveniencia. Una lista de política vacía no crea obligaciones. Las categorías de extremos de E03 y la unicidad de E04 son tablas fijas del catálogo, no parámetros del perfil. Las definiciones de P01 o P02 no se repiten en una misma lista. Si el perfil se edita, la aplicación valida el cambio y conserva el último valor válido ante un rechazo. Cada ejecución recibirá una **copia inmutable** del perfil efectivo; un cambio posterior no altera resultados anteriores.

El esquema y las comprobaciones locales validan forma, rutas, huellas, tipos y dominios. La resolución de cada nombre de política a **un único elemento del metatipo esperado** requiere el modelo extraído; un nombre ausente o ambiguo se informará durante la evaluación como `no_evaluable` para el contexto pertinente, sin cambiarlo silenciosamente por otro elemento.

## Ejemplos y comprobación

- `ejemplos/dron-completo/`: cuatro archivos del dron y revisión declarada completa con todos ellos presentes.
- `ejemplos/dron-parcial/`: los tres archivos presentes conservan sus bytes; `verificacion.sysml` figura como esperado y ausente. Aunque el usuario declaró el inventario completo, una ausencia T02 no podría certificarse con ese archivo pendiente.
- `ejemplos/perfil-valido.json`: activa las diez reglas y declara políticas de trazabilidad y propiedades sobre el dron.
- `ejemplos/perfil-invalido.json`: T02 usa `autonomia` sin nombre cualificado y debe rechazarse por el dominio del esquema.
- `ejemplos/atribucion-completa/`, `atribucion-parcial/` y `atribucion-enlace-roto/`: fixtures del modelo adaptado con búsquedas exhaustiva, incompleta e indeterminada, respectivamente.
- `informe-completo.json`, `informe-parcial.json` e `informe-fallido.json` en los directorios de atribución: ejemplos del contrato de resultados.
- `ejemplos/sin-contenido/`: manifiesto, modelo adaptado e informe `detenida`, con diagnóstico y sin veredictos.
- `ejemplos/solicitud-analisis.json` y `respuesta-*.json`: ejemplos de invocación, rechazo, fallo de proceso y recepción de informe.

Con Node.js instalado, desde la raíz del repositorio:

```powershell
node contratos/validar.mjs ejemplos
node contratos/validar.mjs revision contratos/ejemplos/dron-parcial/revision.json
node contratos/validar.mjs perfil contratos/ejemplos/perfil-valido.json
node contratos/validar.mjs modelo contratos/ejemplos/atribucion-parcial/modelo-adaptado.json
node contratos/validar.mjs informe contratos/ejemplos/atribucion-parcial/informe-parcial.json
node contratos/validar.mjs informe contratos/ejemplos/sin-contenido/informe-detenido.json
node contratos/validar.mjs catalogo contratos/catalogo-reglas.json
node contratos/verificar-extraccion.mjs
```

El validador sin dependencias comprueba las restricciones usadas por los cuatro esquemas y las condiciones semánticas locales. El ejecutable de `motor/` certifica el subconjunto ensayado; estos fixtures no afirman que las diez reglas ya se ejecuten.
