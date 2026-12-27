import type {
  CognitiveActivityId,
  OperationalState,
  PhysicalShapeId,
  VoiceSessionState,
} from '../types/vision';

export interface CognitivePhysicalModifier {
  id: CognitiveActivityId;
  label: string;
  preferredShape: PhysicalShapeId;
  shapeInfluence: number; // 0..0.75 how strongly activity steers form when no explicit override
  inwardPull: number;
  brightnessMult: number;
  glowMult: number;
  velocityMult: number;
  orbitalSpeedMult: number;
  orbitalTiltVariance: number;
  waveIntensityMult: number;
  waveSpeedMult: number;
  dispersionAdd: number;
  stabilityBias: number;
  pulseRate: number;
}

export const COGNITIVE_ACTIVITY_MODIFIERS: Record<CognitiveActivityId, CognitivePhysicalModifier> = {
  idle: {
    id: 'idle',
    label: 'Idle',
    preferredShape: 'atomic_core',
    shapeInfluence: 0.25,
    inwardPull: 0,
    brightnessMult: 1.0,
    glowMult: 1.0,
    velocityMult: 1.0,
    orbitalSpeedMult: 1.0,
    orbitalTiltVariance: 0,
    waveIntensityMult: 1.0,
    waveSpeedMult: 1.0,
    dispersionAdd: 0,
    stabilityBias: 0.05,
    pulseRate: 0.65,
  },
  listening: {
    id: 'listening',
    label: 'Listening',
    preferredShape: 'atomic_core',
    shapeInfluence: 0.35,
    inwardPull: 0.18,
    brightnessMult: 1.18,
    glowMult: 1.15,
    velocityMult: 1.08,
    orbitalSpeedMult: 1.06,
    orbitalTiltVariance: 0.04,
    waveIntensityMult: 1.24,
    waveSpeedMult: 1.1,
    dispersionAdd: 0,
    stabilityBias: 0.18,
    pulseRate: 1.15,
  },
  analyzing: {
    id: 'analyzing',
    label: 'Analyzing',
    preferredShape: 'condensed',
    shapeInfluence: 0.5,
    inwardPull: 0.1,
    brightnessMult: 1.16,
    glowMult: 1.14,
    velocityMult: 1.22,
    orbitalSpeedMult: 1.38,
    orbitalTiltVariance: 0.06,
    waveIntensityMult: 0.92,
    waveSpeedMult: 1.28,
    dispersionAdd: 0,
    stabilityBias: 0.2,
    pulseRate: 1.85,
  },
  reasoning: {
    id: 'reasoning',
    label: 'Reasoning',
    preferredShape: 'vortex',
    shapeInfluence: 0.52,
    inwardPull: 0.08,
    brightnessMult: 1.22,
    glowMult: 1.2,
    velocityMult: 1.34,
    orbitalSpeedMult: 1.5,
    orbitalTiltVariance: 0.28,
    waveIntensityMult: 1.16,
    waveSpeedMult: 1.4,
    dispersionAdd: 0.06,
    stabilityBias: 0.08,
    pulseRate: 2.15,
  },
  exploring: {
    id: 'exploring',
    label: 'Exploring',
    preferredShape: 'exploratory',
    shapeInfluence: 0.55,
    inwardPull: 0,
    brightnessMult: 1.18,
    glowMult: 1.16,
    velocityMult: 1.24,
    orbitalSpeedMult: 1.28,
    orbitalTiltVariance: 0.48,
    waveIntensityMult: 1.26,
    waveSpeedMult: 1.22,
    dispersionAdd: 0.07,
    stabilityBias: -0.08,
    pulseRate: 1.55,
  },
  creating: {
    id: 'creating',
    label: 'Creating',
    preferredShape: 'radiant',
    shapeInfluence: 0.52,
    inwardPull: 0,
    brightnessMult: 1.28,
    glowMult: 1.28,
    velocityMult: 1.36,
    orbitalSpeedMult: 1.35,
    orbitalTiltVariance: 0.34,
    waveIntensityMult: 1.38,
    waveSpeedMult: 1.32,
    dispersionAdd: 0.04,
    stabilityBias: -0.04,
    pulseRate: 1.7,
  },
  speaking: {
    id: 'speaking',
    label: 'Speaking',
    preferredShape: 'radiant',
    shapeInfluence: 0.22,
    inwardPull: 0,
    brightnessMult: 1.16,
    glowMult: 1.18,
    velocityMult: 1.12,
    orbitalSpeedMult: 1.12,
    orbitalTiltVariance: 0.12,
    waveIntensityMult: 1.22,
    waveSpeedMult: 1.15,
    dispersionAdd: 0,
    stabilityBias: 0.08,
    pulseRate: 1.4,
  },
  recovering: {
    id: 'recovering',
    label: 'Recovering',
    preferredShape: 'reconstruction',
    shapeInfluence: 0.58,
    inwardPull: 0.14,
    brightnessMult: 1.12,
    glowMult: 1.1,
    velocityMult: 1.18,
    orbitalSpeedMult: 1.25,
    orbitalTiltVariance: 0.1,
    waveIntensityMult: 1.0,
    waveSpeedMult: 1.1,
    dispersionAdd: 0,
    stabilityBias: 0.22,
    pulseRate: 1.25,
  },
  resting: {
    id: 'resting',
    label: 'Resting',
    preferredShape: 'dispersed',
    shapeInfluence: 0.55,
    inwardPull: 0,
    brightnessMult: 0.42,
    glowMult: 0.45,
    velocityMult: 0.26,
    orbitalSpeedMult: 0.28,
    orbitalTiltVariance: 0.08,
    waveIntensityMult: 0.25,
    waveSpeedMult: 0.35,
    dispersionAdd: 0.38,
    stabilityBias: -0.1,
    pulseRate: 0.28,
  },
};

export function resolveCognitiveActivity(
  operationalState: OperationalState,
  voiceSessionState: VoiceSessionState = 'idle',
  explicitActivity?: CognitiveActivityId,
): CognitiveActivityId {
  if (explicitActivity && explicitActivity in COGNITIVE_ACTIVITY_MODIFIERS) {
    return explicitActivity;
  }
  if (operationalState === 'sleep') return 'resting';
  if (voiceSessionState === 'interrupted') return 'recovering';
  if (voiceSessionState === 'wake_detected') return 'listening';
  if (voiceSessionState === 'listening' || operationalState === 'listening' || operationalState === 'audio_received') {
    return 'listening';
  }
  if (voiceSessionState === 'processing' || operationalState === 'thinking') {
    return 'reasoning';
  }
  if (voiceSessionState === 'speaking' || operationalState === 'speaking') {
    return 'speaking';
  }
  return 'idle';
}
