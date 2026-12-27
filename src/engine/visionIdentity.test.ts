import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COLOUR_EXPRESSION_EIGHT,
  COLOUR_PROFILES,
  buildCustomExpressionPalette,
  resolveColourProfilePalette,
} from './colorEngine';
import {
  EMOTION_IDS,
  EMOTION_PHYSICAL_MODIFIERS,
  blendEmotionPhysicalProfiles,
} from './emotionEngine';
import {
  PHYSICAL_SHAPES,
  PHYSICAL_SHAPE_IDS,
  ShapeTransformationEngine,
  createShapeWeights,
  encodeShapeWeightVectors,
} from './ShapeTransformationEngine';
import { AudioReactiveController } from './AudioReactiveController';
import {
  parsePhysicalExpressionIntentFromText,
  stripExpressionMarkers,
  validatePhysicalExpressionIntent,
} from './PhysicalExpressionEngine';
import {
  DEFAULT_PHYSICAL_PREFERENCE,
  PhysicalStateMemory,
} from './PhysicalStateMemory';
import { VISIONIdentityController } from './VISIONIdentityController';
import { prepareTextForSpeech } from '../utils/voiceCommands';

test('all 8 physical shapes exist and encode normalized GPU weight vectors', () => {
  assert.equal(PHYSICAL_SHAPE_IDS.length, 8);
  for (const id of PHYSICAL_SHAPE_IDS) {
    const spec = PHYSICAL_SHAPES[id];
    assert.ok(spec && spec.label.length > 0);
    const weights = createShapeWeights(id);
    const encoded = encodeShapeWeightVectors(weights);
    const sum =
      encoded.w0.reduce((a, b) => a + b, 0) + encoded.w1.reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - 1) < 1e-6, `Expected weights sum 1 for ${id}, got ${sum}`);
  }
  assert.ok(PHYSICAL_SHAPES.expanded.particleDistribution > PHYSICAL_SHAPES.atomic_core.particleDistribution);
  assert.ok(PHYSICAL_SHAPES.condensed.particleDistribution < PHYSICAL_SHAPES.atomic_core.particleDistribution);
  assert.ok(PHYSICAL_SHAPES.vortex.orbitalSpeed > PHYSICAL_SHAPES.atomic_core.orbitalSpeed);
  assert.ok(PHYSICAL_SHAPES.dispersed.dispersion > 0.25);
});

test('ShapeTransformationEngine interpolates smoothly without snapping', () => {
  const engine = new ShapeTransformationEngine('atomic_core');
  const target = createShapeWeights('vortex');

  const step1 = engine.step(target, 0.05, 1.5);
  assert.ok(step1.weights.atomic_core > 0.5 && step1.weights.vortex > 0.01);
  assert.ok(step1.distance > 0.5);

  let latest = step1;
  for (let i = 0; i < 60; i++) {
    latest = engine.step(target, 0.05, 1.5);
  }
  assert.equal(latest.activeShape, 'vortex');
  assert.ok(latest.weights.vortex > 0.95);
});

test('all 8 colour expression profiles and custom layered palettes are coherent', () => {
  assert.equal(COLOUR_EXPRESSION_EIGHT.length, 8);
  const expectedIds = [
    'purple',
    'blue',
    'cyan',
    'crimson',
    'amber',
    'emerald',
    'ice_white',
    'violet_plasma',
  ];
  for (const id of expectedIds) {
    assert.ok(id in COLOUR_PROFILES, `Missing colour profile ${id}`);
    const resolved = resolveColourProfilePalette(id as keyof typeof COLOUR_PROFILES);
    assert.match(resolved.palette.mainParticles, /^#[0-9a-f]{6}$/i);
    assert.match(resolved.palette.particleCores, /^#[0-9a-f]{6}$/i);
    assert.match(resolved.palette.particleGlow, /^#[0-9a-f]{6}$/i);
    assert.match(resolved.palette.energyWaves, /^#[0-9a-f]{6}$/i);
    assert.match(resolved.palette.disintegration, /^#[0-9a-f]{6}$/i);
    assert.match(resolved.palette.reconstruction, /^#[0-9a-f]{6}$/i);
  }

  // Default VISION identity remains blue/violet
  assert.equal(DEFAULT_PHYSICAL_PREFERENCE.colorProfile, 'violet_blue');
  assert.equal(DEFAULT_PHYSICAL_PREFERENCE.shape, 'atomic_core');

  const custom = buildCustomExpressionPalette('#ff3366', '#22d3ee');
  assert.equal(custom.mainParticles, '#ff3366');
  assert.equal(custom.energyWaves, '#22d3ee');
  assert.notEqual(custom.particleCores, custom.mainParticles);
  assert.notEqual(custom.particleGlow, custom.mainParticles);
});

test('all 22 emotions have physical modifiers and blend coherently', () => {
  assert.equal(EMOTION_IDS.length, 22);
  for (const id of EMOTION_IDS) {
    const mod = EMOTION_PHYSICAL_MODIFIERS[id];
    assert.ok(mod, `Missing physical modifier for ${id}`);
    assert.ok(PHYSICAL_SHAPE_IDS.includes(mod.shape));
    assert.ok(mod.physicalStability >= 0.1 && mod.physicalStability <= 1.0);
  }

  const pairs: Array<[typeof EMOTION_IDS[number], typeof EMOTION_IDS[number]]> = [
    ['curiosity', 'analytical'],
    ['excitement', 'confidence'],
    ['calmness', 'empathy'],
    ['focus', 'determination'],
    ['playfulness', 'excitement'],
  ];
  for (const [a, b] of pairs) {
    const blended = blendEmotionPhysicalProfiles([
      { id: a, weight: 0.6 },
      { id: b, weight: 0.4 },
    ]);
    assert.equal(blended.primaryEmotion, a);
    assert.equal(blended.secondaryEmotion, b);
    assert.match(blended.primaryColor, /^#[0-9a-f]{6}$/i);
    const totalW = blended.weights.reduce((acc, w) => acc + w.weight, 0);
    assert.ok(Math.abs(totalW - 1) < 1e-6);
  }
});

test('PhysicalExpressionIntent validates, clamps bounds, and rejects unsafe fields', () => {
  const valid = validatePhysicalExpressionIntent({
    shape: 'exploratory',
    colorProfile: 'violet_plasma',
    energyIntensity: 9.5, // should clamp to 2.0
    brightness: 0.01, // should clamp to 0.35
    dispersion: 1.5, // should clamp to 1.0
    reason: 'Exploring possibilities',
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.intent.shape, 'exploratory');
    assert.equal(valid.intent.energyIntensity, 2.0);
    assert.equal(valid.intent.brightness, 0.35);
    assert.equal(valid.intent.dispersion, 1.0);
  }

  const badShape = validatePhysicalExpressionIntent({ shape: 'black_hole' });
  assert.equal(badShape.ok, false);

  const badHex = validatePhysicalExpressionIntent({ primaryColor: 'javascript:alert(1)' });
  assert.equal(badHex.ok, false);

  const injectedField = validatePhysicalExpressionIntent({
    shape: 'vortex',
    glslCode: 'void main() {}',
  });
  assert.equal(injectedField.ok, false);
});

test('expression markers are extracted cleanly and stripped from display, streaming, and TTS', () => {
  const raw =
    'I shifted to a crimson tone because we are diving into an intense problem. [[VISION_EXPRESSION:{"shape":"condensed","colorProfile":"crimson","reason":"intense focus"}]]';
  const parsed = parsePhysicalExpressionIntentFromText(raw);
  assert.equal(
    parsed.cleanText,
    'I shifted to a crimson tone because we are diving into an intense problem.',
  );
  assert.ok(parsed.intent);
  assert.equal(parsed.intent?.shape, 'condensed');
  assert.equal(parsed.intent?.colorProfile, 'crimson');

  // Partial streaming marker must never leak
  const partial = 'I am calming down now. [[VISION_EXPRESSION:{"shape":"atom';
  assert.equal(stripExpressionMarkers(partial), 'I am calming down now.');

  // Speech sanitizer strips markers as defense-in-depth
  assert.equal(
    prepareTextForSpeech(raw),
    'I shifted to a crimson tone because we are diving into an intense problem.',
  );
});

test('AudioReactiveController uses real frequency bands with zero randomness and respects source toggles', () => {
  const ctrl = new AudioReactiveController();
  const baseFrame = {
    rms: 0.45,
    peak: 0.8,
    low: 0.7,
    mid: 0.5,
    high: 0.35,
    intensity: 0.55,
    voiceActive: true,
    speechOnset: true,
    silenceMs: 0,
    source: 'mic' as const,
  };

  const outMicOn = ctrl.step(
    baseFrame,
    {
      enabled: true,
      micReactive: true,
      speakerReactive: true,
      sensitivity: 1.0,
      particleIntensity: 1.0,
      waveIntensity: 1.0,
      frequencyBandIntensity: 1.0,
      idleIntensity: 1.0,
    },
    0.05,
  );
  assert.equal(outMicOn.active, true);
  assert.ok(outMicOn.coreExpansion > 0);
  assert.ok(outMicOn.orbitalDrive > 0);
  assert.ok(outMicOn.speechPulse > 0);

  // Disabled mic reactivity yields zero target energy
  ctrl.reset();
  const outMicOff = ctrl.step(
    baseFrame,
    {
      enabled: true,
      micReactive: false,
      speakerReactive: true,
      sensitivity: 1.0,
      particleIntensity: 1.0,
      waveIntensity: 1.0,
      frequencyBandIntensity: 1.0,
      idleIntensity: 1.0,
    },
    0.05,
  );
  assert.equal(outMicOff.overallIntensity, 0);
  assert.equal(outMicOff.coreExpansion, 0);
  assert.equal(outMicOff.active, false);
});

test('PhysicalStateMemory preserves user preference across temporary expressions and snapshots', () => {
  const mem = new PhysicalStateMemory({
    shape: 'expanded',
    colorProfile: 'cyan',
    primaryColor: '#06b6d4',
    secondaryColor: '#3b82f6',
  });

  // Apply temporary expression
  mem.applyExpression(
    {
      shape: 'vortex',
      colorProfile: 'crimson',
      primaryColor: '#ef4444',
      secondaryColor: '#f97316',
      transitionDuration: 1.2,
      reason: 'High urgency',
      source: 'ai',
      temporary: true,
      expiresAt: 1000,
      startedAt: 500,
    },
    false,
  );
  assert.equal(mem.getCurrent().shape, 'vortex');
  assert.equal(mem.getUserPreference().shape, 'expanded');

  // After expiry, gracefully restores baseline preference
  const expired = mem.pruneExpired(1500);
  assert.equal(expired, true);
  assert.equal(mem.getCurrent().shape, 'expanded');
  assert.equal(mem.getCurrent().colorProfile, 'cyan');

  // Snapshot & restore round-trip
  const snap = mem.getSnapshot();
  const mem2 = new PhysicalStateMemory();
  mem2.restoreSnapshot(snap);
  assert.equal(mem2.getUserPreference().shape, 'expanded');
  assert.equal(mem2.getUserPreference().colorProfile, 'cyan');

  // History capped cleanly
  for (let i = 0; i < 40; i++) {
    mem.applyExpression(
      {
        shape: i % 2 === 0 ? 'radiant' : 'condensed',
        colorProfile: 'purple',
        primaryColor: '#8b5cf6',
        secondaryColor: '#6366f1',
        transitionDuration: 1.0,
        reason: `step-${i}`,
        source: 'user',
        temporary: false,
        expiresAt: null,
        startedAt: 2000 + i,
      },
      false,
    );
  }
  assert.ok(mem.getHistory().length <= 24);
});

test('VISIONIdentityController unifies voice state, AI expressions, and self-awareness prompt', () => {
  const ctrl = new VISIONIdentityController();
  const listenStep = ctrl.step(0.1, {
    emotions: [{ id: 'calmness', weight: 1 }],
    emotionAnimationEnabled: true,
    emotionIntensity: 1.0,
    emotionColorOverride: true,
    colorBlending: 0.7,
    operationalState: 'listening',
    voiceSessionState: 'listening',
    appearanceBrightness: 1.1,
    appearanceGlow: 1.1,
    appearanceWaveIntensity: 1.0,
  });
  assert.ok(listenStep.inwardPull > 0);
  assert.equal(listenStep.state.cognitiveActivity, 'listening');

  const interruptStep = ctrl.step(0.1, {
    emotions: [{ id: 'focus', weight: 1 }],
    emotionAnimationEnabled: true,
    emotionIntensity: 1.0,
    emotionColorOverride: true,
    colorBlending: 0.7,
    operationalState: 'idle',
    voiceSessionState: 'interrupted',
    appearanceBrightness: 1.1,
    appearanceGlow: 1.1,
    appearanceWaveIntensity: 1.0,
  });
  assert.equal(interruptStep.state.cognitiveActivity, 'recovering');

  // Apply AI response proposing crimson vortex
  const res = ctrl.applyAIResponseText(
    'I shifted my form into a focused vortex. [[VISION_EXPRESSION:{"shape":"vortex","colorProfile":"crimson","reason":"deep focus"}]]',
  );
  assert.equal(res.cleanText, 'I shifted my form into a focused vortex.');
  assert.equal(res.appliedIntent?.shape, 'vortex');

  for (let i = 0; i < 40; i++) {
    ctrl.step(0.08, {
      emotions: [{ id: 'determination', weight: 1 }],
      emotionAnimationEnabled: true,
      emotionIntensity: 0.8,
      emotionColorOverride: true,
      colorBlending: 0.7,
      operationalState: 'idle',
      voiceSessionState: 'idle',
      appearanceBrightness: 1.1,
      appearanceGlow: 1.1,
      appearanceWaveIntensity: 1.0,
    });
  }

  const ctx = ctrl.getSelfAwarenessContext();
  assert.equal(ctx.currentShape, 'vortex');
  assert.equal(ctx.colorProfile, 'crimson');

  const prompt = ctrl.buildIdentitySystemPrompt(ctx);
  assert.ok(prompt.includes('vortex'));
  assert.ok(prompt.includes('crimson'));
  assert.ok(prompt.includes('Never refer to "the sphere"'));
  assert.ok(prompt.includes('never claim biological feelings or consciousness'));

  // Reset to original form
  ctrl.resetToOriginalForm(true);
  assert.equal(ctrl.memory.getUserPreference().shape, 'atomic_core');
  assert.equal(ctrl.memory.getUserPreference().colorProfile, 'violet_blue');
});
