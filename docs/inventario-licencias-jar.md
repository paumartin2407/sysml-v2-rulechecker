# Inventario de licencias del JAR del piloto

**Objeto:** `jupyter-sysml-kernel-0.62.0-all.jar` de la distribución 2026-08. SHA-256: `b1ad9d64b1f0c75730facf25a5e2856bc9df2bb4bd39476df2fdf5ae68cd9350`. El paquete del piloto contiene `LICENSE` (EPL-2.0); [el proyecto de distribución](https://github.com/Systems-Modeling/SysML-v2-Release/tree/2026-08) identifica EPL-2.0 para el software y las bibliotecas. El JAR incluye además `META-INF/LICENSE.txt` (Apache-2.0) y `META-INF/NOTICE.txt` (aviso de Apache Commons Lang).

El inventario [JSON](inventario-licencias-jar.json) se obtiene de los POM, `pom.properties`, licencias y avisos **incrustados**. Para reproducirlo:

```powershell
powershell -NoProfile -File motor/inventariar-licencias.ps1 -Jar <ruta-al-jar> -Salida docs/inventario-licencias-jar.json
```

| Componente con POM incrustado | Versión en `pom.properties` | Licencia declarada en ese POM |
|---|---:|---|
| `org.omg.sysml:jupyter-sysml-kernel` | 0.62.0 | Sin declaración en el POM; EPL-2.0 según el paquete |
| `com.google.code.findbugs:jsr305` | 3.0.2 | Apache-2.0 |
| `com.google.code.gson:gson` | 2.8.6 | Sin declaración en el POM incrustado |
| `com.squareup.okhttp3:logging-interceptor` | 3.14.7 | Sin declaración en el POM incrustado |
| `com.squareup.okhttp3:okhttp` | 3.14.7 | Sin declaración en el POM incrustado |
| `com.squareup.okio:okio` | 1.17.2 | Sin declaración en el POM incrustado |
| `io.gsonfire:gson-fire` | 1.8.4 | Apache-2.0 |
| `io.swagger:swagger-annotations` | 1.5.24 | Sin declaración en el POM incrustado |
| `org.apache.commons:commons-lang3` | 3.10 | Sin declaración en el POM incrustado; JAR con licencia y aviso Apache |
| `org.threeten:threetenbp` | 1.4.3 | BSD-3-Clause |
| `org.zeromq:jeromq` | 0.5.1 | MPL-2.0 |
| `eu.neilalexander:jnacl` | 1.0.0 | BSD-2-Clause |

Los proyectos originales publican licencias para [Gson](https://github.com/google/gson/blob/main/LICENSE) y [Swagger Core](https://github.com/swagger-api/swagger-core/tree/1.5), pero esa evidencia de proyecto no acredita por sí sola el contenido exacto del JAR empaquetado. El POM raíz declara `gson:2.12.1` y `commons-lang3:3.18.0`, mientras sus `pom.properties` incrustados indican `2.8.6` y `3.10`: **no se deben interpretar esas versiones incrustadas como un listado definitivo de las clases incluidas**.

**Estado de distribución: pendiente.** El JAR agrupa miles de clases `org/eclipse`, `net/sourceforge`, `com/google`, `com/ibm`, `com/sun`, `org/apache` e `io/github` sin POM individual conservado. El inventario de 12 POM no es un SBOM completo. Antes de redistribuir este JAR hay que obtener el árbol de dependencias del artefacto exacto o un SBOM del proveedor, conciliar las versiones discordantes, identificar la licencia de cada componente realmente incorporado y adjuntar los textos y avisos exigidos. El uso local del analizador no depende de cerrar esa revisión de distribución.
