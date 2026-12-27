import type { AudioMetricsFrame } from '../types/vision';
import { computeVadThreshold, smoothBand } from '../utils/voiceCommands';

export interface MicCaptureOptions {
  deviceId?: string;
  echoCancellation?: boolean;
  noiseSuppression?: boolean;
  autoGainControl?: boolean;
  sensitivity?: number;
}

export type AudioTelemetryListener = (frame: Readonly<AudioMetricsFrame>) => void;

const WORKLET_PROCESSOR_CODE = `
class VisionLevelProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._accSq = 0;
    this._peak = 0;
    this._count = 0;
    this._reportEvery = 1024;
  }
  process(inputs) {
    const input = inputs[0];
    if (input && input[0] && input[0].length > 0) {
      const ch = input[0];
      for (let i = 0; i < ch.length; i++) {
        const s = ch[i];
        this._accSq += s * s;
        const abs = s < 0 ? -s : s;
        if (abs > this._peak) this._peak = abs;
      }
      this._count += ch.length;
      if (this._count >= this._reportEvery) {
        const rms = Math.sqrt(this._accSq / this._count);
        this.port.postMessage({ rms, peak: this._peak });
        this._accSq = 0;
        this._peak = 0;
        this._count = 0;
      }
    }
    return true;
  }
}
registerProcessor('vision-level-processor', VisionLevelProcessor);
`;

/**
 * Real-time Web Audio API engine for both microphone input and ElevenLabs TTS
 * output playback. Prefers AudioWorklet for low-overhead RMS/peak metering with
 * automatic AnalyserNode FFT fallback. Zero random/simulated values.
 *
 * Uses preallocated typed arrays and a single mutable AudioMetricsFrame so the
 * 60 FPS Three.js atomic sphere reads live audio directly with zero GC churn.
 */
export class VisionAudioEngine {
  private ctx: AudioContext | null = null;
  private micAnalyser: AnalyserNode | null = null;
  private outAnalyser: AnalyserNode | null = null;
  private micFreqBuf: Uint8Array<ArrayBuffer> | null = null;
  private micTimeBuf: Float32Array<ArrayBuffer> | null = null;
  private outFreqBuf: Uint8Array<ArrayBuffer> | null = null;
  private outTimeBuf: Float32Array<ArrayBuffer> | null = null;

  private micStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private workletUrl: string | null = null;
  private workletLoaded = false;
  private workletAvailable = false;
  private workletRms = 0;
  private workletPeak = 0;
  private lastWorkletAt = 0;

  private currentAudioEl: HTMLAudioElement | null = null;
  private audioSource: MediaElementAudioSourceNode | null = null;
  private currentObjectUrl: string | null = null;
  private activePlayback = false;
  private activePlaybackId: string | null = null;
  private playbackEndedCb: (() => void) | null = null;

  private previewAudioEl: HTMLAudioElement | null = null;
  private previewObjectUrl: string | null = null;
  private previewVoiceId: string | null = null;
  private previewEndedCb: (() => void) | null = null;

  private sensitivity = 0.65;
  private outputVolume = 1.0;
  private onMicEndedCb: ((reason: string) => void) | null = null;
  private lastSampleMs = 0;
  private wasVoiceActive = false;
  private silenceAccumMs = 0;
  private lastUiNotifyMs = 0;
  private listeners = new Set<AudioTelemetryListener>();

  // Single mutable telemetry frame shared with 60 FPS WebGL loop (no allocations)
  public readonly frame: AudioMetricsFrame = {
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
  };

  public isWorkletActive(): boolean {
    return this.workletAvailable && this.workletNode !== null;
  }

  public isMicActive(): boolean {
    return Boolean(this.micStream && this.micStream.active);
  }

  public isPlayingOutput(): boolean {
    return this.activePlayback;
  }

  public getActivePlaybackId(): string | null {
    return this.activePlaybackId;
  }

  public getPreviewVoiceId(): string | null {
    return this.previewVoiceId;
  }

  public getPlaybackProgress(): { currentTime: number; duration: number; ratio: number } {
    const el = this.currentAudioEl;
    if (!el || !this.activePlayback) {
      return { currentTime: 0, duration: 0, ratio: 0 };
    }
    const duration = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 0;
    const currentTime = Number.isFinite(el.currentTime) && el.currentTime >= 0 ? el.currentTime : 0;
    const ratio = duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0;
    return { currentTime, duration, ratio };
  }

  public setSensitivity(sensitivity: number): void {
    this.sensitivity = Math.min(1, Math.max(0.1, sensitivity));
  }

  public setOutputVolume(volume: number): void {
    const clamped = Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 1.0;
    this.outputVolume = clamped;
    if (this.currentAudioEl) {
      this.currentAudioEl.volume = clamped;
    }
    if (this.previewAudioEl) {
      this.previewAudioEl.volume = clamped;
    }
  }

  public getOutputVolume(): number {
    return this.outputVolume;
  }

  public setOnMicEnded(cb: ((reason: string) => void) | null): void {
    this.onMicEndedCb = cb;
  }

  public subscribe(listener: AudioTelemetryListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();

      this.micAnalyser = this.ctx.createAnalyser();
      this.micAnalyser.fftSize = 512;
      this.micAnalyser.smoothingTimeConstant = 0.72;
      this.micFreqBuf = new Uint8Array(new ArrayBuffer(this.micAnalyser.frequencyBinCount));
      this.micTimeBuf = new Float32Array(new ArrayBuffer(this.micAnalyser.fftSize * 4));

      this.outAnalyser = this.ctx.createAnalyser();
      this.outAnalyser.fftSize = 512;
      this.outAnalyser.smoothingTimeConstant = 0.68;
      this.outFreqBuf = new Uint8Array(new ArrayBuffer(this.outAnalyser.frequencyBinCount));
      this.outTimeBuf = new Float32Array(new ArrayBuffer(this.outAnalyser.fftSize * 4));
      this.outAnalyser.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  private async ensureWorklet(ctx: AudioContext): Promise<boolean> {
    if (this.workletLoaded) return this.workletAvailable;
    this.workletLoaded = true;
    if (typeof AudioWorkletNode === 'undefined' || !ctx.audioWorklet) {
      this.workletAvailable = false;
      return false;
    }
    try {
      const blob = new Blob([WORKLET_PROCESSOR_CODE], { type: 'application/javascript' });
      this.workletUrl = URL.createObjectURL(blob);
      await ctx.audioWorklet.addModule(this.workletUrl);
      this.workletAvailable = true;
      return true;
    } catch {
      this.workletAvailable = false;
      return false;
    }
  }

  public async startMicrophone(
    options: MicCaptureOptions | string = {},
  ): Promise<{ ok: boolean; error?: string; usingWorklet?: boolean }> {
    const opts: MicCaptureOptions = typeof options === 'string' ? { deviceId: options } : options;
    if (typeof opts.sensitivity === 'number') this.setSensitivity(opts.sensitivity);

    this.stopMicrophone();

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return { ok: false, error: 'Microphone capture is not supported in this browser.' };
    }

    const audioConstraint: MediaTrackConstraints = {
      echoCancellation: opts.echoCancellation !== false,
      noiseSuppression: opts.noiseSuppression !== false,
      autoGainControl: opts.autoGainControl !== false,
    };
    if (opts.deviceId && opts.deviceId !== 'default') {
      audioConstraint.deviceId = { ideal: opts.deviceId };
    }

    try {
      this.micStream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraint });
      const activeStream = this.micStream;
      activeStream.getAudioTracks().forEach((track) => {
        track.onended = () => {
          if (this.micStream !== activeStream) return;
          this.stopMicrophone();
          this.onMicEndedCb?.('Microphone disconnected.');
        };
      });
      const ctx = this.ensureContext();
      if (!ctx || !this.micAnalyser) {
        this.stopMicrophone();
        return { ok: false, error: 'Web Audio API is unavailable.' };
      }

      this.micSource = ctx.createMediaStreamSource(this.micStream);
      this.micSource.connect(this.micAnalyser);

      const hasWorklet = await this.ensureWorklet(ctx);
      if (hasWorklet && this.micSource) {
        try {
          const node = new AudioWorkletNode(ctx, 'vision-level-processor');
          node.port.onmessage = (ev: MessageEvent<{ rms?: number; peak?: number }>) => {
            if (typeof ev.data?.rms === 'number') this.workletRms = ev.data.rms;
            if (typeof ev.data?.peak === 'number') this.workletPeak = ev.data.peak;
            this.lastWorkletAt = performance.now();
          };
          this.micSource.connect(node);
          this.workletNode = node;
        } catch {
          this.workletNode = null;
        }
      }

      return { ok: true, usingWorklet: Boolean(this.workletNode) };
    } catch (err) {
      this.stopMicrophone();
      const name = err instanceof Error ? err.name : '';
      const message =
        name === 'NotAllowedError' || name === 'PermissionDeniedError'
          ? 'Microphone permission denied. Allow microphone access in browser settings.'
          : name === 'NotFoundError' || name === 'DevicesNotFoundError'
            ? 'No microphone device found.'
            : name === 'NotReadableError'
              ? 'Microphone is busy or in use by another application.'
              : err instanceof Error
                ? err.message
                : 'Unable to open microphone.';
      return { ok: false, error: message };
    }
  }

  public stopMicrophone(): void {
    if (this.workletNode) {
      try {
        this.workletNode.port.onmessage = null;
        this.workletNode.disconnect();
      } catch {
        // ignore
      }
      this.workletNode = null;
    }
    if (this.micSource) {
      try {
        this.micSource.disconnect();
      } catch {
        // ignore
      }
      this.micSource = null;
    }
    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => t.stop());
      this.micStream = null;
    }
    this.workletRms = 0;
    this.workletPeak = 0;
    this.wasVoiceActive = false;
    this.silenceAccumMs = 0;
  }

  /**
   * Subtle crisp activation earcon when wake-word is detected (only invoked when
   * voiceAcknowledgement is enabled). Not a substitute for TTS speech.
   */
  public playActivationChime(kind: 'wake' | 'error' = 'wake'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = kind === 'wake' ? 'sine' : 'triangle';
      if (kind === 'wake') {
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(840, now + 0.09);
      } else {
        osc.frequency.setValueAtTime(300, now);
        osc.frequency.exponentialRampToValueAtTime(210, now + 0.14);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.055, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.19);
    } catch {
      // ignore if autoplay locked
    }
  }

  public async playAudioBlob(
    blob: Blob,
    onEnded?: () => void,
    playbackId?: string,
  ): Promise<void> {
    this.stopPreview();
    this.stopPlayback();
    const url = URL.createObjectURL(blob);
    this.currentObjectUrl = url;
    const audio = new Audio(url);
    audio.crossOrigin = 'anonymous';
    audio.volume = this.outputVolume;
    this.currentAudioEl = audio;
    this.activePlayback = true;
    this.activePlaybackId = playbackId ?? null;
    this.playbackEndedCb = onEnded ?? null;

    const ctx = this.ensureContext();
    if (ctx && this.outAnalyser) {
      try {
        this.audioSource = ctx.createMediaElementSource(audio);
        this.audioSource.connect(this.outAnalyser);
      } catch {
        // fallback leaves element output connected natively
      }
    }

    const finalize = () => {
      if (this.currentAudioEl !== audio) return;
      const cb = this.playbackEndedCb;
      const endedId = this.activePlaybackId ?? undefined;
      this.playbackEndedCb = null;
      this.stopPlayback(endedId);
      cb?.();
    };

    audio.addEventListener('ended', finalize, { once: true });
    audio.addEventListener('error', finalize, { once: true });

    try {
      await audio.play();
    } catch (err) {
      if (this.currentAudioEl === audio) {
        this.stopPlayback(playbackId);
      }
      throw err;
    }
  }

  public stopPlayback(onlyIfId?: string): void {
    if (onlyIfId && this.activePlaybackId && this.activePlaybackId !== onlyIfId) {
      return;
    }
    this.activePlayback = false;
    this.activePlaybackId = null;
    this.playbackEndedCb = null;
    if (this.currentAudioEl) {
      try {
        this.currentAudioEl.pause();
        this.currentAudioEl.src = '';
      } catch {
        // ignore
      }
      this.currentAudioEl = null;
    }
    if (this.audioSource) {
      try {
        this.audioSource.disconnect();
      } catch {
        // ignore
      }
      this.audioSource = null;
    }
    if (this.currentObjectUrl) {
      URL.revokeObjectURL(this.currentObjectUrl);
      this.currentObjectUrl = null;
    }
  }

  public async playPreviewFromBlob(
    blob: Blob,
    voiceId: string,
    onEnded?: () => void,
  ): Promise<void> {
    this.stopPreview();
    this.stopPlayback();
    const url = URL.createObjectURL(blob);
    this.previewObjectUrl = url;
    await this.startPreviewElement(url, voiceId, onEnded, true);
  }

  public async playPreviewFromUrl(
    url: string,
    voiceId: string,
    onEnded?: () => void,
  ): Promise<void> {
    this.stopPreview();
    this.stopPlayback();
    await this.startPreviewElement(url, voiceId, onEnded, false);
  }

  private async startPreviewElement(
    url: string,
    voiceId: string,
    onEnded: (() => void) | undefined,
    revokeOnStop: boolean,
  ): Promise<void> {
    const audio = new Audio(url);
    audio.volume = this.outputVolume;
    this.previewAudioEl = audio;
    this.previewVoiceId = voiceId;
    this.previewEndedCb = onEnded ?? null;
    if (!revokeOnStop) this.previewObjectUrl = null;

    const finalize = () => {
      if (this.previewAudioEl !== audio) return;
      const cb = this.previewEndedCb;
      this.previewEndedCb = null;
      this.stopPreview();
      cb?.();
    };
    audio.addEventListener('ended', finalize, { once: true });
    audio.addEventListener('error', finalize, { once: true });

    try {
      await audio.play();
    } catch (err) {
      if (this.previewAudioEl === audio) {
        this.stopPreview();
      }
      throw err;
    }
  }

  public stopPreview(): void {
    this.previewVoiceId = null;
    this.previewEndedCb = null;
    if (this.previewAudioEl) {
      try {
        this.previewAudioEl.pause();
        this.previewAudioEl.src = '';
      } catch {
        // ignore
      }
      this.previewAudioEl = null;
    }
    if (this.previewObjectUrl) {
      URL.revokeObjectURL(this.previewObjectUrl);
      this.previewObjectUrl = null;
    }
  }

  /**
   * Computes real RMS, peak, low/mid/high frequency bands, VAD, and onset
   * straight from Web Audio buffers without allocating new objects.
   * Safe to call directly inside a 60 FPS WebGL requestAnimationFrame loop.
   */
  public sampleMetrics(preferSource: 'auto' | 'mic' | 'output' = 'auto'): Readonly<AudioMetricsFrame> {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const dtSec = this.lastSampleMs > 0 ? Math.min(0.1, Math.max(0.001, (now - this.lastSampleMs) / 1000)) : 1 / 60;
    this.lastSampleMs = now;

    const useOutput =
      preferSource === 'output'
        ? this.activePlayback && Boolean(this.outAnalyser && this.outFreqBuf && this.outTimeBuf)
        : preferSource === 'auto' && this.activePlayback && Boolean(this.outAnalyser && this.outFreqBuf && this.outTimeBuf);

    const useMic =
      !useOutput &&
      (preferSource === 'mic' || preferSource === 'auto') &&
      Boolean(this.micStream?.active && this.micAnalyser && this.micFreqBuf && this.micTimeBuf);

    if (!useOutput && !useMic) {
      this.frame.rms = smoothBand(this.frame.rms, 0, dtSec, 14, 7);
      this.frame.peak = smoothBand(this.frame.peak, 0, dtSec, 14, 8);
      this.frame.low = smoothBand(this.frame.low, 0, dtSec, 14, 6);
      this.frame.mid = smoothBand(this.frame.mid, 0, dtSec, 14, 6);
      this.frame.high = smoothBand(this.frame.high, 0, dtSec, 14, 6);
      this.frame.intensity = smoothBand(this.frame.intensity, 0, dtSec, 14, 6);
      this.frame.voiceActive = false;
      this.frame.speechOnset = false;
      this.frame.source = 'none';
      this.wasVoiceActive = false;
      this.silenceAccumMs = 0;
      this.maybeNotifyListeners(now);
      return this.frame;
    }

    const analyser = useOutput ? this.outAnalyser! : this.micAnalyser!;
    const freq = useOutput ? this.outFreqBuf! : this.micFreqBuf!;
    const time = useOutput ? this.outTimeBuf! : this.micTimeBuf!;

    analyser.getByteFrequencyData(freq);

    let rawRms = 0;
    let rawPeak = 0;
    const workletFresh = useMic && this.workletNode && now - this.lastWorkletAt < 180;
    if (workletFresh) {
      rawRms = Math.min(1, this.workletRms * 2.2);
      rawPeak = Math.min(1, this.workletPeak);
    } else {
      analyser.getFloatTimeDomainData(time);
      let sq = 0;
      for (let i = 0; i < time.length; i++) {
        const s = time[i];
        sq += s * s;
        const abs = s < 0 ? -s : s;
        if (abs > rawPeak) rawPeak = abs;
      }
      rawRms = Math.min(1, Math.sqrt(sq / Math.max(1, time.length)) * 2.2);
    }

    // Frequency bands calibrated for speech (48kHz / 512 FFT ≈ 93.75Hz per bin)
    // Low: 0..~375Hz (bins 1..4), Mid: ~375..2800Hz (bins 4..30), High: ~2800..11kHz (bins 30..120)
    const len = freq.length;
    const lowEnd = Math.min(len, Math.max(4, Math.floor(len * 0.05)));
    const midEnd = Math.min(len, Math.max(lowEnd + 4, Math.floor(len * 0.24)));
    const highEnd = Math.min(len, Math.max(midEnd + 4, Math.floor(len * 0.62)));

    let lowSum = 0;
    let midSum = 0;
    let highSum = 0;
    for (let i = 1; i < lowEnd; i++) lowSum += freq[i];
    for (let i = lowEnd; i < midEnd; i++) midSum += freq[i];
    for (let i = midEnd; i < highEnd; i++) highSum += freq[i];

    const rawLow = Math.min(1, (lowSum / Math.max(1, (lowEnd - 1) * 255)) * 1.45);
    const rawMid = Math.min(1, (midSum / Math.max(1, (midEnd - lowEnd) * 255)) * 1.65);
    const rawHigh = Math.min(1, (highSum / Math.max(1, (highEnd - midEnd) * 255)) * 2.2);

    const sensGain = 0.6 + this.sensitivity * 0.9;
    const rawIntensity = Math.min(
      1,
      (rawRms * 0.42 + rawLow * 0.22 + rawMid * 0.24 + rawHigh * 0.12) * sensGain,
    );

    this.frame.rms = smoothBand(this.frame.rms, Math.min(1, rawRms * sensGain), dtSec, 20, 7);
    this.frame.peak = smoothBand(this.frame.peak, Math.min(1, rawPeak * sensGain), dtSec, 24, 9);
    this.frame.low = smoothBand(this.frame.low, Math.min(1, rawLow * sensGain), dtSec, 14, 5.5);
    this.frame.mid = smoothBand(this.frame.mid, Math.min(1, rawMid * sensGain), dtSec, 18, 6.5);
    this.frame.high = smoothBand(this.frame.high, Math.min(1, rawHigh * sensGain), dtSec, 22, 9);
    this.frame.intensity = smoothBand(this.frame.intensity, rawIntensity, dtSec, 16, 6);
    this.frame.source = useOutput ? 'output' : 'mic';

    const vadThresh = useOutput ? 0.025 : computeVadThreshold(this.sensitivity);
    const activeNow = rawRms >= vadThresh || rawMid >= vadThresh * 1.5;
    this.frame.speechOnset = activeNow && !this.wasVoiceActive;
    this.frame.voiceActive = activeNow;
    this.wasVoiceActive = activeNow;

    if (activeNow) {
      this.silenceAccumMs = 0;
    } else {
      this.silenceAccumMs += dtSec * 1000;
    }
    this.frame.silenceMs = this.silenceAccumMs;

    this.maybeNotifyListeners(now);
    return this.frame;
  }

  private maybeNotifyListeners(now: number): void {
    if (this.listeners.size === 0) return;
    if (now - this.lastUiNotifyMs < 75) return; // ~13 Hz max for React UI meters
    this.lastUiNotifyMs = now;
    this.listeners.forEach((fn) => fn(this.frame));
  }

  /**
   * Backwards-compatible wrapper used by existing callers.
   */
  public sample(): { energy: number; bass: number; mid: number; high: number } {
    const f = this.sampleMetrics('auto');
    return { energy: f.intensity, bass: f.low, mid: f.mid, high: f.high };
  }

  /** Samples strictly the microphone pipeline (never mixes with speaker output). */
  public sampleMicMetrics(): Readonly<AudioMetricsFrame> {
    return this.sampleMetrics('mic');
  }

  /** Samples strictly the speaker TTS output pipeline (never mixes with microphone). */
  public sampleOutputMetrics(): Readonly<AudioMetricsFrame> {
    return this.sampleMetrics('output');
  }

  /** Returns live honest audio-pipeline diagnostics for the Diagnostics Lab & AI bridge. */
  public getDiagnostics(): {
    source: 'none' | 'mic' | 'output';
    micActive: boolean;
    outputActive: boolean;
    workletActive: boolean;
    rms: number;
    peak: number;
    low: number;
    mid: number;
    high: number;
    voiceActive: boolean;
  } {
    return {
      source: this.frame.source,
      micActive: this.isMicActive(),
      outputActive: this.isPlayingOutput(),
      workletActive: this.isWorkletActive(),
      rms: Number(this.frame.rms.toFixed(3)),
      peak: Number(this.frame.peak.toFixed(3)),
      low: Number(this.frame.low.toFixed(3)),
      mid: Number(this.frame.mid.toFixed(3)),
      high: Number(this.frame.high.toFixed(3)),
      voiceActive: this.frame.voiceActive,
    };
  }

  public dispose(): void {
    this.stopMicrophone();
    this.stopPreview();
    this.stopPlayback();
    this.listeners.clear();
    if (this.workletUrl) {
      URL.revokeObjectURL(this.workletUrl);
      this.workletUrl = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
    this.micAnalyser = null;
    this.outAnalyser = null;
  }
}

export async function listAudioInputDevices(): Promise<Array<{ id: string; label: string }>> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
    return [{ id: 'default', label: 'System default microphone' }];
  }
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const mics = devices.filter((d) => d.kind === 'audioinput');
    if (mics.length === 0) {
      return [{ id: 'default', label: 'System default microphone' }];
    }
    return mics.map((m, i) => ({
      id: m.deviceId || `mic-${i}`,
      label: m.label || `Microphone ${i + 1}`,
    }));
  } catch {
    return [{ id: 'default', label: 'System default microphone' }];
  }
}
