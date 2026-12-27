import {
  COLOUR_PROFILE_IDS,
  COLOUR_PROFILES,
  blendPalettes,
  isValidHexColor,
  normalizeHexColor,
  resolveColourProfilePalette,
} from './colorEngine';
import {
  AudioReactiveController,
  type PhysicalAudioResponse,
} from './AudioReactiveController';
import {
  COGNITIVE_ACTIVITY_MODIFIERS,
  resolveCognitiveActivity,
} from './CognitiveStateIntegration';
import {
  computeTargetPhysicalExpression,
  parsePhysicalExpressionIntentFromText,
  stripExpressionMarkers,
  validatePhysicalExpressionIntent,
} from './PhysicalExpressionEngine';
import {
  DEFAULT_PHYSICAL_PREFERENCE,
  PhysicalStateMemory,
} from './PhysicalStateMemory';
import {
  PHYSICAL_SHAPES,
  PHYSICAL_SHAPE_IDS,
  ShapeTransformationEngine,
} from './ShapeTransformationEngine';
import type {
  AudioAnimationSettings,
  AudioMetricsFrame,
  CognitiveActivityId,
  ColourProfileId,
  EmotionId,
  EmotionVisualMapping,
  EmotionWeight,
  ExpressionSource,
  IdentityPreference,
  OperationalState,
  PhysicalExpressionIntent,
  PhysicalExpressionState,
  PhysicalMemorySnapshot,
  PhysicalShapeId,
  SpherePalette,
  VisionIdentityContext,
  VoiceSessionState,
} from '../types/vision';

import {
  ColourAlchemyEngine,
  DEFAULT_VISION_RESTING_PALETTE,
  EmotionFusionEngine,
  EmotionInferenceEngine,
  EmotionalTransitionController,
  AIPhysicalContextBridge,
  mapLegacyWeightsToNavarasa,
  mapLegacyEmotionToNavarasa,
  projectNavarasaToLegacyEmotion,
  validateExtendedPhysicalIntent,
  extractExpressionTags,
  stripAllSphereMarkers,
  type ColourAlchemyResult,
  type FourLayerEmotionState,
  type NavarasaId,
  type NavarasaState,
  type NavarasaVector,
  type SphereDiagnosticsData,
  type SpherePhysicalSnapshot,
  type PhysicalExecutionResult,
  type RGBFloat,
} from './sphere';
import type { MorphShapeId } from './morphology/types';

export interface IdentityStepInputs {
  emotions: EmotionWeight[];
  emotionAnimationEnabled: boolean;
  emotionIntensity: number;
  emotionColorOverride: boolean;
  colorBlending: number;
  customEmotionOverrides?: Partial<Record<EmotionId, Partial<EmotionVisualMapping>>>;
  operationalState: OperationalState;
  voiceSessionState?: VoiceSessionState;
  explicitCognitiveActivity?: CognitiveActivityId;
  appearanceBrightness: number;
  appearanceGlow: number;
  appearanceWaveIntensity: number;
  audioFrame?: Readonly<AudioMetricsFrame>;
  audioAnimation?: AudioAnimationSettings;
  nowMs?: number;
  rasaPaletteOverrides?: Partial<Record<NavarasaId, { primary?: string; secondary?: string; accent?: string }>>;
  colourIntensity?: number;
  restingColorHex?: string;
}

export interface IdentityStepOutput {
  state: PhysicalExpressionState;
  audio: PhysicalAudioResponse;
  encodedShapeWeights: {
    w0: [number, number, number, number];
    w1: [number, number, number, number];
  };
  inwardPull: number;
  pulseRate: number;
  fourLayer: FourLayerEmotionState;
  alchemy: ColourAlchemyResult & {
    stopRgb: [RGBFloat, RGBFloat, RGBFloat, RGBFloat];
    highlightRgb: RGBFloat;
    deepRgb: RGBFloat;
  };
  restingIdentityActive: boolean;
}

function damp(cur: number, target: number, rate: number, dtSec: number): number {
  const alpha = 1 - Math.exp(-Math.max(0.1, rate) * Math.max(0, dtSec));
  return cur + (target - cur) * alpha;
}

const DEFAULT_TEMP_EXPRESSION_MS = 45_000;

/**
 * Single unified VISION identity controller.
 * VISION IS the living atomic particle sphere — not an assistant paired with an external object.
 * Coordinates Navarasa 4-layer emotion fusion, OKLCH Colour Alchemy, single-stage transition
 * interpolation, PhysicalStateMemory, ShapeTransformationEngine, AudioReactiveController,
 * and AIPhysicalContextBridge.
 */
export class VISIONIdentityController {
  public readonly memory: PhysicalStateMemory;
  public readonly shapes: ShapeTransformationEngine;
  public readonly audio: AudioReactiveController;
  public readonly emotionFusion: EmotionFusionEngine;
  public readonly emotionInference: EmotionInferenceEngine;
  public readonly colourAlchemy: ColourAlchemyEngine;
  public readonly contextBridge: AIPhysicalContextBridge;

  private readonly colourTransition: EmotionalTransitionController;
  private explicitColourOverride: {
    primaryHex: string;
    secondaryHex?: string;
    accentHex?: string;
    label?: string;
    blendWeight?: number;
    expiresAt: number | null;
  } | null = null;
  private lastFourLayer: FourLayerEmotionState;
  private lastAlchemy: ColourAlchemyResult & {
    stopRgb: [RGBFloat, RGBFloat, RGBFloat, RGBFloat];
    highlightRgb: RGBFloat;
    deepRgb: RGBFloat;
  };
  private lastEmotionSignature = '';

  private currentPalette: SpherePalette;
  private curDistribution = 1.0;
  private curDensity = 1.0;
  private curOrbitalCfg = 0.08;
  private curOrbitalSpeed = 1.0;
  private curWaveStructure = 0.9;
  private curWaveIntensity = 1.05;
  private curWaveSpeed = 1.0;
  private curBrightness = 1.12;
  private curGlow = 1.15;
  private curVelocity = 1.0;
  private curDispersion = 0.0;
  private curReconstruction = 1.1;
  private curMovement = 0.95;
  private curStability = 0.94;
  private curInwardPull = 0.0;

  private lastState: PhysicalExpressionState;
  private lastOpState: OperationalState = 'idle';
  private lastVoiceState: VoiceSessionState = 'idle';
  private lastCognitive: CognitiveActivityId = 'idle';

  constructor(initialPreference?: Partial<IdentityPreference>) {
    this.memory = new PhysicalStateMemory(initialPreference);
    const cur = this.memory.getCurrent();
    this.shapes = new ShapeTransformationEngine(cur.shape);
    this.audio = new AudioReactiveController();
    this.emotionFusion = new EmotionFusionEngine();
    this.emotionInference = new EmotionInferenceEngine();
    this.colourAlchemy = new ColourAlchemyEngine();
    this.contextBridge = new AIPhysicalContextBridge();

    this.lastFourLayer = this.emotionFusion.step(0.016, 1.0, Date.now());
    const initAlchemy = this.colourAlchemy.compose(this.lastFourLayer.internalState.vector, {
      restingBlend: 1.0,
    });
    this.colourTransition = new EmotionalTransitionController(initAlchemy);
    this.lastAlchemy = this.colourTransition.step(initAlchemy, 0.016, 100);

    const resolved = resolveColourProfilePalette(
      cur.colorProfile,
      cur.primaryColor,
      cur.secondaryColor,
    );
    this.currentPalette = { ...resolved.palette };
    this.curBrightness = cur.brightness ?? DEFAULT_PHYSICAL_PREFERENCE.brightness;
    this.curGlow = cur.glow ?? DEFAULT_PHYSICAL_PREFERENCE.glowIntensity;
    this.curOrbitalSpeed = cur.orbitalSpeed ?? DEFAULT_PHYSICAL_PREFERENCE.orbitalSpeed;
    this.curWaveIntensity = cur.waveIntensity ?? DEFAULT_PHYSICAL_PREFERENCE.waveIntensity;
    this.curDensity = cur.particleDensity ?? DEFAULT_PHYSICAL_PREFERENCE.particleDensity;

    // Respect non-default saved user colour preference on startup
    if (cur.colorProfile !== 'violet_blue') {
      this.explicitColourOverride = {
        primaryHex: resolved.primaryColor,
        secondaryHex: resolved.secondaryColor,
        label: resolved.profile.label,
        blendWeight: 1.0,
        expiresAt: null,
      };
    }

    this.lastState = {
      activeShape: cur.shape,
      shapeWeights: this.shapes.getWeights(),
      colorProfile: cur.colorProfile,
      primaryColor: resolved.primaryColor,
      secondaryColor: resolved.secondaryColor,
      palette: { ...resolved.palette },
      particleDistribution: PHYSICAL_SHAPES[cur.shape].particleDistribution,
      particleDensity: this.curDensity,
      orbitalConfig: PHYSICAL_SHAPES[cur.shape].orbitalConfig,
      orbitalSpeed: this.curOrbitalSpeed,
      waveStructure: PHYSICAL_SHAPES[cur.shape].waveStructure,
      waveIntensity: this.curWaveIntensity,
      waveSpeed: 1.0,
      brightness: this.curBrightness,
      glowIntensity: this.curGlow,
      particleVelocity: 1.0,
      dispersion: 0.0,
      reconstruction: 1.1,
      movementIntensity: 0.95,
      physicalStability: 0.94,
      primaryEmotion: 'confidence',
      secondaryEmotion: null,
      emotionWeights: [{ id: 'confidence', weight: 1 }],
      cognitiveActivity: 'idle',
      reason: cur.reason,
      source: cur.source,
      transitioning: false,
      transitionProgress: 1,
      temporary: false,
      expiresAt: null,
    };
  }

  public proposeIntent(
    rawIntent: unknown,
    source: ExpressionSource = 'ai',
    nowMs = Date.now(),
  ): { accepted: boolean; reason?: string; error?: string } {
    const validated = validatePhysicalExpressionIntent(rawIntent);
    if (!validated.ok) {
      return { accepted: false, error: validated.error };
    }
    const intent: PhysicalExpressionIntent = validated.intent;
    const prev = this.memory.getCurrent();
    const persist = Boolean(intent.persistent && source === 'user');
    const isTemporary = source === 'ai' && !intent.persistent;

    // Resolve colour profile + custom colour cleanly
    let nextProfile: ColourProfileId = intent.colorProfile ?? prev.colorProfile;
    let nextPrimary = prev.primaryColor;
    let nextSecondary = prev.secondaryColor;

    if (intent.colorProfile && intent.colorProfile !== 'custom') {
      const profile = COLOUR_PROFILES[intent.colorProfile];
      nextProfile = profile.id;
      nextPrimary = isValidHexColor(intent.primaryColor)
        ? normalizeHexColor(intent.primaryColor)
        : profile.primaryColor;
      nextSecondary = isValidHexColor(intent.secondaryColor)
        ? normalizeHexColor(intent.secondaryColor)
        : profile.secondaryColor;
    } else if (isValidHexColor(intent.primaryColor)) {
      nextProfile = 'custom';
      nextPrimary = normalizeHexColor(intent.primaryColor);
      nextSecondary = isValidHexColor(intent.secondaryColor)
        ? normalizeHexColor(intent.secondaryColor)
        : prev.secondaryColor;
    } else if (isValidHexColor(intent.secondaryColor)) {
      nextSecondary = normalizeHexColor(intent.secondaryColor);
    }

    const durationMs = intent.durationMs ?? (isTemporary ? DEFAULT_TEMP_EXPRESSION_MS : undefined);
    const reasonText =
      intent.reason ||
      (source === 'user'
        ? 'Adjusted at your request'
        : source === 'ai'
          ? 'Expressing conversational context'
          : 'Adapted internal state');

    this.memory.applyExpression(
      {
        shape: intent.shape ?? prev.shape,
        colorProfile: nextProfile,
        primaryColor: nextPrimary,
        secondaryColor: nextSecondary,
        brightness: intent.brightness ?? prev.brightness,
        glow: intent.glow ?? prev.glow,
        orbitalSpeed: intent.orbitalSpeed ?? prev.orbitalSpeed,
        orbitalTiltVariance: intent.orbitalTiltVariance ?? prev.orbitalTiltVariance,
        waveIntensity: intent.waveIntensity ?? prev.waveIntensity,
        waveSpeed: intent.waveSpeed ?? prev.waveSpeed,
        particleDensity: intent.particleDensity ?? prev.particleDensity,
        dispersion: intent.dispersion,
        reconstruction: intent.reconstruction,
        movementIntensity: intent.movementIntensity,
        physicalStability: intent.physicalStability,
        energyIntensity: intent.energyIntensity,
        transitionDuration: intent.transitionDuration ?? 1.5,
        reason: reasonText,
        source,
        temporary: isTemporary,
        expiresAt: isTemporary && durationMs ? nowMs + durationMs : null,
        startedAt: nowMs,
      },
      persist,
    );

    return { accepted: true, reason: reasonText };
  }

  public applyAIResponseText(rawResponse: string, nowMs = Date.now()): {
    cleanText: string;
    appliedIntent: PhysicalExpressionIntent | null;
    appliedMorphs: Array<{ shape: string; reason?: string; keepTalking?: boolean }>;
    validationError: string | null;
  } {
    const ext = extractExpressionTags(rawResponse);
    let legacyApplied: PhysicalExpressionIntent | null = null;
    let firstError: string | null = ext.validationErrors[0] ?? null;

    for (const expr of ext.expressions) {
      if (expr.resetIdentity) {
        this.resetToOriginalForm(Boolean(expr.persistent), nowMs);
        continue;
      }
      if (expr.emotionalState) {
        this.emotionFusion.applyTargetVector(expr.emotionalState, {
          source: 'ai',
          context: expr.reason ?? 'AI emotional shift',
          holdMs: expr.durationMs ?? DEFAULT_TEMP_EXPRESSION_MS,
          persistent: Boolean(expr.persistent),
          nowMs,
        });
      }
      if (expr.primaryColor) {
        this.setExplicitColorOverride(
          expr.primaryColor,
          expr.secondaryColor ?? expr.secondaryColors?.[0],
          expr.accentColor ?? expr.secondaryColors?.[1],
          expr.reason ?? 'AI colour shift',
          expr.persistent ? null : nowMs + (expr.durationMs ?? DEFAULT_TEMP_EXPRESSION_MS),
        );
      } else if (expr.colorProfile && expr.colorProfile !== 'custom') {
        const prof = COLOUR_PROFILES[expr.colorProfile];
        if (prof) {
          this.setExplicitColorOverride(
            prof.primaryColor,
            prof.secondaryColor,
            undefined,
            prof.label,
            expr.persistent ? null : nowMs + (expr.durationMs ?? DEFAULT_TEMP_EXPRESSION_MS),
          );
        }
      }
      if (expr.atomicForm) {
        const r = this.proposeIntent(
          {
            shape: expr.atomicForm,
            orbitalSpeed: expr.orbitalSpeed,
            waveIntensity: expr.waveIntensity,
            waveSpeed: expr.waveSpeed,
            brightness: expr.brightness,
            glow: expr.glow,
            dispersion: expr.dispersion,
            energyIntensity: expr.energyIntensity,
            particleDensity: expr.particleDensity,
            transitionDuration: expr.transitionDuration,
            reason: expr.reason,
            persistent: expr.persistent,
            durationMs: expr.durationMs,
          },
          'ai',
          nowMs,
        );
        if (!r.accepted && r.error) firstError = r.error;
      }
    }

    // Backwards-compatibility fallback for legacy parser
    const parsedLegacy = parsePhysicalExpressionIntentFromText(rawResponse);
    if (parsedLegacy.intent) {
      this.proposeIntent(parsedLegacy.intent, 'ai', nowMs);
      legacyApplied = parsedLegacy.intent;
      if (parsedLegacy.intent.colorProfile && parsedLegacy.intent.colorProfile !== 'custom') {
        const prof = COLOUR_PROFILES[parsedLegacy.intent.colorProfile];
        if (prof) {
          this.setExplicitColorOverride(
            prof.primaryColor,
            prof.secondaryColor,
            undefined,
            prof.label,
            parsedLegacy.intent.persistent
              ? null
              : nowMs + (parsedLegacy.intent.durationMs ?? DEFAULT_TEMP_EXPRESSION_MS),
          );
        }
      }
    }
    if (ext.expressions.length === 0 && parsedLegacy.validationError) {
      firstError = parsedLegacy.validationError;
    }

    return {
      cleanText: ext.cleanText || stripAllSphereMarkers(rawResponse),
      appliedIntent: legacyApplied,
      appliedMorphs: ext.morphs,
      validationError: firstError,
    };
  }

  public static stripMarkers(raw: string): string {
    return stripAllSphereMarkers(stripExpressionMarkers(raw));
  }

  public ingestUserText(
    text: string,
    audioFrame?: Readonly<AudioMetricsFrame> | null,
    nowMs = Date.now(),
  ): {
    commandMatched: boolean;
    resetIdentity: boolean;
    isSelfAppearanceQuery: boolean;
    inferredDominantRasa: NavarasaId;
    appliedReason?: string;
    expandDelta?: number;
  } {
    const cmd = this.emotionInference.parsePhysicalCommand(text);
    const inferred = this.emotionInference.inferFromText(text, audioFrame);

    // Always update the independent User Interpretation + Response Intention layers
    this.emotionFusion.ingestUserEmotion({
      vector: inferred.vector,
      legacyEmotion: inferred.legacyEmotion,
      confidence: inferred.confidence,
      context: inferred.context,
      source: inferred.source,
      nowMs,
    });

    if (cmd.resetIdentity) {
      this.resetToOriginalForm(true, nowMs);
      return {
        commandMatched: true,
        resetIdentity: true,
        isSelfAppearanceQuery: false,
        inferredDominantRasa: 'shanta',
        appliedReason: cmd.reason,
      };
    }

    if (cmd.explicitColorHex) {
      this.setExplicitColorOverride(
        cmd.explicitColorHex,
        cmd.explicitSecondaryHex,
        undefined,
        cmd.explicitColorName ? `Custom (${cmd.explicitColorName})` : cmd.reason,
        nowMs + 120_000,
      );
      this.memory.applyExpression(
        {
          ...this.memory.getCurrent(),
          colorProfile: 'custom',
          primaryColor: normalizeHexColor(cmd.explicitColorHex),
          secondaryColor: cmd.explicitSecondaryHex
            ? normalizeHexColor(cmd.explicitSecondaryHex)
            : this.memory.getCurrent().secondaryColor,
          reason: cmd.reason ?? 'User colour shift',
          source: 'user',
          temporary: true,
          expiresAt: nowMs + 120_000,
          startedAt: nowMs,
        },
        false,
      );
    }

    if (cmd.explicitRasas) {
      this.emotionFusion.applyTargetVector(cmd.explicitRasas, {
        source: 'user',
        context: cmd.reason ?? 'User Navarasa shift',
        holdMs: 90_000,
        persistent: false,
        nowMs,
      });
    }

    if (cmd.energyBoost && cmd.energyBoost > 0) {
      const cur = this.memory.getCurrent();
      this.memory.applyExpression(
        {
          ...cur,
          orbitalSpeed: Math.min(2.2, (cur.orbitalSpeed ?? 1.0) + cmd.energyBoost * 0.8),
          waveIntensity: Math.min(1.9, (cur.waveIntensity ?? 1.05) + cmd.energyBoost * 0.6),
          reason: cmd.reason ?? 'Boosted energy',
          source: 'user',
          temporary: true,
          expiresAt: nowMs + 60_000,
          startedAt: nowMs,
        },
        false,
      );
    }

    if (cmd.expandDelta) {
      const shape: PhysicalShapeId = cmd.expandDelta > 0 ? 'expanded' : 'condensed';
      this.memory.applyExpression(
        {
          ...this.memory.getCurrent(),
          shape,
          reason: cmd.reason ?? (cmd.expandDelta > 0 ? 'Expanded outward' : 'Contracted inward'),
          source: 'user',
          temporary: true,
          expiresAt: nowMs + 60_000,
          startedAt: nowMs,
        },
        false,
      );
    }

    return {
      commandMatched: cmd.matched,
      resetIdentity: false,
      isSelfAppearanceQuery: Boolean(cmd.isSelfAppearanceQuery),
      inferredDominantRasa: inferred.dominantRasa,
      appliedReason: cmd.reason,
      expandDelta: cmd.expandDelta,
    };
  }

  public setExplicitColorOverride(
    primaryHex: string | null,
    secondaryHex?: string,
    accentHex?: string,
    label?: string,
    expiresAt: number | null = null,
    blendWeight = 1.0,
  ): void {
    if (!primaryHex) {
      this.explicitColourOverride = null;
      return;
    }
    this.explicitColourOverride = {
      primaryHex: normalizeHexColor(primaryHex),
      secondaryHex: isValidHexColor(secondaryHex) ? normalizeHexColor(secondaryHex) : undefined,
      accentHex: isValidHexColor(accentHex) ? normalizeHexColor(accentHex) : undefined,
      label,
      blendWeight,
      expiresAt,
    };
  }

  public applyNavarasaOverride(
    vector: Partial<NavarasaVector> | null,
    label = 'Manual Navarasa override',
  ): void {
    // Clearing explicit colour override lets the 9 Rasas express cleanly
    this.explicitColourOverride = null;
    this.emotionFusion.setManualOverride(vector, label);
    if (vector) {
      this.memory.applyExpression(
        {
          ...this.memory.getCurrent(),
          reason: label,
          source: 'user',
          temporary: false,
          expiresAt: null,
          startedAt: Date.now(),
        },
        false,
      );
    }
  }

  public applyPhysicalIntent(
    raw: unknown,
    morphShape: MorphShapeId,
    morphLabel: string,
    nowMs = Date.now(),
  ): PhysicalExecutionResult {
    const validated = validateExtendedPhysicalIntent(raw);
    if (!validated.ok) {
      return {
        executed: false,
        appliedFields: [],
        shape: morphShape,
        shapeLabel: morphLabel,
        dominantColor: this.lastAlchemy.dominantHex,
        secondaryColors: [this.lastAlchemy.secondaryHex, this.lastAlchemy.accentHex],
        fusionLabel: this.lastAlchemy.fusionLabel,
        dominantRasa: this.lastFourLayer.internalState.dominantRasa,
        error: validated.error,
        durationMs: 0,
      };
    }

    const intent = validated.intent;
    const appliedFields: string[] = [];
    if (intent.resetIdentity) {
      this.resetToOriginalForm(Boolean(intent.persistent), nowMs);
      appliedFields.push('resetIdentity');
    } else {
      if (intent.emotionalState) {
        this.explicitColourOverride = null;
        this.emotionFusion.applyTargetVector(intent.emotionalState, {
          source: 'ai',
          context: intent.reason ?? 'AI Navarasa shift',
          holdMs: intent.durationMs ?? DEFAULT_TEMP_EXPRESSION_MS,
          persistent: Boolean(intent.persistent),
          nowMs,
        });
        appliedFields.push('emotionalState');
      }
      if (intent.primaryColor) {
        this.setExplicitColorOverride(
          intent.primaryColor,
          intent.secondaryColor ?? intent.secondaryColors?.[0],
          intent.accentColor ?? intent.secondaryColors?.[1],
          intent.reason ?? 'Custom colour',
          intent.persistent ? null : nowMs + (intent.durationMs ?? DEFAULT_TEMP_EXPRESSION_MS),
        );
        appliedFields.push('primaryColor');
      }
      if (intent.atomicForm || intent.energyIntensity || intent.orbitalSpeed || intent.waveIntensity) {
        this.proposeIntent(
          {
            shape: intent.atomicForm,
            orbitalSpeed: intent.orbitalSpeed,
            waveIntensity: intent.waveIntensity,
            waveSpeed: intent.waveSpeed,
            energyIntensity: intent.energyIntensity,
            particleDensity: intent.particleDensity,
            dispersion: intent.dispersion,
            brightness: intent.brightness,
            glow: intent.glow,
            transitionDuration: intent.transitionDuration,
            reason: intent.reason,
            persistent: intent.persistent,
          },
          'ai',
          nowMs,
        );
        appliedFields.push('physics');
      }
    }

    // Recompute alchemy immediately so execution result reports real updated colours
    const vec = this.emotionFusion.getCurrentVector();
    const preview = this.colourAlchemy.compose(vec, {
      explicitOverride: this.explicitColourOverride,
      restingBlend: this.emotionFusion.isRestingIdentityActive() ? 0.78 : 0.0,
    });

    return {
      executed: true,
      appliedFields,
      shape: morphShape,
      shapeLabel: morphLabel,
      dominantColor: preview.dominantHex,
      secondaryColors: [preview.secondaryHex, preview.accentHex],
      fusionLabel: preview.fusionLabel,
      dominantRasa: this.lastFourLayer.internalState.dominantRasa,
      durationMs: (intent.transitionDuration ?? 1.2) * 1000,
    };
  }

  public setUserPreference(
    partial: Partial<IdentityPreference>,
    reason = 'Updated saved appearance',
  ): void {
    this.memory.updateUserPreference(partial, reason);
    // Immediately synchronize explicit colour override with Settings → Appearance choice!
    const pref = this.memory.getUserPreference();
    if (pref.colorProfile === 'violet_blue') {
      this.explicitColourOverride = null;
    } else {
      const resolved = resolveColourProfilePalette(
        pref.colorProfile,
        pref.primaryColor,
        pref.secondaryColor,
      );
      this.explicitColourOverride = {
        primaryHex: resolved.primaryColor,
        secondaryHex: resolved.secondaryColor,
        label: resolved.profile.label,
        blendWeight: 1.0,
        expiresAt: null,
      };
    }
  }

  public resetToOriginalForm(persist = true, nowMs = Date.now()): void {
    this.explicitColourOverride = null;
    this.emotionFusion.resetToResting(nowMs);
    this.memory.resetToOriginalForm(persist, nowMs);
  }

  public step(dtSec: number, inputs: IdentityStepInputs): IdentityStepOutput {
    const dt = Math.min(0.1, Math.max(0.001, dtSec));
    const nowMs = inputs.nowMs ?? Date.now();

    this.memory.pruneExpired(nowMs);
    if (this.explicitColourOverride?.expiresAt && nowMs >= this.explicitColourOverride.expiresAt) {
      this.explicitColourOverride = null;
    }
    const activeEntry = this.memory.getCurrent();

    // Sync explicit emotion slider / manual legacy emotion changes into Navarasa fusion
    const emSig = inputs.emotions.map((e) => `${e.id}:${e.weight.toFixed(2)}`).join(',');
    if (
      inputs.emotionAnimationEnabled &&
      emSig &&
      emSig !== this.lastEmotionSignature &&
      this.lastEmotionSignature !== ''
    ) {
      const mapped = mapLegacyWeightsToNavarasa(inputs.emotions);
      // Respect manual emotion overrides unless a developer Navarasa override is pinned
      if (!this.explicitColourOverride || inputs.emotionColorOverride) {
        this.emotionFusion.applyTargetVector(mapped, {
          source: 'user',
          context: `Emotion: ${inputs.emotions[0]?.id ?? 'calmness'}`,
          holdMs: 30_000,
          persistent: false,
          nowMs,
        });
      }
    }
    this.lastEmotionSignature = emSig;

    // Step 4-layer Navarasa emotion engine
    const fourLayer = this.emotionFusion.step(dt, inputs.emotionIntensity, nowMs);
    this.lastFourLayer = fourLayer;

    // Compose OKLCH Colour Alchemy (1, 2, 3, 4+ active Rasas + optional resting identity / explicit override)
    const restingBase = inputs.restingColorHex
      ? {
          ...DEFAULT_VISION_RESTING_PALETTE,
          primary: inputs.restingColorHex,
        }
      : DEFAULT_VISION_RESTING_PALETTE;

    const restBlend =
      this.emotionFusion.isRestingIdentityActive() && !this.explicitColourOverride ? 0.78 : 0.0;

    const targetAlchemy = this.colourAlchemy.compose(fourLayer.internalState.vector, {
      rasaPaletteOverrides: inputs.rasaPaletteOverrides,
      explicitOverride: this.explicitColourOverride
        ? {
            primaryHex: this.explicitColourOverride.primaryHex,
            secondaryHex: this.explicitColourOverride.secondaryHex,
            accentHex: this.explicitColourOverride.accentHex,
            label: this.explicitColourOverride.label,
            blendWeight: this.explicitColourOverride.blendWeight ?? 1.0,
          }
        : null,
      restingBase,
      restingBlend: restBlend,
      colourIntensity: inputs.colourIntensity ?? 1.08,
      brightness: inputs.appearanceBrightness,
      transitionSpeed: 2.6,
    });

    // Single-stage OKLCH transition (NO double-damping!)
    const liveAlchemy = this.colourTransition.step(targetAlchemy, dt);
    this.lastAlchemy = liveAlchemy;

    const target = computeTargetPhysicalExpression({
      activeEntry,
      emotions: inputs.emotions,
      emotionAnimationEnabled: inputs.emotionAnimationEnabled,
      emotionIntensity: inputs.emotionIntensity,
      emotionColorOverride: inputs.emotionColorOverride,
      colorBlending: inputs.colorBlending,
      customEmotionOverrides: inputs.customEmotionOverrides,
      operationalState: inputs.operationalState,
      voiceSessionState: inputs.voiceSessionState,
      explicitCognitiveActivity: inputs.explicitCognitiveActivity,
      appearanceBrightness: inputs.appearanceBrightness,
      appearanceGlow: inputs.appearanceGlow,
      appearanceWaveIntensity: inputs.appearanceWaveIntensity,
      audioAnimation: inputs.audioAnimation,
    });

    const audioResp = this.audio.step(inputs.audioFrame, inputs.audioAnimation, dt);
    const shapeStep = this.shapes.step(target.shapeWeights, dt, target.transitionDuration);

    const rate = Math.max(1.2, Math.min(7.5, 4.2 / Math.max(0.35, target.transitionDuration)));
    this.curDistribution = damp(this.curDistribution, target.particleDistribution, rate, dt);
    this.curDensity = damp(this.curDensity, target.particleDensity, rate, dt);
    this.curOrbitalCfg = damp(this.curOrbitalCfg, target.orbitalConfig, rate, dt);
    this.curOrbitalSpeed = damp(
      this.curOrbitalSpeed,
      fourLayer.physicalExpression.orbitalSpeed * (1 + audioResp.orbitalDrive * 0.48),
      rate + 1.2,
      dt,
    );
    this.curWaveStructure = damp(this.curWaveStructure, target.waveStructure, rate, dt);
    this.curWaveIntensity = damp(
      this.curWaveIntensity,
      fourLayer.physicalExpression.waveIntensity *
        inputs.appearanceWaveIntensity *
        (1 + audioResp.waveEnergy * 0.65),
      rate + 1.4,
      dt,
    );
    this.curWaveSpeed = damp(
      this.curWaveSpeed,
      fourLayer.physicalExpression.waveSpeed * (1 + audioResp.orbitalDrive * 0.3),
      rate,
      dt,
    );
    this.curBrightness = damp(
      this.curBrightness,
      Math.min(1.85, liveAlchemy.brightness + audioResp.brightnessBoost),
      rate + 1.5,
      dt,
    );
    this.curGlow = damp(
      this.curGlow,
      Math.min(1.9, fourLayer.physicalExpression.glow * inputs.appearanceGlow + audioResp.glowBoost),
      rate + 1.2,
      dt,
    );
    this.curVelocity = damp(
      this.curVelocity,
      target.particleVelocity * (1 + audioResp.orbitalDrive * 0.42),
      rate + 1.0,
      dt,
    );
    this.curDispersion = damp(this.curDispersion, target.dispersion, rate * 0.85, dt);
    this.curReconstruction = damp(this.curReconstruction, target.reconstruction, rate, dt);
    this.curMovement = damp(
      this.curMovement,
      fourLayer.physicalExpression.energyLevel * (1 + audioResp.overallIntensity * 0.32),
      rate,
      dt,
    );
    this.curStability = damp(this.curStability, fourLayer.physicalExpression.stability, rate, dt);
    this.curInwardPull = damp(this.curInwardPull, target.inwardPull, 4.5, dt);

    // Mirror live OKLCH alchemy into legacy SpherePalette fields for UI consistency
    this.currentPalette = {
      mainParticles: liveAlchemy.dominantHex,
      particleCores: liveAlchemy.coreHex,
      particleGlow: liveAlchemy.deepHex,
      orbitalTrails: liveAlchemy.orbitalHex,
      energyWaves: liveAlchemy.waveHex,
      disintegration: liveAlchemy.disintegrationHex,
      reconstruction: liveAlchemy.accentHex,
    };

    const transitioning = shapeStep.distance > 0.04 || this.colourTransition.isTransitioning();
    const transitionProgress = Math.max(0, Math.min(1, 1 - shapeStep.distance / 2));

    this.lastOpState = inputs.operationalState;
    this.lastVoiceState = inputs.voiceSessionState ?? 'idle';
    this.lastCognitive = resolveCognitiveActivity(
      inputs.operationalState,
      inputs.voiceSessionState ?? 'idle',
      inputs.explicitCognitiveActivity,
    );

    const primaryLegacyEmotion = projectNavarasaToLegacyEmotion(fourLayer.internalState.vector);
    const state: PhysicalExpressionState = {
      activeShape: shapeStep.activeShape,
      shapeWeights: shapeStep.weights,
      colorProfile:
        activeEntry.colorProfile !== 'custom' && activeEntry.colorProfile !== 'violet_blue'
          ? activeEntry.colorProfile
          : this.explicitColourOverride
            ? 'custom'
            : target.colorProfile,
      primaryColor: liveAlchemy.dominantHex,
      secondaryColor: liveAlchemy.secondaryHex,
      palette: { ...this.currentPalette },
      particleDistribution: this.curDistribution,
      particleDensity: this.curDensity,
      orbitalConfig: this.curOrbitalCfg,
      orbitalSpeed: this.curOrbitalSpeed,
      waveStructure: this.curWaveStructure,
      waveIntensity: this.curWaveIntensity,
      waveSpeed: this.curWaveSpeed,
      brightness: this.curBrightness,
      glowIntensity: this.curGlow,
      particleVelocity: this.curVelocity,
      dispersion: this.curDispersion,
      reconstruction: this.curReconstruction,
      movementIntensity: this.curMovement,
      physicalStability: this.curStability,
      primaryEmotion: primaryLegacyEmotion,
      secondaryEmotion: target.secondaryEmotion,
      emotionWeights: target.emotionWeights,
      cognitiveActivity: this.lastCognitive,
      reason: activeEntry.reason,
      source: activeEntry.source,
      transitioning,
      transitionProgress,
      temporary: activeEntry.temporary,
      expiresAt: activeEntry.expiresAt,
    };

    this.lastState = state;

    return {
      state,
      audio: audioResp,
      encodedShapeWeights: this.shapes.getEncodedUniforms(),
      inwardPull: this.curInwardPull,
      pulseRate: target.pulseRate,
      fourLayer,
      alchemy: liveAlchemy,
      restingIdentityActive: this.emotionFusion.isRestingIdentityActive() && !this.explicitColourOverride,
    };
  }

  public getFourLayerState(): FourLayerEmotionState {
    return this.lastFourLayer;
  }

  public getNavarasaState(): NavarasaState {
    return this.lastFourLayer.internalState;
  }

  public getColourAlchemy(): ColourAlchemyResult {
    return this.lastAlchemy;
  }

  public getPhysicalSnapshot(params: {
    morphShape: MorphShapeId;
    morphLabel: string;
    morphAmount: number;
    listening?: boolean;
    speaking?: boolean;
    diagnostics?: Partial<SphereDiagnosticsData>;
  }): SpherePhysicalSnapshot {
    const cur = this.memory.getCurrent();
    return this.contextBridge.buildSnapshot({
      fourLayer: this.lastFourLayer,
      alchemy: this.lastAlchemy,
      morphShape: params.morphShape,
      morphLabel: params.morphLabel,
      morphAmount: params.morphAmount,
      atomicForm: this.lastState.activeShape,
      colorProfile: this.lastState.colorProfile,
      restingIdentityActive:
        this.emotionFusion.isRestingIdentityActive() && !this.explicitColourOverride,
      lastChangeReason: cur.reason,
      lastChangeSource: cur.source,
      listening: Boolean(params.listening),
      speaking: Boolean(params.speaking),
      diagnostics: params.diagnostics,
    });
  }

  public buildNavarasaIdentityPrompt(params: {
    morphShape: MorphShapeId;
    morphLabel: string;
    morphAmount: number;
    listening?: boolean;
    speaking?: boolean;
    diagnostics?: Partial<SphereDiagnosticsData>;
  }): string {
    return this.contextBridge.buildIdentitySystemPrompt(this.getPhysicalSnapshot(params));
  }

  public getCurrentState(): PhysicalExpressionState {
    return this.lastState;
  }

  public getSelfAwarenessContext(): VisionIdentityContext {
    const cur = this.memory.getCurrent();
    const lastHist = this.memory.getHistory()[0];
    const shapeSpec = PHYSICAL_SHAPES[this.lastState.activeShape] ?? PHYSICAL_SHAPES.atomic_core;
    const colProfile = COLOUR_PROFILES[this.lastState.colorProfile] ?? COLOUR_PROFILES.violet_blue;

    return {
      currentShape: this.lastState.activeShape,
      currentShapeLabel: shapeSpec.label,
      primaryColor: this.lastAlchemy.dominantHex,
      secondaryColor: this.lastAlchemy.secondaryHex,
      colorProfile: this.lastState.colorProfile,
      colorProfileLabel: this.lastAlchemy.fusionLabel || colProfile.label,
      primaryEmotion: this.lastState.primaryEmotion,
      secondaryEmotion: this.lastState.secondaryEmotion,
      cognitiveActivity: this.lastCognitive,
      operationalState: this.lastOpState,
      voiceSessionState: this.lastVoiceState,
      transitioning: this.lastState.transitioning,
      temporary: cur.temporary,
      lastChangeReason: cur.reason,
      lastChangeSource: cur.source,
      lastChangeAt: lastHist?.timestamp ?? null,
      brightness: Number(this.lastState.brightness.toFixed(2)),
      energyLevel: Number(this.lastState.movementIntensity.toFixed(2)),
      dispersion: Number(this.lastState.dispersion.toFixed(2)),
      supportedShapes: [...PHYSICAL_SHAPE_IDS],
      supportedColorProfiles: [...COLOUR_PROFILE_IDS],
    };
  }

  public buildIdentitySystemPrompt(
    _ctx?: VisionIdentityContext,
    morphContext?: { shapeId: string; label: string },
  ): string {
    return this.buildNavarasaIdentityPrompt({
      morphShape: (morphContext?.shapeId as MorphShapeId) ?? 'atomic_sphere',
      morphLabel: morphContext?.label ?? 'Atomic Sphere',
      morphAmount: morphContext && morphContext.shapeId !== 'atomic_sphere' ? 1 : 0,
    });
  }

  public getSnapshot(): PhysicalMemorySnapshot {
    return this.memory.getSnapshot();
  }

  public restoreSnapshot(snapshot: Partial<PhysicalMemorySnapshot> | null | undefined): void {
    this.memory.restoreSnapshot(snapshot);
  }
}

export { mapLegacyEmotionToNavarasa };

