import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ColourAlchemyEngine,
  ColourDistributionEngine,
  EmotionFusionEngine,
  EmotionInferenceEngine,
  NAVARASA_IDS,
  PARTICLE_QUALITY_TIERS,
  ParticleUniverseEngine,
  SphereGPUResourceManager,
  SpherePerformanceBudgetController,
  buildParticleGroundBuffers,
  createEmptyNavarasaVector,
  describeHexColor,
  extractExpressionTags,
  fuseOklchWeighted,
  hexToOklch,
  lerpHexOklch,
  mapLegacyEmotionToNavarasa,
  oklchToHex,
  selectEmpatheticResponseRasas,
  validateExtendedPhysicalIntent,
} from './index';
import { VISIONIdentityController } from '../VISIONIdentityController';

test('OKLCH round-trip and anti-mud perceptual fusion preserve vivid saturation', () => {
  for (const hex of ['#ef4444', '#10b981', '#f59e0b', '#3b82f6', '#7c3aed', '#facc15']) {
    const round = oklchToHex(hexToOklch(hex));
    assert.match(round, /^#[0-9a-f]{6}$/i);
  }
  const mid = lerpHexOklch('#ef4444', '#3b82f6', 0.5);
  const midOklch = hexToOklch(mid);
  assert.ok(midOklch.c > 0.1, `Expected vibrant chroma on OKLCH midpoint, got ${midOklch.c}`);

  const tri = fuseOklchWeighted(
    [
      { color: hexToOklch('#facc15'), weight: 0.45 },
      { color: hexToOklch('#f59e0b'), weight: 0.35 },
      { color: hexToOklch('#f8fafc'), weight: 0.2 },
    ],
    1.0,
  );
  assert.ok(tri.l > 0.65 && tri.c >= 0.05);
  assert.ok(describeHexColor('#ef4444').includes('crimson') || describeHexColor('#ef4444').includes('red'));
});

test('all 9 Navarasa emotions map and compose distinct multi-stop palettes', () => {
  assert.equal(NAVARASA_IDS.length, 9);
  const alchemy = new ColourAlchemyEngine();
  const seen = new Set<string>();

  for (const id of NAVARASA_IDS) {
    const vec = createEmptyNavarasaVector();
    vec[id] = 0.95;
    const res = alchemy.compose(vec, { restingBlend: 0 });
    assert.equal(res.multiStops.length, 4);
    assert.ok(!seen.has(res.dominantHex), `Duplicate dominant colour for ${id}: ${res.dominantHex}`);
    seen.add(res.dominantHex);
  }

  // 3-Rasa fusion: Adbhuta + Vira + Hasya
  const mix = createEmptyNavarasaVector();
  mix.adbhuta = 0.78;
  mix.vira = 0.65;
  mix.hasya = 0.56;
  const fused = alchemy.compose(mix, { restingBlend: 0 });
  assert.ok(fused.fusionLabel.includes('Adbhuta'));
  assert.ok(fused.fusionLabel.includes('Vīra'));
  assert.ok(fused.fusionLabel.includes('Hāsya'));
  assert.ok(fused.iridescence > 0.4);
});

test('4-layer emotion separation: user sadness elicits compassionate calm, not distress', () => {
  const userSad = mapLegacyEmotionToNavarasa('sadness', 0.9);
  const posture = selectEmpatheticResponseRasas(userSad);
  assert.equal(posture.intention, 'compassionate_presence');
  assert.ok((posture.targetRasas.karuna ?? 0) > 0.3);
  assert.ok((posture.targetRasas.shanta ?? 0) > 0.3);

  const fusion = new EmotionFusionEngine();
  fusion.ingestUserEmotion({
    vector: userSad,
    legacyEmotion: 'sadness',
    confidence: 0.9,
    context: 'User feels sad',
    source: 'text',
  });
  const state = fusion.step(0.05, 1.0);
  assert.equal(state.userInterpretation.dominantRasa, 'karuna');
  assert.equal(state.responseIntention.id, 'compassionate_presence');
});

test('EmotionFusionEngine decay, persistence, and hysteresis prevent flicker', () => {
  const fusion = new EmotionFusionEngine();
  fusion.applyTargetVector({ raudra: 0.9 }, { source: 'user', context: 'Raudra test', holdMs: 500, nowMs: 1000 });
  let s = fusion.step(0.1, 1.0, 1050);
  for (let i = 0; i < 15; i++) s = fusion.step(0.1, 1.0, 1100 + i * 20);
  assert.equal(s.internalState.dominantRasa, 'raudra');

  // Step past hold window → decays gently toward resting identity
  for (let i = 0; i < 80; i++) s = fusion.step(0.1, 1.0, 3000 + i * 100);
  assert.ok(s.internalState.vector.raudra < 0.35);
});

test('EmotionInferenceEngine parses multi-Rasa, colour, energy, reset, and negation safely', () => {
  const inf = new EmotionInferenceEngine();

  const neg = inf.inferFromText('I am not angry at all');
  assert.ok(neg.vector.raudra < 0.25, `Negation should damp raudra, got ${neg.vector.raudra}`);

  const multi = inf.parsePhysicalCommand('Combine wonder, courage and joy');
  assert.equal(multi.matched, true);
  assert.ok(multi.explicitRasas?.adbhuta);
  assert.ok(multi.explicitRasas?.vira);
  assert.ok(multi.explicitRasas?.hasya);

  const crim = inf.parsePhysicalCommand('Change yourself to crimson');
  assert.equal(crim.matched, true);
  assert.equal(crim.explicitColorHex, '#ef4444');

  const query = inf.parsePhysicalCommand('Why are you blue today?');
  assert.equal(query.isSelfAppearanceQuery, true);

  const reset = inf.parsePhysicalCommand('Return to your original form');
  assert.equal(reset.resetIdentity, true);

  const energy = inf.parsePhysicalCommand('Become more energetic');
  assert.equal(energy.matched, true);
  assert.ok((energy.energyBoost ?? 0) > 0);
});

test('ColourDistributionEngine writes distinct normalized RGB bytes per palette', () => {
  const alchemy = new ColourAlchemyEngine();
  const univ = new ParticleUniverseEngine();
  const dist = new ColourDistributionEngine();

  const rest = alchemy.compose({ ...createEmptyNavarasaVector(), shanta: 0.4, adbhuta: 0.28, vira: 0.24 }, { restingBlend: 0.85 });
  const buf = univ.buildBuffers(2000, rest, false);
  assert.equal(buf.positions.length, 2000 * 3);
  assert.equal(buf.colorsRgb.length, 2000 * 3);
  assert.equal(buf.meta.length, 2000 * 4);

  const avgBefore = buf.colorsRgb.reduce((a, b, i) => (i % 3 === 0 ? a + b : a), 0) / 2000;

  const raudra = alchemy.compose({ ...createEmptyNavarasaVector(), raudra: 1.0 }, { restingBlend: 0 });
  const changed = dist.writeParticleColorsUint8({
    targetRgb: buf.colorsRgb,
    positions: buf.positions,
    seeds: buf.seeds,
    layers: buf.layers,
    count: 2000,
    alchemy: raudra,
    force: true,
  });
  assert.equal(changed, true);
  const avgRedAfter = buf.colorsRgb.reduce((a, b, i) => (i % 3 === 0 ? a + b : a), 0) / 2000;
  assert.ok(avgRedAfter > avgBefore + 40, `Expected red channel surge: before=${avgBefore}, after=${avgRedAfter}`);
});

test('SpherePerformanceBudgetController defines 50K to 1M tiers and honest software GL cap', () => {
  assert.equal(PARTICLE_QUALITY_TIERS.performance.targetParticles, 50_000);
  assert.equal(PARTICLE_QUALITY_TIERS.balanced.targetParticles, 100_000);
  assert.equal(PARTICLE_QUALITY_TIERS.medium.targetParticles, 250_000);
  assert.equal(PARTICLE_QUALITY_TIERS.high.targetParticles, 500_000);
  assert.equal(PARTICLE_QUALITY_TIERS.ultra.targetParticles, 1_000_000);

  const hw = new SpherePerformanceBudgetController('ultra', false);
  assert.equal(hw.getConfiguredTarget(), 1_000_000);
  assert.equal(hw.getAllocatableCount(false), 1_000_000);

  const sw = new SpherePerformanceBudgetController('ultra', true);
  assert.equal(sw.getConfiguredTarget(), 1_000_000);
  assert.equal(sw.getAllocatableCount(true), SpherePerformanceBudgetController.SOFTWARE_GL_MAX);

  const mem = new SphereGPUResourceManager(512 * 1024 * 1024);
  assert.equal(mem.canAllocate(36_000_000), true); // 1M compact morphable particles ≈ 36MB
  assert.equal(mem.canAllocate(900_000_000), false);
});

test('AIPhysicalContextBridge validates extended intents and strips JSON markers cleanly', () => {
  const ok = validateExtendedPhysicalIntent({
    emotionalState: { adbhuta: 0.8, vira: 0.6 },
    primaryColor: '#ef4444',
    reason: 'Wonder and courage',
  });
  assert.equal(ok.ok, true);

  const bad = validateExtendedPhysicalIntent({
    primaryColor: 'not-a-hex',
    energyIntensity: 99,
  });
  assert.equal(bad.ok, false);

  const extracted = extractExpressionTags(
    'I shifted into crimson wonder! [[VISION_EXPRESSION:{"emotionalState":{"raudra":0.9},"reason":"user asked"}]] [[VISION_MORPH:{"shape":"panda","reason":"panda mode"}]]',
  );
  assert.equal(extracted.cleanText, 'I shifted into crimson wonder!');
  assert.equal(extracted.expressions.length, 1);
  assert.equal(extracted.morphs.length, 1);
  assert.equal(extracted.morphs[0].shape, 'panda');
});

test('VISIONIdentityController builds honest live physical snapshot with Navarasa + telemetry', () => {
  const ctrl = new VISIONIdentityController();
  ctrl.applyNavarasaOverride({ adbhuta: 0.8, vira: 0.6, hasya: 0.5 }, 'Wonder fusion');
  ctrl.step(0.5, {
    emotions: [{ id: 'curiosity', weight: 1 }],
    emotionAnimationEnabled: true,
    emotionIntensity: 1.0,
    emotionColorOverride: true,
    colorBlending: 0.8,
    operationalState: 'idle',
    appearanceBrightness: 1.1,
    appearanceGlow: 1.1,
    appearanceWaveIntensity: 1.0,
  });
  const snap = ctrl.getPhysicalSnapshot({
    morphShape: 'panda',
    morphLabel: 'Panda',
    morphAmount: 1,
    diagnostics: {
      configuredTarget: 1_000_000,
      allocatedParticles: 500_000,
      renderedParticles: 500_000,
      avgFps: 58.5,
      qualityLevel: 'high',
    },
  });
  assert.equal(snap.shape, 'panda');
  assert.equal(snap.renderedParticles, 500_000);
  assert.equal(snap.particleTarget, 1_000_000);
  assert.ok(snap.fusionLabel.includes('Adbhuta'));
  const prompt = ctrl.buildNavarasaIdentityPrompt({
    morphShape: 'panda',
    morphLabel: 'Panda',
    morphAmount: 1,
    diagnostics: { configuredTarget: 1_000_000, renderedParticles: 500_000, allocatedParticles: 500_000 },
  });
  assert.ok(prompt.includes('500,000'));
  assert.ok(prompt.includes('Panda'));
  assert.ok(prompt.includes('never claim biological feelings or consciousness'));
});

test('buildParticleGroundBuffers produces deterministic finite perspective ground buffers', () => {
  const count = 10_000;
  const g1 = buildParticleGroundBuffers(count);
  const g2 = buildParticleGroundBuffers(count);
  assert.equal(g1.count, count);
  assert.equal(g1.positions.length, count * 3);
  assert.equal(g1.meta.length, count * 4);
  assert.equal(g1.totalGpuBytes, g1.positions.byteLength + g1.meta.byteLength);
  assert.equal(g1.positions[0], g2.positions[0]);
  assert.equal(g1.positions[count * 3 - 1], g2.positions[count * 3 - 1]);

  let maxRadius = 0;
  for (let i = 0; i < count; i++) {
    const x = g1.positions[i * 3];
    const y = g1.positions[i * 3 + 1];
    const z = g1.positions[i * 3 + 2];
    const seed = g1.meta[i * 4];
    const radialNorm = g1.meta[i * 4 + 1];
    const ringBias = g1.meta[i * 4 + 2];
    const size = g1.meta[i * 4 + 3];
    assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z));
    assert.ok(Number.isFinite(seed) && seed >= 0 && seed <= 1);
    assert.ok(Number.isFinite(radialNorm) && radialNorm >= 0 && radialNorm <= 1.2);
    assert.ok(Number.isFinite(ringBias) && ringBias >= 0 && ringBias <= 1);
    assert.ok(Number.isFinite(size) && size > 0);
    const r = Math.hypot(x, z);
    if (r > maxRadius) maxRadius = r;
  }
  assert.ok(maxRadius > 2 && maxRadius < 40, `Expected bounded ground radius, got ${maxRadius}`);
});
