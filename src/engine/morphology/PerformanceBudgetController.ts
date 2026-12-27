import type { ParticleQualityPreset } from '../../types/vision';
import type { UniverseQualityTier } from './ParticleUniverseManager';

export const TIER_PARTICLE_BUDGETS: Record<Exclude<UniverseQualityTier, 'adaptive'>, number> = {
  eco: 12_000,
  balanced: 28_000,
  high: 60_000,
  ultra: 120_000,
};

export function mapPresetToTier(preset: ParticleQualityPreset): UniverseQualityTier {
  switch (preset) {
    case 'low':
      return 'eco';
    case 'balanced':
      return 'balanced';
    case 'high':
      return 'high';
    case 'ultra':
      return 'ultra';
    default:
      return 'adaptive';
  }
}

/**
 * Adaptive quality & FPS budget controller with rolling hysteresis so particle
 * draw counts never oscillate erratically on brief frame-time spikes.
 */
export class PerformanceBudgetController {
  private tier: UniverseQualityTier = 'balanced';
  private budgetFactor = 1.0;
  private fpsSamples: number[] = [];
  private cooldownFrames = 0;

  constructor(initialTier: UniverseQualityTier = 'balanced') {
    this.tier = initialTier;
  }

  public setTier(tier: UniverseQualityTier): void {
    this.tier = tier;
    if (tier !== 'adaptive') {
      this.budgetFactor = 1.0;
      this.cooldownFrames = 0;
    }
  }

  public getTier(): UniverseQualityTier {
    return this.tier;
  }

  public getTargetParticleCount(isSoftwareGl = false): number {
    const raw =
      this.tier === 'adaptive'
        ? Math.round(TIER_PARTICLE_BUDGETS.balanced * Math.max(0.45, Math.min(1.6, this.budgetFactor)))
        : TIER_PARTICLE_BUDGETS[this.tier];
    if (isSoftwareGl) {
      return Math.min(raw, 14_000);
    }
    return Math.max(6_000, Math.min(120_000, raw));
  }

  public getBudgetFactor(): number {
    return Math.min(1.0, Math.max(0.35, this.budgetFactor));
  }

  public getAverageFps(): number {
    if (this.fpsSamples.length === 0) return 60;
    let sum = 0;
    for (let i = 0; i < this.fpsSamples.length; i++) sum += this.fpsSamples[i];
    return sum / this.fpsSamples.length;
  }

  public recordFrame(fps: number, isSoftwareGl = false): {
    avgFps: number;
    budgetFactor: number;
    adjusted: boolean;
  } {
    const clampedFps = Math.max(1, Math.min(240, Number.isFinite(fps) ? fps : 60));
    this.fpsSamples.push(clampedFps);
    if (this.fpsSamples.length > 30) this.fpsSamples.shift();

    const avgFps = this.getAverageFps();
    if (this.tier !== 'adaptive' || isSoftwareGl) {
      return { avgFps, budgetFactor: this.getBudgetFactor(), adjusted: false };
    }

    if (this.cooldownFrames > 0) {
      this.cooldownFrames--;
      return { avgFps, budgetFactor: this.getBudgetFactor(), adjusted: false };
    }

    let adjusted = false;
    if (this.fpsSamples.length >= 16) {
      if (avgFps < 34 && this.budgetFactor > 0.45) {
        this.budgetFactor = Math.max(0.45, this.budgetFactor - 0.12);
        this.cooldownFrames = 24;
        adjusted = true;
      } else if (avgFps > 56 && this.budgetFactor < 1.0) {
        this.budgetFactor = Math.min(1.0, this.budgetFactor + 0.08);
        this.cooldownFrames = 30;
        adjusted = true;
      }
    }

    return { avgFps, budgetFactor: this.getBudgetFactor(), adjusted };
  }
}
