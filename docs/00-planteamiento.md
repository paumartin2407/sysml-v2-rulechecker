# sysml-v2-rulechecker

> Planteamiento original del proyecto. Las frases de planificación describen el momento en que se redactó; el [estado vigente de la implementación](aceptacion-implementacion.md) y la [trazabilidad](trazabilidad-requisitos.md) recogen las pruebas posteriores.

**Digitalización de Ingeniería de Sistemas Complejos · UC3M**  
**Proyecto 7:** verificación y validación inteligente de modelos SysML v2  

## Ficha del planteamiento

| Campo | Nuestra propuesta |
|---|---|
| Títulos candidatos | `sysml-v2-rulechecker`; `sysml-v2-quality-checker`; `sysml-v2-tracecheck` |
| Nombre elegido | `sysml-v2-rulechecker`: indica que la herramienta comprueba reglas concretas. |
| Área | Ingeniería de sistemas basada en modelos (MBSE). |
| Tema | Herramienta para revisar modelos SysML v2 con reglas y explicar los problemas detectados con ayuda de IA. |
| Síntoma | Al revisar un modelo pueden pasar desapercibidas referencias incorrectas o relaciones que faltan entre requisitos, componentes y pruebas. |
| Causa | Las comprobaciones que queremos hacer no están reunidas en un proceso automático que indique qué regla falla y dónde. |
| Interés | Facilitar una revisión temprana y mostrar al modelador por qué se ha señalado cada problema. |
| Consecuencias de no resolverlo | Habrá que repetir revisiones manuales y algunos problemas podrían descubrirse tarde, cuando corregirlos cueste más. Son riesgos que todavía no hemos medido. |
| Beneficios de resolverlo | Obtener avisos localizables y resultados que se puedan comprobar y repetir. El ahorro de tiempo para una persona queda sin evaluar. |
| Trabajos existentes | Hay propuestas de validación con reglas, patrones e IA. Su búsqueda y comparación están pendientes de completar por el grupo. |
| Solución propuesta | Leer un conjunto acotado de modelos SysML v2, aplicar reglas, mostrar cada problema con su evidencia y usar IA para explicarlo. Después se podrá analizar de nuevo el modelo corregido. |
| Hipótesis | En el subconjunto SysML v2 declarado, las reglas podrán clasificar correctamente casos etiquetados de estructura y trazabilidad, conservar evidencia reproducible y evitar un incumplimiento cuando falte información necesaria. |
| Parámetros para corroborarla | Correspondencia con los estados esperados, evidencia, cobertura del ámbito y reproducibilidad sobre modelos etiquetados. Sensibilidad, avisos falsos y tiempo de ejecución se informarán de forma descriptiva. |
| Estándares implicados | SysML v2 y KerML. La Systems Modeling API se usaría si resulta útil para leer los modelos. |

## Resumen

Revisar a mano un modelo SysML v2 puede llevar tiempo y dejar problemas sin detectar.  
Queremos crear una herramienta que compruebe reglas concretas de estructura y trazabilidad.  
Cada aviso mostrará qué se ha encontrado y en qué parte del modelo.  
La IA ayudará a explicar los avisos, pero no decidirá si una regla se cumple.  
Empezaremos por las partes de SysML v2 que podamos leer con fiabilidad.  
Compararemos los resultados con una referencia preparada antes de la ejecución final.
Mediremos aciertos, errores, cobertura y reproducibilidad en esos modelos.

## Introducción

Nuestro trabajo se sitúa en el área de la ingeniería de sistemas basada en modelos. Al revisar modelos SysML v2 pueden pasar desapercibidas referencias incorrectas o relaciones ausentes. Abordamos la falta de una comprobación conjunta y automática de las reglas elegidas para este proyecto, con resultados fáciles de localizar. El objetivo es crear una herramienta que haga esas comprobaciones y ayude a revisar sus resultados. La hipótesis es que, dentro de un subconjunto declarado del lenguaje, podrá clasificar correctamente casos conocidos, mostrar evidencia comprobable y declarar incertidumbre cuando falten datos necesarios.

Detectar y entender problemas durante la revisión puede ayudar a corregirlos antes de que se propaguen. Sin esta herramienta habrá que seguir aplicando las comprobaciones por otros medios. El beneficio que sí evaluaremos será obtener resultados localizables, repetibles y fieles a las reglas; no mediremos el ahorro de tiempo humano. Compararemos trabajos existentes sobre validación de modelos e IA. La solución aplicará reglas para detectar problemas y usará IA para explicarlos a partir de la evidencia encontrada. La evaluación contrastará los resultados con una referencia etiquetada y publicará también sus errores y límites de cobertura.

## Hipótesis

**Si** aplicamos las reglas al subconjunto declarado de modelos SysML v2, **entonces** la herramienta asignará el estado esperado a las comprobaciones del conjunto de evaluación previamente etiquetado, mostrará evidencia rastreable para cada decisión y usará `no_evaluable` cuando una dependencia o referencia necesaria impida decidir.

La hipótesis se considerará respaldada **solo en el conjunto ensayado** si todas las comprobaciones obligatorias predefinidas coinciden con la referencia y las ejecuciones repetidas conservan los mismos estados y evidencias. Se incluirán casos reservados antes de la ejecución final, además de los usados durante el desarrollo. Cualquier discrepancia se informará y evitará declarar cumplido ese criterio. No se inferirá rapidez de revisión, utilidad para usuarios ni precisión general en modelos no probados.

## Objetivos

**Objetivo general.** Desarrollar y evaluar una herramienta que detecte problemas de estructura y trazabilidad en modelos SysML v2 mediante reglas y ayude a revisarlos con explicaciones basadas en los resultados obtenidos.

| ID | Objetivo específico | Resultado observable en el repositorio | Criterio de aceptación | Traza a |
|---|---|---|---|---|
| OE1 | Analizar trabajos sobre validación de SysML y uso de IA. | Búsquedas y comparación de trabajos. | Se documentan seis trabajos, incluidos tres artículos y una herramienta, consultando dos bases bibliográficas y comprobando sus DOI o URL. | Causa y trabajos existentes. |
| OE2 | Diseñar las reglas, el alcance y la estructura de la herramienta. | Descripción de las reglas y diseño de la herramienta. | Cada regla indica cuándo se aplica, qué detecta y qué ejemplos la cumplen o incumplen. | Causa y solución. |
| OE3 | Implementar la lectura de modelos, las reglas y las explicaciones. | Código, modelos de ejemplo y pruebas. | La herramienta lee un modelo SysML v2 del alcance elegido, produce resultados repetibles y explica avisos que realmente ha generado. | Solución. |
| OE4 | Evaluar la corrección, cobertura y reproducibilidad de las reglas en modelos etiquetados. | Conjunto de evaluación, resultados y discrepancias. | Se contrastan estados y evidencias con la referencia fijada, se repite la ejecución y se informan las limitaciones sin atribuir mejoras de productividad. | Hipótesis y parámetros. |

Usaremos OE1–OE4 también en los hitos o épicas de GitHub y, más adelante, en requisitos y pruebas. **Estos objetivos aún deben validarse con el profesor.**

## Estado de la cuestión preliminar

**Cómo buscamos (22/10/2026).** Empezamos por validación de SysML v2 y después buscamos trabajos sobre IA y herramientas disponibles. Consultamos registros de IEEE Xplore y Wiley/INCOSE mediante búsquedas web limitadas a sus dominios; no usamos la búsqueda avanzada de esas bases. Elegimos cuatro artículos y dos herramientas relacionados con el problema. Cada código B1–B6 conecta una búsqueda con una fila de la comparación.

| ID | Fuente y consulta realizada | Trabajo obtenido |
|---|---|---|
| B1 | IEEE Xplore: `site:ieeexplore.ieee.org "SysML v2" validation metamodel`; [registro editorial](https://ieeexplore.ieee.org/document/11077130/). | Cibrián et al. (2025). |
| B2 | Búsqueda por título: `"Automated Semantic Fault Localization in SysML v2" Al-Shami`; [portal de Aalto](https://research.aalto.fi/en/publications/automated-semantic-fault-localization-in-sysml-v2-a-human-in-the-/) y [registro en Wiley/INCOSE](https://incose.onlinelibrary.wiley.com/doi/10.1002/iis2.70189). | Al-Shami et al. (2026). |
| B3 | Búsqueda por título: `"AI-Driven Consistency of SysML Diagrams" Sultan Apvrille MODELS 2024`; [texto de los autores](https://perso.telecom-paristech.fr/apvrille/docs/models2024_sultan.pdf), con referencia a la publicación en ACM. | Sultan y Apvrille (2024). |
| B4 | Wiley/INCOSE: `site:incose.onlinelibrary.wiley.com "Verification and Validation of SysML Models" Hecht Chen`; [registro editorial](https://incose.onlinelibrary.wiley.com/doi/full/10.1002/j.2334-5837.2021.00857.x). | Hecht y Chen (2021). |
| B5 | GitHub: `site:github.com/Systems-Modeling/SysML-v2-Pilot-Implementation SysML v2 pilot`; [repositorio](https://github.com/Systems-Modeling/SysML-v2-Pilot-Implementation). | Implementación piloto de SysML v2. |
| B6 | Zenodo: `site:zenodo.org/records "Pattern-Based Validation of SysML v2 Models with Refinery"`; [artefacto, versión 2](https://zenodo.org/records/19297800). | Bajczi y Tóth (2026). |

**Comparación de trabajos.**

La tabla resume qué aporta cada trabajo y qué queda por explorar en nuestra propuesta.

| Trabajo | Enfoque | Estándares o lenguaje | Relación con nuestro problema | DOI o URL |
|---|---|---|---|---|
| **B1** Cibrián et al. (2025), *Ensuring Semantic Consistency in SysML v2 Models Through Metamodel-Driven Validation* | Comprueba modelos con reglas derivadas del metamodelo y sugiere correcciones de erratas en atributos. | SysML v2. | Ya detecta errores de modelo. Queremos estudiar avisos de trazabilidad, explicarlos con evidencia y contrastarlos con casos etiquetados. | [10.1109/ACCESS.2025.3587786](https://doi.org/10.1109/ACCESS.2025.3587786) |
| **B2** Al-Shami et al. (2026), *Automated Semantic Fault Localization in SysML v2* | Entrena un modelo de lenguaje para localizar fallos y proponer cambios. | SysML v2. | Estudia sobre todo fallos de interfaces creados para la evaluación. Nosotros partimos de reglas explícitas y no entrenaremos un modelo de reparación. | [10.1002/iis2.70189](https://doi.org/10.1002/iis2.70189) |
| **B3** Sultan y Apvrille (2024), *AI-Driven Consistency of SysML Diagrams* | Combina reglas e IA para detectar y corregir diferencias entre diagramas. | SysML, diagramas de casos de uso y bloques. | Trabaja con diagramas gráficos; nuestra propuesta se centra en modelos textuales SysML v2 y en explicar avisos producidos por reglas. | [10.1145/3640310.3674079](https://doi.org/10.1145/3640310.3674079) |
| **B4** Hecht y Chen (2021), *Verification and Validation of SysML Models* | Propone adaptar a cada proyecto una lista de comprobaciones manuales y automáticas. | SysML. | Nos sirve como antecedente para elegir reglas; evaluaremos una herramienta concreta sobre SysML v2. | [10.1002/j.2334-5837.2021.00857.x](https://doi.org/10.1002/j.2334-5837.2021.00857.x) |
| **B5** Implementación piloto de SysML v2, OMG Systems Modeling Community | Ofrece herramientas del lenguaje y modelos de ejemplo. | SysML v2 y KerML. | Debemos comprobar qué errores detecta ya y si podemos aprovechar su lectura de modelos. | [Repositorio](https://github.com/Systems-Modeling/SysML-v2-Pilot-Implementation) |
| **B6** Bajczi y Tóth (2026), *Pattern-Based Validation of SysML v2 Models with Refinery* | Aplica patrones de validación a modelos obtenidos mediante la API. | SysML v2 API. | Es la herramienta más cercana para comparar nuestras reglas. Debemos revisar también cómo muestra la evidencia y si evalúa su utilidad para usuarios. | [10.5281/zenodo.19297800](https://doi.org/10.5281/zenodo.19297800) |

**Comprobación de referencias (07/12/2026).** Se contrastaron los metadatos de [IEEE Xplore para B1](https://ieeexplore.ieee.org/document/11077130/) y los registros de [Wiley/INCOSE para B2](https://incose.onlinelibrary.wiley.com/doi/10.1002/iis2.70189) y [B4](https://incose.onlinelibrary.wiley.com/doi/full/10.1002/j.2334-5837.2021.00857.x); sus títulos y DOI coinciden con la tabla. El DOI de [B3](https://doi.org/10.1145/3640310.3674079), el [repositorio B5](https://github.com/Systems-Modeling/SysML-v2-Pilot-Implementation) y el [registro Zenodo B6](https://zenodo.org/records/19297800) también resuelven a los trabajos indicados. Son cuatro artículos y dos herramientas o artefactos de herramienta. La identificación se hizo mediante búsquedas web y consulta de registros editoriales, sin búsqueda avanzada dentro de las bases ni revisión sistemática de exhaustividad.

**Diferencia que queremos comprobar.** Proponemos unir reglas claras, avisos con evidencia y explicaciones de IA, y verificar sobre modelos etiquetados si las decisiones son correctas y reproducibles. Una evaluación de utilidad para personas quedaría como trabajo posterior.

## Propuesta técnica

Trabajaremos con componentes, atributos, requisitos y las relaciones de satisfacción, verificación y conexión admitidas por las reglas. El [prototipo de selección](04-bateria-aceptacion-datos.md) ya eligió la implementación piloto de SysML v2 para leer esos modelos, con límites explícitos de cobertura. La implementación deberá conservar elementos, relaciones, diagnósticos y dependencias sin presentar como incumplimiento lo que no pueda evaluarse.

Cada aviso mostrará la regla aplicada, el elemento afectado, dónde está y qué evidencia lo respalda. Una relación de verificación ausente se señalará como posible problema de trazabilidad según las reglas acordadas; no significa necesariamente que el modelo incumpla SysML v2. La IA explicará los avisos a partir de estos datos y podrá sugerir qué revisar.

## Validación de la propuesta

**Caso de estudio:** un dron pequeño descrito en varios archivos, con componentes, requisitos y casos de verificación. Prepararemos variantes correctas, defectuosas y con dependencias o referencias incompletas para cada regla, además de casos no aplicables cuando corresponda. Separaremos los ejemplos usados para desarrollar las reglas de variantes reservadas para la evaluación final. La referencia de cada caso se fijará a partir del modelo y de la ficha de regla, antes de ejecutar la versión final de la herramienta.

**Procedimiento:** congelaremos modelos, dependencias, políticas y versiones de reglas. Registraremos para cada comprobación el estado esperado y su justificación sin usar como referencia la salida de la herramienta. Ejecutaremos la misma revisión más de una vez y compararemos estados, evidencias y motivos de `no_evaluable` con la referencia. Publicaremos todas las discrepancias, los casos fuera de cobertura y quién estableció las etiquetas; si no hubo revisión independiente de estas, lo indicaremos.

| Medida | Cálculo y uso |
|---|---|
| Concordancia de estados | Comprobaciones cuyo estado obtenido coincide con el esperado / comprobaciones etiquetadas, por regla y en total. Todas las comprobaciones obligatorias predefinidas deberán coincidir para aceptar la batería. |
| Cobertura | Comprobaciones evaluables, no evaluables, no aplicables y fuera del subconjunto, con sus causas. Evita mejorar la concordancia omitiendo casos difíciles. |
| Sensibilidad y avisos falsos | Informaremos detecciones correctas, defectos omitidos y avisos sin defecto, con denominadores y criterios de correspondencia. Serán resultados descriptivos del conjunto, sin umbrales de productividad o precisión general. |
| Reproducibilidad | Con la misma revisión y configuración, los estados y evidencias deterministas deberán coincidir en ejecuciones repetidas. |
| Tiempo de ejecución | Podrá medirse como característica técnica del programa, indicando equipo, modelo y número de repeticiones; no se comparará con tiempos de revisión humana. |

Publicaremos el tamaño y composición del conjunto, los resultados por regla, las limitaciones y cualquier cambio posterior al protocolo. Las explicaciones de IA se revisarán aparte por fidelidad a la evidencia, claridad y utilidad aparente; una revisión del equipo no demostrará utilidad para usuarios externos.

## Estándares implicados

- **SysML v2:** lenguaje de los modelos que vamos a analizar. Indicaremos qué partes admite la herramienta.
- **KerML:** base de SysML v2 que consultaremos para interpretar los elementos utilizados.
- **Systems Modeling API:** posible forma de acceder a los modelos, si elegimos una herramienta que la utilice.

Distinguiremos las reglas del lenguaje de las reglas de calidad que definamos para el caso de estudio.

## Declaración de uso de IA

Durante la preparación de este documento se ha utilizado inteligencia artificial generativa como herramienta de apoyo, para organizar y redactar. El grupo revisará y asumirá la responsabilidad del contenido antes de la entrega.
