import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  hasDevanagariScript,
  prepareTextForSpeech,
  resolveKokoroVoiceForText,
  splitSpeechChunks,
} from './SpeechPrep';
import { SentenceChunker } from './SentenceChunker';
import { VoiceStateMachine } from './VoiceStateMachine';
import {
  isEchoOfSpokenText,
  isExplicitInterruptCommand,
  isExplicitStandbyCommand,
} from './WakeStandbyController';
import { matchesWakePhrase, stripLeadingWakePhrase } from './LocalSpeechRecognizer';
import { KokoroAudioPlayer } from './KokoroAudioPlayer';
import { DEFAULT_SETTINGS } from '../../utils/defaults';
import { validateKokoroBridgeUrl } from '../../../server/kokoro';

describe('VoiceStateMachine', () => {
  it('supports full lifecycle and monotonic turn fencing', () => {
    const fsm = new VoiceStateMachine('STANDBY');
    assert.equal(fsm.getSnapshot().isDormant, true);

    assert.equal(fsm.transition('WAKING'), true);
    assert.equal(fsm.getSnapshot().isAwake, true);

    const turn1 = fsm.beginTurn();
    assert.equal(fsm.transition('LISTENING', undefined, { turnId: turn1 }), true);
    assert.equal(fsm.transition('TRANSCRIBING', { partialTranscript: 'Hello' }, { turnId: turn1 }), true);
    assert.equal(fsm.transition('THINKING', { committedTranscript: 'Hello Vision' }, { turnId: turn1 }), true);
    assert.equal(fsm.transition('RESPONDING', undefined, { turnId: turn1 }), true);
    assert.equal(fsm.transition('SPEAKING', undefined, { turnId: turn1 }), true);

    // Interruption invalidates turn1
    const turn2 = fsm.interrupt('user interrupted');
    assert.ok(turn2 > turn1);
    assert.equal(fsm.getSnapshot().state, 'INTERRUPTED');
    assert.equal(fsm.transition('AWAKE', undefined, { turnId: turn1 }), false);
    assert.equal(fsm.transition('LISTENING', undefined, { turnId: turn2 }), true);

    assert.equal(fsm.transition('SLEEPING'), true);
    assert.equal(fsm.transition('STANDBY'), true);
    assert.equal(fsm.getSnapshot().isDormant, true);
  });
});

describe('SpeechPrep', () => {
  it('strips Markdown, code blocks, URLs, citations, and VISION tags while keeping pauses', () => {
    const input = [
      '[[VISION_EXPR:{"shape":"atomic_core"}]]',
      '# Heading',
      'Check **this** `snippet` [source](https://example.com) [1, 2] https://foo.bar/baz.',
      '```ts\nconst x = 1;\n```',
      '- Point one.',
      '- Point two!',
    ].join('\n');

    const prepared = prepareTextForSpeech(input);
    assert.equal(prepared.includes('VISION_EXPR'), false);
    assert.equal(prepared.includes('```'), false);
    assert.equal(prepared.includes('https://'), false);
    assert.equal(prepared.includes('[1, 2]'), false);
    assert.equal(prepared.includes('**'), false);
    assert.equal(prepared.includes('`'), false);
    assert.match(prepared, /Heading/);
    assert.match(prepared, /Check this snippet source\./);
    assert.match(prepared, /Point one\. Point two!/);
  });

  it('defaults to bm_george British male and switches to verified Hindi voice only for Devanagari', () => {
    const en = resolveKokoroVoiceForText('Good evening, sir.', DEFAULT_SETTINGS.voice.kokoro);
    assert.equal(en.voice, 'bm_george');
    assert.equal(en.langCode, 'b');

    assert.equal(hasDevanagariScript('नमस्ते'), true);
    assert.equal(hasDevanagariScript('Hello world'), false);

    const hi = resolveKokoroVoiceForText('नमस्ते, मैं विज़न हूँ।', DEFAULT_SETTINGS.voice.kokoro);
    assert.equal(hi.voice, 'hm_omega');
    assert.equal(hi.langCode, 'h');

    const noAuto = resolveKokoroVoiceForText('नमस्ते', {
      ...DEFAULT_SETTINGS.voice.kokoro,
      autoDetectScript: false,
    });
    assert.equal(noAuto.voice, 'bm_george');
    assert.equal(noAuto.langCode, 'b');
  });

  it('splits long answers cleanly without losing trailing words', () => {
    const text =
      'First sentence is clear and calm. Second sentence adds helpful technical context about local speech synthesis. Third sentence finishes smoothly with final instructions!';
    const chunks = splitSpeechChunks(text, 75);
    assert.ok(chunks.length >= 3);
    assert.equal(chunks.join(' '), text);
    assert.ok(chunks[chunks.length - 1].endsWith('final instructions!'));
  });
});

describe('LocalSpeechRecognizer wake-word helpers', () => {
  it('matches standalone wake phrase VISION and strips leading wake phrase cleanly', () => {
    assert.equal(matchesWakePhrase('VISION', 'VISION'), true);
    assert.equal(matchesWakePhrase('Hey Vision, open YouTube.', 'VISION'), true);
    assert.equal(matchesWakePhrase('This revision looks good', 'VISION'), false);
    assert.equal(matchesWakePhrase('Television is loud', 'VISION'), false);
    assert.equal(stripLeadingWakePhrase('Hey Vision, what is the weather?', 'VISION'), 'what is the weather?');
    assert.equal(stripLeadingWakePhrase('Vision.', 'VISION'), '');
  });
});

describe('KokoroAudioPlayer duplicate guard', () => {
  it('prevents duplicate playback of identical replies within the dedupe window', () => {
    const player = new KokoroAudioPlayer();
    assert.equal(player.shouldSkipDuplicate('turn-1::hello', 2000), false);
    assert.equal(player.shouldSkipDuplicate('turn-1::hello', 2000), true);
    assert.equal(player.shouldSkipDuplicate('turn-2::hello', 2000), false);
    assert.equal(player.getPlaybackPhase(), 'idle');
  });
});

describe('Kokoro bridge URL security validation', () => {
  it('allows loopback HTTP/HTTPS and remote HTTPS, while rejecting insecure remote HTTP and SSRF IPs', () => {
    assert.equal(validateKokoroBridgeUrl('http://127.0.0.1:8880').ok, true);
    assert.equal(validateKokoroBridgeUrl('http://localhost:8880').ok, true);
    assert.equal(validateKokoroBridgeUrl('https://kokoro-win.example.ts.net').ok, true);
    assert.equal(validateKokoroBridgeUrl('http://kokoro-win.example.com').ok, false);
    assert.equal(validateKokoroBridgeUrl('https://169.254.169.254').ok, false);
    assert.equal(validateKokoroBridgeUrl('https://192.168.1.50:8880').ok, false);
    assert.equal(validateKokoroBridgeUrl('not-a-url').ok, false);
  });
});

describe('SentenceChunker', () => {
  it('chunks streaming tokens cleanly on sentence boundaries', () => {
    const chunker = new SentenceChunker();
    const out1 = chunker.push('Hello there, how can I help you today? ');
    assert.equal(out1.length, 1);
    assert.equal(out1[0], 'Hello there, how can I help you today?');

    const out2 = chunker.push('I am ready');
    assert.equal(out2.length, 0);
    assert.equal(chunker.flush(), 'I am ready');
  });
});

describe('WakeStandbyController intent detection', () => {
  it('matches explicit standby commands without false-positiving on questions', () => {
    assert.equal(isExplicitStandbyCommand('go to sleep'), true);
    assert.equal(isExplicitStandbyCommand('Vision, go to standby.'), true);
    assert.equal(isExplicitStandbyCommand('sleep'), true);
    assert.equal(isExplicitStandbyCommand('good night vision'), true);
    assert.equal(isExplicitStandbyCommand('Stop listening'), true);
    assert.equal(isExplicitStandbyCommand('Why do humans need sleep?'), false);
    assert.equal(isExplicitStandbyCommand('How does standby mode save battery?'), false);
  });

  it('matches explicit interrupt/stop commands without blocking normal questions', () => {
    assert.equal(isExplicitInterruptCommand('stop'), true);
    assert.equal(isExplicitInterruptCommand('Vision, stop!'), true);
    assert.equal(isExplicitInterruptCommand('stop talking'), true);
    assert.equal(isExplicitInterruptCommand('be quiet'), true);
    assert.equal(isExplicitInterruptCommand('wait'), true);
    assert.equal(isExplicitInterruptCommand('cancel'), true);
    assert.equal(isExplicitInterruptCommand('How do I stop procrastinating?'), false);
    assert.equal(isExplicitInterruptCommand('Tell me about bus stops'), false);
  });

  it('suppresses speaker echo without ever blocking stop or go to sleep commands', () => {
    const spoken = 'Good evening, I am running locally and ready to help with your research today.';
    assert.equal(isEchoOfSpokenText('running locally and ready to help', spoken), true);
    assert.equal(isEchoOfSpokenText('ready to help with your research', spoken), true);
    assert.equal(isEchoOfSpokenText('stop', spoken), false);
    assert.equal(isEchoOfSpokenText('go to sleep', spoken), false);
    assert.equal(isEchoOfSpokenText('what is the weather in Delhi', spoken), false);
  });
});
