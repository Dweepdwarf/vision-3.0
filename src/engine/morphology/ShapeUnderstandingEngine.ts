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
  man: {
    id: 'man',
    label: 'Human Man',
    category: 'humanoid',
    motionProfile: 'humanoid',
    description: 'Full-body sculpted masculine human figure with head, face, broad shoulders, chest, arms, hands, legs, feet, and speech-synced articulation.',
    hasAnatomicalColors: true,
    hasFaceFeatures: true,
    hasWings: false,
  },
  woman: {
    id: 'woman',
    label: 'Human Woman',
    category: 'humanoid',
    motionProfile: 'humanoid',
    description: 'Full-body sculpted feminine human figure with flowing hair, expressive face, torso, arms, hands, legs, and speech-synced articulation.',
    hasAnatomicalColors: true,
    hasFaceFeatures: true,
    hasWings: false,
  },
  human: {
    id: 'human',
    label: 'Human Figure',
    category: 'humanoid',
    motionProfile: 'humanoid',
    description: 'Full-body living human particle figure with head, face, arms, torso, legs, and expressive posture.',
    hasAnatomicalColors: true,
    hasFaceFeatures: true,
    hasWings: false,
  },
  face: {
    id: 'face',
    label: 'Human Face',
    category: 'humanoid',
    motionProfile: 'face',
    description: 'Detailed sculpted human face with blinking eyes, brow, nose bridge, cheekbones, jaw, and speech-synced mouth.',
    hasAnatomicalColors: true,
    hasFaceFeatures: true,
    hasWings: false,
  },
  silhouette: {
    id: 'silhouette',
    label: 'Humanoid Silhouette',
    category: 'humanoid',
    motionProfile: 'humanoid',
    description: 'Full-body serene human silhouette formed from flowing living particles.',
    hasAnatomicalColors: false,
    hasFaceFeatures: true,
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
    description: 'Amber-and-obsidian striped tiger with athletic stance, pointed ears, tail, and blinking eyes.',
    hasAnatomicalColors: true,
    hasFaceFeatures: true,
    hasWings: false,
  },
  lion: {
    id: 'lion',
    label: 'Lion',
    category: 'animal',
    motionProfile: 'quadruped',
    description: 'Regal golden lion with sculpted radial mane, muscular torso, tail tuft, and expressive eyes.',
    hasAnatomicalColors: true,
    hasFaceFeatures: true,
    hasWings: false,
  },
  wolf: {
    id: 'wolf',
    label: 'Wolf',
    category: 'animal',
    motionProfile: 'quadruped',
    description: 'Alert silver-indigo wolf with pointed ears, slender muzzle, legs, and bushy tail.',
    hasAnatomicalColors: true,
    hasFaceFeatures: true,
    hasWings: false,
  },
  horse: {
    id: 'horse',
    label: 'Horse',
    category: 'animal',
    motionProfile: 'quadruped',
    description: 'Tall graceful horse with arched neck, flowing mane, long legs, hooves, and sweeping tail.',
    hasAnatomicalColors: true,
    hasFaceFeatures: true,
    hasWings: false,
  },
  whale: {
    id: 'whale',
    label: 'Whale',
    category: 'animal',
    motionProfile: 'aquatic',
    description: 'Gentle colossal whale with broad pectoral fins, ribbed belly, and sweeping tail fluke.',
    hasAnatomicalColors: true,
    hasFaceFeatures: false,
    hasWings: false,
  },
  shark: {
    id: 'shark',
    label: 'Shark',
    category: 'animal',
    motionProfile: 'aquatic',
    description: 'Sleek pelagic shark with dorsal fin, swept pectoral fins, gills, and crescent tail.',
    hasAnatomicalColors: true,
    hasFaceFeatures: false,
    hasWings: false,
  },
  dolphin: {
    id: 'dolphin',
    label: 'Dolphin',
    category: 'animal',
    motionProfile: 'aquatic',
    description: 'Streamlined leaping dolphin with rostrum beak, curved dorsal fin, and tail fluke.',
    hasAnatomicalColors: true,
    hasFaceFeatures: false,
    hasWings: false,
  },
  eagle: {
    id: 'eagle',
    label: 'Eagle',
    category: 'animal',
    motionProfile: 'bird',
    description: 'Soaring eagle with articulated flapping wings, white crown, hooked beak, and fanned tail.',
    hasAnatomicalColors: true,
    hasFaceFeatures: false,
    hasWings: true,
  },
  owl: {
    id: 'owl',
    label: 'Owl',
    category: 'animal',
    motionProfile: 'bird',
    description: 'Wise perched owl with tufted ear plumes, wide luminous eyes, beak, and feathered wings.',
    hasAnatomicalColors: true,
    hasFaceFeatures: true,
    hasWings: true,
  },
  phoenix: {
    id: 'phoenix',
    label: 'Phoenix',
    category: 'animal',
    motionProfile: 'dragon',
    description: 'Radiant firebird rising with sweeping flame wings, crown plumes, and blazing tail ribbons.',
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
    description: 'Luminous coiled dragon with sweeping wings, horned head, glowing jaw, and flowing tail.',
    hasAnatomicalColors: true,
    hasFaceFeatures: true,
    hasWings: true,
  },
  robot: {
    id: 'robot',
    label: 'Robot',
    category: 'humanoid',
    motionProfile: 'humanoid',
    description: 'Sleek futuristic humanoid android with glowing visor eyes, armored chest core, articulated limbs, and halo.',
    hasAnatomicalColors: true,
    hasFaceFeatures: true,
    hasWings: false,
  },
  angel: {
    id: 'angel',
    label: 'Angel',
    category: 'humanoid',
    motionProfile: 'dragon',
    description: 'Luminous winged humanoid with radiant halo, flowing robe silhouette, and wide feathered wings.',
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
  rocket: {
    id: 'rocket',
    label: 'Rocket',
    category: 'object',
    motionProfile: 'vehicle',
    description: 'Tall orbital launch rocket with nose cone, stabilizer fins, porthole, and plasma exhaust.',
    hasAnatomicalColors: true,
    hasFaceFeatures: false,
    hasWings: false,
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
  sword: {
    id: 'sword',
    label: 'Sword',
    category: 'object',
    motionProfile: 'abstract',
    description: 'Gleaming energy broadsword with tapered blade, crossguard, wrapped hilt, and pommel.',
    hasAnatomicalColors: true,
    hasFaceFeatures: false,
    hasWings: false,
  },
  guitar: {
    id: 'guitar',
    label: 'Guitar',
    category: 'object',
    motionProfile: 'abstract',
    description: 'Sculpted acoustic/electric guitar with curved hourglass body, sound hole, neck, strings, and headstock.',
    hasAnatomicalColors: true,
    hasFaceFeatures: false,
    hasWings: false,
  },
  crown: {
    id: 'crown',
    label: 'Royal Crown',
    category: 'object',
    motionProfile: 'abstract',
    description: 'Ornate royal crown with gold band, pointed spires, and floating jewel crests.',
    hasAnatomicalColors: true,
    hasFaceFeatures: false,
    hasWings: false,
  },
  flower: {
    id: 'flower',
    label: 'Lotus Flower',
    category: 'nature',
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
  castle: {
    id: 'castle',
    label: 'Castle',
    category: 'object',
    motionProfile: 'abstract',
    description: 'Fortified fairytale citadel with corner turrets, spire roofs, battlements, and arched keep gate.',
    hasAnatomicalColors: true,
    hasFaceFeatures: false,
    hasWings: false,
  },
  pyramid: {
    id: 'pyramid',
    label: 'Pyramid',
    category: 'object',
    motionProfile: 'abstract',
    description: 'Radiant monument pyramid crowned with a floating golden capstone and orbital ring.',
    hasAnatomicalColors: true,
    hasFaceFeatures: false,
    hasWings: false,
  },
  tree: {
    id: 'tree',
    label: 'Tree',
    category: 'nature',
    motionProfile: 'flower',
    description: 'Sculpted living tree with flared roots, sturdy trunk, branching limbs, and layered glowing canopy.',
    hasAnatomicalColors: true,
    hasFaceFeatures: false,
    hasWings: false,
  },
  mushroom: {
    id: 'mushroom',
    label: 'Mushroom',
    category: 'nature',
    motionProfile: 'flower',
    description: 'Bioluminescent woodland mushroom with curved stem, glowing cap, gills, and luminous spots.',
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
  ocean_wave: {
    id: 'ocean_wave',
    label: 'Ocean Wave',
    category: 'nature',
    motionProfile: 'galaxy',
    description: 'Sweeping cresting ocean wave with deep indigo trough and seafoam curl.',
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
  heart: {
    id: 'heart',
    label: 'Heart',
    category: 'abstract',
    motionProfile: 'abstract',
    description: 'Sculpted pulsing 3D heart formed from luminous rose and crimson particles.',
    hasAnatomicalColors: true,
    hasFaceFeatures: false,
    hasWings: false,
  },
  star: {
    id: 'star',
    label: 'Radiant Star',
    category: 'abstract',
    motionProfile: 'abstract',
    description: 'Multi-pointed luminous celestial star bursting with golden energy rays.',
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
  abstract_sculpture: {
    id: 'abstract_sculpture',
    label: 'Abstract Sculpture',
    category: 'abstract',
    motionProfile: 'abstract',
    description: 'Modern flowing 3D ribbon sculpture with balanced orbital counter-forms.',
    hasAnatomicalColors: true,
    hasFaceFeatures: false,
    hasWings: false,
  },
  custom: {
    id: 'custom',
    label: 'Universal Custom Form',
    category: 'custom',
    motionProfile: 'abstract',
    description: 'Any natural-language form synthesized procedurally via semantic multi-part decomposition.',
    hasAnatomicalColors: true,
    hasFaceFeatures: false,
    hasWings: false,
    supportsExternalAssetFallback: true,
  },
};

export const MORPH_SHAPE_LIST: ShapeDescriptor[] = Object.values(MORPH_SHAPE_CATALOG);

// Order matters: more specific phrases (e.g. "human face", "woman", "sports car") BEFORE broader ones ("human", "man")!
const SHAPE_SYNONYMS: Array<{ id: MorphShapeId; pattern: RegExp }> = [
  { id: 'atomic_sphere', pattern: /\b(?:original(?:\s+atomic)?\s*(?:form|shape|sphere|body)?|default\s*(?:form|sphere)|atomic\s*sphere|back\s*to\s*(?:normal|sphere|original)|sphere\s*form|just\s+a?\s*sphere)\b/i },
  { id: 'face', pattern: /\b(?:human\s*face|person'?s?\s*face|detailed\s*face|man'?s?\s*face|woman'?s?\s*face|face|head\s*silhouette|visage|portrait)\b/i },
  { id: 'woman', pattern: /\b(?:woman|lady|female|girl|goddess|queen|princess|mermaid)\b/i },
  { id: 'man', pattern: /\b(?:man|gentleman|male|boy|guy|(?:warrior|knight|samurai|wizard|king|prince|superhero)(?!\s*(?:helmet|mask|sword|blade|katana|shield|armor|armour|crown|hat|cape|staff|crest)))\b/i },
  { id: 'angel', pattern: /\b(?:angel|archangel|seraph|valkyrie|fairy)\b/i },
  { id: 'robot', pattern: /\b(?:robot|android|cyborg|mech|humanoid\s*robot|iron\s*man)\b/i },
  { id: 'human', pattern: /\b(?:human(?:\s*body|\s*figure|\s*form|\s*silhouette|\s*being)?|full[\s-]*body\s*human|person|humanoid|body\s*silhouette|silhouette|statue\s+of\s+a\s+person)\b/i },
  { id: 'panda', pattern: /\b(?:giant\s+)?panda(?:\s+bear)?\b/i },
  { id: 'tiger', pattern: /\b(?:tiger|tigress)\b/i },
  { id: 'lion', pattern: /\b(?:lion|lioness)\b/i },
  { id: 'wolf', pattern: /\b(?:wolf|fox|coyote)\b/i },
  { id: 'horse', pattern: /\b(?:horse|stallion|unicorn|pegasus|pony|mare)\b/i },
  { id: 'whale', pattern: /\b(?:whale|orca|humpback)\b/i },
  { id: 'shark', pattern: /\b(?:shark|great\s*white)\b/i },
  { id: 'dolphin', pattern: /\b(?:dolphin|porpoise)\b/i },
  { id: 'phoenix', pattern: /\b(?:phoenix|firebird)\b/i },
  { id: 'owl', pattern: /\bowl\b/i },
  { id: 'eagle', pattern: /\b(?:eagle|bird|falcon|hawk|raven|crow|swan|dove)\b/i },
  { id: 'butterfly', pattern: /\b(?:butterfly|moth)\b/i },
  { id: 'elephant', pattern: /\b(?:elephant|mammoth)\b/i },
  { id: 'cat', pattern: /\b(?:cat|kitten|feline|panther|leopard)\b/i },
  { id: 'dog', pattern: /\b(?:dog|puppy|canine|retriever|husky)\b/i },
  { id: 'dragon', pattern: /\b(?:dragon|wyvern|drake)\b/i },
  { id: 'rocket', pattern: /\b(?:rocket|missile|apollo|falcon\s*9)\b/i },
  { id: 'spacecraft', pattern: /\b(?:spacecraft|spaceship|starship|ufo|shuttle|enterprise)\b/i },
  { id: 'aircraft', pattern: /\b(?:aircraft|airplane|aeroplane|plane|jet|fighter\s*jet|helicopter)\b/i },
  { id: 'car', pattern: /\b(?:car|sports\s*car|vehicle|sedan|coupe|supercar|ferrari|lamborghini|tesla|truck|bus)\b/i },
  { id: 'clock', pattern: /\b(?:clock|watch|timepiece|hourglass)\b/i },
  { id: 'sword', pattern: /\b(?:sword|blade|katana|lightsaber|dagger|excalibur)\b/i },
  { id: 'guitar', pattern: /\b(?:guitar|violin|cello|instrument)\b/i },
  { id: 'crown', pattern: /\b(?:crown|tiara|diadem)\b/i },
  { id: 'flower', pattern: /\b(?:flower|lotus|rose|blossom|bloom|sunflower|lily|tulip|cherry\s*blossom)\b/i },
  { id: 'castle', pattern: /\b(?:castle|citadel|fortress|palace)\b/i },
  { id: 'pyramid', pattern: /\b(?:pyramid|ziggurat|monument|obelisk)\b/i },
  { id: 'building', pattern: /\b(?:building|skyscraper|tower|city|bridge|house|temple)\b/i },
  { id: 'mushroom', pattern: /\b(?:mushroom|toadstool|fungus)\b/i },
  { id: 'tree', pattern: /\b(?:tree|oak|pine|willow|bonsai|forest|redwood)\b/i },
  { id: 'ocean_wave', pattern: /\b(?:ocean\s*wave|tsunami|wave|sea\s*wave)\b/i },
  { id: 'mountain', pattern: /\b(?:mountain|peak|volcano|alps|everest|cliff)\b/i },
  { id: 'planet', pattern: /\b(?:planet|saturn|earth|world|globe|jupiter|mars)\b/i },
  { id: 'galaxy', pattern: /\b(?:galaxy|milky\s*way|nebula|cosmos|universe|black\s*hole)\b/i },
  { id: 'flame', pattern: /\b(?:flame|fire|blaze|inferno|bonfire|camp\s*fire)\b/i },
  { id: 'heart', pattern: /\b(?:heart|love\s*shape)\b/i },
  { id: 'star', pattern: /\b(?:star|supernova|constellation|comet)\b/i },
  { id: 'helix', pattern: /\b(?:double\s*helix|dna|helix)\b/i },
  { id: 'fractal', pattern: /\b(?:fractal|mandelbrot|sacred\s*geometry|crystal|gem|diamond)\b/i },
  { id: 'torus', pattern: /\b(?:torus|donut|doughnut|ring\s*knot|mobius)\b/i },
  { id: 'spiral', pattern: /\b(?:spiral|whirlpool|cyclone|tornado|vortex)\b/i },
  { id: 'cube', pattern: /\b(?:cube|tesseract|hypercube|box|octahedron)\b/i },
  { id: 'abstract_sculpture', pattern: /\b(?:abstract(?:\s*sculpture|\s*form|\s*art|\s*shape)?|sculpture|infinity\s*knot|ribbon\s*art|modern\s*art)\b/i },
];

const TRANSFORM_VERBS =
  /\b(?:turn\s+(?:yourself\s+)?(?:in\s*to|into|to)|transform\s+(?:yourself\s+)?(?:in\s*to|into|to)|shape\s+(?:yourself\s+)?(?:like|into|as)|morph\s+(?:yourself\s+)?(?:in\s*to|into|to)|become\s+(?:a|an|the)?|now\s+(?:become|be|turn\s+into)|make\s+yourself\s+(?:look\s+)?like|take\s+the\s+(?:form|shape)\s+of|change\s+(?:your\s+)?(?:form|shape|body)\s+(?:to|into)|look\s+like|return\s+to\s+your\s+original|back\s+to\s+your\s+original|restore\s+(?:your\s+)?original|revert\s+to\s+(?:your\s+)?original|shift\s+into|form\s+(?:a|an|the))\b/i;

const KEEP_TALKING_RX =
  /\b(?:keep\s+talking|continue\s+talking|keep\s+speaking|stay\s+with\s+me|while\s+talking|and\s+talk|keep\s+chatting|don'?t\s+stop\s+talking)\b/i;

const FLAP_ACTION_RX = /\b(?:flap\s+(?:your\s+)?wings|spread\s+(?:your\s+)?wings|fly)\b/i;

// Non-physical adjectives that should NOT trigger a shape morph (e.g. "become calmer", "turn blue")
const NON_PHYSICAL_ONLY_RX =
  /^(?:smarter|faster|quieter|louder|calmer|happier|sadder|angrier|nicer|better|silent|quiet|brighter|dimmer|smaller|bigger|compact|energetic|peaceful|kind|wise|red|blue|crimson|purple|violet|cyan|amber|emerald|green|gold|golden|silver|white|black|pink|orange|indigo|teal|magenta)$/i;

/**
 * Resolves ANY arbitrary shape string (catalog id, synonym, or natural-language description)
 * into a guaranteed MorphShapeId + human label. Never rejects valid creative requests!
 */
export function resolveShapeInput(shapeInput: string, customDescription?: string): {
  shapeId: MorphShapeId;
  label: string;
  customDescription?: string;
} {
  const cleaned = shapeInput.trim();
  const lower = cleaned.toLowerCase().replace(/[\s-]+/g, '_');

  if (lower in MORPH_SHAPE_CATALOG && lower !== 'custom') {
    const id = lower as MorphShapeId;
    return {
      shapeId: id,
      label: customDescription ? titleCaseShort(customDescription) : MORPH_SHAPE_CATALOG[id].label,
      customDescription,
    };
  }

  const probe = `${cleaned} ${customDescription ?? ''}`.trim();
  for (const s of SHAPE_SYNONYMS) {
    if (s.pattern.test(probe)) {
      return {
        shapeId: s.id,
        label: MORPH_SHAPE_CATALOG[s.id].label,
        customDescription: probe,
      };
    }
  }

  const desc = (customDescription || cleaned || 'abstract sculpture').trim();
  return {
    shapeId: 'custom',
    label: titleCaseShort(desc),
    customDescription: desc,
  };
}

function titleCaseShort(input: string): string {
  const trimmed = input.trim().slice(0, 36);
  return trimmed.replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Understands natural-language requests to transform VISION's physical particle body.
 * Distinguishes actual transform requests from casual reactions like "you look cute"
 * and non-physical requests like "become calmer" or "turn crimson".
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
    /^(?:original\s+form|atomic\s+sphere|sphere)$/i.test(raw)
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
          customDescription: raw,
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

  // Match known shapes OR synthesize any arbitrary noun phrase when transformation intent is expressed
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
          confidence: 0.96,
          customDescription: raw,
        };
      }
    }

    // Extract open-ended user-described shape phrase cleanly
    const customMatch = raw.match(
      /(?:turn\s+(?:yourself\s+)?into|transform\s+(?:yourself\s+)?into|shape\s+(?:yourself\s+)?(?:like|into|as)|morph\s+(?:yourself\s+)?into|now\s+(?:become|be)|become|make\s+yourself\s+(?:look\s+)?like|take\s+the\s+(?:form|shape)\s+of|shift\s+into|form)\s+(?:a|an|the)?\s*([^.,!?]+)/i,
    );
    const desc = customMatch?.[1]
      ?.replace(KEEP_TALKING_RX, '')
      .replace(/\band\s*$/i, '')
      .trim();
    if (desc && desc.length >= 2) {
      if (NON_PHYSICAL_ONLY_RX.test(desc)) {
        return none;
      }
      // If a phrase combines colour + adjective + noun (e.g. "glowing crimson samurai helmet"), keep it!
      const words = desc.split(/\s+/);
      if (words.length === 1 && NON_PHYSICAL_ONLY_RX.test(words[0])) {
        return none;
      }
      return {
        detected: true,
        shapeId: 'custom',
        rawPhrase: raw,
        label: titleCaseShort(desc),
        action: 'transform',
        keepTalking,
        confidence: 0.84,
        customDescription: desc,
        fallbackReason:
          'Synthesizing a balanced multi-part procedural particle sculpture from your description.',
      };
    }
  }

  return none;
}

export class ShapeUnderstandingEngine {
  public parse(input: string): ShapeIntent {
    return understandShapeRequest(input);
  }

  public resolve(shapeInput: string, customDescription?: string) {
    return resolveShapeInput(shapeInput, customDescription);
  }

  public getDescriptor(id: MorphShapeId): ShapeDescriptor {
    return MORPH_SHAPE_CATALOG[id] ?? MORPH_SHAPE_CATALOG.custom;
  }

  public listSupportedShapes(): ShapeDescriptor[] {
    return MORPH_SHAPE_LIST;
  }
}
