import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeCaptionReveal,
  computeVadThreshold,
  isDuplicateTranscript,
  isLatestSpeechResultFinal,
  isIntentionalCancellation,
  matchWakePhrase,
  parseStandbyIntent,
  parseVoiceControlAction,
  prepareTextForSpeech,
  shouldAcceptRequestEvent,
  smoothBand,
  stripReasoningBlocks,
} from './voiceCommands';

test('matchWakePhrase detects default VISION wake phrase and salutations', () => {
  assert.deepEqual(matchWakePhrase('VISION'), { detected: true, remainder: '' });
  assert.deepEqual(matchWakePhrase('Hey VISION, search for artificial intelligence news'), {
    detected: true,
    remainder: 'search for artificial intelligence news',
  });
  assert.deepEqual(matchWakePhrase('ok vision open YouTube'), {
    detected: true,
    remainder: 'open YouTube',
  });
  assert.equal(matchWakePhrase('revision plan for tomorrow').detected, false);
  assert.equal(matchWakePhrase('good morning').detected, false);
});

test('matchWakePhrase respects custom wake phrase', () => {
  const res = matchWakePhrase('Hey Nova, explain this page', 'Nova');
  assert.equal(res.detected, true);
  assert.equal(res.remainder, 'explain this page');
  assert.equal(matchWakePhrase('Hey VISION', 'Nova').detected, false);
});

test('parseVoiceControlAction parses core voice commands accurately', () => {
  assert.deepEqual(parseVoiceControlAction('stop speaking'), { type: 'stop_speaking' });
  assert.deepEqual(parseVoiceControlAction('open chat'), { type: 'open_chat' });
  assert.deepEqual(parseVoiceControlAction('show the full chat'), { type: 'open_chat' });
  assert.deepEqual(parseVoiceControlAction('close chat'), { type: 'close_chat' });
  assert.deepEqual(parseVoiceControlAction('hide the transcript'), { type: 'close_chat' });
  assert.deepEqual(parseVoiceControlAction('mute mic'), { type: 'mute' });
  assert.deepEqual(parseVoiceControlAction('unmute'), { type: 'unmute' });
  assert.deepEqual(parseVoiceControlAction('go back'), { type: 'go_back' });
  assert.deepEqual(parseVoiceControlAction('open a new tab'), { type: 'new_tab' });
  assert.deepEqual(parseVoiceControlAction('explain this page'), { type: 'explain_page' });
  assert.deepEqual(parseVoiceControlAction('summarise this conversation'), {
    type: 'summarize_conversation',
  });
  assert.deepEqual(parseVoiceControlAction('switch to my reasoning model'), {
    type: 'switch_model_role',
    role: 'reasoning',
  });
  assert.deepEqual(parseVoiceControlAction('switch to coding model'), {
    type: 'switch_model_role',
    role: 'coding',
  });
  assert.deepEqual(parseVoiceControlAction('switch to fast model'), {
    type: 'switch_model_role',
    role: 'fast',
  });
  assert.deepEqual(parseVoiceControlAction('search for artificial intelligence news'), {
    type: 'search',
    query: 'artificial intelligence news',
  });
  assert.deepEqual(parseVoiceControlAction('open YouTube'), {
    type: 'open_site',
    target: 'youtube',
  });
  assert.deepEqual(parseVoiceControlAction('what is the capital of France'), {
    type: 'none',
  });
});

test('shouldAcceptRequestEvent fences stale request IDs from cancelling newer requests', () => {
  assert.equal(shouldAcceptRequestEvent('vreq-2', 'vreq-1'), false);
  assert.equal(shouldAcceptRequestEvent('vreq-2', 'vreq-2'), true);
  assert.equal(shouldAcceptRequestEvent(null, 'vreq-1'), false);
  assert.equal(shouldAcceptRequestEvent('vreq-2', null), false);
});

test('computeCaptionReveal splits spoken vs upcoming words cleanly by playback progress', () => {
  const sample = 'Hello. I am VISION. How can I help you today?';
  assert.deepEqual(computeCaptionReveal(sample, 0), { spoken: '', upcoming: sample });
  assert.deepEqual(computeCaptionReveal(sample, 1), { spoken: sample, upcoming: '' });
  const mid = computeCaptionReveal(sample, 0.5);
  assert.ok(mid.spoken.length > 0 && mid.upcoming.length > 0);
  assert.equal(`${mid.spoken} ${mid.upcoming}`, sample);
  assert.deepEqual(computeCaptionReveal('   ', 0.5), { spoken: '', upcoming: '' });
});

test('isIntentionalCancellation distinguishes deliberate aborts from real TTS failures', () => {
  assert.equal(isIntentionalCancellation('CLIENT_ABORTED'), true);
  assert.equal(isIntentionalCancellation('Speech request cancelled.'), true);
  assert.equal(isIntentionalCancellation('Speech interrupted.'), true);
  assert.equal(isIntentionalCancellation({ name: 'AbortError' }), true);
  assert.equal(isIntentionalCancellation({ code: 'INTENTIONALLY_INTERRUPTED' }), true);
  assert.equal(isIntentionalCancellation('ELEVENLABS_TIMEOUT'), false);
  assert.equal(isIntentionalCancellation('ElevenLabs API key is not configured.'), false);
  assert.equal(isIntentionalCancellation({ code: 'ELEVENLABS_HTTP_503' }), false);
});

test('isDuplicateTranscript deduplicates rapid repeated finals only within window', () => {
  assert.equal(isDuplicateTranscript('Hello VISION!', 1000, 'hello vision', 2000), true);
  assert.equal(isDuplicateTranscript('Hello VISION', 1000, 'hello vision', 5000), false);
  assert.equal(isDuplicateTranscript('Hello VISION', 1000, 'goodbye vision', 1500), false);
});

test('computeVadThreshold lowers required RMS energy as sensitivity rises', () => {
  const lowSens = computeVadThreshold(0.1);
  const highSens = computeVadThreshold(1.0);
  assert.ok(lowSens > highSens);
  assert.ok(highSens > 0.01 && highSens < 0.03);
  assert.ok(lowSens > 0.07 && lowSens <= 0.095);
});

test('smoothBand clamps output strictly within [0, 1] and interpolates smoothly', () => {
  const rising = smoothBand(0.0, 0.9, 0.016, 18, 6);
  assert.ok(rising > 0 && rising < 0.9);
  const falling = smoothBand(0.8, 0.0, 0.016, 18, 6);
  assert.ok(falling < 0.8 && falling > 0);
  assert.equal(smoothBand(0.5, 5.0, 1.0, 100, 100), 1);
  assert.equal(smoothBand(0.0001, 0, 1.0, 100, 100), 0);
});

test('prepareTextForSpeech strips markdown, code fences, citations, and raw URLs', () => {
  const raw =
    'Here is the summary [1]: **Quantum computing** uses qubits.\n```js\nconsole.log(1)\n```\nSee [Docs](https://example.com/a) or https://example.org/b.';
  const clean = prepareTextForSpeech(raw);
  assert.ok(!clean.includes('https://'));
  assert.ok(!clean.includes('```'));
  assert.ok(!clean.includes('[1]'));
  assert.ok(clean.includes('Quantum computing'));
  assert.ok(clean.includes('Docs'));
});

test('parseStandbyIntent distinguishes explicit standby/sleep commands from ordinary questions', () => {
  const positives = [
    'go to sleep',
    'Go to sleep.',
    'please go to standby',
    'standby',
    'sleep now',
    'stop listening',
    'end conversation',
    "that's all",
    'so jao',
    'bas',
  ];
  for (const phrase of positives) {
    const intent = parseStandbyIntent(phrase);
    assert.equal(intent.matched, true, `Expected standby intent for "${phrase}"`);
    assert.equal(parseVoiceControlAction(phrase).type, 'enter_standby', `Expected enter_standby action for "${phrase}"`);
  }

  const negatives = [
    'Why do humans need sleep?',
    'Tell me about sleep cycles',
    'What is standby power?',
    'How much sleep do I need?',
    'Explain REM sleep in simple words',
    'Should I stop listening to this podcast?',
  ];
  for (const phrase of negatives) {
    const intent = parseStandbyIntent(phrase);
    assert.equal(intent.matched, false, `Did NOT expect standby intent for "${phrase}"`);
    assert.notEqual(parseVoiceControlAction(phrase).type, 'enter_standby', `Did NOT expect enter_standby for "${phrase}"`);
  }
});

test('stripReasoningBlocks and prepareTextForSpeech never speak hidden analysis tags', () => {
  const raw =
    '<think>Let me analyze the question step by step.</think>\nThe answer is 42.\n<reasoning>Hidden check</reasoning>\n<analysis>More internal notes</analysis>\n[internal reasoning] private thought [/internal reasoning]';
  const stripped = stripReasoningBlocks(raw);
  assert.ok(!stripped.includes('analyze the question'));
  assert.ok(!stripped.includes('Hidden check'));
  assert.ok(!stripped.includes('More internal notes'));
  assert.ok(!stripped.includes('private thought'));
  assert.ok(stripped.includes('The answer is 42.'));

  const spoken = prepareTextForSpeech(raw);
  assert.ok(!spoken.includes('analyze the question'));
  assert.ok(spoken.includes('The answer is 42.'));
});

test('speech recognition only completes a turn when the newest result is final', () => {
  // Earlier finalized phrases remain in SpeechRecognitionResultList while
  // the newest phrase is still being composed.
  assert.equal(isLatestSpeechResultFinal([
    { isFinal: true },
    { isFinal: false },
  ]), false);
  assert.equal(isLatestSpeechResultFinal([
    { isFinal: true },
    { isFinal: true },
  ]), true);
  assert.equal(isLatestSpeechResultFinal([]), false);
});
