import { useRef, useState } from 'react';
import {
  ChevronDown,
  FileText,
  MessageSquare,
  Mic,
  MicOff,
  Moon,
  Paperclip,
  Power,
  RotateCcw,
  Search,
  Send,
  SlidersHorizontal,
  Sparkles,
  Square,
  Sun,
  Volume2,
  X,
} from 'lucide-react';
import type {
  AIProviderId,
  ChatAttachment,
  ChatMessage,
  ColourProfileId,
  DisintegrationMode,
  EmotionId,
  EngineTelemetry,
  HomeShortcutSlot,
  ModelCatalogResponse,
  OperationalState,
  PhysicalShapeId,
  VoiceEngineState,
  VoiceSttEngineMode,
  WakeListenerState,
  WorkspaceMode,
} from '../types/vision';
import type { AtomicEngineState, AtomicParticleEngine } from '../engine/AtomicParticleEngine';
import type { VISIONIdentityController } from '../engine/VISIONIdentityController';
import { EMOTION_LIST, OPERATIONAL_STATE_LABELS } from '../engine/emotionEngine';
import { COLOUR_EXPRESSION_EIGHT, COLOUR_PROFILES, COLOR_PRESET_LIST } from '../engine/colorEngine';
import { PHYSICAL_SHAPES, PHYSICAL_SHAPE_LIST } from '../engine/ShapeTransformationEngine';
import { MORPH_SHAPE_LIST, type MorphShapeId } from '../engine/morphology';
import { formatUsdCost } from '../utils/modelCatalog';
import { AtomicSphereCanvas } from './AtomicSphereCanvas';
import { LivingEnergyWaves } from './LivingEnergyWaves';
import { VisionLogo } from './VisionLogo';
import { ShortcutIcon } from './settings/ShortcutIcon';
import { HomeModelPicker } from './HomeModelPicker';
import { formatVoiceEngineStateLabel } from '../engine/voice';
import { VisualExplanationOverlay } from './VisualExplanationOverlay';
import type {
  ProjectedVisualLabel,
  VisualMode,
  VisualPlaybackSnapshot,
} from '../engine/visual/types';

interface CenterWorkspaceProps {
  engineState: AtomicEngineState;
  telemetry: EngineTelemetry | null;
  onTelemetry?: (t: EngineTelemetry) => void;
  aiOnline: boolean;
  onOpenSecrets: () => void;
  onOpenAISettings: () => void;
  workspaceMode: WorkspaceMode;
  onChangeMode: (mode: WorkspaceMode) => void;
  messages: ChatMessage[];
  isSending: boolean;
  inputValue: string;
  onInputChange: (val: string) => void;
  onSend: () => void;
  onCancelStream: () => void;
  onRetryMessage: (assistantMsgId: string) => void;
  attachments: ChatAttachment[];
  onAddAttachment: (att: ChatAttachment) => void;
  onRemoveAttachment: (id: string) => void;
  activeProvider: AIProviderId;
  activeModel: string;
  activeModelName: string;
  shortcuts: HomeShortcutSlot[];
  onSelectShortcut: (slot: HomeShortcutSlot) => void;
  onSelectProviderModel: (provider: AIProviderId, model: string, modelName?: string) => void;
  openrouterCatalog: ModelCatalogResponse | null;
  nvidiaCatalog: ModelCatalogResponse | null;
  catalogLoading: Record<AIProviderId, boolean>;
  onRefreshCatalog: (provider: AIProviderId, force?: boolean) => void;
  favourites: string[];
  onToggleFavourite: (key: string) => void;
  identityController?: VISIONIdentityController;
  onQuickAction: (action: 'search_google' | 'open_instagram' | 'research' | 'summarize') => void;
  onChangeOperationalState: (s: OperationalState) => void;
  onChangeDisintegration: (d: DisintegrationMode) => void;
  onSelectManualEmotion: (e: EmotionId | null) => void;
  onSelectColorPreset: (id: (typeof COLOR_PRESET_LIST)[number]['id']) => void;
  onSelectShape?: (shape: PhysicalShapeId) => void;
  onMorphToShape?: (shape: MorphShapeId) => void;
  onEngineReady?: (engine: AtomicParticleEngine | null) => void;
  onSelectColourProfile?: (profile: ColourProfileId) => void;
  onResetOriginalForm?: () => void;
  resetSignal: number;
  onResetCamera: () => void;
  backgroundStyle: 'matte_black' | 'deep_navy' | 'obsidian_radial';
  showThread: boolean;
  onToggleThread: () => void;
  voiceState: VoiceEngineState;
  speechPhase?: 'idle' | 'generating' | 'playing';
  sttEngine?: VoiceSttEngineMode;
  wakeListenerState?: WakeListenerState;
  localSttActive?: boolean;
  ttsNotice?: string | null;
  isAwake: boolean;
  micActive: boolean;
  partialTranscript: string;
  voiceError: string | null;
  onToggleMic: () => void;
  onToggleStandby: () => void;
  sampleAudio?: () => Readonly<import('../types/vision').AudioMetricsFrame>;
  chatWorkspaceNode?: React.ReactNode;
  visualSnapshot?: VisualPlaybackSnapshot | null;
  visualLabels?: ProjectedVisualLabel[];
  visualShowLabels?: boolean;
  visualMode?: VisualMode;
  onChangeVisualMode?: (mode: VisualMode) => void;
  onVisualTogglePause?: () => void;
  onVisualPrevScene?: () => void;
  onVisualNextScene?: () => void;
  onVisualReplay?: () => void;
  onVisualAdjustSpeed?: (speed: number) => void;
  onVisualStopRestore?: () => void;
  activeTtsEngineLabel?: string | null;
  onSpeakMessage?: (msg: ChatMessage) => void;
  onStopSpeech?: () => void;
  speakingMessageId?: string | null;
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
  onOpenAISettings,
  workspaceMode,
  onChangeMode,
  messages,
  isSending,
  inputValue,
  onInputChange,
  onSend,
  onCancelStream,
  onRetryMessage,
  attachments,
  onAddAttachment,
  onRemoveAttachment,
  activeProvider,
  activeModel,
  activeModelName,
  shortcuts,
  onSelectShortcut,
  onSelectProviderModel,
  openrouterCatalog,
  nvidiaCatalog,
  catalogLoading,
  onRefreshCatalog,
  favourites,
  onToggleFavourite,
  identityController,
  onQuickAction,
  onChangeOperationalState,
  onChangeDisintegration,
  onSelectManualEmotion,
  onSelectColorPreset,
  onSelectShape,
  onMorphToShape,
  onEngineReady,
  onSelectColourProfile,
  onResetOriginalForm,
  resetSignal,
  onResetCamera,
  backgroundStyle,
  showThread,
  onToggleThread,
  voiceState,
  speechPhase = 'idle',
  sttEngine = 'manual_only',
  wakeListenerState = 'stopped',
  localSttActive = false,
  ttsNotice = null,
  isAwake,
  micActive,
  partialTranscript,
  voiceError,
  onToggleMic,
  onToggleStandby,
  sampleAudio,
  chatWorkspaceNode,
  visualSnapshot = null,
  visualLabels = [],
  visualShowLabels = true,
  visualMode = 'auto',
  onChangeVisualMode,
  onVisualTogglePause,
  onVisualPrevScene,
  onVisualNextScene,
  onVisualReplay,
  onVisualAdjustSpeed,
  onVisualStopRestore,
  activeTtsEngineLabel = null,
  onSpeakMessage,
  onStopSpeech,
  speakingMessageId = null,
}: CenterWorkspaceProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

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
    { id: 'chat', label: 'Chat' },
  ];

  const isSleep = !isAwake || engineState.operationalState === 'sleep' || voiceState === 'STANDBY' || voiceState === 'SLEEPING';

  return (
    <main
      data-testid="vision-workspace"
      data-state={engineState.operationalState}
      data-emotion={engineState.emotion.manualEmotion ?? engineState.visionEmotion}
      className={`relative flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-400/14 ${bgClass}`}
    >
      {/* Full-bleed interactive 3D atomic particle sphere */}
      <div className="absolute inset-0 z-0">
        <AtomicSphereCanvas
          engineState={engineState}
          qualityPreset={engineState.particleEngine.qualityPreset}
          onTelemetry={onTelemetry}
          resetSignal={resetSignal}
          sampleAudio={sampleAudio}
          identityController={identityController}
          onEngineReady={onEngineReady}
        />
      </div>

      {/* Contextual AI-powered visual explanation HUD (no backdrop-blur over WebGL) */}
      {workspaceMode !== 'chat' && !showThread && visualSnapshot?.active && (
        <VisualExplanationOverlay
          snapshot={visualSnapshot}
          labels={visualLabels}
          showLabels={visualShowLabels}
          onTogglePause={() => onVisualTogglePause?.()}
          onPrevScene={() => onVisualPrevScene?.()}
          onNextScene={() => onVisualNextScene?.()}
          onReplay={() => onVisualReplay?.()}
          onAdjustSpeed={(s) => onVisualAdjustSpeed?.(s)}
          onStopRestore={() => onVisualStopRestore?.()}
        />
      )}

      {/* Subtle ambient silk energy waves at bottom */}
      <LivingEnergyWaves
        operationalState={engineState.operationalState}
        disintegrationMode={engineState.disintegrationMode}
        audioEnergy={0}
        audioBass={0}
        audioMid={0}
        colorMain={engineState.appearance.palette.mainParticles}
        colorOrbital={engineState.appearance.palette.orbitalTrails}
        colorWave={engineState.appearance.palette.energyWaves}
      />

      {/* Minimal top workspace bar (zero backdrop-blur over WebGL) */}
      <header className="relative z-20 flex h-14 shrink-0 items-center justify-between gap-3 px-5">
        <div className="flex items-center gap-1 rounded-full border border-slate-500/20 bg-[#050a16]/90 p-1">
          {modes.map((m) => {
            const active = workspaceMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onChangeMode(m.id)}
                className={`rounded-full px-3 py-1 text-[11.5px] font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-500/22 text-blue-100 border border-blue-400/30'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          {aiOnline ? (
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="hidden sm:inline-flex h-8 max-w-[200px] items-center gap-1.5 rounded-full border border-slate-500/25 bg-[#050a16]/90 px-3 text-[11px] font-medium text-slate-200 hover:border-blue-400/45 whitespace-nowrap"
            >
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
              <span className="truncate">{activeModelName || activeModel}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenSecrets}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-950/60 px-3 text-[11px] font-medium text-amber-200 hover:border-amber-300/60 whitespace-nowrap"
            >
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
              Add API Key
            </button>
          )}

          <button
            type="button"
            onClick={onToggleThread}
            className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[11.5px] font-medium transition-colors whitespace-nowrap ${
              showThread
                ? 'border-blue-400/45 bg-blue-500/20 text-blue-100'
                : 'border-slate-500/25 bg-[#050a16]/90 text-slate-200 hover:border-slate-400/45'
            }`}
          >
            {showThread ? (
              <>
                <X className="h-3.5 w-3.5" />
                <span>Stage</span>
              </>
            ) : (
              <>
                <MessageSquare className="h-3.5 w-3.5" />
                <span>Chat{messages.length > 0 ? ` (${messages.length})` : ''}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setControlsOpen((v) => !v)}
            aria-label="Sphere controls"
            className={`flex h-8 w-8 items-center justify-center rounded-full border transition-colors ${
              controlsOpen
                ? 'border-blue-400/50 bg-blue-500/20 text-blue-100'
                : 'border-slate-500/25 bg-[#050a16]/90 text-slate-300 hover:border-slate-400/45 hover:text-white'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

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

          {onMorphToShape && (
            <label className="block space-y-1 text-[11px]">
              <span className="text-slate-500">Morph body</span>
              <select
                value={telemetry?.morphShape ?? 'atomic_sphere'}
                onChange={(e) => onMorphToShape(e.target.value as MorphShapeId)}
                aria-label="Morph body shape"
                className="w-full rounded-md border border-slate-500/20 bg-[#0b1222] px-2 py-1.5 text-slate-200 outline-none"
              >
                {MORPH_SHAPE_LIST.filter((s) => s.id !== 'custom').map((sh) => (
                  <option key={sh.id} value={sh.id}>
                    {sh.label}
                  </option>
                ))}
              </select>
            </label>
          )}

          {onSelectShape && (
            <label className="block space-y-1 text-[11px]">
              <span className="text-slate-500">Atomic energy state</span>
              <select
                value={telemetry?.activeShape ?? identityController?.getCurrentState().activeShape ?? 'atomic_core'}
                onChange={(e) => onSelectShape(e.target.value as PhysicalShapeId)}
                aria-label="Physical form"
                className="w-full rounded-md border border-slate-500/20 bg-[#0b1222] px-2 py-1.5 text-slate-200 outline-none"
              >
                {PHYSICAL_SHAPE_LIST.map((sh) => (
                  <option key={sh.id} value={sh.id}>
                    {sh.label}
                  </option>
                ))}
              </select>
            </label>
          )}

          {onChangeVisualMode && (
            <label className="block space-y-1 text-[11px]">
              <span className="text-slate-500">Visual explanations</span>
              <select
                value={visualMode}
                onChange={(e) => onChangeVisualMode(e.target.value as VisualMode)}
                aria-label="Visual explanation mode"
                className="w-full rounded-md border border-slate-500/20 bg-[#0b1222] px-2 py-1.5 text-slate-200 outline-none"
              >
                <option value="auto">Auto (educational concepts)</option>
                <option value="always">Always visualize explanations</option>
                <option value="manual">Manual only (on request)</option>
                <option value="voice_only">Voice / text only (sphere stays)</option>
              </select>
            </label>
          )}

          <div className="space-y-1.5 pt-0.5">
            <div className="flex items-center justify-between text-[10.5px] text-slate-500">
              <span>Colour profile</span>
              <span className="text-slate-400">
                {COLOUR_PROFILES[telemetry?.colorProfile ?? 'violet_blue']?.label ?? 'VISION'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 flex-wrap">
                {onSelectColourProfile ? (
                  <>
                    <button
                      type="button"
                      title={COLOUR_PROFILES.violet_blue.label}
                      aria-label="Colour profile VISION Blue-Violet"
                      onClick={() => onSelectColourProfile('violet_blue')}
                      className={`h-4 w-4 rounded-full border transition-transform hover:scale-110 ${
                        (telemetry?.colorProfile ?? 'violet_blue') === 'violet_blue'
                          ? 'border-white scale-110'
                          : 'border-white/20'
                      }`}
                      style={{
                        background: `linear-gradient(135deg, ${COLOUR_PROFILES.violet_blue.primaryColor}, ${COLOUR_PROFILES.violet_blue.secondaryColor})`,
                      }}
                    />
                    {COLOUR_EXPRESSION_EIGHT.map((prof) => (
                      <button
                        key={prof.id}
                        type="button"
                        title={`${prof.label} — ${prof.meaning}`}
                        aria-label={`Colour profile ${prof.label}`}
                        onClick={() => onSelectColourProfile(prof.id)}
                        className={`h-4 w-4 rounded-full border transition-transform hover:scale-110 ${
                          telemetry?.colorProfile === prof.id
                            ? 'border-white scale-110'
                            : 'border-white/20'
                        }`}
                        style={{
                          background: `linear-gradient(135deg, ${prof.primaryColor}, ${prof.secondaryColor})`,
                        }}
                      />
                    ))}
                  </>
                ) : (
                  COLOR_PRESET_LIST.slice(0, 7).map((preset) => (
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
                  ))
                )}
              </div>
              {telemetry && (
                <span className="font-mono-tabular text-[10px] text-slate-500">
                  {telemetry.activeParticles.toLocaleString()} pts
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-slate-500/15 pt-2 text-[10.5px]">
            <span className="text-slate-400 truncate">
              {telemetry?.morphLabel ?? PHYSICAL_SHAPES[telemetry?.activeShape ?? 'atomic_core']?.label} ·{' '}
              <span className="capitalize">
                {telemetry?.dominantRasa ?? engineState.emotion.manualEmotion ?? engineState.visionEmotion}
              </span>
            </span>
            {onResetOriginalForm && (
              <button
                type="button"
                onClick={onResetOriginalForm}
                className="shrink-0 rounded-md border border-slate-500/20 bg-[#0d1426] px-2 py-0.5 text-[10.5px] text-slate-300 hover:border-blue-400/40 hover:text-white"
              >
                Original form
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main stage: Chat workspace, calm sphere view, OR scrollable conversation thread */}
      {workspaceMode === 'chat' && chatWorkspaceNode ? (
        <div className="relative z-20 flex min-h-0 flex-1 flex-col overflow-hidden">
          {chatWorkspaceNode}
        </div>
      ) : (
      <div className="pointer-events-none relative z-10 flex min-h-0 flex-1 flex-col justify-end overflow-hidden">
        {!showThread && !visualSnapshot?.active && (
          <div className="flex flex-col items-center justify-end pb-5 px-6 text-center select-none">
            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-[0.28em] text-slate-100/95">
              VISION
            </h1>
            <p className="mt-1.5 text-xs tracking-wide text-slate-400">
              {isSleep
                ? wakeListenerState === 'active'
                  ? localSttActive
                    ? 'Standby · Mic ON 24/7 (Local STT) — say “VISION”'
                    : 'Standby · Mic ON 24/7 — say “VISION”'
                  : wakeListenerState === 'waiting_permission'
                    ? 'Standby · Click once to enable 24/7 “VISION” mic'
                    : 'Standby · Sphere paused'
                : isSending
                  ? 'Thinking… say “stop” to cancel'
                  : speechPhase === 'generating'
                    ? `Generating speech${activeTtsEngineLabel ? ` (${activeTtsEngineLabel})` : ''}…`
                    : voiceState === 'LISTENING'
                      ? 'Listening · Say “stop” to interrupt or “go to sleep”'
                      : voiceState === 'SPEAKING'
                        ? `Speaking${activeTtsEngineLabel ? ` (${activeTtsEngineLabel})` : ''} · Say “stop” to interrupt`
                        : formatVoiceEngineStateLabel(voiceState)}
            </p>
            {partialTranscript && (
              <p className="mt-1.5 max-w-[54ch] truncate text-xs italic text-sky-200/90">
                “{partialTranscript}”
              </p>
            )}
            {(() => {
              const spokenMsg =
                (speakingMessageId
                  ? messages.find((m) => m.id === speakingMessageId && m.role === 'assistant')
                  : undefined) ||
                (!isSleep && voiceState === 'SPEAKING'
                  ? [...messages].reverse().find((m) => m.role === 'assistant' && !m.error && !m.cancelled)
                  : undefined);
              if (!spokenMsg) return null;
              return (
                <div className="pointer-events-auto mt-2 flex max-w-[60ch] items-center gap-2 text-xs leading-snug text-slate-300/90">
                  <span className="line-clamp-2">{spokenMsg.content}</span>
                  {onStopSpeech && (
                    <button
                      type="button"
                      onClick={onStopSpeech}
                      aria-label="Stop speaking"
                      className="shrink-0 rounded-full border border-slate-500/30 bg-[#0b1325]/90 px-2 py-0.5 text-[10.5px] text-slate-200 hover:border-sky-400/50 hover:text-white"
                    >
                      Stop
                    </button>
                  )}
                </div>
              );
            })()}
            {voiceError && (
              <p
                role="status"
                className="mt-1.5 max-w-[62ch] text-[11px] leading-snug text-rose-300/90"
              >
                {voiceError}
              </p>
            )}
            {ttsNotice && (
              <p
                role="status"
                className="mt-1 max-w-[62ch] text-[11px] leading-snug text-amber-200/85"
              >
                {ttsNotice}
              </p>
            )}
            {isSleep && (
              <button
                type="button"
                onClick={onToggleStandby}
                className="pointer-events-auto mt-3 inline-flex items-center gap-2 rounded-full border border-blue-400/45 bg-[#0b1530] px-4 py-1.5 text-xs font-medium text-blue-100 hover:bg-blue-600/30 transition-colors"
              >
                <Power className="h-3.5 w-3.5 text-blue-300" />
                Wake VISION
              </button>
            )}
          </div>
        )}

        {showThread && (
          <div className="pointer-events-auto absolute inset-0 z-10 flex flex-col justify-end bg-[#03060f]/82">
            <div className="vision-scroll flex-1 overflow-y-auto px-6 pt-4 pb-5 space-y-4">
              {messages.length === 0 ? (
                <div className="flex h-full items-center justify-center text-xs text-slate-500">
                  No messages yet. Type below to start a conversation.
                </div>
              ) : (
                messages.map((msg) => {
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
                        {!isUser && msg.fallbackFrom && (
                          <div className="mt-2 rounded-md border border-amber-500/30 bg-amber-950/40 px-2 py-1 text-[10.5px] text-amber-200">
                            Fallback used from{' '}
                            <span className="font-mono-tabular">
                              {msg.fallbackFrom.provider}/{msg.fallbackFrom.model}
                            </span>{' '}
                            to{' '}
                            <span className="font-mono-tabular">
                              {msg.provider}/{msg.model}
                            </span>
                          </div>
                        )}
                        {!isUser && (msg.error || msg.cancelled) && (
                          <div className="mt-2 flex flex-wrap items-center gap-2 text-[10.5px]">
                            <button
                              type="button"
                              disabled={isSending}
                              onClick={() => onRetryMessage(msg.id)}
                              className="inline-flex items-center gap-1 rounded border border-slate-500/30 bg-[#0b1223] px-2 py-0.5 text-slate-200 hover:border-blue-400/50 hover:text-white disabled:opacity-40"
                            >
                              <RotateCcw className="h-2.5 w-2.5" />
                              Retry
                            </button>
                            <button
                              type="button"
                              onClick={onOpenAISettings}
                              className="rounded border border-slate-500/25 bg-[#0b1223] px-2 py-0.5 text-blue-300 hover:text-blue-200"
                            >
                              AI Settings
                            </button>
                            {msg.provider && msg.model && (
                              <span className="font-mono-tabular text-slate-400">
                                {msg.provider} · {msg.model}
                              </span>
                            )}
                          </div>
                        )}
                        {!isUser && !msg.error && !msg.cancelled && (
                          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10.5px] text-slate-500">
                            {msg.provider && (
                              <span className="font-mono-tabular" title={msg.model}>
                                {msg.provider} · {msg.modelName || msg.model}
                              </span>
                            )}
                            {msg.usage?.totalTokens !== undefined && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono-tabular">
                                  {msg.usage.totalTokens.toLocaleString()} tok
                                </span>
                              </>
                            )}
                            {msg.estimatedCostUsd !== undefined && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono-tabular">
                                  est. {formatUsdCost(msg.estimatedCostUsd)}
                                </span>
                              </>
                            )}
                            {msg.latencyMs !== undefined && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono-tabular">
                                  {(msg.latencyMs / 1000).toFixed(1)}s
                                </span>
                              </>
                            )}
                            {msg.visionEmotion && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="capitalize">{msg.visionEmotion}</span>
                              </>
                            )}
                            {onSpeakMessage && (
                              <button
                                type="button"
                                onClick={() =>
                                  speakingMessageId === msg.id
                                    ? onStopSpeech?.()
                                    : onSpeakMessage(msg)
                                }
                                aria-label={
                                  speakingMessageId === msg.id
                                    ? 'Stop speaking message'
                                    : 'Speak message'
                                }
                                className={`ml-1 inline-flex items-center gap-1 hover:text-sky-200 ${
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
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
      )}

      {/* Permanent clean composer & quick actions (hidden when full Chat workspace renders its own composer) */}
      {workspaceMode !== 'chat' && (
      <div className="pointer-events-auto relative z-20 shrink-0 px-5 pb-4 pt-2 space-y-2.5">
        {attachments.length > 0 && (
          <div className="mx-auto flex max-w-[740px] flex-wrap gap-1.5">
            {attachments.map((att) => (
              <span
                key={att.id}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-500/25 bg-[#080f1e] px-2.5 py-1 text-[11px] text-slate-200"
              >
                <FileText className="h-3 w-3 text-blue-400" />
                <span className="max-w-[160px] truncate">{att.name}</span>
                <button
                  type="button"
                  onClick={() => onRemoveAttachment(att.id)}
                  aria-label={`Remove ${att.name}`}
                  className="text-slate-400 hover:text-white"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (isSending) onCancelStream();
            else onSend();
          }}
          className="mx-auto flex h-12 max-w-[740px] items-center gap-2 rounded-2xl border border-slate-400/24 bg-[#070d1a]/95 px-3 shadow-lg focus-within:border-blue-400/55 transition-colors"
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
            onClick={onToggleStandby}
            aria-label={isAwake ? 'Enter Standby' : 'Wake VISION'}
            title={isAwake ? 'Enter Standby (pause rendering)' : 'Wake VISION'}
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors ${
              isAwake
                ? 'border-slate-500/20 text-slate-400 hover:bg-slate-800/60 hover:text-white'
                : 'border-blue-400/45 bg-blue-500/20 text-blue-200 hover:bg-blue-500/30'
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
                : 'border-slate-500/20 text-slate-400 hover:bg-slate-800/60 hover:text-white'
            }`}
          >
            {micActive ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            aria-label="Attach file"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800/60 hover:text-white transition-colors"
          >
            <Paperclip className="h-4 w-4 -rotate-45" />
          </button>
          <input
            type="text"
            value={inputValue}
            onChange={(e) => onInputChange(e.target.value)}
            placeholder={
              workspaceMode === 'search'
                ? 'Search the web with VISION…'
                : workspaceMode === 'research'
                  ? 'Enter a topic for deep research…'
                  : 'Ask VISION anything or search the web…'
            }
            aria-label="Message VISION"
            className="min-w-0 flex-1 bg-transparent px-1 text-[13.5px] text-slate-100 placeholder-slate-400 outline-none"
          />
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            aria-label="Choose AI provider and model"
            className="hidden sm:flex h-8 max-w-[170px] shrink-0 items-center gap-1 rounded-lg border border-slate-500/25 bg-[#0e1526] px-2.5 text-[11px] font-medium text-slate-200 hover:border-blue-400/50"
          >
            <Sparkles className="h-3 w-3 shrink-0 text-violet-300" />
            <span className="truncate">{activeModelName || activeModel}</span>
            <ChevronDown className="h-3 w-3 shrink-0 text-slate-400" />
          </button>
          {isSending ? (
            <button
              type="button"
              onClick={onCancelStream}
              aria-label="Stop generating"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-red-600/90 text-white hover:bg-red-500"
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

        {!showThread && (
          <div className="mx-auto flex max-w-[740px] flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => onQuickAction('search_google')}
              className="inline-flex h-7 items-center gap-1.5 rounded-full border border-slate-500/20 bg-[#060c18]/90 px-3 text-[11px] text-slate-300 hover:border-blue-400/40 hover:text-white"
            >
              <GoogleIcon />
              Google
            </button>
            <button
              type="button"
              onClick={() => onQuickAction('open_instagram')}
              className="inline-flex h-7 items-center gap-1.5 rounded-full border border-slate-500/20 bg-[#060c18]/90 px-3 text-[11px] text-slate-300 hover:border-blue-400/40 hover:text-white"
            >
              <InstagramIcon />
              Instagram
            </button>
            <button
              type="button"
              onClick={() => onQuickAction('research')}
              className="inline-flex h-7 items-center gap-1.5 rounded-full border border-slate-500/20 bg-[#060c18]/90 px-3 text-[11px] text-slate-300 hover:border-blue-400/40 hover:text-white"
            >
              <Search className="h-3 w-3 text-blue-400" />
              Research
            </button>
            <button
              type="button"
              onClick={() => onQuickAction('summarize')}
              className="inline-flex h-7 items-center gap-1.5 rounded-full border border-slate-500/20 bg-[#060c18]/90 px-3 text-[11px] text-slate-300 hover:border-blue-400/40 hover:text-white"
            >
              <FileText className="h-3 w-3 text-violet-400" />
              Summarize
            </button>

            <span aria-hidden="true" className="hidden sm:inline-block h-3.5 w-px bg-slate-600/40 mx-0.5" />

            {shortcuts
              .filter((slot) => slot.enabled)
              .slice(0, 5)
              .map((slot) => {
                const isSelected =
                  activeProvider === slot.provider && activeModel === slot.modelId;
                return (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => onSelectShortcut(slot)}
                    title={`${slot.provider} · ${slot.modelName}`}
                    className={`inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[11px] transition-colors ${
                      isSelected
                        ? 'border-blue-400/45 bg-blue-500/18 text-blue-100'
                        : 'border-slate-500/18 bg-[#060c18]/90 text-slate-400 hover:border-slate-400/40 hover:text-slate-100'
                    }`}
                  >
                    <ShortcutIcon id={slot.icon} className="h-3 w-3 shrink-0" />
                    <span className="max-w-[82px] truncate">{slot.displayName}</span>
                  </button>
                );
              })}
          </div>
        )}
      </div>
      )}

      <HomeModelPicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        activeProvider={activeProvider}
        activeModel={activeModel}
        activeModelName={activeModelName}
        openrouterCatalog={openrouterCatalog}
        nvidiaCatalog={nvidiaCatalog}
        catalogLoading={catalogLoading}
        onRefreshCatalog={onRefreshCatalog}
        favourites={favourites}
        onToggleFavourite={onToggleFavourite}
        onSelectModel={(provider, modelId, modelName) =>
          onSelectProviderModel(provider, modelId, modelName)
        }
        onOpenAISettings={onOpenAISettings}
      />
    </main>
  );
}
