import type { AudioAnimationSettings, AudioMetricsFrame } from '../../types/vision';
import type { SpeechMotionDelta } from '../morphology/types';
import { SpeechSynchronizedMotion } from '../morphology/SpeechSynchronizedMotion';

export interface SpeechSyncSample {
  frame: Readonly<AudioMetricsFrame>;
  motion: SpeechMotionDelta;
  effectiveEnergy: number;
  effectiveBass: number;
  effectiveMid: number;
  effectiveHigh: number;
  listening: boolean;
  speaking: boolean;
}

const ZERO_FRAME: AudioMetricsFrame = {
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
 * Bridges real Web Audio API telemetry (strictly separate mic & speaker output
 * pipelines from VisionAudioEngine) into particle ripple and mouth articulation.
 * Zero simulated or random audio values.
 */
export class SpeechSynchronizationEngine {
  private readonly speechMotion = new SpeechSynchronizedMotion();

  public sample(
    audioFrame: Readonly<AudioMetricsFrame> | undefined,
    settings: AudioAnimationSettings | undefined,
    dtSec: number,
    voiceReactivityScale = 1.0,
  ): SpeechSyncSample {
    const enabled = settings?.enabled !== false;
    const frame = audioFrame ?? ZERO_FRAME;
    const reactGain = enabled
      ? Math.min(1.8, Math.max(0, (settings?.sensitivity ?? 0.65) * 1.15 * voiceReactivityScale))
      : 0;

    const listening = enabled && frame.source === 'mic' && frame.voiceActive;
    const speaking = enabled && frame.source === 'output' && (frame.voiceActive || frame.rms > 0.02);
    const motion = this.speechMotion.step(enabled ? frame : ZERO_FRAME, dtSec, speaking);

    return {
      frame,
      motion,
      effectiveEnergy: Math.min(1, frame.intensity * reactGain),
      effectiveBass: Math.min(1, frame.low * reactGain),
      effectiveMid: Math.min(1, frame.mid * reactGain),
      effectiveHigh: Math.min(1, frame.high * reactGain),
      listening,
      speaking,
    };
  }
}
