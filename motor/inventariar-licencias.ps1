param(
  [Parameter(Mandatory=$true)][string]$Jar,
  [string]$Salida
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$jarPath = (Resolve-Path -LiteralPath $Jar).Path
$zip = [System.IO.Compression.ZipFile]::OpenRead($jarPath)
try {
  function Read-Entry([string]$name) {
    $entry = $zip.GetEntry($name)
    if ($null -eq $entry) { return $null }
    $reader = [System.IO.StreamReader]::new($entry.Open())
    try { return $reader.ReadToEnd() } finally { $reader.Dispose() }
  }
  $components = @($zip.Entries | Where-Object { $_.FullName -match '^META-INF/maven/[^/]+/[^/]+/pom.xml$' } | ForEach-Object {
    $parts = $_.FullName -split '/'
    $xml = [xml](Read-Entry $_.FullName)
    $properties = Read-Entry ('META-INF/maven/{0}/{1}/pom.properties' -f $parts[2],$parts[3])
    $version = $null
    if ($properties -match '(?m)^version=(.+)\r?$') { $version = $Matches[1].Trim() }
    $licenses = @($xml.project.licenses.license | Where-Object { $_.name } | ForEach-Object {
      [ordered]@{ nombre = [string]$_.name; url = [string]$_.url }
    })
    [ordered]@{
      grupo = $parts[2]; artefacto = $parts[3]; version_metadatos = $version
      licencias_pom = $licenses; ruta_pom = $_.FullName
    }
  } | Sort-Object grupo,artefacto)
  $rootPom = [xml](Read-Entry 'META-INF/maven/org.omg.sysml/jupyter-sysml-kernel/pom.xml')
  $declared = @($rootPom.project.dependencies.dependency | ForEach-Object {
    [ordered]@{ grupo = [string]$_.groupId; artefacto = [string]$_.artifactId; version_declarada = [string]$_.version }
  })
  $prefixes = @($zip.Entries | Where-Object { $_.FullName -match '\.class$' } |
    Group-Object { ($_.FullName -split '/')[0..1] -join '/' } | Sort-Object Count -Descending |
    Select-Object -First 20 | ForEach-Object { [ordered]@{ prefijo = $_.Name; clases = $_.Count } })
  $inventory = [ordered]@{
    jar_sha256 = (Get-FileHash -LiteralPath $jarPath -Algorithm SHA256).Hash.ToLowerInvariant()
    metodo = 'Metadatos incrustados en el JAR; no equivalen a un SBOM completo ni acreditan la versión de cada clase'
    licencias_y_avisos_incrustados = @($zip.Entries | Where-Object { $_.FullName -match '^META-INF/(LICENSE|NOTICE)' } | ForEach-Object { $_.FullName })
    componentes_con_pom = $components
    dependencias_declaradas_pom_raiz = $declared
    prefijos_clases_mas_frecuentes = $prefixes
  }
  $json = ConvertTo-Json -InputObject $inventory -Depth 12
  if ($Salida) { [IO.File]::WriteAllText($ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Salida), $json + "`n", [Text.UTF8Encoding]::new($false)) }
  else { $json }
} finally { $zip.Dispose() }
