import type { ColorPresetId, SpherePalette } from '../types/vision';
import { lerpHexOklch as sphereLerpHexOklch } from './sphere/oklch';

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

/** Perceptual OKLCH shortest-arc interpolation preventing muddy midpoints. */
export function lerpHexOklch(fromHex: string, toHex: string, t: number): string {
  return sphereLerpHexOklch(fromHex, toHex, clamp(t, 0, 1));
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

export interface ColourExpressionProfile {
  id: import('../types/vision').ColourProfileId;
  label: string;
  meaning: string;
  primaryColor: string;
  secondaryColor: string;
  palette: SpherePalette;
  linkedPreset?: ColorPresetId;
}

/**
 * Default VISION physical colour identity (original deep purple/blue atomic balance)
 * plus 8 distinct coherent multi-layer expression profiles.
 */
export const COLOUR_PROFILES: Record<import('../types/vision').ColourProfileId, ColourExpressionProfile> = {
  violet_blue: {
    id: 'violet_blue',
    label: 'VISION Blue-Violet',
    meaning: 'Balanced original identity — calm electric blue with deep violet depth.',
    primaryColor: '#3b82f6',
    secondaryColor: '#7c3aed',
    linkedPreset: 'electric_blue',
    palette: {
      mainParticles: '#3b82f6',
      particleCores: '#e0f2fe',
      particleGlow: '#6d28d9',
      orbitalTrails: '#60a5fa',
      energyWaves: '#7c3aed',
      disintegration: '#38bdf8',
      reconstruction: '#818cf8',
    },
  },
  purple: {
    id: 'purple',
    label: 'Purple',
    meaning: 'Introspection, intelligence, curiosity.',
    primaryColor: '#8b5cf6',
    secondaryColor: '#6366f1',
    linkedPreset: 'violet',
    palette: {
      mainParticles: '#8b5cf6',
      particleCores: '#f3e8ff',
      particleGlow: '#6d28d9',
      orbitalTrails: '#a78bfa',
      energyWaves: '#6366f1',
      disintegration: '#c084fc',
      reconstruction: '#818cf8',
    },
  },
  blue: {
    id: 'blue',
    label: 'Blue',
    meaning: 'Calmness, confidence, concentration.',
    primaryColor: '#3b82f6',
    secondaryColor: '#1d4ed8',
    linkedPreset: 'electric_blue',
    palette: {
      mainParticles: '#3b82f6',
      particleCores: '#dbeafe',
      particleGlow: '#1d4ed8',
      orbitalTrails: '#60a5fa',
      energyWaves: '#2563eb',
      disintegration: '#93c5fd',
      reconstruction: '#3b82f6',
    },
  },
  cyan: {
    id: 'cyan',
    label: 'Cyan',
    meaning: 'Analytical thinking, exploration.',
    primaryColor: '#06b6d4',
    secondaryColor: '#3b82f6',
    linkedPreset: 'arctic_cyan',
    palette: {
      mainParticles: '#06b6d4',
      particleCores: '#ecfeff',
      particleGlow: '#0284c7',
      orbitalTrails: '#22d3ee',
      energyWaves: '#38bdf8',
      disintegration: '#67e8f9',
      reconstruction: '#2dd4bf',
    },
  },
  crimson: {
    id: 'crimson',
    label: 'Crimson',
    meaning: 'Intensity, determination, strong excitement.',
    primaryColor: '#ef4444',
    secondaryColor: '#f97316',
    linkedPreset: 'crimson_red',
    palette: {
      mainParticles: '#ef4444',
      particleCores: '#fee2e2',
      particleGlow: '#991b1b',
      orbitalTrails: '#f87171',
      energyWaves: '#f97316',
      disintegration: '#fb7185',
      reconstruction: '#dc2626',
    },
  },
  amber: {
    id: 'amber',
    label: 'Amber',
    meaning: 'Warmth, enthusiasm, playfulness.',
    primaryColor: '#f59e0b',
    secondaryColor: '#fb7185',
    linkedPreset: 'amber',
    palette: {
      mainParticles: '#f59e0b',
      particleCores: '#fef3c7',
      particleGlow: '#b45309',
      orbitalTrails: '#fbbf24',
      energyWaves: '#f97316',
      disintegration: '#fcd34d',
      reconstruction: '#fb923c',
    },
  },
  emerald: {
    id: 'emerald',
    label: 'Emerald',
    meaning: 'Balance, reassurance.',
    primaryColor: '#10b981',
    secondaryColor: '#06b6d4',
    linkedPreset: 'emerald_green',
    palette: {
      mainParticles: '#10b981',
      particleCores: '#d1fae5',
      particleGlow: '#047857',
      orbitalTrails: '#34d399',
      energyWaves: '#14b8a6',
      disintegration: '#6ee7b7',
      reconstruction: '#22c55e',
    },
  },
  ice_white: {
    id: 'ice_white',
    label: 'Ice White',
    meaning: 'Precision, focused attention.',
    primaryColor: '#cbd5e1',
    secondaryColor: '#60a5fa',
    linkedPreset: 'white_plasma',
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
  violet_plasma: {
    id: 'violet_plasma',
    label: 'Violet Plasma',
    meaning: 'Creative, high energy.',
    primaryColor: '#a855f7',
    secondaryColor: '#22d3ee',
    linkedPreset: 'violet',
    palette: {
      mainParticles: '#a855f7',
      particleCores: '#fae8ff',
      particleGlow: '#7e22ce',
      orbitalTrails: '#c084fc',
      energyWaves: '#22d3ee',
      disintegration: '#e879f9',
      reconstruction: '#6366f1',
    },
  },
  custom: {
    id: 'custom',
    label: 'Custom',
    meaning: 'Custom harmonious dual-tone expression.',
    primaryColor: '#6366f1',
    secondaryColor: '#22d3ee',
    linkedPreset: 'custom_rgb',
    palette: {
      mainParticles: '#6366f1',
      particleCores: '#e0e7ff',
      particleGlow: '#4338ca',
      orbitalTrails: '#818cf8',
      energyWaves: '#22d3ee',
      disintegration: '#a5b4fc',
      reconstruction: '#38bdf8',
    },
  },
};

export const COLOUR_PROFILE_IDS: import('../types/vision').ColourProfileId[] = [
  'violet_blue',
  'purple',
  'blue',
  'cyan',
  'crimson',
  'amber',
  'emerald',
  'ice_white',
  'violet_plasma',
];

export const COLOUR_PROFILE_LIST: ColourExpressionProfile[] = COLOUR_PROFILE_IDS.map(
  (id) => COLOUR_PROFILES[id],
);

export const COLOUR_EXPRESSION_EIGHT: ColourExpressionProfile[] = [
  COLOUR_PROFILES.purple,
  COLOUR_PROFILES.blue,
  COLOUR_PROFILES.cyan,
  COLOUR_PROFILES.crimson,
  COLOUR_PROFILES.amber,
  COLOUR_PROFILES.emerald,
  COLOUR_PROFILES.ice_white,
  COLOUR_PROFILES.violet_plasma,
];

export function isValidHexColor(hex: string | undefined): hex is string {
  if (!hex || typeof hex !== 'string') return false;
  return /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(hex.trim());
}

export function normalizeHexColor(hex: string): string {
  return rgbToHex(hexToRgb(hex));
}

export function mapPresetToColourProfile(preset: ColorPresetId): import('../types/vision').ColourProfileId {
  switch (preset) {
    case 'electric_blue':
      return 'blue';
    case 'violet':
      return 'purple';
    case 'crimson_red':
      return 'crimson';
    case 'arctic_cyan':
      return 'cyan';
    case 'emerald_green':
      return 'emerald';
    case 'amber':
      return 'amber';
    case 'white_plasma':
      return 'ice_white';
    case 'custom_rgb':
    default:
      return 'custom';
  }
}

export function buildCustomExpressionPalette(
  primaryHex: string,
  secondaryHex?: string,
): SpherePalette {
  const primary = normalizeHexColor(primaryHex);
  const secondary = isValidHexColor(secondaryHex)
    ? normalizeHexColor(secondaryHex)
    : lerpHex(primary, '#38bdf8', 0.38);

  return {
    mainParticles: primary,
    particleCores: lerpHex(primary, '#f8fafc', 0.72),
    particleGlow: adjustSaturationAndBrightness(primary, 1.15, 0.76),
    orbitalTrails: lerpHex(primary, secondary, 0.35),
    energyWaves: secondary,
    disintegration: lerpHex(primary, secondary, 0.6),
    reconstruction: lerpHex(secondary, '#e0f2fe', 0.25),
  };
}

export function resolveColourProfilePalette(
  profileId: import('../types/vision').ColourProfileId,
  primaryOverride?: string,
  secondaryOverride?: string,
): {
  profile: ColourExpressionProfile;
  primaryColor: string;
  secondaryColor: string;
  palette: SpherePalette;
} {
  if (profileId === 'custom') {
    const primary = isValidHexColor(primaryOverride)
      ? normalizeHexColor(primaryOverride)
      : COLOUR_PROFILES.custom.primaryColor;
    const secondary = isValidHexColor(secondaryOverride)
      ? normalizeHexColor(secondaryOverride)
      : COLOUR_PROFILES.custom.secondaryColor;
    return {
      profile: COLOUR_PROFILES.custom,
      primaryColor: primary,
      secondaryColor: secondary,
      palette: buildCustomExpressionPalette(primary, secondary),
    };
  }
  const profile = COLOUR_PROFILES[profileId] ?? COLOUR_PROFILES.violet_blue;
  if (isValidHexColor(primaryOverride) || isValidHexColor(secondaryOverride)) {
    const primary = isValidHexColor(primaryOverride)
      ? normalizeHexColor(primaryOverride)
      : profile.primaryColor;
    const secondary = isValidHexColor(secondaryOverride)
      ? normalizeHexColor(secondaryOverride)
      : profile.secondaryColor;
    return {
      profile,
      primaryColor: primary,
      secondaryColor: secondary,
      palette: buildCustomExpressionPalette(primary, secondary),
    };
  }
  return {
    profile,
    primaryColor: profile.primaryColor,
    secondaryColor: profile.secondaryColor,
    palette: { ...profile.palette },
  };
}
