# Adaptador piloto y resultados del subconjunto acordado

El lanzador carga con el piloto SysML v2 2026-08/0.62.0 los archivos declarados en `revision.json`, verifica sus huellas y las de la distribución fijada, y entrega `modelo-adaptado.json`, `informe.json` y `extraccion-piloto.json`. Compila `ExtractScope.java` con JDK 21 en un directorio temporal. Requiere Node.js, JDK 21 y la biblioteca de 94 archivos fijada en el prototipo. Su entrada y respuesta se describen en el [contrato de invocación](../contratos/invocacion-local.md).

Para preparar la distribución oficial y arrancar sin escribir rutas, use [`iniciar-local.ps1`](../aplicacion/iniciar-local.ps1). Para comprobar por separado una copia ya extraída, use `node motor/verificar-instalacion.mjs <jar-piloto> <sysml.library>`; imprime las huellas efectivas y falla si no coinciden con la versión fijada.

```powershell
node motor/ejecutar.mjs --solicitud contratos/ejemplos/solicitud-analisis.json --jar <jar-piloto> --biblioteca <sysml.library>
```

`stdout` contiene una sola respuesta JSON; los registros técnicos van a `stderr`. La salida se escribe primero en un directorio temporal y solo se publica en `salida_dir` cuando el modelo y el informe validan. El directorio de salida debe ser nuevo.

Para verificar la llamada completa, la revisión parcial y los errores de entrada y motor con el piloto real:

```powershell
node motor/comprobar-lanzador.mjs <jar-piloto> <sysml.library>
node motor/comprobar-importacion-dirigida.mjs <jar-piloto> <sysml.library>
```

Los comandos siguientes son las etapas internas que también pueden invocarse por separado para depuración:

```powershell
node motor/adaptar.mjs motor/controles-e01-completa/base motor/controles-e01-completa/base/perfil.json <jar-piloto> <sysml.library> motor/salidas/base
node motor/informar.mjs motor/salidas/base
node contratos/validar.mjs informe motor/salidas/base/informe.json
```

Cada directorio de `controles-e01-completa/` contiene el modelo, manifiesto, perfil, extracción EMF, representación y resultado real. La salida se reproduce usando ese directorio como entrada y otro directorio como destino. La comprobación de los 17 casos es `node motor/comprobar-e01-completa.mjs motor/controles-e01-completa`. Los controles anteriores de visibilidad y reexportación siguen en `controles-e01/`; los tres ejemplos de atribución anteriores están en `ejemplos/`.

## E01 en el alcance acordado

El extractor reconoce referencias escritas en ambos extremos de `satisfy requisito by componente`, en `objective { verify requisito; }` y en `: Tipo` de `part` y `attribute`. Un `FeatureTyping` con nodo fuente identifica el tipo **escrito**; un tipo implícito no crea una referencia E01. El destino de un tipo puede pertenecer a la revisión o a la biblioteca verificada. El piloto puede devolver como destino de un requisito `satisfy` mal enlazado el propio objeto de la relación; el normalizador lo trata como no resuelto y conserva el diagnóstico de enlace.

Para cada referencia, el certificador parte de su paquete propietario por identidad EMF y reconstruye los candidatos visibles. Recorre miembros directos e importaciones de paquete simples; de un paquete importado solo considera miembros públicos e importaciones públicas reexportadas. Coteja cada arista con el manifiesto, verifica los archivos consultados y registra los candidatos del modelo y de la biblioteca. Admite nombres simples y `Paquete::miembro`. El diagnóstico de enlace solo es directo si su rango señala exactamente una referencia pendiente y el texto coincide. Otros errores que afectan al cierre bloquean la búsqueda; un error de otra referencia con atribución directa puede permanecer independiente.

E01 emite `cumple` si el destino semántico coincide con un candidato visible único; `incumple` si hay diagnóstico directo, cero candidatos y cierre exhaustivo; `no_evaluable` si falta una dependencia, hay varios candidatos o no puede certificarse la forma. Las importaciones son dependencias de las búsquedas, no contextos E01 de este alcance.

| Construcción | Cumple | Incumple | No evaluable |
| --- | --- | --- | --- |
| `verify` y requisito de `satisfy` | `base` | `requisito_invalido` | `requisitos_ausentes`, `requisito_ambiguo` |
| Componente de `satisfy` | `base` | `componente_invalido` | `arquitectura_ausente`, `componente_ambiguo` |
| Tipo escrito de `part` | `base`, `nombres_cualificados` | `tipo_part_invalido`, `tipo_cualificado_invalido` | `tipos_ausentes`, `tipo_ambiguo` |
| Tipo escrito de `attribute` | `base` (`Real` de biblioteca), `atributo_modelo` | `tipo_atributo_invalido` | `atributo_modelo_ausente` |

El caso `nombres_cualificados` confirma también los extremos de satisfacción y verificación con `Paquete::miembro`; `tipo_biblioteca_cualificado` comprueba `ScalarValues::Real`. En `tipos_ausentes`, las referencias de satisfacción y verificación conservan `cumple`: la importación privada de tipos no se reexporta y no afecta a esos enlaces. El caso `error-independiente` de `controles-e01/` comprueba la misma separación entre paquetes.

La búsqueda exhaustiva se limita a **un paquete raíz por archivo, importaciones de paquete simples y miembros directos**. Cadenas cualificadas más profundas, importaciones y tipados de otras formas, y la validación general de SysML v2 requieren nuevos controles; el motor no debe extender a ellos un veredicto E01 por analogía. `tipos_multiples` comprueba que dos tipos escritos en el mismo `part` quedan `no_evaluable` con un bloqueo explícito. Los identificadores extraídos son locales a la revisión y pueden cambiar al editar el texto.

## T02 en el alcance acordado

T02 evalúa cada `RequirementUsage` nombrado en `politicas.T02`. Un `objective { verify requisito; }` explícito, con `VerificationCaseUsage` y requisito resueltos, aporta un vínculo positivo aunque otro archivo tenga un error independiente. La evidencia conserva el caso, el requisito, la relación, la referencia escrita y ambos extremos. Un requisito reconocido fuera de la política recibe `no_aplicable`.

Para afirmar ausencia, el adaptador crea una búsqueda `verificaciones` **por requisito**. El certificado registra los archivos y dependencias consultados, los ámbitos recorridos, las relaciones candidatas y los bloqueos. Requiere inventario completo, archivos y dependencias verificados, forma admitida y correspondencia entre los `verify` escritos y las relaciones extraídas. Una referencia de `verify` pendiente o un diagnóstico capaz de ocultar el vínculo produce `no_evaluable`. Los diagnósticos de enlace o validación atribuidos a un tipo o componente ajeno a `verify` no bloquean esa ausencia. Un nombre de política sin requisito único recibe un contexto de política `no_evaluable` con cero o varios candidatos, sin fallar el proceso.

La batería ejecuta el piloto real y valida cada informe JSON:

```powershell
node motor/comprobar-t02.mjs <jar-piloto> <sysml.library>
```

Usa el dron de cuatro archivos para vínculo presente, ausencia certificada y requisito fuera de política; `tipos_ausentes` para una dependencia parcial; un `verify` roto; un nombre de política ausente y otro duplicado entre archivos; y `tipo_part_invalido` para comprobar que un error ajeno al vínculo no impide decidir. T02 acredita vínculos **modelados**, no la ejecución real de una prueba ni la satisfacción física del requisito. Las demás reglas se comprueban en las baterías descritas a continuación.

## T01 y T03: satisfacciones y objetivos de caso

T01 evalúa cada requisito de la política con una relación explícita `satisfy` cuyos dos extremos escritos resuelven al requisito y a un `PartUsage`. Para concluir ausencia, el adaptador registra una búsqueda de satisfacciones por requisito en toda la revisión: archivos y dependencias declarados, ámbitos recorridos, relaciones candidatas y bloqueos. Una relación parcial o una referencia pendiente capaz de vincular el requisito impide concluir ausencia. Los errores atribuidos de forma directa a otra relación o construcción se aíslan cuando no pueden ocultar ese vínculo.

T03 evalúa cada caso de la política. Un objetivo `verify` propio con requisito resuelto prueba presencia. La búsqueda de ausencia recorre las relaciones con el caso como propietario EMF y coteja cada posición fuente con los `verify` escritos dentro del rango del caso. La búsqueda registra archivo, ámbito, candidatos, diagnósticos y bloqueos; errores fuera del caso no bloquean su ausencia local. Los nombres de política ausentes o ambiguos se informan como `no_evaluable`; los elementos fuera de política, como `no_aplicable`.

Los certificados son conservadores: el recuento léxico de `satisfy` y `verify` también puede contar palabras en comentarios o cadenas, y en ese caso produce `no_evaluable` si no coincide con las relaciones extraídas. El certificado global de T01 se limita a la organización e importaciones admitidas por el adaptador; T03 requiere rango fuente y propietario inequívocos. Los vínculos modelados no demuestran satisfacción física ni ejecución de pruebas. El adaptador actual se identifica como 0.5.1 y el motor como 0.5.0; no requieren cambios de esquema ni del extractor.

La batería ejecuta el piloto y valida cada informe:

```powershell
node motor/comprobar-t01-t03.mjs <jar-piloto> <sysml.library>
```

En el control de sintaxis el piloto puede dejar de extraer declaraciones posteriores al error. Un nombre de política que deja de aparecer se informa como `no_evaluable`, con los diagnósticos de error de la importación y un bloqueo de identificación; no se presupone que el elemento falte en el texto.

## E04 y E05: identidad local y tipos escritos

E04 compara declaraciones directas con nombre según la tabla de categorías del catálogo. El extractor conserva la identidad EMF y el rango de propietarios anónimos y de conexiones. Para `cumple`, la búsqueda `declaraciones_directas` conserva candidatos y bloqueos locales; un duplicado observado acredita `incumple` con ambas identidades y posiciones, incluso si hay otros bloqueos. Un error capaz de ocultar una declaración bloquea la comprobación en el propietario afectado. Los identificadores son locales a la revisión.

E05 comparte con E01 las referencias `FeatureTyping`, los diagnósticos y el certificado de resolución. Emiten evaluaciones independientes; los incumplimientos de la misma referencia comparten `defecto_origen_id`. Un uso sin tipo escrito recibe `no_aplicable`; si la fuente sugiere un tipo que el adaptador no identifica, recibe `no_evaluable`. Se aplican los mismos límites de visibilidad y tipado de E01.

Los controles ejecutan el lanzador con el piloto real y validan modelo e informe:

```powershell
node motor/comprobar-e04-e05.mjs <jar-piloto> <sysml.library>
```

La batería verifica duplicados y nombres únicos de las cuatro categorías de Package, propietarios anónimos, conexiones duplicadas y una conexión única sin errores, separación por propietario y categoría, error local e independiente, tipos del modelo y de biblioteca, tipo inválido, ambigüedad y dependencia ausente. El certificado se limita a las declaraciones directas extraídas y a la forma admitida por el adaptador; no certifica semántica general de SysML ni identidad entre revisiones.

## E02 y E03: extremos de relaciones

El extractor obtiene las conexiones `ConnectionUsage` del piloto y sus listas semánticas `source` y `target`; los proxies y destinos no representados no se convierten en destinos resueltos. El adaptador solo interpreta las formas `connection [nombre] connect A to B;` con nombres simples o cualificados y `connection [nombre];`. La segunda forma es una relación interpretable sin extremos; E02 la declara `incumple`. Una referencia escrita sin resolver sigue contando como rol presente en E02 y produce `no_evaluable` en E03. Las formas distintas y la recuperación sintáctica parcial quedan sin evaluar. Las satisfacciones y verificaciones usan sus referencias escritas y, para el caso de verificación, su contención EMF. Un diagnóstico sintáctico que no se atribuye a una relación se conserva como fragmento no interpretable, sin crear una relación.

Cada relación y cada rol tienen un certificado propio con fuente, ámbitos, bloqueos y diagnósticos; E03 compara el metatipo semántico del destino con la tabla del catálogo. La ausencia demostrada de un extremo no crea un destino que clasificar y se registra como `no_aplicable`. El adaptador se identifica como `0.5.1` y el motor como `0.5.0`; los identificadores siguen siendo locales a la revisión. Esta implementación no acredita otras formas de conexión, encadenamientos de características, destinos externos no representados ni conformidad general del lenguaje.

```powershell
node motor/comprobar-e02-e03.mjs <jar-piloto> <sysml.library>
```

La batería ejecuta el piloto en los cuatro archivos del dron y variantes con conexión sin extremos, categoría incorrecta, referencia no resuelta, sintaxis parcial, fragmento rechazado, dependencia ausente y error independiente. Valida el modelo y el informe de cada caso y prueba el lanzador completo en el caso base. Puede ejecutarse un caso aislado añadiendo su nombre como tercer argumento.

## P01 y P02: atributos propios y conexiones locales

P01 identifica la definición por nombre cualificado y busca atributos directos por identidad del propietario. La presencia se demuestra con los objetos observados; para ausencia se cotejan las declaraciones escritas y los objetos extraídos dentro de la definición. Un error capaz de ocultar un miembro bloquea la ausencia; los errores de tipo atribuidos directamente no prueban ausencia de un atributo. Los nombres de política ausentes o ambiguos producen un contexto no evaluable.

P02 identifica componentes directos únicos y cuenta conexiones binarias explícitas propias con ambos extremos resueltos a componentes directos. El certificado local coteja las conexiones escritas y los objetos extraídos, conserva los candidatos y bloquea la ausencia si una conexión es parcial o un extremo no se resuelve. Un vínculo observado puede probar presencia aunque otra conexión esté rota. Las comprobaciones son locales: no se propagan a instancias ni incluyen herencia.

```powershell
node motor/comprobar-p01-p02.mjs <jar-piloto> <sysml.library>
```

La batería ejecuta el lanzador real y valida modelo e informe. Incluye el dron, política ausente y ambigua, dependencia parcial, errores de tipo y sintaxis, y conexiones parciales o con extremos rotos. El certificado se limita a las formas de declaración reconocidas por el extractor y cotejadas con el texto fuente.

## Comprobación conjunta de las diez reglas

El control conjunto ejecuta el perfil completo con el dron de cuatro archivos, una revisión con dependencia ausente y otra con un error de tipo independiente. Comprueba los estados esperados, la conservación de resultados demostrables y la validez de los informes JSON.

```powershell
node motor/comprobar-diez-reglas.mjs <jar-piloto> <sysml.library>
```

## Calidad de la ejecución y entrega

`comprobar-lanzador.mjs` incluye E02 entre las reglas operativas. `comprobar-calidad.mjs` repite dos veces el dron de cuatro archivos con las diez reglas, compara estados y evidencias conforme a C-REP y cambia un atributo obligatorio de P01 para comprobar que la configuración y el resultado se distinguen. También retira de una copia temporal del modelo adaptado un certificado de E01: el motor registra el fallo en `fallos`, no emite veredicto para esa comprobación y conserva los resultados independientes. El fallo de una comprobación produce un informe con `ejecucion.estado: fallida`; un fallo que impide producir un informe válido sigue dando la respuesta del lanzador `MOTOR_FALLIDO`.

```powershell
node motor/comprobar-calidad.mjs <jar-piloto> <sysml.library>
powershell -NoProfile -File motor/inventariar-licencias.ps1 -Jar <jar-piloto> -Salida docs/inventario-licencias-jar.json
```

El [inventario de licencias](../docs/inventario-licencias-jar.md) debe completarse con las dependencias empaquetadas sin metadatos antes de redistribuir el JAR.
