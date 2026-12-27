import {
  PART_ID,
  type GeometryPrimitive,
  type MorphShapeId,
  type ProceduralMeshData,
} from './types';

// Palette helpers (sRGB 0..1)
const VISION_BLUE: [number, number, number] = [0.24, 0.56, 0.98];
const VISION_VIOLET: [number, number, number] = [0.54, 0.28, 0.96];
const CYAN: [number, number, number] = [0.12, 0.84, 0.96];
const AMBER: [number, number, number] = [0.98, 0.64, 0.14];
const GOLD: [number, number, number] = [1.0, 0.84, 0.38];
const EMERALD: [number, number, number] = [0.14, 0.82, 0.56];
const CRIMSON: [number, number, number] = [0.94, 0.26, 0.3];
const SILVER: [number, number, number] = [0.78, 0.85, 0.94];
const SLATE: [number, number, number] = [0.42, 0.48, 0.6];
const PINK: [number, number, number] = [0.96, 0.46, 0.72];
const WHITE: [number, number, number] = [0.95, 0.97, 1.0];
const DARK_HAIR: [number, number, number] = [0.16, 0.19, 0.28];
const SKIN_LUM: [number, number, number] = [0.82, 0.87, 0.98];
const SKIN_WARM: [number, number, number] = [0.9, 0.74, 0.62];

function parseColorCue(desc: string, fallback: [number, number, number]): [number, number, number] {
  if (/\b(?:crimson|red|scarlet|ruby|blood)\b/.test(desc)) return CRIMSON;
  if (/\b(?:gold|golden|yellow|sun)\b/.test(desc)) return GOLD;
  if (/\b(?:amber|orange|copper|bronze|fire)\b/.test(desc)) return AMBER;
  if (/\b(?:emerald|green|jade|forest|leaf)\b/.test(desc)) return EMERALD;
  if (/\b(?:cyan|aqua|ice|frost|teal)\b/.test(desc)) return CYAN;
  if (/\b(?:violet|purple|lavender|amethyst)\b/.test(desc)) return VISION_VIOLET;
  if (/\b(?:pink|rose|magenta|coral)\b/.test(desc)) return PINK;
  if (/\b(?:silver|chrome|steel|grey|gray|platinum)\b/.test(desc)) return SILVER;
  if (/\b(?:white|pearl|snow|moon|ivory)\b/.test(desc)) return WHITE;
  if (/\b(?:blue|sapphire|cobalt|ocean|azure)\b/.test(desc)) return VISION_BLUE;
  return fallback;
}

/**
 * Full-body anatomically proportioned living particle human figure.
 * Total height ~3.2 units (feet at y=-1.58, crown at y=+1.62), facing +Z.
 * Retains expressive face parts (blinking eyes, speech-synced mouth) AND
 * upper-body/arm articulation while staying strongly tinted by Navarasa colour alchemy.
 */
export function buildFullBodyHuman(
  variant: 'man' | 'woman' | 'human' | 'silhouette',
  customDescription?: string,
): ProceduralMeshData {
  const desc = (customDescription ?? '').toLowerCase();
  const isMan = variant === 'man';
  const isWoman = variant === 'woman';
  const isSilhouette = variant === 'silhouette';

  const hasCape = /\b(?:cape|cloak|robe|wizard|hero|superhero|knight)\b/.test(desc);
  const hasArmor = /\b(?:armor|armour|warrior|knight|samurai|mech|soldier)\b/.test(desc);
  const hasDress = isWoman && /\b(?:dress|gown|skirt|queen|princess|goddess)\b/.test(desc);
  const isWaving = /\b(?:wav(?:e|ing)|hello|hi|salute|raise(?:d)?\s*hand)\b/.test(desc);

  // Subtle luminous colour balance: enough blend for recognizable head/hair/suit contrast,
  // low enough on body so Navarasa emotional alchemy flows vividly across the human form!
  const bodyPrimary = parseColorCue(desc, isMan ? VISION_BLUE : isWoman ? CYAN : VISION_BLUE);
  const bodyAccent = isWoman ? VISION_VIOLET : isMan ? CYAN : VISION_VIOLET;
  const skinCol = isSilhouette ? bodyPrimary : SKIN_LUM;
  const hairCol = parseColorCue(desc, isWoman ? VISION_VIOLET : DARK_HAIR);
  const bodyBlend = isSilhouette ? 0.16 : 0.44;

  const shoulderW = isMan ? 0.56 : isWoman ? 0.42 : 0.48;
  const chestSx = isMan ? 0.36 : isWoman ? 0.27 : 0.31;
  const chestSz = isMan ? 0.21 : isWoman ? 0.19 : 0.2;
  const waistSx = isMan ? 0.28 : isWoman ? 0.21 : 0.24;
  const hipSx = isMan ? 0.29 : isWoman ? 0.31 : 0.29;
  const armThick = isMan ? 0.1 : isWoman ? 0.08 : 0.09;
  const legThick = isMan ? 0.135 : isWoman ? 0.118 : 0.125;

  const headY = 1.28;
  const primitives: GeometryPrimitive[] = [
    // --- Head, jaw, face features (all anchored to headCenter [0, 1.28, 0.02]) ---
    { kind: 'ellipsoid', partId: PART_ID.head, weight: 18, center: [0, headY, 0.02], scale: [0.23, 0.28, 0.25], color: skinCol, colorBlend: isSilhouette ? 0.22 : 0.58, sizeScale: 1.0 },
    // Jaw / chin definition
    { kind: 'ellipsoid', partId: PART_ID.head, weight: 5, center: [0, headY - 0.14, 0.09], scale: [isMan ? 0.16 : 0.13, 0.13, 0.16], color: skinCol, colorBlend: isSilhouette ? 0.2 : 0.55, sizeScale: 0.96 },
    // Ears
    { kind: 'ellipsoid', partId: PART_ID.ear_left, weight: 1.2, center: [-0.225, headY - 0.01, 0.0], scale: [0.035, 0.07, 0.045], color: skinCol, colorBlend: 0.45, sizeScale: 0.92 },
    { kind: 'ellipsoid', partId: PART_ID.ear_right, weight: 1.2, center: [0.225, headY - 0.01, 0.0], scale: [0.035, 0.07, 0.045], color: skinCol, colorBlend: 0.45, sizeScale: 0.92 },
    // Crisp blinking eyes + subtle brow ridge
    { kind: 'arc', partId: PART_ID.dark_marking, weight: 1.2, center: [-0.085, headY + 0.08, 0.24], scale: [0.055, 0.014, 0.02], color: SILVER, colorBlend: 0.65, sizeScale: 1.0 },
    { kind: 'arc', partId: PART_ID.dark_marking, weight: 1.2, center: [0.085, headY + 0.08, 0.24], scale: [0.055, 0.014, 0.02], color: SILVER, colorBlend: 0.65, sizeScale: 1.0 },
    { kind: 'sphere', partId: PART_ID.eye_left, weight: 1.6, center: [-0.085, headY + 0.035, 0.248], scale: [0.036, 0.024, 0.022], color: WHITE, colorBlend: 0.94, sizeScale: 1.28 },
    { kind: 'sphere', partId: PART_ID.eye_right, weight: 1.6, center: [0.085, headY + 0.035, 0.248], scale: [0.036, 0.024, 0.022], color: WHITE, colorBlend: 0.94, sizeScale: 1.28 },
    // Nose bridge
    { kind: 'capsule', partId: PART_ID.nose, weight: 1.4, center: [0, headY - 0.015, 0.268], scale: [0.022, 0.055, 0.028], rotation: [0.22, 0, 0], color: WHITE, colorBlend: 0.6, sizeScale: 0.96 },
    // Speech-synced mouth arc
    { kind: 'arc', partId: PART_ID.mouth, weight: 2.0, center: [0, headY - 0.115, 0.238], scale: [0.085, 0.024, 0.022], rotation: [0, 0, Math.PI], color: CYAN, colorBlend: 0.85, sizeScale: 1.15 },

    // Hairstyle (crisp silhouette differentiator for man vs woman)
    isWoman
      ? { kind: 'ellipsoid', partId: PART_ID.head, weight: 8, center: [0, headY + 0.12, -0.05], scale: [0.265, 0.23, 0.25], color: hairCol, colorBlend: 0.62, sizeScale: 0.98 }
      : { kind: 'ellipsoid', partId: PART_ID.head, weight: 6, center: [0, headY + 0.18, -0.02], scale: [0.238, 0.14, 0.24], color: hairCol, colorBlend: 0.62, sizeScale: 0.98 },

    // --- Neck & Trapezius / Collar ---
    { kind: 'cylinder', partId: PART_ID.upper_body, weight: 4, center: [0, 0.95, 0.0], scale: [isMan ? 0.105 : 0.082, 0.13, isMan ? 0.105 : 0.082], color: skinCol, colorBlend: 0.35, sizeScale: 0.95 },

    // --- Broad Shoulders & Sculpted Torso (Chest + Ribcage + Waist + Pelvis) ---
    { kind: 'ellipsoid', partId: PART_ID.upper_body, weight: 9, center: [-shoulderW * 0.68, 0.78, 0.0], scale: [0.16, 0.13, 0.14], color: bodyPrimary, colorBlend: bodyBlend, sizeScale: 1.0 },
    { kind: 'ellipsoid', partId: PART_ID.upper_body, weight: 9, center: [shoulderW * 0.68, 0.78, 0.0], scale: [0.16, 0.13, 0.14], color: bodyPrimary, colorBlend: bodyBlend, sizeScale: 1.0 },
    // Upper chest / pectorals / clavicle span
    { kind: 'ellipsoid', partId: PART_ID.upper_body, weight: 22, center: [0, 0.62, 0.01], scale: [chestSx, 0.3, chestSz], color: bodyPrimary, colorBlend: bodyBlend, sizeScale: 1.0 },
    // Subtle luminous core emblem in chest (VISION's living heart)
    { kind: 'sphere', partId: PART_ID.upper_body, weight: 2.5, center: [0, 0.64, chestSz + 0.02], scale: [0.068, 0.068, 0.03], color: CYAN, colorBlend: 0.4, sizeScale: 1.25 },
    // Tapered abdomen / waist
    { kind: 'cylinder', partId: PART_ID.body, weight: 14, center: [0, 0.24, 0.0], scale: [waistSx, 0.24, isMan ? 0.18 : 0.16], color: bodyPrimary, colorBlend: bodyBlend, sizeScale: 0.98 },
    // Pelvis / hips
    { kind: 'ellipsoid', partId: PART_ID.body, weight: 12, center: [0, -0.02, 0.0], scale: [hipSx, 0.17, 0.19], color: bodyAccent, colorBlend: bodyBlend * 0.85, sizeScale: 0.98 },

    // --- Left Arm (shoulder -> upper arm -> elbow -> forearm -> hand; negative Z tilts outward-down on -X side) ---
    { kind: 'capsule', partId: PART_ID.arm_left, weight: 7.5, center: [-shoulderW * 0.84, 0.44, 0.01], scale: [armThick, 0.23, armThick], rotation: [0.02, 0, -0.14], color: bodyPrimary, colorBlend: bodyBlend, sizeScale: 0.98 },
    { kind: 'capsule', partId: PART_ID.arm_left, weight: 6.5, center: [-shoulderW * 0.93, -0.02, 0.06], scale: [armThick * 0.84, 0.21, armThick * 0.84], rotation: [-0.14, 0, -0.06], color: bodyAccent, colorBlend: bodyBlend * 0.9, sizeScale: 0.96 },
    { kind: 'ellipsoid', partId: PART_ID.arm_left, weight: 2.4, center: [-shoulderW * 0.96, -0.34, 0.1], scale: [0.06, 0.1, 0.04], color: skinCol, colorBlend: 0.45, sizeScale: 0.96 },

    // --- Right Arm (relaxed athletic pose OR raised greeting wave; positive Z tilts outward-down on +X side) ---
    isWaving
      ? { kind: 'capsule', partId: PART_ID.arm_right, weight: 7.5, center: [shoulderW * 0.95, 0.95, 0.05], scale: [armThick, 0.23, armThick], rotation: [0.08, 0, -0.92], color: bodyPrimary, colorBlend: bodyBlend, sizeScale: 0.98 }
      : { kind: 'capsule', partId: PART_ID.arm_right, weight: 7.5, center: [shoulderW * 0.84, 0.44, 0.01], scale: [armThick, 0.23, armThick], rotation: [0.02, 0, 0.14], color: bodyPrimary, colorBlend: bodyBlend, sizeScale: 0.98 },
    isWaving
      ? { kind: 'capsule', partId: PART_ID.arm_right, weight: 6.5, center: [shoulderW * 1.24, 1.32, 0.1], scale: [armThick * 0.84, 0.21, armThick * 0.84], rotation: [0, 0, -0.2], color: bodyAccent, colorBlend: bodyBlend * 0.9, sizeScale: 0.96 }
      : { kind: 'capsule', partId: PART_ID.arm_right, weight: 6.5, center: [shoulderW * 0.93, -0.02, 0.06], scale: [armThick * 0.84, 0.21, armThick * 0.84], rotation: [-0.14, 0, 0.06], color: bodyAccent, colorBlend: bodyBlend * 0.9, sizeScale: 0.96 },
    isWaving
      ? { kind: 'ellipsoid', partId: PART_ID.arm_right, weight: 2.4, center: [shoulderW * 1.3, 1.58, 0.1], scale: [0.06, 0.1, 0.04], color: skinCol, colorBlend: 0.45, sizeScale: 0.96 }
      : { kind: 'ellipsoid', partId: PART_ID.arm_right, weight: 2.4, center: [shoulderW * 0.96, -0.34, 0.1], scale: [0.06, 0.1, 0.04], color: skinCol, colorBlend: 0.45, sizeScale: 0.96 },

    // --- Left & Right Legs (thighs, knees, calves, grounded feet in natural stance) ---
    { kind: 'capsule', partId: PART_ID.limb, weight: 10, center: [-0.2, -0.46, 0.0], scale: [legThick, 0.34, legThick], rotation: [0.02, 0, 0.04], color: bodyPrimary, colorBlend: bodyBlend, sizeScale: 0.98 },
    { kind: 'capsule', partId: PART_ID.limb, weight: 10, center: [0.2, -0.46, 0.0], scale: [legThick, 0.34, legThick], rotation: [0.02, 0, -0.04], color: bodyPrimary, colorBlend: bodyBlend, sizeScale: 0.98 },
    { kind: 'capsule', partId: PART_ID.limb, weight: 8.5, center: [-0.22, -1.08, -0.02], scale: [legThick * 0.78, 0.32, legThick * 0.78], rotation: [-0.02, 0, 0.02], color: bodyAccent, colorBlend: bodyBlend * 0.85, sizeScale: 0.96 },
    { kind: 'capsule', partId: PART_ID.limb, weight: 8.5, center: [0.22, -1.08, -0.02], scale: [legThick * 0.78, 0.32, legThick * 0.78], rotation: [-0.02, 0, -0.02], color: bodyAccent, colorBlend: bodyBlend * 0.85, sizeScale: 0.96 },
    // Grounded feet facing +Z
    { kind: 'ellipsoid', partId: PART_ID.limb, weight: 3.5, center: [-0.23, -1.48, 0.08], scale: [0.1, 0.065, 0.2], color: SILVER, colorBlend: 0.55, sizeScale: 0.96 },
    { kind: 'ellipsoid', partId: PART_ID.limb, weight: 3.5, center: [0.23, -1.48, 0.08], scale: [0.1, 0.065, 0.2], color: SILVER, colorBlend: 0.55, sizeScale: 0.96 },

    // Subtle energy aura ring framing the standing human figure
    { kind: 'ring', partId: PART_ID.halo, weight: 4, center: [0, 0.12, -0.22], scale: [1.12, 0.04, 1.12], rotation: [Math.PI * 0.5, 0, 0], color: bodyPrimary, colorBlend: 0.05, sizeScale: 0.65, paramA: 1.04, paramB: 1.16 },
  ];

  // Woman flowing hair drape behind shoulders
  if (isWoman) {
    primitives.push(
      { kind: 'capsule', partId: PART_ID.head, weight: 6, center: [-0.24, 1.06, -0.12], scale: [0.09, 0.28, 0.1], rotation: [0.15, 0, 0.12], color: hairCol, colorBlend: 0.62, sizeScale: 0.95 },
      { kind: 'capsule', partId: PART_ID.head, weight: 6, center: [0.24, 1.06, -0.12], scale: [0.09, 0.28, 0.1], rotation: [0.15, 0, -0.12], color: hairCol, colorBlend: 0.62, sizeScale: 0.95 },
    );
  }

  // Optional flowing dress/gown skirt
  if (hasDress) {
    primitives.push({
      kind: 'cone',
      partId: PART_ID.body,
      weight: 22,
      center: [0, -0.72, 0.0],
      scale: [0.68, 1.38, 0.52],
      color: bodyAccent,
      colorBlend: 0.45,
      sizeScale: 0.98,
    });
  }

  // Optional cape/cloak silhouette
  if (hasCape) {
    primitives.push({
      kind: 'wing',
      partId: PART_ID.tail,
      weight: 14,
      center: [0, 0.02, -0.26],
      scale: [0.95, 1.55, 0.06],
      rotation: [0.08, 0, 0],
      color: parseColorCue(desc, CRIMSON),
      colorBlend: 0.58,
      sizeScale: 0.95,
      paramA: 0,
      paramB: -1,
    });
  }

  // Optional shoulder pauldrons / armor plates
  if (hasArmor) {
    primitives.push(
      { kind: 'ellipsoid', partId: PART_ID.upper_body, weight: 5, center: [-shoulderW * 0.85, 0.88, 0.02], scale: [0.22, 0.14, 0.18], rotation: [0, 0, 0.25], color: SILVER, colorBlend: 0.72, sizeScale: 1.02 },
      { kind: 'ellipsoid', partId: PART_ID.upper_body, weight: 5, center: [shoulderW * 0.85, 0.88, 0.02], scale: [0.22, 0.14, 0.18], rotation: [0, 0, -0.25], color: SILVER, colorBlend: 0.72, sizeScale: 1.02 },
    );
  }

  const label =
    variant === 'man'
      ? 'Human Man'
      : variant === 'woman'
        ? 'Human Woman'
        : variant === 'silhouette'
          ? 'Humanoid Silhouette'
          : 'Human Figure';

  return {
    shapeId: variant,
    label,
    category: 'humanoid',
    motionProfile: 'humanoid',
    primitives,
    boundsRadius: 1.95,
    headCenter: [0, headY, 0.02],
    source: 'procedural',
    note: isSilhouette
      ? 'Full-body living humanoid particle silhouette.'
      : `Full-body articulated ${label.toLowerCase()} with head, face, torso, arms, hands, legs, and speech-synced motion.`,
  };
}

export function buildRobot(customDescription?: string): ProceduralMeshData {
  const base = buildFullBodyHuman('man', customDescription);
  const primitives: GeometryPrimitive[] = [
    ...base.primitives.filter((p) => p.partId !== PART_ID.ear_left && p.partId !== PART_ID.ear_right && p.partId !== PART_ID.eye_left && p.partId !== PART_ID.eye_right),
    // Sleek robotic visor band
    { kind: 'box', partId: PART_ID.eye_left, weight: 3.5, center: [0, 1.31, 0.25], scale: [0.16, 0.036, 0.04], color: CYAN, colorBlend: 0.92, sizeScale: 1.25 },
    // Armored chest plate + glowing arc reactor core
    { kind: 'box', partId: PART_ID.upper_body, weight: 8, center: [0, 0.62, 0.15], scale: [0.3, 0.22, 0.1], color: SILVER, colorBlend: 0.78, sizeScale: 1.0 },
    { kind: 'ring', partId: PART_ID.upper_body, weight: 3, center: [0, 0.64, 0.25], scale: [0.1, 0.1, 0.03], rotation: [Math.PI * 0.5, 0, 0], color: CYAN, colorBlend: 0.95, sizeScale: 1.15, paramA: 0.05, paramB: 0.1 },
    // Head antenna fins
    { kind: 'cone', partId: PART_ID.ear_left, weight: 1.6, center: [-0.24, 1.38, -0.02], scale: [0.035, 0.22, 0.035], rotation: [-0.2, 0, 0.35], color: SILVER, colorBlend: 0.85, sizeScale: 1.0 },
    { kind: 'cone', partId: PART_ID.ear_right, weight: 1.6, center: [0.24, 1.38, -0.02], scale: [0.035, 0.22, 0.035], rotation: [-0.2, 0, -0.35], color: SILVER, colorBlend: 0.85, sizeScale: 1.0 },
  ];
  return {
    shapeId: 'robot',
    label: 'Robot',
    category: 'humanoid',
    motionProfile: 'humanoid',
    primitives,
    boundsRadius: 1.95,
    headCenter: [0, 1.28, 0.02],
    source: 'procedural',
  };
}

export function buildAngel(customDescription?: string): ProceduralMeshData {
  const base = buildFullBodyHuman('woman', `${customDescription ?? ''} dress`);
  const primitives: GeometryPrimitive[] = [
    ...base.primitives,
    // Radiant golden halo floating above crown
    { kind: 'ring', partId: PART_ID.halo, weight: 5, center: [0, 1.72, 0.0], scale: [0.36, 0.04, 0.36], rotation: [0.14, 0, 0], color: GOLD, colorBlend: 0.92, sizeScale: 1.05, paramA: 0.28, paramB: 0.36 },
    // Sweeping luminous feathered wings
    { kind: 'wing', partId: PART_ID.wing_left, weight: 22, center: [-0.28, 0.64, -0.16], scale: [1.55, 1.15, 0.1], color: WHITE, colorBlend: 0.72, sizeScale: 0.96, paramA: -1, paramB: 1 },
    { kind: 'wing', partId: PART_ID.wing_right, weight: 22, center: [0.28, 0.64, -0.16], scale: [1.55, 1.15, 0.1], color: WHITE, colorBlend: 0.72, sizeScale: 0.96, paramA: 1, paramB: 1 },
  ];
  return {
    shapeId: 'angel',
    label: 'Angel',
    category: 'humanoid',
    motionProfile: 'dragon',
    primitives,
    boundsRadius: 2.3,
    headCenter: [0, 1.28, 0.02],
    source: 'procedural',
  };
}

export function buildLion(): ProceduralMeshData {
  const primitives: GeometryPrimitive[] = [
    { kind: 'ellipsoid', partId: PART_ID.body, weight: 26, center: [0, -0.32, -0.05], scale: [0.46, 0.44, 0.78], color: AMBER, colorBlend: 0.86, sizeScale: 1.0 },
    // Iconic radial golden mane
    { kind: 'torus', partId: PART_ID.dark_marking, weight: 18, center: [0, 0.38, 0.42], scale: [0.64, 0.64, 0.22], color: [0.76, 0.42, 0.12], colorBlend: 0.92, sizeScale: 1.05, paramA: 0.48, paramB: 0.2 },
    { kind: 'sphere', partId: PART_ID.head, weight: 16, center: [0, 0.38, 0.56], scale: [0.38, 0.36, 0.38], color: GOLD, colorBlend: 0.88, sizeScale: 1.02 },
    { kind: 'sphere', partId: PART_ID.ear_left, weight: 3, center: [-0.28, 0.7, 0.48], scale: [0.1, 0.1, 0.08], color: AMBER, colorBlend: 0.9, sizeScale: 1.0 },
    { kind: 'sphere', partId: PART_ID.ear_right, weight: 3, center: [0.28, 0.7, 0.48], scale: [0.1, 0.1, 0.08], color: AMBER, colorBlend: 0.9, sizeScale: 1.0 },
    { kind: 'sphere', partId: PART_ID.eye_left, weight: 1.8, center: [-0.14, 0.44, 0.88], scale: [0.05, 0.045, 0.035], color: WHITE, colorBlend: 0.96, sizeScale: 1.25 },
    { kind: 'sphere', partId: PART_ID.eye_right, weight: 1.8, center: [0.14, 0.44, 0.88], scale: [0.05, 0.045, 0.035], color: WHITE, colorBlend: 0.96, sizeScale: 1.25 },
    { kind: 'ellipsoid', partId: PART_ID.nose, weight: 1.8, center: [0, 0.3, 0.92], scale: [0.08, 0.055, 0.05], color: DARK_HAIR, colorBlend: 0.96, sizeScale: 1.1 },
    { kind: 'arc', partId: PART_ID.mouth, weight: 2, center: [0, 0.22, 0.88], scale: [0.14, 0.05, 0.04], rotation: [0, 0, Math.PI], color: DARK_HAIR, colorBlend: 0.92, sizeScale: 1.1 },
    // 4 athletic legs
    { kind: 'capsule', partId: PART_ID.limb, weight: 6, center: [-0.32, -0.84, 0.42], scale: [0.13, 0.38, 0.13], color: AMBER, colorBlend: 0.88, sizeScale: 1.0 },
    { kind: 'capsule', partId: PART_ID.limb, weight: 6, center: [0.32, -0.84, 0.42], scale: [0.13, 0.38, 0.13], color: AMBER, colorBlend: 0.88, sizeScale: 1.0 },
    { kind: 'capsule', partId: PART_ID.limb, weight: 6, center: [-0.32, -0.84, -0.48], scale: [0.14, 0.38, 0.14], color: AMBER, colorBlend: 0.88, sizeScale: 1.0 },
    { kind: 'capsule', partId: PART_ID.limb, weight: 6, center: [0.32, -0.84, -0.48], scale: [0.14, 0.38, 0.14], color: AMBER, colorBlend: 0.88, sizeScale: 1.0 },
    // Sweeping tail + dark tuft
    { kind: 'capsule', partId: PART_ID.tail, weight: 4, center: [0, -0.1, -0.9], scale: [0.05, 0.5, 0.05], rotation: [-0.7, 0, 0], color: AMBER, colorBlend: 0.88, sizeScale: 0.96 },
    { kind: 'sphere', partId: PART_ID.tail, weight: 2, center: [0, 0.24, -1.24], scale: [0.11, 0.14, 0.11], color: DARK_HAIR, colorBlend: 0.92, sizeScale: 1.05 },
  ];
  return { shapeId: 'lion', label: 'Lion', category: 'animal', motionProfile: 'quadruped', primitives, boundsRadius: 2.0, headCenter: [0, 0.38, 0.56], source: 'procedural' };
}

export function buildHorse(customDescription?: string): ProceduralMeshData {
  const isUnicorn = /\bunicorn\b/i.test(customDescription ?? '');
  const isPegasus = /\bpegasus\b/i.test(customDescription ?? '');
  const bodyCol = parseColorCue((customDescription ?? '').toLowerCase(), isUnicorn ? WHITE : [0.76, 0.62, 0.46]);
  const primitives: GeometryPrimitive[] = [
    // Barrel torso
    { kind: 'ellipsoid', partId: PART_ID.body, weight: 28, center: [0, 0.02, -0.05], scale: [0.42, 0.44, 0.92], color: bodyCol, colorBlend: 0.8, sizeScale: 1.0 },
    // Arched neck
    { kind: 'capsule', partId: PART_ID.upper_body, weight: 12, center: [0, 0.66, 0.68], scale: [0.22, 0.46, 0.24], rotation: [0.42, 0, 0], color: bodyCol, colorBlend: 0.82, sizeScale: 1.0 },
    // Elongated equine head + muzzle
    { kind: 'ellipsoid', partId: PART_ID.head, weight: 12, center: [0, 1.02, 1.05], scale: [0.19, 0.2, 0.42], rotation: [0.55, 0, 0], color: bodyCol, colorBlend: 0.84, sizeScale: 1.0 },
    { kind: 'cone', partId: PART_ID.ear_left, weight: 2, center: [-0.14, 1.28, 0.84], scale: [0.06, 0.2, 0.06], rotation: [0.1, 0, 0.18], color: bodyCol, colorBlend: 0.88, sizeScale: 1.0 },
    { kind: 'cone', partId: PART_ID.ear_right, weight: 2, center: [0.14, 1.28, 0.84], scale: [0.06, 0.2, 0.06], rotation: [0.1, 0, -0.18], color: bodyCol, colorBlend: 0.88, sizeScale: 1.0 },
    { kind: 'sphere', partId: PART_ID.eye_left, weight: 1.2, center: [-0.16, 1.08, 0.98], scale: [0.04, 0.04, 0.03], color: WHITE, colorBlend: 0.95, sizeScale: 1.25 },
    { kind: 'sphere', partId: PART_ID.eye_right, weight: 1.2, center: [0.16, 1.08, 0.98], scale: [0.04, 0.04, 0.03], color: WHITE, colorBlend: 0.95, sizeScale: 1.25 },
    // Flowing mane along neck
    { kind: 'wing', partId: PART_ID.dark_marking, weight: 7, center: [0, 0.82, 0.44], scale: [0.08, 0.56, 0.26], rotation: [0.45, Math.PI * 0.5, 0], color: isUnicorn ? PINK : DARK_HAIR, colorBlend: 0.86, sizeScale: 0.96, paramA: 0, paramB: 1 },
    // 4 long slender legs
    { kind: 'capsule', partId: PART_ID.limb, weight: 6, center: [-0.28, -0.78, 0.58], scale: [0.085, 0.58, 0.095], color: bodyCol, colorBlend: 0.82, sizeScale: 0.98 },
    { kind: 'capsule', partId: PART_ID.limb, weight: 6, center: [0.28, -0.78, 0.58], scale: [0.085, 0.58, 0.095], color: bodyCol, colorBlend: 0.82, sizeScale: 0.98 },
    { kind: 'capsule', partId: PART_ID.limb, weight: 6, center: [-0.28, -0.78, -0.68], scale: [0.095, 0.58, 0.11], color: bodyCol, colorBlend: 0.82, sizeScale: 0.98 },
    { kind: 'capsule', partId: PART_ID.limb, weight: 6, center: [0.28, -0.78, -0.68], scale: [0.095, 0.58, 0.11], color: bodyCol, colorBlend: 0.82, sizeScale: 0.98 },
    // Sweeping tail
    { kind: 'flame_lobe', partId: PART_ID.tail, weight: 9, center: [0, -0.22, -1.16], scale: [0.16, 0.68, 0.18], rotation: [Math.PI + 0.35, 0, 0], color: isUnicorn ? CYAN : DARK_HAIR, colorBlend: 0.84, sizeScale: 0.95 },
  ];
  if (isUnicorn) {
    primitives.push({ kind: 'cone', partId: PART_ID.halo, weight: 4, center: [0, 1.38, 1.18], scale: [0.055, 0.52, 0.055], rotation: [0.65, 0, 0], color: GOLD, colorBlend: 0.95, sizeScale: 1.1 });
  }
  if (isPegasus) {
    primitives.push(
      { kind: 'wing', partId: PART_ID.wing_left, weight: 20, center: [-0.34, 0.42, 0.05], scale: [1.55, 0.85, 0.08], color: WHITE, colorBlend: 0.84, sizeScale: 0.96, paramA: -1, paramB: 1 },
      { kind: 'wing', partId: PART_ID.wing_right, weight: 20, center: [0.34, 0.42, 0.05], scale: [1.55, 0.85, 0.08], color: WHITE, colorBlend: 0.84, sizeScale: 0.96, paramA: 1, paramB: 1 },
    );
  }
  return {
    shapeId: 'horse',
    label: isUnicorn ? 'Unicorn' : isPegasus ? 'Pegasus' : 'Horse',
    category: 'animal',
    motionProfile: isPegasus ? 'bird' : 'quadruped',
    primitives,
    boundsRadius: 2.25,
    headCenter: [0, 1.02, 1.05],
    source: 'procedural',
  };
}

export function buildAquatic(shapeId: 'whale' | 'shark' | 'dolphin'): ProceduralMeshData {
  const isWhale = shapeId === 'whale';
  const isShark = shapeId === 'shark';
  const col = isWhale ? [0.16, 0.42, 0.82] as [number, number, number] : isShark ? SLATE : CYAN;
  const belly = isWhale ? WHITE : SILVER;
  const primitives: GeometryPrimitive[] = [
    { kind: 'ellipsoid', partId: PART_ID.body, weight: 38, center: [0, 0.04, 0.14], scale: isWhale ? [0.56, 0.5, 1.38] : [0.36, 0.34, 1.3], color: col, colorBlend: 0.8, sizeScale: 1.0 },
    { kind: 'ellipsoid', partId: PART_ID.body, weight: 14, center: [0, -0.14, 0.22], scale: isWhale ? [0.46, 0.28, 1.08] : [0.28, 0.16, 0.96], color: belly, colorBlend: 0.82, sizeScale: 0.96 },
    // Pectoral fins
    { kind: 'wing', partId: PART_ID.wing_left, weight: 10, center: [-0.36, -0.18, 0.38], scale: [isWhale ? 0.92 : 0.65, 0.36, 0.08], rotation: [Math.PI * 0.48, 0, -0.35], color: col, colorBlend: 0.84, sizeScale: 0.95, paramA: -1, paramB: 1 },
    { kind: 'wing', partId: PART_ID.wing_right, weight: 10, center: [0.36, -0.18, 0.38], scale: [isWhale ? 0.92 : 0.65, 0.36, 0.08], rotation: [Math.PI * 0.48, 0, 0.35], color: col, colorBlend: 0.84, sizeScale: 0.95, paramA: 1, paramB: 1 },
    // Tail fluke
    { kind: 'wing', partId: PART_ID.tail, weight: 12, center: [0, 0.04, -1.26], scale: [0.76, 0.38, 0.08], rotation: [isShark ? 0 : Math.PI * 0.5, 0, 0], color: col, colorBlend: 0.82, sizeScale: 0.95, paramA: 0, paramB: 1 },
    { kind: 'wing', partId: PART_ID.tail, weight: 12, center: [0, 0.04, -1.26], scale: [0.76, 0.38, 0.08], rotation: [isShark ? 0 : Math.PI * 0.5, 0, Math.PI], color: col, colorBlend: 0.82, sizeScale: 0.95, paramA: 0, paramB: -1 },
  ];
  if (isShark || shapeId === 'dolphin') {
    primitives.push({
      kind: 'cone',
      partId: PART_ID.dark_marking,
      weight: 8,
      center: [0, 0.52, -0.05],
      scale: [0.08, 0.55, 0.32],
      rotation: [-0.35, 0, 0],
      color: col,
      colorBlend: 0.86,
      sizeScale: 1.0,
    });
  }
  if (shapeId === 'dolphin') {
    primitives.push({ kind: 'capsule', partId: PART_ID.nose, weight: 5, center: [0, -0.04, 1.56], scale: [0.09, 0.24, 0.09], rotation: [Math.PI * 0.5, 0, 0], color: CYAN, colorBlend: 0.84, sizeScale: 0.98 });
  }
  return {
    shapeId,
    label: isWhale ? 'Whale' : isShark ? 'Shark' : 'Dolphin',
    category: 'animal',
    motionProfile: 'aquatic',
    primitives,
    boundsRadius: 2.2,
    headCenter: [0, 0.06, 1.05],
    source: 'procedural',
  };
}

export function buildOwl(): ProceduralMeshData {
  return {
    shapeId: 'owl',
    label: 'Owl',
    category: 'animal',
    motionProfile: 'bird',
    boundsRadius: 1.85,
    headCenter: [0, 0.56, 0.14],
    source: 'procedural',
    primitives: [
      { kind: 'ellipsoid', partId: PART_ID.body, weight: 28, center: [0, -0.22, 0], scale: [0.56, 0.72, 0.48], color: [0.64, 0.52, 0.38], colorBlend: 0.84, sizeScale: 1.0 },
      { kind: 'sphere', partId: PART_ID.head, weight: 20, center: [0, 0.58, 0.1], scale: [0.46, 0.4, 0.4], color: [0.72, 0.58, 0.42], colorBlend: 0.86, sizeScale: 1.02 },
      { kind: 'cone', partId: PART_ID.ear_left, weight: 3, center: [-0.34, 0.98, 0.08], scale: [0.09, 0.26, 0.08], rotation: [0, 0, 0.32], color: DARK_HAIR, colorBlend: 0.9, sizeScale: 1.0 },
      { kind: 'cone', partId: PART_ID.ear_right, weight: 3, center: [0.34, 0.98, 0.08], scale: [0.09, 0.26, 0.08], rotation: [0, 0, -0.32], color: DARK_HAIR, colorBlend: 0.9, sizeScale: 1.0 },
      { kind: 'sphere', partId: PART_ID.eye_left, weight: 3.5, center: [-0.18, 0.62, 0.45], scale: [0.11, 0.11, 0.05], color: GOLD, colorBlend: 0.96, sizeScale: 1.25 },
      { kind: 'sphere', partId: PART_ID.eye_right, weight: 3.5, center: [0.18, 0.62, 0.45], scale: [0.11, 0.11, 0.05], color: GOLD, colorBlend: 0.96, sizeScale: 1.25 },
      { kind: 'cone', partId: PART_ID.nose, weight: 2.2, center: [0, 0.48, 0.5], scale: [0.07, 0.16, 0.07], rotation: [Math.PI * 0.65, 0, 0], color: AMBER, colorBlend: 0.95, sizeScale: 1.05 },
      { kind: 'wing', partId: PART_ID.wing_left, weight: 16, center: [-0.52, -0.1, 0.0], scale: [0.95, 0.68, 0.12], rotation: [0, 0.15, -0.2], color: SLATE, colorBlend: 0.82, sizeScale: 0.96, paramA: -1, paramB: 1 },
      { kind: 'wing', partId: PART_ID.wing_right, weight: 16, center: [0.52, -0.1, 0.0], scale: [0.95, 0.68, 0.12], rotation: [0, -0.15, 0.2], color: SLATE, colorBlend: 0.82, sizeScale: 0.96, paramA: 1, paramB: 1 },
    ],
  };
}

export function buildPhoenix(): ProceduralMeshData {
  return {
    shapeId: 'phoenix',
    label: 'Phoenix',
    category: 'animal',
    motionProfile: 'dragon',
    boundsRadius: 2.35,
    headCenter: [0, 0.62, 0.52],
    source: 'procedural',
    primitives: [
      { kind: 'ellipsoid', partId: PART_ID.body, weight: 18, center: [0, 0.08, 0.08], scale: [0.3, 0.46, 0.45], rotation: [0.35, 0, 0], color: AMBER, colorBlend: 0.88, sizeScale: 1.02 },
      { kind: 'sphere', partId: PART_ID.head, weight: 8, center: [0, 0.62, 0.52], scale: [0.22, 0.2, 0.24], color: GOLD, colorBlend: 0.92, sizeScale: 1.04 },
      { kind: 'cone', partId: PART_ID.nose, weight: 2, center: [0, 0.58, 0.78], scale: [0.06, 0.18, 0.06], rotation: [Math.PI * 0.52, 0, 0], color: WHITE, colorBlend: 0.95, sizeScale: 1.05 },
      { kind: 'flame_lobe', partId: PART_ID.ear_left, weight: 4, center: [0, 0.96, 0.42], scale: [0.16, 0.36, 0.16], color: CRIMSON, colorBlend: 0.9, sizeScale: 1.05 },
      { kind: 'wing', partId: PART_ID.wing_left, weight: 28, center: [-0.26, 0.3, 0.0], scale: [1.85, 0.95, 0.1], color: CRIMSON, colorBlend: 0.82, sizeScale: 0.96, paramA: -1, paramB: 1 },
      { kind: 'wing', partId: PART_ID.wing_right, weight: 28, center: [0.26, 0.3, 0.0], scale: [1.85, 0.95, 0.1], color: CRIMSON, colorBlend: 0.82, sizeScale: 0.96, paramA: 1, paramB: 1 },
      { kind: 'flame_lobe', partId: PART_ID.tail, weight: 14, center: [0, -0.78, -0.35], scale: [0.34, 0.98, 0.26], rotation: [Math.PI + 0.35, 0, 0], color: GOLD, colorBlend: 0.9, sizeScale: 1.0 },
    ],
  };
}

export function buildExtraCatalogShape(shapeId: MorphShapeId): ProceduralMeshData | null {
  switch (shapeId) {
    case 'rocket':
      return {
        shapeId,
        label: 'Rocket',
        category: 'object',
        motionProfile: 'vehicle',
        boundsRadius: 2.15,
        headCenter: [0, 0.9, 0],
        source: 'procedural',
        primitives: [
          { kind: 'capsule', partId: PART_ID.body, weight: 30, center: [0, 0.12, 0], scale: [0.34, 0.95, 0.34], color: WHITE, colorBlend: 0.86, sizeScale: 1.0 },
          { kind: 'cone', partId: PART_ID.head, weight: 12, center: [0, 1.38, 0], scale: [0.36, 0.56, 0.36], color: CRIMSON, colorBlend: 0.88, sizeScale: 1.0 },
          { kind: 'ring', partId: PART_ID.eye_left, weight: 4, center: [0, 0.58, 0.35], scale: [0.16, 0.16, 0.05], rotation: [Math.PI * 0.5, 0, 0], color: CYAN, colorBlend: 0.92, sizeScale: 1.15, paramA: 0.09, paramB: 0.16 },
          { kind: 'cone', partId: PART_ID.wing_left, weight: 6, center: [-0.46, -0.72, 0], scale: [0.22, 0.58, 0.08], rotation: [0, 0, 0.35], color: CRIMSON, colorBlend: 0.88, sizeScale: 0.98 },
          { kind: 'cone', partId: PART_ID.wing_right, weight: 6, center: [0.46, -0.72, 0], scale: [0.22, 0.58, 0.08], rotation: [0, 0, -0.35], color: CRIMSON, colorBlend: 0.88, sizeScale: 0.98 },
          { kind: 'flame_lobe', partId: PART_ID.flame, weight: 16, center: [0, -1.32, 0], scale: [0.32, 0.72, 0.32], rotation: [Math.PI, 0, 0], color: AMBER, colorBlend: 0.95, sizeScale: 1.12 },
        ],
      };
    case 'sword':
      return {
        shapeId,
        label: 'Sword',
        category: 'object',
        motionProfile: 'abstract',
        boundsRadius: 2.05,
        headCenter: [0, 0.9, 0],
        source: 'procedural',
        primitives: [
          { kind: 'box', partId: PART_ID.body, weight: 32, center: [0, 0.42, 0], scale: [0.14, 1.05, 0.04], color: SILVER, colorBlend: 0.86, sizeScale: 1.0 },
          { kind: 'cone', partId: PART_ID.head, weight: 10, center: [0, 1.62, 0], scale: [0.14, 0.32, 0.04], color: WHITE, colorBlend: 0.92, sizeScale: 1.02 },
          { kind: 'box', partId: PART_ID.ring, weight: 12, center: [0, -0.62, 0], scale: [0.58, 0.08, 0.12], color: GOLD, colorBlend: 0.9, sizeScale: 1.05 },
          { kind: 'cylinder', partId: PART_ID.limb, weight: 8, center: [0, -1.04, 0], scale: [0.06, 0.36, 0.06], color: VISION_VIOLET, colorBlend: 0.78, sizeScale: 0.98 },
          { kind: 'sphere', partId: PART_ID.halo, weight: 4, center: [0, -1.46, 0], scale: [0.12, 0.12, 0.12], color: GOLD, colorBlend: 0.94, sizeScale: 1.15 },
        ],
      };
    case 'guitar':
      return {
        shapeId,
        label: 'Guitar',
        category: 'object',
        motionProfile: 'abstract',
        boundsRadius: 2.05,
        headCenter: [0, 0.9, 0],
        source: 'procedural',
        primitives: [
          { kind: 'ellipsoid', partId: PART_ID.body, weight: 28, center: [0, -0.78, 0], scale: [0.68, 0.56, 0.2], color: AMBER, colorBlend: 0.84, sizeScale: 1.0 },
          { kind: 'ellipsoid', partId: PART_ID.body, weight: 20, center: [0, -0.06, 0], scale: [0.46, 0.42, 0.18], color: AMBER, colorBlend: 0.84, sizeScale: 0.98 },
          { kind: 'ring', partId: PART_ID.ring, weight: 6, center: [0, -0.34, 0.2], scale: [0.22, 0.22, 0.03], rotation: [Math.PI * 0.5, 0, 0], color: DARK_HAIR, colorBlend: 0.95, sizeScale: 1.05, paramA: 0.14, paramB: 0.22 },
          { kind: 'box', partId: PART_ID.upper_body, weight: 16, center: [0, 0.9, 0.04], scale: [0.09, 0.72, 0.05], color: [0.68, 0.46, 0.28], colorBlend: 0.86, sizeScale: 0.98 },
          { kind: 'box', partId: PART_ID.head, weight: 8, center: [0, 1.72, 0.04], scale: [0.16, 0.2, 0.06], color: GOLD, colorBlend: 0.88, sizeScale: 1.0 },
        ],
      };
    case 'crown':
      return {
        shapeId,
        label: 'Royal Crown',
        category: 'object',
        motionProfile: 'abstract',
        boundsRadius: 1.8,
        headCenter: [0, 0.35, 0],
        source: 'procedural',
        primitives: [
          { kind: 'ring', partId: PART_ID.ring, weight: 28, center: [0, -0.32, 0], scale: [1.18, 0.24, 1.18], color: GOLD, colorBlend: 0.92, sizeScale: 1.04, paramA: 0.96, paramB: 1.18 },
          ...[0, 1, 2, 3, 4, 5].map((i) => {
            const a = (i / 6) * Math.PI * 2;
            return {
              kind: 'cone' as const,
              partId: PART_ID.petal,
              weight: 7,
              center: [Math.cos(a) * 1.05, 0.32, Math.sin(a) * 1.05] as [number, number, number],
              scale: [0.22, 0.62, 0.18] as [number, number, number],
              rotation: [0, -a, 0] as [number, number, number],
              color: GOLD,
              colorBlend: 0.92,
              sizeScale: 1.02,
            };
          }),
          ...[0, 1, 2, 3, 4, 5].map((i) => {
            const a = (i / 6) * Math.PI * 2;
            return {
              kind: 'sphere' as const,
              partId: PART_ID.halo,
              weight: 2.5,
              center: [Math.cos(a) * 1.05, 0.86, Math.sin(a) * 1.05] as [number, number, number],
              scale: [0.1, 0.1, 0.1] as [number, number, number],
              color: i % 2 === 0 ? CRIMSON : CYAN,
              colorBlend: 0.94,
              sizeScale: 1.18,
            };
          }),
        ],
      };
    case 'castle':
      return {
        shapeId,
        label: 'Castle',
        category: 'object',
        motionProfile: 'abstract',
        boundsRadius: 2.2,
        headCenter: [0, 0.9, 0],
        source: 'procedural',
        primitives: [
          { kind: 'box', partId: PART_ID.body, weight: 30, center: [0, -0.35, 0], scale: [1.05, 0.56, 0.82], color: SLATE, colorBlend: 0.82, sizeScale: 0.98 },
          { kind: 'cylinder', partId: PART_ID.body, weight: 14, center: [0, 0.32, 0], scale: [0.36, 0.66, 0.36], color: SILVER, colorBlend: 0.84, sizeScale: 0.98 },
          { kind: 'cone', partId: PART_ID.head, weight: 8, center: [0, 1.28, 0], scale: [0.46, 0.54, 0.46], color: VISION_BLUE, colorBlend: 0.82, sizeScale: 1.02 },
          ...[[-1.05, -0.82], [1.05, -0.82], [-1.05, 0.82], [1.05, 0.82]].flatMap(([x, z]) => [
            { kind: 'cylinder' as const, partId: PART_ID.body, weight: 8, center: [x, 0.05, z] as [number, number, number], scale: [0.24, 0.86, 0.24] as [number, number, number], color: SILVER, colorBlend: 0.84, sizeScale: 0.96 },
            { kind: 'cone' as const, partId: PART_ID.petal, weight: 4.5, center: [x, 1.12, z] as [number, number, number], scale: [0.32, 0.44, 0.32] as [number, number, number], color: VISION_VIOLET, colorBlend: 0.84, sizeScale: 1.0 },
          ]),
        ],
      };
    case 'pyramid':
      return {
        shapeId,
        label: 'Pyramid',
        category: 'object',
        motionProfile: 'abstract',
        boundsRadius: 2.0,
        headCenter: [0, 0.9, 0],
        source: 'procedural',
        primitives: [
          { kind: 'cone', partId: PART_ID.body, weight: 48, center: [0, -0.18, 0], scale: [1.35, 1.48, 1.35], color: AMBER, colorBlend: 0.78, sizeScale: 0.98 },
          { kind: 'cone', partId: PART_ID.head, weight: 12, center: [0, 1.22, 0], scale: [0.34, 0.36, 0.34], color: GOLD, colorBlend: 0.94, sizeScale: 1.1 },
          { kind: 'ring', partId: PART_ID.ring, weight: 10, center: [0, 0.6, 0], scale: [1.65, 0.04, 1.65], rotation: [0.28, 0, 0.14], color: CYAN, colorBlend: 0.45, sizeScale: 0.8, paramA: 1.45, paramB: 1.65 },
        ],
      };
    case 'tree':
      return {
        shapeId,
        label: 'Tree',
        category: 'nature',
        motionProfile: 'flower',
        boundsRadius: 2.05,
        headCenter: [0, 0.62, 0],
        source: 'procedural',
        primitives: [
          // Flared roots + sculpted trunk
          { kind: 'cylinder', partId: PART_ID.body, weight: 16, center: [0, -0.68, 0], scale: [0.18, 0.78, 0.18], color: [0.58, 0.38, 0.22], colorBlend: 0.88, sizeScale: 1.0 },
          { kind: 'cone', partId: PART_ID.body, weight: 6, center: [0, -1.24, 0], scale: [0.46, 0.28, 0.46], color: [0.46, 0.3, 0.18], colorBlend: 0.88, sizeScale: 0.98 },
          // Branching boughs
          { kind: 'capsule', partId: PART_ID.body, weight: 5, center: [-0.36, 0.06, 0.08], scale: [0.08, 0.34, 0.08], rotation: [0.15, 0, 0.72], color: [0.55, 0.36, 0.2], colorBlend: 0.88, sizeScale: 0.96 },
          { kind: 'capsule', partId: PART_ID.body, weight: 5, center: [0.36, 0.06, -0.06], scale: [0.08, 0.34, 0.08], rotation: [-0.15, 0, -0.72], color: [0.55, 0.36, 0.2], colorBlend: 0.88, sizeScale: 0.96 },
          // Layered lush canopy foliage
          { kind: 'sphere', partId: PART_ID.petal, weight: 26, center: [0, 0.68, 0], scale: [0.88, 0.74, 0.82], color: EMERALD, colorBlend: 0.88, sizeScale: 1.0 },
          { kind: 'sphere', partId: PART_ID.petal, weight: 15, center: [-0.58, 0.32, 0.18], scale: [0.58, 0.48, 0.56], color: [0.18, 0.88, 0.62], colorBlend: 0.84, sizeScale: 0.96 },
          { kind: 'sphere', partId: PART_ID.petal, weight: 15, center: [0.58, 0.32, -0.14], scale: [0.58, 0.48, 0.56], color: [0.12, 0.74, 0.52], colorBlend: 0.84, sizeScale: 0.96 },
          { kind: 'sphere', partId: PART_ID.petal, weight: 11, center: [0.05, 0.36, -0.46], scale: [0.56, 0.44, 0.52], color: [0.22, 0.78, 0.48], colorBlend: 0.84, sizeScale: 0.95 },
          { kind: 'sphere', partId: PART_ID.petal, weight: 11, center: [-0.08, 1.12, 0.04], scale: [0.52, 0.4, 0.48], color: [0.32, 0.92, 0.68], colorBlend: 0.82, sizeScale: 0.98 },
        ],
      };
    case 'mushroom':
      return {
        shapeId,
        label: 'Mushroom',
        category: 'nature',
        motionProfile: 'flower',
        boundsRadius: 1.9,
        headCenter: [0, 0.48, 0],
        source: 'procedural',
        primitives: [
          { kind: 'capsule', partId: PART_ID.body, weight: 20, center: [0, -0.58, 0], scale: [0.28, 0.64, 0.28], color: WHITE, colorBlend: 0.86, sizeScale: 0.98 },
          { kind: 'ellipsoid', partId: PART_ID.petal, weight: 38, center: [0, 0.42, 0], scale: [1.22, 0.68, 1.22], color: CRIMSON, colorBlend: 0.82, sizeScale: 1.0 },
          ...[[-0.55, 0.68, 0.45], [0.52, 0.72, 0.32], [0.08, 0.92, -0.35], [-0.36, 0.82, -0.55], [0.68, 0.62, -0.4]].map(([x, y, z]) => ({
            kind: 'sphere' as const,
            partId: PART_ID.halo,
            weight: 3.5,
            center: [x, y, z] as [number, number, number],
            scale: [0.16, 0.09, 0.16] as [number, number, number],
            color: WHITE,
            colorBlend: 0.95,
            sizeScale: 1.12,
          })),
        ],
      };
    case 'ocean_wave':
      return {
        shapeId,
        label: 'Ocean Wave',
        category: 'nature',
        motionProfile: 'galaxy',
        boundsRadius: 2.2,
        headCenter: [0, 0.4, 0],
        source: 'procedural',
        primitives: [
          { kind: 'arc', partId: PART_ID.spiral_arm, weight: 34, center: [0, -0.1, 0], scale: [1.65, 1.15, 0.95], rotation: [0, 0, -0.3], color: VISION_BLUE, colorBlend: 0.78, sizeScale: 0.98 },
          { kind: 'arc', partId: PART_ID.petal, weight: 24, center: [0.18, 0.38, 0.05], scale: [1.22, 0.72, 0.88], rotation: [0, 0, -0.95], color: CYAN, colorBlend: 0.86, sizeScale: 1.02 },
          { kind: 'spiral_arm', partId: PART_ID.halo, weight: 16, center: [0.6, 0.56, 0], scale: [0.95, 0.25, 0.85], color: WHITE, colorBlend: 0.9, sizeScale: 0.95, paramA: 0, paramB: 2 },
        ],
      };
    case 'heart':
      return {
        shapeId,
        label: 'Heart',
        category: 'abstract',
        motionProfile: 'abstract',
        boundsRadius: 1.85,
        headCenter: [0, 0.15, 0],
        source: 'procedural',
        primitives: [
          { kind: 'sphere', partId: PART_ID.body, weight: 22, center: [-0.46, 0.36, 0], scale: [0.58, 0.58, 0.48], color: PINK, colorBlend: 0.86, sizeScale: 1.0 },
          { kind: 'sphere', partId: PART_ID.body, weight: 22, center: [0.46, 0.36, 0], scale: [0.58, 0.58, 0.48], color: PINK, colorBlend: 0.86, sizeScale: 1.0 },
          { kind: 'cone', partId: PART_ID.body, weight: 30, center: [0, -0.46, 0], scale: [0.98, 1.18, 0.58], rotation: [Math.PI, 0, 0], color: CRIMSON, colorBlend: 0.86, sizeScale: 1.0 },
        ],
      };
    case 'star':
      return {
        shapeId,
        label: 'Radiant Star',
        category: 'abstract',
        motionProfile: 'abstract',
        boundsRadius: 2.05,
        headCenter: [0, 0, 0],
        source: 'procedural',
        primitives: [
          { kind: 'sphere', partId: PART_ID.body, weight: 18, center: [0, 0, 0], scale: [0.46, 0.46, 0.46], color: WHITE, colorBlend: 0.82, sizeScale: 1.12 },
          ...[0, 1, 2, 3, 4].map((i) => {
            const a = (i / 5) * Math.PI * 2 + Math.PI * 0.5;
            return {
              kind: 'cone' as const,
              partId: PART_ID.petal,
              weight: 10,
              center: [Math.cos(a) * 0.78, Math.sin(a) * 0.78, 0] as [number, number, number],
              scale: [0.3, 0.88, 0.24] as [number, number, number],
              rotation: [0, 0, a - Math.PI * 0.5] as [number, number, number],
              color: GOLD,
              colorBlend: 0.88,
              sizeScale: 1.02,
            };
          }),
        ],
      };
    case 'abstract_sculpture':
      return {
        shapeId,
        label: 'Abstract Sculpture',
        category: 'abstract',
        motionProfile: 'abstract',
        boundsRadius: 2.05,
        headCenter: [0, 0.2, 0],
        source: 'procedural',
        primitives: [
          { kind: 'torus', partId: PART_ID.body, weight: 28, center: [0, 0.1, 0], scale: [1.18, 0.28, 1.18], rotation: [0.72, 0.35, 0.2], color: VISION_BLUE, colorBlend: 0.45, sizeScale: 0.98, paramA: 1.05, paramB: 0.22 },
          { kind: 'torus', partId: PART_ID.ring, weight: 24, center: [0, -0.08, 0], scale: [0.95, 0.22, 0.95], rotation: [-0.88, 0.45, 0.4], color: CYAN, colorBlend: 0.55, sizeScale: 0.96, paramA: 0.82, paramB: 0.18 },
          { kind: 'spiral_arm', partId: PART_ID.spiral_arm, weight: 18, center: [0, 0, 0], scale: [0.9, 1.38, 0.9], color: VISION_VIOLET, colorBlend: 0.62, sizeScale: 1.0, paramA: 0, paramB: 2, paramC: 1 },
          { kind: 'sphere', partId: PART_ID.halo, weight: 10, center: [0, 0.02, 0], scale: [0.34, 0.34, 0.34], color: GOLD, colorBlend: 0.72, sizeScale: 1.15 },
        ],
      };
    default:
      return null;
  }
}

/**
 * Semantic universal shape synthesizer for ANY arbitrary natural-language request
 * (e.g. "samurai helmet", "winged golden chalice", "cybernetic spider", "floating island").
 * Decomposes structural nouns & adjectives into coherent multi-part 3D primitives.
 */
export function synthesizeUniversalShape(customDescription?: string): ProceduralMeshData {
  const rawDesc = (customDescription || 'abstract sculpture').trim();
  const desc = rawDesc.toLowerCase();
  const primary = parseColorCue(desc, VISION_BLUE);
  const secondary = parseColorCue(desc.replace(/\b(blue|red|green|gold|silver|white|purple|violet|cyan|pink|amber)\b/, ''), CYAN);
  const label = rawDesc.slice(0, 36).replace(/\b\w/g, (c) => c.toUpperCase());

  // If the description implies a humanoid/character/figure (e.g. "samurai", "astronaut", "wizard"), build full-body human!
  if (/\b(?:person|figure|character|hero|astronaut|pirate|ninja|monk|scientist|doctor|chef|dancer|athlete|boxer|soldier|skater|pilgrim)\b/.test(desc)) {
    const human = buildFullBodyHuman('human', desc);
    return { ...human, shapeId: 'custom', label };
  }

  const prims: GeometryPrimitive[] = [];
  let motionProfile: ProceduralMeshData['motionProfile'] = 'abstract';
  let headCenter: [number, number, number] = [0, 0.3, 0];

  const wantsTall = /\b(?:tower|statue|spire|helmet|vase|chalice|goblet|bottle|lamp|pillar|candle|tree|cactus|lantern)\b/.test(desc);
  const wantsWide = /\b(?:bridge|island|ship|boat|whale|manta|ufo|saucer|table|desk|stadium|arena)\b/.test(desc);
  const wantsSpikes = /\b(?:horn|spike|crown|star|crystal|gem|samurai|crest|thorns?|urchin|sun)\b/.test(desc);
  const wantsWings = /\b(?:wing|fly|bird|angel|bat|moth|fairy|dragon|glider|kite|pegasus)\b/.test(desc);
  const wantsRings = /\b(?:ring|halo|orbit|wheel|gyro|portal|clock|compass|crown|halo)\b/.test(desc);
  const wantsLegs = /\b(?:spider|crab|octopus|squid|insect|ant|beetle|chair|table|stool|deer|giraffe)\b/.test(desc);
  const wantsShell = /\b(?:helmet|mask|skull|shield|dome|igloo|egg|lantern|orb|bowl|cup|mug|chalice)\b/.test(desc);

  if (wantsShell) {
    // Sculpted dome/helm/mask core with crest + cheek/rim structure
    prims.push(
      { kind: 'ellipsoid', partId: PART_ID.head, weight: 32, center: [0, 0.14, 0], scale: [0.82, 0.92, 0.88], color: primary, colorBlend: 0.65, sizeScale: 1.0 },
      { kind: 'ring', partId: PART_ID.ring, weight: 14, center: [0, -0.34, 0.04], scale: [0.88, 0.16, 0.92], color: secondary, colorBlend: 0.72, sizeScale: 1.02, paramA: 0.72, paramB: 0.92 },
    );
    if (/\b(?:helmet|mask|skull|samurai)\b/.test(desc)) {
      prims.push(
        { kind: 'box', partId: PART_ID.eye_left, weight: 5, center: [-0.28, 0.14, 0.78], scale: [0.18, 0.06, 0.08], rotation: [0, 0.25, -0.15], color: GOLD, colorBlend: 0.92, sizeScale: 1.15 },
        { kind: 'box', partId: PART_ID.eye_right, weight: 5, center: [0.28, 0.14, 0.78], scale: [0.18, 0.06, 0.08], rotation: [0, -0.25, 0.15], color: GOLD, colorBlend: 0.92, sizeScale: 1.15 },
        { kind: 'arc', partId: PART_ID.dark_marking, weight: 8, center: [0, -0.14, 0.78], scale: [0.42, 0.24, 0.14], color: secondary, colorBlend: 0.78, sizeScale: 1.0 },
        { kind: 'arc', partId: PART_ID.halo, weight: 10, center: [0, 1.08, 0.24], scale: [0.76, 0.44, 0.08], rotation: [0, 0, Math.PI], color: GOLD, colorBlend: 0.92, sizeScale: 1.08 },
      );
      headCenter = [0, 0.14, 0.2];
    }
  } else if (wantsTall) {
    prims.push(
      { kind: 'cylinder', partId: PART_ID.body, weight: 24, center: [0, -0.42, 0], scale: [0.36, 0.95, 0.36], color: primary, colorBlend: 0.62, sizeScale: 0.98 },
      { kind: 'ellipsoid', partId: PART_ID.petal, weight: 18, center: [0, 0.68, 0], scale: [0.64, 0.46, 0.64], color: secondary, colorBlend: 0.68, sizeScale: 1.02 },
      { kind: 'cone', partId: PART_ID.body, weight: 10, center: [0, -1.24, 0], scale: [0.68, 0.22, 0.68], color: SILVER, colorBlend: 0.65, sizeScale: 0.96 },
    );
  } else if (wantsWide) {
    prims.push(
      { kind: 'ellipsoid', partId: PART_ID.body, weight: 30, center: [0, -0.08, 0], scale: [1.45, 0.38, 0.85], color: primary, colorBlend: 0.6, sizeScale: 1.0 },
      { kind: 'ellipsoid', partId: PART_ID.head, weight: 16, center: [0, 0.38, 0], scale: [0.68, 0.34, 0.56], color: secondary, colorBlend: 0.68, sizeScale: 1.0 },
    );
  } else {
    // Rich interlocking sculptural core (never a single bare ball)
    prims.push(
      { kind: 'ellipsoid', partId: PART_ID.body, weight: 22, center: [0, 0.05, 0], scale: [0.64, 0.72, 0.6], color: primary, colorBlend: 0.5, sizeScale: 1.0 },
      { kind: 'torus', partId: PART_ID.ring, weight: 16, center: [0, 0.0, 0], scale: [1.18, 0.24, 1.18], rotation: [0.62, 0.35, 0.15], color: secondary, colorBlend: 0.58, sizeScale: 0.98, paramA: 1.04, paramB: 0.2 },
    );
  }

  if (wantsWings) {
    motionProfile = 'bird';
    prims.push(
      { kind: 'wing', partId: PART_ID.wing_left, weight: 20, center: [-0.28, 0.18, 0], scale: [1.55, 0.82, 0.1], color: secondary, colorBlend: 0.68, sizeScale: 0.96, paramA: -1, paramB: 1 },
      { kind: 'wing', partId: PART_ID.wing_right, weight: 20, center: [0.28, 0.18, 0], scale: [1.55, 0.82, 0.1], color: secondary, colorBlend: 0.68, sizeScale: 0.96, paramA: 1, paramB: 1 },
    );
  }
  if (wantsLegs) {
    const legCount = /\b(?:spider|octopus|squid)\b/.test(desc) ? 8 : /\b(?:insect|ant|beetle)\b/.test(desc) ? 6 : 4;
    for (let i = 0; i < legCount; i++) {
      const a = (i / legCount) * Math.PI * 2;
      prims.push({
        kind: 'capsule',
        partId: PART_ID.limb,
        weight: 4.5,
        center: [Math.cos(a) * 0.92, -0.45, Math.sin(a) * 0.92],
        scale: [0.075, 0.52, 0.075],
        rotation: [Math.sin(a) * 0.55, 0, -Math.cos(a) * 0.55],
        color: secondary,
        colorBlend: 0.68,
        sizeScale: 0.96,
      });
    }
  }
  if (wantsSpikes) {
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
      prims.push({
        kind: 'cone',
        partId: PART_ID.petal,
        weight: 5,
        center: [Math.cos(a) * 0.65, 0.72, Math.sin(a) * 0.65],
        scale: [0.16, 0.55, 0.16],
        rotation: [Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4],
        color: GOLD,
        colorBlend: 0.82,
        sizeScale: 1.0,
      });
    }
  }
  if (wantsRings) {
    prims.push({
      kind: 'ring',
      partId: PART_ID.halo,
      weight: 10,
      center: [0, 0.25, 0],
      scale: [1.45, 0.05, 1.45],
      rotation: [0.35, 0, 0.22],
      color: GOLD,
      colorBlend: 0.68,
      sizeScale: 0.85,
      paramA: 1.28,
      paramB: 1.48,
    });
  }

  return {
    shapeId: 'custom',
    label,
    category: 'custom',
    motionProfile,
    primitives: prims,
    boundsRadius: 2.05,
    headCenter,
    source: 'procedural',
    note: `Procedurally synthesized multi-part particle sculpture for "${rawDesc}" (no external mesh generator required).`,
  };
}
