# Representación del modelo y cobertura del análisis

La implementación y sus salidas reales se encuentran en [`../motor/`](../motor/). Los fixtures de `contratos/ejemplos/` siguen siendo ejemplos de diseño; la ejecución real certifica E01 en el subconjunto indicado en [`motor/README.md`](../motor/README.md).

Este contrato describe la **salida del adaptador y la entrada del motor de reglas**. Complementa el [manifiesto y perfil](README.md) y el [alcance de la entrega](../docs/alcance-implementacion.md). El formato JSON se define en [`modelo-adaptado.schema.json`](modelo-adaptado.schema.json). Su versión de esquema identifica la forma de los datos, no otra entrega del producto. El campo `procedencia` distingue una extracción real de un fixture. Los ejemplos de este contrato son fixtures de diseño; no se presentan como una extracción ya ejecutada con el piloto.

## Hechos conservados

La salida contiene la revisión y huella del manifiesto, las versiones y huellas del analizador/biblioteca/adaptador, el estado de importación, ámbitos, elementos, relaciones, referencias, dependencias, diagnósticos, búsquedas y fragmentos no interpretados. El motor recibe además una copia del perfil efectivo; el adaptador no convierte políticas de reglas en hechos del modelo.

`revision.manifiesto_sha256` es SHA-256 de los bytes de `revision.json`. `revision.id` se calcula con SHA-256 de una secuencia UTF-8: para cada archivo ordenado por los bytes UTF-8 de su ruta, `ruta<TAB>estado<TAB>sha256-o-guion<LF>`. Así la identidad de la revisión depende de nombres, presencia y contenido; los cambios de dependencias o de declaración de ámbito quedan identificados por la huella del manifiesto de esa ejecución. La ruta absoluta y la hora no intervienen.

| Registro | Información obligatoria y significado |
| --- | --- |
| Ámbito | ID local, clase (`revision`, `archivo`, `paquete`, `propietario`), padre, archivo y objeto propietario cuando existe. Los archivos esperados ausentes también tienen ámbito. |
| Elemento | ID local a la revisión, metatipo EMF, nombre y nombre cualificado si existen, propietario, ámbito, archivo, posición disponible, integridad y referencia del tipo **escrito** si la hay. Un propietario anónimo conserva ID; un tipo implícito no se registra como tipo escrito. |
| Relación | ID, clase admitida (`conexion`, `satisfaccion`, `verificacion`), metatipo, propietario, ámbito, archivo, posición, integridad y extremos observados por rol. Un extremo escrito apunta a su referencia; un extremo implícito por contención, como el caso que contiene `verify`, lleva `referencia_id: null` y su destino resuelto. La ausencia de un rol solo es concluyente si la relación es íntegra; en una recuperación parcial, el rol puede haberse perdido. |
| Referencia | ID, origen y rol, texto escrito cuando está disponible, estado de resolución, destino del modelo o biblioteca, causa cuando no se resuelve, archivo, posición y diagnósticos asociados. Un proxy, un ID huérfano o el tipo implícito del piloto no equivalen a destino válido. |
| Dependencia | Arista entre ámbitos para una importación o dependencia declarada; conserva destino, estado, archivo esperado y visibilidad observada. La arista declarada y la importación observada se cotejan, sin confundirlas. |
| Diagnóstico | Origen (`analizador`, `adaptador` o `entrada`), código, clase, severidad, mensaje, localización disponible y afectaciones con certeza `directa` o `posible`. Una advertencia de ambigüedad puede bloquear una regla igual que un error. |
| Búsqueda | Forma admitida, ámbito, archivos y dependencias inspeccionados, candidatos observados, método de certificación, pruebas y bloqueos. La resolución E01 separa `candidatos` del modelo y `candidatos_biblioteca` de la distribución fijada. Su estado es `exhaustiva`, `incompleta` o `indeterminada`; **no es un resultado de regla**. |
| Fragmento | Contenido reconocido fuera del subconjunto o no interpretable, con fuente y diagnóstico si existen. No se inventan elementos a partir de texto rechazado. |

Las posiciones son `null` cuando el analizador no las proporciona; no se sustituye una posición de referencia por la de la relación sin declararlo. Los IDs pueden depender de desplazamientos o fragmentos EMF y **no son persistentes entre revisiones**. Cada referencia a un ID dentro del documento debe apuntar a un registro existente de esa revisión; el validador contractual comprobará esa integridad.

El estado de importación es `utilizable`, `parcial` o `sin_contenido`. `sin_contenido` impide iniciar comprobaciones del modelo y deja visibles los diagnósticos. `parcial` permite comprobaciones cuyos hechos y búsquedas se puedan justificar. La huella del manifiesto ata el documento a la declaración exacta usada; un archivo declarado ausente conserva `estado: ausente` y no se transforma en un diagnóstico inventado del piloto.

## Atribución de diagnósticos

El productor de esta salida sigue este orden y registra el método usado en cada afectación:

1. Verifica rutas y huellas, crea los ámbitos de archivo, y construye la contención EMF. Conserva los propietarios sin nombre mediante identidad local a la revisión.
2. Vincula cada referencia escrita a su relación o elemento de origen. Separa resolución válida, biblioteca válida, ambigüedad y no resolución. Reconstruye las importaciones admitidas y su cierre visible, con sus dependencias declaradas.
3. Si un diagnóstico señala una referencia o relación de manera inequívoca por origen y rango, atribuye una afectación `directa`. Si solo se conoce el elemento, archivo o paquete que podría contener el problema, usa `posible` sobre el ámbito más estrecho demostrable. Si no puede delimitarlo, usa el ámbito de revisión con certeza `posible`. No se deduce causalidad de una simple coincidencia de nombre o línea cuando hay varios candidatos.
4. Los archivos esperados ausentes, las importaciones sin resolver, las formas no certificadas y las recuperaciones sintácticas parciales se registran como bloqueos de las búsquedas que podrían depender de ellos. Un error en un archivo ajeno a la clausura demostrada de una búsqueda no la bloquea.

Un diagnóstico puede afectar varios registros. Su ubicación es evidencia, no una prueba automática de causalidad. En particular, un diagnóstico de enlace dentro de una relación con dos referencias posibles no demuestra cuál destino es inválido. Para E01/E05, la causa `destino_invalido_demostrado` exige un único objetivo atribuible, ámbito visible completo y un diagnóstico compatible; las demás causas son `dependencia_ausente` o `indeterminada`.

## Certificados de búsqueda

El adaptador certifica búsquedas por forma y ámbito: `resolucion_referencia`, `declaraciones_directas`, `atributos_propios`, `conexiones`, `satisfacciones` y `verificaciones`. Una búsqueda `exhaustiva` significa que, **para esa forma admitida y ese ámbito**, el productor verificó las huellas pertinentes, recorrió todos los archivos y ámbitos de su cierre, resolvió las importaciones pertinentes, conservó candidatos y descartó diagnósticos que pudieran ocultarlos. Las pruebas enumeran archivos, dependencias y ámbitos recorridos. El manifiesto del usuario nunca produce por sí solo un certificado exhaustivo.

`incompleta` indica un bloqueo conocido, como archivo ausente o importación pendiente. `indeterminada` indica que no se pudo delimitar la cobertura o el impacto de un diagnóstico. Todo certificado no exhaustivo indica sus bloqueos; uno exhaustivo no tiene bloqueos y debe ofrecer pruebas reproducibles. El certificador E01 implementa un paquete raíz por archivo, importaciones de paquete simples, miembros directos y nombres simples o `Paquete::miembro`. Fuera de ese subconjunto no emite exhaustividad por intuición.

## Dependencias de una comprobación

Cada regla declara al motor los **hechos necesarios** para su contexto y, cuando quiere afirmar una ausencia, las **búsquedas necesarias**. La puerta de cobertura resuelve esos IDs y obtiene las afectaciones directas o posibles que intersectan el contexto o el cierre de búsqueda. El resultado de la puerta es `suficiente` o `insuficiente`, con IDs de hechos, búsquedas, diagnósticos y bloqueos que sustentan la decisión; el veredicto `cumple`/`incumple`/`no_evaluable` pertenece a la regla.

| Regla | Hechos para una observación positiva o un defecto directo | Búsqueda necesaria para afirmar ausencia o destino inválido |
| --- | --- | --- |
| E01 | Referencia escrita, origen, resolución y diagnóstico atribuible | `resolucion_referencia` en su ámbito visible |
| E02 | Relación íntegra, roles y referencias de sus extremos | Ninguna para una relación ya interpretada; un fragmento rechazado se comunica como entrada no interpretable |
| E03 | Relación y categorías resueltas de los extremos | Ninguna; destino sin resolver impide decidir su categoría |
| E04 | Declaraciones, nombres, categorías y propietario común | `declaraciones_directas` del propietario para afirmar unicidad |
| E05 | Referencia de tipo **escrito**, destino y diagnóstico atribuible | `resolucion_referencia` en el ámbito visible del tipo |
| T01 | Requisito y vínculo `satisfy` con extremos resueltos | `satisfacciones` en el universo pertinente de la revisión |
| T02 | Requisito y vínculo `verify` con caso resuelto | `verificaciones` en el universo pertinente de la revisión |
| T03 | Caso y objetivos `verify` resueltos | `verificaciones` dentro del caso |
| P01 | Definición y atributos propios requeridos observados | `atributos_propios` dentro de la definición |
| P02 | Componente directo y conexión explícita con extremos resueltos | `conexiones` dentro de la definición |

Un vínculo positivo resuelto y no afectado puede decidirse aunque otro archivo tenga un error. Una **ausencia** necesita certificado exhaustivo del universo donde podría aparecer el vínculo. Una colisión E04 o categoría indebida E03 observada puede demostrar incumplimiento sin afirmar que se recorrió todo el modelo. Si un error afecta al propio hecho observado, se detiene esa decisión aunque exista un certificado de otra búsqueda. Si no se conoce el alcance de un diagnóstico, se intersecta con todas las búsquedas que podría alterar y se conserva la incertidumbre. No se trata un `no_evaluable` como `cumple`.

Dos reglas que señalen la misma referencia escrita comparten su ID de origen, para que E01 y E05 no cuenten dos defectos independientes. El motor conserva por comprobación el motivo preciso de insuficiencia y el certificado consultado; la salida pública y su esquema se definirán por separado.

## Ejemplos contractuales

`ejemplos/atribucion-completa/` contiene dos archivos, el manifiesto y un **fixture** de salida adaptada. Hay una verificación observada de `Dron::autonomia` y una búsqueda exhaustiva de `verificaciones`; la ausencia de vínculo para `Dron::pendienteVerificacion` sería decidible con la política de ejemplo. `ejemplos/atribucion-parcial/` declara `verificacion.sysml` pero no lo entrega: conserva el atributo propio `masa` y una búsqueda local exhaustiva de atributos, mientras la búsqueda de verificaciones queda incompleta por archivo ausente. `ejemplos/atribucion-enlace-roto/` conserva ambos archivos y atribuye un diagnóstico de enlace a la referencia `verify inexistente`; la búsqueda de verificaciones es indeterminada, y la de atributos propios sigue siendo exhaustiva.

| Fixture y comprobación | Dependencias que consulta la puerta | Suficiencia esperada |
| --- | --- | --- |
| Completo, T02 sobre `Dron::autonomia` | `r:verify`, `ref:requisito`, `e:autonomia` | Suficiente para presencia del vínculo resuelto. |
| Completo, T02 sobre `Dron::pendienteVerificacion` | `e:pendiente`, `b:verificaciones:revision` exhaustiva | Suficiente para decidir que no hay vínculo admitido en esa revisión. |
| Parcial, P01 sobre `Dron::Vehiculo::masa` | `e:Vehiculo`, `e:masa` | Suficiente: el atributo propio ya está observado en el archivo presente. |
| Parcial, T02 sobre `Dron::pendienteVerificacion` | `e:pendiente`, `b:verificaciones:revision` incompleta, `diag:archivo-ausente` | Insuficiente: el archivo esperado podría contener el vínculo. |
| Enlace roto, T02 sobre `Dron::autonomia` | `ref:requisito`, `b:verificaciones:revision`, `diag:enlace` | Insuficiente: el objetivo observado no resuelve su requisito y puede afectar la búsqueda. |

La tabla describe la salida esperada de la **puerta de cobertura** en los fixtures, no el resultado de la ejecución posterior. El fixture del enlace roto conserva `indeterminada` porque no incluye un certificado de resolución de referencia. La [ejecución real](../motor/ejemplos/enlace-roto/modelo-adaptado.json) sí reconstruye el cierre visible para ese nombre simple y demuestra el destino inválido; el informe correspondiente emite `incumple` en E01. T02 conserva `no_evaluable` para la ausencia global de vínculo.

Estos JSON muestran la **forma y las invariantes esperadas**, no afirman que el piloto haya producido exactamente esos registros. El [contraste con Xtext/EMF](contraste-piloto.md) distingue los hechos obtenidos realmente de las transformaciones y certificados que aún debe producir el adaptador. La fuente `.sysml`, el manifiesto y su huella permiten repetir esa comprobación durante la integración.

Desde la raíz del repositorio se validan esquemas, hashes y referencias internas con:

```powershell
node contratos/validar.mjs ejemplos
node contratos/validar.mjs modelo contratos/ejemplos/atribucion-enlace-roto/modelo-adaptado.json
```
