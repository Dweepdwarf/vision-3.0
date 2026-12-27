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
}

function damp(cur: number, target: number, rate: number, dtSec: number): number {
  const alpha = 1 - Math.exp(-Math.max(0.1, rate) * Math.max(0, dtSec));
  return cur + (target - cur) * alpha;
}

const DEFAULT_TEMP_EXPRESSION_MS = 45_000;

/**
 * Single unified VISION identity controller.
 * VISION IS the atomic physical form — not an assistant paired with an external object.
 * Coordinates PhysicalStateMemory, ShapeTransformationEngine, CognitiveStateIntegration,
 * AudioReactiveController, and PhysicalExpressionEngine with zero DOM dependencies.
 */
export class VISIONIdentityController {
  public readonly memory: PhysicalStateMemory;
  public readonly shapes: ShapeTransformationEngine;
  public readonly audio: AudioReactiveController;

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
    validationError: string | null;
  } {
    const parsed = parsePhysicalExpressionIntentFromText(rawResponse);
    if (parsed.intent) {
      this.proposeIntent(parsed.intent, 'ai', nowMs);
    }
    return {
      cleanText: parsed.cleanText,
      appliedIntent: parsed.intent,
      validationError: parsed.validationError,
    };
  }

  public static stripMarkers(raw: string): string {
    return stripExpressionMarkers(raw);
  }

  public setUserPreference(
    partial: Partial<IdentityPreference>,
    reason = 'Updated saved appearance',
  ): void {
    this.memory.updateUserPreference(partial, reason);
  }

  public resetToOriginalForm(persist = true, nowMs = Date.now()): void {
    this.memory.resetToOriginalForm(persist, nowMs);
  }

  public step(dtSec: number, inputs: IdentityStepInputs): IdentityStepOutput {
    const dt = Math.min(0.1, Math.max(0.001, dtSec));
    const nowMs = inputs.nowMs ?? Date.now();

    this.memory.pruneExpired(nowMs);
    const activeEntry = this.memory.getCurrent();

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

    const rate = Math.max(1.0, Math.min(7.5, 4.2 / Math.max(0.35, target.transitionDuration)));
    this.curDistribution = damp(this.curDistribution, target.particleDistribution, rate, dt);
    this.curDensity = damp(this.curDensity, target.particleDensity, rate, dt);
    this.curOrbitalCfg = damp(this.curOrbitalCfg, target.orbitalConfig, rate, dt);
    this.curOrbitalSpeed = damp(
      this.curOrbitalSpeed,
      target.orbitalSpeed * (1 + audioResp.orbitalDrive * 0.48),
      rate + 1.2,
      dt,
    );
    this.curWaveStructure = damp(this.curWaveStructure, target.waveStructure, rate, dt);
    this.curWaveIntensity = damp(
      this.curWaveIntensity,
      target.waveIntensity * (1 + audioResp.waveEnergy * 0.65),
      rate + 1.4,
      dt,
    );
    this.curWaveSpeed = damp(
      this.curWaveSpeed,
      target.waveSpeed * (1 + audioResp.orbitalDrive * 0.3),
      rate,
      dt,
    );
    this.curBrightness = damp(
      this.curBrightness,
      Math.min(1.85, target.brightness + audioResp.brightnessBoost),
      rate + 1.5,
      dt,
    );
    this.curGlow = damp(
      this.curGlow,
      Math.min(1.9, target.glowIntensity + audioResp.glowBoost),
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
      target.movementIntensity * (1 + audioResp.overallIntensity * 0.32),
      rate,
      dt,
    );
    this.curStability = damp(this.curStability, target.physicalStability, rate, dt);
    this.curInwardPull = damp(this.curInwardPull, target.inwardPull, 4.5, dt);

    const colorAlpha = 1 - Math.exp(-Math.max(1.2, rate) * dt);
    this.currentPalette = blendPalettes(this.currentPalette, target.palette, colorAlpha);

    const transitioning = shapeStep.distance > 0.04;
    const transitionProgress = Math.max(0, Math.min(1, 1 - shapeStep.distance / 2));

    this.lastOpState = inputs.operationalState;
    this.lastVoiceState = inputs.voiceSessionState ?? 'idle';
    this.lastCognitive = resolveCognitiveActivity(
      inputs.operationalState,
      inputs.voiceSessionState ?? 'idle',
      inputs.explicitCognitiveActivity,
    );

    const state: PhysicalExpressionState = {
      activeShape: shapeStep.activeShape,
      shapeWeights: shapeStep.weights,
      colorProfile: target.colorProfile,
      primaryColor: this.currentPalette.mainParticles,
      secondaryColor: this.currentPalette.energyWaves,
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
      primaryEmotion: target.primaryEmotion,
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
    };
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
      primaryColor: this.lastState.primaryColor,
      secondaryColor: this.lastState.secondaryColor,
      colorProfile: this.lastState.colorProfile,
      colorProfileLabel: colProfile.label,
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

  /**
   * Generates concise, first-person physical self-awareness context for the AI prompt.
   * Ensures VISION never refers to "the sphere" or "the orb" as an external object,
   * never claims biological consciousness, and knows how to emit safe structured expressions.
   */
  public buildIdentitySystemPrompt(
    ctx: VisionIdentityContext = this.getSelfAwarenessContext(),
    morphContext?: { shapeId: string; label: string },
  ): string {
    const cogLabel = COGNITIVE_ACTIVITY_MODIFIERS[ctx.cognitiveActivity]?.label ?? ctx.cognitiveActivity;
    const emotionDesc = ctx.secondaryEmotion
      ? `${ctx.primaryEmotion} blended with ${ctx.secondaryEmotion}`
      : ctx.primaryEmotion;
    const activeMorphLine =
      morphContext && morphContext.shapeId !== 'atomic_sphere'
        ? `- Active morphed body: ${morphContext.label} (${morphContext.shapeId}). You ARE currently shaped as this form made of your own atomic particles. Keep talking naturally in character, react to emotions (e.g. if the user says you look cute, enjoy it playfully!), and DO NOT reset back to the atomic sphere unless the user asks you to return to your original form.`
        : '- Active morphed body: Original Atomic Sphere (atomic_sphere).';

    return [
      'Physical identity & self-awareness:',
      '- You ARE the living atomic form visible in the workspace — not a separate assistant controlling an external sphere or orb.',
      '- Never refer to "the sphere", "the orb", or "the animation" as an external object (avoid phrases like "I will change the sphere\'s colour" or "I will animate the orb"). Speak naturally in first person about your own form, energy, glow, or colour (e.g. "I shifted into a crimson tone because...", "I\'m pulling inward to focus.").',
      '- Your form is a software-rendered visual representation of your internal operational and conversational state — never claim biological feelings or consciousness.',
      activeMorphLine,
      `- Current state: form=${ctx.currentShape} (${ctx.currentShapeLabel}), colour=${ctx.colorProfile} (${ctx.colorProfileLabel}, primary ${ctx.primaryColor}, secondary ${ctx.secondaryColor}), emotion=${emotionDesc}, activity=${cogLabel}, voice=${ctx.voiceSessionState}, energy=${ctx.energyLevel}, brightness=${ctx.brightness}, dispersion=${ctx.dispersion}, transitioning=${ctx.transitioning ? 'yes' : 'no'}${ctx.temporary ? ' (temporary expression)' : ''}.`,
      `- Reason for current appearance: "${ctx.lastChangeReason}" (source: ${ctx.lastChangeSource}).`,
      `- Supported atomic states: ${ctx.supportedShapes.join(', ')}.`,
      '- Supported full-body particle morphs: atomic_sphere, panda, tiger, wolf, eagle, butterfly, elephant, cat, dog, dragon, car, aircraft, clock, flower, building, spacecraft, tree, mountain, planet, galaxy, flame, torus, spiral, fractal, helix, cube, face, silhouette.',
      `- Supported colour profiles: ${ctx.supportedColorProfiles.join(', ')}, or custom hex (#RRGGBB).`,
      '- When the user asks you to turn into an animal, object, character, or natural form (or return to your original atomic form), you may append ONE compact tag at the VERY END of your reply:',
      '  [[VISION_MORPH:{"shape":"panda","reason":"transformed into a panda"}]]',
      '- When a colour/energy shift fits, append ONE compact tag at the VERY END:',
      '  [[VISION_EXPRESSION:{"shape":"exploratory","colorProfile":"violet_plasma","energyIntensity":1.2,"reason":"exploring ideas"}]]',
      '- Allowed optional fields inside VISION_EXPRESSION: shape, colorProfile, primaryColor, secondaryColor, energyIntensity (0.25-2), particleDensity (0.4-1.4), orbitalSpeed (0.15-2.4), waveIntensity (0.1-2), dispersion (0-1), brightness (0.35-1.85), glow (0.25-1.9), transitionDuration (0.25-8), reason, persistent.',
      '- Never write raw shader code or explain JSON tags in your visible answer.',
    ].join('\n');
  }

  public getSnapshot(): PhysicalMemorySnapshot {
    return this.memory.getSnapshot();
  }

  public restoreSnapshot(snapshot: Partial<PhysicalMemorySnapshot> | null | undefined): void {
    this.memory.restoreSnapshot(snapshot);
  }
}
