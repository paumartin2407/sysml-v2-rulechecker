# Adaptador experimental y reglas E01 y T02

Prototipo por línea de comandos sobre la implementación piloto SysML v2 **2026-08 / 0.62.0** y JDK 21. El adaptador usa Xtext/EMF para leer modelos, pero las reglas operan sobre una representación JSON propia. No es todavía el informe de producción C-SAL ni una implementación completa de SysML v2.

## Preparación

Descargar y descomprimir `jupyter-sysml-kernel-0.62.0.zip` de la [versión oficial 2026-08](https://github.com/Systems-Modeling/SysML-v2-Pilot-Implementation/releases/tag/2026-08). Se necesitan Python 3.9 o posterior y JDK 21 (`java` y `javac`). El programa comprueba la huella del JAR y de los 94 archivos de biblioteca de esta distribución; no usa dependencias de Python externas.

Desde la raíz del repositorio:

```powershell
python prototipo/adaptador/analizar.py --revision prototipo/adaptador/casos/valido/revision.json --jar "C:/ruta/sysml/jupyter-sysml-kernel-0.62.0-all.jar" --biblioteca "C:/ruta/sysml/sysml.library" --salida informe.json
```

Si el JDK no está en el PATH de la sesión, añadir `--java "C:/ruta/jdk/bin/java.exe" --javac "C:/ruta/jdk/bin/javac.exe"`. La compilación temporal ocurre en el directorio desde el que se ejecuta el comando, por lo que debe ser escribible. La salida usa UTF-8. La aplicación devuelve 0 cuando ha producido el informe, incluso si contiene incumplimientos o comprobaciones no evaluables; devuelve 2 si no puede analizar o escribir. Los fallos técnicos se informan en stderr y no se convierten en resultados del modelo.

## Manifiesto y ámbito

El manifiesto está junto a los modelos y declara **todos** los archivos que constituyen la revisión, incluidas las dependencias del usuario. Las rutas son relativas al directorio del manifiesto, deben acabar en `.sysml` y no pueden escapar de él. Ejemplo:

```json
{
  "archivos": ["modelo.sysml", "ensayo.sysml"],
  "ambito_completo": true,
  "politica_t02": ["ModeloDron::autonomia"]
}
```

`ambito_completo` es una **declaración de quien prepara la revisión**, no una comprobación automática de que no falte nada. Solo debe activarse cuando se han incluido todos los archivos y dependencias necesarios para evaluar el subconjunto. Un archivo declarado ausente o una importación sin resolver hace que el ámbito sea incompleto; una falta no declarada puede ser imposible de detectar. Una lista de política vacía no obliga a ningún requisito. Los nombres de la política son cualificados y deben identificar un único requisito interpretado.

Para T02, la política de este prototipo solo considera la forma explícita `verification ... { objective { verify requisito; } }`. Es una condición de uso: otros tipos de vínculo o construcciones que pudieran verificar requisitos quedan fuera del ámbito admitido; no se puede afirmar su ausencia general. Para E01 se consideran exclusivamente los extremos explícitos de las relaciones de satisfacción y verificación representadas en el informe. Importaciones, tipos y demás referencias quedan fuera de la cobertura de E01, aunque sus diagnósticos puedan impedir una conclusión.

## Representación e identidad

El informe JSON `0.1.0` incluye versión y huellas de herramientas, revisión, configuración efectiva, cobertura, modelo, resultados, hallazgos, resumen y fallos. La revisión se identifica mediante SHA-256 de la lista ordenada de rutas declaradas y la huella del contenido de cada archivo; los archivos faltantes quedan registrados explícitamente. Los ID de elementos y relaciones combinan ruta relativa, metatipo y desplazamiento dentro de esa revisión; si falta posición usan el fragmento de recurso de EMF. Son identificadores **locales a la revisión**, no identificadores estables entre cambios de texto.

Los elementos y relaciones tienen tipo, nombre cuando existe, archivo y posición disponible. Las relaciones contienen identificadores de extremos; las referencias contienen rol, relación de origen, destino o `null` y estado. La posición de la referencia es la de su relación de origen, no necesariamente la posición exacta del nombre referenciado. Los diagnósticos Xtext conservan código, severidad, mensaje, archivo, línea, columna y desplazamiento cuando están disponibles. Un destino resuelto fuera del subconjunto representado se marca como `no_representada`; un proxy o destino sin identificar, como `no_resuelta`. Ninguno se considera inválido sin evidencia adicional. El proceso no inventa posiciones.

## Semántica de las reglas

- **E01:** una referencia representada resuelta cumple solo cuando el ámbito está declarado completo, no faltan archivos, no hay importaciones pendientes ni otras causas globales de incertidumbre y no hay errores que afecten a su relación. Un extremo no resuelto incumple únicamente cuando se declaró el ámbito completo, están presentes los archivos declarados, no hay errores de sintaxis ni importaciones sin resolver, hay un diagnóstico de enlace dentro de la relación que puede asociarse a ese único extremo no resuelto y no hay otros errores que hagan incierto el ámbito. Los demás casos son no evaluables. Esta clasificación no demuestra que el usuario haya enumerado todas las dependencias.
- **T02:** para cada requisito de la política que se identifique de forma única, se cuentan los vínculos admitidos que resuelven requisito y caso. Si la revisión está declarada completa, están los archivos y no hay errores ni vínculos de verificación pendientes de resolución, el resultado cumple con uno o más vínculos e incumple con cero. En caso contrario es no evaluable. La política vacía no genera comprobaciones; un nombre ausente o ambiguo genera un resultado no evaluable para ese contexto.

La decisión es conservadora: una advertencia de nombres ambiguos bloquea E01 y T02; un diagnóstico de error en cualquier archivo bloquea T02 para todo el ámbito, incluso si algunas comprobaciones podrían ser independientes. Aún no se ha implementado la delimitación fina de errores. Si no se obtiene ningún elemento utilizable se detienen las reglas. Los resultados no evaluables no se cuentan como favorables.

## Pruebas

Pruebas unitarias de reglas y manifiesto:

```powershell
python -m unittest discover -s prototipo/adaptador/tests -p "test_*.py" -v
```

Pruebas de integración con el JAR y las bibliotecas verificados:

```powershell
python prototipo/adaptador/tests/integracion.py --jar "C:/ruta/sysml/jupyter-sysml-kernel-0.62.0-all.jar" --biblioteca "C:/ruta/sysml/sysml.library"
```

Se pueden añadir `--java` y `--javac`. Se comprueban los estados esperados en modelo válido, multifichero, referencia inválida, vínculo ausente, dependencia ausente o recuperada, importación pendiente, error independiente y requisito duplicado. Las pruebas cubren este subconjunto, no toda la gramática. No se incluyen los binarios externos en el repositorio.
