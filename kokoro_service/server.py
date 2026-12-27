"""
VISION Local Kokoro-82M TTS Service
Official hexgrad/kokoro KPipeline wrapper bound strictly to 127.0.0.1.

- Zero cloud voice APIs, zero API keys, zero character quotas.
- Reuses loaded KPipeline instances across replies (no reload per message).
- Auto-selects CUDA on NVIDIA GPUs (e.g. RTX 3050 6GB) with safe CPU fallback.
- Works offline once weights from hexgrad/Kokoro-82M are cached locally.
- Verified voices only (English British/American + Hindi).
"""

from __future__ import annotations

import base64
import gc
import hashlib
import hmac
import io
import os
import tempfile
import threading
import time
import wave
from collections import OrderedDict
from pathlib import Path
from typing import Any, Dict, List, Optional

# Honor custom persistent cache directory before importing HuggingFace / Kokoro
_CUSTOM_CACHE = os.environ.get("KOKORO_CACHE_DIR", "").strip()
if _CUSTOM_CACHE:
    cache_path = Path(_CUSTOM_CACHE).expanduser().resolve()
    cache_path.mkdir(parents=True, exist_ok=True)
    os.environ.setdefault("HF_HOME", str(cache_path))
    os.environ.setdefault("HUGGINGFACE_HUB_CACHE", str(cache_path / "hub"))

if os.environ.get("KOKORO_OFFLINE", "").strip() in ("1", "true", "yes"):
    os.environ["HF_HUB_OFFLINE"] = "1"

import numpy as np
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, Field

SAMPLE_RATE = 24000
REPO_ID = "hexgrad/Kokoro-82M"

# Verified official hexgrad/Kokoro-82M voices (no invented or unverified IDs).
# Grades reflect official VOICES.md metadata where published.
VERIFIED_VOICES: List[Dict[str, Any]] = [
    {
        "id": "bm_george",
        "name": "George (British Male)",
        "langCode": "b",
        "language": "en-GB",
        "gender": "male",
        "accent": "British English",
        "description": "Classic, warm, composed British male delivery (default VISION voice).",
        "qualityGrade": "B / C",
    },
    {
        "id": "bm_lewis",
        "name": "Lewis (British Male)",
        "langCode": "b",
        "language": "en-GB",
        "gender": "male",
        "accent": "British English",
        "description": "Modern British male voice trained on extended audio.",
        "qualityGrade": "C / D+",
    },
    {
        "id": "bm_daniel",
        "name": "Daniel (British Male)",
        "langCode": "b",
        "language": "en-GB",
        "gender": "male",
        "accent": "British English",
        "description": "Clear, composed British male voice.",
        "qualityGrade": "Official",
    },
    {
        "id": "bm_fable",
        "name": "Fable (British Male)",
        "langCode": "b",
        "language": "en-GB",
        "gender": "male",
        "accent": "British English",
        "description": "Narrative British male voice.",
        "qualityGrade": "Official",
    },
    {
        "id": "am_michael",
        "name": "Michael (American Male)",
        "langCode": "a",
        "language": "en-US",
        "gender": "male",
        "accent": "American English",
        "description": "Steady, natural American male voice.",
        "qualityGrade": "Official",
    },
    {
        "id": "am_onyx",
        "name": "Onyx (American Male)",
        "langCode": "a",
        "language": "en-US",
        "gender": "male",
        "accent": "American English",
        "description": "Deep, grounded American male voice.",
        "qualityGrade": "Official",
    },
    {
        "id": "hm_omega",
        "name": "Omega (Hindi Male)",
        "langCode": "h",
        "language": "hi-IN",
        "gender": "male",
        "accent": "Hindi",
        "description": "Official Kokoro Hindi male voice (uses espeak-ng hi G2P).",
        "qualityGrade": "Official",
    },
    {
        "id": "hm_psi",
        "name": "Psi (Hindi Male)",
        "langCode": "h",
        "language": "hi-IN",
        "gender": "male",
        "accent": "Hindi",
        "description": "Official Kokoro Hindi male voice.",
        "qualityGrade": "Official",
    },
    {
        "id": "hf_alpha",
        "name": "Alpha (Hindi Female)",
        "langCode": "h",
        "language": "hi-IN",
        "gender": "female",
        "accent": "Hindi",
        "description": "Official Kokoro Hindi female voice.",
        "qualityGrade": "Official",
    },
    {
        "id": "hf_beta",
        "name": "Beta (Hindi Female)",
        "langCode": "h",
        "language": "hi-IN",
        "gender": "female",
        "accent": "Hindi",
        "description": "Official Kokoro Hindi female voice.",
        "qualityGrade": "Official",
    },
]

VOICE_MAP: Dict[str, Dict[str, Any]] = {v["id"]: v for v in VERIFIED_VOICES}

app = FastAPI(title="VISION Kokoro-82M Local TTS", version="1.1.0")

# Strict CORS allowlist (set KOKORO_ALLOWED_ORIGINS=https://your-preview.run.app when tunneling)
_ALLOWED_ORIGINS_RAW = os.environ.get("KOKORO_ALLOWED_ORIGINS", "").strip()
_ALLOWED_ORIGINS = (
    [o.strip() for o in _ALLOWED_ORIGINS_RAW.split(",") if o.strip()]
    if _ALLOWED_ORIGINS_RAW
    else ["http://127.0.0.1:3000", "http://localhost:3000"]
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=_ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
    expose_headers=[
        "X-Kokoro-Voice",
        "X-Kokoro-Lang",
        "X-Kokoro-Device",
        "X-Kokoro-Latency-Ms",
        "X-Kokoro-Sample-Rate",
        "X-Kokoro-Cache",
    ],
)

_AUTH_TOKEN = os.environ.get("KOKORO_AUTH_TOKEN", "").strip()
_MAX_CACHE_ENTRIES = 32
_MAX_CACHE_BYTES = 8 * 1024 * 1024  # 8 MB max for repeated short phrases like "Yes?"


@app.middleware("http")
async def bearer_auth_middleware(request: Request, call_next):
    # Enforce Bearer token whenever KOKORO_AUTH_TOKEN is configured (mandatory for remote tunnels)
    if _AUTH_TOKEN and request.method != "OPTIONS":
        protected = request.url.path in ("/setup", "/unload", "/synthesize", "/stt/transcribe")
        if protected or os.environ.get("KOKORO_REQUIRE_AUTH_ALL", "").strip() == "1":
            auth_header = request.headers.get("authorization", "")
            expected = f"Bearer {_AUTH_TOKEN}"
            if not hmac.compare_digest(auth_header, expected):
                return JSONResponse(
                    status_code=401,
                    content={"detail": "Unauthorized: valid Bearer token required."},
                )
    return await call_next(request)


class KokoroRuntimeState:
    def __init__(self) -> None:
        self.lock = threading.Lock()
        self.synth_lock = threading.Lock()
        self.cache_lock = threading.Lock()
        self.audio_cache: "OrderedDict[str, bytes]" = OrderedDict()
        self.cache_bytes: int = 0
        self.pipelines: Dict[str, Any] = {}
        self.status: str = "unloaded"  # unloaded | downloading | loading | ready | error
        self.generating: bool = False
        self.progress: int = 0
        self.message: str = "Kokoro-82M is ready to load."
        self.last_error: Optional[str] = None
        self.device: str = "cpu"
        self.gpu_name: Optional[str] = None
        self.vram_mb: Optional[int] = None
        self.active_voice: str = "bm_george"
        self.last_latency_ms: Optional[int] = None
        self.model_version: str = "unknown"
        self.cache_dir: str = (
            os.environ.get("HF_HOME")
            or str(Path.home() / ".cache" / "huggingface")
        )
        self.detect_hardware()

    def get_cached(self, key: str) -> Optional[bytes]:
        with self.cache_lock:
            val = self.audio_cache.get(key)
            if val is not None:
                self.audio_cache.move_to_end(key)
            return val

    def put_cached(self, key: str, wav_bytes: bytes) -> None:
        if len(wav_bytes) > 1024 * 1024:  # only cache <= 1 MB short phrases
            return
        with self.cache_lock:
            existing = self.audio_cache.pop(key, None)
            if existing is not None:
                self.cache_bytes -= len(existing)
            self.audio_cache[key] = wav_bytes
            self.cache_bytes += len(wav_bytes)
            while (
                len(self.audio_cache) > _MAX_CACHE_ENTRIES
                or self.cache_bytes > _MAX_CACHE_BYTES
            ):
                _, evicted = self.audio_cache.popitem(last=False)
                self.cache_bytes -= len(evicted)

    def detect_hardware(self) -> None:
        try:
            import torch

            if torch.cuda.is_available():
                props = torch.cuda.get_device_properties(0)
                self.gpu_name = props.name
                self.vram_mb = int(props.total_memory / (1024 * 1024))
                # RTX 3050 (6GB) has plenty of VRAM for Kokoro-82M (~350-700MB FP32/FP16)
                force_cpu = os.environ.get("KOKORO_DEVICE", "").lower() == "cpu"
                self.device = "cpu" if force_cpu else "cuda"
            else:
                self.device = "cpu"
                self.gpu_name = None
                self.vram_mb = None
        except Exception:
            self.device = "cpu"

    def ensure_pipeline(self, lang_code: str) -> Any:
        if lang_code not in ("a", "b", "h"):
            lang_code = "b"

        if lang_code in self.pipelines:
            return self.pipelines[lang_code]

        with self.lock:
            if lang_code in self.pipelines:
                return self.pipelines[lang_code]

            self.status = "loading"
            self.progress = 20
            self.last_error = None
            self.message = f"Loading Kokoro-82M pipeline ('{lang_code}') on {self.device.upper()}..."

            try:
                import kokoro
                from kokoro import KPipeline

                self.model_version = getattr(kokoro, "__version__", "0.9.x")
                self.progress = 45
                self.message = "Initializing model weights (first run downloads from Hugging Face cache)..."

                # Share weights safely across languages by reusing device
                try:
                    pipe = KPipeline(lang_code=lang_code, repo_id=REPO_ID, device=self.device)
                except Exception as cuda_err:
                    if self.device == "cuda":
                        # Automatic CPU fallback if CUDA kernel/VRAM fails on Windows
                        self.device = "cpu"
                        self.message = f"CUDA unavailable ({cuda_err}); falling back to CPU..."
                        pipe = KPipeline(lang_code=lang_code, repo_id=REPO_ID, device="cpu")
                    else:
                        raise

                self.pipelines[lang_code] = pipe
                self.status = "ready"
                self.progress = 100
                self.message = f"Kokoro-82M ready on {self.device.upper()}."
                return pipe
            except Exception as exc:
                self.status = "error"
                self.progress = 0
                self.last_error = str(exc)[:400]
                self.message = f"Failed to load Kokoro-82M: {self.last_error}"
                raise

    def unload_all(self) -> None:
        with self.lock:
            self.pipelines.clear()
            self.status = "unloaded"
            self.progress = 0
            self.last_error = None
            self.message = "Kokoro-82M unloaded from memory."
        gc.collect()
        try:
            import torch

            if torch.cuda.is_available():
                torch.cuda.empty_cache()
        except Exception:
            pass

    def snapshot(self) -> Dict[str, Any]:
        if self.status == "error":
            conn_state = "error"
        elif self.generating:
            conn_state = "generating"
        elif self.status in ("downloading", "loading"):
            conn_state = "starting"
        elif self.status == "ready":
            conn_state = "connected"
        else:
            conn_state = "connected"
        return {
            "engine": "kokoro-82m",
            "repoId": REPO_ID,
            "modelVersion": self.model_version,
            "status": self.status,
            "connectionState": conn_state,
            "generating": self.generating,
            "progress": self.progress,
            "message": self.message,
            "lastError": self.last_error,
            "device": self.device,
            "gpuName": self.gpu_name,
            "vramMb": self.vram_mb,
            "loadedLanguages": sorted(list(self.pipelines.keys())),
            "activeVoice": self.active_voice,
            "sampleRate": SAMPLE_RATE,
            "cacheDir": self.cache_dir,
            "cacheEntries": len(self.audio_cache),
            "offlineMode": os.environ.get("HF_HUB_OFFLINE") == "1",
            "authRequired": bool(_AUTH_TOKEN),
            "lastLatencyMs": self.last_latency_ms,
            "capabilities": {
                "britishEnglish": True,
                "americanEnglish": True,
                "indianEnglishDedicated": False,
                "hindiRequiresEspeak": True,
            },
        }


runtime = KokoroRuntimeState()


class SetupRequest(BaseModel):
    langCode: str = Field(default="b", pattern="^[abh]$")
    voice: str = Field(default="bm_george", max_length=64)


class SynthesizeRequest(BaseModel):
    text: str = Field(min_length=1, max_length=2500)
    voice: str = Field(default="bm_george", max_length=64)
    speed: float = Field(default=0.98, ge=0.65, le=1.35)
    langCode: Optional[str] = Field(default=None, pattern="^[abh]$")


def encode_wav_pcm16(audio: np.ndarray, sample_rate: int = SAMPLE_RATE) -> bytes:
    if audio.size == 0:
        return b""
    clipped = np.clip(audio.astype(np.float32), -1.0, 1.0)
    pcm16 = (clipped * 32767.0).astype(np.int16)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(pcm16.tobytes())
    return buf.getvalue()


@app.get("/health")
def health() -> Dict[str, Any]:
    return runtime.snapshot()


@app.get("/voices")
def list_voices() -> Dict[str, Any]:
    return {
        "engine": "kokoro-82m",
        "repoId": REPO_ID,
        "voices": VERIFIED_VOICES,
    }


@app.post("/setup")
def setup_model(req: SetupRequest) -> Dict[str, Any]:
    if req.voice in VOICE_MAP:
        runtime.active_voice = req.voice

    def _bg_load() -> None:
        try:
            pipe = runtime.ensure_pipeline(req.langCode)
            # Warm up selected voice tensor once so first reply speaks promptly
            try:
                for _, _, _ in pipe("Ready.", voice=req.voice, speed=1.0):
                    break
            except Exception:
                # Non-fatal warmup failure; real synthesis surfaces exact error
                pass
        except Exception:
            pass

    if req.langCode in runtime.pipelines:
        return runtime.snapshot()

    runtime.status = "downloading"
    runtime.progress = 10
    runtime.last_error = None
    runtime.message = f"Preparing Kokoro-82M ('{req.langCode}')..."
    threading.Thread(target=_bg_load, daemon=True).start()
    return runtime.snapshot()


@app.post("/unload")
def unload_model() -> Dict[str, Any]:
    runtime.unload_all()
    return runtime.snapshot()


@app.post("/synthesize")
def synthesize(req: SynthesizeRequest) -> Response:
    text = req.text.strip()
    if not text:
        raise HTTPException(status_code=400, detail="Text is required.")

    voice_info = VOICE_MAP.get(req.voice)
    if not voice_info:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported Kokoro voice '{req.voice}'. Choose a verified voice from /voices.",
        )

    lang_code = req.langCode or voice_info["langCode"]
    if voice_info["langCode"] == "h" and lang_code != "h":
        lang_code = "h"

    cache_key = ""
    if len(text) <= 160:
        digest = hashlib.sha256(f"{req.voice}|{lang_code}|{req.speed:.2f}|{text}".encode("utf-8")).hexdigest()
        cache_key = digest
        cached_wav = runtime.get_cached(cache_key)
        if cached_wav is not None:
            runtime.active_voice = req.voice
            return Response(
                content=cached_wav,
                media_type="audio/wav",
                headers={
                    "Cache-Control": "no-store",
                    "X-Kokoro-Voice": req.voice,
                    "X-Kokoro-Lang": lang_code,
                    "X-Kokoro-Device": runtime.device,
                    "X-Kokoro-Latency-Ms": "1",
                    "X-Kokoro-Sample-Rate": str(SAMPLE_RATE),
                    "X-Kokoro-Cache": "hit",
                },
            )

    start = time.perf_counter()
    try:
        pipe = runtime.ensure_pipeline(lang_code)
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Kokoro-82M failed to load: {str(exc)[:300]}",
        )

    segments: List[np.ndarray] = []
    # Serialize GPU inference calls cleanly to prevent VRAM spikes on 6GB RTX 3050
    with runtime.synth_lock:
        runtime.generating = True
        try:
            generator = pipe(text, voice=req.voice, speed=req.speed, split_pattern=r"\n+")
            for _, _, audio_chunk in generator:
                if audio_chunk is None:
                    continue
                arr = np.asarray(audio_chunk, dtype=np.float32)
                if arr.size > 0:
                    segments.append(arr)
        except Exception as exc:
            runtime.last_error = str(exc)[:300]
            raise HTTPException(
                status_code=500,
                detail=f"Kokoro synthesis failed: {str(exc)[:300]}",
            )
        finally:
            runtime.generating = False

    if not segments:
        raise HTTPException(status_code=500, detail="Kokoro generated no audio samples.")

    merged = np.concatenate(segments, axis=0)
    wav_bytes = encode_wav_pcm16(merged, SAMPLE_RATE)
    latency_ms = int((time.perf_counter() - start) * 1000)
    runtime.active_voice = req.voice
    runtime.last_latency_ms = latency_ms
    if cache_key:
        runtime.put_cached(cache_key, wav_bytes)

    return Response(
        content=wav_bytes,
        media_type="audio/wav",
        headers={
            "Cache-Control": "no-store",
            "X-Kokoro-Voice": req.voice,
            "X-Kokoro-Lang": lang_code,
            "X-Kokoro-Device": runtime.device,
            "X-Kokoro-Latency-Ms": str(latency_ms),
            "X-Kokoro-Sample-Rate": str(SAMPLE_RATE),
            "X-Kokoro-Cache": "miss",
        },
    )


# ── Optional 100% Local Offline Speech-to-Text (faster-whisper) ──────────────
class LocalSttState:
    def __init__(self) -> None:
        self.lock = threading.Lock()
        self.model: Any = None
        self.model_name: str = os.environ.get("KOKORO_STT_MODEL", "tiny").strip() or "tiny"
        self.device: str = "cpu"
        self.installed: bool = False
        self.last_error: Optional[str] = None
        self._detect()

    def _detect(self) -> None:
        try:
            import faster_whisper  # noqa: F401
            self.installed = True
        except Exception:
            self.installed = False

    def ensure_model(self) -> Any:
        if self.model is not None:
            return self.model
        with self.lock:
            if self.model is not None:
                return self.model
            from faster_whisper import WhisperModel

            try:
                import torch
                use_cuda = torch.cuda.is_available() and os.environ.get("KOKORO_DEVICE", "").lower() != "cpu"
            except Exception:
                use_cuda = False

            if use_cuda:
                try:
                    self.model = WhisperModel(self.model_name, device="cuda", compute_type="float16")
                    self.device = "cuda"
                    return self.model
                except Exception:
                    pass
            self.model = WhisperModel(self.model_name, device="cpu", compute_type="int8")
            self.device = "cpu"
            return self.model

    def snapshot(self) -> Dict[str, Any]:
        return {
            "engine": "faster-whisper",
            "installed": self.installed,
            "loaded": self.model is not None,
            "model": self.model_name,
            "device": self.device,
            "offlineCapable": True,
            "lastError": self.last_error,
        }


stt_runtime = LocalSttState()


class TranscribeRequest(BaseModel):
    audioBase64: str = Field(min_length=16, max_length=6_000_000)
    language: Optional[str] = Field(default=None, max_length=12)


@app.get("/stt/status")
def stt_status() -> Dict[str, Any]:
    return stt_runtime.snapshot()


@app.post("/stt/transcribe")
def stt_transcribe(req: TranscribeRequest) -> Dict[str, Any]:
    if not stt_runtime.installed:
        raise HTTPException(
            status_code=501,
            detail="Local offline STT (faster-whisper) is not installed. Run: pip install faster-whisper",
        )
    try:
        raw_audio = base64.b64decode(req.audioBase64, validate=False)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid base64 audio payload.")
    if len(raw_audio) < 64:
        return {"text": "", "language": req.language or "en", "device": stt_runtime.device}

    lang_hint: Optional[str] = None
    if req.language:
        base_lang = req.language.split("-")[0].strip().lower()
        if base_lang in ("en", "hi"):
            lang_hint = base_lang

    tmp_path = ""
    start = time.perf_counter()
    try:
        model = stt_runtime.ensure_model()
        with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tf:
            tf.write(raw_audio)
            tmp_path = tf.name
        segments, info = model.transcribe(
            tmp_path,
            language=lang_hint,
            beam_size=1,
            vad_filter=True,
        )
        text = " ".join(seg.text.strip() for seg in segments if seg.text.strip()).strip()
        stt_runtime.last_error = None
        return {
            "text": text,
            "language": getattr(info, "language", lang_hint or "en"),
            "device": stt_runtime.device,
            "latencyMs": int((time.perf_counter() - start) * 1000),
            "offline": True,
        }
    except Exception as exc:
        stt_runtime.last_error = str(exc)[:300]
        raise HTTPException(status_code=500, detail=f"Local STT failed: {stt_runtime.last_error}")
    finally:
        if tmp_path:
            try:
                os.unlink(tmp_path)
            except Exception:
                pass


if __name__ == "__main__":
    import uvicorn

    host = os.environ.get("KOKORO_HOST", "127.0.0.1").strip() or "127.0.0.1"
    port = int(os.environ.get("KOKORO_PORT", "8880"))
    # Bound strictly to loopback by default; only override when behind an authenticated HTTPS tunnel
    uvicorn.run(app, host=host, port=port, log_level="warning")
