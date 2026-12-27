export type CinematicQualityMode = 'LOW' | 'MEDIUM' | 'HIGH' | 'CINEMATIC';

export type ParticlePopulationId =
  | 'dust'
  | 'fragment'
  | 'energy'
  | 'trail'
  | 'wisp'
  | 'cloud'
  | 'background';

export const POPULATION_CODE: Record<ParticlePopulationId, number> = {
  dust: 0,
  fragment: 1,
  energy: 2,
  trail: 3,
  wisp: 4,
  cloud: 5,
  background: 6,
};

export type DepthLayerId = 'foreground' | 'midground' | 'background';

export const DEPTH_LAYER_CODE: Record<DepthLayerId, number> = {
  foreground: 0,
  midground: 1,
  background: 2,
};

export interface CinematicQualitySpec {
  id: CinematicQualityMode;
  label: string;
  atmosphereCount: number;
  softwareAtmosphereCount: number;
  trailParticles: number;
  trailSegments: number;
  turbulenceOctaves: 1 | 2 | 3;
  vortexCount: number;
  densityScale: number;
  resolutionScale: number;
  enableForegroundDust: boolean;
  enableVolumetricClouds: boolean;
  enableTrails: boolean;
}

export const CINEMATIC_QUALITY_SPECS: Record<CinematicQualityMode, CinematicQualitySpec> = {
  LOW: {
    id: 'LOW',
    label: 'Low',
    atmosphereCount: 900,
    softwareAtmosphereCount: 550,
    trailParticles: 24,
    trailSegments: 4,
    turbulenceOctaves: 1,
    vortexCount: 1,
    densityScale: 0.65,
    resolutionScale: 1.0,
    enableForegroundDust: false,
    enableVolumetricClouds: true,
    enableTrails: false,
  },
  MEDIUM: {
    id: 'MEDIUM',
    label: 'Medium',
    atmosphereCount: 2200,
    softwareAtmosphereCount: 950,
    trailParticles: 48,
    trailSegments: 6,
    turbulenceOctaves: 2,
    vortexCount: 2,
    densityScale: 0.85,
    resolutionScale: 1.0,
    enableForegroundDust: true,
    enableVolumetricClouds: true,
    enableTrails: true,
  },
  HIGH: {
    id: 'HIGH',
    label: 'High',
    atmosphereCount: 4200,
    softwareAtmosphereCount: 1350,
    trailParticles: 76,
    trailSegments: 8,
    turbulenceOctaves: 3,
    vortexCount: 3,
    densityScale: 1.0,
    resolutionScale: 1.0,
    enableForegroundDust: true,
    enableVolumetricClouds: true,
    enableTrails: true,
  },
  CINEMATIC: {
    id: 'CINEMATIC',
    label: 'Cinematic',
    atmosphereCount: 6800,
    softwareAtmosphereCount: 1650,
    trailParticles: 112,
    trailSegments: 10,
    turbulenceOctaves: 3,
    vortexCount: 4,
    densityScale: 1.18,
    resolutionScale: 1.0,
    enableForegroundDust: true,
    enableVolumetricClouds: true,
    enableTrails: true,
  },
};

export interface VortexFieldSpec {
  x: number;
  y: number;
  z: number;
  axisX: number;
  axisY: number;
  axisZ: number;
  radius: number;
  strength: number; // positive = CCW swirl, negative = CW
  inwardPull: number; // radial pull toward vortex core (- = expand, + = contract)
  speed: number;
  phase: number;
}

export interface WindFieldSpec {
  dirX: number;
  dirY: number;
  dirZ: number;
  baseStrength: number;
  gustStrength: number;
  gustFrequency: number;
  spatialScale: number;
}

export interface PhysicsForceConfig {
  gravityY: number; // gentle downward ash drift (< 0) or buoyancy (> 0)
  attractorX: number;
  attractorY: number;
  attractorZ: number;
  attractionStrength: number; // > 0 pulls inward toward attractor
  repulsionStrength: number; // > 0 pushes outward from attractor
  repulsionRadius: number;
  directionalX: number;
  directionalY: number;
  directionalZ: number;
  directionalStrength: number;
  fieldSwirlStrength: number; // orbital / harmonic field force around origin
  targetSpringStrength: number; // soft homing pull toward targetPos (morph/reformation)
  turbulenceScale: number; // multiplier on 3-scale curl noise
  turbulenceLarge: number;
  turbulenceMedium: number;
  turbulenceSmall: number;
  turbulenceOctaves: 1 | 2 | 3;
  drag: number; // velocity-proportional fluid drag
  damping: number; // exponential per-second damping
  maxSpeed: number; // safety clamp preventing numerical explosion
  enableCollision: boolean;
  groundY: number;
  groundRestitution: number;
  groundFriction: number;
  boundRadius: number; // soft outer containment wrap/spring radius
}

export interface EmotionPhysicsProfile {
  gravityY: number;
  turbulenceScale: number;
  windStrength: number;
  vortexStrength: number;
  attractionBias: number;
  damping: number;
  energyBrightness: number;
  trailIntensity: number;
  driftSpeed: number;
}

/**
 * Persistent Structure-of-Arrays (SoA) particle state pool.
 * Every particle keeps its own position, previous position, velocity, acceleration,
 * mass/inertia, size, opacity, rotation, age, lifetime, target position, colour,
 * population type, and depth layer — zero object allocations per frame.
 */
export interface ParticlePool {
  count: number;
  pos: Float32Array; // [x,y,z]
  prevPos: Float32Array; // [x,y,z]
  vel: Float32Array; // [vx,vy,vz]
  acc: Float32Array; // [ax,ay,az]
  targetPos: Float32Array; // [tx,ty,tz]
  color: Float32Array; // [r,g,b] linear 0..1
  mass: Float32Array; // inertia (>0.1)
  size: Float32Array;
  opacity: Float32Array;
  rotation: Float32Array;
  rotVel: Float32Array;
  age: Float32Array;
  lifetime: Float32Array;
  seed: Float32Array;
  popType: Uint8Array; // POPULATION_CODE
  depthLayer: Uint8Array; // DEPTH_LAYER_CODE
  hasTarget: Uint8Array; // 0 or 1
}

export interface PopulationSpec {
  id: ParticlePopulationId;
  share: number;
  depthBias: DepthLayerId;
  massRange: [number, number];
  sizeRange: [number, number];
  opacityRange: [number, number];
  lifeRange: [number, number];
  dragScale: number;
  gravityScale: number;
  turbulenceScale: number;
  isAdditiveEnergy: boolean;
}

export const POPULATION_SPECS: Record<ParticlePopulationId, PopulationSpec> = {
  dust: {
    id: 'dust',
    share: 0.30,
    depthBias: 'foreground',
    massRange: [0.35, 0.85],
    sizeRange: [0.028, 0.085],
    opacityRange: [0.16, 0.44],
    lifeRange: [12, 26],
    dragScale: 1.35,
    gravityScale: 0.35,
    turbulenceScale: 1.15,
    isAdditiveEnergy: false,
  },
  fragment: {
    id: 'fragment',
    share: 0.14,
    depthBias: 'midground',
    massRange: [1.4, 3.2],
    sizeRange: [0.065, 0.19],
    opacityRange: [0.38, 0.78],
    lifeRange: [14, 30],
    dragScale: 0.65,
    gravityScale: 1.0,
    turbulenceScale: 0.72,
    isAdditiveEnergy: false,
  },
  energy: {
    id: 'energy',
    share: 0.12,
    depthBias: 'midground',
    massRange: [0.28, 0.65],
    sizeRange: [0.04, 0.115],
    opacityRange: [0.42, 0.82],
    lifeRange: [5, 11],
    dragScale: 0.85,
    gravityScale: -0.45,
    turbulenceScale: 1.25,
    isAdditiveEnergy: true,
  },
  trail: {
    id: 'trail',
    share: 0.04,
    depthBias: 'midground',
    massRange: [0.35, 0.7],
    sizeRange: [0.032, 0.068],
    opacityRange: [0.45, 0.85],
    lifeRange: [6, 13],
    dragScale: 0.55,
    gravityScale: -0.15,
    turbulenceScale: 1.35,
    isAdditiveEnergy: true,
  },
  wisp: {
    id: 'wisp',
    share: 0.14,
    depthBias: 'midground',
    massRange: [0.5, 1.0],
    sizeRange: [0.18, 0.42],
    opacityRange: [0.055, 0.14],
    lifeRange: [16, 32],
    dragScale: 1.45,
    gravityScale: -0.25,
    turbulenceScale: 1.4,
    isAdditiveEnergy: false,
  },
  cloud: {
    id: 'cloud',
    share: 0.11,
    depthBias: 'background',
    massRange: [1.8, 3.6],
    sizeRange: [0.65, 1.45],
    opacityRange: [0.025, 0.072],
    lifeRange: [24, 48],
    dragScale: 1.6,
    gravityScale: -0.08,
    turbulenceScale: 0.8,
    isAdditiveEnergy: false,
  },
  background: {
    id: 'background',
    share: 0.15,
    depthBias: 'background',
    massRange: [0.6, 1.4],
    sizeRange: [0.024, 0.068],
    opacityRange: [0.12, 0.34],
    lifeRange: [22, 42],
    dragScale: 1.25,
    gravityScale: 0.1,
    turbulenceScale: 0.55,
    isAdditiveEnergy: false,
  },
};

export function createParticlePool(count: number): ParticlePool {
  const safe = Math.max(16, Math.floor(count));
  return {
    count: safe,
    pos: new Float32Array(safe * 3),
    prevPos: new Float32Array(safe * 3),
    vel: new Float32Array(safe * 3),
    acc: new Float32Array(safe * 3),
    targetPos: new Float32Array(safe * 3),
    color: new Float32Array(safe * 3),
    mass: new Float32Array(safe),
    size: new Float32Array(safe),
    opacity: new Float32Array(safe),
    rotation: new Float32Array(safe),
    rotVel: new Float32Array(safe),
    age: new Float32Array(safe),
    lifetime: new Float32Array(safe),
    seed: new Float32Array(safe),
    popType: new Uint8Array(safe),
    depthLayer: new Uint8Array(safe),
    hasTarget: new Uint8Array(safe),
  };
}

export function createDefaultForceConfig(): PhysicsForceConfig {
  return {
    gravityY: -0.032,
    attractorX: 0,
    attractorY: 0.15,
    attractorZ: 0,
    attractionStrength: 0.08,
    repulsionStrength: 0.06,
    repulsionRadius: 1.35,
    directionalX: 0,
    directionalY: 0,
    directionalZ: 0,
    directionalStrength: 0,
    fieldSwirlStrength: 0.18,
    targetSpringStrength: 0,
    turbulenceScale: 1.0,
    turbulenceLarge: 0.18,
    turbulenceMedium: 0.12,
    turbulenceSmall: 0.055,
    turbulenceOctaves: 3,
    drag: 0.55,
    damping: 0.32,
    maxSpeed: 3.6,
    enableCollision: true,
    groundY: -2.35,
    groundRestitution: 0.22,
    groundFriction: 0.78,
    boundRadius: 7.2,
  };
}

export function mapEmotionToPhysicsProfile(emotion: string, motionMode?: string): EmotionPhysicsProfile {
  const e = emotion.toLowerCase();
  if (e === 'calmness' || e === 'shanta' || e === 'sleepiness' || motionMode === 'serene_breathing') {
    return {
      gravityY: -0.042,
      turbulenceScale: 0.62,
      windStrength: 0.07,
      vortexStrength: 0.16,
      attractionBias: 0.06,
      damping: 0.52,
      energyBrightness: 0.72,
      trailIntensity: 0.45,
      driftSpeed: 0.55,
    };
  }
  if (e === 'curiosity' || e === 'adbhuta' || e === 'wonder' || motionMode === 'exploratory_expansion') {
    return {
      gravityY: 0.015,
      turbulenceScale: 1.15,
      windStrength: 0.14,
      vortexStrength: 0.42,
      attractionBias: -0.04,
      damping: 0.28,
      energyBrightness: 1.05,
      trailIntensity: 0.92,
      driftSpeed: 1.05,
    };
  }
  if (e === 'thinking' || e === 'focus' || e === 'confidence' || motionMode === 'vortex_focus') {
    return {
      gravityY: -0.018,
      turbulenceScale: 0.85,
      windStrength: 0.09,
      vortexStrength: 0.52,
      attractionBias: 0.18,
      damping: 0.42,
      energyBrightness: 0.96,
      trailIntensity: 0.78,
      driftSpeed: 0.85,
    };
  }
  if (
    e === 'excitement' ||
    e === 'joy' ||
    e === 'hasya' ||
    e === 'vira' ||
    e === 'anger' ||
    e === 'raudra' ||
    motionMode === 'intense_surge'
  ) {
    return {
      gravityY: 0.032,
      turbulenceScale: 1.48,
      windStrength: 0.24,
      vortexStrength: 0.74,
      attractionBias: -0.1,
      damping: 0.22,
      energyBrightness: 1.24,
      trailIntensity: 1.25,
      driftSpeed: 1.38,
    };
  }
  if (e === 'concern' || e === 'sadness' || e === 'fear' || e === 'karuna' || e === 'bhayanaka') {
    return {
      gravityY: -0.068,
      turbulenceScale: 0.78,
      windStrength: 0.08,
      vortexStrength: 0.22,
      attractionBias: 0.12,
      damping: 0.55,
      energyBrightness: 0.68,
      trailIntensity: 0.52,
      driftSpeed: 0.68,
    };
  }
  return {
    gravityY: -0.03,
    turbulenceScale: 1.0,
    windStrength: 0.11,
    vortexStrength: 0.34,
    attractionBias: 0.06,
    damping: 0.36,
    energyBrightness: 0.95,
    trailIntensity: 0.82,
    driftSpeed: 0.9,
  };
}

export function mapLegacyQualityToCinematicMode(
  quality: string | undefined,
): CinematicQualityMode {
  switch ((quality ?? '').toLowerCase()) {
    case 'low':
    case 'performance':
      return 'LOW';
    case 'medium':
    case 'balanced':
      return 'MEDIUM';
    case 'high':
      return 'HIGH';
    case 'ultra':
    case 'cinematic':
      return 'CINEMATIC';
    case 'adaptive':
    default:
      return 'HIGH';
  }
}
