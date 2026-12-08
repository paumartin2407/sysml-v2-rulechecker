# sysml-v2-rulechecker

Aplicación local que revisa modelos SysML v2 con diez reglas de estructura, trazabilidad y propiedades. Cada resultado muestra su evidencia y qué parte del modelo pudo analizarse. La ayuda de IA es opcional y no cambia los veredictos.

Esta web reúne la documentación. Para analizar modelos, [inicia la aplicación local](manual-usuario.md).

## Empezar

En Windows, con Node.js y JDK 21 disponibles, desde la raíz del repositorio:

```powershell
.\aplicacion\iniciar-local.ps1
```

El lanzador obtiene y verifica el piloto oficial, o usa una copia ya extraída. Después, abre la dirección que indique el servidor. El [manual](manual-usuario.md) explica el resto.

## Estado comprobado

| Área | Evidencia y alcance |
| --- | --- |
| Analizador | Piloto SysML v2 **2026-08 / JAR 0.62.0**, con 94 bibliotecas y el subconjunto declarado de **SysML 2.1 Beta 2 / KerML 1.1 Beta 2**. La [batería de selección](bateria-aceptacion-datos.md) documenta la decisión. |
| Motor | E01–E05, T01–T03 y P01–P02 implementadas. La primera evaluación del corpus obtuvo **49/53** coincidencias; tras corregir cuatro discrepancias, la regresión del mismo corpus sellado obtuvo **53/53**. Es una regresión, no una segunda evaluación ciega. |
| Aplicación | Carga y guarda revisiones, aplica un perfil editable, muestra diagnósticos y cobertura, compara ejecuciones y exporta HTML y JSON. Las [pruebas dirigidas](trazabilidad-requisitos.md) incluyen errores, dependencias ausentes, filtros e informes parciales. |
| Ayuda de IA | Se probaron tres respuestas reales de E01 y T02 con un modelo local. Según informó el equipo, una tercera persona las aceptó. La solicitud funciona para las diez reglas con un proveedor controlado; la calidad de otras respuestas y modelos no está evaluada. |

La herramienta distingue `cumple`, `incumple`, `no_evaluable` y `no_aplicable`. Un fallo interno aparece por separado. Una dependencia ausente o un error capaz de ocultar un vínculo impide declarar que ese vínculo no existe.

## Límites de la entrega

Los resultados solo avalan las construcciones y modelos probados. No demuestran conformidad con todo SysML v2 ni ahorro de tiempo frente a una revisión manual. Se probó el arranque con un paquete oficial ya extraído; falta comprobar la descarga automática en otro equipo. El JAR y las bibliotecas se obtienen por separado.

Consulta el [estado de aceptación](aceptacion-implementacion.md) para los resultados cuantitativos y la [trazabilidad de requisitos](trazabilidad-requisitos.md) para las pruebas y límites de cada criterio.

## Documentación

- [Manual de usuario](manual-usuario.md)
- [Requisitos](requisitos.md) y [alcance implementado](alcance-implementacion.md)
- [Aceptación de la implementación](aceptacion-implementacion.md) y [trazabilidad](trazabilidad-requisitos.md)
- [Criterios del analizador](criterios-aceptacion-analizador.md), [ensayos del prototipo](ensayos-del-prototipo.md) y [batería de datos](bateria-aceptacion-datos.md)
- [Planteamiento del proyecto](planteamiento.md) e [inventario de licencias](inventario-licencias-jar.md)
