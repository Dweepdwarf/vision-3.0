import type { KokoroLangCode, KokoroSettings } from '../../types/vision';
import { VERIFIED_KOKORO_VOICES } from '../../utils/defaults';

/**
 * Strips Markdown formatting, code blocks, URLs, citations, and internal VISION
 * control markers while preserving punctuation and natural spoken pauses.
 */
export function prepareTextForSpeech(raw: string): string {
  if (!raw) return '';

  let text = raw
    // Internal VISION control tags must never be spoken
    .replace(/\[\[VISION_[A-Z_]+:[\s\S]*?\]\]/g, ' ')
    // Fenced code blocks -> brief natural omission instead of reading raw syntax
    .replace(/```[\s\S]*?```/g, ' ')
    // Inline code backticks (keep the readable identifier/word)
    .replace(/`([^`\n]+)`/g, '$1')
    // Markdown images ![alt](url) -> omit
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    // Markdown links [label](url) -> keep visible label
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    // Bare URLs (preserve trailing sentence punctuation)
    .replace(/https?:\/\/[^\s]*[^\s.,;:!?)]/gi, ' ')
    .replace(/\bwww\.[^\s]*[^\s.,;:!?)]/gi, ' ')
    // Numeric citation markers like [1], [2, 3], [1][2]
    .replace(/\[\d+(?:\s*[,–-]\s*\d+)*\]/g, '')
    // HTML tags
    .replace(/<[^>]+>/g, ' ')
    // Headings & blockquote prefixes
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    // Bullet/numbered list markers -> natural pause
    .replace(/^\s*(?:[-*+]|\d+[.)])\s+/gm, '')
    // Horizontal rules
    .replace(/^\s*[-*_]{3,}\s*$/gm, ' ')
    // Bold / italic / strikethrough markers (keep text inside)
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(\*|_)(.*?)\1/g, '$2')
    .replace(/~~(.*?)~~/g, '$1')
    // Table pipes
    .replace(/\|/g, ', ')
    // Collapse stray markdown asterisks/underscores/hashes
    .replace(/[*_~#]+/g, '')
    // Normalize repeated newlines into gentle sentence pause
    .replace(/\n{2,}/g, '. ')
    .replace(/\n/g, ' ')
    // Normalize duplicate punctuation caused by stripping
    .replace(/\s+([,.;:!?।])/g, '$1')
    .replace(/\.{2,}/g, '.')
    .replace(/,\s*\./g, '.')
    .replace(/\.\s*\./g, '.')
    .replace(/\s{2,}/g, ' ')
    .trim();

  // Avoid speaking stray leading punctuation
  text = text.replace(/^[,;:.]+\s*/, '').trim();
  return text;
}

/**
 * Returns true if the text contains Devanagari characters (used honestly to select
 * an official Kokoro Hindi voice when autoDetectScript is enabled).
 */
export function hasDevanagariScript(text: string): boolean {
  return /[\u0900-\u097F]/.test(text);
}

/**
 * Resolves the exact verified Kokoro voice and language code for a spoken chunk.
 * Never fakes multilingual support: Hindi uses official lang_code='h' voices only
 * when Devanagari script is actually present.
 */
export function resolveKokoroVoiceForText(
  text: string,
  settings: Pick<KokoroSettings, 'voiceId' | 'hindiVoiceId' | 'autoDetectScript'>,
): { voice: string; langCode: KokoroLangCode } {
  const defaultVoice =
    VERIFIED_KOKORO_VOICES.find((v) => v.id === settings.voiceId) ?? VERIFIED_KOKORO_VOICES[0];

  if (settings.autoDetectScript && hasDevanagariScript(text)) {
    const hindiVoice =
      VERIFIED_KOKORO_VOICES.find((v) => v.id === settings.hindiVoiceId && v.langCode === 'h') ??
      VERIFIED_KOKORO_VOICES.find((v) => v.langCode === 'h');
    if (hindiVoice) {
      return { voice: hindiVoice.id, langCode: 'h' };
    }
  }

  return { voice: defaultVoice.id, langCode: defaultVoice.langCode };
}

/**
 * Splits prepared speech text into ordered, natural chunks so Kokoro-82M starts
 * playing quickly while never cutting off the end of long answers.
 */
export function splitSpeechChunks(text: string, maxChunkChars = 260): string[] {
  const clean = text.trim();
  if (!clean) return [];
  if (clean.length <= maxChunkChars) return [clean];

  const sentences = clean.match(/[^.!?।]+(?:[.!?।]+|$)/g) ?? [clean];
  const chunks: string[] = [];
  let current = '';

  const pushLongSegment = (segment: string) => {
    let remaining = segment.trim();
    while (remaining.length > maxChunkChars) {
      let cut = remaining.lastIndexOf(', ', maxChunkChars);
      if (cut < Math.floor(maxChunkChars * 0.45)) {
        cut = remaining.lastIndexOf(' ', maxChunkChars);
      }
      if (cut < 40) cut = maxChunkChars;
      const head = remaining.slice(0, cut).trim();
      if (head) chunks.push(head);
      remaining = remaining.slice(cut).replace(/^,\s*/, '').trim();
    }
    if (remaining) chunks.push(remaining);
  };

  for (const rawSentence of sentences) {
    const sentence = rawSentence.trim();
    if (!sentence) continue;

    if (!current) {
      if (sentence.length <= maxChunkChars) {
        current = sentence;
      } else {
        pushLongSegment(sentence);
      }
      continue;
    }

    if (`${current} ${sentence}`.length <= maxChunkChars) {
      current = `${current} ${sentence}`;
    } else {
      chunks.push(current);
      if (sentence.length <= maxChunkChars) {
        current = sentence;
      } else {
        current = '';
        pushLongSegment(sentence);
      }
    }
  }

  if (current) chunks.push(current);
  return chunks;
}
