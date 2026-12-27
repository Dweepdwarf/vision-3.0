import fs from 'node:fs';
import path from 'node:path';
import { spawn, type ChildProcess } from 'node:child_process';
import type { Response } from 'express';

export interface KokoroVoiceEntry {
  id: string;
  name: string;
  langCode: 'a' | 'b' | 'h';
  language: string;
  gender: 'male' | 'female';
  accent: string;
  description: string;
  qualityGrade: string;
}

export type KokoroConnectionState =
  | 'connected'
  | 'starting'
  | 'generating'
  | 'disconnected'
  | 'error';

export interface KokoroBridgeConfigSummary {
  serviceUrl: string;
  connectionMode: 'loopback' | 'remote_https';
  authConfigured: boolean;
  maskedToken: string;
  isDefaultLoopback: boolean;
}

export interface KokoroServiceStatus {
  engine: 'kokoro-82m';
  repoId: string;
  reachable: boolean;
  installed: boolean;
  managedProcessRunning: boolean;
  modelVersion: string;
  status: 'unloaded' | 'downloading' | 'loading' | 'ready' | 'offline_service' | 'error';
  connectionState: KokoroConnectionState;
  connectionMode: 'loopback' | 'remote_https';
  authConfigured: boolean;
  generating: boolean;
  progress: number;
  message: string;
  lastError: string | null;
  device: string;
  gpuName: string | null;
  vramMb: number | null;
  loadedLanguages: string[];
  activeVoice: string;
  sampleRate: number;
  cacheDir: string;
  cacheEntries?: number;
  offlineMode: boolean;
  lastLatencyMs: number | null;
  serviceUrl: string;
  capabilities?: {
    britishEnglish: boolean;
    americanEnglish: boolean;
    indianEnglishDedicated: boolean;
    hindiRequiresEspeak: boolean;
  };
}

// Verified official hexgrad/Kokoro-82M voices returned even before the Python service starts
// so Settings → Voice can show accurate choices honestly.
export const VERIFIED_KOKORO_VOICES: KokoroVoiceEntry[] = [
  {
    id: 'bm_george',
    name: 'George (British Male)',
    langCode: 'b',
    language: 'en-GB',
    gender: 'male',
    accent: 'British English',
    description: 'Classic, warm, composed British male delivery (default VISION voice).',
    qualityGrade: 'B / C',
  },
  {
    id: 'bm_lewis',
    name: 'Lewis (British Male)',
    langCode: 'b',
    language: 'en-GB',
    gender: 'male',
    accent: 'British English',
    description: 'Modern British male voice trained on extended audio.',
    qualityGrade: 'C / D+',
  },
  {
    id: 'bm_daniel',
    name: 'Daniel (British Male)',
    langCode: 'b',
    language: 'en-GB',
    gender: 'male',
    accent: 'British English',
    description: 'Clear, composed British male voice.',
    qualityGrade: 'Official',
  },
  {
    id: 'bm_fable',
    name: 'Fable (British Male)',
    langCode: 'b',
    language: 'en-GB',
    gender: 'male',
    accent: 'British English',
    description: 'Narrative British male voice.',
    qualityGrade: 'Official',
  },
  {
    id: 'am_michael',
    name: 'Michael (American Male)',
    langCode: 'a',
    language: 'en-US',
    gender: 'male',
    accent: 'American English',
    description: 'Steady, natural American male voice.',
    qualityGrade: 'Official',
  },
  {
    id: 'am_onyx',
    name: 'Onyx (American Male)',
    langCode: 'a',
    language: 'en-US',
    gender: 'male',
    accent: 'American English',
    description: 'Deep, grounded American male voice.',
    qualityGrade: 'Official',
  },
  {
    id: 'hm_omega',
    name: 'Omega (Hindi Male)',
    langCode: 'h',
    language: 'hi-IN',
    gender: 'male',
    accent: 'Hindi',
    description: 'Official Kokoro Hindi male voice (requires espeak-ng hi).',
    qualityGrade: 'Official',
  },
  {
    id: 'hm_psi',
    name: 'Psi (Hindi Male)',
    langCode: 'h',
    language: 'hi-IN',
    gender: 'male',
    accent: 'Hindi',
    description: 'Official Kokoro Hindi male voice (requires espeak-ng hi).',
    qualityGrade: 'Official',
  },
  {
    id: 'hf_alpha',
    name: 'Alpha (Hindi Female)',
    langCode: 'h',
    language: 'hi-IN',
    gender: 'female',
    accent: 'Hindi',
    description: 'Official Kokoro Hindi female voice.',
    qualityGrade: 'Official',
  },
  {
    id: 'hf_beta',
    name: 'Beta (Hindi Female)',
    langCode: 'h',
    language: 'hi-IN',
    gender: 'female',
    accent: 'Hindi',
    description: 'Official Kokoro Hindi female voice.',
    qualityGrade: 'Official',
  },
];

const VALID_VOICE_IDS = new Set(VERIFIED_KOKORO_VOICES.map((v) => v.id));

// Runtime-overridable bridge configuration (kept strictly server-side so auth tokens never reach the browser)
let runtimeBridgeUrl: string | null = null;
let runtimeBridgeToken: string | null = null;

function isLoopbackHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return h === '127.0.0.1' || h === 'localhost' || h === '::1';
}

function isBlockedPrivateOrMetadataHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (isLoopbackHost(h)) return false;
  if (h === 'metadata.google.internal' || h === 'metadata') return true;
  if (/^169\.254\./.test(h)) return true;
  if (/^10\./.test(h)) return true;
  if (/^192\.168\./.test(h)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(h)) return true;
  if (/^fc00:|^fd00:|^fe80:/i.test(h)) return true;
  return false;
}

export function validateKokoroBridgeUrl(raw: string): { ok: true; origin: string; mode: 'loopback' | 'remote_https' } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, error: 'Bridge URL cannot be empty.' };
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Invalid URL format.' };
  }
  if (isLoopbackHost(parsed.hostname)) {
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { ok: false, error: 'Loopback URL must use http:// or https://.' };
    }
    return { ok: true, origin: parsed.origin, mode: 'loopback' };
  }
  if (parsed.protocol !== 'https:') {
    return {
      ok: false,
      error: 'Remote Windows companion bridge must use HTTPS (e.g. Cloudflare Tunnel or Tailscale Serve).',
    };
  }
  if (isBlockedPrivateOrMetadataHost(parsed.hostname)) {
    return { ok: false, error: 'Private LAN and cloud metadata addresses are blocked for security.' };
  }
  return { ok: true, origin: parsed.origin, mode: 'remote_https' };
}

function resolveBridge(): { url: string; mode: 'loopback' | 'remote_https'; token: string } {
  const port = Number(process.env.KOKORO_PORT) || 8880;
  const fallback = `http://127.0.0.1:${port}`;
  const candidate = runtimeBridgeUrl ?? process.env.KOKORO_URL?.trim() ?? '';
  const token = (runtimeBridgeToken ?? process.env.KOKORO_AUTH_TOKEN ?? '').trim();

  if (candidate) {
    const validated = validateKokoroBridgeUrl(candidate);
    if (validated.ok) {
      return { url: validated.origin, mode: validated.mode, token };
    }
  }
  return { url: fallback, mode: 'loopback', token };
}

function buildBridgeHeaders(token: string, extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...(extra ?? {}) };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export function getKokoroBridgeConfig(): KokoroBridgeConfigSummary {
  const bridge = resolveBridge();
  const port = Number(process.env.KOKORO_PORT) || 8880;
  const defaultOrigin = `http://127.0.0.1:${port}`;
  const masked = bridge.token
    ? bridge.token.length <= 6
      ? '••••••'
      : `${bridge.token.slice(0, 3)}••••${bridge.token.slice(-3)}`
    : '';
  return {
    serviceUrl: bridge.url,
    connectionMode: bridge.mode,
    authConfigured: Boolean(bridge.token),
    maskedToken: masked,
    isDefaultLoopback: bridge.url === defaultOrigin && !runtimeBridgeUrl,
  };
}

export function updateKokoroBridgeConfig(params: {
  serviceUrl: string;
  authToken?: string;
}): { ok: true; config: KokoroBridgeConfigSummary } | { ok: false; error: string } {
  const validated = validateKokoroBridgeUrl(params.serviceUrl);
  if (!validated.ok) return validated;
  if (validated.mode === 'remote_https' && !params.authToken?.trim() && !runtimeBridgeToken && !process.env.KOKORO_AUTH_TOKEN?.trim()) {
    return {
      ok: false,
      error: 'A Bearer auth token is required when connecting to a remote HTTPS Windows companion URL.',
    };
  }
  runtimeBridgeUrl = validated.origin;
  if (typeof params.authToken === 'string' && params.authToken.trim()) {
    runtimeBridgeToken = params.authToken.trim();
  }
  return { ok: true, config: getKokoroBridgeConfig() };
}

export function clearKokoroBridgeConfig(): KokoroBridgeConfigSummary {
  runtimeBridgeUrl = null;
  runtimeBridgeToken = null;
  return getKokoroBridgeConfig();
}

const KOKORO_SERVICE_DIR = path.resolve(process.cwd(), 'kokoro_service');
const KOKORO_SCRIPT_PATH = path.join(KOKORO_SERVICE_DIR, 'server.py');

let managedChild: ChildProcess | null = null;
let shutdownHooksBound = false;

function findLocalVenvPython(): string | null {
  const candidates = [
    process.env.KOKORO_PYTHON?.trim() || '',
    path.join(KOKORO_SERVICE_DIR, '.venv', 'Scripts', 'python.exe'), // Windows
    path.join(KOKORO_SERVICE_DIR, '.venv', 'bin', 'python'), // Linux / macOS
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function bindShutdownHooks(): void {
  if (shutdownHooksBound) return;
  shutdownHooksBound = true;
  const cleanup = () => {
    stopManagedKokoroProcess();
  };
  process.once('exit', cleanup);
  process.once('SIGINT', () => {
    cleanup();
    process.exit(0);
  });
  process.once('SIGTERM', () => {
    cleanup();
    process.exit(0);
  });
}

export function startManagedKokoroProcess(): { ok: boolean; error?: string } {
  if (managedChild && !managedChild.killed) {
    return { ok: true };
  }
  const py = findLocalVenvPython();
  if (!py) {
    return {
      ok: false,
      error:
        'Local Kokoro virtual environment not found. Run .\\kokoro_service\\setup_windows.ps1 first.',
    };
  }
  if (!fs.existsSync(KOKORO_SCRIPT_PATH)) {
    return {
      ok: false,
      error: 'kokoro_service/server.py is missing.',
    };
  }
  bindShutdownHooks();
  const port = String(Number(process.env.KOKORO_PORT) || 8880);
  const child = spawn(py, [KOKORO_SCRIPT_PATH], {
    cwd: KOKORO_SERVICE_DIR,
    shell: false,
    stdio: 'ignore',
    windowsHide: true,
    env: {
      ...process.env,
      KOKORO_PORT: port,
    },
  });
  managedChild = child;
  child.once('exit', () => {
    if (managedChild === child) managedChild = null;
  });
  child.once('error', () => {
    if (managedChild === child) managedChild = null;
  });
  return { ok: true };
}

export function stopManagedKokoroProcess(): void {
  if (managedChild) {
    try {
      managedChild.kill('SIGTERM');
    } catch {
      // ignore
    }
    managedChild = null;
  }
}

export async function getKokoroStatus(): Promise<KokoroServiceStatus> {
  const bridge = resolveBridge();
  const serviceUrl = bridge.url;
  const installed = Boolean(findLocalVenvPython());
  const managedProcessRunning = Boolean(managedChild && !managedChild.killed);

  try {
    const resp = await fetch(`${serviceUrl}/health`, {
      method: 'GET',
      headers: buildBridgeHeaders(bridge.token),
      signal: AbortSignal.timeout(2_800),
    });
    if (resp.status === 401 || resp.status === 403) {
      return {
        engine: 'kokoro-82m',
        repoId: 'hexgrad/Kokoro-82M',
        reachable: true,
        installed,
        managedProcessRunning,
        modelVersion: 'unauthorized',
        status: 'error',
        connectionState: 'error',
        connectionMode: bridge.mode,
        authConfigured: Boolean(bridge.token),
        generating: false,
        progress: 0,
        message: 'Companion rejected Bearer auth token. Check KOKORO_AUTH_TOKEN.',
        lastError: `HTTP ${resp.status} Unauthorized`,
        device: 'cpu',
        gpuName: null,
        vramMb: null,
        loadedLanguages: [],
        activeVoice: 'bm_george',
        sampleRate: 24000,
        cacheDir: '',
        offlineMode: false,
        lastLatencyMs: null,
        serviceUrl,
      };
    }
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    const data = (await resp.json()) as Partial<KokoroServiceStatus>;
    const normStatus =
      data.status === 'ready' ||
      data.status === 'loading' ||
      data.status === 'downloading' ||
      data.status === 'error'
        ? data.status
        : 'unloaded';
    const connState: KokoroConnectionState =
      normStatus === 'error'
        ? 'error'
        : data.generating
          ? 'generating'
          : normStatus === 'loading' || normStatus === 'downloading'
            ? 'starting'
            : 'connected';
    return {
      engine: 'kokoro-82m',
      repoId: data.repoId || 'hexgrad/Kokoro-82M',
      reachable: true,
      installed: true,
      managedProcessRunning,
      modelVersion: data.modelVersion || '0.9.x',
      status: normStatus,
      connectionState: connState,
      connectionMode: bridge.mode,
      authConfigured: Boolean(bridge.token),
      generating: Boolean(data.generating),
      progress: typeof data.progress === 'number' ? data.progress : 0,
      message: data.message || 'Kokoro-82M local service connected.',
      lastError: data.lastError ?? null,
      device: data.device || 'cpu',
      gpuName: data.gpuName ?? null,
      vramMb: typeof data.vramMb === 'number' ? data.vramMb : null,
      loadedLanguages: Array.isArray(data.loadedLanguages) ? data.loadedLanguages : [],
      activeVoice: data.activeVoice || 'bm_george',
      sampleRate: typeof data.sampleRate === 'number' ? data.sampleRate : 24000,
      cacheDir: data.cacheDir || '',
      cacheEntries: typeof data.cacheEntries === 'number' ? data.cacheEntries : 0,
      offlineMode: Boolean(data.offlineMode),
      lastLatencyMs: typeof data.lastLatencyMs === 'number' ? data.lastLatencyMs : null,
      serviceUrl,
      capabilities: data.capabilities ?? {
        britishEnglish: true,
        americanEnglish: true,
        indianEnglishDedicated: false,
        hindiRequiresEspeak: true,
      },
    };
  } catch {
    return {
      engine: 'kokoro-82m',
      repoId: 'hexgrad/Kokoro-82M',
      reachable: false,
      installed,
      managedProcessRunning,
      modelVersion: 'not-running',
      status: 'offline_service',
      connectionState: 'disconnected',
      connectionMode: bridge.mode,
      authConfigured: Boolean(bridge.token),
      generating: false,
      progress: 0,
      message:
        bridge.mode === 'remote_https'
          ? `Remote Windows companion unreachable at ${serviceUrl}. Ensure start_kokoro.ps1 and your HTTPS tunnel are running.`
          : installed
            ? 'Local Kokoro-82M environment found, but the service is stopped. Click Start / Load or run .\\kokoro_service\\start_kokoro.ps1.'
            : 'Local Kokoro-82M service is disconnected. In remote browser preview, connect an authenticated HTTPS tunnel to your Windows 11 companion or run setup_windows.ps1 locally.',
      lastError: null,
      device: 'cpu',
      gpuName: null,
      vramMb: null,
      loadedLanguages: [],
      activeVoice: 'bm_george',
      sampleRate: 24000,
      cacheDir: process.env.KOKORO_CACHE_DIR || '',
      offlineMode: false,
      lastLatencyMs: null,
      serviceUrl,
      capabilities: {
        britishEnglish: true,
        americanEnglish: true,
        indianEnglishDedicated: false,
        hindiRequiresEspeak: true,
      },
    };
  }
}

export async function listKokoroVoices(): Promise<{
  engine: 'kokoro-82m';
  voices: KokoroVoiceEntry[];
  source: 'local_service' | 'verified_catalog';
}> {
  const bridge = resolveBridge();
  try {
    const resp = await fetch(`${bridge.url}/voices`, {
      method: 'GET',
      headers: buildBridgeHeaders(bridge.token),
      signal: AbortSignal.timeout(2_800),
    });
    if (resp.ok) {
      const data = (await resp.json()) as { voices?: KokoroVoiceEntry[] };
      if (Array.isArray(data.voices) && data.voices.length > 0) {
        return { engine: 'kokoro-82m', voices: data.voices, source: 'local_service' };
      }
    }
  } catch {
    // Return verified official catalog when local service is offline
  }
  return { engine: 'kokoro-82m', voices: VERIFIED_KOKORO_VOICES, source: 'verified_catalog' };
}

export async function triggerKokoroSetup(params: {
  langCode?: 'a' | 'b' | 'h';
  voice?: string;
}): Promise<KokoroServiceStatus> {
  const bridge = resolveBridge();
  const current = await getKokoroStatus();
  if (!current.reachable && bridge.mode === 'loopback') {
    const started = startManagedKokoroProcess();
    if (!started.ok) {
      return {
        ...current,
        status: 'offline_service',
        connectionState: 'disconnected',
        lastError: started.error ?? null,
        message: started.error || current.message,
      };
    }
    for (let i = 0; i < 12; i++) {
      await new Promise((r) => setTimeout(r, 400));
      const check = await getKokoroStatus();
      if (check.reachable) break;
    }
  }

  try {
    const resp = await fetch(`${bridge.url}/setup`, {
      method: 'POST',
      headers: buildBridgeHeaders(bridge.token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        langCode: params.langCode || 'b',
        voice: params.voice && VALID_VOICE_IDS.has(params.voice) ? params.voice : 'bm_george',
      }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      return {
        ...(await getKokoroStatus()),
        status: 'error',
        connectionState: 'error',
        lastError: errText.slice(0, 260) || `Setup failed (HTTP ${resp.status}).`,
      };
    }
    return await getKokoroStatus();
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to reach local Kokoro-82M service.';
    return {
      ...(await getKokoroStatus()),
      status: 'offline_service',
      connectionState: 'disconnected',
      lastError: msg,
    };
  }
}

export async function unloadKokoroModel(): Promise<KokoroServiceStatus> {
  const bridge = resolveBridge();
  try {
    await fetch(`${bridge.url}/unload`, {
      method: 'POST',
      headers: buildBridgeHeaders(bridge.token),
      signal: AbortSignal.timeout(4_000),
    });
  } catch {
    // ignore if already stopped
  }
  if (bridge.mode === 'loopback') {
    stopManagedKokoroProcess();
  }
  return await getKokoroStatus();
}

export async function streamKokoroSpeech(params: {
  text: string;
  voice?: string;
  speed?: number;
  langCode?: 'a' | 'b' | 'h';
  res: Response;
}): Promise<void> {
  const { res } = params;
  const bridge = resolveBridge();
  const safeVoice = params.voice && VALID_VOICE_IDS.has(params.voice) ? params.voice : 'bm_george';
  const safeSpeed =
    typeof params.speed === 'number' && Number.isFinite(params.speed)
      ? Math.max(0.65, Math.min(1.35, params.speed))
      : 0.98;

  const ac = new AbortController();
  const onClose = () => {
    if (!res.writableEnded) ac.abort();
  };
  res.on('close', onClose);

  try {
    const upstream = await fetch(`${bridge.url}/synthesize`, {
      method: 'POST',
      headers: buildBridgeHeaders(bridge.token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        text: params.text,
        voice: safeVoice,
        speed: safeSpeed,
        langCode: params.langCode,
      }),
      signal: ac.signal,
    });

    if (!upstream.ok) {
      let detail = `Kokoro-82M synthesis failed (HTTP ${upstream.status}).`;
      try {
        const errJson = (await upstream.json()) as { detail?: string; error?: string };
        detail = errJson.detail || errJson.error || detail;
      } catch {
        // plain text fallback
      }
      if (!res.headersSent) {
        res.status(upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502).json({
          error: detail.slice(0, 300),
        });
      }
      return;
    }

    const buf = Buffer.from(await upstream.arrayBuffer());
    if (ac.signal.aborted || res.writableEnded) return;

    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Cache-Control', 'no-store');
    for (const h of [
      'x-kokoro-voice',
      'x-kokoro-lang',
      'x-kokoro-device',
      'x-kokoro-latency-ms',
      'x-kokoro-sample-rate',
      'x-kokoro-cache',
    ]) {
      const val = upstream.headers.get(h);
      if (val) res.setHeader(h, val);
    }
    res.status(200).send(buf);
  } catch (err) {
    if (ac.signal.aborted) {
      if (!res.writableEnded) res.end();
      return;
    }
    if (!res.headersSent) {
      const isConnErr =
        err instanceof Error &&
        /ECONNREFUSED|fetch failed|abort|timeout/i.test(err.message);
      res.status(503).json({
        error: isConnErr
          ? bridge.mode === 'remote_https'
            ? `Remote Windows companion unreachable at ${bridge.url}. Verify start_kokoro.ps1 and your HTTPS tunnel are running.`
            : 'Local Kokoro-82M service is disconnected. On Windows 11 run .\\kokoro_service\\start_kokoro.ps1, or configure an authenticated HTTPS tunnel in Voice Settings.'
          : err instanceof Error
            ? err.message.slice(0, 260)
            : 'Local Kokoro-82M synthesis failed.',
      });
    }
  } finally {
    res.off('close', onClose);
  }
}

export interface LocalSttStatus {
  engine: 'faster-whisper';
  reachable: boolean;
  installed: boolean;
  loaded: boolean;
  model: string;
  device: string;
  offlineCapable: boolean;
  lastError: string | null;
}

export async function getLocalSttStatus(): Promise<LocalSttStatus> {
  const bridge = resolveBridge();
  try {
    const resp = await fetch(`${bridge.url}/stt/status`, {
      method: 'GET',
      headers: buildBridgeHeaders(bridge.token),
      signal: AbortSignal.timeout(2_500),
    });
    if (!resp.ok) {
      return {
        engine: 'faster-whisper',
        reachable: true,
        installed: false,
        loaded: false,
        model: 'tiny',
        device: 'cpu',
        offlineCapable: true,
        lastError: `HTTP ${resp.status}`,
      };
    }
    const data = (await resp.json()) as Partial<LocalSttStatus>;
    return {
      engine: 'faster-whisper',
      reachable: true,
      installed: Boolean(data.installed),
      loaded: Boolean(data.loaded),
      model: data.model || 'tiny',
      device: data.device || 'cpu',
      offlineCapable: true,
      lastError: data.lastError ?? null,
    };
  } catch {
    return {
      engine: 'faster-whisper',
      reachable: false,
      installed: false,
      loaded: false,
      model: 'tiny',
      device: 'cpu',
      offlineCapable: true,
      lastError: null,
    };
  }
}

export async function transcribeWithLocalStt(params: {
  audioBase64: string;
  language?: string;
}): Promise<{ ok: true; text: string; language: string; device: string; latencyMs?: number } | { ok: false; status: number; error: string }> {
  const bridge = resolveBridge();
  try {
    const resp = await fetch(`${bridge.url}/stt/transcribe`, {
      method: 'POST',
      headers: buildBridgeHeaders(bridge.token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        audioBase64: params.audioBase64,
        language: params.language,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!resp.ok) {
      let detail = `Local STT failed (HTTP ${resp.status}).`;
      try {
        const json = (await resp.json()) as { detail?: string; error?: string };
        detail = json.detail || json.error || detail;
      } catch {
        // ignore
      }
      return { ok: false, status: resp.status, error: detail.slice(0, 260) };
    }
    const data = (await resp.json()) as {
      text?: string;
      language?: string;
      device?: string;
      latencyMs?: number;
    };
    return {
      ok: true,
      text: typeof data.text === 'string' ? data.text.trim() : '',
      language: data.language || params.language || 'en',
      device: data.device || 'cpu',
      latencyMs: data.latencyMs,
    };
  } catch (err) {
    return {
      ok: false,
      status: 503,
      error:
        err instanceof Error && /ECONNREFUSED|fetch failed|abort|timeout/i.test(err.message)
          ? 'Local offline STT companion is unreachable.'
          : err instanceof Error
            ? err.message.slice(0, 240)
            : 'Local STT request failed.',
    };
  }
}

// Auto-start local Kokoro service when explicitly enabled (e.g. Windows Electron launch)
if (process.env.KOKORO_AUTO_START === 'true') {
  startManagedKokoroProcess();
}
