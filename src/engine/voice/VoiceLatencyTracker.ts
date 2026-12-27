import type { VoiceLatencySnapshot } from './types';

/**
 * Honest real-time latency telemetry using monotonic performance.now().
 * Returns null for any metric that has not been genuinely measured yet.
 */
export class VoiceLatencyTracker {
  private marks = new Map<string, number>();
  private wakeAckLatencyMs: number | null = null;
  private speechOnsetLatencyMs: number | null = null;
  private firstTokenLatencyMs: number | null = null;
  private firstAudioLatencyMs: number | null = null;
  private interruptionLatencyMs: number | null = null;
  private samplesCount = 0;

  private now(): number {
    return typeof performance !== 'undefined' ? performance.now() : Date.now();
  }

  public mark(label: 'wake' | 'ack' | 'speech_onset' | 'prompt_sent' | 'first_token' | 'first_audio' | 'interrupt_req' | 'interrupt_done'): void {
    const t = this.now();
    this.marks.set(label, t);

    if (label === 'ack' && this.marks.has('wake')) {
      this.wakeAckLatencyMs = Math.max(0, Math.round(t - this.marks.get('wake')!));
      this.samplesCount += 1;
    }
    if (label === 'first_token' && this.marks.has('prompt_sent')) {
      this.firstTokenLatencyMs = Math.max(0, Math.round(t - this.marks.get('prompt_sent')!));
      this.samplesCount += 1;
    }
    if (label === 'first_audio' && this.marks.has('prompt_sent')) {
      this.firstAudioLatencyMs = Math.max(0, Math.round(t - this.marks.get('prompt_sent')!));
      this.samplesCount += 1;
    }
    if (label === 'interrupt_done' && this.marks.has('interrupt_req')) {
      this.interruptionLatencyMs = Math.max(0, Math.round(t - this.marks.get('interrupt_req')!));
      this.samplesCount += 1;
    }
    if (label === 'speech_onset' && this.marks.has('ack')) {
      this.speechOnsetLatencyMs = Math.max(0, Math.round(t - this.marks.get('ack')!));
    }
  }

  public getSnapshot(): VoiceLatencySnapshot {
    return {
      wakeAckLatencyMs: this.wakeAckLatencyMs,
      speechOnsetLatencyMs: this.speechOnsetLatencyMs,
      firstTokenLatencyMs: this.firstTokenLatencyMs,
      firstAudioLatencyMs: this.firstAudioLatencyMs,
      interruptionLatencyMs: this.interruptionLatencyMs,
      samplesCount: this.samplesCount,
    };
  }

  public reset(): void {
    this.marks.clear();
    this.wakeAckLatencyMs = null;
    this.speechOnsetLatencyMs = null;
    this.firstTokenLatencyMs = null;
    this.firstAudioLatencyMs = null;
    this.interruptionLatencyMs = null;
    this.samplesCount = 0;
  }
}
