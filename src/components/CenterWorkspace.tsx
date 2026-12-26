import { useRef, useState } from 'react';
import {
  ChevronDown,
  Expand,
  FileText,
  MessageSquare,
  Mic,
  Minimize2,
  Moon,
  Paperclip,
  RotateCcw,
  Search,
  Send,
  SlidersHorizontal,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import type {
  AIProviderId,
  ChatAttachment,
  ChatMessage,
  DisintegrationMode,
  EmotionId,
  EngineTelemetry,
  OperationalState,
  WorkspaceMode,
} from '../types/vision';
import type { AtomicEngineState } from '../engine/AtomicParticleEngine';
import { EMOTION_LIST, OPERATIONAL_STATE_LABELS } from '../engine/emotionEngine';
import { COLOR_PRESET_LIST } from '../engine/colorEngine';
import { AtomicSphereCanvas } from './AtomicSphereCanvas';
import { LivingEnergyWaves } from './LivingEnergyWaves';
import { VisionLogo } from './VisionLogo';

interface CenterWorkspaceProps {
  engineState: AtomicEngineState;
  telemetry: EngineTelemetry | null;
  onTelemetry?: (t: EngineTelemetry) => void;
  aiOnline: boolean;
  onOpenSecrets: () => void;
  workspaceMode: WorkspaceMode;
  onChangeMode: (mode: WorkspaceMode) => void;
  messages: ChatMessage[];
  isSending: boolean;
  inputValue: string;
  onInputChange: (val: string) => void;
  onSend: () => void;
  attachments: ChatAttachment[];
  onAddAttachment: (att: ChatAttachment) => void;
  onRemoveAttachment: (id: string) => void;
  activeProvider: AIProviderId;
  activeModel: string;
  onSelectProviderModel: (provider: AIProviderId, model: string) => void;
  availableModels: Array<{ provider: AIProviderId; model: string; label: string }>;
  isListening: boolean;
  onToggleVoice: () => void;
  onQuickAction: (action: 'search_google' | 'open_instagram' | 'research' | 'summarize') => void;
  onChangeOperationalState: (s: OperationalState) => void;
  onChangeDisintegration: (d: DisintegrationMode) => void;
  onSelectManualEmotion: (e: EmotionId | null) => void;
  onSelectColorPreset: (id: (typeof COLOR_PRESET_LIST)[number]['id']) => void;
  resetSignal: number;
  onResetCamera: () => void;
  onSpeakMessage: (msg: ChatMessage) => void;
  backgroundStyle: 'matte_black' | 'deep_navy' | 'obsidian_radial';
  showThread: boolean;
  onToggleThread: () => void;
}

function GoogleIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

function InstagramIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
      <defs>
        <linearGradient id="ig-btn-grad" x1="2" y1="22" x2="22" y2="2" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#feda75" />
          <stop offset="28%" stopColor="#fa7e1e" />
          <stop offset="56%" stopColor="#d62976" />
          <stop offset="82%" stopColor="#962fbf" />
          <stop offset="100%" stopColor="#4f5bd5" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="20" height="20" rx="5.5" fill="url(#ig-btn-grad)" />
      <circle cx="12" cy="12" r="4.2" stroke="white" strokeWidth="1.8" fill="none" />
      <circle cx="17.3" cy="6.7" r="1.2" fill="white" />
    </svg>
  );
}



export function CenterWorkspace({
  engineState,
  telemetry,
  onTelemetry,
  aiOnline,
  onOpenSecrets,
  workspaceMode,
  onChangeMode,
  messages,
  isSending,
  inputValue,
  onInputChange,
  onSend,
  attachments,
  onAddAttachment,
  onRemoveAttachment,
  activeProvider,
  activeModel,
  onSelectProviderModel,
  availableModels,
  isListening,
  onToggleVoice,
  onQuickAction,
  onChangeOperationalState,
  onChangeDisintegration,
  onSelectManualEmotion,
  onSelectColorPreset,
  resetSignal,
  onResetCamera,
  onSpeakMessage,
  backgroundStyle,
  showThread,
  onToggleThread,
}: CenterWorkspaceProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [controlsOpen, setControlsOpen] = useState(false);

  const bgClass =
    backgroundStyle === 'matte_black'
      ? 'bg-[#020409]'
      : backgroundStyle === 'deep_navy'
        ? 'bg-[#050a18]'
        : 'bg-[radial-gradient(circle_at_50%_36%,#0c1733_0%,#03060e_58%,#020409_100%)]';

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const isText =
      file.type.startsWith('text/') ||
      /\.(md|txt|json|csv|ts|tsx|js|py|html)$/i.test(file.name);
    if (isText) {
      const reader = new FileReader();
      reader.onload = () => {
        onAddAttachment({
          id: `att-${Date.now()}`,
          name: file.name,
          type: file.type || 'text/plain',
          size: file.size,
          textContent: String(reader.result ?? '').slice(0, 8000),
        });
      };
      reader.readAsText(file);
    } else {
      onAddAttachment({
        id: `att-${Date.now()}`,
        name: file.name,
        type: file.type || 'application/octet-stream',
        size: file.size,
      });
    }
    e.target.value = '';
  };

  const modes: Array<{ id: WorkspaceMode; label: string }> = [
    { id: 'browse', label: 'Browse' },
    { id: 'search', label: 'Search' },
    { id: 'research', label: 'Research' },
    { id: 'assist', label: 'Assist' },
  ];

  const isSleep = engineState.operationalState === 'sleep';
  const isSpread = engineState.disintegrationMode !== 'none';

  return (
    <main
      data-testid="vision-workspace"
      data-state={engineState.operationalState}
      data-emotion={engineState.emotion.manualEmotion ?? engineState.visionEmotion}
      className={`relative flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-400/14 ${bgClass}`}
    >
      {/* Full-bleed interactive 3D atomic sphere canvas so atoms spread freely through the whole page */}
      <div className="absolute inset-0 z-0">
        <AtomicSphereCanvas
          engineState={engineState}
          qualityPreset={engineState.particleEngine.qualityPreset}
          onTelemetry={onTelemetry}
          resetSignal={resetSignal}
        />
      </div>

      {/* Living, audio- and pointer-reactive electric-blue silk energy waves at bottom */}
      <LivingEnergyWaves
        operationalState={engineState.operationalState}
        disintegrationMode={engineState.disintegrationMode}
        audioEnergy={engineState.audioEnergy}
        audioBass={engineState.audioBass}
        audioMid={engineState.audioMid}
        colorMain={engineState.appearance.palette.mainParticles}
        colorOrbital={engineState.appearance.palette.orbitalTrails}
        colorWave={engineState.appearance.palette.energyWaves}
      />

      {/* Top-right floating status pill + spread toggle + discreet controls toggle */}
      <div className="pointer-events-none absolute right-5 top-4 z-20 flex items-center gap-2">
        {messages.length > 0 && (
          <button
            type="button"
            onClick={onToggleThread}
            className={`pointer-events-auto flex h-8 items-center gap-1.5 rounded-full border px-3 text-[11.5px] font-medium transition-colors whitespace-nowrap ${
              showThread
                ? 'border-blue-400/40 bg-blue-500/18 text-blue-100'
                : 'border-slate-500/22 bg-[#070c18]/90 text-slate-300 hover:text-white'
            }`}
          >
            <MessageSquare className="h-3 w-3" />
            {showThread ? 'Sphere' : `Chat (${messages.length})`}
          </button>
        )}

        <button
          type="button"
          onClick={() => onChangeDisintegration(isSpread ? 'none' : 'full')}
          aria-pressed={isSpread}
          aria-label={isSpread ? 'Reassemble sphere' : 'Spread atoms across page'}
          title={isSpread ? 'Reassemble sphere' : 'Spread atoms across page'}
          className={`pointer-events-auto flex h-8 w-8 items-center justify-center rounded-full border transition-colors ${
            isSpread
              ? 'border-blue-400/50 bg-blue-500/22 text-blue-100 shadow-[0_0_12px_rgba(59,130,246,0.35)]'
              : 'border-slate-500/20 bg-[#070c18]/90 text-slate-400 hover:text-white'
          }`}
        >
          {isSpread ? <Minimize2 className="h-3.5 w-3.5" /> : <Expand className="h-3.5 w-3.5" />}
        </button>

        <button
          type="button"
          onClick={() => setControlsOpen((v) => !v)}
          aria-expanded={controlsOpen}
          aria-label="Toggle sphere controls"
          title="Sphere controls"
          className={`pointer-events-auto flex h-8 w-8 items-center justify-center rounded-full border transition-colors ${
            controlsOpen
              ? 'border-blue-400/45 bg-blue-500/18 text-blue-200'
              : 'border-slate-500/20 bg-[#070c18]/90 text-slate-400 hover:text-white'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={onOpenSecrets}
          title={aiOnline ? 'AI provider connected — click to manage Secrets' : 'No AI key connected — click to configure Secrets'}
          className="pointer-events-auto flex h-8 items-center gap-2 rounded-full border border-slate-500/25 bg-[#060c18]/92 px-3.5 text-xs font-medium text-slate-100 hover:border-blue-400/40 transition-colors whitespace-nowrap"
        >
          <span
            className={`h-2 w-2 rounded-full ${
              aiOnline
                ? 'bg-sky-400 shadow-[0_0_8px_#38bdf8]'
                : 'bg-sky-400/70 shadow-[0_0_6px_rgba(56,189,248,0.45)]'
            }`}
          />
          <span>{aiOnline ? 'Online' : 'Offline'}</span>
        </button>
      </div>

      {/* Collapsible sphere control popover */}
      {controlsOpen && (
        <div className="absolute right-5 top-14 z-30 w-[300px] rounded-xl border border-slate-500/24 bg-[#070d1a] p-3.5 text-xs shadow-2xl space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-medium text-slate-200">Sphere Controls</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onChangeOperationalState(isSleep ? 'idle' : 'sleep')}
                className="inline-flex items-center gap-1 rounded-md border border-slate-500/22 bg-[#0d1426] px-2 py-1 text-[11px] text-slate-300 hover:text-white"
              >
                {isSleep ? <Sun className="h-3 w-3" /> : <Moon className="h-3 w-3" />}
                {isSleep ? 'Wake' : 'Sleep'}
              </button>
              <button
                type="button"
                onClick={onResetCamera}
                aria-label="Reset sphere zoom and angle"
                className="inline-flex items-center gap-1 rounded-md border border-slate-500/22 bg-[#0d1426] px-2 py-1 text-[11px] text-slate-300 hover:text-white"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <label className="space-y-1">
              <span className="text-slate-500">State</span>
              <select
                value={engineState.operationalState}
                onChange={(e) => onChangeOperationalState(e.target.value as OperationalState)}
                aria-label="Sphere operational state"
                className="w-full rounded-md border border-slate-500/20 bg-[#0b1222] px-2 py-1.5 text-slate-200 outline-none"
              >
                {Object.entries(OPERATIONAL_STATE_LABELS).map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-slate-500">Field</span>
              <select
                value={engineState.disintegrationMode}
                onChange={(e) => onChangeDisintegration(e.target.value as DisintegrationMode)}
                aria-label="Disintegration mode"
                className="w-full rounded-md border border-slate-500/20 bg-[#0b1222] px-2 py-1.5 text-slate-200 outline-none"
              >
                <option value="none">Assembled</option>
                <option value="partial">Partial</option>
                <option value="gentle">Gentle</option>
                <option value="full">Full</option>
                <option value="explosive">Explosive</option>
                <option value="vortex">Vortex</option>
              </select>
            </label>
          </div>

          <label className="block space-y-1 text-[11px]">
            <span className="text-slate-500">Emotion</span>
            <select
              value={engineState.emotion.manualEmotion ?? ''}
              onChange={(e) =>
                onSelectManualEmotion((e.target.value || null) as EmotionId | null)
              }
              aria-label="Manual emotion override"
              className="w-full rounded-md border border-slate-500/20 bg-[#0b1222] px-2 py-1.5 text-slate-200 outline-none"
            >
              <option value="">Auto ({engineState.visionEmotion})</option>
              {EMOTION_LIST.map((em) => (
                <option key={em.id} value={em.id}>
                  {em.label}
                </option>
              ))}
            </select>
          </label>

          <div className="flex items-center justify-between pt-0.5">
            <div className="flex items-center gap-1.5">
              {COLOR_PRESET_LIST.slice(0, 7).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  title={preset.name}
                  aria-label={`Color preset ${preset.name}`}
                  onClick={() => onSelectColorPreset(preset.id)}
                  className={`h-4 w-4 rounded-full border transition-transform hover:scale-110 ${
                    engineState.appearance.preset === preset.id
                      ? 'border-white scale-110'
                      : 'border-white/20'
                  }`}
                  style={{ backgroundColor: preset.swatch }}
                />
              ))}
            </div>
            {telemetry && (
              <span className="font-mono-tabular text-[10px] text-slate-500">
                {telemetry.activeParticles.toLocaleString()} pts
              </span>
            )}
          </div>
        </div>
      )}

      {/* Spacer keeping identity & composer anchored cleanly below the hero sphere; passes pointer events to full-bleed sphere canvas */}
      <div className="pointer-events-none relative z-10 min-h-0 flex-1 overflow-hidden">
        {/* Active conversation thread drawer */}
        {showThread && (
          <div className="pointer-events-auto absolute inset-0 z-10 flex flex-col justify-end bg-[#03060f]/78">
            <div className="vision-scroll flex-1 overflow-y-auto px-6 pt-14 pb-5 space-y-4">
              {messages.map((msg) => {
                const isUser = msg.role === 'user';
                return (
                  <div
                    key={msg.id}
                    className={`flex gap-3 max-w-[74ch] ${isUser ? 'ml-auto flex-row-reverse' : 'mr-auto'}`}
                  >
                    <div className="mt-0.5 shrink-0">
                      {isUser ? (
                        <div className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-700/60 text-xs font-medium text-slate-200">
                          U
                        </div>
                      ) : (
                        <div className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-500/15 border border-blue-400/25">
                          <VisionLogo size={16} />
                        </div>
                      )}
                    </div>
                    <div
                      className={`min-w-0 rounded-xl px-3.5 py-2.5 text-[13.5px] leading-relaxed ${
                        isUser
                          ? 'bg-blue-500/18 border border-blue-400/25 text-slate-100'
                          : msg.error
                            ? 'bg-red-950/60 border border-red-500/30 text-red-100'
                            : 'bg-[#0b1223] border border-slate-500/15 text-slate-200'
                      }`}
                    >
                      <div className="whitespace-pre-wrap break-words">{msg.content}</div>
                      {!isUser && !msg.error && (
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-[10.5px] text-slate-500">
                          {msg.provider && (
                            <span className="font-mono-tabular">
                              {msg.provider} · {msg.model}
                            </span>
                          )}
                          {msg.visionEmotion && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="capitalize">{msg.visionEmotion}</span>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => onSpeakMessage(msg)}
                            className="ml-auto text-blue-400 hover:text-blue-300"
                          >
                            Speak
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Lower identity + inline modes + single-line composer + 4 rounded quick buttons */}
      <div className="pointer-events-none relative z-10 shrink-0 px-6 pb-12 pt-1">
        {!showThread && (
          <div className="mb-5 flex flex-col items-center text-center">
            <h1 className="font-display text-[36px] font-medium tracking-[0.28em] text-white leading-none pl-[0.28em]">
              VISION
            </h1>
            <div className="pointer-events-auto mt-3.5 flex items-center justify-center gap-3 text-[13px]">
              {modes.map((m, idx) => {
                const active = workspaceMode === m.id;
                return (
                  <div key={m.id} className="flex items-center gap-3">
                    {idx > 0 && (
                      <span
                        aria-hidden="true"
                        className="h-1 w-1 rounded-full bg-blue-400/55"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => onChangeMode(m.id)}
                      className={`font-medium transition-colors whitespace-nowrap ${
                        active ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {m.label}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="pointer-events-auto mx-auto max-w-[680px] space-y-3.5">
          {attachments.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {attachments.map((att) => (
                <div
                  key={att.id}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-500/20 bg-[#0b1223] px-2.5 py-1 text-[11px] text-slate-300"
                >
                  <FileText className="h-3 w-3 text-blue-400" />
                  <span className="max-w-[160px] truncate">{att.name}</span>
                  <button
                    type="button"
                    aria-label={`Remove attachment ${att.name}`}
                    onClick={() => onRemoveAttachment(att.id)}
                    className="text-slate-500 hover:text-slate-200"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Sleek single-line capsule input bar matching reference */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSend();
            }}
            className="flex h-[58px] items-center gap-2 rounded-2xl border border-slate-400/28 bg-[#070c16]/95 px-3 shadow-[0_0_28px_rgba(37,99,235,0.06)] focus-within:border-blue-400/55 transition-colors"
          >
            <input
              ref={fileRef}
              type="file"
              className="hidden"
              onChange={handleFileChange}
              aria-label="Upload attachment"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              aria-label="Attach file"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-300 hover:bg-slate-800/60 hover:text-white transition-colors"
            >
              <Paperclip className="h-[18px] w-[18px] -rotate-45" />
            </button>

            <input
              type="text"
              value={inputValue}
              onChange={(e) => onInputChange(e.target.value)}
              placeholder={
                workspaceMode === 'search'
                  ? 'Search the web or tell me what to find...'
                  : workspaceMode === 'research'
                    ? 'Ask me to research any topic...'
                    : 'Ask me anything or tell me what to do...'
              }
              aria-label="Message VISION"
              className="min-w-0 flex-1 bg-transparent px-1 text-[13.5px] text-slate-100 placeholder-slate-400 outline-none"
            />

            <div className="relative flex items-center shrink-0">
              <Sparkles className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-violet-300" />
              <select
                value={`${activeProvider}::${activeModel}`}
                onChange={(e) => {
                  const [p, m] = e.target.value.split('::');
                  onSelectProviderModel(p as AIProviderId, m);
                }}
                aria-label="Select AI model"
                className="h-9 max-w-[164px] appearance-none rounded-xl border border-slate-500/25 bg-[#0e1526] pl-7.5 pr-6 text-[11.5px] font-medium text-slate-200 outline-none hover:border-slate-400/40 focus:border-blue-400/50 truncate"
              >
                <optgroup label="OpenRouter">
                  {availableModels
                    .filter((entry) => entry.provider === 'openrouter')
                    .map((entry) => (
                      <option
                        key={`${entry.provider}::${entry.model}`}
                        value={`${entry.provider}::${entry.model}`}
                      >
                        {entry.label.replace(/^OpenRouter ·\s*/i, '')}
                      </option>
                    ))}
                </optgroup>
                <optgroup label="NVIDIA">
                  {availableModels
                    .filter((entry) => entry.provider === 'nvidia')
                    .map((entry) => (
                      <option
                        key={`${entry.provider}::${entry.model}`}
                        value={`${entry.provider}::${entry.model}`}
                      >
                        {entry.label.replace(/^NVIDIA ·\s*/i, '')}
                      </option>
                    ))}
                </optgroup>
              </select>
              <ChevronDown className="pointer-events-none absolute right-2 h-3 w-3 text-slate-400" />
            </div>

            <button
              type="button"
              onClick={onToggleVoice}
              aria-label={isListening ? 'Stop microphone' : 'Activate microphone'}
              title={isListening ? 'Stop voice input' : 'Voice input'}
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors ${
                isListening
                  ? 'bg-blue-500/25 text-blue-200 ring-1 ring-blue-400/50'
                  : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-100'
              }`}
            >
              <Mic className="h-4 w-4" />
            </button>

            <button
              type="submit"
              disabled={isSending || !inputValue.trim()}
              aria-label="Send message"
              title="Send message"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-[0_0_16px_rgba(37,99,235,0.45)] hover:bg-blue-500 disabled:opacity-70 transition-colors"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>

          {/* 4 dark rounded action buttons on a single clean row matching reference */}
          <div className="flex flex-wrap sm:flex-nowrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => onQuickAction('search_google')}
              className="inline-flex h-9 items-center gap-2 rounded-xl border border-slate-500/18 bg-[#0b101d]/92 px-3.5 text-[12px] font-medium text-slate-200 hover:border-blue-400/35 hover:bg-[#11192e] hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              <GoogleIcon />
              <span>Search on Google</span>
            </button>
            <button
              type="button"
              onClick={() => onQuickAction('open_instagram')}
              className="inline-flex h-9 items-center gap-2 rounded-xl border border-slate-500/18 bg-[#0b101d]/92 px-3.5 text-[12px] font-medium text-slate-200 hover:border-blue-400/35 hover:bg-[#11192e] hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              <InstagramIcon />
              <span>Open Instagram</span>
            </button>
            <button
              type="button"
              onClick={() => onQuickAction('research')}
              className="inline-flex h-9 items-center gap-2 rounded-xl border border-slate-500/18 bg-[#0b101d]/92 px-3.5 text-[12px] font-medium text-slate-200 hover:border-blue-400/35 hover:bg-[#11192e] hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Search className="h-3.5 w-3.5 text-slate-300 shrink-0" />
              <span>Research for me</span>
            </button>
            <button
              type="button"
              onClick={() => onQuickAction('summarize')}
              className="inline-flex h-9 items-center gap-2 rounded-xl border border-slate-500/18 bg-[#0b101d]/92 px-3.5 text-[12px] font-medium text-slate-200 hover:border-blue-400/35 hover:bg-[#11192e] hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              <FileText className="h-3.5 w-3.5 text-slate-300 shrink-0" />
              <span>Summarise this page</span>
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
