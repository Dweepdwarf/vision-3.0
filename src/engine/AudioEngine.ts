export interface AudioMetrics {
  energy: number;
  bass: number;
  mid: number;
  high: number;
}

const ZERO_METRICS: AudioMetrics = { energy: 0, bass: 0, mid: 0, high: 0 };

/**
 * Manages real Web Audio API frequency/amplitude analysis for both microphone
 * input and ElevenLabs TTS audio playback so the atomic sphere responds to real sound.
 */
export class VisionAudioEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private dataArray: Uint8Array<ArrayBuffer> | null = null;
  private micStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private currentAudioEl: HTMLAudioElement | null = null;
  private audioSource: MediaElementAudioSourceNode | null = null;
  private currentObjectUrl: string | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.78;
      this.dataArray = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  public async startMicrophone(deviceId?: string): Promise<boolean> {
    this.stopMicrophone();
    if (!navigator.mediaDevices?.getUserMedia) return false;
    try {
      const audioConstraint =
        deviceId && deviceId !== 'default' ? { deviceId: { exact: deviceId } } : true;
      this.micStream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraint });
      const ctx = this.ensureContext();
      if (!ctx || !this.analyser) return false;
      this.micSource = ctx.createMediaStreamSource(this.micStream);
      this.micSource.connect(this.analyser);
      return true;
    } catch {
      return false;
    }
  }

  public stopMicrophone(): void {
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
  }

  public async playAudioBlob(blob: Blob, onEnded?: () => void): Promise<void> {
    this.stopPlayback();
    const url = URL.createObjectURL(blob);
    this.currentObjectUrl = url;
    const audio = new Audio(url);
    audio.crossOrigin = 'anonymous';
    this.currentAudioEl = audio;

    const ctx = this.ensureContext();
    if (ctx && this.analyser) {
      try {
        this.audioSource = ctx.createMediaElementSource(audio);
        this.audioSource.connect(this.analyser);
        this.analyser.connect(ctx.destination);
      } catch {
        // Fallback if media element source fails
      }
    }

    audio.addEventListener('ended', () => {
      this.stopPlayback();
      onEnded?.();
    });
    audio.addEventListener('error', () => {
      this.stopPlayback();
      onEnded?.();
    });

    await audio.play();
  }

  public stopPlayback(): void {
    if (this.currentAudioEl) {
      this.currentAudioEl.pause();
      this.currentAudioEl.src = '';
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

  public sample(): AudioMetrics {
    if (!this.analyser || !this.dataArray) return ZERO_METRICS;
    this.analyser.getByteFrequencyData(this.dataArray);
    const len = this.dataArray.length;
    if (len === 0) return ZERO_METRICS;

    let bassSum = 0;
    let midSum = 0;
    let highSum = 0;
    const bassEnd = Math.floor(len * 0.16);
    const midEnd = Math.floor(len * 0.52);

    for (let i = 0; i < len; i++) {
      const val = this.dataArray[i] / 255;
      if (i < bassEnd) bassSum += val;
      else if (i < midEnd) midSum += val;
      else highSum += val;
    }

    const bass = bassEnd > 0 ? bassSum / bassEnd : 0;
    const mid = midEnd - bassEnd > 0 ? midSum / (midEnd - bassEnd) : 0;
    const high = len - midEnd > 0 ? highSum / (len - midEnd) : 0;
    const energy = Math.min(1, bass * 0.45 + mid * 0.35 + high * 0.2);

    return { energy, bass, mid, high };
  }

  public dispose(): void {
    this.stopMicrophone();
    this.stopPlayback();
    if (this.ctx) {
      this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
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
