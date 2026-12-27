import type { AudioMetricsFrame, KokoroLangCode } from '../../types/vision';

export interface KokoroSpeakRequest {
  text: string;
  voice: string;
  langCode: KokoroLangCode;
  speed: number;
  sourceLabel?: string;
}

export interface KokoroPlayerCallbacks {
  onGeneratingStart?: () => void;
  onPlaybackStart?: () => void;
  onPlaybackProgress?: (progress: number) => void;
  onPlaybackEnd?: () => void;
  onError?: (message: string) => void;
  onMetrics?: (metrics: AudioMetricsFrame) => void;
  onLatency?: (latencyMs: number) => void;
}

const MAX_CLIENT_CACHE_ENTRIES = 24;
const MAX_CLIENT_CACHE_BYTES = 6 * 1024 * 1024; // 6 MB cap for repeated short phrases like "Yes?"

interface QueuedSpeechItem extends KokoroSpeakRequest {
  generation: number;
  totalChars: number;
  charOffset: number;
  resolve: (ok: boolean) => void;
}

/**
 * Local Kokoro-82M sequential WAV playback engine with:
 * - Gesture-safe AudioContext unlocking
 * - Real Web Audio AnalyserNode FFT amplitude metering for the particle sphere
 *   (only attaches MediaElementSource when AudioContext is running so iframe audio
 *   is never muted by a suspended context)
 * - Immediate interruption with monotonic generation fencing + AbortController
 * - Honest error surfacing and real measured synthesis latency reporting
 */
export class KokoroAudioPlayer {
  private queue: QueuedSpeechItem[] = [];
  private processing = false;
  private generation = 0;
  private activeAbort: AbortController | null = null;
  private activeAudio: HTMLAudioElement | null = null;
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
  }

  public getLastLatencyMs(): number | null {
    return this.lastLatencyMs;
  }

  public getPlaybackPhase(): 'idle' | 'generating' | 'playing' {
    return this.playbackPhase;
  }

  public isPlaying(): boolean {
    return this.playbackPhase === 'playing' || Boolean(this.activeAudio);
  }

  public isBusy(): boolean {
    return this.processing || this.queue.length > 0 || Boolean(this.activeAudio);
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

  /**
   * Call synchronously inside a user gesture handler (button click / form submit)
   * so browsers inside iframes allow audio playback and Web Audio FFT metering.
   */
  public unlock(): void {
    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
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
   * Immediately halts current playback, aborts upstream synthesis, and clears all
   * queued chunks so stale responses can never play out of order.
   */
  public stop(): void {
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

    if (this.activeAudio) {
      try {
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

  private async synthesizeAndPlayItem(item: QueuedSpeechItem): Promise<boolean> {
    const cacheKey =
      item.text.length <= 160
        ? `${item.voice}|${item.langCode}|${item.speed.toFixed(2)}|${item.text}`
        : '';

    if (cacheKey) {
      const cached = this.getCachedBlob(cacheKey);
      if (cached) {
        this.lastLatencyMs = 1;
        this.callbacks.onLatency?.(1);
        return await this.playWavBlob(cached, item);
      }
    }

    this.playbackPhase = 'generating';
    this.callbacks.onGeneratingStart?.();

    const ac = new AbortController();
    this.activeAbort = ac;
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();

    try {
      const resp = await fetch('/api/voice/speak', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: item.text,
          voice: item.voice,
          langCode: item.langCode,
          speed: item.speed,
        }),
        signal: ac.signal,
      });

      if (ac.signal.aborted || item.generation !== this.generation) {
        return false;
      }

      if (!resp.ok) {
        let message = `Local Kokoro-82M speech failed (HTTP ${resp.status}).`;
        try {
          const json = (await resp.json()) as { error?: string };
          if (json.error) message = json.error;
        } catch {
          // keep fallback message
        }
        this.callbacks.onError?.(message);
        return false;
      }

      const headerLatency = Number(resp.headers.get('x-kokoro-latency-ms'));
      const elapsed =
        Number.isFinite(headerLatency) && headerLatency > 0
          ? headerLatency
          : Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0);
      this.lastLatencyMs = elapsed;
      this.callbacks.onLatency?.(elapsed);

      const blob = await resp.blob();
      if (ac.signal.aborted || item.generation !== this.generation) {
        return false;
      }
      if (!blob.size) {
        this.callbacks.onError?.('Kokoro-82M returned empty audio data.');
        return false;
      }

      if (cacheKey) {
        this.putCachedBlob(cacheKey, blob);
      }

      return await this.playWavBlob(blob, item);
    } catch (err) {
      if (ac.signal.aborted || item.generation !== this.generation) {
        return false;
      }
      const message =
        err instanceof Error
          ? err.message
          : 'Unable to reach local Kokoro-82M speech endpoint.';
      this.callbacks.onError?.(message);
      return false;
    } finally {
      if (this.activeAbort === ac) {
        this.activeAbort = null;
      }
    }
  }

  private playWavBlob(blob: Blob, item: QueuedSpeechItem): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      if (item.generation !== this.generation) {
        resolve(false);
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
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        this.stopMeter();
        audio.onended = null;
        audio.onerror = null;
        audio.ontimeupdate = null;
        if (this.activeAudio === audio) this.activeAudio = null;
        if (this.activeObjectUrl === url) {
          URL.revokeObjectURL(url);
          this.activeObjectUrl = null;
        }
        resolve(ok);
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
          if (!this.analyser) {
            this.analyser = this.audioCtx.createAnalyser();
            this.analyser.fftSize = 256;
            this.analyser.smoothingTimeConstant = 0.72;
            this.freqBuf = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
            this.timeBuf = new Uint8Array(new ArrayBuffer(this.analyser.fftSize));
          }
          src.connect(this.analyser);
          this.analyser.connect(this.audioCtx.destination);
          this.startMeter();
        } catch {
          // Audio element still plays directly to speakers even if Web Audio graph fails
        }
      }

      audio.ontimeupdate = () => {
        if (item.generation !== this.generation || !audio.duration || !Number.isFinite(audio.duration)) {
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
        this.callbacks.onError?.('Browser failed to decode/play Kokoro-82M WAV audio.');
        finish(false);
      };

      audio.play()
        .then(() => {
          if (item.generation === this.generation && !settled) {
            this.playbackPhase = 'playing';
            this.callbacks.onPlaybackStart?.();
          }
        })
        .catch((err: unknown) => {
          const msg =
            err instanceof Error
              ? `Audio playback blocked or failed: ${err.message}`
              : 'Audio playback was blocked by the browser.';
          this.callbacks.onError?.(msg);
          finish(false);
        });
    });
  }

  private startMeter(): void {
    if (this.meterRaf !== null || !this.analyser || !this.freqBuf || !this.timeBuf) return;
    const tick = () => {
      if (!this.analyser || !this.freqBuf || !this.timeBuf || !this.activeAudio) {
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
