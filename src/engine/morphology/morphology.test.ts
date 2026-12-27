import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DESIGNED_UNIVERSE_CAPACITY,
  GPUResourceManager,
  MORPH_SHAPE_CATALOG,
  PART_ID,
  ParticleLODController,
  ParticleStreamingEngine,
  ParticleUniverseManager,
  PerformanceBudgetController,
  ProceduralMotionEngine,
  ShapeGenerationEngine,
  SpeechSynchronizedMotion,
  TransformationMemory,
  geometryToParticles,
  understandShapeRequest,
} from './index';
import { stripExpressionMarkers } from '../PhysicalExpressionEngine';
import { prepareTextForSpeech } from '../../utils/voiceCommands';
import { EMOTION_LIST } from '../emotionEngine';

// 1. Sphere -> Panda (full multi-part anatomy, white+black fur contrast, NaN-free)
test('1. Sphere -> Panda generates recognisable multi-part black-and-white panda cloud', async () => {
  const intent = understandShapeRequest('VISION, turn yourself into a panda and keep talking to me.');
  assert.equal(intent.detected, true);
  assert.equal(intent.shapeId, 'panda');
  assert.equal(intent.keepTalking, true);

  const gen = new ShapeGenerationEngine();
  const mesh = await gen.generate('panda');
  assert.equal(mesh.shapeId, 'panda');
  assert.equal(mesh.motionProfile, 'panda');
  assert.equal(mesh.source, 'procedural');

  const cloud = geometryToParticles(mesh, 12_000);
  assert.equal(cloud.particleCount, 12_000);
  assert.equal(cloud.positions.length, 36_000);

  const partCounts = new Map<number, number>();
  let darkCount = 0;
  let brightCount = 0;

  for (let i = 0; i < cloud.particleCount; i++) {
    const i3 = i * 3;
    assert.ok(Number.isFinite(cloud.positions[i3]));
    assert.ok(Number.isFinite(cloud.positions[i3 + 1]));
    assert.ok(Number.isFinite(cloud.positions[i3 + 2]));
    const pid = cloud.partIds[i];
    partCounts.set(pid, (partCounts.get(pid) ?? 0) + 1);

    const lum = 0.299 * cloud.colors[i3] + 0.587 * cloud.colors[i3 + 1] + 0.114 * cloud.colors[i3 + 2];
    if (lum < 0.25) darkCount++;
    if (lum > 0.75) brightCount++;
  }

  for (const required of [
    PART_ID.body,
    PART_ID.head,
    PART_ID.ear_left,
    PART_ID.ear_right,
    PART_ID.eye_left,
    PART_ID.eye_right,
    PART_ID.eye_patch_left,
    PART_ID.eye_patch_right,
    PART_ID.nose,
    PART_ID.mouth,
    PART_ID.limb,
    PART_ID.dark_marking,
    PART_ID.tail,
  ]) {
    assert.ok((partCounts.get(required) ?? 0) > 0, `Missing panda part ID ${required}`);
  }
  assert.ok(darkCount > 1500, 'Panda should have substantial black fur regions');
  assert.ok(brightCount > 2500, 'Panda should have substantial white fur regions');
});

// 2. Panda -> Original Atomic Sphere
test('2. Panda -> Original Atomic Sphere restores original identity cleanly', () => {
  const mem = new TransformationMemory();
  mem.commitShape({ toShape: 'panda', source: 'voice', reason: 'Turn into panda', durationMs: 12 });
  assert.equal(mem.getCurrentShape(), 'panda');
  assert.equal(mem.isPersistentByUser(), true);

  const restoreIntent = understandShapeRequest('Return to your original atomic form.');
  assert.equal(restoreIntent.detected, true);
  assert.equal(restoreIntent.shapeId, 'atomic_sphere');
  assert.equal(restoreIntent.action, 'restore_original');

  mem.restoreOriginal('voice');
  assert.equal(mem.getCurrentShape(), 'atomic_sphere');
  assert.equal(mem.getPreviousShape(), 'panda');
  assert.equal(mem.isPersistentByUser(), false);
});

// 3. Sphere -> Butterfly (articulated wings + flapping motion)
test('3. Sphere -> Butterfly builds flapping dual wings', async () => {
  const intent = understandShapeRequest('Become a butterfly and flap your wings');
  assert.equal(intent.detected, true);
  assert.equal(intent.shapeId, 'butterfly');

  const gen = new ShapeGenerationEngine();
  const mesh = await gen.generate('butterfly');
  const cloud = geometryToParticles(mesh, 8_000);
  let leftWing = 0;
  let rightWing = 0;
  for (let i = 0; i < cloud.particleCount; i++) {
    if (cloud.partIds[i] === PART_ID.wing_left) leftWing++;
    if (cloud.partIds[i] === PART_ID.wing_right) rightWing++;
  }
  assert.ok(leftWing > 1000 && rightWing > 1000);

  const motion = new ProceduralMotionEngine();
  motion.triggerFlapBoost(1.5);
  const f1 = motion.step({ profile: 'butterfly', time: 0.1, dtSec: 0.016, emotion: 'excitement' });
  const f2 = motion.step({ profile: 'butterfly', time: 0.45, dtSec: 0.016, emotion: 'excitement' });
  assert.ok(Math.abs(f1.wingFlap - f2.wingFlap) > 0.2, 'Butterfly wing flap must animate over time');
});

// 4. Sphere -> Galaxy (4 spiral arms + continuous differential spin)
test('4. Sphere -> Galaxy generates rotating spiral arms', async () => {
  const intent = understandShapeRequest('Make yourself look like a galaxy');
  assert.equal(intent.detected, true);
  assert.equal(intent.shapeId, 'galaxy');

  const gen = new ShapeGenerationEngine();
  const mesh = await gen.generate('galaxy');
  const cloud = geometryToParticles(mesh, 8_000);
  let spiralParticles = 0;
  for (let i = 0; i < cloud.particleCount; i++) {
    if (cloud.partIds[i] === PART_ID.spiral_arm) spiralParticles++;
  }
  assert.ok(spiralParticles > 3000);

  const motion = new ProceduralMotionEngine();
  const a = motion.step({ profile: 'galaxy', time: 0, dtSec: 0.05, emotion: 'curiosity' });
  const b = motion.step({ profile: 'galaxy', time: 0.5, dtSec: 0.05, emotion: 'curiosity' });
  assert.ok(b.spiralSpin > a.spiralSpin);
});

// 5. Panda transformation while speaking (independent speech-synced mouth)
test('5. Panda speaks via audio-reactive mouth motion independently of morph', () => {
  const speech = new SpeechSynchronizedMotion();
  const motion = new ProceduralMotionEngine();
  const mem = new TransformationMemory();
  mem.commitShape({ toShape: 'panda', source: 'voice', reason: 'Talking panda', durationMs: 8 });

  const sp = speech.step(
    {
      rms: 0.45,
      peak: 0.72,
      low: 0.35,
      mid: 0.68,
      high: 0.28,
      intensity: 0.58,
      voiceActive: true,
      speechOnset: true,
      silenceMs: 0,
      source: 'output',
    },
    0.05,
    true,
  );
  assert.equal(sp.speaking, true);
  assert.ok(sp.mouthOpen > 0.3, `Expected audible speech to open mouth, got ${sp.mouthOpen}`);
  const frame = motion.step({
    profile: 'panda',
    time: 1.2,
    dtSec: 0.05,
    emotion: 'playfulness',
    speech: sp,
  });
  assert.ok(frame.mouthOpen > 0.3);
  assert.equal(mem.getCurrentShape(), 'panda');
});

// 6. Panda transformation while listening (mic input tilts head, preserves shape)
test('6. Panda listens attentively while preserving shape', () => {
  const mem = new TransformationMemory();
  mem.commitShape({ toShape: 'panda', source: 'voice', reason: 'Listening panda', durationMs: 8 });
  const speech = new SpeechSynchronizedMotion();
  const sp = speech.step(
    {
      rms: 0.25,
      peak: 0.4,
      low: 0.2,
      mid: 0.32,
      high: 0.15,
      intensity: 0.28,
      voiceActive: true,
      speechOnset: false,
      silenceMs: 0,
      source: 'mic',
    },
    0.05,
    false,
  );
  assert.equal(sp.speaking, false);
  assert.equal(sp.mouthOpen, 0);
  const motion = new ProceduralMotionEngine();
  const f = motion.step({
    profile: 'panda',
    time: 0.2,
    dtSec: 0.05,
    emotion: 'curiosity',
    speech: sp,
    listening: true,
  });
  assert.ok(Math.abs(f.headRoll) > 0.05);
  assert.equal(mem.getCurrentShape(), 'panda');
});

// 7. Emotional changes across ALL 22 emotions while remaining a panda
test('7. Casual cute compliment and all 22 emotions keep panda shape intact', () => {
  const compliment = understandShapeRequest('you look cute');
  assert.equal(compliment.detected, false);

  const mem = new TransformationMemory();
  mem.commitShape({ toShape: 'panda', source: 'user', reason: 'Stay panda', durationMs: 10 });
  const motion = new ProceduralMotionEngine();

  for (const em of EMOTION_LIST) {
    const f = motion.step({ profile: 'panda', time: 1.0, dtSec: 0.016, emotion: em.id });
    assert.ok(Number.isFinite(f.breathPhase));
    assert.ok(Number.isFinite(f.bodyBounce));
    assert.equal(mem.getCurrentShape(), 'panda');
  }
});

// 8. Speech interruption tags stripped safely without crashing or resetting shape
test('8. Raw [[VISION_MORPH:...]] tags never leak to visible chat or TTS speech', () => {
  const raw = 'Turning into a panda now! [[VISION_MORPH:{"shape":"panda","reason":"user request"}]]';
  assert.equal(stripExpressionMarkers(raw), 'Turning into a panda now!');
  assert.equal(prepareTextForSpeech(raw), 'Turning into a panda now!');

  const partial = 'One moment [[VISION_MORPH:{"shape":"dra';
  assert.equal(stripExpressionMarkers(partial), 'One moment');
  assert.equal(prepareTextForSpeech(partial), 'One moment');
});

// 9. Requesting a different shape mid-transformation cancels stale streaming job cleanly
test('9. Mid-transformation shape switch cancels stale job via monotonic ID fencing', async () => {
  const gen = new ShapeGenerationEngine();
  const pandaCloud = geometryToParticles(await gen.generate('panda'), 12_000);
  const dragonCloud = geometryToParticles(await gen.generate('dragon'), 12_000);
  const gpu = new GPUResourceManager();
  const dest = gpu.acquireCloudBuffers(12_000);
  const streamer = new ParticleStreamingEngine();

  const p1 = streamer.streamCloudIntoBuffers(pandaCloud, dest, {
    chunkSize: 1_024,
    yieldBetweenChunks: true,
  });
  const p2 = streamer.streamCloudIntoBuffers(dragonCloud, dest, {
    chunkSize: 4_096,
    yieldBetweenChunks: true,
  });

  const [r1, r2] = await Promise.all([p1, p2]);
  assert.equal(r1.cancelled, true);
  assert.equal(r2.completed, true);
  assert.ok(r2.jobId > r1.jobId);
  gpu.dispose();
});

// 10. Failed / aborted geometry generation recovers gracefully & retains previous shape
test('10. Aborted geometry generation throws AbortError and keeps previous shape', async () => {
  const mem = new TransformationMemory();
  mem.commitShape({ toShape: 'panda', source: 'user', reason: 'Initial panda', durationMs: 5 });

  const job = mem.beginTransformJob('dragon');
  job.controller.abort();
  const gen = new ShapeGenerationEngine();
  await assert.rejects(() => gen.generate('dragon', { signal: job.controller.signal }), /cancelled/i);
  mem.finishJob(job.jobId);
  assert.equal(mem.getCurrentShape(), 'panda');
});

// 11. GPU resource tracking & pool reuse/disposal (zero leak accounting)
test('11. GPUResourceManager reuses pooled staging buffers and releases cleanly on dispose', () => {
  const gpu = new GPUResourceManager(64 * 1024 * 1024);
  const b1 = gpu.acquireCloudBuffers(10_000);
  const b2 = gpu.acquireCloudBuffers(8_000);
  assert.equal(b1, b2, 'Smaller request should reuse existing pooled buffer without reallocating');
  assert.ok(gpu.getTotalBytes() > 0);
  assert.equal(gpu.isOverBudget(), false);

  gpu.recordAllocation('particle_vertex_buffers', 2_000_000);
  assert.equal(gpu.getActiveAllocationCount(), 2);
  gpu.dispose();
  assert.equal(gpu.getActiveAllocationCount(), 0);
  assert.equal(gpu.getTotalBytes(), 0);
});

// 12. Performance adaptation + honest 5-tier billion-particle metrics
test('12. Adaptive budgets and honest 5-tier 1B universe capacity invariants hold', async () => {
  const universe = new ParticleUniverseManager();
  const backend = await universe.probeWebGPUSupport();
  assert.ok(backend === 'WebGL2' || backend === 'WebGPU');

  const budget = new PerformanceBudgetController('adaptive');
  for (let i = 0; i < 25; i++) budget.recordFrame(24, false);
  assert.ok(budget.getBudgetFactor() < 1.0, 'Low FPS must reduce adaptive particle budget');

  const lod = new ParticleLODController();
  const closeLod = lod.compute({ residentCount: 60_000, activeSimulatedCount: 60_000, cameraDistance: 5.5 });
  const farLod = lod.compute({ residentCount: 60_000, activeSimulatedCount: 60_000, cameraDistance: 16.0 });
  assert.ok(farLod.renderedThisFrame < closeLod.renderedThisFrame);

  const metrics = universe.buildMetrics({
    allocatedCapacity: 120_000,
    residentGpuParticles: 60_000,
    activeSimulatedParticles: 60_000,
    renderedThisFrame: farLod.renderedThisFrame,
    estimatedGpuMemoryBytes: 60_000 * 100,
    qualityTier: 'high',
    fps: 60,
    lastTransformMs: 14.5,
  });

  assert.equal(metrics.universeCapacity, DESIGNED_UNIVERSE_CAPACITY);
  assert.equal(metrics.universeCapacity, 1_000_000_000);
  assert.ok(metrics.renderedThisFrame <= metrics.activeSimulatedParticles);
  assert.ok(metrics.activeSimulatedParticles <= metrics.residentGpuParticles);
  assert.ok(metrics.residentGpuParticles <= metrics.allocatedCapacity);
  assert.ok(metrics.allocatedCapacity < metrics.universeCapacity);
  assert.equal(metrics.totalChunks, 1_000);
  assert.ok(Object.keys(MORPH_SHAPE_CATALOG).length >= 28);
});
