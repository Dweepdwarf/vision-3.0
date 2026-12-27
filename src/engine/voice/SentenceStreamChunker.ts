/**
 * Incremental streaming sentence/phrase chunker for ultra-low-latency TTS.
 * Emits natural, complete phrases as tokens stream from OpenRouter/NVIDIA so
 * ElevenLabs begins speaking immediately instead of waiting for the full reply.
 * Preserves abbreviations ("Dr.", "Mr.", "e.g.") and Hindi danda ("।").
 */
const ABBREVIATION_RX = /\b(?:mr|mrs|ms|dr|prof|sr|jr|st|vs|etc|e\.g|i\.e)\.\s*$/i;

export class SentenceStreamChunker {
  private buffer = '';
  private emittedCount = 0;
  private minFirstChunkChars: number;
  private minLaterChunkChars: number;
  private maxChunkChars: number;

  constructor(opts?: {
    minFirstChunkChars?: number;
    minLaterChunkChars?: number;
    maxChunkChars?: number;
  }) {
    this.minFirstChunkChars = opts?.minFirstChunkChars ?? 22;
    this.minLaterChunkChars = opts?.minLaterChunkChars ?? 42;
    this.maxChunkChars = opts?.maxChunkChars ?? 220;
  }

  public push(delta: string): string[] {
    if (!delta) return [];
    this.buffer += delta;
    const chunks: string[] = [];

    while (this.buffer.length > 0) {
      const minChars = this.emittedCount === 0 ? this.minFirstChunkChars : this.minLaterChunkChars;
      const cutIdx = this.findCutIndex(this.buffer, minChars);
      if (cutIdx === -1) break;
      const piece = this.buffer.slice(0, cutIdx).trim();
      this.buffer = this.buffer.slice(cutIdx).trimStart();
      if (piece.length > 0) {
        this.emittedCount += 1;
        chunks.push(piece);
      }
    }

    return chunks;
  }

  public flush(): string[] {
    const rest = this.buffer.trim();
    this.buffer = '';
    if (!rest) return [];
    this.emittedCount += 1;
    return [rest];
  }

  public reset(): void {
    this.buffer = '';
    this.emittedCount = 0;
  }

  private findCutIndex(text: string, minChars: number): number {
    // 1a. Detect Hindi danda (।) and newlines once a short natural sentence exists
    for (let i = 6; i < text.length; i++) {
      const ch = text[i];
      if (ch === '।' || ch === '\n') {
        return i + 1;
      }
    }

    // 1b. Prefer complete English sentence boundary (., !, ?)
    for (let i = Math.max(0, minChars - 4); i < text.length; i++) {
      const ch = text[i];
      if ((ch === '.' || ch === '!' || ch === '?') && (i === text.length - 1 ? false : /\s/.test(text[i + 1]))) {
        const prefix = text.slice(0, i + 1);
        if (ch === '.' && ABBREVIATION_RX.test(prefix)) continue;
        if (prefix.trim().length >= minChars) return i + 1;
      }
    }

    // 2. For the very first phrase, allow a crisp comma/semicolon break once long enough
    if (this.emittedCount === 0 && text.length >= 64) {
      for (let i = 36; i < Math.min(text.length, 110); i++) {
        const ch = text[i];
        if ((ch === ',' || ch === ';' || ch === '—') && /\s/.test(text[i + 1] || '')) {
          return i + 1;
        }
      }
    }

    // 3. Hard ceiling split at nearest whitespace so long run-ons never stall speech
    if (text.length >= this.maxChunkChars) {
      const spaceIdx = text.lastIndexOf(' ', this.maxChunkChars);
      return spaceIdx > minChars ? spaceIdx : this.maxChunkChars;
    }

    return -1;
  }
}
