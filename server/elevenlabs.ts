import { getDecryptedSecret } from './secrets';
import type { ElevenLabsVoiceEntry, EmotionId } from '../src/types/vision';

const ELEVENLABS_API_BASE = 'https://api.elevenlabs.io/v1';

export const VISION_PREVIEW_SAMPLE_PHRASE =
  'Hello. I am VISION. How can I help you today?';

export async function testElevenLabsConnection(): Promise<{
  ok: boolean;
  voiceCount?: number;
  error?: string;
}> {
  const apiKey = getDecryptedSecret('elevenlabs');
  if (!apiKey) {
    return { ok: false, error: 'ElevenLabs API key is not configured.' };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch(`${ELEVENLABS_API_BASE}/voices`, {
      method: 'GET',
      headers: { 'xi-api-key': apiKey },
      signal: controller.signal,
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return {
        ok: false,
        error: `HTTP ${res.status}: ${text.slice(0, 180) || res.statusText}`,
      };
    }
    const json = (await res.json()) as { voices?: unknown[] };
    return {
      ok: true,
      voiceCount: Array.isArray(json.voices) ? json.voices.length : 0,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message.slice(0, 200) : 'ElevenLabs test failed.',
    };
  } finally {
    clearTimeout(timer);
  }
}

interface RawAccountVoice {
  voice_id?: string;
  name?: string;
  description?: string;
  category?: string;
  preview_url?: string;
  labels?: Record<string, string>;
  fine_tuning?: { language?: string };
}

interface RawSharedVoice {
  voice_id?: string;
  public_owner_id?: string;
  name?: string;
  description?: string;
  category?: string;
  preview_url?: string;
  language?: string;
  accent?: string;
  gender?: string;
  age?: string;
  use_case?: string;
  descriptive?: string;
  labels?: Record<string, string>;
}

function mapAccountVoice(v: RawAccountVoice): ElevenLabsVoiceEntry {
  const labels = v.labels ?? {};
  const language = labels.language || v.fine_tuning?.language || undefined;
  return {
    voiceId: v.voice_id!,
    name: v.name ?? v.voice_id!,
    description: v.description || labels.description || undefined,
    category: v.category || 'premade',
    language,
    accent: labels.accent || undefined,
    gender: labels.gender || undefined,
    age: labels.age || undefined,
    useCase: labels.use_case || labels['use case'] || undefined,
    descriptive: labels.descriptive || undefined,
    previewUrl: v.preview_url || undefined,
    labels,
    source: 'account',
    supportsStyle: true,
    supportsSpeakerBoost: true,
  };
}

function mapSharedVoice(v: RawSharedVoice): ElevenLabsVoiceEntry {
  const labels: Record<string, string> = { ...(v.labels ?? {}) };
  if (v.language && !labels.language) labels.language = v.language;
  if (v.accent && !labels.accent) labels.accent = v.accent;
  if (v.gender && !labels.gender) labels.gender = v.gender;
  if (v.age && !labels.age) labels.age = v.age;
  if (v.use_case && !labels.use_case) labels.use_case = v.use_case;
  if (v.descriptive && !labels.descriptive) labels.descriptive = v.descriptive;
  return {
    voiceId: v.voice_id!,
    name: v.name ?? v.voice_id!,
    description: v.description || undefined,
    category: v.category || 'shared',
    language: v.language || labels.language || undefined,
    accent: v.accent || labels.accent || undefined,
    gender: v.gender || labels.gender || undefined,
    age: v.age || labels.age || undefined,
    useCase: v.use_case || labels.use_case || undefined,
    descriptive: v.descriptive || labels.descriptive || undefined,
    previewUrl: v.preview_url || undefined,
    labels,
    source: 'shared',
    supportsStyle: true,
    supportsSpeakerBoost: true,
  };
}

export async function listElevenLabsVoices(): Promise<{
  voices: ElevenLabsVoiceEntry[];
  configured: boolean;
  fetchedAt: string;
  error?: string;
}> {
  const apiKey = getDecryptedSecret('elevenlabs');
  const fetchedAt = new Date().toISOString();
  if (!apiKey) {
    return {
      voices: [],
      configured: false,
      fetchedAt,
      error: 'ElevenLabs API key is not configured. Add it in Settings → Secrets.',
    };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 14_000);
  try {
    const res = await fetch(`${ELEVENLABS_API_BASE}/voices`, {
      method: 'GET',
      headers: { 'xi-api-key': apiKey },
      signal: controller.signal,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return {
        voices: [],
        configured: true,
        fetchedAt,
        error: `ElevenLabs HTTP ${res.status}: ${text.slice(0, 180) || res.statusText}`,
      };
    }
    const json = (await res.json()) as { voices?: RawAccountVoice[] };
    const voices = (json.voices ?? [])
      .filter((v) => typeof v.voice_id === 'string' && v.voice_id.length > 0)
      .map(mapAccountVoice);
    return { voices, configured: true, fetchedAt };
  } catch (err) {
    return {
      voices: [],
      configured: true,
      fetchedAt,
      error: err instanceof Error ? err.message.slice(0, 200) : 'Unable to fetch ElevenLabs voices.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function listSharedElevenLabsVoices(params: {
  search?: string;
  language?: string;
  gender?: string;
  accent?: string;
  category?: string;
  pageSize?: number;
}): Promise<{
  voices: ElevenLabsVoiceEntry[];
  configured: boolean;
  fetchedAt: string;
  hasMore?: boolean;
  error?: string;
}> {
  const apiKey = getDecryptedSecret('elevenlabs');
  const fetchedAt = new Date().toISOString();
  if (!apiKey) {
    return {
      voices: [],
      configured: false,
      fetchedAt,
      error: 'ElevenLabs API key is not configured. Add it in Settings → Secrets.',
    };
  }

  const query = new URLSearchParams();
  query.set('page_size', String(Math.min(100, Math.max(10, params.pageSize ?? 50))));
  if (params.search?.trim()) query.set('search', params.search.trim().slice(0, 100));
  if (params.language?.trim()) query.set('language', params.language.trim().slice(0, 32));
  if (params.gender?.trim()) query.set('gender', params.gender.trim().slice(0, 32));
  if (params.accent?.trim()) query.set('accent', params.accent.trim().slice(0, 48));
  if (params.category?.trim()) query.set('category', params.category.trim().slice(0, 48));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 14_000);
  try {
    const res = await fetch(`${ELEVENLABS_API_BASE}/shared-voices?${query.toString()}`, {
      method: 'GET',
      headers: { 'xi-api-key': apiKey },
      signal: controller.signal,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      const msg =
        res.status === 401 || res.status === 403
          ? 'Your ElevenLabs API key does not have permission to browse shared library voices (voices_read). Account voices remain available.'
          : `ElevenLabs HTTP ${res.status}: ${text.slice(0, 180) || res.statusText}`;
      return {
        voices: [],
        configured: true,
        fetchedAt,
        error: msg,
      };
    }
    const json = (await res.json()) as {
      voices?: RawSharedVoice[];
      has_more?: boolean;
    };
    const voices = (json.voices ?? [])
      .filter((v) => typeof v.voice_id === 'string' && v.voice_id.length > 0)
      .map(mapSharedVoice);
    return {
      voices,
      configured: true,
      fetchedAt,
      hasMore: Boolean(json.has_more),
    };
  } catch (err) {
    return {
      voices: [],
      configured: true,
      fetchedAt,
      error:
        err instanceof Error
          ? err.message.slice(0, 200)
          : 'Unable to fetch ElevenLabs shared voice library.',
    };
  } finally {
    clearTimeout(timer);
  }
}

function emotionVoiceModifiers(emotion?: EmotionId): {
  stabilityDelta: number;
  styleDelta: number;
  speedDelta: number;
} {
  switch (emotion) {
    case 'excitement':
    case 'happiness':
      return { stabilityDelta: -0.08, styleDelta: 0.14, speedDelta: 0.04 };
    case 'calmness':
    case 'empathy':
      return { stabilityDelta: 0.1, styleDelta: -0.06, speedDelta: -0.05 };
    case 'sadness':
    case 'sleepiness':
      return { stabilityDelta: 0.12, styleDelta: -0.1, speedDelta: -0.1 };
    case 'anger':
    case 'determination':
      return { stabilityDelta: -0.05, styleDelta: 0.18, speedDelta: 0.03 };
    default:
      return { stabilityDelta: 0, styleDelta: 0, speedDelta: 0 };
  }
}

export interface ElevenLabsSpeechOptions {
  text: string;
  voiceId: string;
  modelId: string;
  stability: number;
  similarityBoost: number;
  style: number;
  speed: number;
  speakerBoost?: boolean;
  outputFormat: string;
  emotion?: EmotionId;
  stream?: boolean;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export async function openElevenLabsSpeechStream(
  options: ElevenLabsSpeechOptions,
): Promise<
  | { ok: true; response: Response; contentType: string; streaming: boolean }
  | { ok: false; status: number; error: string; code: string }
> {
  const apiKey = getDecryptedSecret('elevenlabs');
  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      code: 'ELEVENLABS_NOT_CONFIGURED',
      error: 'ElevenLabs API key is not configured. Add it in Settings → Secrets.',
    };
  }

  const mod = emotionVoiceModifiers(options.emotion);
  const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
  const safeVoiceId = encodeURIComponent(options.voiceId.trim());
  const format = encodeURIComponent(options.outputFormat || 'mp3_44100_128');
  const useStream = options.stream !== false;
  const endpoint = useStream
    ? `${ELEVENLABS_API_BASE}/text-to-speech/${safeVoiceId}/stream?output_format=${format}`
    : `${ELEVENLABS_API_BASE}/text-to-speech/${safeVoiceId}?output_format=${format}`;

  const modelId = options.modelId || 'eleven_multilingual_v2';
  const supportsStyle = !/flash|monolingual/i.test(modelId);
  const voiceSettings: Record<string, number | boolean> = {
    stability: clamp(options.stability + mod.stabilityDelta, 0, 1),
    similarity_boost: clamp(options.similarityBoost, 0, 1),
    speed: clamp(options.speed + mod.speedDelta, 0.7, 1.2),
  };
  if (supportsStyle) {
    voiceSettings.style = clamp(options.style + mod.styleDelta, 0, 1);
  }
  if (options.speakerBoost !== undefined && supportsStyle) {
    voiceSettings.use_speaker_boost = Boolean(options.speakerBoost);
  }

  const controller = new AbortController();
  const timeoutMs = clamp(options.timeoutMs ?? 35_000, 10_000, 60_000);
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  const onExternalAbort = () => controller.abort();
  if (options.signal) {
    if (options.signal.aborted) {
      clearTimeout(timeout);
      return { ok: false, status: 499, code: 'CLIENT_ABORTED', error: 'Speech request stopped by client.' };
    }
    options.signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'xi-api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg',
      },
      signal: controller.signal,
      body: JSON.stringify({
        text: options.text.slice(0, 2500),
        model_id: modelId,
        voice_settings: voiceSettings,
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      const status = res.status || 502;
      const code =
        status === 401
          ? 'ELEVENLABS_UNAUTHORIZED'
          : status === 403
            ? 'ELEVENLABS_FORBIDDEN'
            : status === 429
              ? 'ELEVENLABS_RATE_LIMITED'
              : status === 404
                ? 'ELEVENLABS_VOICE_NOT_FOUND'
                : 'ELEVENLABS_ERROR';
      return {
        ok: false,
        status,
        code,
        error: `ElevenLabs HTTP ${status}: ${errText.slice(0, 250) || res.statusText}`,
      };
    }

    return {
      ok: true,
      response: res,
      contentType: res.headers.get('content-type') || 'audio/mpeg',
      streaming: useStream,
    };
  } catch (err) {
    if (options.signal?.aborted) {
      return { ok: false, status: 499, code: 'CLIENT_ABORTED', error: 'Speech request stopped by client.' };
    }
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      status: isAbort ? 504 : 502,
      code: isAbort ? 'ELEVENLABS_TIMEOUT' : 'ELEVENLABS_NETWORK_ERROR',
      error: isAbort
        ? `ElevenLabs request timed out after ${Math.round(timeoutMs / 1000)}s.`
        : err instanceof Error
          ? err.message.slice(0, 200)
          : 'Unable to reach ElevenLabs.',
    };
  } finally {
    clearTimeout(timeout);
    if (options.signal) {
      options.signal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export async function synthesizeElevenLabsSpeech(
  options: ElevenLabsSpeechOptions,
): Promise<{ ok: true; audioBuffer: Buffer; contentType: string } | { ok: false; status: number; code: string; error: string }> {
  const opened = await openElevenLabsSpeechStream({ ...options, stream: false });
  if (!opened.ok) return opened;
  const arrayBuf = await opened.response.arrayBuffer();
  return {
    ok: true,
    audioBuffer: Buffer.from(arrayBuf),
    contentType: opened.contentType,
  };
}
