# Fichas de reglas

[`catalogo-reglas.json`](catalogo-reglas.json) es el catálogo versionado que la aplicación mostrará. Su estructura se valida con [`catalogo.schema.json`](catalogo.schema.json). Cada ficha identifica la obligación, construcciones y tipos admitidos, ámbito, precondiciones, condición, parámetros con dominio, severidad del incumplimiento, evidencia, causas de `no_evaluable`, condición de `no_aplicable` y pruebas de datos. `version: 1.0.0` identifica la semántica de cada regla; un cambio de condición, política o ámbito certificado requiere revisar esa versión. La severidad de `no_evaluable` es siempre `informacion` en el informe.

Las pruebas enlazadas del prototipo acreditan **datos extraídos**, no una implementación funcional. Los ejemplos de `motor/` acreditan además los resultados que ya produce el ejecutable restringido. No se convierte una carencia señalada en la [batería de datos](../docs/04-bateria-aceptacion-datos.md) en un resultado favorable. El [alcance de la entrega](../docs/alcance-implementacion.md) fija las formas que se pretenden implementar.

## Tablas fijas de la política

| Relación | Extremos obligatorios para E02 | Categorías de destino para E03 |
| --- | --- | --- |
| `connection ... connect A to B` binaria | `origen`, `destino` | `PartUsage`, `PartUsage` |
| `satisfy requisito by componente` | `requisito`, `componente` | `RequirementUsage`, `PartUsage` |
| `objective { verify requisito; }` en un caso | `caso_verificacion`, `requisito` | `VerificationCaseUsage`, `RequirementUsage` |

E02 comprueba la presencia de los **roles**, no que el nombre escrito resuelva. Un rol escrito sin destino sigue presente para E02; E03 necesita el destino semántico para comprobar su categoría. Una recuperación sintáctica que pueda haber perdido un rol deja E02 `no_evaluable`. Estas tablas son decisiones de calidad del proyecto para las formas indicadas, sin pretensión de describir toda la semántica de SysML/KerML.

| Propietario para E04 | Categorías de miembros directos con nombre comparadas por separado |
| --- | --- |
| `Package` | `PartDefinition`, `PartUsage`, `RequirementUsage`, `VerificationCaseUsage` |
| `PartDefinition` | `PartUsage`, `AttributeUsage`, `ConnectionUsage` |

E04 compara la pareja categoría y nombre **dentro del mismo ID de propietario**. Un propietario sin nombre puede tener ID fiable. Un nombre repetido en propietarios o categorías distintos no infringe esta política. La presencia de dos duplicados observados basta para el defecto; afirmar unicidad exige una búsqueda completa de declaraciones directas.

T01 y T02 buscan vínculos explícitos en la revisión; T03 busca objetivos explícitos dentro del caso; P01 busca atributos propios de la definición; P02 busca conexiones explícitas en esa misma definición. Las cinco políticas editables están en [`perfil.schema.json`](perfil.schema.json). Una lista vacía no crea obligaciones. Un nombre de política ausente o ambiguo se comunica como `no_evaluable` para el contexto de política, sin escoger un homónimo.

Para validar fichas y rutas de pruebas:

```powershell
node contratos/validar.mjs catalogo contratos/catalogo-reglas.json
node contratos/validar.mjs ejemplos
```
