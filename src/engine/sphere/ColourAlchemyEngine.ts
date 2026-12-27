import { NAVARASA_DEFINITIONS, NAVARASA_IDS, formatRasaFusionLabel, getDominantRasas } from './NavarasaEmotionEngine';
import {
  estimateOklchTemperature,
  fuseOklchWeighted,
  hexToOklch,
  hexToRgbFloat,
  lerpOklch,
  oklchToHex,
} from './oklch';
import type { ColourAlchemyResult, NavarasaId, NavarasaVector, OKLCH } from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export interface ColourAlchemyOptions {
  /** Custom palette overrides per Rasa (from user settings). */
  rasaPaletteOverrides?: Partial<
    Record<NavarasaId, { primary?: string; secondary?: string; accent?: string }>
  >;
  /** Explicit colour override (e.g. "become crimson" or custom hex picker). */
  explicitOverride?: {
    primaryHex: string;
    secondaryHex?: string;
    accentHex?: string;
    label?: string;
    blendWeight?: number; // 0..1 (1 = pure explicit colour)
  } | null;
  /** Original VISION purple-blue resting identity base */
  restingBase?: {
    primary: string;
    secondary: string;
    accent: string;
    core: string;
  };
  /** 0..1 strength of resting identity when active */
  restingBlend?: number;
  /** User intensity multiplier (0..1.5) */
  colourIntensity?: number;
  /** User brightness multiplier (0.3..2.0) */
  brightness?: number;
  /** User transition speed (0.5..6.0) */
  transitionSpeed?: number;
}

export const DEFAULT_VISION_RESTING_PALETTE = {
  primary: '#3b82f6', // electric blue
  secondary: '#7c3aed', // royal violet
  accent: '#22d3ee', // subtle cyan spark
  core: '#e0f2fe', // luminous ice core
};

/**
 * Dynamic OKLCH Colour Alchemy Engine.
 * Combines 1, 2, 3, 4+ active Navarasa emotions into a single rich, luminous,
 * multilayered palette without naive RGB averaging or grey muddy collapse.
 */
export class ColourAlchemyEngine {
  public compose(
    vector: NavarasaVector,
    options: ColourAlchemyOptions = {},
  ): ColourAlchemyResult {
    const rest = options.restingBase ?? DEFAULT_VISION_RESTING_PALETTE;
    const chromaMult = clamp(options.colourIntensity ?? 1.0, 0.2, 1.45);
    const brightMult = clamp(options.brightness ?? 1.1, 0.4, 1.75);
    const transSpeed = clamp(options.transitionSpeed ?? 2.4, 0.5, 6.0);

    const { active } = getDominantRasas(vector, 0.05);
    const topRasas = active.slice(0, 4);

    // Resolve each active Rasa's perceptual OKLCH stops
    const primaryStops: Array<{ color: OKLCH; weight: number }> = [];
    const secondaryStops: Array<{ color: OKLCH; weight: number }> = [];
    const accentStops: Array<{ color: OKLCH; weight: number }> = [];
    const highlightStops: Array<{ color: OKLCH; weight: number }> = [];
    const deepStops: Array<{ color: OKLCH; weight: number }> = [];
    const multiStops: ColourAlchemyResult['multiStops'] = [];

    for (const item of topRasas) {
      const def = NAVARASA_DEFINITIONS[item.id];
      const ov = options.rasaPaletteOverrides?.[item.id];
      const pHex = ov?.primary ?? def.palette.primary;
      const sHex = ov?.secondary ?? def.palette.secondary;
      const aHex = ov?.accent ?? def.palette.accent;

      primaryStops.push({ color: hexToOklch(pHex), weight: item.weight });
      secondaryStops.push({ color: hexToOklch(sHex), weight: item.weight });
      accentStops.push({ color: hexToOklch(aHex), weight: item.weight });
      highlightStops.push({ color: hexToOklch(def.palette.highlight), weight: item.weight });
      deepStops.push({ color: hexToOklch(def.palette.deep), weight: item.weight });

      multiStops.push({
        rasa: item.id,
        hex: pHex,
        rgb: hexToRgbFloat(pHex),
        weight: item.weight,
      });
    }

    // Add distinct secondary hue stop when single Rasa is dominant so the sphere
    // is ALWAYS multilayered (e.g. Emerald + Rose for Shringara, Crimson + Molten Orange for Raudra)
    if (topRasas.length === 1) {
      const sole = NAVARASA_DEFINITIONS[topRasas[0].id];
      const ov = options.rasaPaletteOverrides?.[topRasas[0].id];
      const secHex = ov?.secondary ?? sole.palette.secondary;
      const accHex = ov?.accent ?? sole.palette.accent;
      multiStops[0].weight = 0.56;
      multiStops.push({
        rasa: topRasas[0].id,
        hex: secHex,
        rgb: hexToRgbFloat(secHex),
        weight: 0.28,
      });
      multiStops.push({
        rasa: topRasas[0].id,
        hex: accHex,
        rgb: hexToRgbFloat(accHex),
        weight: 0.16,
      });
    }

    let dominantOklch = fuseOklchWeighted(primaryStops, chromaMult);
    // Keep secondary hue distinct by pulling toward the second active Rasa's primary when blending 2+
    let secondaryOklch =
      topRasas.length >= 2
        ? lerpOklch(
            hexToOklch(
              options.rasaPaletteOverrides?.[topRasas[1].id]?.primary ??
                NAVARASA_DEFINITIONS[topRasas[1].id].palette.primary,
            ),
            fuseOklchWeighted(secondaryStops, chromaMult),
            0.35,
          )
        : fuseOklchWeighted(secondaryStops, chromaMult);

    let accentOklch =
      topRasas.length >= 3
        ? hexToOklch(
            options.rasaPaletteOverrides?.[topRasas[2].id]?.primary ??
              NAVARASA_DEFINITIONS[topRasas[2].id].palette.primary,
          )
        : topRasas.length === 2
          ? hexToOklch(
              options.rasaPaletteOverrides?.[topRasas[0].id]?.secondary ??
                NAVARASA_DEFINITIONS[topRasas[0].id].palette.secondary,
            )
          : fuseOklchWeighted(accentStops, chromaMult);

    let highlightOklch = fuseOklchWeighted(highlightStops, 0.95);
    let deepOklch = fuseOklchWeighted(deepStops, 0.95);

    // Ensure readable lightness on matte-black canvas (never vanish into pure black)
    dominantOklch.l = clamp(dominantOklch.l, 0.34, 0.95);
    secondaryOklch.l = clamp(secondaryOklch.l, 0.34, 0.95);
    accentOklch.l = clamp(accentOklch.l, 0.38, 0.96);
    highlightOklch.l = clamp(Math.max(highlightOklch.l, 0.72), 0.7, 0.98);

    let fusionLabel = formatRasaFusionLabel(topRasas);

    // Apply resting VISION blue-violet identity blend smoothly when at rest
    const restBlend = clamp(options.restingBlend ?? 0, 0, 1);
    if (restBlend > 0.01) {
      const rp = hexToOklch(rest.primary);
      const rs = hexToOklch(rest.secondary);
      const ra = hexToOklch(rest.accent);
      const rc = hexToOklch(rest.core);
      dominantOklch = lerpOklch(dominantOklch, rp, restBlend);
      secondaryOklch = lerpOklch(secondaryOklch, rs, restBlend);
      accentOklch = lerpOklch(accentOklch, ra, restBlend);
      highlightOklch = lerpOklch(highlightOklch, rc, restBlend * 0.85);
      if (restBlend > 0.65) {
        fusionLabel = 'VISION Identity (Śānta)';
        multiStops.length = 0;
        multiStops.push(
          { rasa: 'identity', hex: rest.primary, rgb: hexToRgbFloat(rest.primary), weight: 0.54 },
          { rasa: 'identity', hex: rest.secondary, rgb: hexToRgbFloat(rest.secondary), weight: 0.34 },
          { rasa: 'identity', hex: rest.accent, rgb: hexToRgbFloat(rest.accent), weight: 0.12 },
        );
      }
    }

    // Apply explicit user or AI colour command (e.g. "become crimson", custom RGB picker)
    if (options.explicitOverride?.primaryHex) {
      const ew = clamp(options.explicitOverride.blendWeight ?? 1.0, 0, 1);
      const expPrimary = hexToOklch(options.explicitOverride.primaryHex);
      const expSecondary = options.explicitOverride.secondaryHex
        ? hexToOklch(options.explicitOverride.secondaryHex)
        : {
            l: clamp(expPrimary.l + 0.06, 0.35, 0.92),
            c: clamp(expPrimary.c * 0.9, 0, 0.32),
            h: (expPrimary.h + 28) % 360,
          };
      const expAccent = options.explicitOverride.accentHex
        ? hexToOklch(options.explicitOverride.accentHex)
        : {
            l: clamp(expPrimary.l + 0.14, 0.45, 0.95),
            c: clamp(expPrimary.c * 0.85, 0, 0.3),
            h: (expPrimary.h + 340) % 360,
          };

      dominantOklch = lerpOklch(dominantOklch, expPrimary, ew);
      secondaryOklch = lerpOklch(secondaryOklch, expSecondary, ew);
      accentOklch = lerpOklch(accentOklch, expAccent, ew);
      highlightOklch = lerpOklch(
        highlightOklch,
        { l: Math.min(0.95, expPrimary.l + 0.28), c: expPrimary.c * 0.35, h: expPrimary.h },
        ew,
      );
      deepOklch = lerpOklch(
        deepOklch,
        { l: Math.max(0.18, expPrimary.l * 0.48), c: expPrimary.c * 0.88, h: expPrimary.h },
        ew,
      );

      if (ew > 0.5) {
        const pHex = oklchToHex(dominantOklch);
        const sHex = oklchToHex(secondaryOklch);
        const aHex = oklchToHex(accentOklch);
        multiStops.length = 0;
        multiStops.push(
          { rasa: 'custom', hex: pHex, rgb: hexToRgbFloat(pHex), weight: 0.56 },
          { rasa: 'custom', hex: sHex, rgb: hexToRgbFloat(sHex), weight: 0.28 },
          { rasa: 'custom', hex: aHex, rgb: hexToRgbFloat(aHex), weight: 0.16 },
        );
        if (options.explicitOverride.label) {
          fusionLabel = options.explicitOverride.label;
        }
      }
    }

    // Pad multiStops to at least 4 entries deterministically for GPU uniform arrays
    const domHex = oklchToHex(dominantOklch);
    const secHex = oklchToHex(secondaryOklch);
    const accHex = oklchToHex(accentOklch);
    const highHex = oklchToHex(highlightOklch);
    const deepHex = oklchToHex(deepOklch);

    while (multiStops.length < 4) {
      const refHex = multiStops.length === 1 ? secHex : multiStops.length === 2 ? accHex : highHex;
      multiStops.push({
        rasa: 'identity',
        hex: refHex,
        rgb: hexToRgbFloat(refHex),
        weight: 0.08,
      });
    }

    // Normalize multiStop weights
    const stopSum = multiStops.reduce((a, b) => a + b.weight, 0) || 1;
    multiStops.forEach((s) => {
      s.weight = s.weight / stopSum;
    });

    const isMultiRasa = topRasas.length >= 2 && restBlend < 0.5;
    const regionWeights =
      topRasas.length >= 3
        ? { dominant: 0.4, secondary: 0.28, accent: 0.22, highlight: 0.1 }
        : topRasas.length === 2
          ? { dominant: 0.48, secondary: 0.3, accent: 0.14, highlight: 0.08 }
          : { dominant: 0.56, secondary: 0.24, accent: 0.12, highlight: 0.08 };

    // Calculate total active Rasa richness
    const totalRasaEnergy = Math.min(
      1,
      NAVARASA_IDS.reduce((acc, id) => acc + (vector[id] ?? 0), 0),
    );

    const temperature = estimateOklchTemperature(dominantOklch);

    return {
      dominantHex: domHex,
      secondaryHex: secHex,
      accentHex: accHex,
      highlightHex: highHex,
      deepHex,
      coreHex: highHex,
      orbitalHex: oklchToHex(lerpOklch(dominantOklch, accentOklch, 0.32)),
      waveHex: secHex,
      disintegrationHex: oklchToHex(lerpOklch(secHex ? secondaryOklch : dominantOklch, highlightOklch, 0.28)),
      dominantOklch,
      secondaryOklch,
      accentOklch,
      saturation: clamp(dominantOklch.c / 0.18, 0.1, 1.6),
      lightness: dominantOklch.l,
      temperature,
      colourIntensity: clamp(0.75 + totalRasaEnergy * 0.45 * chromaMult, 0.4, 1.5),
      brightness: brightMult,
      transitionSpeed: transSpeed,
      regionWeights,
      fusionLabel,
      multiStops: multiStops.slice(0, 4),
      iridescence: isMultiRasa ? clamp(0.32 + topRasas.length * 0.12, 0.25, 0.78) : 0.18,
      waveColourShift: isMultiRasa ? 0.65 : 0.35,
    };
  }
}
