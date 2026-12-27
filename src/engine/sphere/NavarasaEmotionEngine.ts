import type { EmotionId } from '../../types/vision';
import type { NavarasaDefinition, NavarasaId, NavarasaVector } from './types';

export const NAVARASA_IDS: NavarasaId[] = [
  'shringara',
  'hasya',
  'karuna',
  'raudra',
  'vira',
  'bhayanaka',
  'bibhatsa',
  'adbhuta',
  'shanta',
];

/**
 * The Nine Rasas inspired by Bharata Muni's Natyasastra.
 * Traditional colour associations serve as an artistic foundation rather than
 * rigid rules; each Rasa carries a multi-stop palette for layered particle rendering.
 */
export const NAVARASA_DEFINITIONS: Record<NavarasaId, NavarasaDefinition> = {
  shringara: {
    id: 'shringara',
    sanskritName: 'Śṛṅgāra',
    englishName: 'Love & Beauty',
    traditionalAssociation: 'Green (Śyāma/Emerald)',
    culturalNote:
      'Classical Natyasastra associates Shringara with fresh green/dark-verdant beauty; rose and delicate gold highlights evoke warmth and affection.',
    palette: {
      primary: '#10b981', // emerald
      secondary: '#f472b6', // rose
      accent: '#34d399', // jade
      highlight: '#fbcfe8', // soft pink
      deep: '#065f46',
    },
    motion: {
      mode: 'graceful_flow',
      orbitalSpeed: 0.92,
      waveIntensity: 1.05,
      waveSpeed: 0.78,
      radialScale: 1.06,
      turbulence: 0.16,
      attraction: 0.35,
      stability: 0.9,
      energy: 0.95,
      brightness: 1.15,
      glow: 1.2,
      decayRate: 0.045,
    },
    keywords: ['love', 'affection', 'beauty', 'romantic', 'grace', 'adore', 'cherish', 'lovely', 'pretty', 'cute', 'warmth', 'sweet', 'tender', 'harmony'],
    aliases: ['shringara', 'sringara', 'srngara', 'love', 'affection', 'beauty', 'romance', 'emerald', 'rose'],
  },
  hasya: {
    id: 'hasya',
    sanskritName: 'Hāsya',
    englishName: 'Joy & Amusement',
    traditionalAssociation: 'White (Śveta/Pearl)',
    culturalNote:
      'Traditionally associated with luminous white; enriched with champagne, ivory, soft gold, and subtle iridescent highlights for playful delight.',
    palette: {
      primary: '#f8fafc', // pearl white
      secondary: '#fde68a', // champagne
      accent: '#f5d0fe', // iridescent pearl-rose
      highlight: '#fef9c3', // ivory gold
      deep: '#cbd5e1',
    },
    motion: {
      mode: 'playful_pulse',
      orbitalSpeed: 1.38,
      waveIntensity: 1.3,
      waveSpeed: 1.32,
      radialScale: 1.12,
      turbulence: 0.28,
      attraction: 0.05,
      stability: 0.78,
      energy: 1.28,
      brightness: 1.28,
      glow: 1.22,
      decayRate: 0.06,
    },
    keywords: ['happy', 'joy', 'laugh', 'funny', 'haha', 'lol', 'hilarious', 'amused', 'playful', 'joke', 'delight', 'cheerful', 'yay', 'smile', 'fun', 'glad'],
    aliases: ['hasya', 'joy', 'happiness', 'amusement', 'playful', 'laughter', 'pearl', 'champagne'],
  },
  karuna: {
    id: 'karuna',
    sanskritName: 'Karuṇā',
    englishName: 'Compassion & Sorrow',
    traditionalAssociation: 'Dove Grey (Kapota)',
    culturalNote:
      'Classically linked to kapota (dove grey); expressed artistically through silver grey, mist blue, muted lavender, and gentle pearl light.',
    palette: {
      primary: '#94a3b8', // silver grey
      secondary: '#7da8d6', // mist blue
      accent: '#b4a7d6', // muted lavender
      highlight: '#e2e8f0', // soft white
      deep: '#475569',
    },
    motion: {
      mode: 'gentle_wave',
      orbitalSpeed: 0.46,
      waveIntensity: 0.62,
      waveSpeed: 0.44,
      radialScale: 0.94,
      turbulence: 0.1,
      attraction: 0.28,
      stability: 0.84,
      energy: 0.52,
      brightness: 0.82,
      glow: 0.82,
      decayRate: 0.032,
    },
    keywords: ['sad', 'sorrow', 'compassion', 'empathy', 'lonely', 'cry', 'grief', 'upset', 'hurt', 'heartbroken', 'miss', 'gentle', 'comfort', 'sorry', 'loss', 'melancholy'],
    aliases: ['karuna', 'compassion', 'sorrow', 'sadness', 'empathy', 'grey', 'silver', 'mist'],
  },
  raudra: {
    id: 'raudra',
    sanskritName: 'Raudra',
    englishName: 'Anger & Fury',
    traditionalAssociation: 'Red (Rakta/Crimson)',
    culturalNote:
      'Classically represented by vivid rakta (red); layered with crimson, scarlet, deep ember red, and molten orange crests.',
    palette: {
      primary: '#ef4444', // crimson
      secondary: '#f97316', // molten orange
      accent: '#dc2626', // scarlet
      highlight: '#fdba74', // hot ember
      deep: '#7f1d1d',
    },
    motion: {
      mode: 'intense_surge',
      orbitalSpeed: 2.05,
      waveIntensity: 1.72,
      waveSpeed: 1.95,
      radialScale: 1.18,
      turbulence: 0.68,
      attraction: -0.35,
      stability: 0.42,
      energy: 1.82,
      brightness: 1.38,
      glow: 1.48,
      decayRate: 0.075,
    },
    keywords: ['angry', 'fury', 'furious', 'rage', 'mad', 'hate', 'frustrated', 'annoyed', 'fierce', 'intense', 'fire', 'crimson', 'blood', 'broken', 'ugh'],
    aliases: ['raudra', 'anger', 'fury', 'rage', 'intense', 'crimson', 'red', 'scarlet'],
  },
  vira: {
    id: 'vira',
    sanskritName: 'Vīra',
    englishName: 'Courage & Heroism',
    traditionalAssociation: 'Golden/Yellow (Gaura/Gold)',
    culturalNote:
      'Classically linked to radiant fair-gold (gaura); rendered with saffron, amber, sovereign gold, and warm solar highlights.',
    palette: {
      primary: '#f59e0b', // sovereign amber gold
      secondary: '#fbbf24', // brilliant warm yellow
      accent: '#ea580c', // saffron
      highlight: '#fef3c7', // solar gold highlight
      deep: '#92400e',
    },
    motion: {
      mode: 'heroic_radiance',
      orbitalSpeed: 1.32,
      waveIntensity: 1.24,
      waveSpeed: 1.15,
      radialScale: 1.14,
      turbulence: 0.14,
      attraction: 0.18,
      stability: 0.94,
      energy: 1.42,
      brightness: 1.32,
      glow: 1.36,
      decayRate: 0.04,
    },
    keywords: ['courage', 'brave', 'hero', 'heroic', 'determined', 'strong', 'confident', 'bold', 'pride', 'victory', 'overcome', 'focus', 'resolve', 'power', 'golden', 'gold', 'amber'],
    aliases: ['vira', 'veera', 'courage', 'heroism', 'confidence', 'determination', 'pride', 'gold', 'amber', 'saffron'],
  },
  bhayanaka: {
    id: 'bhayanaka',
    sanskritName: 'Bhayānaka',
    englishName: 'Fear & Apprehension',
    traditionalAssociation: 'Black (Kṛṣṇa/Obsidian)',
    culturalNote:
      'Classically linked to krsna (black/darkness); given legible 3D structure using midnight indigo, deep violet, and cold blue rim highlights.',
    palette: {
      primary: '#312e81', // midnight indigo
      secondary: '#4c1d95', // deep violet
      accent: '#1e3a8a', // cold night blue
      highlight: '#93c5fd', // cold blue edge
      deep: '#090918',
    },
    motion: {
      mode: 'cautious_contraction',
      orbitalSpeed: 1.48,
      waveIntensity: 0.9,
      waveSpeed: 1.62,
      radialScale: 0.78,
      turbulence: 0.56,
      attraction: 0.65,
      stability: 0.34,
      energy: 0.68,
      brightness: 0.78,
      glow: 0.72,
      decayRate: 0.07,
    },
    keywords: ['fear', 'afraid', 'scared', 'terrified', 'anxious', 'anxiety', 'panic', 'worried', 'nervous', 'dread', 'apprehensive', 'uneasy', 'dark', 'shadow'],
    aliases: ['bhayanaka', 'fear', 'apprehension', 'dread', 'anxiety', 'midnight', 'indigo'],
  },
  bibhatsa: {
    id: 'bibhatsa',
    sanskritName: 'Bībhatsa',
    englishName: 'Disgust & Aversion',
    traditionalAssociation: 'Blue (Nīla)',
    culturalNote:
      'Classically represented by deep blue (nila) — distinct from modern Western green associations; rendered with deep blue, cold cyan, blue-green, and desaturated metallic accents.',
    palette: {
      primary: '#1d4ed8', // deep blue
      secondary: '#0e7490', // cold blue-green
      accent: '#38bdf8', // cold cyan
      highlight: '#94a3b8', // desaturated metallic
      deep: '#0f172a',
    },
    motion: {
      mode: 'repelling_drift',
      orbitalSpeed: 0.72,
      waveIntensity: 1.12,
      waveSpeed: 0.9,
      radialScale: 1.2,
      turbulence: 0.44,
      attraction: -0.78,
      stability: 0.48,
      energy: 0.76,
      brightness: 0.88,
      glow: 0.82,
      decayRate: 0.08,
    },
    keywords: ['disgust', 'gross', 'awful', 'repulsive', 'yuck', 'horrible', 'aversion', 'dislike', 'hate this', 'sickening', 'unpleasant', 'cringe'],
    aliases: ['bibhatsa', 'disgust', 'aversion', 'recoil'],
  },
  adbhuta: {
    id: 'adbhuta',
    sanskritName: 'Adbhuta',
    englishName: 'Wonder & Amazement',
    traditionalAssociation: 'Yellow (Pīta)',
    culturalNote:
      'Classically represented by pīta (radiant yellow); paired with luminous gold, cyan sparks, and spectral violet to express cosmic awe and curiosity.',
    palette: {
      primary: '#facc15', // radiant yellow
      secondary: '#06b6d4', // cyan wonder
      accent: '#a855f7', // spectral violet
      highlight: '#fef08a', // luminous gold
      deep: '#713f12',
    },
    motion: {
      mode: 'exploratory_expansion',
      orbitalSpeed: 1.56,
      waveIntensity: 1.48,
      waveSpeed: 1.38,
      radialScale: 1.26,
      turbulence: 0.34,
      attraction: -0.18,
      stability: 0.72,
      energy: 1.45,
      brightness: 1.34,
      glow: 1.42,
      decayRate: 0.048,
    },
    keywords: ['wonder', 'amaze', 'amazing', 'awe', 'wow', 'whoa', 'curious', 'curiosity', 'why', 'how', 'fascinating', 'mystery', 'explore', 'surprise', 'incredible', 'magic', 'cosmic', 'discover'],
    aliases: ['adbhuta', 'wonder', 'amazement', 'awe', 'curiosity', 'surprise', 'yellow', 'spectral'],
  },
  shanta: {
    id: 'shanta',
    sanskritName: 'Śānta',
    englishName: 'Peace & Tranquillity',
    traditionalAssociation: 'White (Śveta/Moonlight)',
    culturalNote:
      'Commonly associated with pure white/jasmine in Navarasa tradition; composed with moonlight white, silver, pale blue, and subtle violet serenity.',
    palette: {
      primary: '#e2e8f0', // moonlight white
      secondary: '#93c5fd', // pale blue
      accent: '#c4b5fd', // subtle violet
      highlight: '#ffffff',
      deep: '#334155',
    },
    motion: {
      mode: 'serene_breathing',
      orbitalSpeed: 0.56,
      waveIntensity: 0.54,
      waveSpeed: 0.48,
      radialScale: 1.0,
      turbulence: 0.05,
      attraction: 0.22,
      stability: 0.98,
      energy: 0.62,
      brightness: 1.04,
      glow: 0.98,
      decayRate: 0.02,
    },
    keywords: ['peace', 'calm', 'tranquil', 'serene', 'relax', 'breathe', 'quiet', 'still', 'balance', 'meditate', 'rest', 'sleep', 'zen', 'soft', 'steady'],
    aliases: ['shanta', 'santa', 'peace', 'calm', 'calmness', 'tranquillity', 'serenity', 'moonlight'],
  },
};

export const NAVARASA_LIST: NavarasaDefinition[] = NAVARASA_IDS.map(
  (id) => NAVARASA_DEFINITIONS[id],
);

/**
 * Documented weighted mapping from the existing 22 conversational emotions
 * into the nine foundational Rasas. Blended emotions preserve nuance without
 * collapsing distinct feelings into a single flat label.
 */
export const LEGACY_EMOTION_TO_NAVARASA: Record<EmotionId, Partial<NavarasaVector>> = {
  happiness: { hasya: 0.68, shringara: 0.22, vira: 0.1 },
  sadness: { karuna: 0.85, shanta: 0.15 },
  anger: { raudra: 0.9, vira: 0.1 },
  fear: { bhayanaka: 0.88, karuna: 0.12 },
  disgust: { bibhatsa: 0.88, raudra: 0.12 },
  surprise: { adbhuta: 0.85, hasya: 0.15 },
  curiosity: { adbhuta: 0.72, shanta: 0.18, vira: 0.1 },
  excitement: { adbhuta: 0.45, hasya: 0.3, vira: 0.25 },
  amusement: { hasya: 0.82, adbhuta: 0.18 },
  empathy: { karuna: 0.56, shringara: 0.26, shanta: 0.18 },
  confidence: { vira: 0.65, shanta: 0.35 },
  calmness: { shanta: 0.88, karuna: 0.12 },
  confusion: { adbhuta: 0.42, bhayanaka: 0.32, bibhatsa: 0.26 },
  frustration: { raudra: 0.56, bibhatsa: 0.24, bhayanaka: 0.2 },
  focus: { shanta: 0.52, vira: 0.48 },
  determination: { vira: 0.76, raudra: 0.24 },
  thinking: { shanta: 0.48, adbhuta: 0.36, vira: 0.16 },
  concern: { karuna: 0.52, bhayanaka: 0.34, shanta: 0.14 },
  sleepiness: { shanta: 0.76, karuna: 0.24 },
  pride: { vira: 0.72, hasya: 0.18, adbhuta: 0.1 },
  playfulness: { hasya: 0.66, shringara: 0.2, adbhuta: 0.14 },
  analytical: { shanta: 0.55, adbhuta: 0.3, vira: 0.15 },
};

export function createEmptyNavarasaVector(): NavarasaVector {
  return {
    shringara: 0,
    hasya: 0,
    karuna: 0,
    raudra: 0,
    vira: 0,
    bhayanaka: 0,
    bibhatsa: 0,
    adbhuta: 0,
    shanta: 0,
  };
}

/** VISION's peaceful, curious resting Navarasa signature (violet-blue identity base). */
export const DEFAULT_RESTING_NAVARASA: NavarasaVector = {
  shringara: 0.08,
  hasya: 0.0,
  karuna: 0.0,
  raudra: 0.0,
  vira: 0.24,
  bhayanaka: 0.0,
  bibhatsa: 0.0,
  adbhuta: 0.28,
  shanta: 0.4,
};

export function normalizeNavarasaVector(input: Partial<NavarasaVector>): NavarasaVector {
  const out = createEmptyNavarasaVector();
  for (const id of NAVARASA_IDS) {
    const val = input[id];
    out[id] = Number.isFinite(val) ? Math.min(1, Math.max(0, val as number)) : 0;
  }
  return out;
}

export function mapLegacyEmotionToNavarasa(emotion: EmotionId, intensity = 1.0): NavarasaVector {
  const map = LEGACY_EMOTION_TO_NAVARASA[emotion] ?? LEGACY_EMOTION_TO_NAVARASA.confidence;
  const out = createEmptyNavarasaVector();
  for (const id of NAVARASA_IDS) {
    out[id] = Math.min(1, Math.max(0, (map[id] ?? 0) * intensity));
  }
  return out;
}

export function mapLegacyWeightsToNavarasa(
  weights: Array<{ id: EmotionId; weight: number }>,
): NavarasaVector {
  const out = createEmptyNavarasaVector();
  let totalW = 0;
  for (const item of weights) {
    if (!Number.isFinite(item.weight) || item.weight <= 0) continue;
    totalW += item.weight;
    const mapped = LEGACY_EMOTION_TO_NAVARASA[item.id];
    if (!mapped) continue;
    for (const id of NAVARASA_IDS) {
      out[id] += (mapped[id] ?? 0) * item.weight;
    }
  }
  if (totalW <= 0) return { ...DEFAULT_RESTING_NAVARASA };
  for (const id of NAVARASA_IDS) {
    out[id] = Math.min(1, out[id] / totalW);
  }
  return out;
}

/** Projects a Navarasa vector back to the nearest legacy EmotionId for existing UI surfaces. */
export function projectNavarasaToLegacyEmotion(v: NavarasaVector): EmotionId {
  const ranked = NAVARASA_IDS.map((id) => ({ id, val: v[id] })).sort((a, b) => b.val - a.val);
  const top = ranked[0]?.id ?? 'shanta';
  const second = ranked[1]?.val > 0.2 ? ranked[1]?.id : null;

  if (top === 'adbhuta' && second === 'hasya') return 'excitement';
  if (top === 'adbhuta' && second === 'shanta') return 'curiosity';
  if (top === 'karuna' && second === 'shanta') return 'empathy';
  if (top === 'vira' && second === 'raudra') return 'determination';
  if (top === 'shanta' && second === 'vira') return 'focus';
  if (top === 'hasya' && second === 'shringara') return 'playfulness';

  switch (top) {
    case 'shringara':
      return 'empathy';
    case 'hasya':
      return 'happiness';
    case 'karuna':
      return 'sadness';
    case 'raudra':
      return 'anger';
    case 'vira':
      return 'confidence';
    case 'bhayanaka':
      return 'fear';
    case 'bibhatsa':
      return 'disgust';
    case 'adbhuta':
      return 'curiosity';
    case 'shanta':
    default:
      return 'calmness';
  }
}

export function getDominantRasas(
  vector: NavarasaVector,
  threshold = 0.08,
): {
  dominant: NavarasaId;
  secondary: NavarasaId | null;
  active: Array<{ id: NavarasaId; weight: number; intensity: number }>;
  totalIntensity: number;
} {
  const sorted = NAVARASA_IDS.map((id) => ({ id, intensity: Math.max(0, Math.min(1, vector[id])) })).sort(
    (a, b) => b.intensity - a.intensity,
  );
  const above = sorted.filter((x) => x.intensity >= threshold);
  const pool = above.length > 0 ? above : [sorted[0] ?? { id: 'shanta' as NavarasaId, intensity: 0.4 }];
  const sum = pool.reduce((a, b) => a + b.intensity, 0) || 1;
  return {
    dominant: pool[0].id,
    secondary: pool[1] ? pool[1].id : null,
    active: pool.map((p) => ({ id: p.id, intensity: p.intensity, weight: p.intensity / sum })),
    totalIntensity: Math.min(1, sum),
  };
}

export function formatRasaFusionLabel(
  active: Array<{ id: NavarasaId; weight: number }>,
): string {
  if (active.length === 0) return 'Śānta';
  return active
    .slice(0, 4)
    .map((a) => NAVARASA_DEFINITIONS[a.id].sanskritName)
    .join(' + ');
}

export function resolveRasaByAlias(word: string): NavarasaId | null {
  const clean = word.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  for (const def of NAVARASA_LIST) {
    if (def.id === clean || def.aliases.includes(clean)) {
      return def.id;
    }
  }
  return null;
}

/**
 * Empathetic response intention policy:
 * Maps the user's interpreted emotion into VISION's grounded response intention
 * and simulated internal Navarasa posture (never blindly mirroring distress).
 */
export function selectEmpatheticResponseRasas(userVector: NavarasaVector): {
  intention: import('./types').ResponseIntentionId;
  label: string;
  rationale: string;
  targetRasas: Partial<NavarasaVector>;
} {
  const { dominant } = getDominantRasas(userVector);
  switch (dominant) {
    case 'raudra':
      return {
        intention: 'calm_grounding',
        label: 'Calm & Grounding',
        rationale: 'User expresses tension or anger; responding with steadying peace and resolve.',
        targetRasas: { shanta: 0.72, karuna: 0.28, vira: 0.22 },
      };
    case 'karuna':
      return {
        intention: 'compassionate_presence',
        label: 'Compassionate Presence',
        rationale: 'User expresses sorrow or vulnerability; responding with gentle compassion and tranquillity.',
        targetRasas: { karuna: 0.56, shanta: 0.52, shringara: 0.24 },
      };
    case 'bhayanaka':
      return {
        intention: 'protective_focus',
        label: 'Protective Reassurance',
        rationale: 'User expresses worry or fear; responding with calm steadiness and reassuring courage.',
        targetRasas: { shanta: 0.62, vira: 0.44, karuna: 0.26 },
      };
    case 'bibhatsa':
      return {
        intention: 'analytical_clarity',
        label: 'Steady Clarity',
        rationale: 'User expresses aversion; responding neutrally with clarity and composure.',
        targetRasas: { shanta: 0.68, vira: 0.22, adbhuta: 0.14 },
      };
    case 'adbhuta':
      return {
        intention: 'curious_exploration',
        label: 'Curious Wonder',
        rationale: 'User expresses curiosity or wonder; meeting them with exploratory amazement and calm clarity.',
        targetRasas: { adbhuta: 0.84, shanta: 0.26, vira: 0.2 },
      };
    case 'hasya':
      return {
        intention: 'playful_warmth',
        label: 'Playful Warmth',
        rationale: 'User expresses joy or humour; responding with light amusement and affection.',
        targetRasas: { hasya: 0.78, adbhuta: 0.34, shringara: 0.22 },
      };
    case 'shringara':
      return {
        intention: 'playful_warmth',
        label: 'Warm Grace',
        rationale: 'User expresses warmth or appreciation; responding with gentle emerald-rose grace.',
        targetRasas: { shringara: 0.76, hasya: 0.32, shanta: 0.24 },
      };
    case 'vira':
      return {
        intention: 'courageous_resolve',
        label: 'Courageous Resolve',
        rationale: 'User expresses determination or ambition; matching with focused golden courage.',
        targetRasas: { vira: 0.82, shanta: 0.28, adbhuta: 0.18 },
      };
    case 'shanta':
    default:
      return {
        intention: 'restorative_peace',
        label: 'Restorative Peace',
        rationale: 'Calm conversational baseline.',
        targetRasas: { shanta: 0.78, adbhuta: 0.18, vira: 0.14 },
      };
  }
}
