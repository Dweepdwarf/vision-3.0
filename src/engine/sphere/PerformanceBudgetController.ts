import type { ParticleQualityPreset } from '../../types/vision';
import type { ParticleBudgetTierSpec, ParticleQualityLevel } from './types';

/**
 * Hardware-adaptive particle budget ladder targeting 1,000,000 actual particles
 * on discrete GPUs (e.g. RTX 3050 6GB VRAM) while safely scaling downward on
 * constrained hardware or software WebGL.
 */
export const PARTICLE_QUALITY_TIERS: Record<
  Exclude<ParticleQualityLevel, 'adaptive'>,
  ParticleBudgetTierSpec
> = {
  performance: {
    id: 'performance',
    label: 'Performance (50K)',
    targetParticles: 50_000,
    description: 'Smooth low-power mode for battery or integrated graphics.',
    vramEstimateMb: 8,
  },
  balanced: {
    id: 'balanced',
    label: 'Balanced (100K)',
    targetParticles: 100_000,
    description: 'Crisp layered atomic density with high headroom.',
    vramEstimateMb: 14,
  },
  medium: {
    id: 'medium',
    label: 'Medium (250K)',
    targetParticles: 250_000,
    description: 'High visual richness across shell, core, and corona clusters.',
    vramEstimateMb: 32,
  },
  high: {
    id: 'high',
    label: 'High (500K)',
    targetParticles: 500_000,
    description: 'Dense volumetric atomic structure built for RTX-class GPUs.',
    vramEstimateMb: 60,
  },
  ultra: {
    id: 'ultra',
    label: 'Ultra (1,000,000)',
    targetParticles: 1_000_000,
    description: 'Full one-million-particle atomic body (requires discrete GPU & VRAM headroom).',
    vramEstimateMb: 112,
  },
};

export const PARTICLE_TIER_ORDER: Array<Exclude<ParticleQualityLevel, 'adaptive'>> = [
  'performance',
  'balanced',
  'medium',
  'high',
  'ultra',
];

export function mapLegacyPresetToQualityLevel(
  preset: ParticleQualityPreset | ParticleQualityLevel,
): ParticleQualityLevel {
  switch (preset) {
    case 'low':
    case 'performance':
      return 'performance';
    case 'balanced':
      return 'balanced';
    case 'medium':
      return 'medium';
    case 'high':
      return 'high';
    case 'ultra':
      return 'ultra';
    case 'adaptive':
    default:
      return 'adaptive';
  }
}

export class SpherePerformanceBudgetController {
  private qualityLevel: ParticleQualityLevel = 'adaptive';
  private effectiveTier: Exclude<ParticleQualityLevel, 'adaptive'> = 'balanced';
  private budgetFactor = 1.0;
  private fpsSamples: number[] = [];
  private frameTimeSamples: number[] = [];
  private cooldownFrames = 0;

  // Software WebGL (SwiftShader/llvmpipe) cap keeps rendering responsive without lying about counts
  public static readonly SOFTWARE_GL_MAX = 24_000;
  public static readonly HARD_VRAM_SAFETY_BYTES = 512 * 1024 * 1024; // 512 MB soft cap for RTX 3050 6GB

  constructor(initialLevel: ParticleQualityLevel = 'adaptive', isSoftwareGl = false) {
    this.setQualityLevel(initialLevel, isSoftwareGl);
  }

  public setQualityLevel(level: ParticleQualityLevel, isSoftwareGl = false): void {
    this.qualityLevel = level;
    this.cooldownFrames = 0;
    if (level === 'adaptive') {
      this.effectiveTier = isSoftwareGl ? 'performance' : 'medium';
      this.budgetFactor = 1.0;
    } else {
      this.effectiveTier = level;
      this.budgetFactor = 1.0;
    }
  }

  public getQualityLevel(): ParticleQualityLevel {
    return this.qualityLevel;
  }

  public getEffectiveTier(): Exclude<ParticleQualityLevel, 'adaptive'> {
    return this.effectiveTier;
  }

  /** Configured user target (e.g. 1,000,000 for Ultra). */
  public getConfiguredTarget(): number {
    if (this.qualityLevel === 'adaptive') {
      return PARTICLE_QUALITY_TIERS.ultra.targetParticles;
    }
    return PARTICLE_QUALITY_TIERS[this.qualityLevel].targetParticles;
  }

  /** Honest allocatable particle count respecting device capabilities. */
  public getAllocatableCount(isSoftwareGl: boolean, maxOverride?: number): number {
    const requested =
      this.qualityLevel === 'adaptive'
        ? PARTICLE_QUALITY_TIERS[this.effectiveTier].targetParticles
        : PARTICLE_QUALITY_TIERS[this.qualityLevel].targetParticles;
    const capped = maxOverride ? Math.min(requested, maxOverride) : requested;
    if (isSoftwareGl) {
      return Math.min(capped, SpherePerformanceBudgetController.SOFTWARE_GL_MAX);
    }
    return Math.max(10_000, Math.min(1_000_000, capped));
  }

  public getBudgetFactor(): number {
    return Math.min(1.0, Math.max(0.25, this.budgetFactor));
  }

  public getAverageFps(): number {
    if (this.fpsSamples.length === 0) return 60;
    let sum = 0;
    for (let i = 0; i < this.fpsSamples.length; i++) sum += this.fpsSamples[i];
    return sum / this.fpsSamples.length;
  }

  public getAverageFrameTimeMs(): number {
    if (this.frameTimeSamples.length === 0) return 16.6;
    let sum = 0;
    for (let i = 0; i < this.frameTimeSamples.length; i++) sum += this.frameTimeSamples[i];
    return sum / this.frameTimeSamples.length;
  }

  /**
   * Monitors real frame times and adjusts drawRange budget factor (and tier when adaptive)
   * with hysteresis so the renderer never oscillates violently on brief GC spikes.
   */
  public recordFrame(
    frameTimeMs: number,
    isSoftwareGl: boolean,
    adaptiveEnabled: boolean,
  ): {
    avgFps: number;
    avgFrameTimeMs: number;
    budgetFactor: number;
    tierChanged: boolean;
    nextTier: Exclude<ParticleQualityLevel, 'adaptive'>;
  } {
    const safeMs = Math.max(1, Math.min(500, Number.isFinite(frameTimeMs) ? frameTimeMs : 16.6));
    const fps = Math.min(240, 1000 / safeMs);

    this.frameTimeSamples.push(safeMs);
    this.fpsSamples.push(fps);
    if (this.frameTimeSamples.length > 36) this.frameTimeSamples.shift();
    if (this.fpsSamples.length > 36) this.fpsSamples.shift();

    const avgFps = this.getAverageFps();
    const avgFrameTimeMs = this.getAverageFrameTimeMs();

    if (isSoftwareGl || !adaptiveEnabled) {
      return {
        avgFps,
        avgFrameTimeMs,
        budgetFactor: 1.0,
        tierChanged: false,
        nextTier: this.effectiveTier,
      };
    }

    if (this.cooldownFrames > 0) {
      this.cooldownFrames--;
      return {
        avgFps,
        avgFrameTimeMs,
        budgetFactor: this.getBudgetFactor(),
        tierChanged: false,
        nextTier: this.effectiveTier,
      };
    }

    let tierChanged = false;
    if (this.fpsSamples.length >= 24) {
      if (avgFps < 28) {
        if (this.budgetFactor > 0.55) {
          this.budgetFactor = Math.max(0.5, this.budgetFactor - 0.15);
          this.cooldownFrames = 30;
        } else if (this.qualityLevel === 'adaptive') {
          const idx = PARTICLE_TIER_ORDER.indexOf(this.effectiveTier);
          if (idx > 0) {
            this.effectiveTier = PARTICLE_TIER_ORDER[idx - 1];
            this.budgetFactor = 0.9;
            this.cooldownFrames = 60;
            tierChanged = true;
          }
        }
      } else if (avgFps > 54) {
        if (this.budgetFactor < 1.0) {
          this.budgetFactor = Math.min(1.0, this.budgetFactor + 0.1);
          this.cooldownFrames = 35;
        } else if (this.qualityLevel === 'adaptive') {
          const idx = PARTICLE_TIER_ORDER.indexOf(this.effectiveTier);
          if (idx < PARTICLE_TIER_ORDER.length - 1) {
            this.effectiveTier = PARTICLE_TIER_ORDER[idx + 1];
            this.budgetFactor = 0.85;
            this.cooldownFrames = 90;
            tierChanged = true;
          }
        }
      }
    }

    return {
      avgFps,
      avgFrameTimeMs,
      budgetFactor: this.getBudgetFactor(),
      tierChanged,
      nextTier: this.effectiveTier,
    };
  }
}
