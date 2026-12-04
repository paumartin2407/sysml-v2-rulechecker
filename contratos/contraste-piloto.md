# Contraste de la representación con Xtext/EMF

## Ejecución normalizada posterior

La implementación de [`../motor/`](../motor/) convierte ahora la extracción EMF en los JSON del contrato y produce informes reales para los tres controles. Conserva IDs de propietario obtenidos por identidad EMF, verifica el JAR, las 94 bibliotecas y los bytes del manifiesto, y registra las pruebas de las búsquedas. Los resultados reproducibles están en [`../motor/ejemplos/`](../motor/ejemplos/). El completo permite decidir la ausencia de `verify` para `pendienteVerificacion`; el parcial y el enlace roto la dejan sin evaluar para T02. El atributo local sigue evaluable en los tres.

La ampliación de [`../motor/controles-e01/`](../motor/controles-e01/) reconstruye los candidatos visibles y conserva el diagnóstico directo del enlace roto original: **E01 emite `incumple`**, mientras T02 sigue `no_evaluable` porque esa relación impide cerrar una ausencia global. Los controles de dependencia ausente, visibilidad, reexportación, ambigüedad y error independiente muestran cuándo E01 puede decidir y cuándo debe detenerse. Los [controles del dron de cuatro archivos](../motor/controles-e01-completa/) extienden la prueba a ambos extremos de `satisfy`, `verify` y tipos escritos de `part` y `attribute`, incluidos destinos de biblioteca y nombres `Paquete::miembro`. La [descripción del ejecutable](../motor/README.md) delimita las formas certificadas.

Las notas siguientes describen la **extracción experimental anterior** y las carencias que motivaron esa implementación; no son el estado actual del ejecutable.

Se ejecutó `prototipo/evidencia-ambitos/ExtractScope.java` sobre los tres modelos de `contratos/ejemplos/atribucion-*`, con **JDK 21.0.13**, el piloto **2026-08 / JAR 0.62.0** (SHA-256 `b1ad9d64b1f0c75730facf25a5e2856bc9df2bb4bd39476df2fdf5ae68cd9350`) y las **94 bibliotecas** fijadas en `config/lenguaje.json`. El extractor fuente tiene SHA-256 `8c11d23466d07a9779cf05e504450b5879f123399364e2f0c9f1df2649a31d19`. Las salidas reales están en [`ejemplos/evidencia-piloto/`](ejemplos/evidencia-piloto/) y se verifican con:

```powershell
node contratos/verificar-extraccion.mjs
node contratos/validar.mjs ejemplos
```

El primer comando coteja las huellas de los snapshots y de los modelos, los hechos extraídos y el rango del error de enlace. El segundo valida los contratos y los fixtures; **no transforma** la salida real del piloto en la representación normalizada.

## Hechos observados

| Caso | Salida del piloto | Consecuencia para la comprobación |
| --- | --- | --- |
| Completo | Dos requisitos y `pruebaAutonomia` en `elementos`; una relación `RequirementVerificationMembership` que resuelve `autonomia` y su caso; un `NamespaceImport` privado hacia `Dron`; ningún diagnóstico. `masa` aparece como `AttributeUsage` propio de `Dron::Vehiculo` en `ambitos` y `miembros`. | El vínculo positivo de T02 y la presencia de `masa` son observables. Para este modelo y la forma explícita `objective { verify ...; }`, se puede cerrar una búsqueda tras verificar ambos archivos, la importación y la ausencia de diagnósticos pertinentes. |
| Archivo de verificación ausente | El piloto recibe solo `modelo.sysml`: entrega los dos requisitos y el miembro `masa`, sin relaciones ni diagnósticos Xtext. El manifiesto declara `verificacion.sysml` como esperado y ausente. | La búsqueda global de verificaciones es incompleta aunque Xtext no informe error. La presencia local de `masa` sigue observada. |
| Enlace roto | Se conserva el caso y la relación `verify`, con requisito sin resolver. Xtext emite `org.eclipse.xtext.diagnostics.Diagnostic.Linking` sobre `inexistente`, en `verificacion.sysml:3:55`, desplazamiento 103 y longitud 11. El rango cae dentro de la relación (desplazamiento 96, longitud 19), y esa relación posee una única referencia pendiente. | Puede atribuirse directamente **ese** diagnóstico a la referencia pendiente mediante rango, texto y unicidad. La búsqueda de verificaciones no es exhaustiva para decidir ausencia de vínculo. La causa de E01 sigue `indeterminada` hasta acreditar el cierre de visibilidad y candidatos para esa referencia. |

## Ajustes al contrato

1. El caso verificador se obtiene por **contención semántica**; no hay una segunda referencia escrita en la salida piloto. El extremo `caso_verificacion` conserva destino y `referencia_id: null`. El fixture ya no fabrica una referencia al caso.
2. `Package`, `PartDefinition` y `AttributeUsage` no figuran en `elementos` del extractor experimental, aunque EMF los entrega en `ambitos` y `miembros` con nombre, propietario, archivo y posición. El adaptador de la entrega deberá trasladarlos a `elementos` con IDs propios y propietarios por identidad EMF. La estructura del contrato admite esos datos; **el extractor actual no es aún ese adaptador**.
3. La atribución directa del enlace roto se justifica para este control por el rango Xtext y la **única** referencia sin resolver en la relación. El fixture conserva el código, mensaje y posición reales y usa el método `rango_fuente`. Si una relación tiene varios candidatos o el rango no los distingue, la afectación será `posible` y la decisión dependiente `no_evaluable`.
4. `ExtractScope.java` no emite certificados de búsqueda. El cierre indicado para el caso completo es una conclusión **restringida a estos archivos y a la forma explícita ensayada**, basada en manifiesto, huellas, paquetes raíz, importación resuelta, recorrido de los recursos y diagnósticos. El productor de `busquedas` aún debe implementar y registrar ese procedimiento; un fixture con `estado: exhaustiva` no lo sustituye.

Las posiciones de las referencias resueltas en la salida experimental corresponden al nodo de la relación, no necesariamente al nombre escrito. El contrato permite `posicion: null` para la referencia si el adaptador no puede obtener una posición causal propia; conserva aparte la posición de la relación y la del diagnóstico. Los IDs basados en desplazamiento son locales a la revisión.

Para repetir la extracción se compila el extractor citado con `javac -encoding UTF-8 -cp <jar> -d <directorio-temporal> ExtractScope.java` y se ejecuta `java -cp "<directorio-temporal>;<jar>" ExtractScope <sysml.library> <carpeta-del-caso> <archivos-presentes>`. Se conserva la línea `ADAPTER_JSON=` como JSON. En este equipo `javac` generó la clase y permitió las tres ejecuciones, aunque mostró una excepción `AccessDeniedException` al cerrar el ZIP del JAR; no afectó a los datos obtenidos, pero merece repetición al preparar la instalación definitiva.
