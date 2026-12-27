# VISION — Windows 11 First-Time Setup for Local Kokoro-82M Voice Output
# Target hardware: AMD Ryzen 5 7535HS · NVIDIA RTX 3050 (6 GB VRAM) · 16 GB RAM
$ErrorActionPreference = "Stop"

$ServiceDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$VenvDir = Join-Path $ServiceDir ".venv"
$CacheDir = if ($env:KOKORO_CACHE_DIR) { $env:KOKORO_CACHE_DIR } else { Join-Path $env:LOCALAPPDATA "VISION\kokoro-cache" }

Write-Host "==> VISION Local Kokoro-82M Setup" -ForegroundColor Cyan
Write-Host "    Service dir: $ServiceDir"
Write-Host "    Cache dir:   $CacheDir"

# 1. Check Python 3.10 - 3.12
$PythonCmd = Get-Command python -ErrorAction SilentlyContinue
if (-not $PythonCmd) {
    Write-Error "Python was not found on PATH. Install Python 3.10, 3.11, or 3.12 from https://www.python.org/downloads/ and re-run."
}
$PyVer = & python -c "import sys; print(f'{sys.version_info.major}.{sys.version_info.minor}')"
Write-Host "    Python version: $PyVer"

# 2. Check espeak-ng (required for British English fallback & Hindi G2P)
$EspeakCmd = Get-Command espeak-ng -ErrorAction SilentlyContinue
if (-not $EspeakCmd) {
    Write-Warning "espeak-ng was not found on PATH. Download and install the latest .msi from https://github.com/espeak-ng/espeak-ng/releases and add it to PATH before running Hindi or fallback English phonemes."
} else {
    Write-Host "    espeak-ng detected." -ForegroundColor Green
}

# 3. Create virtual environment
if (-not (Test-Path $VenvDir)) {
    Write-Host "==> Creating Python virtual environment..."
    python -m venv $VenvDir
}
$VenvPython = Join-Path $VenvDir "Scripts\python.exe"
& $VenvPython -m pip install --upgrade pip

# 4. Install PyTorch (CUDA for RTX 3050 if nvidia-smi is available, otherwise CPU)
$HasNvidia = Get-Command nvidia-smi -ErrorAction SilentlyContinue
if ($HasNvidia) {
    Write-Host "==> NVIDIA GPU detected — installing CUDA-accelerated PyTorch (cu124)..." -ForegroundColor Green
    & $VenvPython -m pip install torch torchvision torchaudio --index-url https://download.pytorch.org/whl/cu124
} else {
    Write-Host "==> Installing CPU PyTorch..." -ForegroundColor Yellow
    & $VenvPython -m pip install torch torchvision torchaudio
}

# 5. Install official hexgrad/kokoro & local HTTP server dependencies
Write-Host "==> Installing Kokoro-82M and server dependencies..."
& $VenvPython -m pip install -r (Join-Path $ServiceDir "requirements.txt")

# 6. Pre-download & cache hexgrad/Kokoro-82M + default British male voice once for offline use
New-Item -ItemType Directory -Force -Path $CacheDir | Out-Null
$env:HF_HOME = $CacheDir
$env:HUGGINGFACE_HUB_CACHE = Join-Path $CacheDir "hub"

Write-Host "==> Downloading and caching Kokoro-82M weights (one-time)..." -ForegroundColor Cyan
& $VenvPython -c @"
from kokoro import KPipeline
import torch
device = 'cuda' if torch.cuda.is_available() else 'cpu'
print(f'Caching Kokoro-82M on {device.upper()}...')
pipe_gb = KPipeline(lang_code='b', repo_id='hexgrad/Kokoro-82M', device=device)
for _, _, _ in pipe_gb('VISION local voice output is initialized.', voice='bm_george', speed=0.98):
    break
print('British English voice (bm_george) cached successfully.')
"@

Write-Host ""
Write-Host "==> Setup complete! Start the local voice service with:" -ForegroundColor Green
Write-Host "    .\kokoro_service\start_kokoro.ps1"
Write-Host "    (Works offline after this setup!)"
