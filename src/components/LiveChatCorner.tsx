import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Maximize2,
  Mic,
  MicOff,
  Moon,
  Power,
  RotateCcw,
  Send,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import type { ChatMessage, VoiceEngineState, VoiceSttEngineMode, WakeListenerState } from '../types/vision';
import { formatVoiceEngineStateLabel } from '../engine/voice';
import { MiniSphere } from './MiniSphere';

interface LiveChatCornerProps {
  messages: ChatMessage[];
  voiceState: VoiceEngineState;
  speechPhase?: 'idle' | 'generating' | 'playing';
  sttEngine?: VoiceSttEngineMode;
  wakeListenerState?: WakeListenerState;
  ttsNotice?: string | null;
  isAwake: boolean;
  micActive: boolean;
  micLevel: number;
  partialTranscript: string;
  voiceError: string | null;
  kokoroReady: boolean;
  isSending: boolean;
  inputValue: string;
  onInputChange: (val: string) => void;
  onSend: () => void;
  onCancelStream: () => void;
  onToggleMic: () => void;
  onToggleStandby: () => void;
  onStopSpeech: () => void;
  onSpeakMessage?: (msg: ChatMessage) => void;
  speakingMessageId?: string | null;
  activeTtsEngineLabel?: string | null;
  onRetryMessage: (assistantMsgId: string) => void;
  onExpandToFullChat: () => void;
  onOpenVoiceSettings: () => void;
  accentColor: string;
  secondaryColor: string;
  onClose?: () => void;
}

export function LiveChatCorner({
  messages,
  voiceState,
  speechPhase = 'idle',
  sttEngine = 'manual_only',
  wakeListenerState = 'stopped',
  ttsNotice = null,
  isAwake,
  micActive,
  micLevel,
  partialTranscript,
  voiceError,
  kokoroReady,
  isSending,
  inputValue,
  onInputChange,
  onSend,
  onCancelStream,
  onToggleMic,
  onToggleStandby,
  onStopSpeech,
  onSpeakMessage,
  speakingMessageId = null,
  activeTtsEngineLabel = null,
  onRetryMessage,
  onExpandToFullChat,
  onOpenVoiceSettings,
  accentColor,
  secondaryColor,
  onClose,
}: LiveChatCornerProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, partialTranscript, messages[messages.length - 1]?.content]);

  const isGeneratingSpeech = speechPhase === 'generating';
  const isSpeaking = speechPhase === 'playing' || voiceState === 'SPEAKING';
  const statusLabel = isGeneratingSpeech
    ? 'Generating speech…'
    : formatVoiceEngineStateLabel(voiceState);
  const operationalForMini =
    !isAwake || voiceState === 'STANDBY' || voiceState === 'SLEEPING'
      ? 'sleep'
      : isSpeaking
        ? 'speaking'
        : micActive
          ? 'listening'
          : isSending || voiceState === 'THINKING' || voiceState === 'RESPONDING'
            ? 'thinking'
            : 'idle';

  const handleCopy = (msg: ChatMessage) => {
    void navigator.clipboard?.writeText(msg.content).then(() => {
      setCopiedId(msg.id);
      window.setTimeout(() => setCopiedId((cur) => (cur === msg.id ? null : cur)), 1500);
    });
  };

  return (
    <section
      data-testid="live-chat-corner"
      aria-label="Live conversation panel"
      className="flex min-h-[260px] flex-1 flex-col overflow-hidden rounded-xl border border-slate-500/18 bg-[#050914]"
    >
      {/* Header */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-500/14 px-3 py-2">
        <div className="flex items-center gap-2 min-w-0">
          <MiniSphere
            size={28}
            accentColor={accentColor}
            secondaryColor={secondaryColor}
            operationalState={operationalForMini}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-display text-xs font-medium tracking-[0.14em] text-slate-100">
                LIVE CHAT
              </span>
              <span className="text-[10.5px] font-medium text-slate-400">
                · {statusLabel}
              </span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onExpandToFullChat}
            aria-label="Open full Chat workspace"
            title="Open full Chat workspace"
            className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-800/70 hover:text-slate-100"
          >
            <Maximize2 className="h-3 w-3" />
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Hide live chat"
              title="Hide live chat"
              className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-800/70 hover:text-slate-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable shared messages */}
      <div
        ref={scrollRef}
        className="vision-scroll flex-1 overflow-y-auto px-3 py-2.5 space-y-2.5"
      >
        {messages.length === 0 && !partialTranscript ? (
          <div className="flex h-full flex-col items-center justify-center text-center px-3 gap-2">
            <p className="text-[11.5px] text-slate-400 leading-relaxed">
              {isAwake
                ? 'Type or speak below. VISION replies appear here and speak aloud via your active TTS engine.'
                : wakeListenerState === 'active'
                  ? 'Standby · Mic ON 24/7 — say “VISION” to wake automatically.'
                  : wakeListenerState === 'waiting_permission'
                    ? 'Standby · Click anywhere once to enable 24/7 “VISION” mic.'
                    : 'VISION is in standby. Wake to start a conversation.'}
            </p>
            {!kokoroReady && (
              <button
                type="button"
                onClick={onOpenVoiceSettings}
                className="rounded-md border border-sky-400/30 bg-sky-950/35 px-2.5 py-1 text-[10.5px] text-sky-200 hover:border-sky-300/50"
              >
                Set Up Local Voice (Kokoro-82M)
              </button>
            )}
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className={`group flex flex-col gap-0.5 ${isUser ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[92%] rounded-xl px-2.5 py-1.5 text-[12px] leading-relaxed ${
                    isUser
                      ? 'bg-blue-500/18 border border-blue-400/25 text-slate-100'
                      : msg.error
                        ? 'bg-red-950/55 border border-red-500/30 text-red-100'
                        : 'bg-[#0b1223] border border-slate-500/15 text-slate-200'
                  }`}
                >
                  <div className="whitespace-pre-wrap break-words">{msg.content}</div>
                  {msg.toolCalls && msg.toolCalls.length > 0 && (
                    <div className="mt-1.5 space-y-1 border-t border-slate-500/15 pt-1 text-[10.5px] text-sky-300/90">
                      {msg.toolCalls.map((tc) => (
                        <div key={tc.id} className="truncate">
                          Tool: {tc.name} — {tc.result || tc.error || tc.status}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1.5 px-1 text-[9.5px] text-slate-500">
                  <span className="font-mono-tabular">
                    {new Date(msg.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                  {msg.transcriptSource === 'voice' && <span>· voice</span>}
                  {!isUser && msg.visionEmotion && (
                    <span className="capitalize">· {msg.visionEmotion}</span>
                  )}
                  {!isUser && !msg.error && onSpeakMessage && (
                    <button
                      type="button"
                      onClick={() =>
                        speakingMessageId === msg.id ? onStopSpeech() : onSpeakMessage(msg)
                      }
                      aria-label={
                        speakingMessageId === msg.id ? 'Stop speaking message' : 'Speak message'
                      }
                      title={
                        speakingMessageId === msg.id ? 'Stop TTS playback' : 'Play with VISION TTS'
                      }
                      className={`inline-flex items-center gap-0.5 hover:text-sky-200 transition-colors ${
                        speakingMessageId === msg.id ? 'text-sky-300' : 'text-slate-400'
                      }`}
                    >
                      {speakingMessageId === msg.id ? (
                        <Square className="h-2.5 w-2.5 fill-current" />
                      ) : (
                        <Volume2 className="h-2.5 w-2.5" />
                      )}
                      <span>{speakingMessageId === msg.id ? 'Stop' : 'Speak'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleCopy(msg)}
                    aria-label="Copy message"
                    className="opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-slate-200 transition-opacity"
                  >
                    {copiedId === msg.id ? (
                      <Check className="h-2.5 w-2.5 text-emerald-400" />
                    ) : (
                      <Copy className="h-2.5 w-2.5" />
                    )}
                  </button>
                  {!isUser && (msg.error || msg.cancelled) && (
                    <button
                      type="button"
                      onClick={() => onRetryMessage(msg.id)}
                      aria-label="Retry response"
                      className="inline-flex items-center gap-0.5 text-blue-400 hover:text-blue-300"
                    >
                      <RotateCcw className="h-2.5 w-2.5" />
                      Retry
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}

        {partialTranscript && (
          <div className="flex flex-col items-end">
            <div className="max-w-[92%] rounded-xl border border-blue-400/35 bg-blue-950/35 px-2.5 py-1.5 text-[11.5px] italic text-blue-100">
              {partialTranscript}
            </div>
            <span className="px-1 text-[9.5px] text-blue-400">Live transcript…</span>
          </div>
        )}
      </div>

      {/* Honest voice activity & error strip */}
      {(micActive || isGeneratingSpeech || isSpeaking || ttsNotice || voiceError) && (
        <div className="shrink-0 border-t border-slate-500/12 px-3 py-1.5 space-y-1 bg-[#040812]">
          {micActive && (
            <div className="flex items-center gap-2">
              <Mic className="h-3 w-3 shrink-0 text-sky-400" />
              <div className="h-1 flex-1 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full bg-sky-400 transition-[width] duration-75"
                  style={{ width: `${Math.max(4, Math.min(100, Math.round(micLevel * 140)))}%` }}
                />
              </div>
            </div>
          )}
          {isGeneratingSpeech && !isSpeaking && (
            <div className="flex items-center justify-between gap-2 text-[10.5px] text-sky-200">
              <span className="inline-flex items-center gap-1.5">
                <Volume2 className="h-3 w-3 text-sky-400" />
                Generating speech…
              </span>
              <button
                type="button"
                onClick={onStopSpeech}
                className="rounded px-1.5 py-0.5 text-[10px] text-red-300 hover:bg-red-500/15"
              >
                Cancel
              </button>
            </div>
          )}
          {isSpeaking && (
            <div className="flex items-center justify-between gap-2 text-[10.5px] text-blue-200">
              <span className="inline-flex items-center gap-1.5">
                <Volume2 className="h-3 w-3 text-blue-400" />
                Speaking via {activeTtsEngineLabel || 'VISION TTS'}
              </span>
              <button
                type="button"
                onClick={onStopSpeech}
                className="rounded px-1.5 py-0.5 text-[10px] text-red-300 hover:bg-red-500/15"
              >
                Stop
              </button>
            </div>
          )}
          {ttsNotice && (
            <div
              role="status"
              className="flex items-start justify-between gap-2 rounded-md border border-amber-400/25 bg-amber-950/40 px-2 py-1 text-[10.5px] leading-snug text-amber-200"
            >
              <span className="break-words min-w-0 flex-1">{ttsNotice}</span>
              <button
                type="button"
                onClick={onOpenVoiceSettings}
                className="shrink-0 text-amber-100 hover:text-white underline"
              >
                Voice Setup
              </button>
            </div>
          )}
          {voiceError && voiceError !== ttsNotice && (
            <div className="flex items-start justify-between gap-2 text-[10.5px] leading-snug text-red-300">
              <span className="break-words min-w-0 flex-1">{voiceError}</span>
              <button
                type="button"
                onClick={onOpenVoiceSettings}
                className="shrink-0 text-blue-300 hover:text-blue-200 underline"
              >
                Voice Setup
              </button>
            </div>
          )}
        </div>
      )}

      {/* Composer: Text + Mic + Standby/Wake + Send */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (isSending) onCancelStream();
          else onSend();
        }}
        className="flex shrink-0 items-center gap-1 border-t border-slate-500/14 bg-[#060b18] px-2 py-2"
      >
        <button
          type="button"
          onClick={onToggleStandby}
          aria-label={isAwake ? 'Enter Standby' : 'Wake VISION'}
          title={isAwake ? 'Enter Standby (pause rendering)' : 'Wake VISION'}
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition-colors ${
            isAwake
              ? 'border-slate-500/20 text-slate-400 hover:border-slate-400/40 hover:text-slate-100'
              : 'border-blue-400/45 bg-blue-500/20 text-blue-200 hover:bg-blue-500/30'
          }`}
        >
          {isAwake ? <Moon className="h-3.5 w-3.5" /> : <Power className="h-3.5 w-3.5" />}
        </button>

        <button
          type="button"
          onClick={onToggleMic}
          aria-label={
            micActive
              ? 'Stop microphone'
              : sttEngine === 'browser_opt_in'
                ? 'Start voice listening (Browser Speech API · not offline)'
                : 'Start live mic meter (no offline STT installed)'
          }
          title={
            micActive
              ? 'Stop listening'
              : sttEngine === 'browser_opt_in'
                ? 'Listen with Browser Speech API (not offline)'
                : 'Live mic reactivity only (enable Browser STT in Voice Settings or type)'
          }
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition-colors ${
            micActive
              ? 'border-sky-400/60 bg-sky-500/25 text-sky-100'
              : 'border-slate-500/20 text-slate-400 hover:border-blue-400/40 hover:text-white'
          }`}
        >
          {micActive ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
        </button>

        <input
          type="text"
          value={inputValue}
          onChange={(e) => onInputChange(e.target.value)}
          placeholder={isAwake ? 'Message…' : 'Wake or type…'}
          aria-label="Live chat message"
          className="min-w-0 flex-1 bg-transparent px-1.5 text-[12px] text-slate-100 placeholder-slate-500 outline-none"
        />

        {isSending ? (
          <button
            type="button"
            onClick={onCancelStream}
            aria-label="Stop generating"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-red-600/90 text-white hover:bg-red-500"
          >
            <Square className="h-2.5 w-2.5 fill-white" />
          </button>
        ) : (
          <button
            type="submit"
            disabled={!inputValue.trim()}
            aria-label="Send message"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-40"
          >
            <Send className="h-3 w-3" />
          </button>
        )}
      </form>
    </section>
  );
}
