import type {
  ColourProfileId,
  EmotionId,
  OperationalState,
  PhysicalShapeId,
  VoiceSessionState,
} from '../../types/vision';
import type { MorphShapeId, MotionProfileId } from '../morphology/types';

export type NavarasaId =
  | 'shringara'
  | 'hasya'
  | 'karuna'
  | 'raudra'
  | 'vira'
  | 'bhayanaka'
  | 'bibhatsa'
  | 'adbhuta'
  | 'shanta';

/** Core 9-dimensional Navarasa vector (each intensity 0..1). */
export interface NavarasaVector {
  shringara: number;
  hasya: number;
  karuna: number;
  raudra: number;
  vira: number;
  bhayanaka: number;
  bibhatsa: number;
  adbhuta: number;
  shanta: number;
}

export interface RasaChannelState {
  id: NavarasaId;
  intensity: number; // 0..1 current smoothed intensity
  targetIntensity: number; // 0..1 desired intensity
  confidence: number; // 0..1 confidence of inference/input
  persistence: number; // 0..1 resistance to decay
  decayRate: number; // per-second decay factor toward rest
  context: string;
  colourContribution: number; // 0..1 normalized weight in colour alchemy
  movementContribution: number; // 0..1 normalized weight in motion expression
  updatedAt: number;
}

export interface NavarasaState {
  vector: NavarasaVector;
  channels: Record<NavarasaId, RasaChannelState>;
  dominantRasa: NavarasaId;
  secondaryRasa: NavarasaId | null;
  activeRasas: Array<{ id: NavarasaId; weight: number; intensity: number }>;
  overallIntensity: number; // 0..1
  confidence: number; // 0..1
  timestamp: number;
  transitionActive: boolean;
  source: 'default' | 'user' | 'ai' | 'inference' | 'manual' | 'system';
  context: string;
}

export type ResponseIntentionId =
  | 'calm_grounding'
  | 'compassionate_presence'
  | 'curious_exploration'
  | 'energetic_encouragement'
  | 'analytical_clarity'
  | 'playful_warmth'
  | 'courageous_resolve'
  | 'awe_wonder'
  | 'restorative_peace'
  | 'protective_focus';

/**
 * Four strictly independent emotional layers so user distress (e.g. sadness)
 * never forces VISION to become distressed; VISION can respond with compassion + calm.
 */
export interface FourLayerEmotionState {
  /** 1. What the system infers about the user's emotional tone */
  userInterpretation: {
    legacyEmotion: EmotionId;
    navarasa: NavarasaVector;
    dominantRasa: NavarasaId;
    confidence: number;
    context: string;
    source: 'text' | 'voice' | 'combined' | 'none';
  };
  /** 2. VISION's conversational posture / response intention */
  responseIntention: {
    id: ResponseIntentionId;
    label: string;
    rationale: string;
    targetRasas: Partial<NavarasaVector>;
  };
  /** 3. VISION's simulated internal emotional state (software affect, not consciousness) */
  internalState: NavarasaState;
  /** 4. VISION's outward physical expression targets */
  physicalExpression: {
    motionMode: MotionMode;
    energyLevel: number; // 0..2
    orbitalSpeed: number; // 0.15..2.5
    waveIntensity: number; // 0.1..2.0
    waveSpeed: number; // 0.2..2.4
    radialScale: number; // 0.65..1.55
    turbulence: number; // 0..1
    attraction: number; // -1 (repel) .. +1 (attract)
    stability: number; // 0.1..1.0
    particleDensity: number; // 0.5..1.4
    brightness: number; // 0.4..1.75
    glow: number; // 0.3..1.75
  };
}

export interface OKLCH {
  l: number; // 0..1 perceptual lightness
  c: number; // 0..0.4 chroma
  h: number; // 0..360 hue degrees
}

export interface RGBFloat {
  r: number; // 0..1 sRGB
  g: number; // 0..1 sRGB
  b: number; // 0..1 sRGB
}

export interface NavarasaDefinition {
  id: NavarasaId;
  sanskritName: string;
  englishName: string;
  traditionalAssociation: string;
  culturalNote: string;
  /** Multi-stop artistic palette in hex (primary, secondary, accent, highlight, deep) */
  palette: {
    primary: string;
    secondary: string;
    accent: string;
    highlight: string;
    deep: string;
  };
  /** Physical expression baseline */
  motion: {
    mode: MotionMode;
    orbitalSpeed: number;
    waveIntensity: number;
    waveSpeed: number;
    radialScale: number;
    turbulence: number;
    attraction: number; // -1 repel .. +1 attract
    stability: number;
    energy: number;
    brightness: number;
    glow: number;
    decayRate: number;
  };
  /** Natural-language keywords for contextual inference */
  keywords: string[];
  aliases: string[];
}

export interface ColourAlchemyResult {
  dominantHex: string;
  secondaryHex: string;
  accentHex: string;
  highlightHex: string;
  deepHex: string;
  coreHex: string;
  orbitalHex: string;
  waveHex: string;
  disintegrationHex: string;
  dominantOklch: OKLCH;
  secondaryOklch: OKLCH;
  accentOklch: OKLCH;
  saturation: number; // 0..1.6
  lightness: number; // 0..1
  temperature: number; // -1 (cool) .. +1 (warm)
  colourIntensity: number; // 0..1.5
  brightness: number; // 0.3..1.8
  transitionSpeed: number; // 0.5..6
  /** Distribution shares for particle regions (sum = 1) */
  regionWeights: {
    dominant: number;
    secondary: number;
    accent: number;
    highlight: number;
  };
  /** Label summarizing the fusion (e.g. "Adbhuta + Vīra + Hāsya") */
  fusionLabel: string;
  /** Per-colour stops for multi-Rasa simultaneous rendering (up to 4) */
  multiStops: Array<{
    rasa: NavarasaId | 'identity' | 'custom';
    hex: string;
    rgb: RGBFloat;
    weight: number;
  }>;
  iridescence: number; // 0..1
  waveColourShift: number; // 0..1
}

export type ParticleQualityLevel =
  | 'performance'
  | 'balanced'
  | 'medium'
  | 'high'
  | 'ultra'
  | 'adaptive';

export type MotionMode =
  | 'balanced_orbital'
  | 'graceful_flow'
  | 'playful_pulse'
  | 'gentle_wave'
  | 'intense_surge'
  | 'heroic_radiance'
  | 'cautious_contraction'
  | 'repelling_drift'
  | 'exploratory_expansion'
  | 'serene_breathing'
  | 'vortex_focus'
  | 'morph_living';

export interface ParticleBudgetTierSpec {
  id: Exclude<ParticleQualityLevel, 'adaptive'>;
  label: string;
  targetParticles: number;
  description: string;
  vramEstimateMb: number;
}

export interface SphereDiagnosticsData {
  configuredTarget: number;
  allocatedParticles: number;
  activeParticles: number;
  renderedParticles: number;
  drawRangeCount: number;
  avgFps: number;
  instantFps: number;
  frameTimeMs: number;
  estimatedGpuMemoryBytes: number;
  vramBudgetBytes: number;
  vramUtilization: number;
  qualityLevel: ParticleQualityLevel;
  effectiveQualityTier: Exclude<ParticleQualityLevel, 'adaptive'>;
  adaptiveEnabled: boolean;
  backend: 'WebGL2' | 'WebGPU';
  rendererString: string;
  isSoftwareGl: boolean;
  contextLost: boolean;
  contextRecoveries: number;
  activeMorphShape: MorphShapeId;
  activeMorphLabel: string;
  morphAmount: number;
  activeAtomicShape: PhysicalShapeId;
  motionMode: MotionMode;
  colourAlchemy: {
    dominantHex: string;
    secondaryHex: string;
    accentHex: string;
    fusionLabel: string;
    temperature: number;
  };
  audio: {
    source: 'none' | 'mic' | 'output';
    micActive: boolean;
    outputActive: boolean;
    workletActive: boolean;
    rms: number;
    peak: number;
    low: number;
    mid: number;
    high: number;
    voiceActive: boolean;
  };
  navarasa: NavarasaVector;
  dominantRasa: NavarasaId;
  secondaryRasa: NavarasaId | null;
  lastTransformMs: number;
  timestamp: number;
}

/**
 * Concise, typed physical state snapshot shared with the active AI provider.
 * Contains zero raw GPU buffers or particle arrays.
 */
export interface SpherePhysicalSnapshot {
  shape: MorphShapeId;
  shapeLabel: string;
  atomicEnergyForm: PhysicalShapeId;
  dominantColor: string;
  dominantColorName: string;
  secondaryColors: string[];
  accentColor: string;
  fusionLabel: string;
  colorProfile: ColourProfileId;
  restingIdentityActive: boolean;
  navarasa: NavarasaVector;
  dominantRasa: NavarasaId;
  secondaryRasa: NavarasaId | null;
  userEmotion: EmotionId;
  responseIntention: ResponseIntentionId;
  emotionalIntensity: number;
  motionMode: MotionMode;
  particleTarget: number;
  allocatedParticles: number;
  activeParticles: number;
  renderedParticles: number;
  qualityLevel: ParticleQualityLevel;
  fps: number;
  orbitalSpeed: number;
  waveIntensity: number;
  energyLevel: number;
  brightness: number;
  transformationProgress: number;
  currentTransition: string | null;
  transitioning: boolean;
  listening: boolean;
  speaking: boolean;
  audioSource: 'none' | 'mic' | 'output';
  audioRms: number;
  lastChangeReason: string;
  lastChangeSource: string;
  availableShapes: string[];
  availableRasas: NavarasaId[];
}

export interface ExtendedPhysicalExpressionIntent {
  shape?: string;
  atomicForm?: PhysicalShapeId;
  emotionalState?: Partial<NavarasaVector>;
  colorProfile?: ColourProfileId;
  primaryColor?: string;
  secondaryColors?: string[];
  secondaryColor?: string;
  accentColor?: string;
  energyIntensity?: number;
  particleDensity?: number;
  orbitalSpeed?: number;
  waveIntensity?: number;
  waveSpeed?: number;
  brightness?: number;
  glow?: number;
  turbulence?: number;
  attraction?: number;
  dispersion?: number;
  transitionDuration?: number;
  durationMs?: number;
  reason?: string;
  persistent?: boolean;
  resetIdentity?: boolean;
  keepTalking?: boolean;
}

export interface PhysicalExecutionResult {
  executed: boolean;
  appliedFields: string[];
  shape: MorphShapeId;
  shapeLabel: string;
  dominantColor: string;
  secondaryColors: string[];
  fusionLabel: string;
  dominantRasa: NavarasaId;
  error?: string;
  durationMs: number;
  motionProfile?: MotionProfileId;
  operationalState?: OperationalState;
  voiceSessionState?: VoiceSessionState;
}
