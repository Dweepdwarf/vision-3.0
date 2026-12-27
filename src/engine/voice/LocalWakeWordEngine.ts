import { normalizeSpeechText } from '../../utils/voiceCommands';
import type { WakeEngineKind } from './types';

export interface WakeMatchResult {
  detected: boolean;
  confidence: number;
  matchedPhrase: string;
  remainder: string;
  suppressedReason?: 'cooldown' | 'self_output' | 'disabled' | 'no_match';
}

export interface ExternalWakeDetector {
  kind: 'external_openwakeword' | 'external_porcupine';
  start: (onDetected: (confidence: number) => void) => Promise<boolean>;
  stop: () => Promise<void> | void;
}

const PHONETIC_VISION_VARIANTS = [
  'vision',
  'vijen',
  'vijin',
  'vishen',
  'bhision',
  'bishan',
  'vission',
  'vizion',
  'veezion',
  'vijan',
  'vizhan',
];

/**
 * Local-only wake-word detection engine.
 * - Zero cloud AI upload during standby.
 * - Matches default "VISION" (including Indian English / Hindi-accented phonetic
 *   variants) or any custom wake phrase configured by the user.
 * - Applies refractory cooldown (prevents double-triggering from one utterance)
 *   and suppresses triggers caused by VISION's own speaker output unless the
 *   user clearly speaks a stop/interrupt wake command.
 * - Supports plugging in native openWakeWord or Porcupine detectors on desktop.
 */
export class LocalWakeWordEngine {
  private wakePhrase = 'VISION';
  private enabled = true;
  private sensitivity = 0.65;
  private cooldownMs = 2200;
  private lastTriggerAt = 0;
  private externalDetector: ExternalWakeDetector | null = null;
  private cloudAudioBytesDuringStandby = 0;

  public configure(opts: {
    wakePhrase?: string;
    enabled?: boolean;
    sensitivity?: number;
    cooldownMs?: number;
  }): void {
    if (typeof opts.wakePhrase === 'string' && opts.wakePhrase.trim()) {
      this.wakePhrase = opts.wakePhrase.trim();
    }
    if (typeof opts.enabled === 'boolean') this.enabled = opts.enabled;
    if (typeof opts.sensitivity === 'number') {
      this.sensitivity = Math.max(0.1, Math.min(1, opts.sensitivity));
    }
    if (typeof opts.cooldownMs === 'number') {
      this.cooldownMs = Math.max(500, Math.min(8000, opts.cooldownMs));
    }
  }

  public registerExternalDetector(detector: ExternalWakeDetector | null): void {
    this.externalDetector = detector;
  }

  public getKind(): WakeEngineKind {
    if (this.externalDetector) return this.externalDetector.kind;
    return 'local_speech_vad';
  }

  public getCloudAudioBytesDuringStandby(): number {
    return this.cloudAudioBytesDuringStandby;
  }

  public evaluateTranscript(
    transcript: string,
    opts?: { nowMs?: number; visionSpeaking?: boolean; bypassCooldown?: boolean },
  ): WakeMatchResult {
    const now = opts?.nowMs ?? Date.now();
    if (!this.enabled) {
      return { detected: false, confidence: 0, matchedPhrase: '', remainder: transcript, suppressedReason: 'disabled' };
    }

    const raw = transcript.trim();
    if (!raw) {
      return { detected: false, confidence: 0, matchedPhrase: '', remainder: '', suppressedReason: 'no_match' };
    }

    const normPhrase = normalizeSpeechText(this.wakePhrase || 'vision');
    const candidates =
      normPhrase === 'vision'
        ? this.sensitivity >= 0.55
          ? PHONETIC_VISION_VARIANTS
          : ['vision', 'vission', 'vizion']
        : [normPhrase];

    const escaped = candidates.map((c) => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
    const rx = new RegExp(
      `(?:^|\\b)(?:hey|ok|okay|hi|hello|yo|suno|arey)?\\s*(${escaped})\\b[,.:;!?\\s-]*`,
      'i',
    );
    const match = raw.match(rx);
    if (!match || match.index === undefined) {
      return { detected: false, confidence: 0, matchedPhrase: '', remainder: raw, suppressedReason: 'no_match' };
    }

    const matchedWord = (match[1] || '').toLowerCase();
    const confidence = matchedWord === normPhrase ? 0.96 : 0.78;
    const remainder = raw.slice(match.index + match[0].length).trim();

    // Prevent VISION's own output from looping unless user speaks an explicit stop/interrupt command
    if (opts?.visionSpeaking) {
      const explicitInterrupt = /\b(stop|quiet|wait|hold on|ruko|cancel|pause|shut up|listen)\b/i.test(remainder);
      if (!explicitInterrupt) {
        return {
          detected: false,
          confidence,
          matchedPhrase: matchedWord,
          remainder,
          suppressedReason: 'self_output',
        };
      }
    }

    if (!opts?.bypassCooldown && this.lastTriggerAt > 0 && now - this.lastTriggerAt < this.cooldownMs) {
      return {
        detected: false,
        confidence,
        matchedPhrase: matchedWord,
        remainder,
        suppressedReason: 'cooldown',
      };
    }

    this.lastTriggerAt = now;
    return {
      detected: true,
      confidence,
      matchedPhrase: matchedWord,
      remainder,
    };
  }

  public resetCooldown(): void {
    this.lastTriggerAt = 0;
  }
}
