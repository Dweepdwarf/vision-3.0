import type { Response } from 'express';
import { getDecryptedSecret } from './secrets';

export interface ElevenLabsVoiceEntry {
  id: string;
  name: string;
  category: string;
  accent: string;
  gender: string;
  description: string;
  previewUrl?: string;
  source: 'api' | 'verified_catalog';
}

export interface ElevenLabsServiceStatus {
  engine: 'elevenlabs';
  configured: boolean;
  reachable: boolean;
  status: 'not_configured' | 'configured' | 'ready' | 'quota_exceeded' | 'unauthorized' | 'error';
  message: string;
  lastError: string | null;
  tier: string | null;
  characterCount: number | null;
  characterLimit: number | null;
  charactersRemaining: number | null;
  lastLatencyMs: number | null;
  requiresInternet: true;
  billingNote: string;
}

// Verified official ElevenLabs premade voice IDs so users can configure preferences
// honestly before entering an API key.
export const VERIFIED_ELEVENLABS_VOICES: ElevenLabsVoiceEntry[] = [
  {
    id: 'JBFqnCBsd6RMkjVDRZzb',
    name: 'George (Warm British Male)',
    category: 'premade',
    accent: 'British English',
    gender: 'male',
    description: 'Warm, mature British storyteller voice (recommended for VISION).',
    source: 'verified_catalog',
  },
  {
    id: 'onwK4e9ZLuTAKqWW03F9',
    name: 'Daniel (Deep British Male)',
    category: 'premade',
    accent: 'British English',
    gender: 'male',
    description: 'Authoritative, calm British presenter voice.',
    source: 'verified_catalog',
  },
  {
    id: 'nPczCjzI2devNBz1zQrb',
    name: 'Brian (Deep American Male)',
    category: 'premade',
    accent: 'American English',
    gender: 'male',
    description: 'Resonant, composed American narrator voice.',
    source: 'verified_catalog',
  },
  {
    id: 'cjVigY5qzO86Huf0OWal',
    name: 'Eric (Smooth American Male)',
    category: 'premade',
    accent: 'American English',
    gender: 'male',
    description: 'Friendly, articulate American conversational voice.',
    source: 'verified_catalog',
  },
  {
    id: 'EXAVITQu4vr4xnSDxMaL',
    name: 'Sarah (Soft American Female)',
    category: 'premade',
    accent: 'American English',
    gender: 'female',
    description: 'Clear, composed, warm female voice.',
    source: 'verified_catalog',
  },
  {
    id: 'pFZP5JQG7iQjIQuC4Bku',
    name: 'Lily (British Female)',
    category: 'premade',
    accent: 'British English',
    gender: 'female',
    description: 'Refined, expressive British female voice.',
    source: 'verified_catalog',
  },
];

const DEFAULT_MODEL_ID = 'eleven_multilingual_v2';
const BILLING_NOTE =
  'Cloud API — requires internet access and a valid ElevenLabs API key. Character usage counts against your ElevenLabs plan quota.';

function getApiKey(): string | null {
  return getDecryptedSecret('elevenlabs');
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function sanitizeVoiceId(raw?: string): string {
  const cleaned = (raw ?? '').trim();
  if (/^[A-Za-z0-9_-]{8,64}$/.test(cleaned)) return cleaned;
  return VERIFIED_ELEVENLABS_VOICES[0].id;
}

function sanitizeModelId(raw?: string): string {
  const cleaned = (raw ?? '').trim();
  if (/^[A-Za-z0-9_.-]{4,64}$/.test(cleaned)) return cleaned;
  return DEFAULT_MODEL_ID;
}

let lastMeasuredLatencyMs: number | null = null;

export async function getElevenLabsStatus(): Promise<ElevenLabsServiceStatus> {
  const apiKey = getApiKey();
  if (!apiKey) {
    return {
      engine: 'elevenlabs',
      configured: false,
      reachable: false,
      status: 'not_configured',
      message: 'ElevenLabs API key is not configured. Add it in Settings → Secrets to enable cloud TTS.',
      lastError: null,
      tier: null,
      characterCount: null,
      characterLimit: null,
      charactersRemaining: null,
      lastLatencyMs: lastMeasuredLatencyMs,
      requiresInternet: true,
      billingNote: BILLING_NOTE,
    };
  }

  const t0 = Date.now();
  try {
    const resp = await fetch('https://api.elevenlabs.io/v1/user/subscription', {
      method: 'GET',
      headers: {
        'xi-api-key': apiKey,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(7_000),
    });
    const latency = Date.now() - t0;
    lastMeasuredLatencyMs = latency;

    if (resp.status === 401 || resp.status === 403) {
      return {
        engine: 'elevenlabs',
        configured: true,
        reachable: true,
        status: 'unauthorized',
        message: 'ElevenLabs rejected the API key. Check your key in Settings → Secrets.',
        lastError: `HTTP ${resp.status} Unauthorized`,
        tier: null,
        characterCount: null,
        characterLimit: null,
        charactersRemaining: null,
        lastLatencyMs: latency,
        requiresInternet: true,
        billingNote: BILLING_NOTE,
      };
    }

    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      return {
        engine: 'elevenlabs',
        configured: true,
        reachable: true,
        status: 'error',
        message: `ElevenLabs status check returned HTTP ${resp.status}.`,
        lastError: errText.slice(0, 220) || `HTTP ${resp.status}`,
        tier: null,
        characterCount: null,
        characterLimit: null,
        charactersRemaining: null,
        lastLatencyMs: latency,
        requiresInternet: true,
        billingNote: BILLING_NOTE,
      };
    }

    const data = (await resp.json()) as {
      tier?: string;
      character_count?: number;
      character_limit?: number;
    };
    const count = typeof data.character_count === 'number' ? data.character_count : null;
    const limit = typeof data.character_limit === 'number' ? data.character_limit : null;
    const remaining = count !== null && limit !== null ? Math.max(0, limit - count) : null;
    const exhausted = remaining !== null && limit !== null && limit > 0 && remaining <= 0;

    return {
      engine: 'elevenlabs',
      configured: true,
      reachable: true,
      status: exhausted ? 'quota_exceeded' : 'ready',
      message: exhausted
        ? 'ElevenLabs quota exhausted for this billing period.'
        : 'Connected to ElevenLabs Cloud TTS.',
      lastError: exhausted ? 'Character quota reached.' : null,
      tier: typeof data.tier === 'string' ? data.tier : null,
      characterCount: count,
      characterLimit: limit,
      charactersRemaining: remaining,
      lastLatencyMs: latency,
      requiresInternet: true,
      billingNote: BILLING_NOTE,
    };
  } catch (err) {
    return {
      engine: 'elevenlabs',
      configured: true,
      reachable: false,
      status: 'error',
      message: 'Unable to reach ElevenLabs API (check internet connection or firewall).',
      lastError: err instanceof Error ? err.message.slice(0, 220) : 'Network error.',
      tier: null,
      characterCount: null,
      characterLimit: null,
      charactersRemaining: null,
      lastLatencyMs: null,
      requiresInternet: true,
      billingNote: BILLING_NOTE,
    };
  }
}

export async function testElevenLabsConnection(): Promise<{
  ok: boolean;
  error?: string;
  tier?: string | null;
  charactersRemaining?: number | null;
}> {
  const status = await getElevenLabsStatus();
  if (status.status === 'ready') {
    return {
      ok: true,
      tier: status.tier,
      charactersRemaining: status.charactersRemaining,
    };
  }
  return {
    ok: false,
    error: status.lastError || status.message,
  };
}

export async function listElevenLabsVoices(): Promise<{
  engine: 'elevenlabs';
  voices: ElevenLabsVoiceEntry[];
  source: 'api' | 'verified_catalog';
  error?: string;
}> {
  const apiKey = getApiKey();
  if (!apiKey) {
    return {
      engine: 'elevenlabs',
      voices: VERIFIED_ELEVENLABS_VOICES,
      source: 'verified_catalog',
    };
  }

  try {
    const resp = await fetch('https://api.elevenlabs.io/v1/voices', {
      method: 'GET',
      headers: {
        'xi-api-key': apiKey,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(8_000),
    });

    if (!resp.ok) {
      return {
        engine: 'elevenlabs',
        voices: VERIFIED_ELEVENLABS_VOICES,
        source: 'verified_catalog',
        error: `ElevenLabs returned HTTP ${resp.status} while listing voices.`,
      };
    }

    const data = (await resp.json()) as {
      voices?: Array<{
        voice_id?: string;
        name?: string;
        category?: string;
        description?: string;
        preview_url?: string;
        labels?: Record<string, string>;
      }>;
    };

    const parsed: ElevenLabsVoiceEntry[] = (data.voices ?? [])
      .filter((v) => typeof v.voice_id === 'string' && typeof v.name === 'string')
      .map((v) => ({
        id: v.voice_id!,
        name: v.name!,
        category: v.category || 'premade',
        accent: v.labels?.accent || 'Standard',
        gender: v.labels?.gender || 'neutral',
        description: v.description || v.labels?.description || 'ElevenLabs voice.',
        previewUrl: v.preview_url,
        source: 'api',
      }));

    if (parsed.length > 0) {
      return { engine: 'elevenlabs', voices: parsed, source: 'api' };
    }
    return {
      engine: 'elevenlabs',
      voices: VERIFIED_ELEVENLABS_VOICES,
      source: 'verified_catalog',
    };
  } catch (err) {
    return {
      engine: 'elevenlabs',
      voices: VERIFIED_ELEVENLABS_VOICES,
      source: 'verified_catalog',
      error: err instanceof Error ? err.message.slice(0, 180) : 'Unable to reach ElevenLabs API.',
    };
  }
}

export async function streamElevenLabsSpeech(params: {
  text: string;
  voiceId?: string;
  modelId?: string;
  speed?: number;
  stability?: number;
  similarityBoost?: number;
  style?: number;
  res: Response;
}): Promise<void> {
  const { res } = params;
  const apiKey = getApiKey();
  if (!apiKey) {
    if (!res.headersSent) {
      res.status(401).json({
        error: 'ElevenLabs API key is not configured. Add it in Settings → Secrets.',
        code: 'elevenlabs_unconfigured',
      });
    }
    return;
  }

  const voiceId = sanitizeVoiceId(params.voiceId);
  const modelId = sanitizeModelId(params.modelId);
  const stability = clamp(params.stability ?? 0.5, 0, 1);
  const similarityBoost = clamp(params.similarityBoost ?? 0.75, 0, 1);
  const style = clamp(params.style ?? 0.15, 0, 1);
  const speed = clamp(params.speed ?? 1.0, 0.7, 1.2);

  const ac = new AbortController();
  const onClose = () => {
    if (!res.writableEnded) ac.abort();
  };
  res.on('close', onClose);
  const t0 = Date.now();

  try {
    const upstream = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}/stream`,
      {
        method: 'POST',
        headers: {
          'xi-api-key': apiKey,
          'Content-Type': 'application/json',
          Accept: 'audio/mpeg',
        },
        body: JSON.stringify({
          text: params.text,
          model_id: modelId,
          voice_settings: {
            stability,
            similarity_boost: similarityBoost,
            style,
            use_speaker_boost: true,
            speed,
          },
        }),
        signal: ac.signal,
      },
    );

    if (!upstream.ok) {
      let detail = `ElevenLabs synthesis failed (HTTP ${upstream.status}).`;
      try {
        const json = (await upstream.json()) as {
          detail?: string | { message?: string; status?: string };
          error?: string;
        };
        if (typeof json.detail === 'string') detail = json.detail;
        else if (json.detail?.message) detail = json.detail.message;
        else if (json.error) detail = json.error;
      } catch {
        // Keep HTTP fallback message
      }
      if (!res.headersSent) {
        const status =
          upstream.status === 401 || upstream.status === 403 || upstream.status === 429
            ? upstream.status
            : 502;
        res.status(status).json({
          error: detail.slice(0, 300),
          code:
            upstream.status === 401 || upstream.status === 403
              ? 'elevenlabs_unauthorized'
              : upstream.status === 429
                ? 'elevenlabs_rate_limit'
                : 'elevenlabs_error',
        });
      }
      return;
    }

    const buf = Buffer.from(await upstream.arrayBuffer());
    const latencyMs = Date.now() - t0;
    lastMeasuredLatencyMs = latencyMs;

    if (ac.signal.aborted || res.writableEnded) return;

    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('x-tts-engine', 'elevenlabs');
    res.setHeader('x-tts-latency-ms', String(latencyMs));
    res.setHeader('x-elevenlabs-voice', voiceId);
    res.setHeader('x-elevenlabs-model', modelId);
    res.status(200).send(buf);
  } catch (err) {
    if (ac.signal.aborted) {
      if (!res.writableEnded) res.end();
      return;
    }
    if (!res.headersSent) {
      res.status(503).json({
        error:
          err instanceof Error
            ? `ElevenLabs network error: ${err.message.slice(0, 220)}`
            : 'Unable to reach ElevenLabs TTS API.',
        code: 'elevenlabs_network',
      });
    }
  } finally {
    res.off('close', onClose);
  }
}
