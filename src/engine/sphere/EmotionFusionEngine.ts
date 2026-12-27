import {
  DEFAULT_RESTING_NAVARASA,
  NAVARASA_DEFINITIONS,
  NAVARASA_IDS,
  createEmptyNavarasaVector,
  getDominantRasas,
  selectEmpatheticResponseRasas,
} from './NavarasaEmotionEngine';
import type { EmotionId } from '../../types/vision';
import type {
  FourLayerEmotionState,
  MotionMode,
  NavarasaId,
  NavarasaState,
  NavarasaVector,
  RasaChannelState,
} from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function damp(cur: number, target: number, rate: number, dt: number): number {
  const alpha = 1 - Math.exp(-Math.max(0.1, rate) * Math.max(0, dt));
  return cur + (target - cur) * alpha;
}

/**
 * Multidimensional emotional fusion engine managing:
 * 1. Per-Rasa intensity, confidence, persistence, decay, and context
 * 2. Smooth hysteresis to prevent emotional flickering
 * 3. Four independent layers (user interpretation, response intention, internal state, physical expression)
 */
export class EmotionFusionEngine {
  private channels: Record<NavarasaId, RasaChannelState>;
  private baseline: NavarasaVector = { ...DEFAULT_RESTING_NAVARASA };
  private restingActive = true;
  private source: NavarasaState['source'] = 'default';
  private context = 'Original balanced resting identity';
  private manualOverride: Partial<NavarasaVector> | null = null;
  private holdUntilMs = 0;

  private lastUserLayer: FourLayerEmotionState['userInterpretation'] = {
    legacyEmotion: 'calmness',
    navarasa: createEmptyNavarasaVector(),
    dominantRasa: 'shanta',
    confidence: 0,
    context: 'Resting',
    source: 'none',
  };

  private lastResponseLayer: FourLayerEmotionState['responseIntention'] = {
    id: 'restorative_peace',
    label: 'Restorative Peace',
    rationale: 'Calm conversational baseline.',
    targetRasas: { shanta: 0.4, adbhuta: 0.28, vira: 0.24 },
  };

  private lastDominant: NavarasaId = 'shanta';

  constructor(initialVector: Partial<NavarasaVector> = DEFAULT_RESTING_NAVARASA) {
    const now = Date.now();
    this.channels = {} as Record<NavarasaId, RasaChannelState>;
    for (const id of NAVARASA_IDS) {
      const val = clamp(initialVector[id] ?? 0, 0, 1);
      this.channels[id] = {
        id,
        intensity: val,
        targetIntensity: val,
        confidence: 1,
        persistence: id === 'shanta' ? 0.8 : 0.45,
        decayRate: NAVARASA_DEFINITIONS[id].motion.decayRate,
        context: 'Initial resting balance',
        colourContribution: val,
        movementContribution: val,
        updatedAt: now,
      };
    }
    this.recomputeContributions();
  }

  public isRestingIdentityActive(): boolean {
    return this.restingActive && this.manualOverride === null;
  }

  /** Updates only the user interpretation layer and computes empathetic response posture. */
  public ingestUserEmotion(input: {
    vector: NavarasaVector;
    legacyEmotion: EmotionId;
    confidence: number;
    context: string;
    source: 'text' | 'voice' | 'combined' | 'none';
    nowMs?: number;
  }): void {
    const now = input.nowMs ?? Date.now();
    const { dominant } = getDominantRasas(input.vector);
    this.lastUserLayer = {
      legacyEmotion: input.legacyEmotion,
      navarasa: { ...input.vector },
      dominantRasa: dominant,
      confidence: clamp(input.confidence, 0, 1),
      context: input.context,
      source: input.source,
    };

    const posture = selectEmpatheticResponseRasas(input.vector);
    this.lastResponseLayer = {
      id: posture.intention,
      label: posture.label,
      rationale: posture.rationale,
      targetRasas: posture.targetRasas,
    };

    // If an explicit manual/AI blend is pinned and active, don't overwrite it silently
    if (this.manualOverride || now < this.holdUntilMs) {
      return;
    }

    this.restingActive = false;
    this.source = 'inference';
    this.context = posture.rationale;
    this.holdUntilMs = now + 22_000;

    for (const id of NAVARASA_IDS) {
      const target = clamp(posture.targetRasas[id] ?? 0, 0, 1);
      const ch = this.channels[id];
      ch.targetIntensity = target;
      ch.confidence = clamp(input.confidence, 0.25, 1);
      ch.persistence = target > 0.2 ? 0.65 : 0.2;
      ch.context = target > 0.05 ? posture.label : 'Background';
      ch.updatedAt = now;
    }
  }

  /** Directly sets a single or multi-Rasa emotional target (e.g. from AI intent or user command). */
  public applyTargetVector(
    vector: Partial<NavarasaVector>,
    options?: {
      source?: NavarasaState['source'];
      context?: string;
      holdMs?: number;
      persistent?: boolean;
      nowMs?: number;
    },
  ): void {
    const now = options?.nowMs ?? Date.now();
    const src = options?.source ?? 'ai';
    const ctx = options?.context ?? 'Requested emotional expression';
    const holdMs = options?.holdMs ?? 45_000;

    this.restingActive = false;
    this.source = src;
    this.context = ctx;
    if (options?.persistent) {
      this.manualOverride = { ...vector };
      this.holdUntilMs = Number.MAX_SAFE_INTEGER;
    } else {
      this.manualOverride = null;
      this.holdUntilMs = now + holdMs;
    }

    for (const id of NAVARASA_IDS) {
      const target = clamp(vector[id] ?? 0, 0, 1);
      const ch = this.channels[id];
      ch.targetIntensity = target;
      ch.confidence = 0.95;
      ch.persistence = target > 0.1 ? 0.85 : 0.1;
      ch.context = target > 0.05 ? ctx : 'Inactive';
      ch.updatedAt = now;
    }
  }

  /** Sets a manual developer/lab override vector (all 9 sliders independently). */
  public setManualOverride(vector: Partial<NavarasaVector> | null, context = 'Manual Navarasa override'): void {
    if (!vector) {
      this.manualOverride = null;
      this.holdUntilMs = 0;
      this.resetToResting();
      return;
    }
    this.applyTargetVector(vector, {
      source: 'manual',
      context,
      persistent: true,
    });
  }

  public resetToResting(nowMs = Date.now()): void {
    this.manualOverride = null;
    this.holdUntilMs = 0;
    this.restingActive = true;
    this.source = 'default';
    this.context = 'Original balanced resting identity';
    for (const id of NAVARASA_IDS) {
      const ch = this.channels[id];
      ch.targetIntensity = this.baseline[id];
      ch.confidence = 1;
      ch.persistence = id === 'shanta' ? 0.85 : 0.4;
      ch.context = 'Resting identity';
      ch.updatedAt = nowMs;
    }
  }

  public getCurrentVector(): NavarasaVector {
    const vec = createEmptyNavarasaVector();
    for (const id of NAVARASA_IDS) {
      vec[id] = this.channels[id].intensity;
    }
    return vec;
  }

  /** Advances smooth exponential damping, decay, and hysteresis in the animation loop. */
  public step(dtSec: number, intensityScale = 1.0, nowMs = Date.now()): FourLayerEmotionState {
    const dt = Math.min(0.1, Math.max(0.001, dtSec));

    // Gentle natural decay back to resting baseline once hold window elapses
    if (!this.manualOverride && !this.restingActive && nowMs >= this.holdUntilMs) {
      let allNearRest = true;
      for (const id of NAVARASA_IDS) {
        const ch = this.channels[id];
        const diff = this.baseline[id] - ch.targetIntensity;
        if (Math.abs(diff) > 0.015) {
          ch.targetIntensity += diff * Math.min(1, dt * (0.28 + ch.decayRate * 3.2));
          allNearRest = false;
        } else {
          ch.targetIntensity = this.baseline[id];
        }
      }
      if (allNearRest) {
        this.restingActive = true;
        this.source = 'default';
        this.context = 'Original balanced resting identity';
      }
    }

    let transitioning = false;
    for (const id of NAVARASA_IDS) {
      const ch = this.channels[id];
      const rate = this.manualOverride ? 6.2 : 2.8;
      const next = damp(ch.intensity, ch.targetIntensity, rate, dt);
      if (Math.abs(next - ch.targetIntensity) > 0.012) transitioning = true;
      ch.intensity = clamp(next, 0, 1);
    }

    this.recomputeContributions();

    const vector = this.getCurrentVector();
    const { dominant, secondary, active, totalIntensity } = getDominantRasas(vector, 0.06);

    // Hysteresis: only flip dominant label when challenger clearly exceeds current leader by 0.06
    const currentLeaderVal = vector[this.lastDominant] ?? 0;
    const challengerVal = vector[dominant] ?? 0;
    const stableDominant =
      challengerVal > currentLeaderVal + 0.06 || currentLeaderVal < 0.08
        ? dominant
        : this.lastDominant;
    this.lastDominant = stableDominant;

    const internalState: NavarasaState = {
      vector,
      channels: { ...this.channels },
      dominantRasa: stableDominant,
      secondaryRasa: secondary === stableDominant ? null : secondary,
      activeRasas: active,
      overallIntensity: clamp(totalIntensity, 0, 1),
      confidence:
        active.reduce((acc, a) => acc + this.channels[a.id].confidence * a.weight, 0) || 1,
      timestamp: nowMs,
      transitionActive: transitioning,
      source: this.source,
      context: this.context,
    };

    const physicalExpression = this.computePhysicalExpression(active, intensityScale);

    return {
      userInterpretation: this.lastUserLayer,
      responseIntention: this.lastResponseLayer,
      internalState,
      physicalExpression,
    };
  }

  private recomputeContributions(): void {
    let sum = 0;
    for (const id of NAVARASA_IDS) sum += this.channels[id].intensity;
    const denom = sum > 0.001 ? sum : 1;
    for (const id of NAVARASA_IDS) {
      const w = this.channels[id].intensity / denom;
      this.channels[id].colourContribution = w;
      this.channels[id].movementContribution = w;
    }
  }

  private computePhysicalExpression(
    active: Array<{ id: NavarasaId; weight: number }>,
    intensityScale: number,
  ): FourLayerEmotionState['physicalExpression'] {
    const scale = clamp(intensityScale, 0, 1.5);
    let orbitalSpeed = 0;
    let waveIntensity = 0;
    let waveSpeed = 0;
    let radialScale = 0;
    let turbulence = 0;
    let attraction = 0;
    let stability = 0;
    let energy = 0;
    let brightness = 0;
    let glow = 0;

    for (const item of active) {
      const m = NAVARASA_DEFINITIONS[item.id].motion;
      const w = item.weight;
      orbitalSpeed += m.orbitalSpeed * w;
      waveIntensity += m.waveIntensity * w;
      waveSpeed += m.waveSpeed * w;
      radialScale += m.radialScale * w;
      turbulence += m.turbulence * w;
      attraction += m.attraction * w;
      stability += m.stability * w;
      energy += m.energy * w;
      brightness += m.brightness * w;
      glow += m.glow * w;
    }

    const lerpFromRest = (val: number, rest: number) => rest + (val - rest) * Math.min(1.25, scale);
    const dominantMode: MotionMode =
      this.restingActive
        ? 'balanced_orbital'
        : (NAVARASA_DEFINITIONS[active[0]?.id ?? 'shanta']?.motion.mode ?? 'balanced_orbital');

    return {
      motionMode: dominantMode,
      energyLevel: clamp(lerpFromRest(energy, 1.0), 0.25, 2.0),
      orbitalSpeed: clamp(lerpFromRest(orbitalSpeed, 1.0), 0.2, 2.4),
      waveIntensity: clamp(lerpFromRest(waveIntensity, 1.0), 0.15, 2.0),
      waveSpeed: clamp(lerpFromRest(waveSpeed, 1.0), 0.2, 2.4),
      radialScale: clamp(lerpFromRest(radialScale, 1.0), 0.68, 1.48),
      turbulence: clamp(turbulence * scale, 0.02, 1.0),
      attraction: clamp(attraction * scale, -1, 1),
      stability: clamp(stability, 0.15, 1.0),
      particleDensity: 1.0,
      brightness: clamp(lerpFromRest(brightness, 1.1), 0.45, 1.75),
      glow: clamp(lerpFromRest(glow, 1.1), 0.35, 1.75),
    };
  }
}
