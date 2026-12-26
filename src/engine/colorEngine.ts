import type { ColorPresetId, SpherePalette } from '../types/vision';

export interface RGB {
  r: number;
  g: number;
  b: number;
}

export interface ColorPreset {
  id: ColorPresetId;
  name: string;
  swatch: string;
  palette: SpherePalette;
}

export const COLOR_PRESETS: Record<ColorPresetId, ColorPreset> = {
  electric_blue: {
    id: 'electric_blue',
    name: 'Electric Blue',
    swatch: '#3b82f6',
    palette: {
      mainParticles: '#3b82f6',
      particleCores: '#e0f2fe',
      particleGlow: '#2563eb',
      orbitalTrails: '#60a5fa',
      energyWaves: '#7c3aed',
      disintegration: '#38bdf8',
      reconstruction: '#818cf8',
    },
  },
  violet: {
    id: 'violet',
    name: 'Violet',
    swatch: '#8b5cf6',
    palette: {
      mainParticles: '#8b5cf6',
      particleCores: '#f3e8ff',
      particleGlow: '#7c3aed',
      orbitalTrails: '#a78bfa',
      energyWaves: '#38bdf8',
      disintegration: '#c084fc',
      reconstruction: '#6366f1',
    },
  },
  crimson_red: {
    id: 'crimson_red',
    name: 'Crimson Red',
    swatch: '#ef4444',
    palette: {
      mainParticles: '#ef4444',
      particleCores: '#fee2e2',
      particleGlow: '#b91c1c',
      orbitalTrails: '#f87171',
      energyWaves: '#f97316',
      disintegration: '#fb7185',
      reconstruction: '#dc2626',
    },
  },
  arctic_cyan: {
    id: 'arctic_cyan',
    name: 'Arctic Cyan',
    swatch: '#06b6d4',
    palette: {
      mainParticles: '#06b6d4',
      particleCores: '#ecfeff',
      particleGlow: '#0891b2',
      orbitalTrails: '#22d3ee',
      energyWaves: '#3b82f6',
      disintegration: '#67e8f9',
      reconstruction: '#2dd4bf',
    },
  },
  emerald_green: {
    id: 'emerald_green',
    name: 'Emerald Green',
    swatch: '#10b981',
    palette: {
      mainParticles: '#10b981',
      particleCores: '#d1fae5',
      particleGlow: '#059669',
      orbitalTrails: '#34d399',
      energyWaves: '#06b6d4',
      disintegration: '#6ee7b7',
      reconstruction: '#22c55e',
    },
  },
  amber: {
    id: 'amber',
    name: 'Amber',
    swatch: '#f59e0b',
    palette: {
      mainParticles: '#f59e0b',
      particleCores: '#fef3c7',
      particleGlow: '#d97706',
      orbitalTrails: '#fbbf24',
      energyWaves: '#fb7185',
      disintegration: '#fcd34d',
      reconstruction: '#f97316',
    },
  },
  white_plasma: {
    id: 'white_plasma',
    name: 'White Plasma',
    swatch: '#e2e8f0',
    palette: {
      mainParticles: '#cbd5e1',
      particleCores: '#ffffff',
      particleGlow: '#93c5fd',
      orbitalTrails: '#e2e8f0',
      energyWaves: '#60a5fa',
      disintegration: '#f1f5f9',
      reconstruction: '#bae6fd',
    },
  },
  custom_rgb: {
    id: 'custom_rgb',
    name: 'Custom RGB',
    swatch: '#6366f1',
    palette: {
      mainParticles: '#6366f1',
      particleCores: '#e0e7ff',
      particleGlow: '#4f46e5',
      orbitalTrails: '#818cf8',
      energyWaves: '#22d3ee',
      disintegration: '#a5b4fc',
      reconstruction: '#38bdf8',
    },
  },
};

export const COLOR_PRESET_LIST: ColorPreset[] = Object.values(COLOR_PRESETS);

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function hexToRgb(hex: string): RGB {
  const clean = hex.trim().replace(/^#/, '');
  const expanded =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(expanded)) {
    return { r: 59, g: 130, b: 246 };
  }
  const int = parseInt(expanded, 16);
  return {
    r: (int >> 16) & 255,
    g: (int >> 8) & 255,
    b: int & 255,
  };
}

export function rgbToHex({ r, g, b }: RGB): string {
  const toHex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function lerpHex(fromHex: string, toHex: string, t: number): string {
  const a = hexToRgb(fromHex);
  const b = hexToRgb(toHex);
  const k = clamp(t, 0, 1);
  return rgbToHex({
    r: a.r + (b.r - a.r) * k,
    g: a.g + (b.g - a.g) * k,
    b: a.b + (b.b - a.b) * k,
  });
}

export function adjustSaturationAndBrightness(
  hex: string,
  saturation: number,
  brightness: number,
): string {
  const { r, g, b } = hexToRgb(hex);
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const lum = 0.2126 * rn + 0.7152 * gn + 0.0722 * bn;
  const s = clamp(saturation, 0, 2);
  const br = clamp(brightness, 0.1, 2.5);
  return rgbToHex({
    r: clamp((lum + (rn - lum) * s) * br, 0, 1) * 255,
    g: clamp((lum + (gn - lum) * s) * br, 0, 1) * 255,
    b: clamp((lum + (bn - lum) * s) * br, 0, 1) * 255,
  });
}

export function blendPalettes(
  base: SpherePalette,
  override: Partial<SpherePalette>,
  weight: number,
): SpherePalette {
  const w = clamp(weight, 0, 1);
  return {
    mainParticles: override.mainParticles
      ? lerpHex(base.mainParticles, override.mainParticles, w)
      : base.mainParticles,
    particleCores: override.particleCores
      ? lerpHex(base.particleCores, override.particleCores, w)
      : base.particleCores,
    particleGlow: override.particleGlow
      ? lerpHex(base.particleGlow, override.particleGlow, w)
      : base.particleGlow,
    orbitalTrails: override.orbitalTrails
      ? lerpHex(base.orbitalTrails, override.orbitalTrails, w)
      : base.orbitalTrails,
    energyWaves: override.energyWaves
      ? lerpHex(base.energyWaves, override.energyWaves, w)
      : base.energyWaves,
    disintegration: override.disintegration
      ? lerpHex(base.disintegration, override.disintegration, w)
      : base.disintegration,
    reconstruction: override.reconstruction
      ? lerpHex(base.reconstruction, override.reconstruction, w)
      : base.reconstruction,
  };
}
