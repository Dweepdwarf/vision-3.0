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

export interface NoiseGateSample {
  rms: number;
  mid: number;
  low: number;
  high: number;
  intensity: number;
  nowMs: number;
  sensitivity: number;
  echoGuardActive: boolean;
}

export interface NoiseGateResult {
  voiceActive: boolean;
  speechOnset: boolean;
  noiseFloor: number;
  threshold: number;
  sustainedMs: number;
}

/**
 * Adaptive noise-gate and sustained speech-onset detector.
 * - Continuously tracks quiet room ambient noise floor.
 * - Requires sustained energy before firing speechOnset (120 ms idle, 550 ms while VISION speaks).
 * - While echoGuardActive (VISION speaking aloud), also requires vocal mid-band dominance so
 *   small ambient voices, coughs, clicks, fan hum, and taps cannot falsely interrupt VISION.
 */
export class NoiseGateTracker {
  private noiseFloor = 0.015;
  private aboveSinceMs: number | null = null;
  private lastAboveMs = 0;
  private lastOnsetMs = -Infinity;
  private wasVoiceActive = false;
  private onsetCooldownMs: number;

  constructor(onsetCooldownMs = 450) {
    this.onsetCooldownMs = Math.max(150, Math.min(3000, onsetCooldownMs));
  }

  public setOnsetCooldownMs(ms: number): void {
    this.onsetCooldownMs = Math.max(150, Math.min(3000, ms));
  }

  public getNoiseFloor(): number {
    return this.noiseFloor;
  }

  public reset(): void {
    this.noiseFloor = 0.015;
    this.aboveSinceMs = null;
    this.lastAboveMs = 0;
    this.lastOnsetMs = -Infinity;
    this.wasVoiceActive = false;
  }

  public update(sample: NoiseGateSample): NoiseGateResult {
    const sens = Math.max(0.1, Math.min(1.0, Number.isFinite(sample.sensitivity) ? sample.sensitivity : 0.65));

    // Adapt ambient noise floor slowly upward on quiet frames and faster downward when quieter
    const floorCap = Math.max(0.12, this.noiseFloor * 2.1);
    if (sample.rms < this.noiseFloor) {
      this.noiseFloor = this.noiseFloor * 0.85 + sample.rms * 0.15;
    } else if (sample.rms < floorCap && !sample.echoGuardActive) {
      this.noiseFloor = this.noiseFloor * 0.985 + sample.rms * 0.015;
    }
    this.noiseFloor = Math.max(0.005, Math.min(0.18, this.noiseFloor));

    const baseThreshold = 0.05 + (1 - sens) * 0.16;
    const idleThreshold = Math.max(baseThreshold, this.noiseFloor * 3.0);
    const echoThreshold = Math.max(0.42, baseThreshold * 3.8, this.noiseFloor * 5.0);
    const threshold = sample.echoGuardActive ? echoThreshold : idleThreshold;

    const passesEnergy = sample.rms >= threshold || sample.intensity >= threshold * 1.15;
    // During TTS playback require clear vocal mid-band energy (rejects rumble, clicks, hiss)
    const passesVocalBand = !sample.echoGuardActive
      ? sample.mid >= sample.high * 0.45 || sample.rms >= threshold * 1.35
      : sample.mid >= 0.16 && sample.mid >= sample.high * 0.9 && sample.mid >= sample.low * 0.65;

    const voiceActive = passesEnergy && passesVocalBand;

    const holdMs = sample.echoGuardActive ? 550 : 120;
    const cooldownMs = sample.echoGuardActive ? Math.max(900, this.onsetCooldownMs) : this.onsetCooldownMs;
    const graceDropMs = sample.echoGuardActive ? 90 : 50;

    let sustainedMs = 0;
    let speechOnset = false;

    if (voiceActive) {
      if (this.aboveSinceMs === null) {
        this.aboveSinceMs = sample.nowMs;
      }
      this.lastAboveMs = sample.nowMs;
      sustainedMs = Math.max(0, sample.nowMs - this.aboveSinceMs);

      if (
        sustainedMs >= holdMs &&
        (!this.wasVoiceActive || sample.echoGuardActive) &&
        sample.nowMs - this.lastOnsetMs >= cooldownMs
      ) {
        speechOnset = true;
        this.lastOnsetMs = sample.nowMs;
        this.aboveSinceMs = null;
      }
      this.wasVoiceActive = true;
    } else {
      // Allow tiny syllable dips without resetting sustained hold timer
      if (this.aboveSinceMs !== null && sample.nowMs - this.lastAboveMs > graceDropMs) {
        this.aboveSinceMs = null;
        this.wasVoiceActive = false;
      } else if (this.aboveSinceMs === null) {
        this.wasVoiceActive = false;
      }
    }

    return {
      voiceActive,
      speechOnset,
      noiseFloor: this.noiseFloor,
      threshold,
      sustainedMs,
    };
  }
}

/**
 * Real Web Audio microphone monitor with WebRTC noise suppression,
 * voice-band BiquadFilter noise cancellation (120Hz–3600Hz), adaptive noise-floor
 * gating, and sustained speech-onset detection for genuine barge-in and sphere reactivity.
 *
 * Zero random numbers, zero fake timers pretending to be audio.
 */
export class MicrophoneMonitor {
  private stream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private highpassNode: BiquadFilterNode | null = null;
  private lowpassNode: BiquadFilterNode | null = null;
  private analyser: AnalyserNode | null = null;
  private freqBuf: Uint8Array<ArrayBuffer> | null = null;
  private timeBuf: Uint8Array<ArrayBuffer> | null = null;
  private active = false;
  private echoGuardActive = false;
  private sensitivity = 0.65;
  private noiseGate = new NoiseGateTracker(450);
  private lastVoiceActiveAt = 0;
  private permissionState: MicPermissionState = 'unknown';
  private callbacks: MicrophoneMonitorCallbacks = {};

  public setCallbacks(callbacks: MicrophoneMonitorCallbacks): void {
    this.callbacks = callbacks;
  }

  public setSensitivity(sensitivity: number): void {
    this.sensitivity = Math.max(0.1, Math.min(1.0, Number.isFinite(sensitivity) ? sensitivity : 0.65));
  }

  /**
   * When VISION is speaking aloud, engage strict noise-gated echo guard (higher vocal
   * threshold + 550ms sustained hold) so small ambient sounds never interrupt VISION.
   */
  public setEchoGuard(active: boolean): void {
    this.echoGuardActive = active;
  }

  public getNoiseFloor(): number {
    return this.noiseGate.getNoiseFloor();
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
      this.noiseGate.setOnsetCooldownMs(options.onsetCooldownMs);
    }

    const audioConstraints: MediaTrackConstraints = {
      echoCancellation: options.echoCancellation !== false,
      noiseSuppression: options.noiseSuppression !== false,
      autoGainControl: options.autoGainControl !== false,
      channelCount: { ideal: 1 },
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
      // Voice-band noise cancellation filter chain: removes AC/fan rumble & high-frequency hiss
      const highpass = ctx.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.value = 120;
      highpass.Q.value = 0.7;

      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 3600;
      lowpass.Q.value = 0.7;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.72;

      source.connect(highpass);
      highpass.connect(lowpass);
      lowpass.connect(analyser);

      this.stream = stream;
      this.audioCtx = ctx;
      this.sourceNode = source;
      this.highpassNode = highpass;
      this.lowpassNode = lowpass;
      this.analyser = analyser;
      this.freqBuf = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      this.timeBuf = new Uint8Array(new ArrayBuffer(analyser.fftSize));
      this.active = true;
      this.noiseGate.reset();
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

    const now = Date.now();
    const gate = this.noiseGate.update({
      rms,
      mid,
      low,
      high,
      intensity,
      nowMs: now,
      sensitivity: this.sensitivity,
      echoGuardActive: this.echoGuardActive,
    });

    if (gate.voiceActive) {
      this.lastVoiceActiveAt = now;
    }
    const silenceMs =
      gate.voiceActive || this.lastVoiceActiveAt === 0 ? 0 : now - this.lastVoiceActiveAt;

    const frame: AudioMetricsFrame = {
      rms,
      peak,
      low,
      mid,
      high,
      intensity,
      voiceActive: gate.voiceActive,
      speechOnset: gate.speechOnset,
      silenceMs,
      source: 'mic',
    };

    if (gate.speechOnset) {
      this.callbacks.onSpeechOnset?.(frame);
    }

    return frame;
  }

  public stop(): void {
    this.active = false;
    this.noiseGate.reset();
    this.lastVoiceActiveAt = 0;

    if (this.sourceNode) {
      try {
        this.sourceNode.disconnect();
      } catch {
        // ignore
      }
      this.sourceNode = null;
    }

    if (this.highpassNode) {
      try {
        this.highpassNode.disconnect();
      } catch {
        // ignore
      }
      this.highpassNode = null;
    }

    if (this.lowpassNode) {
      try {
        this.lowpassNode.disconnect();
      } catch {
        // ignore
      }
      this.lowpassNode = null;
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
