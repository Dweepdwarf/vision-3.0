import type { PhysicalShapeId } from '../../types/vision';
import type { MorphShapeId } from '../morphology/types';
import type {
  ColourAlchemyResult,
  FourLayerEmotionState,
  ParticleQualityLevel,
  SphereDiagnosticsData,
} from './types';

export interface DiagnosticsBuildInput {
  configuredTarget: number;
  allocatedParticles: number;
  activeParticles: number;
  renderedParticles: number;
  avgFps: number;
  instantFps: number;
  frameTimeMs: number;
  estimatedGpuMemoryBytes: number;
  vramBudgetBytes: number;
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
  fourLayer: FourLayerEmotionState;
  alchemy: ColourAlchemyResult;
  audio: SphereDiagnosticsData['audio'];
  lastTransformMs: number;
}

/** Builds honest, zero-fabrication runtime diagnostics for HUD and Diagnostics Lab. */
export function buildSphereDiagnostics(input: DiagnosticsBuildInput): SphereDiagnosticsData {
  const safeBudget = Math.max(1, input.vramBudgetBytes);
  return {
    configuredTarget: Math.max(0, Math.floor(input.configuredTarget)),
    allocatedParticles: Math.max(0, Math.floor(input.allocatedParticles)),
    activeParticles: Math.max(0, Math.floor(input.activeParticles)),
    renderedParticles: Math.max(0, Math.floor(input.renderedParticles)),
    drawRangeCount: Math.max(0, Math.floor(input.renderedParticles)),
    avgFps: Number(Math.max(0, input.avgFps).toFixed(1)),
    instantFps: Number(Math.max(0, input.instantFps).toFixed(1)),
    frameTimeMs: Number(Math.max(0, input.frameTimeMs).toFixed(2)),
    estimatedGpuMemoryBytes: Math.max(0, Math.floor(input.estimatedGpuMemoryBytes)),
    vramBudgetBytes: safeBudget,
    vramUtilization: Number(Math.min(1, input.estimatedGpuMemoryBytes / safeBudget).toFixed(3)),
    qualityLevel: input.qualityLevel,
    effectiveQualityTier: input.effectiveQualityTier,
    adaptiveEnabled: input.adaptiveEnabled,
    backend: input.backend,
    rendererString: input.rendererString,
    isSoftwareGl: input.isSoftwareGl,
    contextLost: input.contextLost,
    contextRecoveries: input.contextRecoveries,
    activeMorphShape: input.activeMorphShape,
    activeMorphLabel: input.activeMorphLabel,
    morphAmount: Number(input.morphAmount.toFixed(3)),
    activeAtomicShape: input.activeAtomicShape,
    motionMode: input.fourLayer.physicalExpression.motionMode,
    colourAlchemy: {
      dominantHex: input.alchemy.dominantHex,
      secondaryHex: input.alchemy.secondaryHex,
      accentHex: input.alchemy.accentHex,
      fusionLabel: input.alchemy.fusionLabel,
      temperature: Number(input.alchemy.temperature.toFixed(2)),
    },
    audio: input.audio,
    navarasa: { ...input.fourLayer.internalState.vector },
    dominantRasa: input.fourLayer.internalState.dominantRasa,
    secondaryRasa: input.fourLayer.internalState.secondaryRasa,
    lastTransformMs: Number(input.lastTransformMs.toFixed(2)),
    timestamp: Date.now(),
  };
}
