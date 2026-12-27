import type { MorphShapeId, ShapeDescriptor, ShapeIntent } from './types';

export const MORPH_SHAPE_CATALOG: Record<MorphShapeId, ShapeDescriptor> = {
  atomic_sphere: {
    id: 'atomic_sphere',
    label: 'Atomic Sphere',
    category: 'atomic',
    motionProfile: 'atomic',
    description: 'VISION original living atomic sphere with orbital rings.',
    hasAnatomicalColors: false,
    hasFaceFeatures: false,
    hasWings: false,
  },
  panda: {
    id: 'panda',
    label: 'Panda',
    category: 'animal',
    motionProfile: 'panda',
    description: 'Expressive black-and-white giant panda with blinking eyes, movable head, breathing body, and speech-synced mouth.',
    hasAnatomicalColors: true,
    hasFaceFeatures: true,
    hasWings: false,
  },
  tiger: {
    id: 'tiger',
    label: 'Tiger',
    category: 'animal',
    motionProfile: 'quadruped',
    description: 'Amber-and-obsidian striped tiger silhouette with breathing torso and blinking eyes.',
    hasAnatomicalColors: true,
    hasFaceFeatures: true,
    hasWings: false,
  },
  wolf: {
    id: 'wolf',
    label: 'Wolf',
    category: 'animal',
    motionProfile: 'quadruped',
    description: 'Alert silver-indigo wolf silhouette with pointed ears and bushy tail.',
    hasAnatomicalColors: true,
    hasFaceFeatures: true,
    hasWings: false,
  },
  eagle: {
    id: 'eagle',
    label: 'Eagle',
    category: 'animal',
    motionProfile: 'bird',
    description: 'Soaring eagle with articulated flapping wings, white crown, and fanned tail.',
    hasAnatomicalColors: true,
    hasFaceFeatures: false,
    hasWings: true,
  },
  butterfly: {
    id: 'butterfly',
    label: 'Butterfly',
    category: 'animal',
    motionProfile: 'butterfly',
    description: 'Iridescent butterfly with gently flapping dual upper and lower wings.',
    hasAnatomicalColors: true,
    hasFaceFeatures: false,
    hasWings: true,
  },
  elephant: {
    id: 'elephant',
    label: 'Elephant',
    category: 'animal',
    motionProfile: 'quadruped',
    description: 'Sturdy slate-blue elephant with broad flapping ears, curved trunk, and ivory tusks.',
    hasAnatomicalColors: true,
    hasFaceFeatures: true,
    hasWings: false,
  },
  cat: {
    id: 'cat',
    label: 'Cat',
    category: 'animal',
    motionProfile: 'panda',
    description: 'Graceful sitting cat with triangular ears, blinking eyes, and swaying tail.',
    hasAnatomicalColors: true,
    hasFaceFeatures: true,
    hasWings: false,
  },
  dog: {
    id: 'dog',
    label: 'Dog',
    category: 'animal',
    motionProfile: 'panda',
    description: 'Friendly sitting dog with floppy ears, expressive eyes, and wagging tail.',
    hasAnatomicalColors: true,
    hasFaceFeatures: true,
    hasWings: false,
  },
  dragon: {
    id: 'dragon',
    label: 'Dragon',
    category: 'animal',
    motionProfile: 'dragon',
    description: 'Luminous coiled dragon with sweeping wings, horned head, and flowing energy crest.',
    hasAnatomicalColors: true,
    hasFaceFeatures: true,
    hasWings: true,
  },
  car: {
    id: 'car',
    label: 'Sports Car',
    category: 'object',
    motionProfile: 'vehicle',
    description: 'Sleek aerodynamic coupe silhouette with luminous wheels and cockpit canopy.',
    hasAnatomicalColors: true,
    hasFaceFeatures: false,
    hasWings: false,
  },
  aircraft: {
    id: 'aircraft',
    label: 'Aircraft',
    category: 'object',
    motionProfile: 'vehicle',
    description: 'Swept-wing jet aircraft with fuselage, twin turbines, and tail fin.',
    hasAnatomicalColors: true,
    hasFaceFeatures: false,
    hasWings: true,
  },
  clock: {
    id: 'clock',
    label: 'Clock',
    category: 'object',
    motionProfile: 'abstract',
    description: 'Luminous celestial clock face with orbiting hands and radial ticks.',
    hasAnatomicalColors: true,
    hasFaceFeatures: false,
    hasWings: false,
  },
  flower: {
    id: 'flower',
    label: 'Lotus Flower',
    category: 'object',
    motionProfile: 'flower',
    description: 'Blooming luminous lotus with opening and closing layered petals and golden core.',
    hasAnatomicalColors: true,
    hasFaceFeatures: false,
    hasWings: false,
  },
  building: {
    id: 'building',
    label: 'Skyscraper',
    category: 'object',
    motionProfile: 'abstract',
    description: 'Tiered futuristic spire tower with glowing architectural edges.',
    hasAnatomicalColors: true,
    hasFaceFeatures: false,
    hasWings: false,
  },
  spacecraft: {
    id: 'spacecraft',
    label: 'Spacecraft',
    category: 'object',
    motionProfile: 'vehicle',
    description: 'Delta-wing orbital spacecraft with thruster plume and command canopy.',
    hasAnatomicalColors: true,
    hasFaceFeatures: false,
    hasWings: true,
  },
  tree: {
    id: 'tree',
    label: 'Tree',
    category: 'nature',
    motionProfile: 'flower',
    description: 'Luminous canopy tree with sculpted trunk, branches, and swaying foliage.',
    hasAnatomicalColors: true,
    hasFaceFeatures: false,
    hasWings: false,
  },
  mountain: {
    id: 'mountain',
    label: 'Mountain',
    category: 'nature',
    motionProfile: 'abstract',
    description: 'Alpine twin-peak mountain range with snow-capped ridge highlights.',
    hasAnatomicalColors: true,
    hasFaceFeatures: false,
    hasWings: false,
  },
  planet: {
    id: 'planet',
    label: 'Ringed Planet',
    category: 'nature',
    motionProfile: 'planet',
    description: 'Rotating gas giant encircled by shimmering multi-band orbital rings.',
    hasAnatomicalColors: true,
    hasFaceFeatures: false,
    hasWings: false,
  },
  galaxy: {
    id: 'galaxy',
    label: 'Spiral Galaxy',
    category: 'nature',
    motionProfile: 'galaxy',
    description: 'Rotating 4-arm barred spiral galaxy with radiant core bulge and stardust halo.',
    hasAnatomicalColors: true,
    hasFaceFeatures: false,
    hasWings: false,
  },
  flame: {
    id: 'flame',
    label: 'Living Flame',
    category: 'nature',
    motionProfile: 'flame',
    description: 'Dynamic flickering plasma flame rising from a bright sapphire-white core.',
    hasAnatomicalColors: true,
    hasFaceFeatures: false,
    hasWings: false,
  },
  torus: {
    id: 'torus',
    label: 'Torus',
    category: 'abstract',
    motionProfile: 'abstract',
    description: 'Smooth flowing energy torus knot with harmonic surface waves.',
    hasAnatomicalColors: false,
    hasFaceFeatures: false,
    hasWings: false,
  },
  spiral: {
    id: 'spiral',
    label: 'Spiral',
    category: 'abstract',
    motionProfile: 'galaxy',
    description: 'Ascending 3D logarithmic vortex spiral.',
    hasAnatomicalColors: false,
    hasFaceFeatures: false,
    hasWings: false,
  },
  fractal: {
    id: 'fractal',
    label: 'Fractal Lattice',
    category: 'abstract',
    motionProfile: 'abstract',
    description: 'Recursive self-similar 3D orbital crystal cluster.',
    hasAnatomicalColors: true,
    hasFaceFeatures: false,
    hasWings: false,
  },
  helix: {
    id: 'helix',
    label: 'Double Helix',
    category: 'abstract',
    motionProfile: 'abstract',
    description: 'Intertwined dual helical ribbons linked by luminous rungs.',
    hasAnatomicalColors: true,
    hasFaceFeatures: false,
    hasWings: false,
  },
  cube: {
    id: 'cube',
    label: 'Hyper Cube',
    category: 'abstract',
    motionProfile: 'abstract',
    description: 'Nested rotating tesseract wireframe shell made of crisp atoms.',
    hasAnatomicalColors: false,
    hasFaceFeatures: false,
    hasWings: false,
  },
  face: {
    id: 'face',
    label: 'Human Face',
    category: 'humanoid',
    motionProfile: 'face',
    description: 'Sculpted luminous facial silhouette with blinking eyes and speech-synced mouth.',
    hasAnatomicalColors: true,
    hasFaceFeatures: true,
    hasWings: false,
  },
  silhouette: {
    id: 'silhouette',
    label: 'Humanoid Silhouette',
    category: 'humanoid',
    motionProfile: 'panda',
    description: 'Abstract serene upper-body silhouette formed from flowing particles.',
    hasAnatomicalColors: false,
    hasFaceFeatures: true,
    hasWings: false,
  },
  custom: {
    id: 'custom',
    label: 'Custom Form',
    category: 'custom',
    motionProfile: 'abstract',
    description: 'User-described geometric composition generated from keywords.',
    hasAnatomicalColors: true,
    hasFaceFeatures: false,
    hasWings: false,
    supportsExternalAssetFallback: true,
  },
};

export const MORPH_SHAPE_LIST: ShapeDescriptor[] = Object.values(MORPH_SHAPE_CATALOG);

const SHAPE_SYNONYMS: Array<{ id: MorphShapeId; pattern: RegExp }> = [
  { id: 'atomic_sphere', pattern: /\b(?:original(?:\s+atomic)?\s*(?:form|shape|sphere|body)?|default\s*(?:form|sphere)|atomic\s*sphere|back\s*to\s*(?:normal|sphere|original)|sphere\s*form)\b/i },
  { id: 'panda', pattern: /\b(?:giant\s+)?panda(?:\s+bear)?\b/i },
  { id: 'tiger', pattern: /\btiger\b/i },
  { id: 'wolf', pattern: /\bwolf\b/i },
  { id: 'eagle', pattern: /\b(?:eagle|bird|falcon|hawk|phoenix|owl)\b/i },
  { id: 'butterfly', pattern: /\bbutterfly\b/i },
  { id: 'elephant', pattern: /\belephant\b/i },
  { id: 'cat', pattern: /\b(?:cat|kitten|feline)\b/i },
  { id: 'dog', pattern: /\b(?:dog|puppy|canine)\b/i },
  { id: 'dragon', pattern: /\bdragon\b/i },
  { id: 'spacecraft', pattern: /\b(?:spacecraft|spaceship|starship|rocket|ufo|shuttle)\b/i },
  { id: 'aircraft', pattern: /\b(?:aircraft|airplane|aeroplane|plane|jet|fighter\s*jet)\b/i },
  { id: 'car', pattern: /\b(?:car|sports\s*car|vehicle|sedan|coupe|supercar)\b/i },
  { id: 'clock', pattern: /\b(?:clock|watch|timepiece)\b/i },
  { id: 'flower', pattern: /\b(?:flower|lotus|rose|blossom|bloom)\b/i },
  { id: 'building', pattern: /\b(?:building|skyscraper|tower|castle|city)\b/i },
  { id: 'tree', pattern: /\b(?:tree|oak|pine|forest)\b/i },
  { id: 'mountain', pattern: /\b(?:mountain|peak|volcano|alps)\b/i },
  { id: 'planet', pattern: /\b(?:planet|saturn|earth|world|globe)\b/i },
  { id: 'galaxy', pattern: /\b(?:galaxy|milky\s*way|nebula|cosmos)\b/i },
  { id: 'flame', pattern: /\b(?:flame|fire|blaze|inferno)\b/i },
  { id: 'helix', pattern: /\b(?:double\s*helix|dna|helix)\b/i },
  { id: 'fractal', pattern: /\b(?:fractal|mandelbrot|sacred\s*geometry|crystal)\b/i },
  { id: 'torus', pattern: /\b(?:torus|donut|doughnut|ring\s*knot)\b/i },
  { id: 'spiral', pattern: /\b(?:spiral|whirlpool|cyclone)\b/i },
  { id: 'cube', pattern: /\b(?:cube|tesseract|hypercube|box)\b/i },
  { id: 'face', pattern: /\b(?:human\s*face|face|head\s*silhouette|visage)\b/i },
  { id: 'silhouette', pattern: /\b(?:human(?:\s*silhouette|\s*form|\s*figure)?|silhouette|person|humanoid)\b/i },
];

const TRANSFORM_VERBS =
  /\b(?:turn\s+(?:yourself|into)|transform\s+(?:yourself\s+)?into|shape\s+(?:yourself\s+)?(?:like|into)|morph\s+(?:yourself\s+)?into|become\s+(?:a|an|the)?|make\s+yourself\s+(?:look\s+)?like|take\s+the\s+(?:form|shape)\s+of|change\s+(?:your\s+)?(?:form|shape|body)\s+(?:to|into)|look\s+like|return\s+to\s+your\s+original|back\s+to\s+your\s+original|restore\s+(?:your\s+)?original|revert\s+to\s+(?:your\s+)?original)\b/i;

const KEEP_TALKING_RX =
  /\b(?:keep\s+talking|continue\s+talking|keep\s+speaking|stay\s+with\s+me|while\s+talking|and\s+talk|keep\s+chatting|don'?t\s+stop\s+talking)\b/i;

const FLAP_ACTION_RX = /\b(?:flap\s+(?:your\s+)?wings|spread\s+(?:your\s+)?wings|fly)\b/i;

/**
 * Understands natural-language requests to transform VISION's physical particle body.
 * Distinguishes actual transform requests from casual reactions like "you look cute".
 */
export function understandShapeRequest(rawInput: string): ShapeIntent {
  const raw = rawInput.trim();
  const none: ShapeIntent = {
    detected: false,
    shapeId: 'atomic_sphere',
    rawPhrase: raw,
    label: '',
    keepTalking: false,
    confidence: 0,
  };
  if (!raw) return none;

  const keepTalking = KEEP_TALKING_RX.test(raw);
  const hasTransformVerb = TRANSFORM_VERBS.test(raw);
  const asksFlap = FLAP_ACTION_RX.test(raw);

  // Explicit restore-to-original command
  if (
    /\b(?:return|revert|go\s+back|restore|reset)\b[\s\S]*\b(?:original|default|atomic|sphere|normal)\b/i.test(raw) ||
    /^(?:original\s+form|atomic\s+sphere)$/i.test(raw)
  ) {
    return {
      detected: true,
      shapeId: 'atomic_sphere',
      rawPhrase: raw,
      label: MORPH_SHAPE_CATALOG.atomic_sphere.label,
      action: 'restore_original',
      keepTalking,
      confidence: 0.98,
    };
  }

  // Wing flap animation cue while already winged or transforming
  if (asksFlap) {
    for (const s of SHAPE_SYNONYMS) {
      if (s.pattern.test(raw)) {
        return {
          detected: true,
          shapeId: s.id,
          rawPhrase: raw,
          label: MORPH_SHAPE_CATALOG[s.id].label,
          action: 'transform',
          keepTalking,
          confidence: 0.95,
        };
      }
    }
    return {
      detected: true,
      shapeId: 'butterfly',
      rawPhrase: raw,
      label: 'Flap Wings',
      action: 'flap',
      keepTalking,
      confidence: 0.82,
    };
  }

  // Match known shapes when paired with transformation intent OR direct shape name command
  if (hasTransformVerb) {
    for (const s of SHAPE_SYNONYMS) {
      if (s.pattern.test(raw)) {
        return {
          detected: true,
          shapeId: s.id,
          rawPhrase: raw,
          label: MORPH_SHAPE_CATALOG[s.id].label,
          action: s.id === 'atomic_sphere' ? 'restore_original' : 'transform',
          keepTalking,
          confidence: 0.95,
        };
      }
    }

    // Extract user-described custom shape phrase cleanly
    const customMatch = raw.match(
      /(?:turn\s+yourself\s+into|transform\s+(?:yourself\s+)?into|shape\s+yourself\s+(?:like|into)|morph\s+(?:yourself\s+)?into|become|make\s+yourself\s+(?:look\s+)?like|take\s+the\s+(?:form|shape)\s+of)\s+(?:a|an|the)?\s*([^.,!?]+)/i,
    );
    const desc = customMatch?.[1]?.replace(KEEP_TALKING_RX, '').replace(/\band\s*$/i, '').trim();
    if (desc && desc.length >= 2) {
      // Avoid misclassifying non-physical requests like "become smarter" or "become quiet"
      if (/\b(?:smarter|faster|quieter|louder|calmer|happier|nicer|better|silent|quiet|brighter|dimmer|smaller|bigger|compact|energetic|red|blue|crimson|purple|cyan|amber|emerald|green|white)\b/i.test(desc)) {
        return none;
      }
      return {
        detected: true,
        shapeId: 'custom',
        rawPhrase: raw,
        label: desc.slice(0, 32).replace(/^\w/, (c) => c.toUpperCase()),
        action: 'transform',
        keepTalking,
        confidence: 0.72,
        customDescription: desc,
        fallbackReason:
          'Synthesizing a balanced procedural particle sculpture inspired by your description.',
      };
    }
  }

  return none;
}

export class ShapeUnderstandingEngine {
  public parse(input: string): ShapeIntent {
    return understandShapeRequest(input);
  }

  public getDescriptor(id: MorphShapeId): ShapeDescriptor {
    return MORPH_SHAPE_CATALOG[id] ?? MORPH_SHAPE_CATALOG.atomic_sphere;
  }

  public listSupportedShapes(): ShapeDescriptor[] {
    return MORPH_SHAPE_LIST;
  }
}
