param(
  [string]$Paquete,
  [string]$Datos,
  [switch]$SoloPreparar
)

$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$verifier = Join-Path $repo 'motor\verificar-instalacion.mjs'
$cacheRoot = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'sysml-v2-rulechecker'
$target = Join-Path $cacheRoot 'pilot-2026-08'
$url = 'https://github.com/Systems-Modeling/SysML-v2-Pilot-Implementation/releases/download/2026-08/jupyter-sysml-kernel-0.62.0.zip'
$archiveHash = '5a015ed3f2b3d2dae14e9c3fb9602d9e1fef5f9ce33cf396c422329405cc3cb2'

function Assert-UnderCache([string]$path) {
  $base = [System.IO.Path]::GetFullPath($cacheRoot).TrimEnd('\', '/') + [System.IO.Path]::DirectorySeparatorChar
  $full = [System.IO.Path]::GetFullPath($path)
  if (-not $full.StartsWith($base, [System.StringComparison]::OrdinalIgnoreCase)) {
    throw "Ruta temporal fuera de la caché prevista: $full"
  }
}

function Verify-Package([string]$base) {
  $jar = Join-Path $base 'sysml\jupyter-sysml-kernel-0.62.0-all.jar'
  $library = Join-Path $base 'sysml\sysml.library'
  & node $verifier $jar $library | Out-Host
  if ($LASTEXITCODE -ne 0) { throw 'El paquete del piloto no coincide con la versión fijada' }
  return @{ Jar = $jar; Library = $library }
}

if ($Paquete) {
  $packageRoot = (Resolve-Path -LiteralPath $Paquete).Path
} else {
  Assert-UnderCache $target
  if (-not (Test-Path -LiteralPath $target -PathType Container)) {
    New-Item -ItemType Directory -Force -Path $cacheRoot | Out-Null
    $temporary = Join-Path $cacheRoot ('descarga-' + [guid]::NewGuid().ToString('N'))
    Assert-UnderCache $temporary
    New-Item -ItemType Directory -Path $temporary | Out-Null
    try {
      $archive = Join-Path $temporary 'jupyter-sysml-kernel-0.62.0.zip'
      $extracted = Join-Path $temporary 'extraido'
      Write-Output "Descargando el piloto oficial 2026-08: $url"
      Invoke-WebRequest -Uri $url -OutFile $archive -UseBasicParsing
      if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -ine $archiveHash) {
        throw 'La huella del archivo descargado no coincide con la fijada'
      }
      Expand-Archive -LiteralPath $archive -DestinationPath $extracted
      $null = Verify-Package $extracted
      Assert-UnderCache $extracted
      Assert-UnderCache $target
      Move-Item -LiteralPath $extracted -Destination $target
    } finally {
      Assert-UnderCache $temporary
      if (Test-Path -LiteralPath $temporary) {
        Remove-Item -LiteralPath $temporary -Recurse -Force
      }
    }
  }
  $packageRoot = $target
}

$installed = Verify-Package $packageRoot
if ($SoloPreparar) {
  Write-Output 'Piloto preparado.'
  return
}

$arguments = @((Join-Path $repo 'aplicacion\servidor.mjs'), '--jar', $installed.Jar,
  '--biblioteca', $installed.Library)
if ($Datos) { $arguments += @('--datos', $Datos) }
& node @arguments
exit $LASTEXITCODE
