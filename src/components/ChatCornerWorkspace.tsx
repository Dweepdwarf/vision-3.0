import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Mic,
  MicOff,
  Moon,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Power,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import type { ChatMessage, Conversation, VoiceEngineState, VoiceSttEngineMode, WakeListenerState } from '../types/vision';
import { formatVoiceEngineStateLabel } from '../engine/voice';
import { formatUsdCost } from '../utils/modelCatalog';
import { VisionLogo } from './VisionLogo';

interface ChatCornerWorkspaceProps {
  conversations: Conversation[];
  activeConversationId: string | null;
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
  onSelectConversation: (id: string) => void;
  onNewChat: () => void;
  onTogglePin: (id: string) => void;
  onRenameConversation: (id: string, title: string) => void;
  onDeleteConversation: (id: string) => void;
  onEditMessage: (messageId: string, newContent: string) => void;
  onRetryMessage: (assistantMsgId: string) => void;
  onRegenerateLast: () => void;
  onOpenVoiceSettings: () => void;
}

export function ChatCornerWorkspace({
  conversations,
  activeConversationId,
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
  onSelectConversation,
  onNewChat,
  onTogglePin,
  onRenameConversation,
  onDeleteConversation,
  onEditMessage,
  onRetryMessage,
  onRegenerateLast,
  onOpenVoiceSettings,
}: ChatCornerWorkspaceProps) {
  const [search, setSearch] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editMsgText, setEditMsgText] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filteredConvs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const sorted = [...conversations].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
    if (!q) return sorted;
    return sorted.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.messages.some((m) => m.content.toLowerCase().includes(q)),
    );
  }, [conversations, search]);

  const handleCopy = (msg: ChatMessage) => {
    void navigator.clipboard?.writeText(msg.content).then(() => {
      setCopiedId(msg.id);
      window.setTimeout(() => setCopiedId((cur) => (cur === msg.id ? null : cur)), 1500);
    });
  };

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden bg-[#040710]/96">
      {/* Left conversation list */}
      <aside className="hidden md:flex w-[240px] shrink-0 flex-col border-r border-slate-500/14 bg-[#03060d] p-3 gap-2">
        <button
          type="button"
          onClick={onNewChat}
          className="flex h-9 items-center justify-center gap-2 rounded-lg bg-blue-600 px-3 text-xs font-medium text-white hover:bg-blue-500"
        >
          <Plus className="h-3.5 w-3.5" />
          New Chat
        </button>

        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search conversations…"
            aria-label="Search conversations"
            className="h-8 w-full rounded-lg border border-slate-500/20 bg-[#080e1c] pl-8 pr-2 text-xs text-slate-200 placeholder-slate-500 outline-none focus:border-blue-400/50"
          />
        </div>

        <div className="vision-scroll flex-1 overflow-y-auto space-y-1">
          {filteredConvs.length === 0 ? (
            <p className="px-2 py-3 text-xs text-slate-500">No conversations found.</p>
          ) : (
            filteredConvs.map((conv) => {
              const isActive = conv.id === activeConversationId;
              const isRenaming = renamingId === conv.id;
              const isConfirmDel = confirmDeleteId === conv.id;

              return (
                <div
                  key={conv.id}
                  className={`group rounded-lg border px-2.5 py-2 text-xs transition-colors ${
                    isActive
                      ? 'border-blue-400/35 bg-blue-500/14 text-slate-100'
                      : 'border-transparent text-slate-400 hover:bg-slate-800/45 hover:text-slate-200'
                  }`}
                >
                  {isRenaming ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (renameText.trim()) onRenameConversation(conv.id, renameText.trim());
                        setRenamingId(null);
                      }}
                      className="flex items-center gap-1"
                    >
                      <input
                        type="text"
                        value={renameText}
                        onChange={(e) => setRenameText(e.target.value)}
                        autoFocus
                        className="min-w-0 flex-1 rounded bg-[#0c1324] px-1.5 py-0.5 text-xs text-white outline-none border border-blue-400/40"
                      />
                      <button type="submit" aria-label="Save title" className="text-blue-400">
                        <Check className="h-3.5 w-3.5" />
                      </button>
                      <button type="button" onClick={() => setRenamingId(null)} aria-label="Cancel">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </form>
                  ) : isConfirmDel ? (
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-red-300">Delete chat?</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteConversation(conv.id);
                            setConfirmDeleteId(null);
                          }}
                          className="rounded bg-red-600 px-1.5 py-0.5 text-white hover:bg-red-500"
                        >
                          Yes
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded border border-slate-600 px-1.5 py-0.5 text-slate-300"
                        >
                          No
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onSelectConversation(conv.id)}
                        className="min-w-0 flex-1 truncate text-left font-medium"
                      >
                        {conv.pinned ? '★ ' : ''}
                        {conv.title}
                      </button>
                      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100">
                        <button
                          type="button"
                          onClick={() => onTogglePin(conv.id)}
                          aria-label={conv.pinned ? 'Unpin' : 'Pin'}
                          className="p-0.5 hover:text-blue-300"
                        >
                          {conv.pinned ? <PinOff className="h-3 w-3" /> : <Pin className="h-3 w-3" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingId(conv.id);
                            setRenameText(conv.title);
                          }}
                          aria-label="Rename"
                          className="p-0.5 hover:text-white"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(conv.id)}
                          aria-label="Delete"
                          className="p-0.5 hover:text-red-300"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </aside>

      {/* Main conversation canvas */}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-11 shrink-0 items-center justify-between border-b border-slate-500/14 px-5 text-xs">
          <span className="font-medium text-slate-200">
            Voice &amp; Text Conversation ·{' '}
            <span className="text-slate-400">
              {!isAwake && wakeListenerState === 'active'
                ? 'Standby · Mic ON 24/7 — say “VISION”'
                : !isAwake && wakeListenerState === 'waiting_permission'
                  ? 'Standby · Click once to enable 24/7 mic'
                  : speechPhase === 'generating'
                    ? 'Generating speech…'
                    : formatVoiceEngineStateLabel(voiceState)}
            </span>
          </span>
          <div className="flex items-center gap-2">
            {(speechPhase === 'generating' || voiceState === 'SPEAKING') && (
              <button
                type="button"
                onClick={onStopSpeech}
                className="inline-flex items-center gap-1 rounded-md border border-red-400/30 bg-red-950/40 px-2 py-1 text-[11px] text-red-200 hover:bg-red-900/50"
              >
                <Volume2 className="h-3 w-3" />
                {speechPhase === 'generating' && voiceState !== 'SPEAKING' ? 'Cancel audio' : 'Stop audio'}
              </button>
            )}
            {messages.some((m) => m.role === 'assistant') && (
              <button
                type="button"
                disabled={isSending}
                onClick={onRegenerateLast}
                className="inline-flex items-center gap-1 rounded-md border border-slate-500/20 bg-[#0b1223] px-2 py-1 text-[11px] text-slate-300 hover:border-blue-400/40 hover:text-white disabled:opacity-40"
              >
                <RefreshCw className="h-3 w-3" />
                Regenerate
              </button>
            )}
          </div>
        </div>

        <div className="vision-scroll flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {messages.length === 0 && !partialTranscript ? (
            <div className="flex h-full flex-col items-center justify-center text-center gap-2">
              <VisionLogo size={36} />
              <h2 className="font-display text-lg font-medium tracking-[0.14em] text-slate-100">
                VISION 3.0
              </h2>
              <p className="max-w-sm text-xs text-slate-400 leading-relaxed">
                This full workspace shares the exact same conversation history and Dual TTS voice output (ElevenLabs &amp; Kokoro-82M) with the particle sphere workspace.
              </p>
              {!kokoroReady && (
                <button
                  type="button"
                  onClick={onOpenVoiceSettings}
                  className="mt-2 rounded-lg border border-sky-400/35 bg-sky-950/40 px-3 py-1.5 text-xs text-sky-200 hover:border-sky-300/60"
                >
                  Open Voice Setup (ElevenLabs / Kokoro-82M)
                </button>
              )}
            </div>
          ) : (
            messages.map((msg) => {
              const isUser = msg.role === 'user';
              const isEditing = editingMsgId === msg.id;
              return (
                <div
                  key={msg.id}
                  className={`group flex gap-3 max-w-[76ch] ${isUser ? 'ml-auto flex-row-reverse' : 'mr-auto'}`}
                >
                  <div className="mt-0.5 shrink-0">
                    {isUser ? (
                      <div className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-700/60 text-xs font-medium text-slate-200">
                        U
                      </div>
                    ) : (
                      <div className="flex h-7 w-7 items-center justify-center rounded-full border border-blue-400/25 bg-blue-500/15">
                        <VisionLogo size={16} />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div
                      className={`rounded-xl px-4 py-2.5 text-[13.5px] leading-relaxed ${
                        isUser
                          ? 'bg-blue-500/18 border border-blue-400/25 text-slate-100'
                          : msg.error
                            ? 'bg-red-950/60 border border-red-500/30 text-red-100'
                            : 'bg-[#0b1223] border border-slate-500/15 text-slate-200'
                      }`}
                    >
                      {isEditing ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (editMsgText.trim()) onEditMessage(msg.id, editMsgText.trim());
                            setEditingMsgId(null);
                          }}
                          className="space-y-2"
                        >
                          <textarea
                            value={editMsgText}
                            onChange={(e) => setEditMsgText(e.target.value)}
                            rows={3}
                            className="w-full rounded-lg border border-blue-400/40 bg-[#050914] p-2 text-xs text-white outline-none"
                          />
                          <div className="flex justify-end gap-2 text-xs">
                            <button
                              type="button"
                              onClick={() => setEditingMsgId(null)}
                              className="rounded px-2 py-1 text-slate-400 hover:text-white"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              className="rounded bg-blue-600 px-2.5 py-1 text-white hover:bg-blue-500"
                            >
                              Save
                            </button>
                          </div>
                        </form>
                      ) : (
                        <>
                          <div className="whitespace-pre-wrap break-words">{msg.content}</div>
                          {msg.toolCalls && msg.toolCalls.length > 0 && (
                            <div className="mt-2 space-y-1 border-t border-slate-500/15 pt-2 text-[11px] text-sky-300">
                              {msg.toolCalls.map((tc) => (
                                <div key={tc.id}>
                                  Tool <span className="font-mono-tabular">{tc.name}</span> ({tc.status}):{' '}
                                  {tc.result || tc.error}
                                </div>
                              ))}
                            </div>
                          )}
                        </>
                      )}
                    </div>

                    <div
                      className={`flex flex-wrap items-center gap-x-2 gap-y-1 px-1 text-[10.5px] text-slate-500 ${
                        isUser ? 'justify-end' : 'justify-start'
                      }`}
                    >
                      <span className="font-mono-tabular">
                        {new Date(msg.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      {msg.transcriptSource === 'voice' && <span>· Voice</span>}
                      {!isUser && msg.provider && (
                        <span className="font-mono-tabular">
                          · {msg.provider} · {msg.modelName || msg.model}
                        </span>
                      )}
                      {!isUser && msg.visionEmotion && (
                        <span className="capitalize">· {msg.visionEmotion}</span>
                      )}
                      {!isUser && msg.usage?.totalTokens !== undefined && (
                        <span className="font-mono-tabular">
                          · {msg.usage.totalTokens.toLocaleString()} tok
                        </span>
                      )}
                      {!isUser && msg.estimatedCostUsd !== undefined && (
                        <span className="font-mono-tabular">
                          · est. {formatUsdCost(msg.estimatedCostUsd)}
                        </span>
                      )}
                      {!isUser && !msg.error && onSpeakMessage && (
                        <button
                          type="button"
                          onClick={() =>
                            speakingMessageId === msg.id ? onStopSpeech() : onSpeakMessage(msg)
                          }
                          aria-label={
                            speakingMessageId === msg.id
                              ? 'Stop speaking message'
                              : `Speak message${activeTtsEngineLabel ? ` via ${activeTtsEngineLabel}` : ''}`
                          }
                          title={
                            speakingMessageId === msg.id
                              ? 'Stop TTS playback'
                              : 'Play VISION reply aloud'
                          }
                          className={`inline-flex items-center gap-1 hover:text-sky-200 transition-colors ${
                            speakingMessageId === msg.id ? 'text-sky-300' : 'text-slate-400'
                          }`}
                        >
                          {speakingMessageId === msg.id ? (
                            <Square className="h-3 w-3 fill-current" />
                          ) : (
                            <Volume2 className="h-3 w-3" />
                          )}
                          <span>{speakingMessageId === msg.id ? 'Stop' : 'Speak'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleCopy(msg)}
                        aria-label="Copy message"
                        className="opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-slate-200"
                      >
                        {copiedId === msg.id ? (
                          <Check className="h-3 w-3 text-emerald-400" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                      </button>
                      {isUser && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMsgId(msg.id);
                            setEditMsgText(msg.content);
                          }}
                          aria-label="Edit message"
                          className="opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-slate-200"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                      )}
                      {!isUser && (msg.error || msg.cancelled) && (
                        <button
                          type="button"
                          onClick={() => onRetryMessage(msg.id)}
                          className="inline-flex items-center gap-1 text-blue-400 hover:text-blue-300"
                        >
                          <RotateCcw className="h-2.5 w-2.5" />
                          Retry
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}

          {partialTranscript && (
            <div className="ml-auto flex max-w-[70ch] flex-col items-end">
              <div className="rounded-xl border border-blue-400/35 bg-blue-950/35 px-4 py-2 text-[13px] italic text-blue-100">
                {partialTranscript}
              </div>
              <span className="mt-0.5 text-[10px] text-blue-400">Live transcript…</span>
            </div>
          )}
        </div>

        {/* Bottom composer */}
        <div className="shrink-0 border-t border-slate-500/14 bg-[#050914] px-5 py-3 space-y-2">
          {(micActive || ttsNotice || voiceError) && (
            <div className="mx-auto max-w-[760px] space-y-1.5 text-[11px]">
              {micActive && (
                <div className="flex items-center gap-2">
                  <Mic className="h-3.5 w-3.5 text-sky-400" />
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full bg-sky-400 transition-[width] duration-75"
                      style={{ width: `${Math.max(4, Math.min(100, Math.round(micLevel * 140)))}%` }}
                    />
                  </div>
                </div>
              )}
              {ttsNotice && (
                <div
                  role="status"
                  className="flex items-center justify-between gap-2 rounded-lg border border-amber-400/25 bg-amber-950/40 px-3 py-1.5 text-amber-200"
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
                <div className="text-red-300 break-words leading-snug">{voiceError}</div>
              )}
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (isSending) onCancelStream();
              else onSend();
            }}
            className="mx-auto flex h-12 max-w-[760px] items-center gap-2 rounded-2xl border border-slate-400/22 bg-[#070d1a] px-3 focus-within:border-blue-400/55"
          >
            <button
              type="button"
              onClick={onToggleStandby}
              aria-label={isAwake ? 'Enter Standby' : 'Wake VISION'}
              title={isAwake ? 'Enter Standby' : 'Wake VISION'}
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                isAwake
                  ? 'border-slate-500/20 text-slate-400 hover:text-white'
                  : 'border-blue-400/45 bg-blue-500/20 text-blue-200'
              }`}
            >
              {isAwake ? <Moon className="h-4 w-4" /> : <Power className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onToggleMic}
              aria-label={
                micActive
                  ? 'Stop listening'
                  : sttEngine === 'browser_opt_in'
                    ? 'Start listening (Browser Speech API · not offline)'
                    : 'Start live mic meter (no offline STT installed)'
              }
              title={
                micActive
                  ? 'Stop listening'
                  : sttEngine === 'browser_opt_in'
                    ? 'Listen with Browser Speech API (not offline)'
                    : 'Live mic reactivity only (enable Browser STT in Voice Settings or type)'
              }
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                micActive
                  ? 'border-sky-400/60 bg-sky-500/25 text-sky-100'
                  : 'border-slate-500/20 text-slate-400 hover:text-white'
              }`}
            >
              {micActive ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
            </button>
            <input
              type="text"
              value={inputValue}
              onChange={(e) => onInputChange(e.target.value)}
              placeholder="Message VISION or use the mic to speak…"
              className="min-w-0 flex-1 bg-transparent px-1.5 text-[13.5px] text-slate-100 placeholder-slate-400 outline-none"
            />
            {isSending ? (
              <button
                type="button"
                onClick={onCancelStream}
                aria-label="Stop generating"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-red-600 text-white hover:bg-red-500"
              >
                <Square className="h-3 w-3 fill-white" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!inputValue.trim()}
                aria-label="Send message"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-40"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
