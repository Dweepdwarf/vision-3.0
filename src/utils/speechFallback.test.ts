import assert from 'node:assert/strict';
import test from 'node:test';
import { selectBestBrowserVoice } from './speechFallback';

function makeVoice(name: string, lang: string, localService = true): SpeechSynthesisVoice {
  return {
    name,
    lang,
    localService,
    default: false,
    voiceURI: `${name}-${lang}`,
  };
}

test('selectBestBrowserVoice prefers natural voices matching exact language', () => {
  const voices = [
    makeVoice('espeak english', 'en-US', true),
    makeVoice('Google US English', 'en-US', false),
    makeVoice('Microsoft Aria Online (Natural)', 'en-US', false),
    makeVoice('Google हिन्दी', 'hi-IN', false),
    makeVoice('Microsoft Neerja Online (Natural)', 'en-IN', false),
  ];

  assert.equal(
    selectBestBrowserVoice(voices, 'en-US')?.name,
    'Microsoft Aria Online (Natural)',
  );
  assert.equal(selectBestBrowserVoice(voices, 'hi-IN')?.name, 'Google हिन्दी');
  assert.equal(
    selectBestBrowserVoice(voices, 'en-IN')?.name,
    'Microsoft Neerja Online (Natural)',
  );
  assert.equal(selectBestBrowserVoice([], 'en-US'), null);
});
