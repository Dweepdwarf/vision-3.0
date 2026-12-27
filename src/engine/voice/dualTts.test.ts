import test from 'node:test';
import assert from 'node:assert/strict';
import { DualTtsManager } from './DualTtsManager';
import type { DualTtsSettings } from '../../types/vision';

test('Primary ElevenLabs succeeds without triggering fallback', async () => {
  const mgr = new DualTtsManager({ failureThreshold: 2 });
  const cfg: DualTtsSettings = { primary: 'elevenlabs', fallback: 'kokoro', cooldownSec: 30 };
  const called: string[] = [];

  const res = await mgr.execute(cfg, async (engine) => {
    called.push(engine);
    return { ok: true };
  });

  assert.equal(res.ok, true);
  assert.equal(res.engineUsed, 'elevenlabs');
  assert.equal(res.fallbackUsed, false);
  assert.deepEqual(called, ['elevenlabs']);
});

test('Test 7: Primary ElevenLabs fails -> automatically falls back to Kokoro without mutating primary config', async () => {
  const mgr = new DualTtsManager({ failureThreshold: 2 });
  const cfg: DualTtsSettings = { primary: 'elevenlabs', fallback: 'kokoro', cooldownSec: 30 };
  const called: string[] = [];

  const res = await mgr.execute(cfg, async (engine) => {
    called.push(engine);
    if (engine === 'elevenlabs') return { ok: false, error: 'HTTP 401 Invalid key' };
    return { ok: true };
  });

  assert.equal(res.ok, true);
  assert.equal(res.engineUsed, 'kokoro');
  assert.equal(res.fallbackUsed, true);
  assert.equal(cfg.primary, 'elevenlabs'); // Primary never mutated silently
  assert.deepEqual(called, ['elevenlabs', 'kokoro']);
  assert.ok(res.fallbackReason?.includes('ElevenLabs'));
});

test('Test 8: Primary Kokoro fails -> automatically falls back to ElevenLabs', async () => {
  const mgr = new DualTtsManager({ failureThreshold: 2 });
  const cfg: DualTtsSettings = { primary: 'kokoro', fallback: 'elevenlabs', cooldownSec: 30 };
  const called: string[] = [];

  const res = await mgr.execute(cfg, async (engine) => {
    called.push(engine);
    if (engine === 'kokoro') return { ok: false, error: 'Local service disconnected' };
    return { ok: true };
  });

  assert.equal(res.ok, true);
  assert.equal(res.engineUsed, 'elevenlabs');
  assert.equal(res.fallbackUsed, true);
  assert.equal(cfg.primary, 'kokoro');
  assert.deepEqual(called, ['kokoro', 'elevenlabs']);
});

test('Test 9: Disabled fallback reports error honestly and NEVER switches engines', async () => {
  const mgr = new DualTtsManager({ failureThreshold: 2 });
  const cfg: DualTtsSettings = { primary: 'elevenlabs', fallback: 'disabled', cooldownSec: 30 };
  const called: string[] = [];

  const res = await mgr.execute(cfg, async (engine) => {
    called.push(engine);
    return { ok: false, error: 'Quota exceeded' };
  });

  assert.equal(res.ok, false);
  assert.equal(res.engineUsed, null);
  assert.equal(res.fallbackUsed, false);
  assert.deepEqual(called, ['elevenlabs']);
  assert.ok(res.error?.includes('fallback disabled'));
  assert.ok(res.error?.includes('Quota exceeded'));
});

test('Circuit breaker opens after repeated failures, skips hammering primary during cooldown, and recovers after cooldown', async () => {
  let fakeNow = 1_000_000;
  const mgr = new DualTtsManager({ failureThreshold: 2, nowFn: () => fakeNow });
  const cfg: DualTtsSettings = { primary: 'elevenlabs', fallback: 'kokoro', cooldownSec: 20 };

  // Two consecutive failures open the breaker
  await mgr.execute(cfg, async (e) => (e === 'elevenlabs' ? { ok: false, error: 'timeout' } : { ok: true }));
  await mgr.execute(cfg, async (e) => (e === 'elevenlabs' ? { ok: false, error: 'timeout' } : { ok: true }));
  assert.equal(mgr.isCircuitOpen('elevenlabs'), true);

  // During cooldown, primary is skipped immediately to avoid repeated failed requests
  const duringCooldown: string[] = [];
  const resMid = await mgr.execute(cfg, async (e) => {
    duringCooldown.push(e);
    return { ok: true };
  });
  assert.deepEqual(duringCooldown, ['kokoro']);
  assert.equal(resMid.fallbackUsed, true);

  // After cooldown expires, primary is attempted again and recovers cleanly
  fakeNow += 25_000;
  assert.equal(mgr.isCircuitOpen('elevenlabs'), false);
  const afterCooldown: string[] = [];
  const resRec = await mgr.execute(cfg, async (e) => {
    afterCooldown.push(e);
    return { ok: true };
  });
  assert.deepEqual(afterCooldown, ['elevenlabs']);
  assert.equal(resRec.engineUsed, 'elevenlabs');
  assert.equal(resRec.fallbackUsed, false);
});
