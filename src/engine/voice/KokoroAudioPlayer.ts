import type { AudioMetricsFrame, KokoroLangCode } from '../../types/vision';

export interface KokoroSpeakRequest {
  text: string;
  voice: string;
  langCode: KokoroLangCode;
  speed: number;
  sourceLabel?: string;
  engine?: 'kokoro' | 'elevenlabs';
  endpoint?: string;
  payload?: Record<string, unknown>;
}

export interface KokoroPlayerCallbacks {
  onGeneratingStart?: () => void;
  onPlaybackStart?: () => void;
  onPlaybackProgress?: (progress: number) => void;
  onPlaybackEnd?: () => void;
  onError?: (message: string) => void;
  onMetrics?: (metrics: AudioMetricsFrame) => void;
  onLatency?: (latencyMs: number) => void;
  onEngineUsed?: (engine: 'kokoro' | 'elevenlabs') => void;
}

const MAX_CLIENT_CACHE_ENTRIES = 24;
const MAX_CLIENT_CACHE_BYTES = 6 * 1024 * 1024; // 6 MB cap for repeated short phrases like "Yes?"

interface QueuedSpeechItem extends KokoroSpeakRequest {
  generation: number;
  totalChars: number;
  charOffset: number;
  resolve: (ok: boolean) => void;
}

export interface AudioValidationResult {
  valid: boolean;
  format: string;
  reason?: string;
}

/**
 * Validates raw audio bytes returned by a TTS provider so malformed HTTP 200
 * JSON/HTML/text responses are rejected before decoding or playback.
 */
export function validateAudioMagicBytes(
  bytes: Uint8Array,
  mimeType?: string,
): AudioValidationResult {
  if (!bytes || bytes.length === 0) {
    return { valid: false, format: 'empty', reason: 'Audio payload is empty.' };
  }

  const headLen = Math.min(bytes.length, 32);
  let asciiHead = '';
  for (let i = 0; i < headLen; i++) {
    asciiHead += String.fromCharCode(bytes[i]);
  }
  const trimmedHead = asciiHead.trimStart().toLowerCase();
  if (
    trimmedHead.startsWith('{') ||
    trimmedHead.startsWith('[') ||
    trimmedHead.startsWith('<!doctype') ||
    trimmedHead.startsWith('<html') ||
    trimmedHead.startsWith('<?xml') ||
    trimmedHead.startsWith('<error')
  ) {
    return {
      valid: false,
      format: 'text',
      reason: 'Provider returned text/HTML/JSON instead of binary audio.',
    };
  }

  // WAV: RIFF....WAVE
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && // R
    bytes[1] === 0x49 && // I
    bytes[2] === 0x46 && // F
    bytes[3] === 0x46 && // F
    bytes[8] === 0x57 && // W
    bytes[9] === 0x41 && // A
    bytes[10] === 0x56 && // V
    bytes[11] === 0x45 // E
  ) {
    return { valid: true, format: 'wav' };
  }

  // MP3 with ID3 tag
  if (
    bytes.length >= 3 &&
    bytes[0] === 0x49 && // I
    bytes[1] === 0x44 && // D
    bytes[2] === 0x33 // 3
  ) {
    return { valid: true, format: 'mp3' };
  }

  // Raw MPEG audio frame sync (11 set bits, excluding 0xFF 0xFF padding)
  if (
    bytes.length >= 4 &&
    bytes[0] === 0xff &&
    (bytes[1] & 0xe0) === 0xe0 &&
    bytes[1] !== 0xff
  ) {
    return { valid: true, format: 'mp3' };
  }

  // Ogg container
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x4f && // O
    bytes[1] === 0x67 && // g
    bytes[2] === 0x67 && // g
    bytes[3] === 0x53 // S
  ) {
    return { valid: true, format: 'ogg' };
  }

  // FLAC
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x66 && // f
    bytes[1] === 0x4c && // L
    bytes[2] === 0x61 && // a
    bytes[3] === 0x43 // C
  ) {
    return { valid: true, format: 'flac' };
  }

  // MP4 / M4A (ftyp at offset 4)
  if (
    bytes.length >= 8 &&
    bytes[4] === 0x66 && // f
    bytes[5] === 0x74 && // t
    bytes[6] === 0x79 && // y
    bytes[7] === 0x70 // p
  ) {
    return { valid: true, format: 'mp4' };
  }

  // WebM / Matroska EBML header
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x1a &&
    bytes[1] === 0x45 &&
    bytes[2] === 0xdf &&
    bytes[3] === 0xa3
  ) {
    return { valid: true, format: 'webm' };
  }

  const normalizedMime = (mimeType || '').split(';')[0].trim().toLowerCase();
  if (normalizedMime.startsWith('audio/') && bytes.length >= 32) {
    return { valid: true, format: normalizedMime.replace('audio/', '') };
  }

  return {
    valid: false,
    format: 'unknown',
    reason: `Unrecognized audio format (${normalizedMime || 'no MIME type'}, ${bytes.length} bytes).`,
  };
}

function logTts(stage: string, detail?: Record<string, unknown>): void {
  if (typeof console === 'undefined') return;
  if (detail) {
    console.info(`[VISION TTS] ${stage}`, detail);
  } else {
    console.info(`[VISION TTS] ${stage}`);
  }
}

function logTtsError(stage: string, detail: Record<string, unknown>): void {
  if (typeof console === 'undefined') return;
  console.warn(`[VISION TTS] ${stage}`, detail);
}

/**
 * Dual-provider sequential audio playback engine (Kokoro-82M WAV & ElevenLabs MP3) with:
 * - Gesture-safe AudioContext unlocking
 * - Audio magic-byte validation to reject malformed HTTP 200 payloads
 * - Real Web Audio AnalyserNode FFT amplitude metering for the particle sphere
 *   (only attaches MediaElementSource when AudioContext is running so iframe audio
 *   is never muted by a suspended context)
 * - Interruptible AudioBufferSourceNode fallback routed through AnalyserNode
 * - Immediate interruption with monotonic generation fencing + AbortController
 * - Honest error surfacing and structured [VISION TTS] diagnostics (no secrets)
 */
export class KokoroAudioPlayer {
  private queue: QueuedSpeechItem[] = [];
  private processing = false;
  private generation = 0;
  private activeAbort: AbortController | null = null;
  private activeAudio: HTMLAudioElement | null = null;
  private activeBufferSource: AudioBufferSourceNode | null = null;
  private activeGainNode: GainNode | null = null;
  private activeObjectUrl: string | null = null;
  private volume = 1;
  private muted = false;
  private lastLatencyMs: number | null = null;
  private playbackPhase: 'idle' | 'generating' | 'playing' = 'idle';
  private blobCache = new Map<string, Blob>();
  private blobCacheBytes = 0;
  private lastPlayedKey = '';
  private lastPlayedAt = 0;

  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private freqBuf: Uint8Array<ArrayBuffer> | null = null;
  private timeBuf: Uint8Array<ArrayBuffer> | null = null;
  private meterRaf: number | null = null;
  private sourceNodeMap = new WeakMap<HTMLAudioElement, MediaElementAudioSourceNode>();

  private callbacks: KokoroPlayerCallbacks = {};

  public setCallbacks(callbacks: KokoroPlayerCallbacks): void {
    this.callbacks = callbacks;
  }

  public setVolume(volume: number, muted: boolean): void {
    this.volume = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 1));
    this.muted = muted;
    if (this.activeAudio) {
      this.activeAudio.volume = this.muted ? 0 : this.volume;
      this.activeAudio.muted = this.muted;
    }
    if (this.activeGainNode) {
      this.activeGainNode.gain.value = this.muted ? 0 : this.volume;
    }
  }

  public getLastLatencyMs(): number | null {
    return this.lastLatencyMs;
  }

  public getPlaybackPhase(): 'idle' | 'generating' | 'playing' {
    return this.playbackPhase;
  }

  public isPlaying(): boolean {
    return (
      this.playbackPhase === 'playing' ||
      Boolean(this.activeAudio) ||
      Boolean(this.activeBufferSource)
    );
  }

  public isBusy(): boolean {
    return (
      this.processing ||
      this.queue.length > 0 ||
      Boolean(this.activeAudio) ||
      Boolean(this.activeBufferSource)
    );
  }

  /**
   * Prevents accidental duplicate playback of the same reply within a short window.
   */
  public shouldSkipDuplicate(key: string, windowMs = 2000): boolean {
    const now = Date.now();
    if (key && key === this.lastPlayedKey && now - this.lastPlayedAt < windowMs) {
      return true;
    }
    this.lastPlayedKey = key;
    this.lastPlayedAt = now;
    return false;
  }

  private getCachedBlob(key: string): Blob | null {
    const hit = this.blobCache.get(key);
    if (!hit) return null;
    this.blobCache.delete(key);
    this.blobCache.set(key, hit);
    return hit;
  }

  private putCachedBlob(key: string, blob: Blob): void {
    if (blob.size > 1024 * 1024) return;
    const prev = this.blobCache.get(key);
    if (prev) {
      this.blobCacheBytes -= prev.size;
      this.blobCache.delete(key);
    }
    this.blobCache.set(key, blob);
    this.blobCacheBytes += blob.size;
    while (
      this.blobCache.size > MAX_CLIENT_CACHE_ENTRIES ||
      this.blobCacheBytes > MAX_CLIENT_CACHE_BYTES
    ) {
      const oldestKey = this.blobCache.keys().next().value;
      if (!oldestKey) break;
      const oldest = this.blobCache.get(oldestKey);
      if (oldest) this.blobCacheBytes -= oldest.size;
      this.blobCache.delete(oldestKey);
    }
  }

  private ensureAnalyser(): AnalyserNode | null {
    if (!this.audioCtx) return null;
    if (!this.analyser) {
      try {
        this.analyser = this.audioCtx.createAnalyser();
        this.analyser.fftSize = 256;
        this.analyser.smoothingTimeConstant = 0.72;
        this.freqBuf = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
        this.timeBuf = new Uint8Array(new ArrayBuffer(this.analyser.fftSize));
      } catch {
        return null;
      }
    }
    return this.analyser;
  }

  /**
   * Call synchronously inside a user gesture handler (button click / form submit)
   * so browsers inside iframes allow audio playback and Web Audio FFT metering.
   */
  public unlock(): void {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.audioCtx) {
      try {
        this.audioCtx = new AudioCtx();
      } catch {
        return;
      }
    }

    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume().catch(() => {
        // Best effort; playback still checks context state before routing audio
      });
    }

    // Play a tiny silent buffer synchronously inside the user gesture to unlock
    // Web Audio output reliably in Chromium/Safari and sandboxed iframes.
    try {
      const buf = this.audioCtx.createBuffer(1, 1, 22050);
      const src = this.audioCtx.createBufferSource();
      src.buffer = buf;
      src.connect(this.audioCtx.destination);
      src.start(0);
    } catch {
      // Best effort
    }
  }

  /**
   * Cheap gesture hook: only invokes unlock() when AudioContext is missing or suspended.
   */
  public unlockIfNeeded(): void {
    if (!this.audioCtx || this.audioCtx.state !== 'running') {
      this.unlock();
    }
  }

  /**
   * Queues one chunk for sequential local synthesis and playback.
   * Returns true if playback completed without error or interruption.
   */
  public enqueue(
    req: KokoroSpeakRequest,
    meta?: { totalChars?: number; charOffset?: number; generation?: number },
  ): Promise<boolean> {
    const cleanText = req.text.trim();
    if (!cleanText) return Promise.resolve(false);
    const generation = meta?.generation ?? this.generation;
    if (generation !== this.generation) return Promise.resolve(false);

    return new Promise<boolean>((resolve) => {
      this.queue.push({
        ...req,
        text: cleanText,
        generation,
        totalChars: meta?.totalChars ?? cleanText.length,
        charOffset: meta?.charOffset ?? 0,
        resolve,
      });
      if (!this.processing) {
        void this.drainQueue();
      }
    });
  }

  public getCurrentGeneration(): number {
    return this.generation;
  }

  /**
   * Immediately halts current playback (HTMLAudio or Web Audio fallback),
   * aborts upstream synthesis, and clears all queued chunks.
   */
  public stop(): void {
    const hadActive = Boolean(
      this.activeAbort || this.activeAudio || this.activeBufferSource || this.queue.length > 0,
    );
    this.generation += 1;

    if (this.activeAbort) {
      try {
        this.activeAbort.abort();
      } catch {
        // ignore
      }
      this.activeAbort = null;
    }

    this.stopMeter();

    if (this.activeBufferSource) {
      try {
        this.activeBufferSource.onended = null;
        this.activeBufferSource.stop();
        this.activeBufferSource.disconnect();
      } catch {
        // ignore
      }
      this.activeBufferSource = null;
    }

    if (this.activeGainNode) {
      try {
        this.activeGainNode.disconnect();
      } catch {
        // ignore
      }
      this.activeGainNode = null;
    }

    if (this.activeAudio) {
      try {
        this.activeAudio.onended = null;
        this.activeAudio.onerror = null;
        this.activeAudio.ontimeupdate = null;
        this.activeAudio.pause();
        this.activeAudio.currentTime = 0;
        this.activeAudio.src = '';
        this.activeAudio.load();
      } catch {
        // ignore
      }
      this.activeAudio = null;
    }

    if (this.activeObjectUrl) {
      URL.revokeObjectURL(this.activeObjectUrl);
      this.activeObjectUrl = null;
    }

    while (this.queue.length > 0) {
      const item = this.queue.shift();
      item?.resolve(false);
    }

    this.processing = false;
    this.playbackPhase = 'idle';
    this.emitZeroMetrics();

    if (hadActive) {
      logTts('interrupted', { generation: this.generation });
    }
  }

  public dispose(): void {
    this.stop();
    this.blobCache.clear();
    this.blobCacheBytes = 0;
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {
        // ignore
      });
      this.audioCtx = null;
      this.analyser = null;
    }
  }

  private async drainQueue(): Promise<void> {
    if (this.processing) return;
    this.processing = true;
    const startGen = this.generation;

    while (this.queue.length > 0 && this.generation === startGen) {
      const item = this.queue.shift()!;
      if (item.generation !== this.generation) {
        item.resolve(false);
        continue;
      }

      const ok = await this.synthesizeAndPlayItem(item);
      item.resolve(ok);
      if (!ok && item.generation === this.generation) {
        // Stop remaining stale chunks on real synthesis error so the user gets one clean error
        while (this.queue.length > 0) {
          this.queue.shift()?.resolve(false);
        }
        break;
      }
    }

    this.processing = false;
    this.playbackPhase = 'idle';
    this.stopMeter();
    this.emitZeroMetrics();

    if (this.generation === startGen) {
      this.callbacks.onPlaybackProgress?.(1);
      this.callbacks.onPlaybackEnd?.();
    }
  }

  /**
   * Direct single-attempt synthesis + playback used by DualTtsManager so primary/fallback
   * decisions receive the exact failure reason and abort cleanly on interruption.
   */
  public async trySpeakNow(
    req: KokoroSpeakRequest,
    generation: number,
    meta?: { totalChars?: number; charOffset?: number },
  ): Promise<{ ok: boolean; error?: string; aborted?: boolean }> {
    const cleanText = req.text.trim();
    if (!cleanText || generation !== this.generation) {
      return { ok: false, aborted: true };
    }
    const item: QueuedSpeechItem = {
      ...req,
      text: cleanText,
      generation,
      totalChars: meta?.totalChars ?? cleanText.length,
      charOffset: meta?.charOffset ?? 0,
      resolve: () => {},
    };
    return await this.synthesizeAndPlayItemDetailed(item, true);
  }

  private async synthesizeAndPlayItem(item: QueuedSpeechItem): Promise<boolean> {
    const res = await this.synthesizeAndPlayItemDetailed(item, false);
    return res.ok;
  }

  private async synthesizeAndPlayItemDetailed(
    item: QueuedSpeechItem,
    suppressErrorCallback: boolean,
  ): Promise<{ ok: boolean; error?: string; aborted?: boolean }> {
    const engine = item.engine ?? 'kokoro';
    const endpoint = item.endpoint ?? '/api/voice/speak';
    const bodyObj = item.payload ?? {
      text: item.text,
      voice: item.voice,
      langCode: item.langCode,
      speed: item.speed,
    };

    const cacheKey =
      item.text.length <= 160
        ? `${engine}|${endpoint}|${item.voice}|${item.langCode}|${item.speed.toFixed(2)}|${item.text}`
        : '';

    const engineLabel = engine === 'elevenlabs' ? 'ElevenLabs' : 'Kokoro-82M';

    if (cacheKey) {
      const cached = this.getCachedBlob(cacheKey);
      if (cached) {
        logTts('cache_hit', {
          engine,
          voice: item.voice,
          chars: item.text.length,
          bytes: cached.size,
          mime: cached.type || 'unknown',
        });
        this.lastLatencyMs = 1;
        this.callbacks.onLatency?.(1);
        this.callbacks.onEngineUsed?.(engine);
        const playRes = await this.playAudioBlob(cached, item);
        if (!playRes.ok && playRes.error && !suppressErrorCallback) {
          this.callbacks.onError?.(playRes.error);
        }
        return {
          ok: playRes.ok,
          aborted: item.generation !== this.generation,
          error: playRes.error,
        };
      }
    }

    this.playbackPhase = 'generating';
    this.callbacks.onGeneratingStart?.();

    const ac = new AbortController();
    this.activeAbort = ac;
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();

    logTts('request', {
      engine,
      endpoint,
      voice: item.voice,
      chars: item.text.length,
    });

    try {
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyObj),
        signal: ac.signal,
      });

      if (ac.signal.aborted || item.generation !== this.generation) {
        logTts('aborted_after_response', { engine });
        return { ok: false, aborted: true };
      }

      if (!resp.ok) {
        let message = `${engineLabel} speech failed (HTTP ${resp.status}).`;
        try {
          const json = (await resp.json()) as { error?: string };
          if (json.error) message = json.error;
        } catch {
          // keep fallback message
        }
        logTtsError('generation_failed', { engine, status: resp.status, error: message });
        if (!suppressErrorCallback) this.callbacks.onError?.(message);
        return { ok: false, error: message };
      }

      const headerLatency = Number(
        resp.headers.get('x-tts-latency-ms') || resp.headers.get('x-kokoro-latency-ms'),
      );
      const elapsed =
        Number.isFinite(headerLatency) && headerLatency > 0
          ? headerLatency
          : Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0);
      this.lastLatencyMs = elapsed;
      this.callbacks.onLatency?.(elapsed);
      this.callbacks.onEngineUsed?.(engine);

      const expectedMime =
        resp.headers.get('content-type')?.split(';')[0]?.trim() ||
        (engine === 'elevenlabs' ? 'audio/mpeg' : 'audio/wav');

      const arrayBuf = await resp.arrayBuffer();
      if (ac.signal.aborted || item.generation !== this.generation) {
        logTts('aborted_after_download', { engine });
        return { ok: false, aborted: true };
      }

      const bytes = new Uint8Array(arrayBuf);
      const validation = validateAudioMagicBytes(bytes, expectedMime);
      logTts('audio_received', {
        engine,
        latencyMs: elapsed,
        bytes: bytes.length,
        mime: expectedMime,
        format: validation.format,
        valid: validation.valid,
      });

      if (!validation.valid) {
        const message = `${engineLabel} returned invalid audio: ${validation.reason}`;
        logTtsError('validation_failed', { engine, format: validation.format, bytes: bytes.length });
        if (!suppressErrorCallback) this.callbacks.onError?.(message);
        return { ok: false, error: message };
      }

      const resolvedMime = expectedMime.startsWith('audio/')
        ? expectedMime
        : engine === 'elevenlabs'
          ? 'audio/mpeg'
          : 'audio/wav';
      const blob = new Blob([arrayBuf], { type: resolvedMime });

      if (cacheKey) {
        this.putCachedBlob(cacheKey, blob);
      }

      const playRes = await this.playAudioBlob(blob, item);
      if (!playRes.ok && playRes.error && !suppressErrorCallback) {
        this.callbacks.onError?.(playRes.error);
      }
      return {
        ok: playRes.ok,
        aborted: item.generation !== this.generation,
        error: playRes.ok ? undefined : playRes.error ?? `Browser failed to play ${engineLabel} audio.`,
      };
    } catch (err) {
      if (ac.signal.aborted || item.generation !== this.generation) {
        logTts('aborted', { engine });
        return { ok: false, aborted: true };
      }
      const message =
        err instanceof Error
          ? err.message
          : `Unable to reach ${engineLabel} speech endpoint.`;
      logTtsError('request_error', { engine, error: message });
      if (!suppressErrorCallback) this.callbacks.onError?.(message);
      return { ok: false, error: message };
    } finally {
      if (this.activeAbort === ac) {
        this.activeAbort = null;
      }
    }
  }

  private playAudioBlob(
    blob: Blob,
    item: QueuedSpeechItem,
  ): Promise<{ ok: boolean; error?: string }> {
    const engine = item.engine ?? 'kokoro';
    const engineLabel = engine === 'elevenlabs' ? 'ElevenLabs' : 'Kokoro-82M';
    const formatLabel = engine === 'elevenlabs' ? 'MP3' : 'WAV';

    return new Promise<{ ok: boolean; error?: string }>((resolve) => {
      if (item.generation !== this.generation) {
        resolve({ ok: false });
        return;
      }

      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.preload = 'auto';
      audio.volume = this.muted ? 0 : this.volume;
      audio.muted = this.muted;

      this.activeObjectUrl = url;
      this.activeAudio = audio;

      let settled = false;
      let fallbackAttempted = false;

      const finish = (ok: boolean, error?: string) => {
        if (settled) return;
        settled = true;
        this.stopMeter();
        audio.onended = null;
        audio.onerror = null;
        audio.ontimeupdate = null;
        if (this.activeBufferSource) {
          try {
            this.activeBufferSource.onended = null;
            this.activeBufferSource.disconnect();
          } catch {
            // ignore
          }
          this.activeBufferSource = null;
        }
        if (this.activeGainNode) {
          try {
            this.activeGainNode.disconnect();
          } catch {
            // ignore
          }
          this.activeGainNode = null;
        }
        if (this.activeAudio === audio) this.activeAudio = null;
        if (this.activeObjectUrl === url) {
          URL.revokeObjectURL(url);
          this.activeObjectUrl = null;
        }
        this.playbackPhase = 'idle';
        this.emitZeroMetrics();
        logTts('playback_end', {
          engine,
          ok,
          interrupted: item.generation !== this.generation,
          ...(error ? { error } : {}),
        });
        resolve({ ok, error });
      };

      const attemptWebAudioFallback = (triggerReason: string, isAutoplayBlock: boolean) => {
        if (fallbackAttempted || settled || item.generation !== this.generation) {
          return;
        }
        fallbackAttempted = true;

        if (!this.audioCtx || this.audioCtx.state !== 'running') {
          const message = isAutoplayBlock
            ? 'Browser blocked autoplay — click anywhere once to enable voice output.'
            : `Browser failed to decode/play ${engineLabel} ${formatLabel} audio (${triggerReason}).`;
          logTtsError('playback_failed_no_fallback', { engine, triggerReason, isAutoplayBlock });
          finish(false, message);
          return;
        }

        // Release the failed HTMLAudioElement before decoding with Web Audio
        try {
          audio.pause();
          audio.onended = null;
          audio.onerror = null;
          audio.ontimeupdate = null;
          if (this.activeAudio === audio) this.activeAudio = null;
        } catch {
          // ignore
        }

        logTts('web_audio_fallback', { engine, triggerReason, bytes: blob.size });
        void blob
          .arrayBuffer()
          .then((ab) => this.audioCtx!.decodeAudioData(ab.slice(0)))
          .then((audioBuf) => {
            if (item.generation !== this.generation || settled || !this.audioCtx) {
              finish(false);
              return;
            }
            const gain = this.audioCtx.createGain();
            gain.gain.value = this.muted ? 0 : this.volume;
            const src = this.audioCtx.createBufferSource();
            src.buffer = audioBuf;
            src.connect(gain);

            const analyser = this.ensureAnalyser();
            if (analyser) {
              gain.connect(analyser);
              analyser.connect(this.audioCtx.destination);
            } else {
              gain.connect(this.audioCtx.destination);
            }

            this.activeGainNode = gain;
            this.activeBufferSource = src;
            src.onended = () => finish(true);
            src.start(0);
            this.playbackPhase = 'playing';
            this.startMeter();
            logTts('playback_start', {
              engine,
              mode: 'web_audio_fallback',
              durationSec: Number(audioBuf.duration.toFixed(2)),
            });
            this.callbacks.onPlaybackStart?.();
          })
          .catch((decodeErr: unknown) => {
            const detail =
              decodeErr instanceof Error ? decodeErr.message : 'decodeAudioData rejected';
            const message = isAutoplayBlock
              ? 'Browser blocked autoplay — click anywhere once to enable voice output.'
              : `Browser failed to decode ${engineLabel} ${formatLabel} audio (${detail}).`;
            logTtsError('decode_failed', { engine, error: detail });
            finish(false, message);
          });
      };

      // Only wire AnalyserNode when AudioContext is genuinely running; otherwise Chrome
      // inside iframes silences MediaElementAudioSourceNode output completely.
      if (this.audioCtx && this.audioCtx.state === 'running') {
        try {
          let src = this.sourceNodeMap.get(audio);
          if (!src) {
            src = this.audioCtx.createMediaElementSource(audio);
            this.sourceNodeMap.set(audio, src);
          }
          const analyser = this.ensureAnalyser();
          if (analyser) {
            src.connect(analyser);
            analyser.connect(this.audioCtx.destination);
            this.startMeter();
          }
        } catch {
          // Audio element still plays directly to speakers even if Web Audio graph fails
        }
      }

      audio.ontimeupdate = () => {
        if (
          item.generation !== this.generation ||
          !audio.duration ||
          !Number.isFinite(audio.duration)
        ) {
          return;
        }
        const chunkProgress = Math.max(0, Math.min(1, audio.currentTime / audio.duration));
        const overall =
          item.totalChars > 0
            ? (item.charOffset + item.text.length * chunkProgress) / item.totalChars
            : chunkProgress;
        this.callbacks.onPlaybackProgress?.(Math.max(0, Math.min(1, overall)));
      };

      audio.onended = () => finish(true);
      audio.onerror = () => {
        const mediaErr = audio.error?.message || `media error code ${audio.error?.code ?? 'unknown'}`;
        logTtsError('html_audio_error', { engine, error: mediaErr });
        attemptWebAudioFallback(mediaErr, false);
      };

      audio
        .play()
        .then(() => {
          if (item.generation === this.generation && !settled) {
            this.playbackPhase = 'playing';
            logTts('playback_start', {
              engine,
              mode: 'html_audio',
              mime: blob.type || 'unknown',
              bytes: blob.size,
            });
            this.callbacks.onPlaybackStart?.();
          }
        })
        .catch((err: unknown) => {
          if (settled || item.generation !== this.generation) {
            finish(false);
            return;
          }
          const errName = err instanceof Error ? err.name : '';
          const errMsg = err instanceof Error ? err.message : 'audio.play() rejected';
          const isAutoplayBlock =
            errName === 'NotAllowedError' || /notallowed|interact|autoplay/i.test(errMsg);
          logTtsError('html_audio_play_rejected', { engine, name: errName, error: errMsg });
          attemptWebAudioFallback(errMsg, isAutoplayBlock);
        });
    });
  }

  private startMeter(): void {
    if (this.meterRaf !== null || !this.analyser || !this.freqBuf || !this.timeBuf) return;
    const tick = () => {
      if (
        !this.analyser ||
        !this.freqBuf ||
        !this.timeBuf ||
        (!this.activeAudio && !this.activeBufferSource)
      ) {
        this.meterRaf = null;
        return;
      }
      this.analyser.getByteFrequencyData(this.freqBuf);
      this.analyser.getByteTimeDomainData(this.timeBuf);

      let sumSq = 0;
      let peak = 0;
      for (let i = 0; i < this.timeBuf.length; i++) {
        const centered = (this.timeBuf[i] - 128) / 128;
        sumSq += centered * centered;
        const abs = Math.abs(centered);
        if (abs > peak) peak = abs;
      }
      const rms = Math.min(1, Math.sqrt(sumSq / this.timeBuf.length) * 2.1);

      const n = this.freqBuf.length;
      const bandAvg = (start: number, end: number) => {
        let sum = 0;
        const count = Math.max(1, end - start);
        for (let i = start; i < end; i++) sum += this.freqBuf![i] / 255;
        return Math.min(1, (sum / count) * 1.45);
      };
      const low = bandAvg(0, Math.floor(n * 0.16));
      const mid = bandAvg(Math.floor(n * 0.16), Math.floor(n * 0.52));
      const high = bandAvg(Math.floor(n * 0.52), n);
      const intensity = Math.min(1, rms * 0.65 + mid * 0.35);

      this.callbacks.onMetrics?.({
        rms,
        peak,
        low,
        mid,
        high,
        intensity,
        voiceActive: rms > 0.03,
        speechOnset: false,
        silenceMs: rms > 0.03 ? 0 : 100,
        source: 'output',
      });

      this.meterRaf = requestAnimationFrame(tick);
    };
    this.meterRaf = requestAnimationFrame(tick);
  }

  private stopMeter(): void {
    if (this.meterRaf !== null) {
      cancelAnimationFrame(this.meterRaf);
      this.meterRaf = null;
    }
  }

  private emitZeroMetrics(): void {
    this.callbacks.onMetrics?.({
      rms: 0,
      peak: 0,
      low: 0,
      mid: 0,
      high: 0,
      intensity: 0,
      voiceActive: false,
      speechOnset: false,
      silenceMs: 0,
      source: 'none',
    });
  }
}
