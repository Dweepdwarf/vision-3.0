# VISION — Start Local Kokoro-82M Voice Service (127.0.0.1:8880)
$ErrorActionPreference = "Stop"

$ServiceDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$VenvPython = Join-Path $ServiceDir ".venv\Scripts\python.exe"
$CacheDir = if ($env:KOKORO_CACHE_DIR) { $env:KOKORO_CACHE_DIR } else { Join-Path $env:LOCALAPPDATA "VISION\kokoro-cache" }

if (-not (Test-Path $VenvPython)) {
    Write-Error "Kokoro virtual environment not found. Run .\kokoro_service\setup_windows.ps1 first."
}

$env:KOKORO_CACHE_DIR = $CacheDir
$env:HF_HOME = $CacheDir
$env:HUGGINGFACE_HUB_CACHE = Join-Path $CacheDir "hub"
if (-not $env:KOKORO_PORT) { $env:KOKORO_PORT = "8880" }

Write-Host "Starting VISION Kokoro-82M local TTS on http://127.0.0.1:$($env:KOKORO_PORT) ..." -ForegroundColor Cyan
& $VenvPython (Join-Path $ServiceDir "server.py")
