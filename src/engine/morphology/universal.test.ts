import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PART_ID,
  ShapeGenerationEngine,
  geometryToParticles,
  resolveShapeInput,
  sampleImageDataToParticleCloud,
  sampleIndexedMeshToParticleCloud,
  understandShapeRequest,
} from './index';
import { ProceduralMotionEngine } from './ProceduralMotionEngine';
import { AIPhysicalContextBridge } from '../sphere/AIPhysicalContextBridge';
import { VISIONIdentityController } from '../VISIONIdentityController';
import { computeFramedCameraDistance } from '../AtomicParticleEngine';

test('1. Natural language shape understanding handles man, woman, animals, and arbitrary novel descriptions', () => {
  const man = understandShapeRequest('Turn into a man.');
  assert.equal(man.detected, true);
  assert.equal(man.shapeId, 'man');

  const woman = understandShapeRequest('Transform yourself into a woman waving hello');
  assert.equal(woman.detected, true);
  assert.equal(woman.shapeId, 'woman');

  const tiger = understandShapeRequest('Now become a tiger.');
  assert.equal(tiger.detected, true);
  assert.equal(tiger.shapeId, 'tiger');

  const novel = understandShapeRequest('Transform into a glowing crimson samurai helmet');
  assert.equal(novel.detected, true);
  assert.equal(novel.shapeId, 'custom');
  assert.ok(novel.customDescription && /samurai helmet/i.test(novel.customDescription));

  // Non-physical adjectives should NOT trigger shape morph
  assert.equal(understandShapeRequest('become calmer').detected, false);
  assert.equal(understandShapeRequest('turn crimson').detected, false);

  // Restore original sphere
  const restore = understandShapeRequest('Return to your original form.');
  assert.equal(restore.detected, true);
  assert.equal(restore.shapeId, 'atomic_sphere');
});

test('2. Full transformation chain produces real distinct 3D geometry & exact bounding boxes', async () => {
  const gen = new ShapeGenerationEngine();

  // Panda -> Man (MANDATORY ACCEPTANCE TEST)
  const pandaMesh = await gen.generate('panda');
  const pandaCloud = geometryToParticles(pandaMesh, 8_000);
  const manMesh = await gen.generate('man', { customDescription: 'full-body standing human man' });
  const manCloud = geometryToParticles(manMesh, 12_000);

  assert.ok(manCloud.boundingBox.size[1] > 2.6, 'Man must be full-body tall (>2.6 units)');
  assert.ok(manCloud.headCenter[1] > 1.0, 'Man head pivot must sit near the crown (~1.28)');
  assert.ok(manCloud.boundingBox.min[1] < -1.2, 'Man must include grounded legs & feet');
  // Verify distinct semantic body parts exist on the human
  const parts = new Set<number>();
  for (let i = 0; i < manCloud.partIds.length; i++) parts.add(manCloud.partIds[i]);
  assert.ok(parts.has(PART_ID.head));
  assert.ok(parts.has(PART_ID.upper_body));
  assert.ok(parts.has(PART_ID.arm_left));
  assert.ok(parts.has(PART_ID.arm_right));
  assert.ok(parts.has(PART_ID.limb));
  assert.ok(parts.has(PART_ID.eye_left));
  assert.ok(parts.has(PART_ID.mouth));
  // Ensure geometry differs substantially from panda
  assert.ok(Math.abs(manCloud.boundingBox.size[1] - pandaCloud.boundingBox.size[1]) > 0.35);

  // Human -> Sphere -> Tree -> Dragon -> Human Face -> Abstract Sculpture
  const sequence = ['atomic_sphere', 'tree', 'dragon', 'face', 'abstract_sculpture', 'woman', 'horse', 'whale'] as const;
  for (const id of sequence) {
    const mesh = await gen.generate(id);
    const cloud = geometryToParticles(mesh, 4_000);
    assert.equal(cloud.particleCount, 4_000);
    assert.ok(Number.isFinite(cloud.boundingBox.radius) && cloud.boundingBox.radius > 0.5);
    for (let i = 0; i < 60; i++) {
      assert.ok(Number.isFinite(cloud.positions[i]));
    }
  }

  // Arbitrary novel description never fails or returns bare point
  const resolved = resolveShapeInput('floating golden crystal lantern');
  const customMesh = await gen.generate(resolved.shapeId, { customDescription: resolved.customDescription });
  const customCloud = geometryToParticles(customMesh, 4_000);
  assert.ok(customMesh.primitives.length >= 3);
  assert.ok(customCloud.boundingBox.radius > 0.8);
});

test('3. Mesh surface sampling & image-to-particle conversion produce valid normalized clouds', () => {
  // Unit tetrahedron indexed mesh
  const vertices = new Float32Array([
    0, 1, 0,
    -1, -1, 1,
    1, -1, 1,
    0, -1, -1,
  ]);
  const indices = new Uint16Array([0, 1, 2, 0, 2, 3, 0, 3, 1, 1, 3, 2]);
  const meshCloud = sampleIndexedMeshToParticleCloud({
    vertices,
    indices,
    particleCount: 1_200,
    label: 'Tetrahedron',
    targetHeight: 2.4,
  });
  assert.equal(meshCloud.source, 'mesh_surface');
  assert.equal(meshCloud.particleCount, 1_200);
  assert.ok(meshCloud.boundingBox.radius > 0.8);

  // Small 8x8 RGBA image with transparent border & bright crimson center
  const rgba = new Uint8ClampedArray(8 * 8 * 4);
  for (let y = 2; y <= 5; y++) {
    for (let x = 2; x <= 5; x++) {
      const p = (y * 8 + x) * 4;
      rgba[p] = 240;
      rgba[p + 1] = 40;
      rgba[p + 2] = 60;
      rgba[p + 3] = 255;
    }
  }
  const imgCloud = sampleImageDataToParticleCloud({
    rgba,
    width: 8,
    height: 8,
    particleCount: 800,
    label: 'Crimson Square',
  });
  assert.equal(imgCloud.source, 'image_cloud');
  assert.ok(imgCloud.colors[0] > 0.8, 'Preserves bright crimson colour channel');
  assert.ok(imgCloud.boundingBox.size[0] > 0.2);
});

test('4. AIPhysicalContextBridge never restricts shapes to a closed preset array', () => {
  const bridge = new AIPhysicalContextBridge();
  const controller = new VISIONIdentityController();
  const snap = controller.getPhysicalSnapshot({
    morphShape: 'panda',
    morphLabel: 'Panda',
    morphAmount: 1,
    listening: false,
    speaking: false,
  });
  const prompt = bridge.buildIdentitySystemPrompt(snap);
  assert.ok(!prompt.includes('Allowed shapes:'), 'Closed Allowed shapes restriction must be removed');
  assert.ok(prompt.includes('UNLIMITED SHAPE TRANSFORMATION'));
  assert.ok(prompt.includes('NOT a closed limit'));
});

test('5. Shape-aware speech motion isolates humanoid gestures & prevents mouth distortion on non-facial shapes', () => {
  const motion = new ProceduralMotionEngine();
  const speech = {
    mouthOpen: 0.72,
    headNod: 0.55,
    bodyBeat: 0.4,
    wingBoost: 0.6,
    glowPulse: 0.5,
    speaking: true,
  };

  const humanFrame = motion.step({ profile: 'humanoid', time: 1.2, dtSec: 0.016, emotion: 'confidence', speech });
  assert.ok(humanFrame.mouthOpen > 0.5, 'Humanoid articulates mouth while speaking');
  assert.equal(humanFrame.earTwitch, 0, 'Humanoid does not twitch ears');
  assert.ok(Math.abs(humanFrame.gestureArm) > 0.001, 'Humanoid moves arms subtly while speaking');

  const sphereFrame = motion.step({ profile: 'atomic', time: 1.2, dtSec: 0.016, emotion: 'confidence', speech });
  assert.equal(sphereFrame.mouthOpen, 0, 'Atomic sphere must NOT receive mouth deformation');

  const treeFrame = motion.step({ profile: 'flower', time: 1.2, dtSec: 0.016, emotion: 'calmness', speech });
  assert.equal(treeFrame.mouthOpen, 0, 'Tree/flower must NOT receive mouth deformation');

  const dragonFrame = motion.step({ profile: 'dragon', time: 1.2, dtSec: 0.016, emotion: 'determination', speech });
  assert.ok(Math.abs(dragonFrame.wingFlap) > 0.01, 'Dragon flaps wings while speaking');
});

test('6. Camera bounding-volume auto-framing scales default sphere larger & never clips tall humans or wide dragons', () => {
  const sphereBounds = {
    min: [-1.18, -1.18, -1.18] as [number, number, number],
    max: [1.18, 1.18, 1.18] as [number, number, number],
    center: [0, 0, 0] as [number, number, number],
    size: [2.36, 2.36, 2.36] as [number, number, number],
    radius: 1.55,
  };
  const humanBounds = {
    min: [-0.7, -1.6, -0.3] as [number, number, number],
    max: [0.7, 1.65, 0.3] as [number, number, number],
    center: [0, 0.025, 0] as [number, number, number],
    size: [1.4, 3.25, 0.6] as [number, number, number],
    radius: 1.85,
  };
  const dragonBounds = {
    min: [-2.0, -0.9, -1.2] as [number, number, number],
    max: [2.0, 1.2, 1.2] as [number, number, number],
    center: [0, 0.15, 0] as [number, number, number],
    size: [4.0, 2.1, 2.4] as [number, number, number],
    radius: 2.55,
  };

  const dSphere = computeFramedCameraDistance(sphereBounds, 42, 16 / 9, 0.72);
  assert.ok(dSphere < 5.4, `Expected larger immersive sphere framing (<5.4), got ${dSphere}`);

  const dHumanDesktop = computeFramedCameraDistance(humanBounds, 42, 16 / 9, 0.76);
  const dDragonDesktop = computeFramedCameraDistance(dragonBounds, 42, 16 / 9, 0.76);
  const dDragonNarrow = computeFramedCameraDistance(dragonBounds, 42, 9 / 16, 0.76);

  assert.ok(dHumanDesktop > dSphere, 'Tall human frames slightly further out so head & feet never clip');
  assert.ok(dDragonNarrow > dDragonDesktop, 'Narrow viewport pulls camera back so wide dragon wings never clip');
});
