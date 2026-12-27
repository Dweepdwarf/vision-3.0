/**
 * Browser Web Speech Synthesis (speechSynthesis) fallback so VISION always speaks
 * aloud even when ElevenLabs is unconfigured, offline, rate-limited, or returns
 * an HTTP error. Supports natural voice selection by language, speed/volume
 * control, real boundary progress callbacks with an estimated timer fallback,
 * and instant interruption cancellation.
 */

export interface BrowserSpeakOptions {
  text: string;
  language?: string;
  voiceURI?: string;
  rate?: number;
  volume?: number;
  onStart?: () => void;
  onProgress?: (ratio: number) => void;
  onEnd?: () => void;
  onError?: (reason: string) => void;
}

export interface BrowserSpeakHandle {
  cancel: () => void;
  isActive: () => boolean;
}

let activeToken = 0;
let activeTimer = 0;

export function isBrowserSpeechAvailable(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  );
}

export function listBrowserVoices(): SpeechSynthesisVoice[] {
  if (!isBrowserSpeechAvailable()) return [];
  try {
    return window.speechSynthesis.getVoices() ?? [];
  } catch {
    return [];
  }
}

/**
 * Selects the highest-quality natural SpeechSynthesisVoice matching the
 * user's preferred language (`en-US`, `en-IN`, `hi-IN`, etc.).
 */
export function selectBestBrowserVoice(
  voices: SpeechSynthesisVoice[],
  preferredLang = 'en-US',
): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  const target = preferredLang.toLowerCase();
  const base = target.split('-')[0];

  const exact = voices.filter((v) => v.lang.toLowerCase() === target);
  const sameBase = voices.filter((v) => v.lang.toLowerCase().startsWith(base));
  const pool = exact.length > 0 ? exact : sameBase.length > 0 ? sameBase : voices;

  const qualityScore = (v: SpeechSynthesisVoice): number => {
    const name = v.name.toLowerCase();
    let score = 0;
    if (v.localService) score += 1;
    if (v.lang.toLowerCase() === target) score += 6;
    else if (v.lang.toLowerCase().startsWith(base)) score += 3;
    if (/natural|neural|online|premium|enhanced/i.test(name)) score += 8;
    if (/google|microsoft/i.test(name)) score += 4;
    if (/daniel|george|oliver|arthur|brian|ryan|guy|andrew|samantha|aria|emma|ava|rishi|lekha|neerja|prabhat/i.test(name)) {
      score += 5;
    }
    if (/espeak|compact/i.test(name)) score -= 5;
    return score;
  };

  let best = pool[0];
  let bestScore = qualityScore(best);
  for (let i = 1; i < pool.length; i++) {
    const s = qualityScore(pool[i]);
    if (s > bestScore) {
      best = pool[i];
      bestScore = s;
    }
  }
  return best;
}

export function stopBrowserSpeech(): void {
  activeToken += 1;
  if (activeTimer) {
    window.clearInterval(activeTimer);
    activeTimer = 0;
  }
  if (isBrowserSpeechAvailable()) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

export function speakWithBrowserTTS(opts: BrowserSpeakOptions): BrowserSpeakHandle {
  const cleanText = opts.text.trim();
  if (!cleanText || !isBrowserSpeechAvailable()) {
    opts.onError?.('Browser speech synthesis is unavailable.');
    return { cancel: () => undefined, isActive: () => false };
  }

  stopBrowserSpeech();
  const token = activeToken;
  let active = true;

  const cleanupTimer = () => {
    if (activeTimer) {
      window.clearInterval(activeTimer);
      activeTimer = 0;
    }
  };

  const finish = (cb?: () => void) => {
    if (!active || token !== activeToken) return;
    active = false;
    cleanupTimer();
    cb?.();
  };

  const utter = new SpeechSynthesisUtterance(cleanText);
  const lang = opts.language || 'en-US';
  utter.lang = lang;
  utter.rate = Math.min(1.5, Math.max(0.7, opts.rate ?? 1.0));
  utter.volume = Math.min(1.0, Math.max(0, opts.volume ?? 1.0));
  utter.pitch = 0.96;

  try {
    const voices = window.speechSynthesis.getVoices();
    const explicit = opts.voiceURI
      ? voices.find((v) => v.voiceURI === opts.voiceURI)
      : undefined;
    const chosen = explicit ?? selectBestBrowserVoice(voices, lang);
    if (chosen) utter.voice = chosen;
  } catch {
    // use browser default voice
  }

  // Estimate duration as backup so word reveal progresses smoothly even on voices without onboundary
  const words = cleanText.split(/\s+/).filter(Boolean).length;
  const estDurationMs = Math.max(1200, (words / (2.6 * utter.rate)) * 1000);
  let startedAt = 0;
  let sawBoundary = false;

  utter.onstart = () => {
    if (!active || token !== activeToken) return;
    startedAt = performance.now();
    opts.onStart?.();
    cleanupTimer();
    activeTimer = window.setInterval(() => {
      if (!active || token !== activeToken) {
        cleanupTimer();
        return;
      }
      if (!sawBoundary && startedAt > 0) {
        const ratio = Math.min(0.96, (performance.now() - startedAt) / estDurationMs);
        opts.onProgress?.(ratio);
      }
    }, 90);
  };

  utter.onboundary = (ev) => {
    if (!active || token !== activeToken) return;
    if (typeof ev.charIndex === 'number' && cleanText.length > 0) {
      sawBoundary = true;
      opts.onProgress?.(Math.min(0.99, Math.max(0, ev.charIndex / cleanText.length)));
    }
  };

  utter.onend = () => {
    opts.onProgress?.(1);
    finish(opts.onEnd);
  };

  utter.onerror = (ev) => {
    // 'canceled' and 'interrupted' are intentional stops, not errors
    if (ev.error === 'canceled' || ev.error === 'interrupted') {
      finish();
      return;
    }
    finish(() => opts.onError?.(`Browser speech error: ${ev.error}`));
  };

  try {
    // Chrome workaround: resume paused synthesis queue before speaking
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
    }
    window.speechSynthesis.speak(utter);
    // Some browsers do not fire onstart synchronously or skip it on short utterances
    window.setTimeout(() => {
      if (active && token === activeToken && startedAt === 0 && window.speechSynthesis.speaking) {
        startedAt = performance.now();
        opts.onStart?.();
      }
    }, 120);
  } catch (err) {
    finish(() => opts.onError?.(err instanceof Error ? err.message : 'Unable to speak.'));
  }

  return {
    cancel: () => {
      if (token === activeToken) {
        active = false;
        stopBrowserSpeech();
      }
    },
    isActive: () => active && token === activeToken,
  };
}
