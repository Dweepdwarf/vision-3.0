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
import { KokoroAudioPlayer, validateAudioMagicBytes } from './KokoroAudioPlayer';
import { NoiseGateTracker } from './MicrophoneMonitor';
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

describe('validateAudioMagicBytes', () => {
  it('accepts valid WAV, MP3 (ID3 & frame sync), Ogg, and FLAC headers', () => {
    const wav = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x41, 0x56, 0x45]);
    assert.deepEqual(validateAudioMagicBytes(wav, 'audio/wav'), { valid: true, format: 'wav' });

    const id3 = new Uint8Array([0x49, 0x44, 0x33, 0x04, 0x00, 0x00, 0x00, 0x00]);
    assert.deepEqual(validateAudioMagicBytes(id3, 'audio/mpeg'), { valid: true, format: 'mp3' });

    const sync = new Uint8Array([0xff, 0xfb, 0x90, 0x64]);
    assert.deepEqual(validateAudioMagicBytes(sync, 'audio/mpeg'), { valid: true, format: 'mp3' });

    const ogg = new Uint8Array([0x4f, 0x67, 0x67, 0x53, 0x00, 0x02]);
    assert.deepEqual(validateAudioMagicBytes(ogg, 'audio/ogg'), { valid: true, format: 'ogg' });

    const flac = new Uint8Array([0x66, 0x4c, 0x61, 0x43, 0x00, 0x00]);
    assert.deepEqual(validateAudioMagicBytes(flac, 'audio/flac'), { valid: true, format: 'flac' });
  });

  it('rejects empty, JSON, HTML, and unrecognized tiny payloads', () => {
    assert.equal(validateAudioMagicBytes(new Uint8Array(0), 'audio/mpeg').valid, false);
    const jsonBytes = new TextEncoder().encode('{"error":"quota exceeded"}');
    assert.equal(validateAudioMagicBytes(jsonBytes, 'audio/mpeg').valid, false);
    const htmlBytes = new TextEncoder().encode('<!DOCTYPE html><html>error</html>');
    assert.equal(validateAudioMagicBytes(htmlBytes, 'audio/wav').valid, false);
    const tiny = new Uint8Array([0x01, 0x02, 0x03]);
    assert.equal(validateAudioMagicBytes(tiny, 'audio/mpeg').valid, false);
  });
});

describe('NoiseGateTracker', () => {
  it('ignores small ambient voices, room noise, and brief loud spikes while VISION speaks', () => {
    const gate = new NoiseGateTracker(450);

    // Small background voice / fan noise for 2 seconds while VISION speaks
    for (let t = 0; t <= 2000; t += 50) {
      const r = gate.update({
        rms: 0.14,
        mid: 0.12,
        low: 0.08,
        high: 0.05,
        intensity: 0.13,
        nowMs: t,
        sensitivity: 0.65,
        echoGuardActive: true,
      });
      assert.equal(r.speechOnset, false);
    }

    // Brief loud spike (e.g. door knock / cough lasting 200ms) while VISION speaks
    for (let t = 2100; t <= 2300; t += 50) {
      const r = gate.update({
        rms: 0.65,
        mid: 0.45,
        low: 0.2,
        high: 0.1,
        intensity: 0.6,
        nowMs: t,
        sensitivity: 0.65,
        echoGuardActive: true,
      });
      assert.equal(r.speechOnset, false);
    }

    // High-frequency hiss/click (non-vocal) even if sustained for 800ms
    for (let t = 3000; t <= 3800; t += 50) {
      const r = gate.update({
        rms: 0.7,
        mid: 0.08,
        low: 0.05,
        high: 0.75,
        intensity: 0.5,
        nowMs: t,
        sensitivity: 0.65,
        echoGuardActive: true,
      });
      assert.equal(r.speechOnset, false);
    }
  });

  it('fires speechOnset only after sustained loud vocal-band speech during echoGuard', () => {
    const gate = new NoiseGateTracker(450);
    let triggeredAt: number | null = null;
    for (let t = 0; t <= 900; t += 50) {
      const r = gate.update({
        rms: 0.62,
        mid: 0.48,
        low: 0.18,
        high: 0.1,
        intensity: 0.58,
        nowMs: t,
        sensitivity: 0.65,
        echoGuardActive: true,
      });
      if (r.speechOnset && triggeredAt === null) {
        triggeredAt = t;
      }
    }
    assert.ok(triggeredAt !== null && triggeredAt >= 550);
  });
});
