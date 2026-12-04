# Adaptador piloto y resultados del subconjunto acordado

El lanzador carga con el piloto SysML v2 2026-08/0.62.0 los archivos declarados en `revision.json`, verifica sus huellas y las de la distribución fijada, y entrega `modelo-adaptado.json`, `informe.json` y `extraccion-piloto.json`. Compila `ExtractScope.java` con JDK 21 en un directorio temporal. Requiere Node.js, JDK 21 y la biblioteca de 94 archivos fijada en el prototipo. Su entrada y respuesta se describen en el [contrato de invocación](../contratos/invocacion-local.md).

```powershell
node motor/ejecutar.mjs --solicitud contratos/ejemplos/solicitud-analisis.json --jar <jar-piloto> --biblioteca <sysml.library>
```

`stdout` contiene una sola respuesta JSON; los registros técnicos van a `stderr`. La salida se escribe primero en un directorio temporal y solo se publica en `salida_dir` cuando el modelo y el informe validan. El directorio de salida debe ser nuevo.

Para verificar la llamada completa, la revisión parcial y los errores de entrada y motor con el piloto real:

```powershell
node motor/comprobar-lanzador.mjs <jar-piloto> <sysml.library>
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

La búsqueda exhaustiva se limita a **un paquete raíz por archivo, importaciones de paquete simples y miembros directos**. Cadenas cualificadas más profundas, importaciones y tipados de otras formas, y la validación general de SysML v2 requieren nuevos controles; el motor no debe extender a ellos un veredicto E01 por analogía. `tipos_multiples` comprueba que dos tipos escritos en el mismo `part` quedan `no_evaluable` con un bloqueo explícito. Los identificadores extraídos son locales a la revisión y pueden cambiar al editar el texto. Las otras reglas todavía requieren su propia implementación y aceptación.
