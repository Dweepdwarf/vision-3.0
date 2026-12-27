import type { FourLayerEmotionState, MotionMode } from './types';

export interface ParticleSimulationParams {
  time: number;
  orbitalSpeed: number;
  waveIntensity: number;
  waveSpeed: number;
  radialScale: number;
  turbulence: number;
  attraction: number; // -1 (repel) .. +1 (attract)
  dispersion: number; // 0..1 controlled disintegration / reconstruction
  flowIntensity: number; // 0..1.5 particle flow drift
  energyLevel: number; // 0..2
  brightness: number; // 0.35..1.85
  glow: number; // 0.3..1.85
  pulseStrength: number; // 0..1 radial breathing & pulse
  motionModeIndex: number; // GPU uniform selector 0..11
}

const MOTION_MODE_INDEX: Record<MotionMode, number> = {
  balanced_orbital: 0,
  graceful_flow: 1,
  playful_pulse: 2,
  gentle_wave: 3,
  intense_surge: 4,
  heroic_radiance: 5,
  cautious_contraction: 6,
  repelling_drift: 7,
  exploratory_expansion: 8,
  serene_breathing: 9,
  vortex_focus: 10,
  morph_living: 11,
};

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

/**
 * Computes real particle-simulation parameters for all 12 physical motion modes:
 * orbital motion, turbulence, attraction, repulsion, radial expansion/contraction,
 * wave propagation, controlled disintegration, reconstruction, flow, rotation, morphing.
 */
export class ParticleSimulationEngine {
  private simTime = 0;

  public step(
    dtSec: number,
    fourLayer: FourLayerEmotionState,
    overrides: {
      appearanceBrightness?: number;
      appearanceGlow?: number;
      appearanceWaveIntensity?: number;
      motionIntensityScale?: number;
      dispersionOverride?: number;
      radialScaleBias?: number;
      audioEnergy?: number;
      audioBass?: number;
      audioMid?: number;
      audioHigh?: number;
      morphActive?: boolean;
    } = {},
  ): ParticleSimulationParams {
    const dt = clamp(dtSec, 0.001, 0.1);
    const expr = fourLayer.physicalExpression;
    const motionScale = clamp(overrides.motionIntensityScale ?? 1.0, 0.2, 2.0);
    const audioE = clamp(overrides.audioEnergy ?? 0, 0, 1);
    const audioBass = clamp(overrides.audioBass ?? 0, 0, 1);
    const audioMid = clamp(overrides.audioMid ?? 0, 0, 1);

    // Advance simulation clock modulated by live energy & audio so motion truly accelerates/slows
    const timeRate = clamp((0.7 + expr.energyLevel * 0.45 + audioE * 0.55) * motionScale, 0.25, 3.0);
    this.simTime += dt * timeRate;

    const mode: MotionMode = overrides.morphActive ? 'morph_living' : expr.motionMode;
    const dispersion = clamp(overrides.dispersionOverride ?? 0, 0, 1);
    const waveInt = clamp(
      expr.waveIntensity * (overrides.appearanceWaveIntensity ?? 1.0) * (0.85 + audioMid * 0.55),
      0.08,
      2.4,
    );
    const radialScale = clamp(
      expr.radialScale + (overrides.radialScaleBias ?? 0) + audioBass * 0.09,
      0.65,
      1.65,
    );

    const pulseBase =
      mode === 'playful_pulse'
        ? 0.24
        : mode === 'intense_surge'
          ? 0.3
          : mode === 'serene_breathing'
            ? 0.14
            : 0.18;

    return {
      time: this.simTime,
      orbitalSpeed: clamp(expr.orbitalSpeed * motionScale * (1 + audioE * 0.35), 0.1, 3.2),
      waveIntensity: waveInt,
      waveSpeed: clamp(expr.waveSpeed * motionScale * (1 + audioMid * 0.25), 0.15, 3.2),
      radialScale,
      turbulence: clamp((expr.turbulence + audioE * 0.14) * motionScale, 0, 1.35),
      attraction: clamp(expr.attraction, -1, 1),
      dispersion,
      flowIntensity: clamp((0.45 + expr.energyLevel * 0.35) * motionScale, 0.15, 1.6),
      energyLevel: clamp(expr.energyLevel + audioE * 0.65, 0.2, 2.5),
      brightness: clamp(expr.brightness * (overrides.appearanceBrightness ?? 1.0) + audioE * 0.18, 0.4, 1.75),
      glow: clamp(expr.glow * (overrides.appearanceGlow ?? 1.0) + audioE * 0.22, 0.35, 1.75),
      pulseStrength: clamp(pulseBase + audioBass * 0.22, 0.05, 0.65),
      motionModeIndex: MOTION_MODE_INDEX[mode] ?? 0,
    };
  }

  public getTime(): number {
    return this.simTime;
  }
}
