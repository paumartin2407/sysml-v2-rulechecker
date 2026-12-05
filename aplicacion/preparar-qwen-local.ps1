param([string]$Ollama = 'ollama')

$ErrorActionPreference = 'Stop'
& $Ollama pull 'qwen3.5:9b-q4_K_M'
if ($LASTEXITCODE -ne 0) { throw 'No se pudo descargar Qwen3.5-9B Q4_K_M' }

$definition = & $Ollama show --modelfile 'qwen3.5:9b-q4_K_M'
if ($LASTEXITCODE -ne 0) { throw 'No se pudo consultar el Modelfile del modelo' }
$firstFrom = $definition | Where-Object { $_ -match '^FROM ' } | Select-Object -First 1
if (-not $firstFrom) { throw 'El modelo no publica el archivo GGUF' }
$blob = $firstFrom.Substring(5).Trim()
if (-not (Test-Path -LiteralPath $blob -PathType Leaf)) { throw 'No se encuentra el archivo GGUF' }
$license = & $Ollama show --license 'qwen3.5:9b-q4_K_M'
if ($LASTEXITCODE -ne 0 -or -not $license) { throw 'No se pudo consultar la licencia del modelo' }
$licenseText = ($license -join "`n").Trim()
if ($licenseText.Contains('"""')) { throw 'La licencia contiene un delimitador no admitido' }

# La primera capa es el GGUF de texto; la segunda es el proyector de imagen.
# El enlace duro evita copiar varios GB y permanece en el mismo volumen.
$models = Split-Path (Split-Path $blob -Parent) -Parent
$cache = Join-Path $models 'sysml-qwen-text'
New-Item -ItemType Directory -Force -Path $cache | Out-Null
$gguf = 'qwen3.5-9b-text-q4-' + [System.IO.Path]::GetFileName($blob) + '.gguf'
$link = Join-Path $cache $gguf
if (-not (Test-Path -LiteralPath $link)) {
  New-Item -ItemType HardLink -Path $link -Target $blob | Out-Null
}
$modelfile = Join-Path $cache 'Modelfile'
$contents = "FROM ./$gguf`nTEMPLATE {{ .Prompt }}`nRENDERER qwen3.5`nPARSER qwen3.5`n" +
  'LICENSE """' + "`n" + $licenseText + "`n" + '"""' + "`n"
[System.IO.File]::WriteAllText($modelfile, $contents, [System.Text.UTF8Encoding]::new($false))
& $Ollama create 'qwen3.5:9b-text-q4' -f $modelfile
if ($LASTEXITCODE -ne 0) { throw 'No se pudo crear el modelo local de texto' }
Write-Output 'Modelo local disponible: qwen3.5:9b-text-q4'
