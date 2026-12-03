# Estado del prototipo

**Cerrado: 03/12/2026.** Los [criterios](02-criterios-aceptacion-analizador.md) fijan el umbral, [once ensayos](03-ensayos-del-prototipo.md) explican la exploración y la [batería](04-bateria-aceptacion-datos.md) recoge los resultados y las carencias que sustentan la decisión.

## Decisión vigente

**Seleccionamos el piloto 2026-08 (JAR 0.62.0) para la integración inicial** con el perfil fijado en `config/lenguaje.json`: SysML 2.1 Beta 2 / KerML 1.1 Beta 2. `sysml-toolkit` 0.11.3 queda como alternativa de contraste, especialmente para importaciones ambiguas. La elección se limita a las construcciones y dependencias probadas; no acredita diez reglas implementadas ni conformidad general SysML. La [batería](04-bateria-aceptacion-datos.md) contiene el cotejo completo y la prueba práctica.

El perfil declara el objetivo del prototipo, no conformidad general demostrada. Toolkit declara como base SysML 2.0/KerML 1.0; sus controles compartidos no acreditan compatibilidad completa con la beta elegida.

## Qué se ha demostrado

El adaptador de `prototipo/adaptador/` lee `.sysml` mediante Xtext/EMF, produce una representación propia y evalúa **E01 y T02 en un subconjunto**. La CLI de ese adaptador y los certificadores de `prototipo/evidencia-ambitos/` son programas distintos: los resultados certificados **no actualizan automáticamente** la CLI. El [resumen de ensayos](03-ensayos-del-prototipo.md) explica esa evolución.

El **certificado restringido** comprueba hashes de archivos y biblioteca, paquetes, importaciones y diagnósticos para un paquete raíz por archivo e importaciones simples. Reconstruye candidatos visibles para evitar que el destino arbitrario elegido por el piloto pase por inequívoco. Si una dependencia o un diagnóstico puede cambiar la conclusión, emite `no_evaluable`. Es una comprobación interna del experimento, no una certificación oficial SysML.

La comparación certificada repite **20 revisiones** con ambos motores; los recuentos de estados coinciden en diez. Toolkit detecta colisiones de importación que el piloto no comunica; el certificado del piloto las bloquea dentro del subconjunto ensayado. La integración Python probada de toolkit todavía no atribuye un nombre sin resolver a una relación concreta con precisión suficiente para acreditar un E01 negativo. Los resultados se resumen en [la batería](04-bateria-aceptacion-datos.md).

La [batería de datos](04-bateria-aceptacion-datos.md) analiza **14 revisiones iniciales** del dron de varios archivos y **cuatro revisiones dirigidas**. Las primeras aportan 24 controles por analizador para las ocho reglas restantes; las nuevas comprueban conexión rota, sintaxis de conexión, atributo con tipo erróneo y propietario anónimo. El cotejo final relaciona cada criterio de [02](02-criterios-aceptacion-analizador.md) con una salida observada o una carencia concreta; **las ocho reglas no están implementadas**.

## Matriz breve

| Regla | Dato obtenido | Límite vigente |
| --- | --- | --- |
| **E01** Referencias | Extremos de satisfacción/verificación y tipos escritos observados; errores de tipo localizados. | El certificado E01 no cubre aún tipos; toolkit no acredita un negativo por relación. |
| **E02** Extremos | Ambos muestran `enlace` con dos extremos y, en otro control, con cero. | El piloto diagnostica la conexión vacía; toolkit no. Una sintaxis rota bloquea el resultado. |
| **E03** Categorías | Ambos distinguen `PartUsage` de `AttributeUsage`; el destino roto queda sin tipo resuelto. | La tabla completa de categorías aún es política provisional del proyecto. |
| **E04** Duplicados | Ambos conservan dos `motor` del mismo propietario. | El segundo pierde el nombre cualificado en el piloto; se necesita identidad propia. |
| **E05** Tipos | Ambos resuelven `Motor` entre archivos y señalan `MotorInexistente`. | Un tipo implícito del piloto o un ID sin elemento de toolkit no prueban el tipo escrito. |
| **T01** Satisfacción | Ambos entregan `autonomia → dron` y ausencia de vínculo para `controlSeguro` en el control. | Falta acreditar exhaustividad para otras formas y ámbitos. |
| **T02** Verificación del requisito | Presencia, ausencia e incertidumbre certificadas para `objective { verify ...; }`. | Solo la política y la forma explícita ensayadas. |
| **T03** Requisito por caso | Ambos relacionan `pruebaAutonomia` y muestran `pruebaHuerfana` sin objetivo. | Falta generalizar; un objetivo sin resolver bloquea la decisión. |
| **P01** Propiedades | Ambos identifican `masa` como atributo propio, detectan su omisión y diagnostican un tipo escrito roto. | Falta un `no_evaluable` que afecte a la política vigente de mera presencia; herencia queda fuera. |
| **P02** Conexiones | Ambos entregan componentes y extremos; un destino no resuelto bloquea decidir aislamiento. | No se ha certificado el ámbito de usos ni se deducen conexiones de instancias desde una definición. |

Cada caso, diagnóstico y motivo de `no_evaluable` figura en [la matriz detallada](04-bateria-aceptacion-datos.md) y en `prototipo/hito-reglas/evidencia.json`.

## Prueba práctica y alcance posterior

La copia aislada del piloto cargó 94 bibliotecas y analizó el dron de cuatro archivos sin diagnóstico (11,77 s en una ejecución; compilación 2,53 s). Una copia nueva de toolkit fue bloqueada por la política de aplicaciones de Windows; el ejecutable original sí analizó ese dron con las bibliotecas copiadas (`check` 1,79 s; `convert` 6,54 s). Las licencias acompañantes observadas son EPL 2.0 para el paquete piloto y Apache 2.0 para toolkit; el inventario completo de dependencias del JAR sigue pendiente antes de redistribuir. Los tiempos no son operaciones equivalentes ni promedios. [Datos y comandos](04-bateria-aceptacion-datos.md).

La integración del analizador con la puerta de ámbito, las ocho reglas restantes, la aplicación local, la interfaz, la ayuda por IA y la comparación estable entre revisiones son trabajo posterior. Los [requisitos](01-requisitos.md) describen ese producto, no funcionalidades entregadas por el prototipo.

## Mapa de evidencia

| Consulta | Fuente principal |
| --- | --- |
| Objetivo y alcance | [Planteamiento](00-planteamiento.md), [requisitos](01-requisitos.md) |
| Umbral acordado antes de probar | [Criterios de las diez reglas](02-criterios-aceptacion-analizador.md) |
| Evolución de los ensayos y visibilidad | [Resumen de pruebas](03-ensayos-del-prototipo.md) |
| E01/T02 con ámbito certificado | [Resultados y reproducción](04-bateria-aceptacion-datos.md), `prototipo/evidencia-ambitos/` |
| Datos de las diez reglas | [Matriz y reproducción](04-bateria-aceptacion-datos.md) |

La documentación técnica sigue el orden [02 · criterios](02-criterios-aceptacion-analizador.md), [03 · ensayos](03-ensayos-del-prototipo.md) y [04 · batería](04-bateria-aceptacion-datos.md).
