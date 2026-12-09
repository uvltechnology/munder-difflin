$taskVideoRoot = $PSScriptRoot
$taskToolchain = Get-Content -LiteralPath (Join-Path $taskVideoRoot 'toolchain.json') -Raw | ConvertFrom-Json
$env:PATH = $taskToolchain.ffmpeg.directory + ';' + (Join-Path $taskVideoRoot 'runtime\whisper-cpp-v1.8.2\Release') + ';' + $env:PATH
$env:LOGICA_VIDEO_ROOT = $taskVideoRoot
$env:LOGICA_VIDEO_PYTHON = Join-Path $taskVideoRoot 'runtime\python-env\Scripts\python.exe'
$env:PYTHONUTF8 = '1'
