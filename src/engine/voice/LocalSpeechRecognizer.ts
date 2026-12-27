import type {
  VoiceRecognitionLanguage,
  VoiceSttEngineMode,
  WakeListenerState,
} from '../../types/vision';

export interface SpeechRecognitionCapability {
  nativeLocalAvailable: boolean;
  browserApiAvailable: boolean;
  activeEngine: 'native_local' | 'browser_opt_in' | 'unavailable';
  offlineCapable: boolean;
  statusLabel: string;
  explanation: string;
}

export interface SpeechRecognizerCallbacks {
  onWakeDetected?: (remainder: string) => void;
  onInterimTranscript?: (text: string) => void;
  onFinalTranscript?: (text: string) => void;
  onStatusChange?: (state: WakeListenerState) => void;
  onError?: (message: string) => void;
  onEnd?: () => void;
}

interface MinimalSpeechRecognitionEvent {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

interface MinimalSpeechRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onresult: ((event: MinimalSpeechRecognitionEvent) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

function getBrowserSpeechRecognitionCtor(): (new () => MinimalSpeechRecognition) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as Record<string, unknown>;
  const ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
  return typeof ctor === 'function' ? (ctor as new () => MinimalSpeechRecognition) : null;
}

/**
 * Pure wake-phrase matcher supporting standalone "VISION" and natural greetings
 * like "hey vision" / "okay vision" while ignoring unrelated substrings.
 */
export function matchesWakePhrase(transcript: string, wakePhrase = 'VISION'): boolean {
  const cleanTranscript = transcript
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const cleanPhrase = wakePhrase
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleanTranscript || !cleanPhrase) return false;
  const escaped = cleanPhrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|\\s)${escaped}(?:$|\\s)`).test(cleanTranscript);
}

/**
 * Removes the wake phrase prefix so "Vision what time is it?" sends "what time is it?"
 * to the existing AI brain cleanly.
 */
export function stripLeadingWakePhrase(transcript: string, wakePhrase = 'VISION'): string {
  const cleanPhrase = wakePhrase
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleanPhrase) return transcript.trim();
  const escaped = cleanPhrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rx = new RegExp(`^(?:(?:hey|ok|okay|hi|hello)\\s+)?${escaped}[\\s,.:;!?-]*`, 'i');
  return transcript.trim().replace(rx, '').trim();
}

export function detectSpeechRecognitionCapability(
  mode: VoiceSttEngineMode = 'manual_only',
  localCompanionSttReady = false,
): SpeechRecognitionCapability {
  const hasNativeLocal =
    localCompanionSttReady ||
    (typeof window !== 'undefined' &&
      Boolean((window as unknown as { visionDesktop?: { stt?: unknown } }).visionDesktop?.stt));
  const hasBrowserApi = Boolean(getBrowserSpeechRecognitionCtor());

  if (hasNativeLocal) {
    return {
      nativeLocalAvailable: true,
      browserApiAvailable: hasBrowserApi,
      activeEngine: 'native_local',
      offlineCapable: true,
      statusLabel: localCompanionSttReady
        ? 'Local Offline STT Ready (faster-whisper)'
        : 'Native Local Engine Ready',
      explanation:
        'Always-on "VISION" wake-word and speech recognition run 100% locally offline through your companion service — no cloud STT required.',
    };
  }

  if (mode === 'browser_opt_in' && hasBrowserApi) {
    return {
      nativeLocalAvailable: false,
      browserApiAvailable: true,
      activeEngine: 'browser_opt_in',
      offlineCapable: false,
      statusLabel: '24/7 Mic · Browser Speech API (NOT Offline)',
      explanation:
        'Local faster-whisper STT is not connected yet, so wake-word and speech recognition use your browser Speech API (Chromium/Edge may route audio via vendor servers). Install faster-whisper in kokoro_service for 100% offline local STT.',
    };
  }

  if (mode === 'browser_opt_in' && !hasBrowserApi) {
    return {
      nativeLocalAvailable: false,
      browserApiAvailable: false,
      activeEngine: 'unavailable',
      offlineCapable: false,
      statusLabel: 'Browser Speech API Unavailable',
      explanation:
        'This browser does not expose SpeechRecognition and local faster-whisper STT is not connected. Install faster-whisper on Windows 11 or use Chrome/Edge.',
    };
  }

  return {
    nativeLocalAvailable: false,
    browserApiAvailable: hasBrowserApi,
    activeEngine: 'unavailable',
    offlineCapable: false,
    statusLabel: 'Manual Wake & Text Input (STT Off)',
    explanation:
      'Speech recognition is set to Manual Only. Switch to Browser Speech API or install faster-whisper locally for 24/7 "VISION" wake-word listening.',
  };
}

/**
 * Encodes mono Float32 PCM samples into a base64 16-bit PCM WAV payload
 * for the local offline faster-whisper companion endpoint.
 */
function encodeFloat32ToWavBase64(samples: Float32Array, sampleRate: number): string {
  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * 24/7 Local-First Speech Recognition & Wake-Word Controller.
 *
 * Engine priority:
 *  1) Local offline faster-whisper companion (/api/voice/stt/transcribe) when reachable + installed
 *  2) Browser SpeechRecognition API (with continuous 24/7 auto-restart & backoff) — labeled NOT offline
 *
 * Includes activation cooldown and echo-guard suppression so VISION never wakes on its own voice.
 */
export class LocalSpeechRecognizer {
  private recognition: MinimalSpeechRecognition | null = null;
  private running = false;
  private shouldRestart = false;
  private restartTimer: number | null = null;
  private restartAttempts = 0;
  private echoGuardMuted = false;
  private wakeOnlyMode = false;
  private wakePhrase = 'VISION';
  private wakeCooldownMs = 2500;
  private lastWakeAt = 0;
  private language: VoiceRecognitionLanguage = 'en-IN';
  private activeKind: 'none' | 'local_whisper' | 'browser_api' = 'none';
  private callbacks: SpeechRecognizerCallbacks = {};

  // Local offline faster-whisper capture state
  private whisperStream: MediaStream | null = null;
  private whisperCtx: AudioContext | null = null;
  private whisperSource: MediaStreamAudioSourceNode | null = null;
  private whisperProc: ScriptProcessorNode | null = null;
  private whisperChunks: Float32Array[] = [];
  private whisperTotalSamples = 0;
  private whisperSpeaking = false;
  private whisperSilenceMs = 0;
  private whisperSending = false;

  public setCallbacks(callbacks: SpeechRecognizerCallbacks): void {
    this.callbacks = callbacks;
  }

  public setEchoGuard(muted: boolean): void {
    this.echoGuardMuted = muted;
  }

  public getActiveKind(): 'none' | 'local_whisper' | 'browser_api' {
    return this.activeKind;
  }

  public setMode(params: {
    wakeOnly: boolean;
    wakePhrase?: string;
    wakeCooldownMs?: number;
    language?: VoiceRecognitionLanguage;
  }): void {
    this.wakeOnlyMode = params.wakeOnly;
    if (params.wakePhrase) this.wakePhrase = params.wakePhrase;
    if (typeof params.wakeCooldownMs === 'number') {
      this.wakeCooldownMs = Math.max(800, Math.min(10000, params.wakeCooldownMs));
    }
    if (params.language && params.language !== this.language) {
      this.language = params.language;
      if (this.recognition) {
        this.recognition.lang = this.language;
      }
    }
  }

  public isRunning(): boolean {
    return this.running;
  }

  private clearRestartTimer(): void {
    if (this.restartTimer !== null) {
      window.clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
  }

  private handleRecognizedText(finalText: string, interimText = ''): void {
    if (this.echoGuardMuted) return;
    const combined = (finalText || interimText).trim();
    if (!combined) return;

    if (this.wakeOnlyMode) {
      if (matchesWakePhrase(combined, this.wakePhrase)) {
        const now = Date.now();
        if (now - this.lastWakeAt >= this.wakeCooldownMs) {
          this.lastWakeAt = now;
          const remainder = finalText ? stripLeadingWakePhrase(finalText, this.wakePhrase) : '';
          this.callbacks.onWakeDetected?.(remainder);
        }
      }
      return;
    }

    if (interimText.trim()) {
      this.callbacks.onInterimTranscript?.(interimText.trim());
    }
    if (finalText.trim()) {
      this.callbacks.onFinalTranscript?.(finalText.trim());
    }
  }

  /**
   * Starts 100% local offline STT listening via the companion's faster-whisper endpoint.
   */
  public async startLocalWhisper(params: {
    wakeOnly: boolean;
    wakePhrase?: string;
    wakeCooldownMs?: number;
    language: VoiceRecognitionLanguage;
    deviceId?: string;
    sensitivity?: number;
  }): Promise<{ ok: boolean; error?: string; permissionBlocked?: boolean }> {
    this.stop();

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      this.callbacks.onStatusChange?.('error');
      return { ok: false, error: 'Microphone capture is unavailable in this browser context.' };
    }

    this.wakeOnlyMode = params.wakeOnly;
    this.wakePhrase = params.wakePhrase || 'VISION';
    this.wakeCooldownMs = Math.max(800, Math.min(10000, params.wakeCooldownMs ?? 2500));
    this.language = params.language;

    const constraints: MediaTrackConstraints = {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    };
    if (params.deviceId && params.deviceId !== 'default') {
      constraints.deviceId = { ideal: params.deviceId };
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: constraints });
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) {
        stream.getTracks().forEach((t) => t.stop());
        this.callbacks.onStatusChange?.('error');
        return { ok: false, error: 'Web Audio API unavailable for local offline STT capture.' };
      }

      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => undefined);
      }

      const source = ctx.createMediaStreamSource(stream);
      const proc = ctx.createScriptProcessor(4096, 1, 1);
      const sampleRate = ctx.sampleRate || 16000;
      const sens = Math.max(0.1, Math.min(1.0, params.sensitivity ?? 0.65));
      const threshold = 0.012 + (1 - sens) * 0.04;

      this.whisperStream = stream;
      this.whisperCtx = ctx;
      this.whisperSource = source;
      this.whisperProc = proc;
      this.whisperChunks = [];
      this.whisperTotalSamples = 0;
      this.whisperSpeaking = false;
      this.whisperSilenceMs = 0;
      this.whisperSending = false;
      this.activeKind = 'local_whisper';
      this.running = true;

      const flushUtterance = async () => {
        if (this.whisperSending || this.whisperTotalSamples < sampleRate * 0.28) {
          this.whisperChunks = [];
          this.whisperTotalSamples = 0;
          return;
        }
        const merged = new Float32Array(this.whisperTotalSamples);
        let offset = 0;
        for (const chunk of this.whisperChunks) {
          merged.set(chunk, offset);
          offset += chunk.length;
        }
        this.whisperChunks = [];
        this.whisperTotalSamples = 0;
        this.whisperSending = true;

        try {
          const audioBase64 = encodeFloat32ToWavBase64(merged, sampleRate);
          const resp = await fetch('/api/voice/stt/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              audioBase64,
              language: this.language,
            }),
          });
          if (resp.ok) {
            const json = (await resp.json()) as { text?: string };
            if (json.text && json.text.trim()) {
              this.handleRecognizedText(json.text.trim(), '');
            }
          }
        } catch {
          // Transient companion failure — keep 24/7 loop alive silently
        } finally {
          this.whisperSending = false;
        }
      };

      proc.onaudioprocess = (ev) => {
        if (!this.running || this.activeKind !== 'local_whisper') return;
        if (this.echoGuardMuted) {
          this.whisperChunks = [];
          this.whisperTotalSamples = 0;
          this.whisperSpeaking = false;
          this.whisperSilenceMs = 0;
          return;
        }

        const input = ev.inputBuffer.getChannelData(0);
        let sumSq = 0;
        for (let i = 0; i < input.length; i++) {
          sumSq += input[i] * input[i];
        }
        const rms = Math.sqrt(sumSq / input.length);
        const frameMs = (input.length / sampleRate) * 1000;

        if (rms >= threshold) {
          this.whisperSpeaking = true;
          this.whisperSilenceMs = 0;
          this.whisperChunks.push(new Float32Array(input));
          this.whisperTotalSamples += input.length;
          // Cap max utterance at ~9s so wake word responds promptly
          if (this.whisperTotalSamples >= sampleRate * 9) {
            this.whisperSpeaking = false;
            void flushUtterance();
          }
        } else if (this.whisperSpeaking) {
          this.whisperSilenceMs += frameMs;
          this.whisperChunks.push(new Float32Array(input));
          this.whisperTotalSamples += input.length;
          const silenceLimit = this.wakeOnlyMode ? 650 : 1050;
          if (this.whisperSilenceMs >= silenceLimit) {
            this.whisperSpeaking = false;
            this.whisperSilenceMs = 0;
            void flushUtterance();
          }
        }
      };

      // Route through zero-gain sink so Web Audio fires onaudioprocess without feedback
      const silentGain = ctx.createGain();
      silentGain.gain.value = 0;
      source.connect(proc);
      proc.connect(silentGain);
      silentGain.connect(ctx.destination);

      this.callbacks.onStatusChange?.('active');
      return { ok: true };
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      const permBlocked = name === 'NotAllowedError' || name === 'PermissionDeniedError';
      this.callbacks.onStatusChange?.(permBlocked ? 'waiting_permission' : 'error');
      return {
        ok: false,
        permissionBlocked: permBlocked,
        error: permBlocked
          ? 'Click once or allow microphone access to enable 24/7 "VISION" listening.'
          : err instanceof Error
            ? err.message
            : 'Unable to start local offline STT capture.',
      };
    }
  }

  public start(params: {
    engineMode: VoiceSttEngineMode;
    wakeOnly: boolean;
    continuous: boolean;
    wakePhrase?: string;
    wakeCooldownMs?: number;
    language: VoiceRecognitionLanguage;
  }): { ok: boolean; error?: string; permissionBlocked?: boolean } {
    this.stop();

    if (params.engineMode !== 'browser_opt_in') {
      this.callbacks.onStatusChange?.('stopped');
      return {
        ok: false,
        error:
          'Speech recognition is set to Manual Only. Switch STT engine in Voice Settings or install faster-whisper locally.',
      };
    }

    const Ctor = getBrowserSpeechRecognitionCtor();
    if (!Ctor) {
      this.callbacks.onStatusChange?.('error');
      return {
        ok: false,
        error: 'This browser does not support SpeechRecognition.',
      };
    }

    this.wakeOnlyMode = params.wakeOnly;
    this.wakePhrase = params.wakePhrase || 'VISION';
    this.wakeCooldownMs = Math.max(800, Math.min(10000, params.wakeCooldownMs ?? 2500));
    this.language = params.language;
    this.shouldRestart = params.continuous || params.wakeOnly;
    this.activeKind = 'browser_api';
    this.restartAttempts = 0;

    const rec = new Ctor();
    rec.continuous = params.continuous || params.wakeOnly;
    rec.interimResults = true;
    rec.lang = params.language;
    rec.maxAlternatives = 1;

    rec.onstart = () => {
      if (this.recognition !== rec) return;
      this.running = true;
      this.restartAttempts = 0;
      this.callbacks.onStatusChange?.('active');
    };

    rec.onresult = (event) => {
      if (this.echoGuardMuted) return;

      let interim = '';
      let finalText = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const txt = res[0]?.transcript ?? '';
        if (res.isFinal) {
          finalText += txt;
        } else {
          interim += txt;
        }
      }

      this.handleRecognizedText(finalText, interim);
    };

    rec.onerror = (ev) => {
      const code = ev.error || 'unknown';
      if (code === 'no-speech' || code === 'aborted') return;
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        this.shouldRestart = false;
        this.running = false;
        this.callbacks.onStatusChange?.('waiting_permission');
        this.callbacks.onError?.(
          'Microphone permission required — allow mic access or click anywhere once to start 24/7 "VISION" listening.',
        );
        return;
      }
      if (code === 'audio-capture') {
        this.shouldRestart = false;
        this.running = false;
        this.callbacks.onStatusChange?.('error');
        this.callbacks.onError?.('No microphone detected for always-on listening.');
        return;
      }
      if (code === 'network') {
        // Keep retrying quietly so transient drops never disrupt continuous conversation
        return;
      }
      this.callbacks.onError?.(`Speech recognition error: ${code}`);
    };

    rec.onend = () => {
      this.running = false;
      if (this.shouldRestart && this.recognition === rec) {
        const delays = [200, 600, 1400, 2600, 3800];
        const delay = delays[Math.min(this.restartAttempts, delays.length - 1)];
        this.restartAttempts += 1;
        this.clearRestartTimer();
        this.restartTimer = window.setTimeout(() => {
          this.restartTimer = null;
          if (this.shouldRestart && this.recognition === rec && !this.running) {
            try {
              rec.start();
              this.running = true;
            } catch (err) {
              const name = err instanceof Error ? err.name : '';
              if (name === 'NotAllowedError' || name === 'SecurityError') {
                this.shouldRestart = false;
                this.callbacks.onStatusChange?.('waiting_permission');
                this.callbacks.onEnd?.();
                return;
              }
              // Keep retrying gently rather than dying silently after one response
              this.restartTimer = window.setTimeout(() => {
                this.restartTimer = null;
                if (this.shouldRestart && this.recognition === rec && !this.running) {
                  try {
                    rec.start();
                    this.running = true;
                  } catch {
                    this.callbacks.onStatusChange?.('waiting_permission');
                    this.callbacks.onEnd?.();
                  }
                }
              }, 2000);
            }
          }
        }, delay);
        return;
      }
      this.callbacks.onStatusChange?.('stopped');
      this.callbacks.onEnd?.();
    };

    this.recognition = rec;
    try {
      rec.start();
      this.running = true;
      this.callbacks.onStatusChange?.('active');
      return { ok: true };
    } catch (err) {
      this.recognition = null;
      this.running = false;
      this.shouldRestart = false;
      this.activeKind = 'none';
      this.callbacks.onStatusChange?.('waiting_permission');
      return {
        ok: false,
        permissionBlocked: true,
        error: err instanceof Error ? err.message : 'Unable to start speech recognition.',
      };
    }
  }

  public stop(): void {
    this.shouldRestart = false;
    this.running = false;
    this.clearRestartTimer();

    if (this.whisperProc) {
      try {
        this.whisperProc.onaudioprocess = null;
        this.whisperProc.disconnect();
      } catch {
        // ignore
      }
      this.whisperProc = null;
    }
    if (this.whisperSource) {
      try {
        this.whisperSource.disconnect();
      } catch {
        // ignore
      }
      this.whisperSource = null;
    }
    if (this.whisperStream) {
      this.whisperStream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      this.whisperStream = null;
    }
    if (this.whisperCtx) {
      void this.whisperCtx.close().catch(() => undefined);
      this.whisperCtx = null;
    }
    this.whisperChunks = [];
    this.whisperTotalSamples = 0;
    this.whisperSpeaking = false;
    this.whisperSilenceMs = 0;
    this.whisperSending = false;

    const rec = this.recognition;
    this.recognition = null;
    this.activeKind = 'none';
    if (rec) {
      rec.onstart = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.abort();
      } catch {
        // ignore
      }
    }
    this.callbacks.onStatusChange?.('stopped');
  }
}
