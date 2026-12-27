import type { EmotionId } from '../../types/vision';

export type MorphShapeCategory =
  | 'atomic'
  | 'animal'
  | 'object'
  | 'nature'
  | 'abstract'
  | 'humanoid'
  | 'custom';

/**
 * Known built-in high-detail procedural shape IDs.
 * NOTE: Transformations are NOT restricted to this union — any natural-language
 * string can be routed into the universal ShapeGenerationEngine via `custom`
 * (or `(string & {})` where API inputs accept open-ended descriptions).
 */
export type BuiltinMorphShapeId =
  | 'atomic_sphere'
  | 'man'
  | 'woman'
  | 'human'
  | 'face'
  | 'silhouette'
  | 'panda'
  | 'tiger'
  | 'lion'
  | 'wolf'
  | 'horse'
  | 'whale'
  | 'shark'
  | 'dolphin'
  | 'eagle'
  | 'owl'
  | 'phoenix'
  | 'butterfly'
  | 'elephant'
  | 'cat'
  | 'dog'
  | 'dragon'
  | 'robot'
  | 'angel'
  | 'car'
  | 'aircraft'
  | 'spacecraft'
  | 'rocket'
  | 'clock'
  | 'sword'
  | 'guitar'
  | 'crown'
  | 'flower'
  | 'building'
  | 'castle'
  | 'pyramid'
  | 'tree'
  | 'mushroom'
  | 'mountain'
  | 'ocean_wave'
  | 'planet'
  | 'galaxy'
  | 'flame'
  | 'heart'
  | 'star'
  | 'torus'
  | 'spiral'
  | 'fractal'
  | 'helix'
  | 'cube'
  | 'abstract_sculpture'
  | 'custom';

export type MorphShapeId = BuiltinMorphShapeId;

export interface ShapeBoundingBox {
  min: [number, number, number];
  max: [number, number, number];
  center: [number, number, number];
  size: [number, number, number];
  radius: number;
}

/**
 * Numeric semantic part IDs passed directly to GPU vertex/fragment shaders
 * so ears, eyes, mouth, wings, petals, spiral arms, arms, and rings animate cleanly.
 */
export const PART_ID = {
  body: 0,
  head: 1,
  ear_left: 2,
  ear_right: 3,
  eye_left: 4,
  eye_right: 5,
  eye_patch_left: 6,
  eye_patch_right: 7,
  nose: 8,
  mouth: 9,
  limb: 10,
  tail: 11,
  wing_left: 12,
  wing_right: 13,
  petal: 14,
  ring: 15,
  spiral_arm: 16,
  halo: 17,
  dark_marking: 18,
  wheel: 19,
  flame: 20,
  upper_body: 21,
  arm_left: 22,
  arm_right: 23,
} as const;

export type SemanticPartId = (typeof PART_ID)[keyof typeof PART_ID];

export type MotionProfileId =
  | 'atomic'
  | 'humanoid'
  | 'panda'
  | 'quadruped'
  | 'aquatic'
  | 'butterfly'
  | 'bird'
  | 'dragon'
  | 'planet'
  | 'flower'
  | 'galaxy'
  | 'flame'
  | 'vehicle'
  | 'abstract'
  | 'face';

export interface ShapeDescriptor {
  id: MorphShapeId;
  label: string;
  category: MorphShapeCategory;
  motionProfile: MotionProfileId;
  description: string;
  hasAnatomicalColors: boolean;
  hasFaceFeatures: boolean;
  hasWings: boolean;
  supportsExternalAssetFallback?: boolean;
}

export interface GeometryPrimitive {
  kind:
    | 'ellipsoid'
    | 'sphere'
    | 'capsule'
    | 'cylinder'
    | 'cone'
    | 'torus'
    | 'wing'
    | 'petal'
    | 'ring'
    | 'spiral_arm'
    | 'arc'
    | 'box'
    | 'flame_lobe'
    | 'mountain_peak';
  partId: SemanticPartId;
  weight: number; // relative particle density weight
  center: [number, number, number];
  scale: [number, number, number];
  rotation?: [number, number, number];
  color: [number, number, number]; // linear-ish sRGB 0..1
  colorBlend: number; // 0 = VISION tint, 1 = anatomical colour
  sizeScale: number;
  paramA?: number;
  paramB?: number;
  paramC?: number;
}

export interface ProceduralMeshData {
  shapeId: MorphShapeId;
  label: string;
  category: MorphShapeCategory;
  motionProfile: MotionProfileId;
  primitives: GeometryPrimitive[];
  boundsRadius: number;
  boundingBox?: ShapeBoundingBox;
  headCenter: [number, number, number];
  source: 'procedural' | 'mesh_surface' | 'image_cloud' | 'external_asset' | 'fallback';
  note?: string;
}

/**
 * Compact typed-array particle target cloud.
 * Zero per-particle JS objects — safe for hundreds of thousands of vertices.
 */
export interface ParticleTargetCloud {
  shapeId: MorphShapeId;
  label: string;
  category: MorphShapeCategory;
  motionProfile: MotionProfileId;
  particleCount: number;
  positions: Float32Array; // count * 3
  normals: Float32Array; // count * 3
  colors: Float32Array; // count * 3
  colorBlend: Float32Array; // count
  partIds: Float32Array; // count
  sizes: Float32Array; // count
  headCenter: [number, number, number];
  boundsRadius: number;
  boundingBox: ShapeBoundingBox;
  generationMs: number;
  memoryBytes: number;
  source: 'procedural' | 'mesh_surface' | 'image_cloud' | 'external_asset' | 'fallback';
  note?: string;
}

export interface ShapeIntent {
  detected: boolean;
  shapeId: MorphShapeId;
  rawPhrase: string;
  label: string;
  action?: 'transform' | 'restore_original' | 'flap' | 'animate' | 'query';
  keepTalking: boolean;
  confidence: number;
  customDescription?: string;
  fallbackReason?: string;
}

export interface ProceduralMotionFrame {
  time: number;
  breathPhase: number;
  headYaw: number;
  headPitch: number;
  headRoll: number;
  eyeBlink: number; // 0=open, 1=closed
  mouthOpen: number; // 0=closed, 1=wide open
  wingFlap: number; // -1..1
  petalOpen: number; // 0..1
  bodyBob: number;
  bodyBounce: number;
  earTwitch: number;
  gestureArm: number; // subtle speaking arm/shoulder emphasis for humanoids
  spiralSpin: number;
  planetSpin: number;
  flameFlicker: number;
  energyPulse: number;
}

export interface SpeechMotionDelta {
  mouthOpen: number; // 0..1 synced strictly to real audio
  headNod: number; // impulse from speech onset / mid band
  bodyBeat: number; // subtle bounce from low band
  wingBoost: number; // faster expressive motion while speaking
  glowPulse: number; // luminosity pulse while speaking
  speaking: boolean;
}

export interface ParticleUniverseMetrics {
  universeCapacity: number;
  allocatedCapacity: number;
  residentGpuParticles: number;
  activeSimulatedParticles: number;
  renderedThisFrame: number;
  totalChunks: number;
  residentChunks: number;
  chunkSize: number;
  estimatedGpuMemoryBytes: number;
  backend: 'WebGPU' | 'WebGL2';
  qualityTier: 'eco' | 'balanced' | 'high' | 'ultra' | 'adaptive';
  fps: number;
  lastTransformMs: number;
}

export interface TransformationHistoryEntry {
  id: string;
  timestamp: string;
  fromShape: MorphShapeId;
  toShape: MorphShapeId;
  label: string;
  source: 'user' | 'voice' | 'ai' | 'system';
  reason: string;
  durationMs: number;
  keepTalking: boolean;
  emotionAtTime: EmotionId;
}
