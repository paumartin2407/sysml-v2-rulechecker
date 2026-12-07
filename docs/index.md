# sysml-v2-rulechecker

Aplicación local para revisar modelos SysML v2 con diez reglas de estructura, trazabilidad y propiedades. Cada resultado conserva la evidencia y la cobertura usadas para decidirlo. La ayuda de IA se solicita por hallazgo y no modifica los veredictos de las reglas.

Esta web documenta la entrega. Para analizar modelos, hay que [iniciar la aplicación local](manual-usuario.md); el análisis no se ejecuta en GitHub Pages.

## Empezar

En Windows, con Node.js y JDK 21 disponibles, desde la raíz del repositorio:

```powershell
.\aplicacion\iniciar-local.ps1
```

El lanzador obtiene y verifica la distribución oficial fijada del piloto, o admite una copia ya extraída. Después se abre la dirección local indicada por el servidor. El [manual de usuario](manual-usuario.md) explica la carga de archivos, dependencias, perfil, resultados y ayuda de IA.

## Estado comprobado

| Área | Evidencia y alcance |
| --- | --- |
| Analizador | Piloto SysML v2 **2026-08 / JAR 0.62.0**, con 94 bibliotecas y el subconjunto declarado de **SysML 2.1 Beta 2 / KerML 1.1 Beta 2**. La [batería de selección](bateria-aceptacion-datos.md) documenta la decisión. |
| Motor | E01–E05, T01–T03 y P01–P02 implementadas. La primera evaluación del corpus obtuvo **49/53** coincidencias; tras corregir cuatro discrepancias, la regresión del mismo corpus sellado obtuvo **53/53**. Es una regresión, no una segunda evaluación ciega. |
| Aplicación | Carga y guarda revisiones, aplica un perfil editable, muestra diagnósticos y cobertura, compara ejecuciones y exporta HTML y JSON. Las [pruebas dirigidas](trazabilidad-requisitos.md) incluyen errores, dependencias ausentes, filtros e informes parciales. |
| Ayuda de IA | Integración probada con un modelo local en tres respuestas reales de E01 y T02. El equipo comunicó que una tercera persona aceptó la muestra; falta archivar sus valoraciones por dimensión. Las diez reglas tienen una prueba funcional de solicitud con proveedor controlado; no se ha medido la calidad de sus respuestas reales. |

La herramienta distingue `cumple`, `incumple`, `no_evaluable` y `no_aplicable`. Un fallo interno aparece por separado. Una dependencia ausente o un error capaz de ocultar un vínculo impide declarar que ese vínculo no existe.

## Límites de la entrega

Las conclusiones corresponden a las construcciones y modelos ensayados; no acreditan conformidad general con todo SysML v2 ni mejora de productividad frente a una revisión manual. El arranque con un paquete oficial ya extraído se comprobó en este equipo; la descarga automática en otro equipo sigue pendiente de prueba. El JAR y las bibliotecas no se redistribuyen con el repositorio.

Consulta el [estado de aceptación](aceptacion-implementacion.md) para los resultados cuantitativos y la [trazabilidad de requisitos](trazabilidad-requisitos.md) para las pruebas y límites de cada criterio.

## Documentación

- [Manual de usuario](manual-usuario.md)
- [Requisitos](requisitos.md) y [alcance implementado](alcance-implementacion.md)
- [Aceptación de la implementación](aceptacion-implementacion.md) y [trazabilidad](trazabilidad-requisitos.md)
- [Criterios del analizador](criterios-aceptacion-analizador.md), [ensayos del prototipo](ensayos-del-prototipo.md) y [batería de datos](bateria-aceptacion-datos.md)
- [Planteamiento del proyecto](planteamiento.md) e [inventario de licencias](inventario-licencias-jar.md)
