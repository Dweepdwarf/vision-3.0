import { hexToOklch, hexToRgbFloat, lerpOklch, oklchToRgbFloat } from './oklch';
import type { ColourAlchemyResult, OKLCH, RGBFloat } from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export interface DistributedColorUniforms {
  stop0: RGBFloat;
  stop1: RGBFloat;
  stop2: RGBFloat;
  stop3: RGBFloat;
  highlight: RGBFloat;
  deep: RGBFloat;
  weights: [number, number, number, number];
  iridescence: number;
  waveColourShift: number;
}

/**
 * Distributes an OKLCH ColourAlchemyResult across the actual particle body:
 * - Dominant particle regions
 * - Secondary harmonic clusters (spatial lobe bands across the sphere)
 * - Accent filaments & energy sparks
 * - Highlight core pearls
 *
 * Also writes compact normalized Uint8 per-particle colour variation directly
 * into a GPU VertexBuffer so up to 1,000,000 particles render genuine
 * multi-hue compositions without heavy CPU loops on every frame.
 */
export class ColourDistributionEngine {
  private lastSignature = '';

  public computeUniforms(alchemy: ColourAlchemyResult): DistributedColorUniforms {
    const stops = alchemy.multiStops;
    return {
      stop0: stops[0]?.rgb ?? hexToRgbFloat(alchemy.dominantHex),
      stop1: stops[1]?.rgb ?? hexToRgbFloat(alchemy.secondaryHex),
      stop2: stops[2]?.rgb ?? hexToRgbFloat(alchemy.accentHex),
      stop3: stops[3]?.rgb ?? hexToRgbFloat(alchemy.highlightHex),
      highlight: hexToRgbFloat(alchemy.highlightHex),
      deep: hexToRgbFloat(alchemy.deepHex),
      weights: [
        alchemy.regionWeights.dominant,
        alchemy.regionWeights.secondary,
        alchemy.regionWeights.accent,
        alchemy.regionWeights.highlight,
      ],
      iridescence: alchemy.iridescence,
      waveColourShift: alchemy.waveColourShift,
    };
  }

  /**
   * Builds a stable signature string so GPU colour attribute uploads only fire
   * when palette composition meaningfully shifts.
   */
  public signature(alchemy: ColourAlchemyResult): string {
    return `${alchemy.dominantHex}|${alchemy.secondaryHex}|${alchemy.accentHex}|${alchemy.highlightHex}|${alchemy.regionWeights.dominant.toFixed(2)}`;
  }

  /**
   * Fills a normalized Uint8Array (3 bytes per particle) with spatial, clustered
   * per-particle colours derived from the OKLCH alchemy result.
   * For 1,000,000 particles this uses only 3 MB of VRAM!
   */
  public writeParticleColorsUint8(params: {
    targetRgb: Uint8Array;
    positions: Float32Array;
    seeds: Float32Array;
    layers: Float32Array;
    count: number;
    alchemy: ColourAlchemyResult;
    force?: boolean;
  }): boolean {
    const sig = this.signature(params.alchemy);
    if (!params.force && sig === this.lastSignature) return false;
    this.lastSignature = sig;

    const { targetRgb, positions, seeds, layers, count, alchemy } = params;
    const baseDom: OKLCH = alchemy.dominantOklch;
    const baseSec: OKLCH = alchemy.secondaryOklch;
    const baseAcc: OKLCH = alchemy.accentOklch;
    const baseHigh: OKLCH = hexToOklch(alchemy.highlightHex);

    // Precompute fast sRGB triples for 4 stops + subtle warm/cool offsets
    const domRgb = oklchToRgbFloat(baseDom);
    const secRgb = oklchToRgbFloat(baseSec);
    const accRgb = oklchToRgbFloat(baseAcc);
    const highRgb = oklchToRgbFloat(baseHigh);

    const domWarm = oklchToRgbFloat({
      l: clamp(baseDom.l + 0.05, 0.25, 0.96),
      c: clamp(baseDom.c * 1.06, 0, 0.34),
      h: (baseDom.h + 14) % 360,
    });
    const domCool = oklchToRgbFloat({
      l: clamp(baseDom.l - 0.06, 0.18, 0.92),
      c: clamp(baseDom.c * 0.96, 0, 0.32),
      h: (baseDom.h + 346) % 360,
    });
    const secAlt = oklchToRgbFloat(lerpOklch(baseSec, baseAcc, 0.45));

    const wDom = alchemy.regionWeights.dominant;
    const wSecEnd = wDom + alchemy.regionWeights.secondary;
    const wAccEnd = wSecEnd + alchemy.regionWeights.accent;

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const x = positions[i3];
      const y = positions[i3 + 1];
      const z = positions[i3 + 2];
      const seed = seeds[i];
      const layer = layers[i];

      // Coherent 3D cluster wave so colours form visible swirling regions rather than noisy static
      const cluster =
        0.5 +
        0.5 *
          Math.sin(x * 2.1 + y * 1.6 - z * 1.9 + seed * 1.35) *
          Math.cos(y * 2.35 + z * 1.4);

      const selector = clamp(cluster * 0.68 + seed * 0.32, 0, 1);

      let r: number;
      let g: number;
      let b: number;

      if (layer > 2.4) {
        // Ambient cosmic dust softly carries secondary + accent hues
        if (seed > 0.6) {
          r = accRgb.r;
          g = accRgb.g;
          b = accRgb.b;
        } else {
          r = secRgb.r;
          g = secRgb.g;
          b = secRgb.b;
        }
      } else if (selector < wDom) {
        // Dominant region with micro hue variation
        const shift = (seed - 0.5) * 0.6 + 0.5;
        r = domCool.r + (domWarm.r - domCool.r) * shift;
        g = domCool.g + (domWarm.g - domCool.g) * shift;
        b = domCool.b + (domWarm.b - domCool.b) * shift;
      } else if (selector < wSecEnd) {
        // Secondary colour cluster
        const mix = (selector - wDom) / Math.max(0.01, wSecEnd - wDom);
        r = domRgb.r + (secRgb.r - domRgb.r) * (0.45 + mix * 0.55);
        g = domRgb.g + (secRgb.g - domRgb.g) * (0.45 + mix * 0.55);
        b = domRgb.b + (secRgb.b - domRgb.b) * (0.45 + mix * 0.55);
      } else if (selector < wAccEnd) {
        // Accent region / swirling filament
        const blend = seed > 0.5 ? accRgb : secAlt;
        r = blend.r;
        g = blend.g;
        b = blend.b;
      } else {
        // Luminous highlight crest spark
        r = highRgb.r;
        g = highRgb.g;
        b = highRgb.b;
      }

      // Slight depth brightness shaping inside nucleus
      const brightnessBias = layer < 0.5 ? 0.92 : layer < 1.5 ? 1.0 : 1.04;
      targetRgb[i3] = clamp(Math.round(r * brightnessBias * 255), 0, 255);
      targetRgb[i3 + 1] = clamp(Math.round(g * brightnessBias * 255), 0, 255);
      targetRgb[i3 + 2] = clamp(Math.round(b * brightnessBias * 255), 0, 255);
    }

    return true;
  }

  public resetCache(): void {
    this.lastSignature = '';
  }
}
