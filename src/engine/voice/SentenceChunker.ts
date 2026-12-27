/**
 * Incrementally splits streamed LLM text tokens into natural sentence/clause
 * chunks so local Kokoro-82M TTS can begin speaking before full completion.
 */
export class SentenceChunker {
  private buffer = '';
  private emittedCount = 0;

  public push(delta: string): string[] {
    if (!delta) return [];
    this.buffer += delta;
    const ready: string[] = [];

    // First chunk can flush sooner on a comma/semicolon after 40+ chars for ultra-low latency
    while (this.buffer.length > 0) {
      const minLen = this.emittedCount === 0 ? 28 : 44;
      const sentenceMatch = this.buffer.match(/[.!?।]+(?:\s+|$)/);
      if (sentenceMatch && sentenceMatch.index !== undefined) {
        const end = sentenceMatch.index + sentenceMatch[0].length;
        if (end >= minLen || this.buffer.length > end + 8) {
          const chunk = this.buffer.slice(0, end).trim();
          this.buffer = this.buffer.slice(end);
          if (chunk) {
            ready.push(chunk);
            this.emittedCount++;
          }
          continue;
        }
      }

      if (this.emittedCount === 0 && this.buffer.length >= 65) {
        const clauseIdx = this.buffer.search(/[,;:\n]/);
        if (clauseIdx >= 36) {
          const chunk = this.buffer.slice(0, clauseIdx + 1).trim();
          this.buffer = this.buffer.slice(clauseIdx + 1);
          if (chunk) {
            ready.push(chunk);
            this.emittedCount++;
          }
          continue;
        }
      }

      if (this.buffer.length >= 240) {
        const cut = this.buffer.lastIndexOf(' ', 220);
        if (cut > 80) {
          const chunk = this.buffer.slice(0, cut).trim();
          this.buffer = this.buffer.slice(cut + 1);
          if (chunk) {
            ready.push(chunk);
            this.emittedCount++;
          }
          continue;
        }
      }

      break;
    }

    return ready;
  }

  public flush(): string | null {
    const rest = this.buffer.trim();
    this.buffer = '';
    if (!rest) return null;
    this.emittedCount++;
    return rest;
  }

  public reset(): void {
    this.buffer = '';
    this.emittedCount = 0;
  }
}
