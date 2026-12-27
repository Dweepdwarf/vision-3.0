import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AdaptiveVAD,
  LocalWakeWordEngine,
  SentenceStreamChunker,
  VoiceLatencyTracker,
  VoiceStateMachine,
} from './index';

test('VoiceStateMachine enforces valid 15-state transitions and turn-ID fencing', () => {
  const fsm = new VoiceStateMachine();
  assert.equal(fsm.getState(), 'disabled');
  assert.equal(fsm.transition('speaking', 'invalid jump'), false);
  assert.equal(fsm.transition('initialising'), true);
  assert.equal(fsm.transition('standby'), true);
  assert.equal(fsm.transition('wake_detected'), true);
  assert.equal(fsm.transition('greeting'), true);
  assert.equal(fsm.transition('listening'), true);
  assert.equal(fsm.transition('speech_detected'), true);
  assert.equal(fsm.transition('transcribing'), true);
  assert.equal(fsm.transition('understanding'), true);
  assert.equal(fsm.transition('executing_task'), true);
  assert.equal(fsm.transition('generating_response'), true);
  assert.equal(fsm.transition('speaking'), true);
  assert.equal(fsm.transition('interrupted'), true);
  assert.equal(fsm.transition('returning_to_standby'), true);
  assert.equal(fsm.transition('standby'), true);

  const t1 = fsm.nextTurnId();
  const t2 = fsm.nextTurnId();
  assert.ok(t2 > t1);
});

test('VoiceStateMachine supports thinking and returning_to_listening continuous conversation loop', () => {
  const fsm = new VoiceStateMachine();
  assert.equal(fsm.transition('initialising'), true);
  assert.equal(fsm.transition('listening'), true);
  assert.equal(fsm.isActiveConversation(), true);
  assert.equal(fsm.transition('speech_detected'), true);
  assert.equal(fsm.transition('transcribing'), true);
  assert.equal(fsm.transition('understanding'), true);
  assert.equal(fsm.transition('thinking'), true);
  assert.equal(fsm.isActiveConversation(), true);
  assert.equal(fsm.transition('generating_response'), true);
  assert.equal(fsm.transition('speaking'), true);
  assert.equal(fsm.transition('returning_to_listening'), true);
  assert.equal(fsm.isActiveConversation(), true);
  assert.equal(fsm.transition('listening'), true);
  assert.equal(fsm.transition('returning_to_standby'), true);
  assert.equal(fsm.isActiveConversation(), false);
  assert.equal(fsm.transition('standby'), true);
  assert.equal(fsm.isActiveConversation(), false);
});

test('LocalWakeWordEngine detects Indian English/Hindi variants, enforces cooldown, guards self-echo, and uploads zero bytes', () => {
  const engine = new LocalWakeWordEngine();
  engine.configure({ wakePhrase: 'VISION', enabled: true, sensitivity: 0.7, cooldownMs: 2000 });

  assert.equal(engine.getCloudAudioBytesDuringStandby(), 0);

  const m1 = engine.evaluateTranscript('hey vijin open instagram', { nowMs: 1000 });
  assert.equal(m1.detected, true);
  assert.equal(m1.remainder, 'open instagram');

  // Cooldown suppresses immediate duplicate trigger
  const m2 = engine.evaluateTranscript('vision', { nowMs: 1500 });
  assert.equal(m2.detected, false);
  assert.equal(m2.suppressedReason, 'cooldown');

  // Self-output echo guard blocks non-interrupt self mentions
  const m3 = engine.evaluateTranscript('VISION is processing your request', { nowMs: 5000, visionSpeaking: true });
  assert.equal(m3.detected, false);
  assert.equal(m3.suppressedReason, 'self_output');

  // Explicit interrupt command cuts through while speaking
  const m4 = engine.evaluateTranscript('VISION stop', { nowMs: 5100, visionSpeaking: true });
  assert.equal(m4.detected, true);
});

test('AdaptiveVAD adapts noise floor, detects speech onset with hysteresis, and flags speaker echo', () => {
  const vad = new AdaptiveVAD();
  vad.setSensitivity(0.7);

  // Quiet background should remain inactive
  for (let i = 0; i < 6; i++) {
    const r = vad.process({ rms: 0.01, peak: 0.02, low: 0.02, mid: 0.01, high: 0.01, dtMs: 30, outputPlaying: false });
    assert.equal(r.voiceActive, false);
  }

  // Sustained speech-band energy triggers onset
  let sawOnset = false;
  for (let i = 0; i < 6; i++) {
    const r = vad.process({ rms: 0.14, peak: 0.25, low: 0.04, mid: 0.22, high: 0.03, dtMs: 30, outputPlaying: false });
    if (r.speechOnset) sawOnset = true;
  }
  assert.equal(sawOnset, true);

  // Low mic energy during speaker output flagged as likely echo
  const echoRes = vad.process({ rms: 0.08, peak: 0.12, low: 0.04, mid: 0.1, high: 0.02, dtMs: 30, outputPlaying: true, outputRms: 0.35 });
  assert.equal(echoRes.likelyEcho, true);
});

test('SentenceStreamChunker handles abbreviations, Hindi danda, and flushes cleanly', () => {
  const chunker = new SentenceStreamChunker();
  const c1 = chunker.push('Dr. Sharma said hello to everyone today. ');
  assert.equal(c1.length, 1);
  assert.equal(c1[0], 'Dr. Sharma said hello to everyone today.');

  const c2 = chunker.push('नमस्ते, मैं विज़न हूँ। कैसे मदद करूँ');
  assert.equal(c2.length, 1);
  assert.ok(c2[0].endsWith('।'));

  const tail = chunker.flush();
  assert.equal(tail.length, 1);
  assert.equal(tail[0], 'कैसे मदद करूँ');
});

test('VoiceLatencyTracker reports null honestly until measured', () => {
  const tracker = new VoiceLatencyTracker();
  const initial = tracker.getSnapshot();
  assert.equal(initial.wakeAckLatencyMs, null);
  assert.equal(initial.firstTokenLatencyMs, null);
  assert.equal(initial.firstAudioLatencyMs, null);
  assert.equal(initial.interruptionLatencyMs, null);

  tracker.mark('wake');
  tracker.mark('ack');
  const after = tracker.getSnapshot();
  assert.equal(typeof after.wakeAckLatencyMs, 'number');
  assert.equal(after.firstAudioLatencyMs, null);
});
