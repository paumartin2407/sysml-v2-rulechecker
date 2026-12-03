# Batería de aceptación de datos

La decisión y el cotejo de las diez reglas están en [`docs/04-bateria-aceptacion-datos.md`](../../docs/04-bateria-aceptacion-datos.md). Este directorio conserva las extracciones originales de 14 revisiones y cuatro controles dirigidos adicionales. `evidencia.json` contiene los controles originales; `evidencia-dirigida.json`, los hechos nuevos. Los estados esperados de los controles **no son resultados de las ocho reglas aún no implementadas**.

## Reproducir los cuatro controles dirigidos en Windows

Se necesitan JDK 21, Node.js, el JAR piloto 0.62.0, las 94 bibliotecas y `sysmlv2.exe` 0.11.3. Los scripts verifican hashes de los binarios y bibliotecas fijados en `config/lenguaje.json`.

```powershell
node prototipo/hito-reglas/probar_criterios_dirigidos.mjs <ruta-jar> <ruta-sysml.library> <ruta-sysmlv2.exe>
node prototipo/hito-reglas/verificar_criterios_dirigidos.mjs
```

El primer comando genera o actualiza las cuatro carpetas de `casos/` y sus `analizadores.json`. El segundo comprueba hashes, extremos, tipos, propietarios y diagnósticos; regenera `evidencia-dirigida.json`.

## Repetir el ensayo de instalación aislada

```powershell
node prototipo/hito-reglas/probar_entorno_limpio.mjs <pilot-package> <ruta-sysmlv2.exe> <directorio-nuevo>
```

El destino debe no existir. El script copia JAR, bibliotecas, ejecutable, licencias y el dron `base` de cuatro archivos, verifica hashes, compila `Inspector.java` y analiza el modelo desde esa copia. Escribe `instalacion-limpia.json`. Si Windows bloquea la copia ejecutable de toolkit, lo registra y continúa con el piloto. Para medir toolkit desde su ubicación original contra las bibliotecas y el dron copiados:

```powershell
node prototipo/hito-reglas/medir_toolkit_original.mjs <ruta-sysmlv2.exe-original> <directorio-nuevo>
```

Ese segundo comando actualiza el informe; **no acredita instalación limpia del ejecutable de toolkit**. Los tiempos son de una ejecución en el equipo probado. El directorio aislado, que contiene binarios grandes, queda fuera del repositorio.
