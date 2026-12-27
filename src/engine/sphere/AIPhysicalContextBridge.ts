import { z } from 'zod';
import { COLOUR_PROFILE_IDS, isValidHexColor, normalizeHexColor } from '../colorEngine';
import { PHYSICAL_SHAPE_IDS } from '../ShapeTransformationEngine';
import { NAVARASA_IDS } from './NavarasaEmotionEngine';
import type {
  ColourAlchemyResult,
  ExtendedPhysicalExpressionIntent,
  FourLayerEmotionState,
  NavarasaId,
  NavarasaVector,
  SphereDiagnosticsData,
  SpherePhysicalSnapshot,
} from './types';
import { describeHexColor } from './oklch';
import type { MorphShapeId } from '../morphology/types';

const EXAMPLE_MORPH_SHAPES = [
  'atomic_sphere',
  'man',
  'woman',
  'human',
  'face',
  'panda',
  'tiger',
  'lion',
  'wolf',
  'horse',
  'whale',
  'shark',
  'dolphin',
  'eagle',
  'owl',
  'phoenix',
  'butterfly',
  'elephant',
  'cat',
  'dog',
  'dragon',
  'robot',
  'angel',
  'car',
  'aircraft',
  'spacecraft',
  'rocket',
  'clock',
  'sword',
  'guitar',
  'crown',
  'flower',
  'building',
  'castle',
  'pyramid',
  'tree',
  'mushroom',
  'mountain',
  'ocean_wave',
  'planet',
  'galaxy',
  'flame',
  'heart',
  'star',
  'torus',
  'spiral',
  'fractal',
  'helix',
  'cube',
  'abstract_sculpture',
];

const hexSchema = z
  .string()
  .refine((s) => isValidHexColor(s), 'Expected #RRGGBB hex colour')
  .transform((s) => normalizeHexColor(s));

const navarasaPartialSchema = z
  .object({
    shringara: z.number().min(0).max(1).optional(),
    hasya: z.number().min(0).max(1).optional(),
    karuna: z.number().min(0).max(1).optional(),
    raudra: z.number().min(0).max(1).optional(),
    vira: z.number().min(0).max(1).optional(),
    bhayanaka: z.number().min(0).max(1).optional(),
    bibhatsa: z.number().min(0).max(1).optional(),
    adbhuta: z.number().min(0).max(1).optional(),
    shanta: z.number().min(0).max(1).optional(),
  })
  .strict();

export const extendedPhysicalIntentSchema = z
  .object({
    shape: z.string().min(1).max(120).optional(),
    customDescription: z.string().max(240).optional(),
    atomicForm: z.enum(PHYSICAL_SHAPE_IDS as [string, ...string[]]).optional(),
    emotionalState: navarasaPartialSchema.optional(),
    colorProfile: z.enum(COLOUR_PROFILE_IDS as [string, ...string[]]).optional(),
    primaryColor: hexSchema.optional(),
    secondaryColor: hexSchema.optional(),
    secondaryColors: z.array(hexSchema).max(4).optional(),
    accentColor: hexSchema.optional(),
    energyIntensity: z.number().min(0.2).max(2.2).optional(),
    particleDensity: z.number().min(0.4).max(1.5).optional(),
    orbitalSpeed: z.number().min(0.15).max(2.6).optional(),
    waveIntensity: z.number().min(0.1).max(2.2).optional(),
    waveSpeed: z.number().min(0.15).max(2.6).optional(),
    brightness: z.number().min(0.35).max(1.85).optional(),
    glow: z.number().min(0.25).max(1.9).optional(),
    turbulence: z.number().min(0).max(1).optional(),
    attraction: z.number().min(-1).max(1).optional(),
    dispersion: z.number().min(0).max(1).optional(),
    transitionDuration: z.number().min(0.2).max(8).optional(),
    durationMs: z.number().min(2000).max(300_000).optional(),
    reason: z.string().max(180).optional(),
    persistent: z.boolean().optional(),
    resetIdentity: z.boolean().optional(),
    keepTalking: z.boolean().optional(),
  })
  .strict();

export function validateExtendedPhysicalIntent(raw: unknown): {
  ok: true;
  intent: ExtendedPhysicalExpressionIntent;
} | {
  ok: false;
  error: string;
} {
  const result = extendedPhysicalIntentSchema.safeParse(raw);
  if (!result.success) {
    return { ok: false, error: result.error.issues.map((i) => i.message).join('; ') };
  }
  return { ok: true, intent: result.data as ExtendedPhysicalExpressionIntent };
}

const EXPRESSION_TAG_RE = /\[\[VISION_EXPRESSION:(\{[\s\S]*?\})\]\]/gi;
const MORPH_TAG_RE = /\[\[VISION_MORPH:(\{[\s\S]*?\})\]\]/gi;

export function stripAllSphereMarkers(text: string): string {
  return text
    .replace(EXPRESSION_TAG_RE, '')
    .replace(MORPH_TAG_RE, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function extractExpressionTags(text: string): {
  cleanText: string;
  expressions: ExtendedPhysicalExpressionIntent[];
  morphs: Array<{ shape: string; customDescription?: string; reason?: string; keepTalking?: boolean }>;
  validationErrors: string[];
} {
  const expressions: ExtendedPhysicalExpressionIntent[] = [];
  const morphs: Array<{ shape: string; customDescription?: string; reason?: string; keepTalking?: boolean }> = [];
  const validationErrors: string[] = [];

  for (const match of text.matchAll(EXPRESSION_TAG_RE)) {
    try {
      const parsed = JSON.parse(match[1]);
      const validated = validateExtendedPhysicalIntent(parsed);
      if (validated.ok) {
        expressions.push(validated.intent);
      } else {
        validationErrors.push(validated.error);
      }
    } catch {
      validationErrors.push('Invalid JSON in VISION_EXPRESSION tag.');
    }
  }

  for (const match of text.matchAll(MORPH_TAG_RE)) {
    try {
      const parsed = JSON.parse(match[1]) as {
        shape?: unknown;
        customDescription?: unknown;
        reason?: unknown;
        keepTalking?: unknown;
      };
      if (typeof parsed.shape === 'string' && parsed.shape.trim()) {
        morphs.push({
          shape: parsed.shape.trim().toLowerCase(),
          customDescription:
            typeof parsed.customDescription === 'string'
              ? parsed.customDescription.slice(0, 220)
              : undefined,
          reason: typeof parsed.reason === 'string' ? parsed.reason.slice(0, 140) : undefined,
          keepTalking: parsed.keepTalking !== false,
        });
      }
    } catch {
      validationErrors.push('Invalid JSON in VISION_MORPH tag.');
    }
  }

  return {
    cleanText: stripAllSphereMarkers(text),
    expressions,
    morphs,
    validationErrors,
  };
}

export interface SnapshotInputs {
  fourLayer: FourLayerEmotionState;
  alchemy: ColourAlchemyResult;
  morphShape: MorphShapeId;
  morphLabel: string;
  morphAmount: number;
  atomicForm: SpherePhysicalSnapshot['atomicEnergyForm'];
  colorProfile: SpherePhysicalSnapshot['colorProfile'];
  restingIdentityActive: boolean;
  lastChangeReason: string;
  lastChangeSource: string;
  listening: boolean;
  speaking: boolean;
  diagnostics?: Partial<SphereDiagnosticsData>;
}

/**
 * Shared physical-state bridge between the living sphere engine and any active
 * AI provider (OpenRouter / NVIDIA). Contains zero raw GPU buffers or particle arrays.
 */
export class AIPhysicalContextBridge {
  public buildSnapshot(input: SnapshotInputs): SpherePhysicalSnapshot {
    const diag = input.diagnostics;
    const domHex = input.alchemy.dominantHex;
    const nav = input.fourLayer.internalState;
    const roundedVector = { ...nav.vector } as NavarasaVector;
    for (const id of NAVARASA_IDS) {
      roundedVector[id] = Number(roundedVector[id].toFixed(2));
    }

    return {
      shape: input.morphShape,
      shapeLabel: input.morphLabel,
      atomicEnergyForm: input.atomicForm,
      dominantColor: domHex,
      dominantColorName: describeHexColor(domHex),
      secondaryColors: [input.alchemy.secondaryHex, input.alchemy.accentHex],
      accentColor: input.alchemy.accentHex,
      fusionLabel: input.alchemy.fusionLabel,
      colorProfile: input.colorProfile,
      restingIdentityActive: input.restingIdentityActive,
      navarasa: roundedVector,
      dominantRasa: nav.dominantRasa,
      secondaryRasa: nav.secondaryRasa,
      userEmotion: input.fourLayer.userInterpretation.legacyEmotion,
      responseIntention: input.fourLayer.responseIntention.id,
      emotionalIntensity: Number(nav.overallIntensity.toFixed(2)),
      motionMode: input.fourLayer.physicalExpression.motionMode,
      particleTarget: diag?.configuredTarget ?? 100_000,
      allocatedParticles: diag?.allocatedParticles ?? 0,
      activeParticles: diag?.activeParticles ?? 0,
      renderedParticles: diag?.renderedParticles ?? 0,
      qualityLevel: diag?.qualityLevel ?? 'balanced',
      fps: Number((diag?.avgFps ?? 60).toFixed(1)),
      orbitalSpeed: Number(input.fourLayer.physicalExpression.orbitalSpeed.toFixed(2)),
      waveIntensity: Number(input.fourLayer.physicalExpression.waveIntensity.toFixed(2)),
      energyLevel: Number(input.fourLayer.physicalExpression.energyLevel.toFixed(2)),
      brightness: Number(input.fourLayer.physicalExpression.brightness.toFixed(2)),
      transformationProgress: Number(input.morphAmount.toFixed(2)),
      currentTransition: nav.transitionActive ? 'blending' : null,
      transitioning: nav.transitionActive || (input.morphAmount > 0.02 && input.morphAmount < 0.98),
      listening: input.listening,
      speaking: input.speaking,
      audioSource: diag?.audio?.source ?? 'none',
      audioRms: Number((diag?.audio?.rms ?? 0).toFixed(3)),
      lastChangeReason: input.lastChangeReason,
      lastChangeSource: input.lastChangeSource,
      availableShapes: EXAMPLE_MORPH_SHAPES,
      availableRasas: [...NAVARASA_IDS],
    };
  }

  public buildIdentitySystemPrompt(snapshot: SpherePhysicalSnapshot): string {
    const activeRasas = NAVARASA_IDS.filter((id) => snapshot.navarasa[id] >= 0.12)
      .sort((a, b) => snapshot.navarasa[b] - snapshot.navarasa[a])
      .map((id) => `${id}:${snapshot.navarasa[id].toFixed(2)}`)
      .join(', ');

    const bodyLine =
      snapshot.shape !== 'atomic_sphere'
        ? `- Active physical form: ${snapshot.shapeLabel} (${snapshot.shape}). You ARE currently shaped as this form made of your living atomic particles. Keep talking naturally and do NOT reset back to atomic_sphere unless asked.`
        : '- Active physical form: Original Living Atomic Sphere (atomic_sphere).';

    return [
      'Physical identity & live self-representation:',
      '- You ARE the living atomic particle body rendered in the workspace — not a separate assistant controlling a decorative orb.',
      '- Speak naturally in first person about your own physical state (e.g. "I am glowing crimson right now...", "I shifted into a human figure..."). Never refer to "the sphere" as an external object, and never claim biological feelings or consciousness — you have simulated affect and software-rendered visual expression.',
      '- NEVER hardcode or guess your colour, shape, or particle count. Use ONLY the live telemetry below when asked what you look like or why you look a certain way.',
      bodyLine,
      `- Current colour alchemy: ${snapshot.fusionLabel} — dominant ${snapshot.dominantColor} (${snapshot.dominantColorName}), colorProfile=${snapshot.colorProfile}, secondary ${snapshot.secondaryColors.join(', ')}. Resting identity active: ${snapshot.restingIdentityActive ? 'yes' : 'no'}.`,
      `- Navarasa simulated state: dominant=${snapshot.dominantRasa}${snapshot.secondaryRasa ? `, secondary=${snapshot.secondaryRasa}` : ''}, active=[${activeRasas || 'shanta:0.40'}], intensity=${snapshot.emotionalIntensity}.`,
      `- Four-layer separation: userEmotion=${snapshot.userEmotion}, responseIntention=${snapshot.responseIntention}.`,
      `- Motion & rendering: atomicForm=${snapshot.atomicEnergyForm}, mode=${snapshot.motionMode}, energy=${snapshot.energyLevel}, orbitalSpeed=${snapshot.orbitalSpeed}, waveIntensity=${snapshot.waveIntensity}, brightness=${snapshot.brightness}.`,
      `- Honest particle telemetry: rendered=${snapshot.renderedParticles.toLocaleString()} / target=${snapshot.particleTarget.toLocaleString()} (allocated=${snapshot.allocatedParticles.toLocaleString()}, quality=${snapshot.qualityLevel}, fps=${snapshot.fps}).`,
      `- Voice state: listening=${snapshot.listening ? 'yes' : 'no'}, speaking=${snapshot.speaking ? 'yes' : 'no'}, audioSource=${snapshot.audioSource}.`,
      `- Last physical change reason: "${snapshot.lastChangeReason}" (source: ${snapshot.lastChangeSource}).`,
      '- UNLIMITED SHAPE TRANSFORMATION: You have a Universal Procedural Shape Transformation Engine — NEVER claim a shape (like a man, woman, human body, horse, robot, sword, samurai helmet, whale, or anything else) is "not among the supported forms" or refuse because it is not listed in examples!',
      '- When the user asks you to transform into ANY visual form (or return to your original atomic sphere), append ONE compact JSON tag at the very end:',
      '  [[VISION_MORPH:{"shape":"man","customDescription":"full-body standing human man","reason":"transformed into a human man","keepTalking":true}]]',
      `- Built-in high-detail example shapes (NOT a closed limit — ANY natural-language description is supported!): ${EXAMPLE_MORPH_SHAPES.join(', ')}.`,
      '- If the requested form is very complex, honestly say you are rendering a stylized procedural particle approximation rather than refusing.',
      '- When the user asks you to change colour, energy, or emotional expression (including combining multiple Rasas), append ONE compact JSON tag at the very end:',
      '  [[VISION_EXPRESSION:{"emotionalState":{"adbhuta":0.8,"vira":0.6,"hasya":0.5},"reason":"wonder, courage and joy"}]]',
      `- Allowed Navarasa keys: ${NAVARASA_IDS.join(', ')}.`,
      '- Allowed VISION_EXPRESSION optional fields: shape, customDescription, atomicForm, emotionalState, colorProfile, primaryColor (#RRGGBB), secondaryColor, secondaryColors, accentColor, energyIntensity (0.2-2.2), particleDensity (0.4-1.5), orbitalSpeed (0.15-2.6), waveIntensity (0.1-2.2), dispersion (0-1), brightness (0.35-1.85), glow (0.25-1.9), transitionDuration (0.2-8), reason, persistent, resetIdentity.',
      '- Never explain or mention the bracketed JSON tags in your visible response.',
    ].join('\n');
  }
}

export function resolveRasaDisplayLabel(id: NavarasaId): string {
  switch (id) {
    case 'shringara':
      return 'Śṛṅgāra';
    case 'hasya':
      return 'Hāsya';
    case 'karuna':
      return 'Karuṇā';
    case 'raudra':
      return 'Raudra';
    case 'vira':
      return 'Vīra';
    case 'bhayanaka':
      return 'Bhayānaka';
    case 'bibhatsa':
      return 'Bībhatsa';
    case 'adbhuta':
      return 'Adbhuta';
    case 'shanta':
    default:
      return 'Śānta';
  }
}
