import { z } from 'zod';
import {
  COLOUR_PROFILES,
  blendPalettes,
  clamp,
  isValidHexColor,
  normalizeHexColor,
  resolveColourProfilePalette,
} from './colorEngine';
import { blendEmotionPhysicalProfiles } from './emotionEngine';
import {
  COGNITIVE_ACTIVITY_MODIFIERS,
  resolveCognitiveActivity,
} from './CognitiveStateIntegration';
import {
  PHYSICAL_SHAPES,
  PHYSICAL_SHAPE_IDS,
  createShapeWeights,
  normalizeShapeWeights,
} from './ShapeTransformationEngine';
import type { ActiveExpressionEntry } from './PhysicalStateMemory';
import type {
  AudioAnimationSettings,
  CognitiveActivityId,
  ColourProfileId,
  EmotionId,
  EmotionVisualMapping,
  EmotionWeight,
  OperationalState,
  PhysicalExpressionIntent,
  PhysicalShapeId,
  SpherePalette,
  VoiceSessionState,
} from '../types/vision';

const PHYSICAL_SHAPE_ENUM = z.enum([
  'atomic_core',
  'expanded',
  'condensed',
  'vortex',
  'radiant',
  'exploratory',
  'dispersed',
  'reconstruction',
]);

const COLOUR_PROFILE_ENUM = z.enum([
  'violet_blue',
  'purple',
  'blue',
  'cyan',
  'crimson',
  'amber',
  'emerald',
  'ice_white',
  'violet_plasma',
  'custom',
]);

const HEX_COLOR_SCHEMA = z
  .string()
  .trim()
  .refine((v) => isValidHexColor(v), { message: 'Expected valid hex colour (#RGB or #RRGGBB)' })
  .transform((v) => normalizeHexColor(v));

const clampedNumber = (min: number, max: number) =>
  z
    .number()
    .finite()
    .transform((v) => clamp(v, min, max));

/**
 * Strict, validated schema for AI- or user-proposed physical state changes.
 * Strips unknown keys so the AI can never emit shader code or touch GPU objects.
 */
export const PhysicalExpressionIntentSchema = z
  .object({
    shape: PHYSICAL_SHAPE_ENUM.optional(),
    primaryColor: HEX_COLOR_SCHEMA.optional(),
    secondaryColor: HEX_COLOR_SCHEMA.optional(),
    colorProfile: COLOUR_PROFILE_ENUM.optional(),
    energyIntensity: clampedNumber(0.25, 2.0).optional(),
    particleDensity: clampedNumber(0.4, 1.4).optional(),
    orbitalSpeed: clampedNumber(0.15, 2.4).optional(),
    orbitalTiltVariance: clampedNumber(0.0, 1.5).optional(),
    waveIntensity: clampedNumber(0.1, 2.0).optional(),
    waveSpeed: clampedNumber(0.2, 2.2).optional(),
    dispersion: clampedNumber(0.0, 1.0).optional(),
    reconstruction: clampedNumber(0.2, 2.4).optional(),
    movementIntensity: clampedNumber(0.2, 2.2).optional(),
    physicalStability: clampedNumber(0.1, 1.0).optional(),
    brightness: clampedNumber(0.35, 1.85).optional(),
    glow: clampedNumber(0.25, 1.9).optional(),
    transitionDuration: clampedNumber(0.25, 8.0).optional(),
    durationMs: clampedNumber(1000, 600_000).optional(),
    reason: z
      .string()
      .trim()
      .max(180)
      .transform((s) => s.replace(/[\r\n\t]+/g, ' '))
      .optional(),
    persistent: z.boolean().optional(),
  })
  .strict();

export function validatePhysicalExpressionIntent(raw: unknown): {
  ok: true;
  intent: PhysicalExpressionIntent;
} | {
  ok: false;
  error: string;
} {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Expression intent must be a JSON object.' };
  }
  const parsed = PhysicalExpressionIntentSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues.map((i) => `${i.path.join('.') || 'intent'}: ${i.message}`).join('; '),
    };
  }
  return { ok: true, intent: parsed.data };
}

/**
 * Removes [[VISION_EXPRESSION:...]] markers from assistant text so raw metadata
 * is never rendered in chat bubbles, live captions, or spoken by local Kokoro-82M TTS.
 * Also hides trailing partial markers while SSE streaming is mid-tag.
 */
export function stripExpressionMarkers(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/\[\[VISION_EXPRESSION:[\s\S]*?\]\]/g, '')
    .replace(/\[\[VISION_EXPRESSION:[\s\S]*$/g, '')
    .replace(/\[\[VISION_EXPRESSION[\s\S]*$/g, '')
    .replace(/\[\[VISION_MORPH:[\s\S]*?\]\]/g, '')
    .replace(/\[\[VISION_MORPH:[\s\S]*$/g, '')
    .replace(/\[\[VISION_MORPH[\s\S]*$/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Extracts and validates the last [[VISION_EXPRESSION:{...}]] marker from a
 * completed AI message, returning both the clean display text and the validated intent.
 */
export function parsePhysicalExpressionIntentFromText(raw: string): {
  cleanText: string;
  intent: PhysicalExpressionIntent | null;
  validationError: string | null;
} {
  if (!raw) return { cleanText: '', intent: null, validationError: null };

  const rx = /\[\[VISION_EXPRESSION:([\s\S]*?)\]\]/g;
  let lastJson: string | null = null;
  let match: RegExpExecArray | null;
  while ((match = rx.exec(raw)) !== null) {
    lastJson = match[1].trim();
  }

  const cleanText = stripExpressionMarkers(raw);
  if (!lastJson) {
    return { cleanText, intent: null, validationError: null };
  }

  try {
    const obj: unknown = JSON.parse(lastJson);
    const validated = validatePhysicalExpressionIntent(obj);
    if (!validated.ok) {
      return { cleanText, intent: null, validationError: validated.error };
    }
    return { cleanText, intent: validated.intent, validationError: null };
  } catch (err) {
    return {
      cleanText,
      intent: null,
      validationError: err instanceof Error ? err.message : 'Invalid expression JSON',
    };
  }
}

export interface TargetPhysicalComputationInput {
  activeEntry: ActiveExpressionEntry;
  emotions: EmotionWeight[];
  emotionAnimationEnabled: boolean;
  emotionIntensity: number;
  emotionColorOverride: boolean;
  colorBlending: number;
  customEmotionOverrides?: Partial<Record<EmotionId, Partial<EmotionVisualMapping>>>;
  operationalState: OperationalState;
  voiceSessionState?: VoiceSessionState;
  explicitCognitiveActivity?: CognitiveActivityId;
  appearanceBrightness: number;
  appearanceGlow: number;
  appearanceWaveIntensity: number;
  audioAnimation?: AudioAnimationSettings;
}

export interface ComputedPhysicalTarget {
  shapeWeights: Record<PhysicalShapeId, number>;
  dominantShape: PhysicalShapeId;
  colorProfile: ColourProfileId;
  primaryColor: string;
  secondaryColor: string;
  palette: SpherePalette;
  particleDistribution: number;
  particleDensity: number;
  orbitalConfig: number;
  orbitalSpeed: number;
  waveStructure: number;
  waveIntensity: number;
  waveSpeed: number;
  brightness: number;
  glowIntensity: number;
  particleVelocity: number;
  dispersion: number;
  reconstruction: number;
  movementIntensity: number;
  physicalStability: number;
  inwardPull: number;
  pulseRate: number;
  primaryEmotion: EmotionId;
  secondaryEmotion: EmotionId | null;
  emotionWeights: EmotionWeight[];
  cognitiveActivity: CognitiveActivityId;
  transitionDuration: number;
}

/**
 * Pure computation blending:
 * 1. Active physical expression (user preference or active AI/user intent)
 * 2. Weighted blended emotions (22-emotion system)
 * 3. Cognitive / voice activity state
 */
export function computeTargetPhysicalExpression(
  input: TargetPhysicalComputationInput,
): ComputedPhysicalTarget {
  const { activeEntry } = input;
  const cogId = resolveCognitiveActivity(
    input.operationalState,
    input.voiceSessionState ?? 'idle',
    input.explicitCognitiveActivity,
  );
  const cog = COGNITIVE_ACTIVITY_MODIFIERS[cogId];

  const emEnabled = input.emotionAnimationEnabled;
  const emIntensity = emEnabled ? clamp(input.emotionIntensity, 0, 1.5) : 0;
  const emBlend = blendEmotionPhysicalProfiles(input.emotions, input.customEmotionOverrides);

  // 1. Blend shape weights cleanly:
  // Explicit user/AI expression dominates, softened by blended emotion & cognitive activity
  const isExplicitForm = activeEntry.source === 'user' || activeEntry.source === 'ai';
  const baseWeight = isExplicitForm ? 0.82 : 0.56;
  const emotionShapeWeight = emEnabled ? (isExplicitForm ? 0.14 : 0.34) * Math.min(1, emIntensity) : 0;
  const cognitiveShapeWeight = isExplicitForm
    ? Math.min(0.18, cog.shapeInfluence * 0.25)
    : cog.shapeInfluence * 0.55;

  const combinedShapeScores: Record<PhysicalShapeId, number> = createShapeWeights(activeEntry.shape);
  for (const id of PHYSICAL_SHAPE_IDS) {
    combinedShapeScores[id] = combinedShapeScores[id] * baseWeight;
  }
  if (emotionShapeWeight > 0) {
    for (const id of PHYSICAL_SHAPE_IDS) {
      combinedShapeScores[id] += (emBlend.shapeScores[id] ?? 0) * emotionShapeWeight;
    }
  }
  if (cognitiveShapeWeight > 0) {
    combinedShapeScores[cog.preferredShape] += cognitiveShapeWeight;
  }
  const shapeWeights = normalizeShapeWeights(combinedShapeScores);

  // Derive weighted shape physical baseline
  let shapeDistribution = 0;
  let shapeDensity = 0;
  let shapeOrbitalCfg = 0;
  let shapeOrbitalSpd = 0;
  let shapeWaveStruct = 0;
  let shapeWaveInt = 0;
  let shapeDisp = 0;
  let shapeRecon = 0;
  let shapeMove = 0;
  let shapeStability = 0;

  let dominantShape: PhysicalShapeId = activeEntry.shape;
  let maxShapeWeight = -1;
  for (const id of PHYSICAL_SHAPE_IDS) {
    const w = shapeWeights[id];
    const spec = PHYSICAL_SHAPES[id];
    shapeDistribution += spec.particleDistribution * w;
    shapeDensity += spec.particleDensity * w;
    shapeOrbitalCfg += spec.orbitalConfig * w;
    shapeOrbitalSpd += spec.orbitalSpeed * w;
    shapeWaveStruct += spec.waveStructure * w;
    shapeWaveInt += spec.waveIntensity * w;
    shapeDisp += spec.dispersion * w;
    shapeRecon += spec.reconstruction * w;
    shapeMove += spec.movementIntensity * w;
    shapeStability += spec.physicalStability * w;
    if (w > maxShapeWeight) {
      maxShapeWeight = w;
      dominantShape = id;
    }
  }

  // 2. Layered colour palette resolution (never flat single colour)
  const resolvedBase = resolveColourProfilePalette(
    activeEntry.colorProfile,
    activeEntry.primaryColor,
    activeEntry.secondaryColor,
  );

  // Keep user/AI explicit colour dominant; blend emotion tint smoothly when permitted
  const allowEmotionTint =
    input.emotionColorOverride &&
    emEnabled &&
    activeEntry.source !== 'ai' &&
    !(activeEntry.source === 'user' && activeEntry.colorProfile !== 'violet_blue' && activeEntry.colorProfile !== 'blue');

  const tintWeight = allowEmotionTint
    ? clamp(input.colorBlending * emIntensity * 0.85, 0, 0.82)
    : activeEntry.source === 'default' && input.emotionColorOverride && emEnabled
      ? clamp(input.colorBlending * emIntensity * 0.72, 0, 0.72)
      : 0;

  const palette =
    tintWeight > 0.01
      ? blendPalettes(
          resolvedBase.palette,
          {
            mainParticles: emBlend.primaryColor,
            particleGlow: emBlend.secondaryColor,
            energyWaves: emBlend.waveColor,
            orbitalTrails: emBlend.primaryColor,
          },
          tintWeight,
        )
      : resolvedBase.palette;

  // 3. Combine all 14 continuous physical parameters with safe clamps
  const energyFactor = activeEntry.energyIntensity ?? 1.0;
  const idleScale = input.audioAnimation?.idleIntensity ?? 1.0;
  const emBright = 1 + (emBlend.brightness - 1) * emIntensity;
  const emVel = 1 + (emBlend.velocity - 1) * emIntensity;
  const emOrb = 1 + (emBlend.orbitalSpeed - 1) * emIntensity;
  const emWaveA = 1 + (emBlend.waveAmplitude - 1) * emIntensity;
  const emWaveS = 1 + (emBlend.waveSpeed - 1) * emIntensity;
  const emGlow = 1 + (emBlend.glow - 1) * emIntensity;

  const brightness = clamp(
    (activeEntry.brightness ?? input.appearanceBrightness) *
      emBright *
      cog.brightnessMult *
      (0.85 + 0.15 * energyFactor),
    0.35,
    1.85,
  );
  const glowIntensity = clamp(
    (activeEntry.glow ?? input.appearanceGlow) *
      emGlow *
      cog.glowMult *
      (0.85 + 0.15 * energyFactor),
    0.25,
    1.9,
  );
  const particleDensity = clamp(
    (activeEntry.particleDensity ?? 1.0) * shapeDensity * (0.85 + 0.15 * emBlend.density),
    0.4,
    1.4,
  );
  const orbitalConfig = clamp(
    activeEntry.orbitalTiltVariance ??
      Math.max(shapeOrbitalCfg, emBlend.orbitalTiltVariance * 0.65) + cog.orbitalTiltVariance,
    0,
    1.5,
  );
  const orbitalSpeed = clamp(
    (activeEntry.orbitalSpeed ?? 1.0) * shapeOrbitalSpd * emOrb * cog.orbitalSpeedMult * (0.82 + 0.18 * energyFactor),
    0.15,
    2.4,
  );
  const waveStructure = clamp(shapeWaveStruct * 0.65 + emBlend.waveStructure * 0.35, 0.4, 2.0);
  const waveIntensity = clamp(
    (activeEntry.waveIntensity ?? input.appearanceWaveIntensity) *
      shapeWaveInt *
      emWaveA *
      cog.waveIntensityMult *
      (0.82 + 0.18 * energyFactor),
    0.1,
    2.0,
  );
  const waveSpeed = clamp(
    (activeEntry.waveSpeed ?? 1.0) * emWaveS * cog.waveSpeedMult * (0.8 + 0.2 * energyFactor),
    0.2,
    2.2,
  );
  const particleVelocity = clamp(
    emVel * cog.velocityMult * idleScale * (0.78 + 0.22 * energyFactor),
    0.2,
    2.4,
  );
  const dispersion = clamp(
    (activeEntry.dispersion ?? shapeDisp) +
      emBlend.dispersion * emIntensity * 0.45 +
      cog.dispersionAdd,
    0,
    1.0,
  );
  const reconstruction = clamp(
    (activeEntry.reconstruction ?? shapeRecon) * (0.85 + 0.15 * emBlend.reconstructionRate),
    0.2,
    2.4,
  );
  const movementIntensity = clamp(
    (activeEntry.movementIntensity ?? shapeMove) *
      (0.65 + 0.35 * emBlend.movementIntensity) *
      (0.75 + 0.25 * energyFactor),
    0.2,
    2.2,
  );
  const physicalStability = clamp(
    (activeEntry.physicalStability ?? shapeStability) * 0.65 +
      emBlend.physicalStability * 0.35 +
      cog.stabilityBias,
    0.1,
    1.0,
  );

  return {
    shapeWeights,
    dominantShape,
    colorProfile: activeEntry.colorProfile in COLOUR_PROFILES ? activeEntry.colorProfile : 'violet_blue',
    primaryColor: palette.mainParticles,
    secondaryColor: palette.energyWaves,
    palette,
    particleDistribution: clamp(shapeDistribution, 0.6, 1.65),
    particleDensity,
    orbitalConfig,
    orbitalSpeed,
    waveStructure,
    waveIntensity,
    waveSpeed,
    brightness,
    glowIntensity,
    particleVelocity,
    dispersion,
    reconstruction,
    movementIntensity,
    physicalStability,
    inwardPull: cog.inwardPull,
    pulseRate: cog.pulseRate,
    primaryEmotion: emBlend.primaryEmotion,
    secondaryEmotion: emBlend.secondaryEmotion,
    emotionWeights: emBlend.weights,
    cognitiveActivity: cogId,
    transitionDuration: activeEntry.transitionDuration,
  };
}
