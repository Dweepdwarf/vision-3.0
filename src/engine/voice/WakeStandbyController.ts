import type { WakeWordCapability } from './types';

/**
 * Honest Wake & Standby controller.
 * Offline always-on wake-word detection ("VISION") requires a dedicated local
 * wake-word runtime (e.g. Porcupine/openWakeWord in native Electron). In web
 * preview, VISION strictly uses manual Wake/Standby controls and never fakes
 * background wake-word listening or falls back to browser speech APIs.
 */
export class WakeStandbyController {
  private inactivityTimer: number | null = null;

  public getCapability(): WakeWordCapability {
    const hasElectronBridge =
      typeof window !== 'undefined' &&
      Boolean((window as unknown as { visionDesktop?: unknown }).visionDesktop);

    if (hasElectronBridge) {
      return {
        supported: false,
        mode: 'offline_native_required',
        statusLabel: 'Native Wake Engine Not Installed',
        explanation:
          'Local always-on wake-word detection requires installing a local offline wake-word engine (e.g. openWakeWord or Porcupine) in the Electron desktop runtime. Use the Wake / Standby button in the meantime.',
      };
    }

    return {
      supported: false,
      mode: 'manual_only',
      statusLabel: 'Manual Wake Only (Web Preview)',
      explanation:
        'Continuous offline wake-word detection ("VISION") is not bundled in web preview. Use the Wake / Standby button to wake VISION; voice output runs locally through Kokoro-82M with no cloud voice APIs.',
    };
  }

  public scheduleInactivityStandby(timeoutSec: number, onExpire: () => void): void {
    this.clearInactivityTimer();
    const safeMs = Math.max(15_000, Math.min(600_000, Math.round(timeoutSec * 1000)));
    this.inactivityTimer = window.setTimeout(() => {
      this.inactivityTimer = null;
      onExpire();
    }, safeMs);
  }

  public clearInactivityTimer(): void {
    if (this.inactivityTimer !== null) {
      window.clearTimeout(this.inactivityTimer);
      this.inactivityTimer = null;
    }
  }

  public dispose(): void {
    this.clearInactivityTimer();
  }
}

/**
 * Checks whether a committed transcript is an explicit standalone standby/sleep
 * intent (never triggers on questions like "Why do humans need sleep?").
 */
export function isExplicitStandbyCommand(transcript: string): boolean {
  const clean = transcript
    .toLowerCase()
    .replace(/[.!?,;:'"]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return false;
  // Never trigger on questions
  if (/^(why|what|how|when|where|who|can|could|should|is|are|do|does)\b/.test(clean)) {
    return false;
  }
  const exact = new Set([
    'go to sleep',
    'vision go to sleep',
    'go back to sleep',
    'vision go back to sleep',
    'sleep',
    'vision sleep',
    'sleep now',
    'go to standby',
    'vision go to standby',
    'back to standby',
    'standby',
    'enter standby',
    'stop listening',
    'end conversation',
    'thats all',
    'that is all',
    'goodnight',
    'good night',
    'goodnight vision',
    'good night vision',
    'go dormant',
    'so jao',
  ]);
  return exact.has(clean);
}

/**
 * Checks whether a transcript is an explicit interrupt / stop command so the user
 * can cut VISION off mid-sentence or mid-thought without sending "stop" to the AI.
 */
export function isExplicitInterruptCommand(transcript: string): boolean {
  const clean = transcript
    .toLowerCase()
    .replace(/[.!?,;:'"]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return false;
  if (/^(why|what|how|when|where|who|can|could|should|is|are|do|does)\b/.test(clean)) {
    return false;
  }
  const exact = new Set([
    'stop',
    'vision stop',
    'stop vision',
    'hey vision stop',
    'ok stop',
    'okay stop',
    'stop talking',
    'stop speaking',
    'vision stop talking',
    'vision stop speaking',
    'please stop',
    'cancel',
    'vision cancel',
    'hold on',
    'wait',
    'vision wait',
    'wait a second',
    'pause',
    'quiet',
    'be quiet',
    'shut up',
    'enough',
    'never mind',
    'nevermind',
    'ruko',
    'bas',
    'chup',
  ]);
  return exact.has(clean);
}

/**
 * Returns true when a recognized transcript closely matches text VISION is currently
 * speaking aloud (speaker echo suppression). Never flags explicit "stop" or "go to sleep"
 * commands so interruptions always break through.
 */
export function isEchoOfSpokenText(transcript: string, spokenText: string): boolean {
  const spoken = spokenText
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const heard = transcript
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!spoken || !heard) return false;
  if (isExplicitInterruptCommand(heard) || isExplicitStandbyCommand(heard)) {
    return false;
  }
  if (heard.length >= 6 && spoken.includes(heard)) return true;

  const spokenWords = new Set(spoken.split(' ').filter((w) => w.length >= 3));
  const heardWords = heard.split(' ').filter((w) => w.length >= 3);
  if (heardWords.length < 2 || spokenWords.size === 0) return false;
  let matches = 0;
  for (const w of heardWords) {
    if (spokenWords.has(w)) matches += 1;
  }
  return matches / heardWords.length >= 0.72;
}

