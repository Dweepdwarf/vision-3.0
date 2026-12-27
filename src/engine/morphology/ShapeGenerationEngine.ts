import { MORPH_SHAPE_CATALOG } from './ShapeUnderstandingEngine';
import {
  PART_ID,
  type GeometryPrimitive,
  type MorphShapeId,
  type ProceduralMeshData,
} from './types';

// Palette helpers (sRGB 0..1) carefully tuned so dark fur reads crisply on matte black
const PANDA_WHITE: [number, number, number] = [0.95, 0.97, 1.0];
const PANDA_BLACK: [number, number, number] = [0.09, 0.11, 0.16];
const PANDA_EYE_SPARK: [number, number, number] = [0.85, 0.96, 1.0];
const PANDA_NOSE: [number, number, number] = [0.06, 0.07, 0.11];
const PANDA_MOUTH: [number, number, number] = [0.18, 0.22, 0.34];
const VISION_BLUE: [number, number, number] = [0.23, 0.51, 0.96];
const VISION_VIOLET: [number, number, number] = [0.49, 0.23, 0.93];
const CYAN: [number, number, number] = [0.08, 0.78, 0.94];
const AMBER: [number, number, number] = [0.98, 0.64, 0.12];
const GOLD: [number, number, number] = [1.0, 0.85, 0.42];
const EMERALD: [number, number, number] = [0.12, 0.78, 0.56];
const CRIMSON: [number, number, number] = [0.94, 0.26, 0.28];
const SILVER: [number, number, number] = [0.76, 0.82, 0.92];
const SLATE: [number, number, number] = [0.38, 0.44, 0.56];
const PINK: [number, number, number] = [0.96, 0.45, 0.72];
const WHITE: [number, number, number] = [0.94, 0.96, 1.0];

function buildPanda(): ProceduralMeshData {
  // Proportions crafted for an instantly iconic sitting giant panda facing +Z
  const primitives: GeometryPrimitive[] = [
    // Rotund white belly / torso
    { kind: 'ellipsoid', partId: PART_ID.body, weight: 28, center: [0, -0.46, 0], scale: [0.74, 0.72, 0.62], color: PANDA_WHITE, colorBlend: 0.94, sizeScale: 1.02 },
    // Black shoulder / chest saddle band connecting front arms
    { kind: 'torus', partId: PART_ID.dark_marking, weight: 10, center: [0, -0.05, 0.02], scale: [0.58, 0.16, 0.52], rotation: [0.18, 0, 0], color: PANDA_BLACK, colorBlend: 0.96, sizeScale: 1.05, paramA: 0.58, paramB: 0.18 },
    // Large round cute panda head (slightly forward for lively expression)
    { kind: 'ellipsoid', partId: PART_ID.head, weight: 24, center: [0, 0.58, 0.1], scale: [0.68, 0.61, 0.58], color: PANDA_WHITE, colorBlend: 0.95, sizeScale: 1.0 },
    // Left & right round black panda ears (top outer crest)
    { kind: 'sphere', partId: PART_ID.ear_left, weight: 6, center: [-0.54, 1.1, 0.06], scale: [0.24, 0.24, 0.17], color: PANDA_BLACK, colorBlend: 0.98, sizeScale: 1.04 },
    { kind: 'sphere', partId: PART_ID.ear_right, weight: 6, center: [0.54, 1.1, 0.06], scale: [0.24, 0.24, 0.17], color: PANDA_BLACK, colorBlend: 0.98, sizeScale: 1.04 },
    // Iconic tilted teardrop black eye patches
    { kind: 'ellipsoid', partId: PART_ID.eye_patch_left, weight: 5, center: [-0.26, 0.64, 0.61], scale: [0.19, 0.15, 0.09], rotation: [0, 0, 0.36], color: PANDA_BLACK, colorBlend: 0.98, sizeScale: 1.06 },
    { kind: 'ellipsoid', partId: PART_ID.eye_patch_right, weight: 5, center: [0.26, 0.64, 0.61], scale: [0.19, 0.15, 0.09], rotation: [0, 0, -0.36], color: PANDA_BLACK, colorBlend: 0.98, sizeScale: 1.06 },
    // Bright sparkling eyes (blink animated on GPU via eye_left / eye_right part IDs)
    { kind: 'sphere', partId: PART_ID.eye_left, weight: 2.2, center: [-0.24, 0.66, 0.695], scale: [0.062, 0.065, 0.045], color: PANDA_EYE_SPARK, colorBlend: 0.96, sizeScale: 1.28 },
    { kind: 'sphere', partId: PART_ID.eye_right, weight: 2.2, center: [0.24, 0.66, 0.695], scale: [0.062, 0.065, 0.045], color: PANDA_EYE_SPARK, colorBlend: 0.96, sizeScale: 1.28 },
    // Rounded white muzzle cheek puff
    { kind: 'ellipsoid', partId: PART_ID.head, weight: 5, center: [0, 0.44, 0.6], scale: [0.26, 0.16, 0.16], color: PANDA_WHITE, colorBlend: 0.95, sizeScale: 0.98 },
    // Button black nose
    { kind: 'ellipsoid', partId: PART_ID.nose, weight: 1.8, center: [0, 0.49, 0.74], scale: [0.09, 0.062, 0.055], color: PANDA_NOSE, colorBlend: 0.98, sizeScale: 1.1 },
    // Expressive mouth arc (animates open/close with live speech!)
    { kind: 'arc', partId: PART_ID.mouth, weight: 2.2, center: [0, 0.36, 0.715], scale: [0.16, 0.07, 0.04], rotation: [0, 0, Math.PI], color: PANDA_MOUTH, colorBlend: 0.95, sizeScale: 1.15 },
    // Chubby black front arms hugging slightly forward
    { kind: 'capsule', partId: PART_ID.limb, weight: 7, center: [-0.66, -0.26, 0.24], scale: [0.22, 0.44, 0.22], rotation: [0.35, 0, 0.38], color: PANDA_BLACK, colorBlend: 0.97, sizeScale: 1.02 },
    { kind: 'capsule', partId: PART_ID.limb, weight: 7, center: [0.66, -0.26, 0.24], scale: [0.22, 0.44, 0.22], rotation: [0.35, 0, -0.38], color: PANDA_BLACK, colorBlend: 0.97, sizeScale: 1.02 },
    // Rounded sitting black hind legs & paws
    { kind: 'ellipsoid', partId: PART_ID.limb, weight: 7, center: [-0.52, -0.98, 0.32], scale: [0.28, 0.24, 0.36], rotation: [0.1, -0.2, 0.1], color: PANDA_BLACK, colorBlend: 0.97, sizeScale: 1.02 },
    { kind: 'ellipsoid', partId: PART_ID.limb, weight: 7, center: [0.52, -0.98, 0.32], scale: [0.28, 0.24, 0.36], rotation: [0.1, 0.2, -0.1], color: PANDA_BLACK, colorBlend: 0.97, sizeScale: 1.02 },
    // Tiny fluffy white tail in back
    { kind: 'sphere', partId: PART_ID.tail, weight: 1.8, center: [0, -0.82, -0.58], scale: [0.15, 0.14, 0.15], color: PANDA_WHITE, colorBlend: 0.92, sizeScale: 1.0 },
    // Subtle translucent VISION identity aura ring around the panda
    { kind: 'ring', partId: PART_ID.halo, weight: 5, center: [0, 0.08, 0], scale: [1.55, 0.06, 1.55], color: VISION_BLUE, colorBlend: 0.0, sizeScale: 0.72, paramA: 1.48, paramB: 1.68 },
  ];

  return {
    shapeId: 'panda',
    label: 'Panda',
    category: 'animal',
    motionProfile: 'panda',
    primitives,
    boundsRadius: 1.85,
    headCenter: [0, 0.58, 0.1],
    source: 'procedural',
  };
}

function buildButterfly(): ProceduralMeshData {
  const primitives: GeometryPrimitive[] = [
    // Slender iridescent thorax + abdomen
    { kind: 'capsule', partId: PART_ID.body, weight: 10, center: [0, 0.0, 0], scale: [0.11, 0.72, 0.11], color: VISION_VIOLET, colorBlend: 0.82, sizeScale: 1.0 },
    { kind: 'sphere', partId: PART_ID.head, weight: 3, center: [0, 0.52, 0.02], scale: [0.11, 0.11, 0.11], color: WHITE, colorBlend: 0.85, sizeScale: 1.1 },
    // Antennae
    { kind: 'arc', partId: PART_ID.ear_left, weight: 1.5, center: [-0.14, 0.78, 0.05], scale: [0.14, 0.24, 0.06], rotation: [0, 0, -0.5], color: CYAN, colorBlend: 0.8, sizeScale: 0.9 },
    { kind: 'arc', partId: PART_ID.ear_right, weight: 1.5, center: [0.14, 0.78, 0.05], scale: [0.14, 0.24, 0.06], rotation: [0, 0, 0.5], color: CYAN, colorBlend: 0.8, sizeScale: 0.9 },
    // Large sculpted upper wings (flapping hinges!)
    { kind: 'wing', partId: PART_ID.wing_left, weight: 28, center: [-0.08, 0.22, 0], scale: [1.38, 0.92, 0.1], color: CYAN, colorBlend: 0.86, sizeScale: 0.95, paramA: -1, paramB: 1 },
    { kind: 'wing', partId: PART_ID.wing_right, weight: 28, center: [0.08, 0.22, 0], scale: [1.38, 0.92, 0.1], color: CYAN, colorBlend: 0.86, sizeScale: 0.95, paramA: 1, paramB: 1 },
    // Lower hind wings
    { kind: 'wing', partId: PART_ID.wing_left, weight: 18, center: [-0.06, -0.34, 0], scale: [0.95, 0.72, 0.08], color: VISION_VIOLET, colorBlend: 0.88, sizeScale: 0.92, paramA: -1, paramB: -1 },
    { kind: 'wing', partId: PART_ID.wing_right, weight: 18, center: [0.06, -0.34, 0], scale: [0.95, 0.72, 0.08], color: VISION_VIOLET, colorBlend: 0.88, sizeScale: 0.92, paramA: 1, paramB: -1 },
    // Soft outer stardust trail
    { kind: 'ring', partId: PART_ID.halo, weight: 5, center: [0, 0, -0.1], scale: [1.85, 0.08, 1.85], color: VISION_BLUE, colorBlend: 0.0, sizeScale: 0.65, paramA: 1.6, paramB: 1.9 },
  ];
  return {
    shapeId: 'butterfly',
    label: 'Butterfly',
    category: 'animal',
    motionProfile: 'butterfly',
    primitives,
    boundsRadius: 2.0,
    headCenter: [0, 0.52, 0],
    source: 'procedural',
  };
}

function buildDragon(): ProceduralMeshData {
  const primitives: GeometryPrimitive[] = [
    // Sweeping serpentine body + chest
    { kind: 'ellipsoid', partId: PART_ID.body, weight: 20, center: [0, -0.12, 0.08], scale: [0.46, 0.56, 0.82], rotation: [0.3, 0, 0], color: CRIMSON, colorBlend: 0.78, sizeScale: 1.0 },
    { kind: 'capsule', partId: PART_ID.body, weight: 12, center: [0, 0.45, 0.42], scale: [0.24, 0.58, 0.24], rotation: [-0.45, 0, 0], color: CRIMSON, colorBlend: 0.82, sizeScale: 1.0 },
    // Horned dragon head + snout + bright eyes + glowing mouth
    { kind: 'ellipsoid', partId: PART_ID.head, weight: 12, center: [0, 0.86, 0.76], scale: [0.28, 0.22, 0.42], rotation: [0.18, 0, 0], color: [0.98, 0.36, 0.24], colorBlend: 0.86, sizeScale: 1.02 },
    { kind: 'cone', partId: PART_ID.ear_left, weight: 3, center: [-0.18, 1.12, 0.58], scale: [0.06, 0.34, 0.06], rotation: [-0.48, 0, 0.3], color: GOLD, colorBlend: 0.92, sizeScale: 1.0 },
    { kind: 'cone', partId: PART_ID.ear_right, weight: 3, center: [0.18, 1.12, 0.58], scale: [0.06, 0.34, 0.06], rotation: [-0.48, 0, -0.3], color: GOLD, colorBlend: 0.92, sizeScale: 1.0 },
    { kind: 'sphere', partId: PART_ID.eye_left, weight: 1.8, center: [-0.16, 0.92, 0.94], scale: [0.055, 0.05, 0.045], color: GOLD, colorBlend: 0.98, sizeScale: 1.3 },
    { kind: 'sphere', partId: PART_ID.eye_right, weight: 1.8, center: [0.16, 0.92, 0.94], scale: [0.055, 0.05, 0.045], color: GOLD, colorBlend: 0.98, sizeScale: 1.3 },
    { kind: 'arc', partId: PART_ID.mouth, weight: 2.5, center: [0, 0.76, 1.02], scale: [0.18, 0.07, 0.08], color: AMBER, colorBlend: 0.96, sizeScale: 1.15 },
    // Huge sweeping wings
    { kind: 'wing', partId: PART_ID.wing_left, weight: 24, center: [-0.28, 0.36, -0.04], scale: [1.65, 1.05, 0.14], color: VISION_VIOLET, colorBlend: 0.74, sizeScale: 0.96, paramA: -1, paramB: 1 },
    { kind: 'wing', partId: PART_ID.wing_right, weight: 24, center: [0.28, 0.36, -0.04], scale: [1.65, 1.05, 0.14], color: VISION_VIOLET, colorBlend: 0.74, sizeScale: 0.96, paramA: 1, paramB: 1 },
    // Curving sweeping tail
    { kind: 'spiral_arm', partId: PART_ID.tail, weight: 12, center: [0, -0.58, -0.55], scale: [0.75, 0.45, 0.95], rotation: [0.25, 0.4, 0], color: AMBER, colorBlend: 0.78, sizeScale: 0.95, paramA: 0, paramB: 1 },
  ];
  return {
    shapeId: 'dragon',
    label: 'Dragon',
    category: 'animal',
    motionProfile: 'dragon',
    primitives,
    boundsRadius: 2.2,
    headCenter: [0, 0.86, 0.76],
    source: 'procedural',
  };
}

function buildGalaxy(): ProceduralMeshData {
  const primitives: GeometryPrimitive[] = [
    // Luminous barred galactic nucleus bulge
    { kind: 'ellipsoid', partId: PART_ID.body, weight: 22, center: [0, 0, 0], scale: [0.46, 0.2, 0.46], color: GOLD, colorBlend: 0.88, sizeScale: 1.1 },
    // 4 sweeping logarithmic spiral arms
    { kind: 'spiral_arm', partId: PART_ID.spiral_arm, weight: 20, center: [0, 0, 0], scale: [1.85, 0.12, 1.85], color: CYAN, colorBlend: 0.84, sizeScale: 0.9, paramA: 0, paramB: 4 },
    { kind: 'spiral_arm', partId: PART_ID.spiral_arm, weight: 20, center: [0, 0, 0], scale: [1.85, 0.12, 1.85], color: VISION_BLUE, colorBlend: 0.82, sizeScale: 0.9, paramA: Math.PI * 0.5, paramB: 4 },
    { kind: 'spiral_arm', partId: PART_ID.spiral_arm, weight: 20, center: [0, 0, 0], scale: [1.85, 0.12, 1.85], color: VISION_VIOLET, colorBlend: 0.84, sizeScale: 0.9, paramA: Math.PI, paramB: 4 },
    { kind: 'spiral_arm', partId: PART_ID.spiral_arm, weight: 20, center: [0, 0, 0], scale: [1.85, 0.12, 1.85], color: PINK, colorBlend: 0.82, sizeScale: 0.9, paramA: Math.PI * 1.5, paramB: 4 },
    // Ambient galactic dust halo
    { kind: 'sphere', partId: PART_ID.halo, weight: 10, center: [0, 0, 0], scale: [1.9, 0.48, 1.9], color: SILVER, colorBlend: 0.25, sizeScale: 0.65 },
  ];
  return {
    shapeId: 'galaxy',
    label: 'Spiral Galaxy',
    category: 'nature',
    motionProfile: 'galaxy',
    primitives,
    boundsRadius: 2.15,
    headCenter: [0, 0, 0],
    source: 'procedural',
  };
}

function buildPlanet(): ProceduralMeshData {
  const primitives: GeometryPrimitive[] = [
    { kind: 'sphere', partId: PART_ID.body, weight: 46, center: [0, 0, 0], scale: [0.88, 0.85, 0.88], color: VISION_BLUE, colorBlend: 0.72, sizeScale: 1.0 },
    { kind: 'ring', partId: PART_ID.ring, weight: 22, center: [0, 0, 0], scale: [1.65, 0.03, 1.65], rotation: [0.36, 0.12, 0.22], color: CYAN, colorBlend: 0.82, sizeScale: 0.88, paramA: 1.18, paramB: 1.56 },
    { kind: 'ring', partId: PART_ID.ring, weight: 18, center: [0, 0, 0], scale: [2.05, 0.03, 2.05], rotation: [0.36, 0.12, 0.22], color: GOLD, colorBlend: 0.78, sizeScale: 0.82, paramA: 1.64, paramB: 2.02 },
  ];
  return {
    shapeId: 'planet',
    label: 'Ringed Planet',
    category: 'nature',
    motionProfile: 'planet',
    primitives,
    boundsRadius: 2.2,
    headCenter: [0, 0, 0],
    source: 'procedural',
  };
}

function buildFlower(): ProceduralMeshData {
  const primitives: GeometryPrimitive[] = [
    { kind: 'sphere', partId: PART_ID.body, weight: 14, center: [0, 0.12, 0], scale: [0.28, 0.22, 0.28], color: GOLD, colorBlend: 0.94, sizeScale: 1.15 },
    { kind: 'capsule', partId: PART_ID.tail, weight: 6, center: [0, -0.78, 0], scale: [0.06, 0.85, 0.06], color: EMERALD, colorBlend: 0.92, sizeScale: 0.95 },
  ];
  const outerCount = 8;
  for (let i = 0; i < outerCount; i++) {
    const a = (i / outerCount) * Math.PI * 2;
    primitives.push({
      kind: 'petal',
      partId: PART_ID.petal,
      weight: 8,
      center: [Math.cos(a) * 0.16, 0.08, Math.sin(a) * 0.16],
      scale: [0.95, 0.42, 0.34],
      rotation: [0, -a, 0.38],
      color: i % 2 === 0 ? PINK : VISION_VIOLET,
      colorBlend: 0.9,
      sizeScale: 0.95,
      paramA: a,
    });
  }
  const innerCount = 6;
  for (let i = 0; i < innerCount; i++) {
    const a = (i / innerCount) * Math.PI * 2 + 0.3;
    primitives.push({
      kind: 'petal',
      partId: PART_ID.petal,
      weight: 6,
      center: [Math.cos(a) * 0.12, 0.16, Math.sin(a) * 0.12],
      scale: [0.64, 0.46, 0.26],
      rotation: [0, -a, 0.72],
      color: WHITE,
      colorBlend: 0.88,
      sizeScale: 0.92,
      paramA: a,
    });
  }
  return {
    shapeId: 'flower',
    label: 'Lotus Flower',
    category: 'object',
    motionProfile: 'flower',
    primitives,
    boundsRadius: 1.75,
    headCenter: [0, 0.16, 0],
    source: 'procedural',
  };
}

function buildEagle(): ProceduralMeshData {
  const primitives: GeometryPrimitive[] = [
    { kind: 'ellipsoid', partId: PART_ID.body, weight: 20, center: [0, -0.04, 0.05], scale: [0.34, 0.28, 0.72], rotation: [-0.18, 0, 0], color: SLATE, colorBlend: 0.86, sizeScale: 1.0 },
    { kind: 'sphere', partId: PART_ID.head, weight: 10, center: [0, 0.22, 0.72], scale: [0.22, 0.2, 0.25], color: WHITE, colorBlend: 0.96, sizeScale: 1.04 },
    { kind: 'cone', partId: PART_ID.nose, weight: 2.5, center: [0, 0.18, 1.0], scale: [0.08, 0.22, 0.08], rotation: [Math.PI * 0.55, 0, 0], color: GOLD, colorBlend: 0.96, sizeScale: 1.05 },
    { kind: 'wing', partId: PART_ID.wing_left, weight: 28, center: [-0.24, 0.08, 0.12], scale: [1.75, 0.68, 0.1], color: SILVER, colorBlend: 0.8, sizeScale: 0.95, paramA: -1, paramB: 1 },
    { kind: 'wing', partId: PART_ID.wing_right, weight: 28, center: [0.24, 0.08, 0.12], scale: [1.75, 0.68, 0.1], color: SILVER, colorBlend: 0.8, sizeScale: 0.95, paramA: 1, paramB: 1 },
    { kind: 'ellipsoid', partId: PART_ID.tail, weight: 8, center: [0, -0.14, -0.82], scale: [0.46, 0.06, 0.42], rotation: [0.15, 0, 0], color: WHITE, colorBlend: 0.94, sizeScale: 0.95 },
  ];
  return {
    shapeId: 'eagle',
    label: 'Eagle',
    category: 'animal',
    motionProfile: 'bird',
    primitives,
    boundsRadius: 2.2,
    headCenter: [0, 0.22, 0.72],
    source: 'procedural',
  };
}

function buildQuadruped(
  shapeId: 'tiger' | 'wolf' | 'elephant' | 'cat' | 'dog',
): ProceduralMeshData {
  const isElephant = shapeId === 'elephant';
  const isCat = shapeId === 'cat';
  const isDog = shapeId === 'dog';
  const bodyCol: [number, number, number] =
    shapeId === 'tiger' ? AMBER : shapeId === 'wolf' ? SILVER : isElephant ? SLATE : isCat ? VISION_VIOLET : [0.82, 0.66, 0.48];
  const markCol: [number, number, number] =
    shapeId === 'tiger' ? PANDA_BLACK : isCat ? WHITE : isDog ? PANDA_BLACK : CYAN;

  const primitives: GeometryPrimitive[] = [
    { kind: 'ellipsoid', partId: PART_ID.body, weight: 28, center: [0, -0.35, 0], scale: isElephant ? [0.68, 0.6, 0.85] : [0.46, 0.46, 0.72], color: bodyCol, colorBlend: 0.88, sizeScale: 1.0 },
    { kind: 'sphere', partId: PART_ID.head, weight: 20, center: [0, 0.42, 0.56], scale: isElephant ? [0.48, 0.44, 0.44] : [0.42, 0.38, 0.38], color: bodyCol, colorBlend: 0.9, sizeScale: 1.02 },
    // Ears
    isElephant
      ? { kind: 'ellipsoid', partId: PART_ID.ear_left, weight: 8, center: [-0.66, 0.46, 0.44], scale: [0.36, 0.44, 0.08], rotation: [0, 0.35, 0.1], color: bodyCol, colorBlend: 0.88, sizeScale: 0.96 }
      : { kind: isCat || shapeId === 'wolf' || shapeId === 'tiger' ? 'cone' : 'ellipsoid', partId: PART_ID.ear_left, weight: 4.5, center: [-0.28, 0.86, 0.52], scale: isDog ? [0.13, 0.28, 0.1] : [0.13, 0.24, 0.12], rotation: [0, 0, isDog ? 0.5 : 0.28], color: markCol, colorBlend: 0.9, sizeScale: 1.0 },
    isElephant
      ? { kind: 'ellipsoid', partId: PART_ID.ear_right, weight: 8, center: [0.66, 0.46, 0.44], scale: [0.36, 0.44, 0.08], rotation: [0, -0.35, -0.1], color: bodyCol, colorBlend: 0.88, sizeScale: 0.96 }
      : { kind: isCat || shapeId === 'wolf' || shapeId === 'tiger' ? 'cone' : 'ellipsoid', partId: PART_ID.ear_right, weight: 4.5, center: [0.28, 0.86, 0.52], scale: isDog ? [0.13, 0.28, 0.1] : [0.13, 0.24, 0.12], rotation: [0, 0, isDog ? -0.5 : -0.28], color: markCol, colorBlend: 0.9, sizeScale: 1.0 },
    // Eyes
    { kind: 'sphere', partId: PART_ID.eye_left, weight: 2, center: [-0.16, 0.5, 0.9], scale: [0.055, 0.055, 0.04], color: WHITE, colorBlend: 0.96, sizeScale: 1.25 },
    { kind: 'sphere', partId: PART_ID.eye_right, weight: 2, center: [0.16, 0.5, 0.9], scale: [0.055, 0.055, 0.04], color: WHITE, colorBlend: 0.96, sizeScale: 1.25 },
    // Nose / trunk
    isElephant
      ? { kind: 'capsule', partId: PART_ID.nose, weight: 6, center: [0, 0.08, 1.02], scale: [0.11, 0.42, 0.11], rotation: [-0.35, 0, 0], color: bodyCol, colorBlend: 0.92, sizeScale: 1.0 }
      : { kind: 'sphere', partId: PART_ID.nose, weight: 1.8, center: [0, 0.36, 0.95], scale: [0.07, 0.055, 0.06], color: PANDA_NOSE, colorBlend: 0.96, sizeScale: 1.1 },
    // Mouth arc
    { kind: 'arc', partId: PART_ID.mouth, weight: 2, center: [0, 0.26, 0.9], scale: [0.14, 0.05, 0.04], rotation: [0, 0, Math.PI], color: markCol, colorBlend: 0.92, sizeScale: 1.1 },
    // 4 Limbs
    { kind: 'capsule', partId: PART_ID.limb, weight: 6, center: [-0.34, -0.84, 0.38], scale: isElephant ? [0.19, 0.42, 0.19] : [0.13, 0.38, 0.13], color: bodyCol, colorBlend: 0.9, sizeScale: 1.0 },
    { kind: 'capsule', partId: PART_ID.limb, weight: 6, center: [0.34, -0.84, 0.38], scale: isElephant ? [0.19, 0.42, 0.19] : [0.13, 0.38, 0.13], color: bodyCol, colorBlend: 0.9, sizeScale: 1.0 },
    { kind: 'capsule', partId: PART_ID.limb, weight: 6, center: [-0.34, -0.84, -0.44], scale: isElephant ? [0.2, 0.42, 0.2] : [0.14, 0.38, 0.14], color: bodyCol, colorBlend: 0.9, sizeScale: 1.0 },
    { kind: 'capsule', partId: PART_ID.limb, weight: 6, center: [0.34, -0.84, -0.44], scale: isElephant ? [0.2, 0.42, 0.2] : [0.14, 0.38, 0.14], color: bodyCol, colorBlend: 0.9, sizeScale: 1.0 },
    // Tail
    { kind: 'capsule', partId: PART_ID.tail, weight: 4.5, center: [0, -0.1, -0.82], scale: [0.06, 0.44, 0.06], rotation: [-0.75, 0, 0], color: markCol, colorBlend: 0.88, sizeScale: 0.95 },
  ];

  if (shapeId === 'tiger') {
    for (let i = -2; i <= 2; i++) {
      primitives.push({
        kind: 'torus',
        partId: PART_ID.dark_marking,
        weight: 2.2,
        center: [0, -0.35, i * 0.2],
        scale: [0.46, 0.46, 0.05],
        color: PANDA_BLACK,
        colorBlend: 0.95,
        sizeScale: 1.0,
        paramA: 0.44,
        paramB: 0.04,
      });
    }
  }
  if (isElephant) {
    primitives.push(
      { kind: 'cone', partId: PART_ID.nose, weight: 2.2, center: [-0.2, 0.16, 0.94], scale: [0.055, 0.34, 0.055], rotation: [1.15, -0.25, 0.2], color: WHITE, colorBlend: 0.98, sizeScale: 1.05 },
      { kind: 'cone', partId: PART_ID.nose, weight: 2.2, center: [0.2, 0.16, 0.94], scale: [0.055, 0.34, 0.055], rotation: [1.15, 0.25, -0.2], color: WHITE, colorBlend: 0.98, sizeScale: 1.05 },
    );
  }

  return {
    shapeId,
    label: MORPH_SHAPE_CATALOG[shapeId].label,
    category: 'animal',
    motionProfile: MORPH_SHAPE_CATALOG[shapeId].motionProfile,
    primitives,
    boundsRadius: 1.9,
    headCenter: [0, 0.42, 0.56],
    source: 'procedural',
  };
}

function buildFace(): ProceduralMeshData {
  const primitives: GeometryPrimitive[] = [
    // Sculpted facial oval shell
    { kind: 'ellipsoid', partId: PART_ID.head, weight: 46, center: [0, 0.06, 0], scale: [0.76, 1.02, 0.62], color: VISION_BLUE, colorBlend: 0.35, sizeScale: 0.95 },
    // Brow ridge & cheek contours
    { kind: 'arc', partId: PART_ID.dark_marking, weight: 4, center: [-0.28, 0.34, 0.56], scale: [0.16, 0.05, 0.05], color: CYAN, colorBlend: 0.78, sizeScale: 1.0 },
    { kind: 'arc', partId: PART_ID.dark_marking, weight: 4, center: [0.28, 0.34, 0.56], scale: [0.16, 0.05, 0.05], color: CYAN, colorBlend: 0.78, sizeScale: 1.0 },
    // Blinking expressive eyes
    { kind: 'sphere', partId: PART_ID.eye_left, weight: 5, center: [-0.28, 0.2, 0.59], scale: [0.11, 0.065, 0.05], color: WHITE, colorBlend: 0.95, sizeScale: 1.25 },
    { kind: 'sphere', partId: PART_ID.eye_right, weight: 5, center: [0.28, 0.2, 0.59], scale: [0.11, 0.065, 0.05], color: WHITE, colorBlend: 0.95, sizeScale: 1.25 },
    // Nose bridge
    { kind: 'capsule', partId: PART_ID.nose, weight: 5, center: [0, -0.02, 0.65], scale: [0.06, 0.24, 0.08], rotation: [0.18, 0, 0], color: SILVER, colorBlend: 0.75, sizeScale: 1.0 },
    // Speech-reactive luminous mouth
    { kind: 'arc', partId: PART_ID.mouth, weight: 8, center: [0, -0.34, 0.56], scale: [0.25, 0.08, 0.06], rotation: [0, 0, Math.PI], color: CYAN, colorBlend: 0.9, sizeScale: 1.15 },
    // Serene orbital halo
    { kind: 'ring', partId: PART_ID.halo, weight: 8, center: [0, 0.1, -0.15], scale: [1.35, 0.04, 1.35], rotation: [Math.PI * 0.5, 0, 0], color: VISION_VIOLET, colorBlend: 0.1, sizeScale: 0.75, paramA: 1.22, paramB: 1.42 },
  ];
  return {
    shapeId: 'face',
    label: 'Human Face',
    category: 'humanoid',
    motionProfile: 'face',
    primitives,
    boundsRadius: 1.65,
    headCenter: [0, 0.06, 0],
    source: 'procedural',
  };
}

function buildSilhouette(): ProceduralMeshData {
  const primitives: GeometryPrimitive[] = [
    { kind: 'sphere', partId: PART_ID.head, weight: 18, center: [0, 0.85, 0], scale: [0.34, 0.4, 0.34], color: VISION_BLUE, colorBlend: 0.3, sizeScale: 1.0 },
    { kind: 'sphere', partId: PART_ID.eye_left, weight: 2, center: [-0.12, 0.9, 0.32], scale: [0.045, 0.035, 0.03], color: WHITE, colorBlend: 0.92, sizeScale: 1.2 },
    { kind: 'sphere', partId: PART_ID.eye_right, weight: 2, center: [0.12, 0.9, 0.32], scale: [0.045, 0.035, 0.03], color: WHITE, colorBlend: 0.92, sizeScale: 1.2 },
    { kind: 'arc', partId: PART_ID.mouth, weight: 2, center: [0, 0.72, 0.32], scale: [0.12, 0.04, 0.03], rotation: [0, 0, Math.PI], color: CYAN, colorBlend: 0.85, sizeScale: 1.1 },
    { kind: 'capsule', partId: PART_ID.body, weight: 32, center: [0, -0.05, 0], scale: [0.42, 0.62, 0.28], color: VISION_BLUE, colorBlend: 0.22, sizeScale: 1.0 },
    { kind: 'capsule', partId: PART_ID.limb, weight: 10, center: [-0.62, -0.06, 0.05], scale: [0.14, 0.56, 0.14], rotation: [0, 0, 0.2], color: VISION_VIOLET, colorBlend: 0.25, sizeScale: 0.96 },
    { kind: 'capsule', partId: PART_ID.limb, weight: 10, center: [0.62, -0.06, 0.05], scale: [0.14, 0.56, 0.14], rotation: [0, 0, -0.2], color: VISION_VIOLET, colorBlend: 0.25, sizeScale: 0.96 },
  ];
  return {
    shapeId: 'silhouette',
    label: 'Humanoid Silhouette',
    category: 'humanoid',
    motionProfile: 'panda',
    primitives,
    boundsRadius: 1.85,
    headCenter: [0, 0.85, 0],
    source: 'procedural',
  };
}

function buildVehicle(shapeId: 'car' | 'aircraft' | 'spacecraft'): ProceduralMeshData {
  if (shapeId === 'car') {
    return {
      shapeId,
      label: 'Sports Car',
      category: 'object',
      motionProfile: 'vehicle',
      boundsRadius: 2.0,
      headCenter: [0, 0.1, 0],
      source: 'procedural',
      primitives: [
        { kind: 'box', partId: PART_ID.body, weight: 34, center: [0, -0.2, 0], scale: [1.55, 0.28, 0.68], color: CRIMSON, colorBlend: 0.82, sizeScale: 1.0 },
        { kind: 'ellipsoid', partId: PART_ID.head, weight: 18, center: [-0.08, 0.16, 0], scale: [0.85, 0.26, 0.58], color: CYAN, colorBlend: 0.78, sizeScale: 0.95 },
        { kind: 'ring', partId: PART_ID.wheel, weight: 8, center: [-0.95, -0.4, 0.66], scale: [0.3, 0.08, 0.3], rotation: [Math.PI * 0.5, 0, 0], color: SILVER, colorBlend: 0.9, sizeScale: 1.0, paramA: 0.18, paramB: 0.3 },
        { kind: 'ring', partId: PART_ID.wheel, weight: 8, center: [0.95, -0.4, 0.66], scale: [0.3, 0.08, 0.3], rotation: [Math.PI * 0.5, 0, 0], color: SILVER, colorBlend: 0.9, sizeScale: 1.0, paramA: 0.18, paramB: 0.3 },
        { kind: 'ring', partId: PART_ID.wheel, weight: 8, center: [-0.95, -0.4, -0.66], scale: [0.3, 0.08, 0.3], rotation: [Math.PI * 0.5, 0, 0], color: SILVER, colorBlend: 0.9, sizeScale: 1.0, paramA: 0.18, paramB: 0.3 },
        { kind: 'ring', partId: PART_ID.wheel, weight: 8, center: [0.95, -0.4, -0.66], scale: [0.3, 0.08, 0.3], rotation: [Math.PI * 0.5, 0, 0], color: SILVER, colorBlend: 0.9, sizeScale: 1.0, paramA: 0.18, paramB: 0.3 },
      ],
    };
  }
  const isSpace = shapeId === 'spacecraft';
  return {
    shapeId,
    label: MORPH_SHAPE_CATALOG[shapeId].label,
    category: 'object',
    motionProfile: 'vehicle',
    boundsRadius: 2.15,
    headCenter: [0, 0, 0.8],
    source: 'procedural',
    primitives: [
      { kind: 'capsule', partId: PART_ID.body, weight: 28, center: [0, 0, 0], scale: isSpace ? [0.28, 1.15, 0.28] : [0.22, 1.28, 0.22], rotation: [Math.PI * 0.5, 0, 0], color: SILVER, colorBlend: 0.86, sizeScale: 1.0 },
      { kind: 'wing', partId: PART_ID.wing_left, weight: 22, center: [-0.14, 0, -0.05], scale: isSpace ? [1.35, 0.95, 0.06] : [1.65, 0.55, 0.06], rotation: [Math.PI * 0.5, 0, 0], color: VISION_BLUE, colorBlend: 0.78, sizeScale: 0.95, paramA: -1, paramB: 1 },
      { kind: 'wing', partId: PART_ID.wing_right, weight: 22, center: [0.14, 0, -0.05], scale: isSpace ? [1.35, 0.95, 0.06] : [1.65, 0.55, 0.06], rotation: [Math.PI * 0.5, 0, 0], color: VISION_BLUE, colorBlend: 0.78, sizeScale: 0.95, paramA: 1, paramB: 1 },
      { kind: 'cone', partId: PART_ID.tail, weight: 8, center: [0, 0.34, -0.95], scale: [0.06, 0.52, 0.34], color: CYAN, colorBlend: 0.85, sizeScale: 0.95 },
      ...(isSpace
        ? [{ kind: 'flame_lobe' as const, partId: PART_ID.flame, weight: 10, center: [0, 0, -1.42] as [number, number, number], scale: [0.24, 0.72, 0.24] as [number, number, number], rotation: [-Math.PI * 0.5, 0, 0] as [number, number, number], color: AMBER, colorBlend: 0.95, sizeScale: 1.1 }]
        : []),
    ],
  };
}

function buildGenericCatalogShape(shapeId: MorphShapeId, customDescription?: string): ProceduralMeshData {
  switch (shapeId) {
    case 'clock':
      return {
        shapeId,
        label: 'Clock',
        category: 'object',
        motionProfile: 'abstract',
        boundsRadius: 1.75,
        headCenter: [0, 0, 0],
        source: 'procedural',
        primitives: [
          { kind: 'ring', partId: PART_ID.ring, weight: 32, center: [0, 0, 0], scale: [1.38, 0.08, 1.38], rotation: [Math.PI * 0.5, 0, 0], color: GOLD, colorBlend: 0.88, sizeScale: 1.0, paramA: 1.24, paramB: 1.42 },
          { kind: 'box', partId: PART_ID.spiral_arm, weight: 14, center: [0, 0.42, 0.05], scale: [0.06, 0.52, 0.06], color: WHITE, colorBlend: 0.94, sizeScale: 1.05 },
          { kind: 'box', partId: PART_ID.spiral_arm, weight: 14, center: [0.36, 0, 0.05], scale: [0.4, 0.06, 0.06], rotation: [0, 0, -0.35], color: CYAN, colorBlend: 0.92, sizeScale: 1.05 },
          { kind: 'sphere', partId: PART_ID.body, weight: 6, center: [0, 0, 0.06], scale: [0.12, 0.12, 0.12], color: GOLD, colorBlend: 0.96, sizeScale: 1.2 },
        ],
      };
    case 'building':
      return {
        shapeId,
        label: 'Skyscraper',
        category: 'object',
        motionProfile: 'abstract',
        boundsRadius: 2.0,
        headCenter: [0, 0.6, 0],
        source: 'procedural',
        primitives: [
          { kind: 'box', partId: PART_ID.body, weight: 38, center: [0, -0.25, 0], scale: [0.58, 1.15, 0.58], color: VISION_BLUE, colorBlend: 0.72, sizeScale: 0.98 },
          { kind: 'box', partId: PART_ID.body, weight: 18, center: [0, 0.78, 0], scale: [0.36, 0.42, 0.36], color: CYAN, colorBlend: 0.82, sizeScale: 0.96 },
          { kind: 'cone', partId: PART_ID.tail, weight: 10, center: [0, 1.38, 0], scale: [0.14, 0.55, 0.14], color: WHITE, colorBlend: 0.9, sizeScale: 1.05 },
        ],
      };
    case 'tree':
      return {
        shapeId,
        label: 'Tree',
        category: 'nature',
        motionProfile: 'flower',
        boundsRadius: 1.95,
        headCenter: [0, 0.65, 0],
        source: 'procedural',
        primitives: [
          { kind: 'cylinder', partId: PART_ID.body, weight: 18, center: [0, -0.58, 0], scale: [0.18, 0.88, 0.18], color: [0.55, 0.36, 0.22], colorBlend: 0.88, sizeScale: 1.0 },
          { kind: 'sphere', partId: PART_ID.petal, weight: 28, center: [0, 0.48, 0], scale: [0.85, 0.72, 0.85], color: EMERALD, colorBlend: 0.9, sizeScale: 1.0 },
          { kind: 'sphere', partId: PART_ID.petal, weight: 14, center: [-0.46, 0.26, 0.12], scale: [0.52, 0.48, 0.52], color: [0.18, 0.86, 0.62], colorBlend: 0.86, sizeScale: 0.96 },
          { kind: 'sphere', partId: PART_ID.petal, weight: 14, center: [0.46, 0.26, -0.1], scale: [0.52, 0.48, 0.52], color: [0.12, 0.72, 0.54], colorBlend: 0.86, sizeScale: 0.96 },
        ],
      };
    case 'mountain':
      return {
        shapeId,
        label: 'Mountain',
        category: 'nature',
        motionProfile: 'abstract',
        boundsRadius: 2.1,
        headCenter: [0, 0.5, 0],
        source: 'procedural',
        primitives: [
          { kind: 'mountain_peak', partId: PART_ID.body, weight: 38, center: [-0.12, -0.18, 0], scale: [1.35, 1.38, 1.15], color: SLATE, colorBlend: 0.85, sizeScale: 1.0 },
          { kind: 'mountain_peak', partId: PART_ID.body, weight: 24, center: [0.82, -0.35, -0.25], scale: [0.95, 0.95, 0.9], color: VISION_BLUE, colorBlend: 0.68, sizeScale: 0.96 },
          { kind: 'cone', partId: PART_ID.head, weight: 14, center: [-0.12, 0.82, 0], scale: [0.44, 0.46, 0.38], color: WHITE, colorBlend: 0.96, sizeScale: 1.02 },
        ],
      };
    case 'flame':
      return {
        shapeId,
        label: 'Living Flame',
        category: 'nature',
        motionProfile: 'flame',
        boundsRadius: 1.85,
        headCenter: [0, 0.4, 0],
        source: 'procedural',
        primitives: [
          { kind: 'flame_lobe', partId: PART_ID.flame, weight: 34, center: [0, -0.08, 0], scale: [0.68, 1.32, 0.68], color: AMBER, colorBlend: 0.92, sizeScale: 1.05 },
          { kind: 'flame_lobe', partId: PART_ID.flame, weight: 22, center: [0, -0.28, 0.04], scale: [0.42, 0.86, 0.42], color: WHITE, colorBlend: 0.95, sizeScale: 1.1 },
          { kind: 'flame_lobe', partId: PART_ID.flame, weight: 16, center: [-0.22, -0.16, -0.08], scale: [0.36, 0.96, 0.36], rotation: [0, 0, 0.18], color: CRIMSON, colorBlend: 0.9, sizeScale: 1.0 },
          { kind: 'flame_lobe', partId: PART_ID.flame, weight: 16, center: [0.22, -0.16, 0.08], scale: [0.36, 0.96, 0.36], rotation: [0, 0, -0.18], color: CRIMSON, colorBlend: 0.9, sizeScale: 1.0 },
        ],
      };
    case 'torus':
      return {
        shapeId,
        label: 'Torus',
        category: 'abstract',
        motionProfile: 'abstract',
        boundsRadius: 1.9,
        headCenter: [0, 0, 0],
        source: 'procedural',
        primitives: [
          { kind: 'torus', partId: PART_ID.body, weight: 64, center: [0, 0, 0], scale: [1.35, 0.48, 1.35], rotation: [0.42, 0.15, 0], color: VISION_BLUE, colorBlend: 0.18, sizeScale: 1.0, paramA: 1.18, paramB: 0.44 },
        ],
      };
    case 'spiral':
      return {
        shapeId,
        label: 'Spiral',
        category: 'abstract',
        motionProfile: 'galaxy',
        boundsRadius: 1.95,
        headCenter: [0, 0, 0],
        source: 'procedural',
        primitives: [
          { kind: 'spiral_arm', partId: PART_ID.spiral_arm, weight: 32, center: [0, 0, 0], scale: [1.65, 1.25, 1.65], color: CYAN, colorBlend: 0.35, sizeScale: 1.0, paramA: 0, paramB: 3 },
          { kind: 'spiral_arm', partId: PART_ID.spiral_arm, weight: 32, center: [0, 0, 0], scale: [1.65, 1.25, 1.65], color: VISION_VIOLET, colorBlend: 0.35, sizeScale: 1.0, paramA: Math.PI, paramB: 3 },
        ],
      };
    case 'helix':
      return {
        shapeId,
        label: 'Double Helix',
        category: 'abstract',
        motionProfile: 'abstract',
        boundsRadius: 1.95,
        headCenter: [0, 0, 0],
        source: 'procedural',
        primitives: [
          { kind: 'spiral_arm', partId: PART_ID.spiral_arm, weight: 28, center: [0, 0, 0], scale: [0.68, 1.65, 0.68], color: CYAN, colorBlend: 0.78, sizeScale: 1.05, paramA: 0, paramB: 2, paramC: 1 },
          { kind: 'spiral_arm', partId: PART_ID.spiral_arm, weight: 28, center: [0, 0, 0], scale: [0.68, 1.65, 0.68], color: VISION_VIOLET, colorBlend: 0.78, sizeScale: 1.05, paramA: Math.PI, paramB: 2, paramC: 1 },
        ],
      };
    case 'fractal':
      return {
        shapeId,
        label: 'Fractal Lattice',
        category: 'abstract',
        motionProfile: 'abstract',
        boundsRadius: 1.95,
        headCenter: [0, 0, 0],
        source: 'procedural',
        primitives: [
          { kind: 'sphere', partId: PART_ID.body, weight: 18, center: [0, 0, 0], scale: [0.52, 0.52, 0.52], color: WHITE, colorBlend: 0.5, sizeScale: 1.0 },
          ...([
            [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
          ] as Array<[number, number, number]>).map(([x, y, z], i) => ({
            kind: 'sphere' as const,
            partId: PART_ID.halo,
            weight: 8,
            center: [x * 0.92, y * 0.92, z * 0.92] as [number, number, number],
            scale: [0.34, 0.34, 0.34] as [number, number, number],
            color: i % 2 === 0 ? CYAN : VISION_VIOLET,
            colorBlend: 0.62,
            sizeScale: 0.96,
          })),
        ],
      };
    case 'cube':
      return {
        shapeId,
        label: 'Hyper Cube',
        category: 'abstract',
        motionProfile: 'abstract',
        boundsRadius: 1.95,
        headCenter: [0, 0, 0],
        source: 'procedural',
        primitives: [
          { kind: 'box', partId: PART_ID.body, weight: 40, center: [0, 0, 0], scale: [1.05, 1.05, 1.05], color: VISION_BLUE, colorBlend: 0.25, sizeScale: 0.95 },
          { kind: 'box', partId: PART_ID.halo, weight: 24, center: [0, 0, 0], scale: [0.55, 0.55, 0.55], rotation: [0.55, 0.65, 0.2], color: CYAN, colorBlend: 0.45, sizeScale: 1.05 },
        ],
      };
    case 'custom':
    default: {
      // Honest keyword-driven geometric sculpture synthesizer for original user descriptions
      const desc = (customDescription || 'abstract form').toLowerCase();
      const prims: GeometryPrimitive[] = [
        { kind: 'sphere', partId: PART_ID.body, weight: 24, center: [0, 0, 0], scale: [0.68, 0.68, 0.68], color: VISION_BLUE, colorBlend: 0.28, sizeScale: 1.0 },
      ];
      if (/wing|fly|bird|angel/.test(desc)) {
        prims.push(
          { kind: 'wing', partId: PART_ID.wing_left, weight: 20, center: [-0.2, 0.1, 0], scale: [1.45, 0.72, 0.1], color: CYAN, colorBlend: 0.65, sizeScale: 0.95, paramA: -1, paramB: 1 },
          { kind: 'wing', partId: PART_ID.wing_right, weight: 20, center: [0.2, 0.1, 0], scale: [1.45, 0.72, 0.1], color: CYAN, colorBlend: 0.65, sizeScale: 0.95, paramA: 1, paramB: 1 },
        );
      }
      if (/ring|crown|halo|orbit/.test(desc)) {
        prims.push(
          { kind: 'ring', partId: PART_ID.ring, weight: 18, center: [0, 0.15, 0], scale: [1.52, 0.05, 1.52], rotation: [0.42, 0, 0.2], color: GOLD, colorBlend: 0.72, sizeScale: 0.95, paramA: 1.25, paramB: 1.52 },
        );
      }
      if (/star|crystal|spike|pyramid|gem/.test(desc)) {
        prims.push(
          { kind: 'cone', partId: PART_ID.head, weight: 14, center: [0, 0.92, 0], scale: [0.45, 0.75, 0.45], color: CYAN, colorBlend: 0.72, sizeScale: 1.0 },
          { kind: 'cone', partId: PART_ID.tail, weight: 14, center: [0, -0.92, 0], scale: [0.45, 0.75, 0.45], rotation: [Math.PI, 0, 0], color: VISION_VIOLET, colorBlend: 0.72, sizeScale: 1.0 },
        );
      }
      if (/heart|love/.test(desc)) {
        prims.length = 0;
        prims.push(
          { kind: 'sphere', partId: PART_ID.body, weight: 18, center: [-0.42, 0.28, 0], scale: [0.54, 0.54, 0.44], color: PINK, colorBlend: 0.92, sizeScale: 1.0 },
          { kind: 'sphere', partId: PART_ID.body, weight: 18, center: [0.42, 0.28, 0], scale: [0.54, 0.54, 0.44], color: PINK, colorBlend: 0.92, sizeScale: 1.0 },
          { kind: 'cone', partId: PART_ID.body, weight: 22, center: [0, -0.46, 0], scale: [0.88, 1.05, 0.52], rotation: [Math.PI, 0, 0], color: CRIMSON, colorBlend: 0.88, sizeScale: 1.0 },
        );
      }
      if (prims.length === 1) {
        prims.push(
          { kind: 'torus', partId: PART_ID.ring, weight: 18, center: [0, 0, 0], scale: [1.3, 0.26, 1.3], rotation: [0.5, 0.3, 0], color: CYAN, colorBlend: 0.52, sizeScale: 0.95, paramA: 1.15, paramB: 0.2 },
        );
      }
      return {
        shapeId: 'custom',
        label: customDescription
          ? customDescription.slice(0, 32).replace(/^\w/, (c) => c.toUpperCase())
          : 'Custom Form',
        category: 'custom',
        motionProfile: 'abstract',
        primitives: prims,
        boundsRadius: 2.0,
        headCenter: [0, 0.2, 0],
        source: 'fallback',
        note: 'Generated procedurally from descriptive geometry primitives (external mesh generation API not configured).',
      };
    }
  }
}

export class ShapeGenerationEngine {
  /**
   * Acquires or generates validated multi-part 3D geometry for any supported shape.
   * Async-safe and supports AbortSignal cancellation cleanly.
   */
  public async generate(
    shapeId: MorphShapeId,
    options?: { customDescription?: string; signal?: AbortSignal },
  ): Promise<ProceduralMeshData> {
    if (options?.signal?.aborted) {
      throw new DOMException('Shape generation cancelled.', 'AbortError');
    }

    switch (shapeId) {
      case 'atomic_sphere':
        return {
          shapeId: 'atomic_sphere',
          label: 'Atomic Sphere',
          category: 'atomic',
          motionProfile: 'atomic',
          boundsRadius: 1.4,
          headCenter: [0, 0, 0],
          source: 'procedural',
          primitives: [
            { kind: 'sphere', partId: PART_ID.body, weight: 1, center: [0, 0, 0], scale: [1.13, 1.13, 1.13], color: VISION_BLUE, colorBlend: 0, sizeScale: 1.0 },
          ],
        };
      case 'panda':
        return buildPanda();
      case 'butterfly':
        return buildButterfly();
      case 'dragon':
        return buildDragon();
      case 'galaxy':
        return buildGalaxy();
      case 'planet':
        return buildPlanet();
      case 'flower':
        return buildFlower();
      case 'eagle':
        return buildEagle();
      case 'tiger':
      case 'wolf':
      case 'elephant':
      case 'cat':
      case 'dog':
        return buildQuadruped(shapeId);
      case 'face':
        return buildFace();
      case 'silhouette':
        return buildSilhouette();
      case 'car':
      case 'aircraft':
      case 'spacecraft':
        return buildVehicle(shapeId);
      default:
        return buildGenericCatalogShape(shapeId, options?.customDescription);
    }
  }
}
