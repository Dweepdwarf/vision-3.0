import type { AdaptiveVADResult } from './types';

/**
 * Adaptive Voice Activity Detector (no fixed volume-only threshold!).
 * Tracks a slow ambient noise floor, computes SNR in dB, weighs speech-band
 * energy (300Hz–3kHz) against non-speech bands, outputs a calibrated voice
 * probability [0..1], detects speech onset with hysteresis, and flags likely
 * echo from VISION's own speaker output so VISION never wakes on himself.
 */
export class AdaptiveVAD {
  private noiseFloor = 0.012;
  private smoothedProb = 0;
  private active = false;
  private silenceMs = 0;
  private onsetHoldMs = 0;
  private sensitivity = 0.65;

  public setSensitivity(sensitivity: number): void {
    this.sensitivity = Math.max(0.1, Math.min(1, sensitivity));
  }

  public reset(): void {
    this.noiseFloor = 0.012;
    this.smoothedProb = 0;
    this.active = false;
    this.silenceMs = 0;
    this.onsetHoldMs = 0;
  }

  public getNoiseFloor(): number {
    return this.noiseFloor;
  }

  public process(input: {
    rms: number;
    peak: number;
    low: number;
    mid: number;
    high: number;
    dtMs: number;
    outputPlaying: boolean;
    outputRms?: number;
  }): AdaptiveVADResult {
    const dt = Math.max(1, Math.min(200, input.dtMs));
    const rms = Math.max(0, Math.min(1, input.rms));
    const peak = Math.max(0, Math.min(1, input.peak));
    const totalBand = Math.max(0.0001, input.low + input.mid + input.high);
    const speechBandRatio = Math.max(0, Math.min(1, input.mid / totalBand));

    // Slowly update ambient noise floor only when not actively speaking
    if (!this.active || rms < this.noiseFloor * 1.6) {
      const alpha = rms < this.noiseFloor ? 0.08 : 0.012;
      this.noiseFloor = Math.max(0.004, Math.min(0.18, this.noiseFloor + (rms - this.noiseFloor) * alpha));
    }

    const snrLinear = rms / Math.max(0.004, this.noiseFloor);
    const snrDb = 20 * Math.log10(Math.max(0.01, snrLinear));

    // Echo guard: if VISION's own speaker output is playing, demand higher energy
    // ratio than speaker bleed before triggering barge-in or speech onset.
    const outLevel = input.outputPlaying ? Math.max(0.05, input.outputRms ?? 0.2) : 0;
    const likelyEcho = input.outputPlaying && rms < outLevel * 0.62;

    // Sensitivity adjusts required SNR threshold cleanly: sens 0.1 -> ~12dB, sens 1.0 -> ~4dB
    const requiredSnrDb = 12.5 - this.sensitivity * 8.2;
    const snrScore = Math.max(0, Math.min(1, (snrDb - (requiredSnrDb - 3)) / 9));
    const speechScore = Math.max(0, Math.min(1, (speechBandRatio - 0.18) / 0.42));
    const rawProb = likelyEcho ? snrScore * 0.25 : snrScore * 0.68 + speechScore * 0.32;

    this.smoothedProb = this.smoothedProb * 0.65 + rawProb * 0.35;

    const enterThreshold = this.active ? 0.38 : 0.52;
    const meetsThreshold = !likelyEcho && this.smoothedProb >= enterThreshold && rms > Math.max(0.009, this.noiseFloor * 1.35);

    let speechOnset = false;
    if (meetsThreshold) {
      this.onsetHoldMs += dt;
      if (!this.active && this.onsetHoldMs >= 45) {
        this.active = true;
        speechOnset = true;
      }
      this.silenceMs = 0;
    } else {
      this.onsetHoldMs = 0;
      if (this.active) {
        this.silenceMs += dt;
        // Release after 180ms dip to avoid chopping short pauses between syllables
        if (this.silenceMs >= 180) {
          this.active = false;
        }
      } else {
        this.silenceMs += dt;
      }
    }

    return {
      rms,
      peak,
      noiseFloor: this.noiseFloor,
      snrDb: Number(snrDb.toFixed(1)),
      speechBandRatio: Number(speechBandRatio.toFixed(2)),
      voiceProbability: Number(this.smoothedProb.toFixed(2)),
      voiceActive: this.active,
      speechOnset,
      silenceMs: Math.round(this.silenceMs),
      likelyEcho,
    };
  }
}
