/**
 * Pure, testable helpers for local wake-phrase matching, transcript
 * deduplication, fast voice control intent parsing, and audio band smoothing.
 * Never calls cloud AI APIs.
 */

export type VoiceControlAction =
  | { type: 'enter_standby'; reason: 'sleep' | 'standby' | 'stop_listening' | 'end_conversation' | 'thats_all' }
  | { type: 'stop_speaking' }
  | { type: 'mute' }
  | { type: 'unmute' }
  | { type: 'go_back' }
  | { type: 'new_tab' }
  | { type: 'explain_page' }
  | { type: 'summarize_conversation' }
  | { type: 'switch_model_role'; role: 'primary' | 'fast' | 'reasoning' | 'coding' | 'nvidia' }
  | { type: 'open_chat' }
  | { type: 'close_chat' }
  | { type: 'search'; query: string }
  | { type: 'open_site'; target: string }
  | { type: 'none' };

export function normalizeSpeechText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s']/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Matches a configurable local wake phrase (default: "VISION"), including
 * common salutations ("hey vision", "ok vision", "hi vision") and strips
 * the wake prefix so the trailing command can be executed in the same breath.
 */
export function matchWakePhrase(
  transcript: string,
  wakePhrase = 'VISION',
): { detected: boolean; remainder: string } {
  const cleanPhrase = normalizeSpeechText(wakePhrase || 'vision');
  if (!cleanPhrase) return { detected: false, remainder: transcript.trim() };

  const raw = transcript.trim();
  if (!raw) return { detected: false, remainder: '' };

  const escaped = cleanPhrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(
    `(?:^|\\b)(?:hey|ok|okay|hi|hello|yo|listen|wake up)?\\s*${escaped}\\b[,.:;!?\\s-]*`,
    'i',
  );
  const match = raw.match(pattern);
  if (!match || match.index === undefined) {
    return { detected: false, remainder: raw };
  }

  const after = raw.slice(match.index + match[0].length).trim();
  return { detected: true, remainder: after };
}

/**
 * Intent-based detector for explicit commands that end continuous conversation
 * and transition VISION to standby. Strictly rejects informational questions or
 * sentences that merely mention "sleep" or "standby" (e.g. "Why do humans need
 * sleep?", "Tell me about standby power", "How much sleep should I get?").
 */
export function parseStandbyIntent(
  input: string,
): { matched: boolean; reason?: 'sleep' | 'standby' | 'stop_listening' | 'end_conversation' | 'thats_all' } {
  const raw = input.trim();
  if (!raw) return { matched: false };

  // Reject genuine questions immediately
  if (raw.includes('?')) {
    const politeQuestion = /^(?:can|could|would|will) you (?:please )?(?:go to (?:sleep|standby)|enter standby|stop listening|end (?:the |this )?conversation)\b/i;
    if (!politeQuestion.test(raw)) return { matched: false };
  }

  // Strip optional leading polite prefix or trailing polite/vocative suffix
  const norm = normalizeSpeechText(raw)
    .replace(/['’]/g, '')
    .replace(/^(?:please |ok |okay |hey |alright |all right |vision |now |just |you can |can you |could you |would you |i want you to )+/i, '')
    .replace(/(?: please| now| right now| for now| thanks| thank you| vision| buddy| mate)+$/i, '')
    .trim();

  if (!norm) return { matched: false };

  // Reject informational / conversational phrases containing sleep/standby/stop
  if (
    /^(?:why|what|what's|how|when|where|who|which|tell me|explain|describe|define|is |are |does |do |did |should |meaning of|about |facts about)\b/.test(
      norm,
    ) ||
    /\b(?:humans|people|babies|cats|dogs|animals|adults|kids|children|need sleep|lack of sleep|sleep deprivation|sleep cycle|sleep schedule|sleep quality|sleep mode on windows|standby mode on|standby power|standby generator|standby flight|standby ticket|standby list|benefits of sleep)\b/.test(
      norm,
    )
  ) {
    return { matched: false };
  }

  // Guard against overly long utterances that are unlikely to be pure standby commands
  const wordCount = norm.split(' ').filter(Boolean).length;
  if (wordCount > 7) return { matched: false };

  // Explicit sleep commands (English + Hinglish)
  if (
    /^(?:go to sleep|sleep|sleep mode|enter sleep(?: mode)?|go back to sleep|take a nap|rest now|good ?night|so jao|ab so jao)$/.test(
      norm,
    )
  ) {
    return { matched: true, reason: 'sleep' };
  }

  // Explicit standby commands
  if (
    /^(?:go to standby|enter standby(?: mode)?|standby(?: mode)?|stand by|switch to standby|return to standby|back to standby|pause conversation|pause listening)$/.test(
      norm,
    )
  ) {
    return { matched: true, reason: 'standby' };
  }

  // Explicit stop-listening commands
  if (
    /^(?:stop listening|quit listening|done listening|no more listening|turn off listening|stop voice(?: mode)?|exit voice(?: mode)?|sunna band karo)$/.test(
      norm,
    )
  ) {
    return { matched: true, reason: 'stop_listening' };
  }

  // Explicit end-conversation commands
  if (
    /^(?:end(?: the| this| our)? (?:conversation|chat|session|voice session|voice chat)|finish(?: the| this| our)? conversation|close(?: the| this)? voice(?: session| chat)?|we ?re done|we are done|i ?m done|i am done|bye(?: vision)?|goodbye|bas karo|bas)$/.test(
      norm,
    )
  ) {
    return { matched: true, reason: 'end_conversation' };
  }

  // Explicit closing phrases
  if (
    /^(?:that ?s all|that is all|that ?ll be all|that will be all|nothing else|that ?s it|all done|that covers it)$/.test(
      norm,
    )
  ) {
    return { matched: true, reason: 'thats_all' };
  }

  return { matched: false };
}

/**
 * Parses high-confidence direct voice controls so core browser/voice actions
 * respond instantaneously while general questions flow through the active AI model.
 */
export function parseVoiceControlAction(input: string): VoiceControlAction {
  const norm = normalizeSpeechText(input);
  if (!norm) return { type: 'none' };

  const standby = parseStandbyIntent(input);
  if (standby.matched && standby.reason) {
    return { type: 'enter_standby', reason: standby.reason };
  }

  if (
    /^(?:stop(?: speaking| talking| audio| voice| reading)?|be quiet|quiet|silence|cancel speech|shut up|pause speech)$/.test(
      norm,
    )
  ) {
    return { type: 'stop_speaking' };
  }
  if (/^(?:open|show|expand|view)(?: the)?(?: full)? (?:chat|conversation|thread|transcript)$/.test(norm)) {
    return { type: 'open_chat' };
  }
  if (/^(?:close|hide|collapse|minimize)(?: the)?(?: full)? (?:chat|conversation|thread|transcript)$/.test(norm)) {
    return { type: 'close_chat' };
  }
  if (/^(?:mute(?: mic| microphone| audio| voice)?|disable mic|turn off mic)$/.test(norm)) {
    return { type: 'mute' };
  }
  if (/^(?:unmute(?: mic| microphone| audio| voice)?|enable mic|turn on mic)$/.test(norm)) {
    return { type: 'unmute' };
  }
  if (/^(?:go back|navigate back|previous page|back)$/.test(norm)) {
    return { type: 'go_back' };
  }
  if (/^(?:open (?:a )?new tab|new tab|create (?:a )?tab)$/.test(norm)) {
    return { type: 'new_tab' };
  }
  if (
    /(?:explain|summari[sz]e|what is|what's) (?:this|the current) (?:page|website|article|tab)/.test(
      norm,
    )
  ) {
    return { type: 'explain_page' };
  }
  if (/(?:summari[sz]e|recap) (?:this|the|our) (?:conversation|chat|thread)/.test(norm)) {
    return { type: 'summarize_conversation' };
  }

  const modelMatch = norm.match(
    /(?:switch|change|use)(?: to)?(?: my| the)?\s+(primary|default|fast|quick|reasoning|reason|thinking|coding|code|nvidia)\s*model/,
  );
  if (modelMatch) {
    const rawRole = modelMatch[1];
    if (rawRole === 'primary' || rawRole === 'default') {
      return { type: 'switch_model_role', role: 'primary' };
    }
    if (rawRole === 'fast' || rawRole === 'quick') {
      return { type: 'switch_model_role', role: 'fast' };
    }
    if (rawRole === 'reasoning' || rawRole === 'reason' || rawRole === 'thinking') {
      return { type: 'switch_model_role', role: 'reasoning' };
    }
    if (rawRole === 'coding' || rawRole === 'code') {
      return { type: 'switch_model_role', role: 'coding' };
    }
    if (rawRole === 'nvidia') {
      return { type: 'switch_model_role', role: 'nvidia' };
    }
  }

  const searchMatch = input.trim().match(/^(?:search(?: google)?(?: for)?|google|look up)\s+(.+)$/i);
  if (searchMatch && searchMatch[1].trim().length > 1) {
    return { type: 'search', query: searchMatch[1].trim() };
  }

  const openMatch = input
    .trim()
    .match(/^open\s+(youtube|instagram|github|wikipedia|google|reddit|gmail|arxiv|hacker news|mdn)\b/i);
  if (openMatch) {
    return { type: 'open_site', target: openMatch[1].toLowerCase() };
  }

  return { type: 'none' };
}

/**
 * Prevents duplicate final speech transcripts emitted by browser SpeechRecognition
 * engines during rapid restarts or overlapping final events.
 */

/**
 * SpeechRecognition retains earlier final results while a newer phrase is
 * still interim. Only the newest result determines whether the current event
 * contains a final endpoint; any older final result is not sufficient.
 */
export function isLatestSpeechResultFinal(
  results: ArrayLike<{ isFinal: boolean }>,
): boolean {
  return results.length > 0 && Boolean(results[results.length - 1]?.isFinal);
}

export function isDuplicateTranscript(
  prevText: string,
  prevAtMs: number,
  nextText: string,
  nowMs: number,
  windowMs = 2400,
): boolean {
  const a = normalizeSpeechText(prevText);
  const b = normalizeSpeechText(nextText);
  if (!a || !b) return false;
  if (nowMs - prevAtMs > windowMs) return false;
  return a === b;
}

/**
 * Strict request-ID fencing helper: ensures an older cancelled or finished
 * voice request can NEVER overwrite state or cancel a newer active request.
 */
export function shouldAcceptRequestEvent(
  activeRequestId: string | null,
  incomingRequestId: string | null,
): boolean {
  if (!activeRequestId || !incomingRequestId) return false;
  return activeRequestId === incomingRequestId;
}

/**
 * Splits spoken caption text cleanly on word boundaries according to real
 * audio playback ratio (0..1) for synchronized floating captions.
 */
export function computeCaptionReveal(
  text: string,
  ratio: number,
): { spoken: string; upcoming: string } {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return { spoken: '', upcoming: '' };
  const clamped = Math.min(1, Math.max(0, Number.isFinite(ratio) ? ratio : 0));
  if (clamped <= 0) return { spoken: '', upcoming: clean };
  if (clamped >= 0.99) return { spoken: clean, upcoming: '' };

  const words = clean.split(' ');
  const totalChars = clean.length;
  const targetChars = totalChars * clamped;
  let count = 0;
  let acc = 0;
  for (let i = 0; i < words.length; i++) {
    acc += words[i].length + (i > 0 ? 1 : 0);
    count = i + 1;
    if (acc >= targetChars) break;
  }
  return {
    spoken: words.slice(0, count).join(' '),
    upcoming: words.slice(count).join(' '),
  };
}

/**
 * Distinguishes intentional/client cancellation codes from real failures so
 * users never see "Speech request cancelled." as a generic error banner.
 */
export function isIntentionalCancellation(codeOrError: unknown): boolean {
  if (!codeOrError) return false;
  if (typeof codeOrError === 'object' && codeOrError !== null) {
    const obj = codeOrError as { name?: string; code?: string; message?: string };
    if (obj.name === 'AbortError') return true;
    if (obj.code === 'CLIENT_ABORTED' || obj.code === 'INTENTIONALLY_INTERRUPTED') return true;
    if (typeof obj.message === 'string' && isIntentionalCancellation(obj.message)) return true;
    return false;
  }
  const s = String(codeOrError).trim().toLowerCase();
  return (
    s === 'client_aborted' ||
    s === 'intentionally_interrupted' ||
    s === 'speech request cancelled.' ||
    s === 'speech request cancelled' ||
    s === 'speech cancelled.' ||
    s === 'speech interrupted.' ||
    s === 'the user aborted a request.'
  );
}

/**
 * Maps sensitivity (0.1..1.0) to a real RMS VAD energy threshold.
 * Higher sensitivity => lower required RMS threshold.
 */
export function computeVadThreshold(sensitivity: number): number {
  const s = Math.min(1, Math.max(0.1, sensitivity));
  return 0.09 - (s - 0.1) * 0.082; // 0.09 (least sensitive) -> ~0.016 (most sensitive)
}

/**
 * Computes exponential smoothing factor independent of frame rate.
 */
export function smoothBand(current: number, target: number, dtSec: number, attackRate = 18, releaseRate = 6): number {
  const clampedTarget = Math.min(1, Math.max(0, target));
  const rate = clampedTarget > current ? attackRate : releaseRate;
  const alpha = 1 - Math.exp(-Math.max(0.001, dtSec) * rate);
  const next = current + (clampedTarget - current) * alpha;
  return next < 0.0005 ? 0 : Math.min(1, next);
}

/**
 * Strips hidden reasoning/analysis blocks (e.g. `<think>...</think>`) from
 * streaming or complete AI output so internal reasoning is never spoken aloud.
 */
export function stripReasoningBlocks(raw: string): string {
  return raw
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<think>[\s\S]*$/gi, '')
    .replace(/<reasoning>[\s\S]*?<\/reasoning>/gi, '')
    .replace(/<reasoning>[\s\S]*$/gi, '')
    .replace(/<analysis>[\s\S]*?<\/analysis>/gi, '')
    .replace(/<analysis>[\s\S]*$/gi, '')
    .replace(/\[internal reasoning\][\s\S]*?\[\/internal reasoning\]/gi, '');
}

/**
 * Extracts a concise, safe spoken summary from markdown AI output so ElevenLabs
 * speaks natural prose rather than internal reasoning, raw URLs, or code fences.
 */
export function prepareTextForSpeech(raw: string, maxChars = 750): string {
  const cleaned = stripReasoningBlocks(raw)
    .replace(/\[\[VISION_EXPRESSION:[\s\S]*?\]\]/g, '')
    .replace(/\[\[VISION_EXPRESSION:[\s\S]*$/g, '')
    .replace(/\[\[VISION_MORPH:[\s\S]*?\]\]/g, '')
    .replace(/\[\[VISION_MORPH:[\s\S]*$/g, '')
    .replace(/```[\s\S]*?```/g, ' Code block omitted. ')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\[\d+\]/g, '')
    .replace(/[*_~`#>]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length <= maxChars) return cleaned;
  const slice = cleaned.slice(0, maxChars);
  const lastPeriod = Math.max(slice.lastIndexOf('. '), slice.lastIndexOf('? '), slice.lastIndexOf('! '));
  return lastPeriod > maxChars * 0.5 ? slice.slice(0, lastPeriod + 1) : `${slice.trim()}...`;
}

export const KNOWN_VOICE_SITES: Record<string, string> = {
  youtube: 'https://www.youtube.com',
  instagram: 'https://www.instagram.com',
  github: 'https://github.com',
  wikipedia: 'https://en.wikipedia.org',
  google: 'https://www.google.com',
  reddit: 'https://www.reddit.com',
  gmail: 'https://mail.google.com',
  arxiv: 'https://arxiv.org',
  'hacker news': 'https://news.ycombinator.com',
  mdn: 'https://developer.mozilla.org',
};
