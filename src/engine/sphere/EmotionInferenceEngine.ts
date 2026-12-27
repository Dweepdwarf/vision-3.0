import {
  NAVARASA_DEFINITIONS,
  NAVARASA_IDS,
  createEmptyNavarasaVector,
  getDominantRasas,
  resolveRasaByAlias,
} from './NavarasaEmotionEngine';
import type { EmotionId } from '../../types/vision';
import type { AudioMetricsFrame } from '../../types/vision';
import type { NavarasaId, NavarasaVector } from './types';
import { detectEmotionFromText } from '../emotionEngine';

export interface ParsedPhysicalCommand {
  matched: boolean;
  resetIdentity?: boolean;
  isSelfAppearanceQuery?: boolean;
  explicitRasas?: Partial<NavarasaVector>;
  explicitColorHex?: string;
  explicitColorName?: string;
  explicitSecondaryHex?: string;
  energyBoost?: number; // multiplier delta e.g. +0.4
  expandDelta?: number; // >0 expand, <0 contract
  calmBias?: boolean;
  playfulBias?: boolean;
  reason?: string;
}

const NAMED_COLOURS: Record<string, { hex: string; secondary?: string; rasaHint?: NavarasaId }> = {
  crimson: { hex: '#ef4444', secondary: '#f97316', rasaHint: 'raudra' },
  scarlet: { hex: '#dc2626', secondary: '#fb7185', rasaHint: 'raudra' },
  red: { hex: '#ef4444', secondary: '#f97316', rasaHint: 'raudra' },
  orange: { hex: '#f97316', secondary: '#fbbf24', rasaHint: 'vira' },
  saffron: { hex: '#ea580c', secondary: '#facc15', rasaHint: 'vira' },
  gold: { hex: '#f59e0b', secondary: '#fde047', rasaHint: 'vira' },
  golden: { hex: '#f59e0b', secondary: '#fde047', rasaHint: 'vira' },
  amber: { hex: '#f59e0b', secondary: '#fbbf24', rasaHint: 'vira' },
  yellow: { hex: '#facc15', secondary: '#38bdf8', rasaHint: 'adbhuta' },
  emerald: { hex: '#10b981', secondary: '#f472b6', rasaHint: 'shringara' },
  jade: { hex: '#34d399', secondary: '#10b981', rasaHint: 'shringara' },
  green: { hex: '#10b981', secondary: '#34d399', rasaHint: 'shringara' },
  rose: { hex: '#f472b6', secondary: '#10b981', rasaHint: 'shringara' },
  pink: { hex: '#f472b6', secondary: '#fbcfe8', rasaHint: 'shringara' },
  cyan: { hex: '#06b6d4', secondary: '#38bdf8', rasaHint: 'adbhuta' },
  teal: { hex: '#14b8a6', secondary: '#06b6d4' },
  blue: { hex: '#3b82f6', secondary: '#7c3aed' },
  indigo: { hex: '#4f46e5', secondary: '#312e81', rasaHint: 'bhayanaka' },
  purple: { hex: '#8b5cf6', secondary: '#6366f1' },
  violet: { hex: '#7c3aed', secondary: '#22d3ee' },
  white: { hex: '#e2e8f0', secondary: '#93c5fd', rasaHint: 'shanta' },
  silver: { hex: '#cbd5e1', secondary: '#7da8d6', rasaHint: 'karuna' },
  pearl: { hex: '#f8fafc', secondary: '#fde68a', rasaHint: 'hasya' },
  grey: { hex: '#94a3b8', secondary: '#b4a7d6', rasaHint: 'karuna' },
  gray: { hex: '#94a3b8', secondary: '#b4a7d6', rasaHint: 'karuna' },
  black: { hex: '#1e1b4b', secondary: '#4c1d95', rasaHint: 'bhayanaka' },
  obsidian: { hex: '#1e1b4b', secondary: '#3b82f6', rasaHint: 'bhayanaka' },
};

/**
 * Contextual multi-Rasa inference engine combining lexical intent,
 * negation safety, explicit physical self-commands, and optional voice energy cues.
 */
export class EmotionInferenceEngine {
  public inferFromText(
    text: string,
    voiceFrame?: Readonly<AudioMetricsFrame> | null,
  ): {
    vector: NavarasaVector;
    legacyEmotion: EmotionId;
    dominantRasa: NavarasaId;
    confidence: number;
    context: string;
    source: 'text' | 'voice' | 'combined' | 'none';
  } {
    const cleaned = text.trim();
    if (!cleaned) {
      return {
        vector: createEmptyNavarasaVector(),
        legacyEmotion: 'calmness',
        dominantRasa: 'shanta',
        confidence: 0,
        context: 'No input text',
        source: 'none',
      };
    }

    const lower = cleaned.toLowerCase();
    const vec = createEmptyNavarasaVector();
    let hitCount = 0;

    // 1. Check direct Rasa / English feeling keywords with simple negation damping
    for (const id of NAVARASA_IDS) {
      const def = NAVARASA_DEFINITIONS[id];
      let score = 0;
      for (const kw of def.keywords) {
        const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const rx = new RegExp(`\\b${escaped}\\b`, 'i');
        const m = rx.exec(lower);
        if (m) {
          const prefix = lower.slice(Math.max(0, m.index - 18), m.index);
          const negated = /\b(not|never|no|hardly|don't feel|isn't|aren't)\s+$/.test(prefix);
          score += negated ? 0.08 : 0.48;
          if (!negated) hitCount++;
        }
      }
      if (score > 0) {
        vec[id] = Math.min(1, score);
      }
    }

    // 2. Punctuation & question curiosity boost
    if (cleaned.includes('?')) {
      vec.adbhuta = Math.max(vec.adbhuta, 0.34);
    }
    if (cleaned.includes('!')) {
      if (vec.raudra > 0.2) vec.raudra = Math.min(1, vec.raudra + 0.16);
      else if (vec.hasya > 0.2) vec.hasya = Math.min(1, vec.hasya + 0.16);
      else vec.adbhuta = Math.min(1, vec.adbhuta + 0.22);
    }

    // 3. Mild voice energy modulation (only when real mic audio is present)
    let usedVoice = false;
    if (voiceFrame && voiceFrame.source === 'mic' && voiceFrame.voiceActive) {
      usedVoice = true;
      if (voiceFrame.rms > 0.35 && voiceFrame.high > 0.28) {
        vec.adbhuta = Math.min(1, vec.adbhuta + 0.14);
        vec.vira = Math.min(1, vec.vira + 0.12);
      } else if (voiceFrame.rms < 0.1 && voiceFrame.low < 0.12) {
        vec.shanta = Math.min(1, vec.shanta + 0.12);
      }
    }

    // 4. Fallback if no strong lexical hit
    const maxVal = Math.max(...NAVARASA_IDS.map((id) => vec[id]));
    if (maxVal < 0.15) {
      vec.shanta = 0.52;
      vec.adbhuta = cleaned.includes('?') ? 0.38 : 0.18;
    }

    const { dominant } = getDominantRasas(vec);
    const legacy = detectEmotionFromText(cleaned);
    const confidence = Math.min(0.96, hitCount > 0 ? 0.55 + Math.min(0.4, hitCount * 0.14) : 0.38);

    return {
      vector: vec,
      legacyEmotion: legacy,
      dominantRasa: dominant,
      confidence,
      context: `Inferred ${dominant} from "${cleaned.slice(0, 64)}"`,
      source: usedVoice ? 'combined' : 'text',
    };
  }

  /**
   * Detects natural-language commands about VISION's own physical body:
   * - "Change yourself to crimson"
   * - "Combine wonder, courage and joy"
   * - "Become more energetic"
   * - "Return to your original form"
   * - "Why are you blue today?" / "What do you look like right now?"
   */
  public parsePhysicalCommand(text: string): ParsedPhysicalCommand {
    const cleaned = text.trim();
    const lower = cleaned.toLowerCase();
    const result: ParsedPhysicalCommand = { matched: false };

    // Self-appearance / emotional state introspection query
    if (
      /\b(why are you|what (colou?r|shape|form) are you|how are you feeling|what do you look like|describe yourself|tell me your (colou?r|state|emotion|form))\b/i.test(
        lower,
      )
    ) {
      result.isSelfAppearanceQuery = true;
    }

    // Reset to original atomic form
    if (
      /\b(return to (your )?original|reset (your )?(form|colou?r|body|self|appearance|sphere)|back to (your )?original|default form|original atomic)\b/i.test(
        lower,
      )
    ) {
      return {
        matched: true,
        resetIdentity: true,
        reason: 'Returned to original resting identity',
      };
    }

    // Multi-Rasa combination: "combine wonder, courage and joy", "blend love and peace", "fusion of X, Y, Z"
    const combineRx = /\b(combine|blend|fuse|fusion of|mix|merge|try a fusion of)\b(.+)/i;
    const combineMatch = combineRx.exec(lower);
    if (combineMatch) {
      const fragment = combineMatch[2].replace(/[.!?]+$/, '');
      const tokens = fragment.split(/,|and|\+|\//i).map((t) => t.trim()).filter(Boolean);
      const found: NavarasaId[] = [];
      for (const tok of tokens) {
        const words = tok.split(/\s+/);
        for (const w of words) {
          const id = resolveRasaByAlias(w);
          if (id && !found.includes(id)) found.push(id);
        }
      }
      if (found.length >= 2) {
        const explicit: Partial<NavarasaVector> = {};
        const weights =
          found.length === 2
            ? [0.62, 0.56]
            : found.length === 3
              ? [0.75, 0.65, 0.58]
              : found.map((_, i) => Math.max(0.45, 0.85 - i * 0.1));
        found.slice(0, 5).forEach((id, idx) => {
          explicit[id] = weights[idx] ?? 0.55;
        });
        result.matched = true;
        result.explicitRasas = explicit;
        result.reason = `Fusing ${found.map((id) => NAVARASA_DEFINITIONS[id].sanskritName).join(' + ')}`;
      }
    }

    // Explicit hex colour request
    const hexMatch = /#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/.exec(cleaned);
    const hasTransformVerb =
      /\b(change|turn|become|make yourself|shift|switch|be|go|transform|set yourself|paint yourself|colour yourself|color yourself|be more|feel more|seem)\b/i.test(
        lower,
      );

    if (hexMatch && hasTransformVerb) {
      result.matched = true;
      result.explicitColorHex = hexMatch[0];
      result.explicitColorName = hexMatch[0];
      result.reason = `Shifted colour to ${hexMatch[0]}`;
    }

    // Explicit named colour request ("become crimson", "change yourself to emerald", "turn gold")
    if (!result.explicitColorHex && hasTransformVerb) {
      for (const [name, info] of Object.entries(NAMED_COLOURS)) {
        const rx = new RegExp(`\\b(?:to|into|be|become|turn|go)\\s+(?:a\\s+|more\\s+)?${name}\\b`, 'i');
        if (rx.test(lower)) {
          result.matched = true;
          result.explicitColorHex = info.hex;
          result.explicitSecondaryHex = info.secondary;
          result.explicitColorName = name;
          if (info.rasaHint && !result.explicitRasas) {
            result.explicitRasas = { [info.rasaHint]: 0.72 };
          }
          result.reason = `Shifted appearance to ${name}`;
          break;
        }
      }
    }

    // Single direct Rasa shift ("make yourself more peaceful", "become courageous", "be playful")
    if (!result.explicitRasas && hasTransformVerb) {
      const words = lower.replace(/[^a-z\s]/g, ' ').split(/\s+/);
      for (const w of words) {
        if (w.length < 3) continue;
        // Skip colour words already handled above
        if (w in NAMED_COLOURS && result.explicitColorHex) continue;
        const mapped = resolveRasaByAlias(w);
        if (mapped) {
          result.matched = true;
          result.explicitRasas = { [mapped]: 0.88 };
          result.reason = `Shifted toward ${NAVARASA_DEFINITIONS[mapped].sanskritName} (${NAVARASA_DEFINITIONS[mapped].englishName})`;
          break;
        }
      }
    }

    // Energy / expansion / contraction directives
    if (/\b(more energetic|energize|boost energy|high energy|speed up)\b/i.test(lower)) {
      result.matched = true;
      result.energyBoost = 0.45;
      result.explicitRasas = result.explicitRasas ?? { vira: 0.55, adbhuta: 0.45, hasya: 0.3 };
      result.reason = result.reason ?? 'Increasing physical energy and wave velocity';
    }
    if (/\b(more peaceful|calm down|relax|slower|gentler|serene)\b/i.test(lower)) {
      result.matched = true;
      result.calmBias = true;
      result.explicitRasas = result.explicitRasas ?? { shanta: 0.86 };
      result.reason = result.reason ?? 'Settling into peaceful tranquillity';
    }
    if (/\b(more playful|be playful|cheer up)\b/i.test(lower)) {
      result.matched = true;
      result.playfulBias = true;
      result.explicitRasas = result.explicitRasas ?? { hasya: 0.78, adbhuta: 0.36 };
      result.reason = result.reason ?? 'Shifting into playful delight';
    }
    if (/\b(expand yourself|expand outward|grow larger|spread out)\b/i.test(lower)) {
      result.matched = true;
      result.expandDelta = 0.25;
      result.reason = result.reason ?? 'Expanding outward radially';
    }
    if (/\b(contract|condense|pull inward|shrink|compact)\b/i.test(lower)) {
      result.matched = true;
      result.expandDelta = -0.22;
      result.reason = result.reason ?? 'Contracting toward core';
    }

    return result;
  }
}
