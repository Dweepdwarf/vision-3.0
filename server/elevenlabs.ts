import { getDecryptedSecret } from './secrets';
import type { EmotionId } from '../src/types/vision';

const ELEVENLABS_API_BASE = 'https://api.elevenlabs.io/v1';

export async function testElevenLabsConnection(): Promise<{
  ok: boolean;
  voiceCount?: number;
  error?: string;
}> {
  const apiKey = getDecryptedSecret('elevenlabs');
  if (!apiKey) {
    return { ok: false, error: 'ElevenLabs API key is not configured.' };
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    const res = await fetch(`${ELEVENLABS_API_BASE}/voices`, {
      method: 'GET',
      headers: { 'xi-api-key': apiKey },
      signal: controller.signal,
    });
    clearTimeout(timer);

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
  }
}

export async function listElevenLabsVoices(): Promise<{
  voices: Array<{ voiceId: string; name: string; category?: string; previewUrl?: string }>;
  error?: string;
}> {
  const apiKey = getDecryptedSecret('elevenlabs');
  if (!apiKey) {
    return { voices: [], error: 'ElevenLabs API key is not configured.' };
  }
  const res = await fetch(`${ELEVENLABS_API_BASE}/voices`, {
    method: 'GET',
    headers: { 'xi-api-key': apiKey },
  });
  if (!res.ok) {
    return { voices: [], error: `HTTP ${res.status}: ${res.statusText}` };
  }
  const json = (await res.json()) as {
    voices?: Array<{ voice_id?: string; name?: string; category?: string; preview_url?: string }>;
  };
  const voices = (json.voices ?? [])
    .filter((v) => typeof v.voice_id === 'string')
    .map((v) => ({
      voiceId: v.voice_id!,
      name: v.name ?? v.voice_id!,
      category: v.category,
      previewUrl: v.preview_url,
    }));
  return { voices };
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

export async function synthesizeElevenLabsSpeech(options: {
  text: string;
  voiceId: string;
  modelId: string;
  stability: number;
  similarityBoost: number;
  style: number;
  speed: number;
  outputFormat: string;
  emotion?: EmotionId;
}): Promise<{ ok: true; audioBuffer: Buffer; contentType: string } | { ok: false; status: number; error: string }> {
  const apiKey = getDecryptedSecret('elevenlabs');
  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      error: 'ElevenLabs API key is not configured. Add it in Settings → Secrets.',
    };
  }

  const mod = emotionVoiceModifiers(options.emotion);
  const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
  const safeVoiceId = encodeURIComponent(options.voiceId.trim());
  const format = encodeURIComponent(options.outputFormat || 'mp3_44100_128');

  const res = await fetch(`${ELEVENLABS_API_BASE}/text-to-speech/${safeVoiceId}?output_format=${format}`, {
    method: 'POST',
    headers: {
      'xi-api-key': apiKey,
      'Content-Type': 'application/json',
      Accept: 'audio/mpeg',
    },
    body: JSON.stringify({
      text: options.text.slice(0, 2500),
      model_id: options.modelId || 'eleven_multilingual_v2',
      voice_settings: {
        stability: clamp(options.stability + mod.stabilityDelta, 0, 1),
        similarity_boost: clamp(options.similarityBoost, 0, 1),
        style: clamp(options.style + mod.styleDelta, 0, 1),
        use_speaker_boost: true,
        speed: clamp(options.speed + mod.speedDelta, 0.7, 1.2),
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    return {
      ok: false,
      status: res.status || 502,
      error: `ElevenLabs HTTP ${res.status}: ${errText.slice(0, 250) || res.statusText}`,
    };
  }

  const arrayBuf = await res.arrayBuffer();
  return {
    ok: true,
    audioBuffer: Buffer.from(arrayBuf),
    contentType: res.headers.get('content-type') || 'audio/mpeg',
  };
}
