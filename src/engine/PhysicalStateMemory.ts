import { COLOUR_PROFILES, isValidHexColor, normalizeHexColor } from './colorEngine';
import type {
  ColourProfileId,
  ExpressionSource,
  IdentityPreference,
  PhysicalMemorySnapshot,
  PhysicalShapeId,
  PhysicalTransitionRecord,
} from '../types/vision';

export const DEFAULT_PHYSICAL_PREFERENCE: IdentityPreference = {
  shape: 'atomic_core',
  colorProfile: 'violet_blue',
  primaryColor: COLOUR_PROFILES.violet_blue.primaryColor,
  secondaryColor: COLOUR_PROFILES.violet_blue.secondaryColor,
  brightness: 1.12,
  glowIntensity: 1.15,
  orbitalSpeed: 1.0,
  waveIntensity: 1.05,
  particleDensity: 1.0,
};

export interface ActiveExpressionEntry {
  shape: PhysicalShapeId;
  colorProfile: ColourProfileId;
  primaryColor: string;
  secondaryColor: string;
  brightness?: number;
  glow?: number;
  orbitalSpeed?: number;
  orbitalTiltVariance?: number;
  waveIntensity?: number;
  waveSpeed?: number;
  particleDensity?: number;
  dispersion?: number;
  reconstruction?: number;
  movementIntensity?: number;
  physicalStability?: number;
  energyIntensity?: number;
  transitionDuration: number;
  reason: string;
  source: ExpressionSource;
  temporary: boolean;
  expiresAt: number | null;
  startedAt: number;
}

const MAX_HISTORY = 24;

function clampNum(v: number | undefined, min: number, max: number, fallback: number): number {
  if (v === undefined || !Number.isFinite(v)) return fallback;
  return Math.min(max, Math.max(min, v));
}

function makeRecordId(): string {
  return `tr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Maintains continuity across physical expressions:
 * - Default original VISION identity (purple/blue atomic_core)
 * - Persistent user-approved preference (never overwritten by temporary AI moods)
 * - Active expression with graceful temporary expiry back to baseline
 * - Previous state & bounded transition history
 */
export class PhysicalStateMemory {
  private userPreference: IdentityPreference;
  private current: ActiveExpressionEntry;
  private previous: PhysicalMemorySnapshot['previous'] = null;
  private history: PhysicalTransitionRecord[] = [];

  constructor(initialPreference?: Partial<IdentityPreference>) {
    this.userPreference = this.sanitizePreference(initialPreference);
    this.current = {
      shape: this.userPreference.shape,
      colorProfile: this.userPreference.colorProfile,
      primaryColor: this.userPreference.primaryColor,
      secondaryColor: this.userPreference.secondaryColor,
      brightness: this.userPreference.brightness,
      glow: this.userPreference.glowIntensity,
      orbitalSpeed: this.userPreference.orbitalSpeed,
      waveIntensity: this.userPreference.waveIntensity,
      particleDensity: this.userPreference.particleDensity,
      transitionDuration: 1.6,
      reason: 'Original balanced form',
      source: 'default',
      temporary: false,
      expiresAt: null,
      startedAt: Date.now(),
    };
  }

  private sanitizePreference(pref?: Partial<IdentityPreference>): IdentityPreference {
    const profile: ColourProfileId =
      pref?.colorProfile && pref.colorProfile in COLOUR_PROFILES
        ? pref.colorProfile
        : DEFAULT_PHYSICAL_PREFERENCE.colorProfile;
    const baseCol = COLOUR_PROFILES[profile];
    return {
      shape: pref?.shape ?? DEFAULT_PHYSICAL_PREFERENCE.shape,
      colorProfile: profile,
      primaryColor: isValidHexColor(pref?.primaryColor)
        ? normalizeHexColor(pref.primaryColor)
        : baseCol.primaryColor,
      secondaryColor: isValidHexColor(pref?.secondaryColor)
        ? normalizeHexColor(pref.secondaryColor)
        : baseCol.secondaryColor,
      brightness: clampNum(pref?.brightness, 0.35, 1.85, DEFAULT_PHYSICAL_PREFERENCE.brightness),
      glowIntensity: clampNum(pref?.glowIntensity, 0.25, 1.9, DEFAULT_PHYSICAL_PREFERENCE.glowIntensity),
      orbitalSpeed: clampNum(pref?.orbitalSpeed, 0.15, 2.4, DEFAULT_PHYSICAL_PREFERENCE.orbitalSpeed),
      waveIntensity: clampNum(pref?.waveIntensity, 0.1, 2.0, DEFAULT_PHYSICAL_PREFERENCE.waveIntensity),
      particleDensity: clampNum(pref?.particleDensity, 0.4, 1.4, DEFAULT_PHYSICAL_PREFERENCE.particleDensity),
    };
  }

  public getUserPreference(): IdentityPreference {
    return { ...this.userPreference };
  }

  public getCurrent(): ActiveExpressionEntry {
    return { ...this.current };
  }

  public getPrevious(): PhysicalMemorySnapshot['previous'] {
    return this.previous ? { ...this.previous } : null;
  }

  public getHistory(): PhysicalTransitionRecord[] {
    return [...this.history];
  }

  public updateUserPreference(partial: Partial<IdentityPreference>, reason = 'Updated user preference'): void {
    const merged = this.sanitizePreference({ ...this.userPreference, ...partial });
    this.userPreference = merged;
    this.applyExpression(
      {
        shape: merged.shape,
        colorProfile: merged.colorProfile,
        primaryColor: merged.primaryColor,
        secondaryColor: merged.secondaryColor,
        brightness: merged.brightness,
        glow: merged.glowIntensity,
        orbitalSpeed: merged.orbitalSpeed,
        waveIntensity: merged.waveIntensity,
        particleDensity: merged.particleDensity,
        transitionDuration: 1.35,
        reason,
        source: 'user',
        temporary: false,
        expiresAt: null,
        startedAt: Date.now(),
      },
      true,
    );
  }

  public applyExpression(next: ActiveExpressionEntry, persistPreference = false): void {
    const prev = this.current;
    const changed =
      prev.shape !== next.shape ||
      prev.colorProfile !== next.colorProfile ||
      prev.primaryColor !== next.primaryColor ||
      prev.reason !== next.reason;

    if (changed) {
      this.previous = {
        shape: prev.shape,
        colorProfile: prev.colorProfile,
        primaryColor: prev.primaryColor,
        secondaryColor: prev.secondaryColor,
        reason: prev.reason,
      };
      this.history.unshift({
        id: makeRecordId(),
        timestamp: new Date(next.startedAt).toISOString(),
        source: next.source,
        fromShape: prev.shape,
        toShape: next.shape,
        fromColorProfile: prev.colorProfile,
        toColorProfile: next.colorProfile,
        primaryColor: next.primaryColor,
        reason: next.reason,
        persistent: persistPreference,
      });
      if (this.history.length > MAX_HISTORY) {
        this.history.length = MAX_HISTORY;
      }
    }

    this.current = { ...next };

    if (persistPreference) {
      this.userPreference = this.sanitizePreference({
        ...this.userPreference,
        shape: next.shape,
        colorProfile: next.colorProfile,
        primaryColor: next.primaryColor,
        secondaryColor: next.secondaryColor,
        brightness: next.brightness ?? this.userPreference.brightness,
        glowIntensity: next.glow ?? this.userPreference.glowIntensity,
        orbitalSpeed: next.orbitalSpeed ?? this.userPreference.orbitalSpeed,
        waveIntensity: next.waveIntensity ?? this.userPreference.waveIntensity,
        particleDensity: next.particleDensity ?? this.userPreference.particleDensity,
      });
    }
  }

  /**
   * Checks if a temporary expression has expired and smoothly falls back to the
   * user's saved baseline preference without overwriting it.
   */
  public pruneExpired(nowMs = Date.now()): boolean {
    if (!this.current.temporary || this.current.expiresAt === null) return false;
    if (nowMs < this.current.expiresAt) return false;

    const base = this.userPreference;
    this.applyExpression(
      {
        shape: base.shape,
        colorProfile: base.colorProfile,
        primaryColor: base.primaryColor,
        secondaryColor: base.secondaryColor,
        brightness: base.brightness,
        glow: base.glowIntensity,
        orbitalSpeed: base.orbitalSpeed,
        waveIntensity: base.waveIntensity,
        particleDensity: base.particleDensity,
        transitionDuration: 2.2,
        reason: 'Returning to baseline form',
        source: 'system',
        temporary: false,
        expiresAt: null,
        startedAt: nowMs,
      },
      false,
    );
    return true;
  }

  public resetToOriginalForm(persist = true, nowMs = Date.now()): void {
    const orig = DEFAULT_PHYSICAL_PREFERENCE;
    if (persist) {
      this.userPreference = { ...orig };
    }
    this.applyExpression(
      {
        shape: orig.shape,
        colorProfile: orig.colorProfile,
        primaryColor: orig.primaryColor,
        secondaryColor: orig.secondaryColor,
        brightness: orig.brightness,
        glow: orig.glowIntensity,
        orbitalSpeed: orig.orbitalSpeed,
        waveIntensity: orig.waveIntensity,
        particleDensity: orig.particleDensity,
        transitionDuration: 1.5,
        reason: 'Returned to original form',
        source: 'user',
        temporary: false,
        expiresAt: null,
        startedAt: nowMs,
      },
      persist,
    );
  }

  public getSnapshot(): PhysicalMemorySnapshot {
    return {
      current: {
        shape: this.current.shape,
        colorProfile: this.current.colorProfile,
        primaryColor: this.current.primaryColor,
        secondaryColor: this.current.secondaryColor,
        reason: this.current.reason,
        source: this.current.source,
        temporary: this.current.temporary,
        expiresAt: this.current.expiresAt,
      },
      previous: this.getPrevious(),
      userPreference: this.getUserPreference(),
      history: this.getHistory(),
    };
  }

  public restoreSnapshot(snapshot: Partial<PhysicalMemorySnapshot> | null | undefined): void {
    if (!snapshot) return;
    if (snapshot.userPreference) {
      this.userPreference = this.sanitizePreference(snapshot.userPreference);
    }
    if (Array.isArray(snapshot.history)) {
      this.history = snapshot.history.slice(0, MAX_HISTORY);
    }
    if (snapshot.previous) {
      this.previous = { ...snapshot.previous };
    }
    const base = this.userPreference;
    this.current = {
      shape: base.shape,
      colorProfile: base.colorProfile,
      primaryColor: base.primaryColor,
      secondaryColor: base.secondaryColor,
      brightness: base.brightness,
      glow: base.glowIntensity,
      orbitalSpeed: base.orbitalSpeed,
      waveIntensity: base.waveIntensity,
      particleDensity: base.particleDensity,
      transitionDuration: 1.4,
      reason: 'Restored saved form',
      source: 'system',
      temporary: false,
      expiresAt: null,
      startedAt: Date.now(),
    };
  }
}
