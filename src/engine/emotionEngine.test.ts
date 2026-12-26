import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EMOTION_IDS,
  EMOTION_MAPPINGS,
  detectEmotionFromText,
  resolveEmotionMapping,
  selectVisionResponseEmotion,
  smoothEmotionScalar,
} from './emotionEngine';

test('defines all 22 required emotional states with valid visual mappings', () => {
  assert.equal(EMOTION_IDS.length, 22);
  const unique = new Set(EMOTION_IDS);
  assert.equal(unique.size, 22);

  for (const id of EMOTION_IDS) {
    const m = EMOTION_MAPPINGS[id];
    assert.ok(m, `missing mapping for ${id}`);
    assert.equal(m.id, id);
    assert.match(m.primaryColor, /^#[0-9a-fA-F]{6}$/);
    assert.match(m.secondaryColor, /^#[0-9a-fA-F]{6}$/);
    assert.match(m.waveColor, /^#[0-9a-fA-F]{6}$/);
    assert.ok(m.brightness > 0 && m.brightness <= 2);
    assert.ok(m.velocity > 0 && m.velocity <= 3);
    assert.ok(m.orbitalSpeed > 0 && m.orbitalSpeed <= 3);
    assert.ok(m.waveAmplitude > 0 && m.waveAmplitude <= 2.5);
    assert.ok(m.density >= 0.5 && m.density <= 1.0);
  }
});

test('detects user emotion from conversational cues', () => {
  assert.equal(detectEmotionFromText('I am so frustrated this keeps failing!'), 'frustration');
  assert.equal(detectEmotionFromText('Why does quantum entanglement happen?'), 'curiosity');
  assert.equal(detectEmotionFromText('Please analyze the architecture metrics'), 'analytical');
  assert.equal(detectEmotionFromText('I feel exhausted and sleepy tonight'), 'sleepiness');
  assert.equal(detectEmotionFromText(''), 'calmness');
});

test('responds empathetically instead of blindly copying negative emotions', () => {
  assert.equal(selectVisionResponseEmotion('anger', 'idle'), 'calmness');
  assert.equal(selectVisionResponseEmotion('frustration', 'speaking'), 'calmness');
  assert.equal(selectVisionResponseEmotion('sadness', 'idle'), 'empathy');
  assert.equal(selectVisionResponseEmotion('fear', 'idle'), 'empathy');
  assert.equal(selectVisionResponseEmotion('confusion', 'idle'), 'focus');
  assert.equal(selectVisionResponseEmotion('happiness', 'sleep'), 'sleepiness');
  assert.equal(selectVisionResponseEmotion('excitement', 'thinking'), 'thinking');
});

test('merges custom emotion overrides and smooths transitions', () => {
  const resolved = resolveEmotionMapping('confidence', {
    confidence: { brightness: 1.75, primaryColor: '#00ffaa' },
  });
  assert.equal(resolved.id, 'confidence');
  assert.equal(resolved.brightness, 1.75);
  assert.equal(resolved.primaryColor, '#00ffaa');

  const mid = smoothEmotionScalar(0, 1, 0.2, 5);
  assert.ok(mid > 0 && mid < 1);
  assert.equal(smoothEmotionScalar(0.5, 1, 0, 5), 0.5);
});
