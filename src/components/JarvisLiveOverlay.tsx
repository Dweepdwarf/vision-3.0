import { useEffect, useState } from 'react';
import {
  KeyRound,
  MessageSquare,
  Mic,
  MicOff,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import type { VoiceSessionState } from '../types/vision';
import { listBrowserVoices } from '../utils/speechFallback';

interface JarvisLiveOverlayProps {
  open: boolean;
  onClose: () => void;
  isListening: boolean;
  isSending: boolean;
  voiceSessionState: VoiceSessionState;
  voiceMuted: boolean;
  voiceError: string | null;
  liveTranscript: string;
  lastAssistantMessage: string;
  speechSource: 'elevenlabs' | 'browser' | null;
  elevenConfigured: boolean;
  aiOnline: boolean;
  activeModelName: string;
  selectedVoiceURI?: string;
  onSelectVoiceURI: (uri: string) => void;
  onToggleVoice: () => void;
  onStopSpeaking: () => void;
  onOpenChat: () => void;
  onOpenSecrets: () => void;
  onPreviewVoice: () => void;
}

/**
 * Full-stage live voice HUD inspired by Gemini Live / ChatGPT Voice / JARVIS,
 * layered transparently over the live GPU atomic sphere and particle ground.
 * Avoids backdrop-blur over WebGL canvas for crisp GPU performance.
 */
export function JarvisLiveOverlay({
  open,
  onClose,
  isListening,
  isSending,
  voiceSessionState,
  voiceMuted,
  voiceError,
  liveTranscript,
  lastAssistantMessage,
  speechSource,
  elevenConfigured,
  aiOnline,
  activeModelName,
  selectedVoiceURI,
  onSelectVoiceURI,
  onToggleVoice,
  onStopSpeaking,
  onOpenChat,
  onOpenSecrets,
  onPreviewVoice,
}: JarvisLiveOverlayProps) {
  const [browserVoices, setBrowserVoices] = useState<SpeechSynthesisVoice[]>([]);

  useEffect(() => {
    if (!open || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const load = () => {
      const all = listBrowserVoices();
      const sorted = [...all].sort((a, b) => a.lang.localeCompare(b.lang) || a.name.localeCompare(b.name));
      setBrowserVoices(sorted);
    };
    load();
    window.speechSynthesis.addEventListener?.('voiceschanged', load);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', load);
    };
  }, [open]);

  if (!open) return null;

  const state = voiceMuted
    ? 'muted'
    : voiceSessionState === 'speaking'
      ? 'speaking'
      : isSending || voiceSessionState === 'processing'
        ? 'thinking'
        : isListening || voiceSessionState === 'listening'
          ? 'listening'
          : voiceSessionState === 'error'
            ? 'error'
            : 'standby';

  const heading =
    state === 'listening'
      ? 'LISTENING'
      : state === 'thinking'
        ? 'THINKING'
        : state === 'speaking'
          ? 'SPEAKING'
          : state === 'muted'
            ? 'MUTED'
            : state === 'error'
              ? 'MIC / VOICE ISSUE'
              : 'STANDBY';

  const ringColor =
    state === 'listening'
      ? 'border-sky-400/55 shadow-[0_0_55px_rgba(56,189,248,0.28)]'
      : state === 'speaking'
        ? 'border-violet-400/60 shadow-[0_0_65px_rgba(139,92,246,0.34)]'
        : state === 'thinking'
          ? 'border-blue-400/55 shadow-[0_0_50px_rgba(59,130,246,0.28)]'
          : state === 'error'
            ? 'border-amber-400/50 shadow-[0_0_40px_rgba(245,158,11,0.2)]'
            : 'border-slate-500/30';

  const accentText =
    state === 'listening'
      ? 'text-sky-300'
      : state === 'speaking'
        ? 'text-violet-300'
        : state === 'thinking'
          ? 'text-blue-300'
          : state === 'error'
            ? 'text-amber-300'
            : 'text-slate-400';

  const subtitleText =
    state === 'listening' && liveTranscript
      ? liveTranscript
      : state === 'speaking' || state === 'standby'
        ? lastAssistantMessage
        : state === 'thinking'
          ? liveTranscript || 'Processing your request…'
          : '';

  return (
    <div
      data-testid="jarvis-live-overlay"
      className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-between px-5 py-4"
    >
      {/* Top diagnostic status bar */}
      <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium ${
              state === 'error'
                ? 'border-amber-400/40 bg-amber-950/60 text-amber-200'
                : isListening
                  ? 'border-sky-400/45 bg-sky-950/60 text-sky-200'
                  : 'border-slate-500/25 bg-[#060b18]/88 text-slate-300'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                state === 'error'
                  ? 'bg-amber-400'
                  : isListening
                    ? 'bg-sky-400 animate-pulse'
                    : 'bg-emerald-400'
              }`}
            />
            Mic: {voiceMuted ? 'Muted' : isListening ? 'Live' : 'Ready'}
          </span>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-500/25 bg-[#060b18]/88 px-2.5 py-1 text-slate-300">
            <Volume2 className="h-3 w-3 text-violet-300" />
            {elevenConfigured
              ? speechSource === 'browser'
                ? 'Browser Fallback'
                : 'ElevenLabs HD'
              : 'Browser Voice'}
          </span>

          {aiOnline ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-950/50 px-2.5 py-1 text-emerald-200">
              AI: {activeModelName}
            </span>
          ) : (
            <button
              type="button"
              onClick={onOpenSecrets}
              className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/45 bg-amber-950/65 px-2.5 py-1 font-medium text-amber-200 hover:bg-amber-900/65 transition-colors"
            >
              <KeyRound className="h-3 w-3" />
              AI Key Needed — Add OpenRouter Key
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Exit live voice mode"
          title="Exit Live Mode"
          className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-500/25 bg-[#060b18]/90 text-slate-300 hover:border-slate-300/40 hover:text-white transition-colors"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Center subtle concentric JARVIS HUD rings framed around the live GPU sphere */}
      <div className="pointer-events-none flex flex-1 items-center justify-center">
        <div className="relative flex h-[280px] w-[280px] sm:h-[340px] sm:w-[340px] items-center justify-center">
          <div
            className={`absolute inset-0 rounded-full border transition-all duration-500 ${ringColor} ${
              state === 'listening'
                ? 'scale-105 animate-pulse'
                : state === 'speaking'
                  ? 'scale-110 animate-pulse'
                  : state === 'thinking'
                    ? 'scale-100 border-dashed animate-spin [animation-duration:14s]'
                    : 'scale-95 opacity-60'
            }`}
          />
          <div
            className={`absolute inset-5 rounded-full border border-dashed transition-all duration-700 ${
              state === 'speaking'
                ? 'border-sky-400/40 animate-spin [animation-duration:10s]'
                : state === 'listening'
                  ? 'border-sky-300/35 animate-spin [animation-duration:22s]'
                  : state === 'thinking'
                    ? 'border-violet-400/40 animate-spin [animation-duration:6s] [animation-direction:reverse]'
                    : 'border-slate-600/25'
            }`}
          />
          <div
            className={`absolute inset-10 rounded-full border transition-opacity duration-500 ${
              state === 'listening' || state === 'speaking'
                ? 'border-white/15 opacity-100'
                : 'border-white/5 opacity-40'
            }`}
          />
        </div>
      </div>

      {/* Bottom status, live subtitle, voice picker & big JARVIS controls */}
      <div className="pointer-events-auto mx-auto flex w-full max-w-[560px] flex-col items-center gap-3 pb-2 text-center">
        <div className={`text-[11px] font-semibold tracking-[0.34em] pl-[0.34em] ${accentText}`}>
          {heading}
        </div>

        {subtitleText && (
          <p className="line-clamp-3 max-w-[520px] rounded-xl border border-slate-500/18 bg-[#050914]/86 px-4 py-2 text-[13px] leading-relaxed text-slate-100">
            {subtitleText}
          </p>
        )}

        {voiceError && (
          <p className="max-w-[520px] rounded-lg border border-amber-400/35 bg-amber-950/60 px-3 py-1.5 text-[11.5px] text-amber-200">
            {voiceError}
          </p>
        )}

        {!elevenConfigured && browserVoices.length > 0 && (
          <div className="flex flex-wrap items-center justify-center gap-2 text-[11px]">
            <select
              aria-label="Choose browser voice"
              value={selectedVoiceURI ?? ''}
              onChange={(e) => onSelectVoiceURI(e.target.value)}
              className="h-7 max-w-[260px] rounded-lg border border-slate-500/25 bg-[#060b18]/92 px-2.5 text-[11px] text-slate-200 outline-none focus:border-blue-400/50"
            >
              <option value="">Auto (best natural voice)</option>
              {browserVoices.map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name} ({v.lang})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={onPreviewVoice}
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-violet-400/35 bg-violet-500/15 px-2.5 text-[11px] font-medium text-violet-200 hover:bg-violet-500/25"
            >
              <Volume2 className="h-3 w-3" />
              Test Voice
            </button>
          </div>
        )}

        <div className="flex items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={onOpenChat}
            aria-label="Open full chat"
            title="View full chat"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-500/28 bg-[#070d1b]/92 text-slate-300 hover:border-blue-400/45 hover:text-white transition-colors"
          >
            <MessageSquare className="h-4.5 w-4.5" />
          </button>

          <button
            type="button"
            onClick={onToggleVoice}
            disabled={voiceMuted}
            aria-label={isListening ? 'Pause voice conversation' : 'Start live voice conversation'}
            className={`flex h-16 w-16 items-center justify-center rounded-full border-2 transition-all disabled:opacity-40 ${
              isListening
                ? 'border-sky-300 bg-sky-500/25 text-white shadow-[0_0_32px_rgba(56,189,248,0.5)] scale-105'
                : voiceSessionState === 'speaking'
                  ? 'border-violet-300 bg-violet-500/25 text-white shadow-[0_0_32px_rgba(139,92,246,0.45)]'
                  : 'border-blue-400/60 bg-blue-500/20 text-blue-100 hover:bg-blue-500/30 hover:scale-105'
            }`}
          >
            {voiceMuted ? <MicOff className="h-6 w-6" /> : <Mic className="h-6 w-6" />}
          </button>

          {voiceSessionState === 'speaking' ? (
            <button
              type="button"
              onClick={onStopSpeaking}
              aria-label="Interrupt and stop speaking"
              title="Stop speaking"
              className="flex h-11 w-11 items-center justify-center rounded-full border border-red-400/45 bg-red-500/20 text-red-200 hover:bg-red-500/30 transition-colors"
            >
              <Square className="h-4 w-4 fill-current" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              aria-label="Exit live voice mode"
              title="Exit Live Mode"
              className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-500/28 bg-[#070d1b]/92 text-slate-300 hover:border-slate-300/45 hover:text-white transition-colors"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
