import type { PhysicalShapeId } from '../types/vision';

export interface PhysicalShapeSpec {
  id: PhysicalShapeId;
  label: string;
  description: string;
  particleDistribution: number; // baseline radius multiplier
  particleDensity: number;
  orbitalConfig: number; // tilt / eccentricity variance
  orbitalSpeed: number;
  waveStructure: number;
  waveIntensity: number;
  dispersion: number;
  reconstruction: number;
  movementIntensity: number;
  physicalStability: number;
}

export const PHYSICAL_SHAPE_IDS: PhysicalShapeId[] = [
  'atomic_core',
  'expanded',
  'condensed',
  'vortex',
  'radiant',
  'exploratory',
  'dispersed',
  'reconstruction',
];

export const PHYSICAL_SHAPES: Record<PhysicalShapeId, PhysicalShapeSpec> = {
  atomic_core: {
    id: 'atomic_core',
    label: 'Atomic Core',
    description: 'Balanced dense spherical shell, stable nucleus, organised orbitals.',
    particleDistribution: 1.0,
    particleDensity: 1.0,
    orbitalConfig: 0.08,
    orbitalSpeed: 1.0,
    waveStructure: 0.9,
    waveIntensity: 1.0,
    dispersion: 0.0,
    reconstruction: 1.1,
    movementIntensity: 0.95,
    physicalStability: 0.94,
  },
  expanded: {
    id: 'expanded',
    label: 'Expanded',
    description: 'Wider 3D distribution, larger energy field, clearly separated orbitals.',
    particleDistribution: 1.38,
    particleDensity: 0.9,
    orbitalConfig: 0.24,
    orbitalSpeed: 0.86,
    waveStructure: 1.05,
    waveIntensity: 1.15,
    dispersion: 0.08,
    reconstruction: 0.9,
    movementIntensity: 0.88,
    physicalStability: 0.86,
  },
  condensed: {
    id: 'condensed',
    label: 'Condensed',
    description: 'Compact high-density core with focused inner motion and tighter outer field.',
    particleDistribution: 0.74,
    particleDensity: 1.24,
    orbitalConfig: 0.05,
    orbitalSpeed: 1.26,
    waveStructure: 0.65,
    waveIntensity: 0.72,
    dispersion: 0.0,
    reconstruction: 1.45,
    movementIntensity: 0.78,
    physicalStability: 0.96,
  },
  vortex: {
    id: 'vortex',
    label: 'Vortex',
    description: 'Spiralling energy streams rotating cohesively around an organised centre.',
    particleDistribution: 1.06,
    particleDensity: 1.08,
    orbitalConfig: 0.56,
    orbitalSpeed: 1.65,
    waveStructure: 1.45,
    waveIntensity: 1.35,
    dispersion: 0.08,
    reconstruction: 1.15,
    movementIntensity: 1.55,
    physicalStability: 0.68,
  },
  radiant: {
    id: 'radiant',
    label: 'Radiant',
    description: 'Outward harmonic expansion with luminous corona rays and active waves.',
    particleDistribution: 1.24,
    particleDensity: 1.06,
    orbitalConfig: 0.22,
    orbitalSpeed: 1.32,
    waveStructure: 1.6,
    waveIntensity: 1.55,
    dispersion: 0.04,
    reconstruction: 1.25,
    movementIntensity: 1.38,
    physicalStability: 0.82,
  },
  exploratory: {
    id: 'exploratory',
    label: 'Exploratory',
    description: 'Asymmetrical buoyant paths with varied orbital inclinations and searching pulses.',
    particleDistribution: 1.16,
    particleDensity: 0.96,
    orbitalConfig: 0.72,
    orbitalSpeed: 1.24,
    waveStructure: 1.36,
    waveIntensity: 1.22,
    dispersion: 0.09,
    reconstruction: 1.0,
    movementIntensity: 1.32,
    physicalStability: 0.62,
  },
  dispersed: {
    id: 'dispersed',
    label: 'Dispersed',
    description: 'Controlled 3D particle separation with a softly diffused yet recognisable core.',
    particleDistribution: 1.46,
    particleDensity: 0.74,
    orbitalConfig: 0.62,
    orbitalSpeed: 0.72,
    waveStructure: 1.18,
    waveIntensity: 1.05,
    dispersion: 0.42,
    reconstruction: 0.78,
    movementIntensity: 0.92,
    physicalStability: 0.44,
  },
  reconstruction: {
    id: 'reconstruction',
    label: 'Reconstruction',
    description: 'Particles converge along coherent orbital paths as energy stabilises.',
    particleDistribution: 0.96,
    particleDensity: 1.18,
    orbitalConfig: 0.1,
    orbitalSpeed: 1.36,
    waveStructure: 0.82,
    waveIntensity: 0.95,
    dispersion: 0.0,
    reconstruction: 1.85,
    movementIntensity: 1.08,
    physicalStability: 0.95,
  },
};

export const PHYSICAL_SHAPE_LIST: PhysicalShapeSpec[] = PHYSICAL_SHAPE_IDS.map(
  (id) => PHYSICAL_SHAPES[id],
);

export function createShapeWeights(
  primary: PhysicalShapeId,
  secondaryScores?: Partial<Record<PhysicalShapeId, number>>,
): Record<PhysicalShapeId, number> {
  const weights: Record<PhysicalShapeId, number> = {
    atomic_core: 0,
    expanded: 0,
    condensed: 0,
    vortex: 0,
    radiant: 0,
    exploratory: 0,
    dispersed: 0,
    reconstruction: 0,
  };
  if (secondaryScores) {
    let sum = 0;
    for (const id of PHYSICAL_SHAPE_IDS) {
      const v = Math.max(0, secondaryScores[id] ?? 0);
      weights[id] = v;
      sum += v;
    }
    if (sum > 0.0001) {
      for (const id of PHYSICAL_SHAPE_IDS) weights[id] /= sum;
      return weights;
    }
  }
  weights[primary] = 1;
  return weights;
}

export function normalizeShapeWeights(
  raw: Record<PhysicalShapeId, number>,
): Record<PhysicalShapeId, number> {
  const out = createShapeWeights('atomic_core');
  let sum = 0;
  for (const id of PHYSICAL_SHAPE_IDS) {
    const v = Math.max(0, Number.isFinite(raw[id]) ? raw[id] : 0);
    out[id] = v;
    sum += v;
  }
  if (sum <= 0.0001) {
    out.atomic_core = 1;
    return out;
  }
  for (const id of PHYSICAL_SHAPE_IDS) out[id] /= sum;
  return out;
}

export function encodeShapeWeightVectors(weights: Record<PhysicalShapeId, number>): {
  w0: [number, number, number, number];
  w1: [number, number, number, number];
} {
  const n = normalizeShapeWeights(weights);
  return {
    w0: [n.atomic_core, n.expanded, n.condensed, n.vortex],
    w1: [n.radiant, n.exploratory, n.dispersed, n.reconstruction],
  };
}

export function getDominantShape(weights: Record<PhysicalShapeId, number>): PhysicalShapeId {
  let best: PhysicalShapeId = 'atomic_core';
  let bestValue = -1;
  for (const id of PHYSICAL_SHAPE_IDS) {
    const val = weights[id] ?? 0;
    if (val > bestValue) {
      bestValue = val;
      best = id;
    }
  }
  return best;
}

/**
 * Smooth, frame-rate independent interpolation of shape weight vectors.
 * Never snaps abruptly between forms.
 */
export class ShapeTransformationEngine {
  private current: Record<PhysicalShapeId, number>;

  constructor(initialShape: PhysicalShapeId = 'atomic_core') {
    this.current = createShapeWeights(initialShape);
  }

  public getWeights(): Record<PhysicalShapeId, number> {
    return { ...this.current };
  }

  public getActiveShape(): PhysicalShapeId {
    return getDominantShape(this.current);
  }

  public getEncodedUniforms(): {
    w0: [number, number, number, number];
    w1: [number, number, number, number];
  } {
    return encodeShapeWeightVectors(this.current);
  }

  public step(
    target: Record<PhysicalShapeId, number>,
    dtSec: number,
    transitionDurationSec = 1.6,
  ): { weights: Record<PhysicalShapeId, number>; activeShape: PhysicalShapeId; distance: number } {
    const normTarget = normalizeShapeWeights(target);
    const rate = Math.max(0.45, Math.min(8.0, 3.2 / Math.max(0.25, transitionDurationSec)));
    const alpha = 1 - Math.exp(-rate * Math.max(0, dtSec));

    let distance = 0;
    for (const id of PHYSICAL_SHAPE_IDS) {
      const cur = this.current[id];
      const tgt = normTarget[id];
      const next = cur + (tgt - cur) * alpha;
      this.current[id] = next < 0.0005 ? 0 : next;
      distance += Math.abs(tgt - next);
    }
    this.current = normalizeShapeWeights(this.current);

    return {
      weights: { ...this.current },
      activeShape: getDominantShape(this.current),
      distance,
    };
  }
}
