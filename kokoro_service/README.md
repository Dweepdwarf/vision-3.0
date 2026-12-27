# VISION — Local Kokoro-82M Voice Output (Windows 11)

Official repository: https://github.com/hexgrad/kokoro

VISION uses **Kokoro-82M** purely locally on your machine:
- **Zero cloud voice APIs**, zero API keys, zero recurring costs or character quotas.
- **One-time download & local cache** so speech works offline after setup.
- **GPU acceleration** on compatible NVIDIA GPUs (targeted for **RTX 3050 6 GB VRAM**, Ryzen 5 7535HS, 16 GB RAM) with automatic **CPU fallback**.
- **Model reuse**: the loaded `KPipeline` stays warm in memory across replies and shuts down cleanly when VISION exits.
- **Bounded LRU phrase cache**: short repeated phrases (such as `"Yes?"`) are cached in memory for low-latency responses.

## Verified Voices
- **British English (`lang_code='b'`)**: `bm_george` (default classic warm British male), `bm_lewis`, `bm_daniel`, `bm_fable`
- **American English (`lang_code='a'`)**: `am_michael`, `am_onyx`
- **Hindi (`lang_code='h'`, requires `espeak-ng` Hindi data)**: `hm_omega`, `hm_psi`, `hf_alpha`, `hf_beta`
- Note: Kokoro-82M does **not** ship a dedicated Indian English voice. `bm_george` is the closest calm, mature male option.

## Quick Setup on Windows 11
1. Install Python **3.10, 3.11, or 3.12** and **eSpeak NG** (`.msi` from https://github.com/espeak-ng/espeak-ng/releases, added to `PATH`).
2. Run:
   ```powershell
   .\kokoro_service\setup_windows.ps1
   ```
3. Start the local service (or set `KOKORO_AUTO_START=true` for VISION to spawn it automatically):
   ```powershell
   .\kokoro_service\start_kokoro.ps1
   ```
4. Launch VISION (`npm run desktop` or `npm run dev`). Open **Settings → Voice** to check live device/VRAM status, select your voice, and preview audio through your speakers.

## Connecting Remote Preview (Google AI Studio) to Your Windows 11 PC
Google AI Studio runs in a remote Linux cloud container, so its `http://127.0.0.1:8880` does **not** refer to your Windows PC.
To bridge the remote preview to your local Windows companion securely:
1. Set an authentication token and CORS origin allowlist before starting `server.py`:
   ```powershell
   $env:KOKORO_AUTH_TOKEN = "replace-with-a-strong-random-token"
   $env:KOKORO_ALLOWED_ORIGINS = "https://your-preview-origin.example.com"
   .\kokoro_service\start_kokoro.ps1
   ```
2. Expose `http://127.0.0.1:8880` over **HTTPS** using a tunnel you trust (such as **Cloudflare Tunnel** or **Tailscale Serve**).
3. In VISION **Settings → Voice → Windows 11 Companion Bridge**, enter the `https://` tunnel URL and Bearer token. Tokens stay strictly server-side in VISION's Node proxy and are never returned to the browser.

## Optional 100% Local Offline Speech-to-Text (`faster-whisper`)
To recognize `"VISION"` and spoken commands **100% locally offline** without using your browser's SpeechRecognition service:
```powershell
.\kokoro_service\.venv\Scripts\pip.exe install faster-whisper
```
Restart `start_kokoro.ps1` — VISION automatically detects `/stt/status` and prefers local `faster-whisper` transcription (using CUDA when available, CPU fallback otherwise). You can override the model size with `$env:KOKORO_STT_MODEL = "tiny"` (default) or `"base"` / `"small"`.

## Offline Mode
Once weights are cached under `%LOCALAPPDATA%\VISION\kokoro-cache` (or `KOKORO_CACHE_DIR`), set:
```powershell
$env:KOKORO_OFFLINE = "1"
```
and restart the service — no internet connection is required for speech generation.
