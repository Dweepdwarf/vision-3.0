import type { OKLCH, RGBFloat } from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export function hexToRgbFloat(hex: string): RGBFloat {
  const clean = hex.trim().replace(/^#/, '');
  const expanded =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(expanded)) {
    return { r: 0.23, g: 0.51, b: 0.96 };
  }
  const n = parseInt(expanded, 16);
  return {
    r: ((n >> 16) & 255) / 255,
    g: ((n >> 8) & 255) / 255,
    b: (n & 255) / 255,
  };
}

export function rgbFloatToHex({ r, g, b }: RGBFloat): string {
  const toByte = (v: number) => clamp(Math.round(clamp(v, 0, 1) * 255), 0, 255);
  return `#${[toByte(r), toByte(g), toByte(b)]
    .map((x) => x.toString(16).padStart(2, '0'))
    .join('')}`;
}

export function srgbToLinear(c: number): number {
  const v = clamp(c, 0, 1);
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

export function linearToSrgb(c: number): number {
  const v = clamp(c, 0, 1);
  return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
}

export interface OKLab {
  l: number;
  a: number;
  b: number;
}

/** Björn Ottosson's OKLab conversion from linear sRGB. */
export function linearRgbToOklab(r: number, g: number, b: number): OKLab {
  const l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b;
  const m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b;
  const s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b;

  const l_ = Math.cbrt(Math.max(0, l));
  const m_ = Math.cbrt(Math.max(0, m));
  const s_ = Math.cbrt(Math.max(0, s));

  return {
    l: 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_,
    a: 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_,
    b: 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_,
  };
}

export function oklabToLinearRgb(lab: OKLab): RGBFloat {
  const l_ = lab.l + 0.3963377774 * lab.a + 0.2158037573 * lab.b;
  const m_ = lab.l - 0.1055613458 * lab.a - 0.0638541728 * lab.b;
  const s_ = lab.l - 0.0894841775 * lab.a - 1.291485548 * lab.b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  return {
    r: +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    g: -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    b: -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  };
}

export function hexToOklch(hex: string): OKLCH {
  const rgb = hexToRgbFloat(hex);
  const lab = linearRgbToOklab(
    srgbToLinear(rgb.r),
    srgbToLinear(rgb.g),
    srgbToLinear(rgb.b),
  );
  const c = Math.hypot(lab.a, lab.b);
  let h = (Math.atan2(lab.b, lab.a) * 180) / Math.PI;
  if (h < 0) h += 360;
  return { l: clamp(lab.l, 0, 1), c: clamp(c, 0, 0.4), h };
}

function inLinearGamut(rgb: RGBFloat): boolean {
  return (
    rgb.r >= -0.0005 &&
    rgb.r <= 1.0005 &&
    rgb.g >= -0.0005 &&
    rgb.g <= 1.0005 &&
    rgb.b >= -0.0005 &&
    rgb.b <= 1.0005
  );
}

/**
 * Converts OKLCH to gamut-mapped sRGB float [0..1] via binary search on chroma
 * so vivid perceptual hues stay luminous without clipping to flat channels.
 */
export function oklchToRgbFloat(oklch: OKLCH): RGBFloat {
  const l = clamp(oklch.l, 0, 1);
  const hRad = (oklch.h * Math.PI) / 180;
  const cosH = Math.cos(hRad);
  const sinH = Math.sin(hRad);

  let targetC = Math.max(0, oklch.c);
  let lin = oklabToLinearRgb({ l, a: targetC * cosH, b: targetC * sinH });

  if (!inLinearGamut(lin)) {
    let lo = 0;
    let hi = targetC;
    for (let i = 0; i < 12; i++) {
      const mid = (lo + hi) * 0.5;
      const candidate = oklabToLinearRgb({ l, a: mid * cosH, b: mid * sinH });
      if (inLinearGamut(candidate)) {
        lo = mid;
        lin = candidate;
      } else {
        hi = mid;
      }
    }
    targetC = lo;
    lin = oklabToLinearRgb({ l, a: targetC * cosH, b: targetC * sinH });
  }

  return {
    r: linearToSrgb(clamp(lin.r, 0, 1)),
    g: linearToSrgb(clamp(lin.g, 0, 1)),
    b: linearToSrgb(clamp(lin.b, 0, 1)),
  };
}

export function oklchToHex(oklch: OKLCH): string {
  return rgbFloatToHex(oklchToRgbFloat(oklch));
}

export function oklchToLinearRgbFloat(oklch: OKLCH): RGBFloat {
  const srgb = oklchToRgbFloat(oklch);
  return {
    r: srgbToLinear(srgb.r),
    g: srgbToLinear(srgb.g),
    b: srgbToLinear(srgb.b),
  };
}

/** Shortest-arc hue interpolation in OKLCH space. */
export function lerpOklch(a: OKLCH, b: OKLCH, t: number): OKLCH {
  const k = clamp(t, 0, 1);
  let dh = b.h - a.h;
  if (dh > 180) dh -= 360;
  if (dh < -180) dh += 360;

  // Avoid wild hue swing when one colour is nearly achromatic
  const h =
    a.c < 0.015
      ? b.h
      : b.c < 0.015
        ? a.h
        : (a.h + dh * k + 360) % 360;

  return {
    l: a.l + (b.l - a.l) * k,
    c: a.c + (b.c - a.c) * k,
    h,
  };
}

export function lerpHexOklch(fromHex: string, toHex: string, t: number): string {
  return oklchToHex(lerpOklch(hexToOklch(fromHex), hexToOklch(toHex), t));
}

/**
 * Perceptual weighted fusion of N OKLCH colours using circular vector mean
 * for hue (preventing muddy RGB greyout on complementary Rasas!).
 */
export function fuseOklchWeighted(
  inputs: Array<{ color: OKLCH; weight: number }>,
  chromaBoost = 1.0,
): OKLCH {
  const valid = inputs.filter((i) => Number.isFinite(i.weight) && i.weight > 0.0001);
  if (valid.length === 0) return { l: 0.62, c: 0.16, h: 265 };

  let totalW = 0;
  let sumL = 0;
  let sumC = 0;
  let sumChromaWeight = 0;
  let hx = 0;
  let hy = 0;

  for (const item of valid) {
    const w = item.weight;
    totalW += w;
    sumL += item.color.l * w;
    sumC += item.color.c * w;
    const cw = w * Math.max(0.05, item.color.c);
    const rad = (item.color.h * Math.PI) / 180;
    hx += Math.cos(rad) * cw;
    hy += Math.sin(rad) * cw;
    sumChromaWeight += cw;
  }

  const avgL = sumL / totalW;
  const avgC = sumC / totalW;
  const hueMag = Math.hypot(hx, hy);
  const fusedH =
    hueMag > 0.0001 ? ((Math.atan2(hy, hx) * 180) / Math.PI + 360) % 360 : valid[0].color.h;

  // Preserve chroma vibrancy during multi-hue fusion (unlike naive RGB averaging)
  const coherence = sumChromaWeight > 0 ? hueMag / sumChromaWeight : 1;
  const antiMudFactor = 1.0 + (1.0 - coherence) * 0.22;
  return {
    l: clamp(avgL, 0.08, 0.98),
    c: clamp(avgC * antiMudFactor * chromaBoost, 0, 0.34),
    h: fusedH,
  };
}

/** Approximates perceptual warmth (-1 cool blue/cyan .. +1 warm crimson/gold). */
export function estimateOklchTemperature(oklch: OKLCH): number {
  if (oklch.c < 0.025) return 0;
  const rad = ((oklch.h - 55) * Math.PI) / 180; // ~55 deg = warm orange/gold peak
  return clamp(Math.cos(rad) * clamp(oklch.c / 0.16, 0.25, 1), -1, 1);
}

/** Produces a concise human-readable colour name from any hex for AI self-awareness. */
export function describeHexColor(hex: string): string {
  const { l, c, h } = hexToOklch(hex);
  if (c < 0.032) {
    if (l > 0.88) return 'moonlight white';
    if (l > 0.72) return 'silver pearl';
    if (l > 0.5) return 'dove grey';
    if (l > 0.26) return 'slate charcoal';
    return 'midnight obsidian';
  }
  if (l < 0.24 && (h >= 240 && h <= 300)) return 'midnight indigo';
  if (h < 32 || h >= 342) return l > 0.68 ? 'rose coral' : 'crimson';
  if (h < 48) return 'molten orange';
  if (h < 72) return l > 0.75 ? 'champagne amber' : 'amber gold';
  if (h < 105) return l > 0.8 ? 'radiant yellow' : 'saffron gold';
  if (h < 138) return 'chartreuse lime';
  if (h < 172) return l > 0.68 ? 'jade mint' : 'emerald';
  if (h < 208) return 'teal cyan';
  if (h < 238) return l > 0.72 ? 'arctic cyan' : 'electric cyan';
  if (h < 268) return l > 0.66 ? 'misty blue' : 'electric blue';
  if (h < 292) return 'royal indigo';
  if (h < 322) return l > 0.68 ? 'lavender violet' : 'violet purple';
  return 'rose magenta';
}
