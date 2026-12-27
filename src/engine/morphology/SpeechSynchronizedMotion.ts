import type { AudioMetricsFrame } from '../../types/vision';
import type { SpeechMotionDelta } from './types';

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Pure, deterministic translator converting live audio metrics into
 * shape-independent speech motion deltas (mouth sync, subtle head nod,
 * body beat, wing boost, glow pulse).
 */
export class SpeechSynchronizedMotion {
  private mouth = 0;
  private nod = 0;
  private beat = 0;
  private wing = 0;
  private glow = 0;

  public step(
    frame: Readonly<AudioMetricsFrame> | undefined,
    dtSec: number,
    isSpeakingState = false,
  ): SpeechMotionDelta {
    const dt = clamp(dtSec, 0.001, 0.1);
    const hasAudio = Boolean(frame && (frame.voiceActive || frame.intensity > 0.035));
    const isOutput = frame?.source === 'output';
    const speaking = isSpeakingState || (hasAudio && isOutput);

    const targetMouth = speaking
      ? clamp((frame?.mid ?? 0) * 1.65 + (frame?.intensity ?? 0) * 0.72, 0, 1)
      : 0;
    const targetNod = hasAudio
      ? clamp((frame?.speechOnset ? 0.8 : 0) + (frame?.mid ?? 0) * 0.9, 0, 1)
      : 0;
    const targetBeat = hasAudio
      ? clamp((frame?.low ?? 0) * 1.15 + (frame?.intensity ?? 0) * 0.4, 0, 1)
      : 0;
    const targetWing = speaking
      ? clamp((frame?.intensity ?? 0) * 0.95 + (frame?.high ?? 0) * 0.45, 0, 1)
      : 0;
    const targetGlow = hasAudio
      ? clamp((frame?.intensity ?? 0) * 1.1 + (frame?.high ?? 0) * 0.35, 0, 1)
      : 0;

    // Fast attack for crisp lip-sync, natural decay between syllables
    const mouthRate = targetMouth > this.mouth ? 26 : 11;
    const smooth = (cur: number, tgt: number, rate: number) =>
      cur + (tgt - cur) * (1 - Math.exp(-rate * dt));

    this.mouth = smooth(this.mouth, targetMouth, mouthRate);
    this.nod = smooth(this.nod, targetNod, 10);
    this.beat = smooth(this.beat, targetBeat, 9);
    this.wing = smooth(this.wing, targetWing, 8);
    this.glow = smooth(this.glow, targetGlow, 12);

    return {
      mouthOpen: this.mouth < 0.005 ? 0 : this.mouth,
      headNod: this.nod < 0.005 ? 0 : this.nod,
      bodyBeat: this.beat < 0.005 ? 0 : this.beat,
      wingBoost: this.wing < 0.005 ? 0 : this.wing,
      glowPulse: this.glow < 0.005 ? 0 : this.glow,
      speaking,
    };
  }

  public reset(): void {
    this.mouth = 0;
    this.nod = 0;
    this.beat = 0;
    this.wing = 0;
    this.glow = 0;
  }
}
