import type { AudioAnimationSettings, AudioMetricsFrame } from '../types/vision';

export interface PhysicalAudioResponse {
  active: boolean;
  source: 'none' | 'mic' | 'output';
  overallIntensity: number; // 0..1
  coreExpansion: number; // driven strictly by low band
  orbitalDrive: number; // driven strictly by mid band
  waveEnergy: number; // driven by combined RMS + low + mid
  highShimmer: number; // driven strictly by high band
  speechPulse: number; // transient pulse on real speech onset
  brightnessBoost: number;
  glowBoost: number;
  voiceActive: boolean;
}

const DEFAULT_AUDIO_ANIM: AudioAnimationSettings = {
  enabled: true,
  micReactive: true,
  speakerReactive: true,
  sensitivity: 1.0,
  particleIntensity: 1.0,
  waveIntensity: 1.0,
  frequencyBandIntensity: 1.0,
  idleIntensity: 1.0,
};

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.min(1, Math.max(0, v));
}

function damp(current: number, target: number, rate: number, dtSec: number): number {
  const alpha = 1 - Math.exp(-Math.max(0.1, rate) * Math.max(0, dtSec));
  return current + (target - current) * alpha;
}

/**
 * Translates real Web Audio telemetry into physical energy responses.
 * Zero random numbers — every delta derives from live RMS, peak, low/mid/high bands,
 * VAD, and speech onset events. Keeps microphone and output reactivity separately gated.
 */
export class AudioReactiveController {
  private smoothOverall = 0;
  private smoothLow = 0;
  private smoothMid = 0;
  private smoothHigh = 0;
  private smoothPulse = 0;

  public reset(): void {
    this.smoothOverall = 0;
    this.smoothLow = 0;
    this.smoothMid = 0;
    this.smoothHigh = 0;
    this.smoothPulse = 0;
  }

  public step(
    frame: Readonly<AudioMetricsFrame> | undefined,
    settings: AudioAnimationSettings = DEFAULT_AUDIO_ANIM,
    dtSec = 0.016,
  ): PhysicalAudioResponse {
    const allowed = Boolean(
      frame &&
        settings.enabled &&
        ((frame.source === 'mic' && settings.micReactive) ||
          (frame.source === 'output' && settings.speakerReactive)),
    );

    const gain = Math.max(0.1, Math.min(2.4, settings.sensitivity));
    const bandGain = Math.max(0, Math.min(2.2, settings.frequencyBandIntensity));
    const waveGain = Math.max(0, Math.min(2.2, settings.waveIntensity));
    const particleGain = Math.max(0, Math.min(2.2, settings.particleIntensity));

    const targetOverall = allowed && frame ? clamp01(Math.max(frame.intensity, frame.rms) * gain) : 0;
    const targetLow = allowed && frame ? clamp01(frame.low * gain * bandGain) : 0;
    const targetMid = allowed && frame ? clamp01(frame.mid * gain * bandGain) : 0;
    const targetHigh = allowed && frame ? clamp01(frame.high * gain * bandGain) : 0;

    this.smoothOverall = damp(this.smoothOverall, targetOverall, 13.0, dtSec);
    this.smoothLow = damp(this.smoothLow, targetLow, 11.0, dtSec);
    this.smoothMid = damp(this.smoothMid, targetMid, 14.0, dtSec);
    this.smoothHigh = damp(this.smoothHigh, targetHigh, 16.0, dtSec);

    if (allowed && frame?.speechOnset) {
      this.smoothPulse = Math.min(1, this.smoothPulse + 0.62);
    }
    this.smoothPulse = damp(this.smoothPulse, 0, 5.4, dtSec);

    const overall = this.smoothOverall;
    return {
      active: allowed && (overall > 0.01 || Boolean(frame?.voiceActive)),
      source: allowed && frame ? frame.source : 'none',
      overallIntensity: overall,
      coreExpansion: clamp01(this.smoothLow * particleGain),
      orbitalDrive: clamp01(this.smoothMid * (0.65 + 0.35 * particleGain)),
      waveEnergy: clamp01((overall * 0.62 + this.smoothLow * 0.28 + this.smoothMid * 0.18) * waveGain),
      highShimmer: clamp01(this.smoothHigh * particleGain),
      speechPulse: this.smoothPulse,
      brightnessBoost: overall * 0.48 + this.smoothPulse * 0.18,
      glowBoost: this.smoothLow * 0.25 + overall * 0.2,
      voiceActive: Boolean(allowed && frame?.voiceActive),
    };
  }
}
