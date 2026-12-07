# Comparación reproducible con sysml-toolkit

Esta carpeta repite, con el ejecutable de **sysml-toolkit 0.11.3 para Windows x86-64**, el modelo y las mutaciones de `prototipo/evaluacion-piloto`. Contiene el modelo base, los scripts y las salidas observadas, no el ejecutable ni las bibliotecas. Los hashes de los cuatro modelos se comprueban sobre texto UTF-8 normalizado, para detectar diferencias de contenido y admitir diferencias de saltos de línea o BOM.

## Preparar y ejecutar

1. Descargar y descomprimir [sysml-toolkit v0.11.3](https://github.com/Open-MBEE/sysml-toolkit/releases/tag/v0.11.3), paquete `sysmlv2-0.11.3-x86_64-pc-windows-msvc.zip`. Su SHA-256 es `0b9105ac6201f721ce951fcb42745812cc24de01c5cc49a88912b7cadd044754`; el script verifica también el hash del ejecutable.
2. Descomprimir las bibliotecas del [piloto 2026-08](https://github.com/Systems-Modeling/SysML-v2-Pilot-Implementation/releases/tag/2026-08), las mismas usadas en la evaluación anterior. El script comprueba su huella.
3. Con Python 3.9+ y desde la raíz del repositorio:

```powershell
python prototipo/comparacion-toolkit/evaluar.py --toolkit "C:/ruta/sysmlv2.exe" --biblioteca "C:/ruta/sysml/sysml.library" --salida comparacion.json
```

Se pueden seleccionar casos con `--casos base duplicado`. El script crea archivos temporales bajo el directorio actual, que debe ser escribible; desactiva la caché de biblioteca y elimina variables de contexto ambiental del analizador para que no añadan archivos o bibliotecas ocultos. Comprueba las versiones, ejecuta `check` con salida JSON y, según el caso, `convert --to full-json`, `describe`, `parse --ast` y `check --strict`. Guarda diagnósticos, códigos de salida, tiempos orientativos y los grafos exportados. `resultados.json` contiene una ejecución observada; los tiempos no son un benchmark.

Para repetir con el piloto **exactamente la variante multifichero de referencia inválida** (además de los otros resultados guardados en la evaluación anterior):

```powershell
python prototipo/comparacion-toolkit/piloto_referencia.py --jar "C:/ruta/sysml/jupyter-sysml-kernel-0.62.0-all.jar" --biblioteca "C:/ruta/sysml/sysml.library" --salida piloto-referencia.json
```

Si Java no está en el PATH, añadir `--java "C:/ruta/jdk/bin/java.exe" --javac "C:/ruta/jdk/bin/javac.exe"`. Esta prueba reutiliza `Inspector.java` de la carpeta hermana `evaluacion-piloto`; los resultados observados están en `piloto-referencia.json`.

## Cómo interpretar los resultados

`check` devuelve por defecto código 0 para referencias sin resolver clasificadas como advertencias; `--strict` devuelve 1 ante cualquier advertencia. El consumidor debe leer diagnósticos y gravedad, no solo el código de salida. `convert` puede devolver JSON con una referencia a un ID cuyo destino no aparece en el grafo cuando falta una dependencia; tampoco debe tratarse un ID como prueba de resolución. Los IDs de bibliotecas externas pueden legítimamente no estar en la exportación del modelo, por lo que para decidir se necesitan además origen y diagnósticos. La conexión incompleta produce error en `check` y `convert`, aunque `parse --ast` entrega un árbol sintáctico parcial; no se ha probado que el árbol baste para evaluar los extremos semánticos.

El [resumen de ensayos](../../docs/ensayos-del-prototipo.md) y la [batería de datos](../../docs/bateria-aceptacion-datos.md) relacionan las observaciones con los criterios. Estos scripts investigan el analizador y no implementan las reglas de la aplicación.
