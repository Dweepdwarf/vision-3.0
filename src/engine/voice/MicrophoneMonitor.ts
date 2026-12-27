import type { AudioMetricsFrame } from '../../types/vision';

export interface AudioInputDeviceInfo {
  deviceId: string;
  label: string;
}

export type MicPermissionState = 'unknown' | 'granted' | 'denied' | 'unavailable';

export interface MicrophoneMonitorOptions {
  deviceId?: string;
  echoCancellation?: boolean;
  noiseSuppression?: boolean;
  autoGainControl?: boolean;
  sensitivity?: number; // 0.1 - 1.0
  onsetCooldownMs?: number;
}

export interface MicrophoneMonitorCallbacks {
  onSpeechOnset?: (metrics: AudioMetricsFrame) => void;
  onError?: (message: string, permissionState: MicPermissionState) => void;
}

const ZERO_METRICS: AudioMetricsFrame = {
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

/**
 * Lists real audio input devices exposed by the browser.
 * Labels are populated once microphone permission has been granted.
 */
export async function listAudioInputDevices(): Promise<AudioInputDeviceInfo[]> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
    return [];
  }
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter((d) => d.kind === 'audioinput')
      .map((d, idx) => ({
        deviceId: d.deviceId || `input-${idx}`,
        label: d.label || `Microphone ${idx + 1}`,
      }));
  } catch {
    return [];
  }
}

/**
 * Real Web Audio microphone monitor with AnalyserNode FFT amplitude metering,
 * RMS energy calculation, voice activity detection (VAD), and rising-edge
 * speech onset detection for genuine barge-in and particle reactivity.
 *
 * Zero random numbers, zero fake timers pretending to be audio.
 */
export class MicrophoneMonitor {
  private stream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private analyser: AnalyserNode | null = null;
  private freqBuf: Uint8Array<ArrayBuffer> | null = null;
  private timeBuf: Uint8Array<ArrayBuffer> | null = null;
  private active = false;
  private echoGuardActive = false;
  private sensitivity = 0.65;
  private onsetCooldownMs = 450;
  private lastOnsetAt = 0;
  private lastVoiceActiveAt = 0;
  private wasVoiceActive = false;
  private permissionState: MicPermissionState = 'unknown';
  private callbacks: MicrophoneMonitorCallbacks = {};

  public setCallbacks(callbacks: MicrophoneMonitorCallbacks): void {
    this.callbacks = callbacks;
  }

  public setSensitivity(sensitivity: number): void {
    this.sensitivity = Math.max(0.1, Math.min(1.0, Number.isFinite(sensitivity) ? sensitivity : 0.65));
  }

  /**
   * When VISION is speaking aloud, raise the barge-in threshold so speaker echo
   * does not immediately interrupt VISION, while intentional louder user speech still can.
   */
  public setEchoGuard(active: boolean): void {
    this.echoGuardActive = active;
  }

  public isActive(): boolean {
    return this.active && Boolean(this.stream);
  }

  public getPermissionState(): MicPermissionState {
    return this.permissionState;
  }

  public async start(options: MicrophoneMonitorOptions = {}): Promise<{ ok: boolean; error?: string; permissionState: MicPermissionState }> {
    this.stop();

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      this.permissionState = 'unavailable';
      const msg = 'Microphone capture is unavailable in this browser or context (HTTPS required).';
      this.callbacks.onError?.(msg, this.permissionState);
      return { ok: false, error: msg, permissionState: this.permissionState };
    }

    this.setSensitivity(options.sensitivity ?? this.sensitivity);
    if (typeof options.onsetCooldownMs === 'number') {
      this.onsetCooldownMs = Math.max(150, Math.min(3000, options.onsetCooldownMs));
    }

    const audioConstraints: MediaTrackConstraints = {
      echoCancellation: options.echoCancellation !== false,
      noiseSuppression: options.noiseSuppression !== false,
      autoGainControl: options.autoGainControl !== false,
    };
    if (options.deviceId && options.deviceId !== 'default') {
      audioConstraints.deviceId = { ideal: options.deviceId };
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) {
        stream.getTracks().forEach((t) => t.stop());
        this.permissionState = 'unavailable';
        const msg = 'Web Audio API is unavailable for real microphone amplitude analysis.';
        this.callbacks.onError?.(msg, this.permissionState);
        return { ok: false, error: msg, permissionState: this.permissionState };
      }

      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => undefined);
      }

      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.68;
      source.connect(analyser);

      this.stream = stream;
      this.audioCtx = ctx;
      this.sourceNode = source;
      this.analyser = analyser;
      this.freqBuf = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      this.timeBuf = new Uint8Array(new ArrayBuffer(analyser.fftSize));
      this.active = true;
      this.wasVoiceActive = false;
      this.lastVoiceActiveAt = 0;
      this.permissionState = 'granted';
      return { ok: true, permissionState: 'granted' };
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      let msg = 'Unable to access microphone.';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        this.permissionState = 'denied';
        msg = 'Microphone permission was denied. Allow microphone access in your browser site settings.';
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        this.permissionState = 'unavailable';
        msg = 'No microphone detected. Connect an input device and try again.';
      } else if (name === 'NotReadableError' || name === 'TrackStartError') {
        this.permissionState = 'unavailable';
        msg = 'Microphone is currently busy in another application.';
      } else if (err instanceof Error && err.message) {
        this.permissionState = 'unavailable';
        msg = err.message;
      }
      this.callbacks.onError?.(msg, this.permissionState);
      return { ok: false, error: msg, permissionState: this.permissionState };
    }
  }

  public sampleMetrics(): AudioMetricsFrame {
    if (!this.active || !this.analyser || !this.freqBuf || !this.timeBuf) {
      return ZERO_METRICS;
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
    const rms = Math.min(1, Math.sqrt(sumSq / this.timeBuf.length) * 2.4);

    const n = this.freqBuf.length;
    const bandAvg = (start: number, end: number) => {
      let sum = 0;
      const count = Math.max(1, end - start);
      for (let i = start; i < end; i++) sum += this.freqBuf![i] / 255;
      return Math.min(1, (sum / count) * 1.5);
    };
    const low = bandAvg(0, Math.floor(n * 0.16));
    const mid = bandAvg(Math.floor(n * 0.16), Math.floor(n * 0.52));
    const high = bandAvg(Math.floor(n * 0.52), n);
    const intensity = Math.min(1, rms * 0.72 + mid * 0.28);

    // Lower sensitivity -> higher threshold; echo guard raises threshold during TTS playback
    const baseThreshold = 0.035 + (1 - this.sensitivity) * 0.14;
    const threshold = this.echoGuardActive ? Math.max(0.24, baseThreshold * 2.6) : baseThreshold;
    const voiceActive = rms >= threshold || intensity >= threshold * 1.15;

    const now = Date.now();
    let speechOnset = false;
    if (voiceActive) {
      this.lastVoiceActiveAt = now;
      if (!this.wasVoiceActive && now - this.lastOnsetAt >= this.onsetCooldownMs) {
        speechOnset = true;
        this.lastOnsetAt = now;
      }
    }
    this.wasVoiceActive = voiceActive;

    const silenceMs = voiceActive || this.lastVoiceActiveAt === 0 ? 0 : now - this.lastVoiceActiveAt;

    const frame: AudioMetricsFrame = {
      rms,
      peak,
      low,
      mid,
      high,
      intensity,
      voiceActive,
      speechOnset,
      silenceMs,
      source: 'mic',
    };

    if (speechOnset) {
      this.callbacks.onSpeechOnset?.(frame);
    }

    return frame;
  }

  public stop(): void {
    this.active = false;
    this.wasVoiceActive = false;
    this.lastVoiceActiveAt = 0;

    if (this.sourceNode) {
      try {
        this.sourceNode.disconnect();
      } catch {
        // ignore
      }
      this.sourceNode = null;
    }

    if (this.analyser) {
      try {
        this.analyser.disconnect();
      } catch {
        // ignore
      }
      this.analyser = null;
    }

    if (this.stream) {
      this.stream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      this.stream = null;
    }

    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => undefined);
      this.audioCtx = null;
    }
  }
}
