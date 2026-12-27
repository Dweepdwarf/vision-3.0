import { useEffect, useRef, useState } from 'react';
import {
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  Send,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ChatMessage, VoiceSessionState } from '../types/vision';

interface LiveChatCornerProps {
  messages: ChatMessage[];
  liveTranscript: string;
  isSending: boolean;
  isListening: boolean;
  voiceSessionState: VoiceSessionState;
  voiceMuted: boolean;
  autoSpeak: boolean;
  voiceError: string | null;
  speechSource: 'elevenlabs' | 'browser' | null;
  aiOnline: boolean;
  inputValue: string;
  onInputChange: (val: string) => void;
  onSend: () => void;
  onCancelStream: () => void;
  onToggleVoice: () => void;
  onToggleAutoSpeak: () => void;
  onStopSpeaking: () => void;
  onSpeakMessage: (msg: ChatMessage) => void;
  onOpenFullChat: () => void;
  onOpenSecrets: () => void;
  open: boolean;
  onToggleOpen: () => void;
}

/**
 * Compact floating live chat window anchored in the bottom-left corner of the
 * VISION workspace. Shows real-time recognized speech as you talk, streaming
 * assistant answers, quick voice/speaker toggles, and a direct text input.
 * Avoids backdrop-blur over the WebGL canvas for smooth GPU performance.
 */
export function LiveChatCorner({
  messages,
  liveTranscript,
  isSending,
  isListening,
  voiceSessionState,
  voiceMuted,
  autoSpeak,
  voiceError,
  speechSource,
  aiOnline,
  inputValue,
  onInputChange,
  onSend,
  onCancelStream,
  onToggleVoice,
  onToggleAutoSpeak,
  onStopSpeaking,
  onSpeakMessage,
  onOpenFullChat,
  onOpenSecrets,
  open,
  onToggleOpen,
}: LiveChatCornerProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [draftFocused, setDraftFocused] = useState(false);

  const visibleMessages = messages.slice(-16);

  useEffect(() => {
    if (!open) return;
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [open, visibleMessages.length, visibleMessages[visibleMessages.length - 1]?.content, liveTranscript, isSending]);

  const statusText = voiceMuted
    ? 'Muted'
    : voiceSessionState === 'listening' || isListening
      ? 'Listening'
      : voiceSessionState === 'speaking'
        ? speechSource === 'browser'
          ? 'Speaking (Local)'
          : 'Speaking'
        : voiceSessionState === 'processing' || isSending
          ? 'Thinking'
          : voiceSessionState === 'wake_detected'
            ? 'Awake'
            : voiceSessionState === 'error'
              ? 'Voice issue'
              : 'Live Chat';

  const statusDot = voiceMuted
    ? 'bg-slate-500'
    : voiceSessionState === 'listening' || isListening
      ? 'bg-sky-400 animate-pulse'
      : voiceSessionState === 'speaking'
        ? 'bg-violet-400 animate-pulse'
        : voiceSessionState === 'processing' || isSending
          ? 'bg-blue-400 animate-pulse'
          : voiceSessionState === 'error'
            ? 'bg-amber-400'
            : 'bg-emerald-400';

  if (!open) {
    return (
      <div className="pointer-events-auto absolute bottom-3 left-3 z-20 flex items-center gap-1.5">
        <button
          type="button"
          onClick={onToggleOpen}
          data-testid="live-chat-toggle"
          className="inline-flex h-9 items-center gap-2 rounded-xl border border-slate-400/22 bg-[#060b18]/92 px-3 text-[11.5px] font-medium text-slate-100 shadow-lg hover:border-blue-400/45 hover:text-white transition-colors"
        >
          <span className={`h-2 w-2 rounded-full ${statusDot}`} />
          <MessageSquare className="h-3.5 w-3.5 text-blue-300" />
          <span>Live Chat</span>
          {messages.length > 0 && (
            <span className="font-mono-tabular text-[10px] text-slate-400">
              {messages.length}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={onToggleVoice}
          disabled={voiceMuted}
          aria-label={isListening ? 'Stop listening' : 'Start voice conversation'}
          title={voiceMuted ? 'Microphone is muted' : isListening ? 'Stop listening' : 'Start talking'}
          className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border transition-colors disabled:opacity-40 ${
            isListening
              ? 'border-sky-400/50 bg-sky-500/22 text-sky-100'
              : 'border-slate-400/20 bg-[#060b18]/92 text-slate-300 hover:border-blue-400/40 hover:text-white'
          }`}
        >
          {voiceMuted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
        </button>
      </div>
    );
  }

  return (
    <section
      aria-label="VISION Live Chat"
      data-testid="live-chat-corner"
      className="pointer-events-auto absolute bottom-3 left-3 z-20 flex w-[min(330px,calc(100%-1.5rem))] max-h-[min(320px,calc(100%-1.5rem))] flex-col overflow-hidden rounded-2xl border border-slate-400/22 bg-[#060b18]/92 shadow-[0_12px_36px_rgba(0,0,0,0.48)]"
    >
      {/* Header */}
      <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-slate-500/16 px-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className={`h-2 w-2 shrink-0 rounded-full ${statusDot}`} />
          <span className="truncate text-[11.5px] font-semibold tracking-wide text-slate-100">
            {statusText}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {voiceSessionState === 'speaking' && (
            <button
              type="button"
              onClick={onStopSpeaking}
              aria-label="Stop speaking"
              title="Stop speaking"
              className="flex h-6 w-6 items-center justify-center rounded-md border border-red-400/35 bg-red-500/15 text-red-200 hover:bg-red-500/25"
            >
              <Square className="h-2.5 w-2.5 fill-current" />
            </button>
          )}
          <button
            type="button"
            onClick={onToggleAutoSpeak}
            aria-label={autoSpeak ? 'Disable auto-speak' : 'Enable auto-speak'}
            title={autoSpeak ? 'Voice reply ON (speaks every answer)' : 'Voice reply OFF — click to enable'}
            className={`flex h-6 w-6 items-center justify-center rounded-md border transition-colors ${
              autoSpeak && !voiceMuted
                ? 'border-violet-400/40 bg-violet-500/18 text-violet-200 hover:bg-violet-500/28'
                : 'border-slate-500/20 bg-transparent text-slate-500 hover:text-slate-200'
            }`}
          >
            {autoSpeak && !voiceMuted ? <Volume2 className="h-3 w-3" /> : <VolumeX className="h-3 w-3" />}
          </button>
          <button
            type="button"
            onClick={onToggleVoice}
            disabled={voiceMuted}
            aria-label={isListening ? 'Stop listening' : 'Talk to VISION'}
            title={voiceMuted ? 'Microphone is muted' : isListening ? 'Stop listening' : 'Talk to VISION'}
            className={`flex h-6 w-6 items-center justify-center rounded-md border transition-colors disabled:opacity-40 ${
              isListening
                ? 'border-sky-400/50 bg-sky-500/22 text-sky-100'
                : 'border-slate-500/20 text-slate-300 hover:border-blue-400/40 hover:text-white'
            }`}
          >
            {voiceMuted ? <MicOff className="h-3 w-3" /> : <Mic className="h-3 w-3" />}
          </button>
          <button
            type="button"
            onClick={onOpenFullChat}
            aria-label="Expand full chat"
            title="Expand full chat"
            className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-800/70 hover:text-white"
          >
            <Maximize2 className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={onToggleOpen}
            aria-label="Minimize live chat"
            title="Minimize live chat"
            className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-800/70 hover:text-white"
          >
            <Minimize2 className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Messages & live recognized transcript */}
      <div
        ref={scrollRef}
        className="vision-scroll flex min-h-[110px] flex-1 flex-col gap-2 overflow-y-auto px-3 py-2.5 text-[12px] leading-snug"
      >
        {visibleMessages.length === 0 && !liveTranscript && (
          <div className="my-auto space-y-1.5 text-center text-[11.5px] text-slate-400">
            <p className="text-slate-300">
              {isListening
                ? 'Speak now — your words will appear here live.'
                : 'Tap the mic or type below to talk with VISION.'}
            </p>
            <p className="text-[10.5px] text-slate-500">
              {autoSpeak && !voiceMuted
                ? 'Voice reply is ON — VISION speaks every answer aloud.'
                : 'Click the speaker icon above to hear replies aloud.'}
            </p>
            {!aiOnline && (
              <button
                type="button"
                onClick={onOpenSecrets}
                className="mt-1 inline-flex items-center gap-1 rounded-md border border-amber-400/35 bg-amber-950/40 px-2 py-0.5 text-[10.5px] font-medium text-amber-200 hover:bg-amber-900/45"
              >
                Add OpenRouter key in Secrets
              </button>
            )}
          </div>
        )}

        {visibleMessages.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <div
              key={msg.id}
              className={`flex flex-col gap-0.5 ${isUser ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[92%] rounded-xl px-2.5 py-1.5 whitespace-pre-wrap break-words ${
                  isUser
                    ? 'border border-sky-400/28 bg-sky-500/18 text-sky-50'
                    : msg.error
                      ? 'border border-red-400/30 bg-red-950/55 text-red-100'
                      : 'border border-slate-500/16 bg-[#0d1528] text-slate-100'
                }`}
              >
                {msg.content || (isSending && !isUser ? 'Thinking…' : '')}
              </div>
              {!isUser && msg.content && !msg.error && (
                <button
                  type="button"
                  onClick={() => onSpeakMessage(msg)}
                  className="inline-flex items-center gap-1 px-1 text-[9.5px] text-slate-500 hover:text-violet-300"
                >
                  <Volume2 className="h-2.5 w-2.5" />
                  Speak
                </button>
              )}
            </div>
          );
        })}

        {liveTranscript && (
          <div className="flex flex-col items-end gap-0.5">
            <div className="max-w-[92%] rounded-xl border border-dashed border-sky-400/50 bg-sky-500/14 px-2.5 py-1.5 text-sky-100">
              {liveTranscript}
            </div>
            <span className="px-1 text-[9.5px] text-sky-400/90">Listening…</span>
          </div>
        )}

        {voiceError && (
          <div className="rounded-lg border border-amber-400/30 bg-amber-950/45 px-2 py-1 text-[10.5px] text-amber-200">
            {voiceError}
          </div>
        )}
      </div>

      {/* Compact inline reply box */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (isSending) onCancelStream();
          else onSend();
        }}
        className={`flex h-9 shrink-0 items-center gap-1.5 border-t px-2.5 transition-colors ${
          draftFocused ? 'border-blue-400/40 bg-[#080f1f]' : 'border-slate-500/16 bg-[#050a14]'
        }`}
      >
        <input
          type="text"
          value={inputValue}
          onFocus={() => setDraftFocused(true)}
          onBlur={() => setDraftFocused(false)}
          onChange={(e) => onInputChange(e.target.value)}
          placeholder={isListening ? 'Listening to your voice…' : 'Type a message…'}
          aria-label="Live chat message"
          className="min-w-0 flex-1 bg-transparent text-[11.5px] text-slate-100 placeholder-slate-500 outline-none"
        />
        {isSending ? (
          <button
            type="button"
            onClick={onCancelStream}
            aria-label="Stop"
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-red-600/85 text-white hover:bg-red-500"
          >
            <Square className="h-2.5 w-2.5 fill-current" />
          </button>
        ) : (
          <button
            type="submit"
            disabled={!inputValue.trim()}
            aria-label="Send live chat message"
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-40"
          >
            <Send className="h-3 w-3" />
          </button>
        )}
      </form>
    </section>
  );
}
