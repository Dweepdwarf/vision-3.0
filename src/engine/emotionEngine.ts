import type { EmotionId, EmotionVisualMapping, OperationalState } from '../types/vision';

export const EMOTION_IDS: EmotionId[] = [
  'happiness',
  'sadness',
  'anger',
  'fear',
  'disgust',
  'surprise',
  'curiosity',
  'excitement',
  'amusement',
  'empathy',
  'confidence',
  'calmness',
  'confusion',
  'frustration',
  'focus',
  'determination',
  'thinking',
  'concern',
  'sleepiness',
  'pride',
  'playfulness',
  'analytical',
];

export const EMOTION_MAPPINGS: Record<EmotionId, EmotionVisualMapping> = {
  happiness: {
    id: 'happiness',
    label: 'Happiness',
    description: 'Golden-cyan illumination, lively orbitals, upbeat energy waves.',
    primaryColor: '#22d3ee',
    secondaryColor: '#fbbf24',
    waveColor: '#fde047',
    brightness: 1.25,
    velocity: 1.25,
    orbitalSpeed: 1.3,
    waveAmplitude: 1.2,
    waveSpeed: 1.25,
    glow: 1.25,
    density: 1.0,
    disintegrationBias: 0.0,
    reconstructionRate: 1.2,
  },
  sadness: {
    id: 'sadness',
    label: 'Sadness',
    description: 'Deep slate-blue atoms, slow drift, subdued illumination.',
    primaryColor: '#2563eb',
    secondaryColor: '#1e3a8a',
    waveColor: '#3b82f6',
    brightness: 0.72,
    velocity: 0.45,
    orbitalSpeed: 0.42,
    waveAmplitude: 0.55,
    waveSpeed: 0.45,
    glow: 0.7,
    density: 0.9,
    disintegrationBias: 0.08,
    reconstructionRate: 0.65,
  },
  anger: {
    id: 'anger',
    label: 'Anger',
    description: 'Crimson atomic surge, aggressive orbital velocity, sharp pulses.',
    primaryColor: '#ef4444',
    secondaryColor: '#991b1b',
    waveColor: '#f97316',
    brightness: 1.4,
    velocity: 1.9,
    orbitalSpeed: 2.1,
    waveAmplitude: 1.65,
    waveSpeed: 1.95,
    glow: 1.45,
    density: 1.0,
    disintegrationBias: 0.14,
    reconstructionRate: 1.5,
  },
  fear: {
    id: 'fear',
    label: 'Fear',
    description: 'Pale violet-blue tremor, jittered orbitals, contracting core.',
    primaryColor: '#6366f1',
    secondaryColor: '#312e81',
    waveColor: '#a5b4fc',
    brightness: 0.88,
    velocity: 1.6,
    orbitalSpeed: 1.4,
    waveAmplitude: 1.15,
    waveSpeed: 1.8,
    glow: 0.9,
    density: 0.85,
    disintegrationBias: 0.18,
    reconstructionRate: 1.0,
  },
  disgust: {
    id: 'disgust',
    label: 'Disgust',
    description: 'Muted olive-emerald recoil, irregular orbital tilt.',
    primaryColor: '#65a30d',
    secondaryColor: '#365314',
    waveColor: '#84cc16',
    brightness: 0.82,
    velocity: 0.75,
    orbitalSpeed: 0.7,
    waveAmplitude: 0.85,
    waveSpeed: 0.85,
    glow: 0.75,
    density: 0.88,
    disintegrationBias: 0.12,
    reconstructionRate: 0.8,
  },
  surprise: {
    id: 'surprise',
    label: 'Surprise',
    description: 'Rapid white-cyan flare, sudden expanding wave burst.',
    primaryColor: '#38bdf8',
    secondaryColor: '#f8fafc',
    waveColor: '#e0f2fe',
    brightness: 1.55,
    velocity: 1.85,
    orbitalSpeed: 1.75,
    waveAmplitude: 1.75,
    waveSpeed: 2.0,
    glow: 1.6,
    density: 1.0,
    disintegrationBias: 0.22,
    reconstructionRate: 1.65,
  },
  curiosity: {
    id: 'curiosity',
    label: 'Curiosity',
    description: 'Violet and cyan exploration, buoyant orbiting filaments.',
    primaryColor: '#8b5cf6',
    secondaryColor: '#06b6d4',
    waveColor: '#22d3ee',
    brightness: 1.18,
    velocity: 1.15,
    orbitalSpeed: 1.25,
    waveAmplitude: 1.15,
    waveSpeed: 1.2,
    glow: 1.2,
    density: 1.0,
    disintegrationBias: 0.04,
    reconstructionRate: 1.1,
  },
  excitement: {
    id: 'excitement',
    label: 'Excitement',
    description: 'High-luminance electric-magenta bloom, fast sweeping waves.',
    primaryColor: '#06b6d4',
    secondaryColor: '#a855f7',
    waveColor: '#38bdf8',
    brightness: 1.5,
    velocity: 1.75,
    orbitalSpeed: 1.85,
    waveAmplitude: 1.55,
    waveSpeed: 1.7,
    glow: 1.5,
    density: 1.0,
    disintegrationBias: 0.07,
    reconstructionRate: 1.45,
  },
  amusement: {
    id: 'amusement',
    label: 'Amusement',
    description: 'Bright teal-violet bounce, rhythmic harmonic wavelets.',
    primaryColor: '#2dd4bf',
    secondaryColor: '#818cf8',
    waveColor: '#5eead4',
    brightness: 1.2,
    velocity: 1.3,
    orbitalSpeed: 1.35,
    waveAmplitude: 1.2,
    waveSpeed: 1.3,
    glow: 1.15,
    density: 1.0,
    disintegrationBias: 0.02,
    reconstructionRate: 1.25,
  },
  empathy: {
    id: 'empathy',
    label: 'Empathy',
    description: 'Soft violet-blue halo, gentle breathing waves, warm core.',
    primaryColor: '#818cf8',
    secondaryColor: '#c084fc',
    waveColor: '#93c5fd',
    brightness: 1.02,
    velocity: 0.68,
    orbitalSpeed: 0.72,
    waveAmplitude: 0.85,
    waveSpeed: 0.72,
    glow: 1.15,
    density: 1.0,
    disintegrationBias: 0.0,
    reconstructionRate: 0.9,
  },
  confidence: {
    id: 'confidence',
    label: 'Confidence',
    description: 'Electric blue core, disciplined orbital geometry, steady pulses.',
    primaryColor: '#3b82f6',
    secondaryColor: '#60a5fa',
    waveColor: '#7c3aed',
    brightness: 1.22,
    velocity: 0.95,
    orbitalSpeed: 1.05,
    waveAmplitude: 1.0,
    waveSpeed: 0.95,
    glow: 1.25,
    density: 1.0,
    disintegrationBias: 0.0,
    reconstructionRate: 1.35,
  },
  calmness: {
    id: 'calmness',
    label: 'Calmness',
    description: 'Soft sapphire calm, slow silky wave ribbons.',
    primaryColor: '#60a5fa',
    secondaryColor: '#1d4ed8',
    waveColor: '#38bdf8',
    brightness: 0.95,
    velocity: 0.55,
    orbitalSpeed: 0.55,
    waveAmplitude: 0.65,
    waveSpeed: 0.55,
    glow: 0.95,
    density: 1.0,
    disintegrationBias: 0.0,
    reconstructionRate: 0.9,
  },
  confusion: {
    id: 'confusion',
    label: 'Confusion',
    description: 'Shifting indigo-amber arcs, asynchronous orbital wobble.',
    primaryColor: '#6366f1',
    secondaryColor: '#f59e0b',
    waveColor: '#fbbf24',
    brightness: 1.0,
    velocity: 1.1,
    orbitalSpeed: 0.9,
    waveAmplitude: 1.3,
    waveSpeed: 1.15,
    glow: 0.95,
    density: 0.92,
    disintegrationBias: 0.16,
    reconstructionRate: 0.78,
  },
  frustration: {
    id: 'frustration',
    label: 'Frustration',
    description: 'Hot amber-crimson oscillation, tense turbulent filaments.',
    primaryColor: '#f97316',
    secondaryColor: '#dc2626',
    waveColor: '#fb923c',
    brightness: 1.25,
    velocity: 1.65,
    orbitalSpeed: 1.6,
    waveAmplitude: 1.45,
    waveSpeed: 1.65,
    glow: 1.25,
    density: 0.95,
    disintegrationBias: 0.15,
    reconstructionRate: 1.1,
  },
  focus: {
    id: 'focus',
    label: 'Focus',
    description: 'Dense concentrated nucleus, razor-clean controlled rings.',
    primaryColor: '#2563eb',
    secondaryColor: '#e0f2fe',
    waveColor: '#38bdf8',
    brightness: 1.3,
    velocity: 0.72,
    orbitalSpeed: 1.2,
    waveAmplitude: 0.48,
    waveSpeed: 0.85,
    glow: 1.3,
    density: 1.0,
    disintegrationBias: 0.0,
    reconstructionRate: 1.6,
  },
  determination: {
    id: 'determination',
    label: 'Determination',
    description: 'Deep electric-violet resolve, forceful forward orbital sweep.',
    primaryColor: '#4f46e5',
    secondaryColor: '#38bdf8',
    waveColor: '#60a5fa',
    brightness: 1.32,
    velocity: 1.35,
    orbitalSpeed: 1.45,
    waveAmplitude: 1.1,
    waveSpeed: 1.2,
    glow: 1.32,
    density: 1.0,
    disintegrationBias: 0.0,
    reconstructionRate: 1.55,
  },
  thinking: {
    id: 'thinking',
    label: 'Thinking',
    description: 'Reorganizing violet-blue lattice with sweeping logic pulses.',
    primaryColor: '#7c3aed',
    secondaryColor: '#3b82f6',
    waveColor: '#a78bfa',
    brightness: 1.2,
    velocity: 1.28,
    orbitalSpeed: 1.55,
    waveAmplitude: 1.05,
    waveSpeed: 1.45,
    glow: 1.22,
    density: 1.0,
    disintegrationBias: 0.11,
    reconstructionRate: 1.15,
  },
  concern: {
    id: 'concern',
    label: 'Concern',
    description: 'Amber-blue caution tone, measured pulsing waves.',
    primaryColor: '#3b82f6',
    secondaryColor: '#f59e0b',
    waveColor: '#fcd34d',
    brightness: 0.96,
    velocity: 0.8,
    orbitalSpeed: 0.75,
    waveAmplitude: 0.95,
    waveSpeed: 0.8,
    glow: 1.0,
    density: 0.96,
    disintegrationBias: 0.04,
    reconstructionRate: 0.95,
  },
  sleepiness: {
    id: 'sleepiness',
    label: 'Sleepiness',
    description: 'Dim indigo haze, minimal orbital motion, drifting halo.',
    primaryColor: '#312e81',
    secondaryColor: '#1e293b',
    waveColor: '#4338ca',
    brightness: 0.45,
    velocity: 0.25,
    orbitalSpeed: 0.22,
    waveAmplitude: 0.3,
    waveSpeed: 0.25,
    glow: 0.45,
    density: 0.7,
    disintegrationBias: 0.28,
    reconstructionRate: 0.45,
  },
  pride: {
    id: 'pride',
    label: 'Pride',
    description: 'Luminous gold-blue corona, stately expanding rings.',
    primaryColor: '#60a5fa',
    secondaryColor: '#f59e0b',
    waveColor: '#fde68a',
    brightness: 1.38,
    velocity: 0.9,
    orbitalSpeed: 1.0,
    waveAmplitude: 1.15,
    waveSpeed: 0.9,
    glow: 1.4,
    density: 1.0,
    disintegrationBias: 0.0,
    reconstructionRate: 1.4,
  },
  playfulness: {
    id: 'playfulness',
    label: 'Playfulness',
    description: 'Energetic cyan-violet sparkle, nimble crisscrossing orbits.',
    primaryColor: '#06b6d4',
    secondaryColor: '#c084fc',
    waveColor: '#67e8f9',
    brightness: 1.3,
    velocity: 1.5,
    orbitalSpeed: 1.6,
    waveAmplitude: 1.35,
    waveSpeed: 1.5,
    glow: 1.25,
    density: 1.0,
    disintegrationBias: 0.06,
    reconstructionRate: 1.35,
  },
  analytical: {
    id: 'analytical',
    label: 'Analytical',
    description: 'Crisp arctic-blue symmetry, precision harmonics.',
    primaryColor: '#0ea5e9',
    secondaryColor: '#e2e8f0',
    waveColor: '#38bdf8',
    brightness: 1.18,
    velocity: 0.88,
    orbitalSpeed: 1.15,
    waveAmplitude: 0.62,
    waveSpeed: 1.05,
    glow: 1.15,
    density: 1.0,
    disintegrationBias: 0.0,
    reconstructionRate: 1.5,
  },
};

export const EMOTION_LIST: EmotionVisualMapping[] = EMOTION_IDS.map((id) => EMOTION_MAPPINGS[id]);

export const OPERATIONAL_STATE_LABELS: Record<OperationalState, string> = {
  idle: 'Idle',
  listening: 'Listening',
  audio_received: 'Audio received',
  thinking: 'Thinking',
  speaking: 'Speaking',
  sleep: 'Sleep mode',
};

const KEYWORD_EMOTIONS: Array<{ emotion: EmotionId; patterns: RegExp[] }> = [
  { emotion: 'anger', patterns: [/\b(angry|furious|hate|stupid|ridiculous|rage|mad)\b/i] },
  { emotion: 'frustration', patterns: [/\b(frustrated|stuck|broken|annoyed|ugh|not working|keeps failing)\b/i] },
  { emotion: 'sadness', patterns: [/\b(sad|depressed|lonely|cry|upset|heartbroken|grief|miss)\b/i] },
  { emotion: 'fear', patterns: [/\b(scared|afraid|terrified|anxious|worried|panic|nervous)\b/i] },
  { emotion: 'disgust', patterns: [/\b(disgusting|gross|awful|repulsive|horrible)\b/i] },
  { emotion: 'excitement', patterns: [/\b(excited|awesome|amazing|can't wait|lets go|incredible|hyped)\b/i] },
  { emotion: 'happiness', patterns: [/\b(happy|glad|great|love|thank you|thanks|wonderful|joy|yay)\b/i] },
  { emotion: 'amusement', patterns: [/\b(funny|lol|haha|hilarious|joke|laugh)\b/i] },
  { emotion: 'surprise', patterns: [/\b(wow|whoa|unexpected|shocked|really\?|no way|surprise)\b/i] },
  { emotion: 'confusion', patterns: [/\b(confused|don't understand|unclear|what do you mean|lost|huh)\b/i] },
  { emotion: 'curiosity', patterns: [/\b(why|how does|wonder|curious|explain|what if|tell me about)\b/i] },
  { emotion: 'pride', patterns: [/\b(proud|achieved|nailed it|built it|won|succeeded|finished)\b/i] },
  { emotion: 'sleepiness', patterns: [/\b(tired|sleepy|exhausted|goodnight|sleep|yawn)\b/i] },
  { emotion: 'concern', patterns: [/\b(concern|careful|risk|problem|issue|warning|trouble)\b/i] },
  { emotion: 'determination', patterns: [/\b(must|will do|determined|commit|solve this|push through)\b/i] },
  { emotion: 'analytical', patterns: [/\b(analyze|compare|benchmark|architecture|data|metrics|algorithm|debug)\b/i] },
  { emotion: 'focus', patterns: [/\b(focus|deep work|concentrate|step by step|summarize)\b/i] },
  { emotion: 'playfulness', patterns: [/\b(play|fun|banter|game|tease|quirky)\b/i] },
];

export function detectEmotionFromText(text: string): EmotionId {
  const cleaned = text.trim();
  if (!cleaned) return 'calmness';
  for (const entry of KEYWORD_EMOTIONS) {
    if (entry.patterns.some((rx) => rx.test(cleaned))) {
      return entry.emotion;
    }
  }
  if (cleaned.includes('?')) return 'curiosity';
  if (cleaned.includes('!')) return 'excitement';
  return 'analytical';
}

/**
 * Empathetic response policy: VISION does NOT blindly mirror negative emotions.
 * Instead it selects a grounded, supportive, or complementary emotional posture.
 */
export function selectVisionResponseEmotion(
  userEmotion: EmotionId,
  operationalState: OperationalState,
): EmotionId {
  if (operationalState === 'sleep') return 'sleepiness';
  if (operationalState === 'thinking' || operationalState === 'audio_received') return 'thinking';

  switch (userEmotion) {
    case 'anger':
    case 'frustration':
      return 'calmness';
    case 'sadness':
    case 'fear':
    case 'concern':
      return 'empathy';
    case 'confusion':
      return 'focus';
    case 'disgust':
      return 'analytical';
    case 'sleepiness':
      return 'calmness';
    case 'pride':
      return 'happiness';
    case 'excitement':
      return 'excitement';
    case 'amusement':
    case 'playfulness':
      return 'playfulness';
    case 'surprise':
      return 'curiosity';
    case 'curiosity':
      return 'curiosity';
    case 'determination':
      return 'determination';
    case 'happiness':
      return 'confidence';
    case 'analytical':
      return 'analytical';
    case 'focus':
      return 'focus';
    default:
      return 'confidence';
  }
}

export function resolveEmotionMapping(
  id: EmotionId,
  customOverrides?: Partial<Record<EmotionId, Partial<EmotionVisualMapping>>>,
): EmotionVisualMapping {
  const base = EMOTION_MAPPINGS[id] ?? EMOTION_MAPPINGS.confidence;
  const override = customOverrides?.[id];
  if (!override) return base;
  return { ...base, ...override, id: base.id };
}

export function smoothEmotionScalar(current: number, target: number, dt: number, speed = 3.5): number {
  const alpha = 1 - Math.exp(-Math.max(0.1, speed) * Math.max(0, dt));
  return current + (target - current) * alpha;
}
