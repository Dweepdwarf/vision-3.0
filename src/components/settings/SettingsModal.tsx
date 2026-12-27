import { useEffect, useState } from 'react';
import {
  Atom,
  Cpu,
  Database,
  Download,
  FlaskConical,
  Globe,
  HeartPulse,
  Info,
  KeyRound,
  Loader2,
  Mic,
  Moon,
  Palette,
  Plus,
  RefreshCw,
  Shield,
  Sliders,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AIProviderId,
  AIUsageEntry,
  BookmarkItem,
  ColorPresetId,
  DisintegrationMode,
  ElevenLabsServiceStatus,
  EmotionId,
  EngineTelemetry,
  HistoryItem,
  KokoroBridgeConfigSummary,
  KokoroServiceStatus,
  LocalSttStatus,
  MemoryRecord,
  ModelCatalogResponse,
  OperationalState,
  ParticleQualityPreset,
  ProviderSecretMeta,
  ReconstructionMode,
  SecretProviderId,
  SettingsCategory,
  SpherePalette,
  TtsEngineId,
  VisionSettings,
} from '../../types/vision';
import { COLOR_PRESET_LIST, COLOR_PRESETS } from '../../engine/colorEngine';
import { EMOTION_LIST } from '../../engine/emotionEngine';
import { SecretsTab } from './SecretsTab';
import { AIControlCentre } from './AIControlCentre';
import { SphereDiagnosticsLab } from './SphereDiagnosticsLab';
import { VoiceSettingsTab } from './VoiceSettingsTab';
import type { SpeechRecognitionCapability } from '../../engine/voice';
import type { NavarasaVector, SphereDiagnosticsData } from '../../engine/sphere';
import type { MorphShapeId } from '../../engine/morphology/types';

interface SettingsModalProps {
  open: boolean;
  initialCategory: SettingsCategory;
  onClose: () => void;
  settings: VisionSettings;
  onUpdateSettings: (updater: (prev: VisionSettings) => VisionSettings) => void;
  secrets: ProviderSecretMeta[];
  onSaveSecret: (provider: SecretProviderId, value: string) => Promise<{ ok: boolean; error?: string }>;
  onRemoveSecret: (provider: SecretProviderId) => Promise<{ ok: boolean; error?: string }>;
  onTestSecret: (
    provider: SecretProviderId,
  ) => Promise<{ ok: boolean; error?: string | null; detail?: Record<string, unknown> }>;
  openrouterCatalog: ModelCatalogResponse | null;
  nvidiaCatalog: ModelCatalogResponse | null;
  catalogLoading: Record<AIProviderId, boolean>;
  onRefreshCatalog: (provider: AIProviderId, force?: boolean) => void;
  usageEntries: AIUsageEntry[];
  onClearUsage: () => void;
  telemetry: EngineTelemetry | null;
  detectedUserEmotion: EmotionId;
  visionEmotion: EmotionId;
  operationalState: OperationalState;
  onChangeOperationalState: (s: OperationalState) => void;
  onTriggerDisintegration: (mode: DisintegrationMode) => void;
  onTriggerReconstruction: (mode: ReconstructionMode) => void;
  memories: MemoryRecord[];
  onAddMemory: (category: MemoryRecord['category'], content: string) => void;
  onDeleteMemory: (id: string) => void;
  bookmarks: BookmarkItem[];
  onRemoveBookmark: (id: string) => void;
  history: HistoryItem[];
  onClearHistory: () => void;
  onExportData: () => void;
  neonConnected: boolean;
  sphereDiagnostics?: SphereDiagnosticsData | null;
  onApplyNavarasa?: (vector: Partial<NavarasaVector> | null, label: string) => void;
  onApplyHexColor?: (hex: string, label?: string) => void;
  onMorphShape?: (shape: MorphShapeId, reason?: string) => void;
  onResetOriginalForm?: () => void;
  kokoroStatus?: KokoroServiceStatus | null;
  localSttStatus?: LocalSttStatus | null;
  bridgeConfig?: KokoroBridgeConfigSummary | null;
  sttCapability?: SpeechRecognitionCapability | null;
  onSaveBridgeConfig?: (params: {
    serviceUrl: string;
    authToken?: string;
    clearToken?: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  onClearBridgeConfig?: () => Promise<{ ok: boolean; error?: string }>;
  onRefreshKokoroStatus?: () => Promise<void>;
  onSetupKokoro?: (voice?: string) => Promise<void>;
  onUnloadKokoro?: () => Promise<void>;
  onPreviewVoice?: (voiceId: string) => Promise<{ ok: boolean; error?: string }>;
  onStopPreview?: () => void;
  elevenLabsStatus?: ElevenLabsServiceStatus | null;
  onRefreshElevenLabsStatus?: () => Promise<void>;
  onPreviewElevenLabs?: (voiceId: string) => Promise<{ ok: boolean; error?: string }>;
  activeTtsEngine?: TtsEngineId | null;
  ttsFallbackNotice?: string | null;
  onResetTtsBreakers?: () => void;
  onClearAllChats?: () => void;
}

const CATEGORIES: Array<{ id: SettingsCategory; label: string; icon: typeof Sliders }> = [
  { id: 'general', label: 'General', icon: Sliders },
  { id: 'voice', label: 'Voice', icon: Mic },
  { id: 'wake', label: 'Wake & Standby', icon: Moon },
  { id: 'emotion', label: 'Emotion', icon: HeartPulse },
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'particles', label: 'Particles', icon: Atom },
  { id: 'providers', label: 'AI Control Centre', icon: Cpu },
  { id: 'secrets', label: 'Secrets', icon: KeyRound },
  { id: 'database', label: 'Database & Memory', icon: Database },
  { id: 'browser', label: 'Browser', icon: Globe },
  { id: 'diagnostics', label: 'Diagnostics Lab', icon: FlaskConical },
  { id: 'privacy', label: 'Privacy', icon: Shield },
  { id: 'about', label: 'About', icon: Info },
];

export function SettingsModal({
  open,
  initialCategory,
  onClose,
  settings,
  onUpdateSettings,
  secrets,
  onSaveSecret,
  onRemoveSecret,
  onTestSecret,
  openrouterCatalog,
  nvidiaCatalog,
  catalogLoading,
  onRefreshCatalog,
  usageEntries,
  onClearUsage,
  telemetry,
  detectedUserEmotion,
  visionEmotion,
  operationalState,
  onChangeOperationalState,
  onTriggerDisintegration,
  onTriggerReconstruction,
  memories,
  onAddMemory,
  onDeleteMemory,
  bookmarks,
  onRemoveBookmark,
  history,
  onClearHistory,
  onExportData,
  neonConnected,
  sphereDiagnostics = null,
  onApplyNavarasa,
  onApplyHexColor,
  onMorphShape,
  onResetOriginalForm,
  kokoroStatus = null,
  localSttStatus = null,
  bridgeConfig = null,
  sttCapability = null,
  onSaveBridgeConfig,
  onClearBridgeConfig,
  onRefreshKokoroStatus,
  onSetupKokoro,
  onUnloadKokoro,
  onPreviewVoice,
  onStopPreview,
  elevenLabsStatus = null,
  onRefreshElevenLabsStatus,
  onPreviewElevenLabs,
  activeTtsEngine = null,
  ttsFallbackNotice = null,
  onResetTtsBreakers,
  onClearAllChats,
}: SettingsModalProps) {
  const [category, setCategory] = useState<SettingsCategory>(initialCategory);
  const [newMemoryText, setNewMemoryText] = useState('');
  const [newMemoryCat, setNewMemoryCat] = useState<MemoryRecord['category']>('preference');
  const [dbMsg, setDbMsg] = useState<string | null>(null);
  const [dbBusy, setDbBusy] = useState(false);

  useEffect(() => {
    setCategory(initialCategory);
  }, [initialCategory, open]);

  if (!open) return null;

  const handleDbMigrate = async () => {
    setDbBusy(true);
    setDbMsg(null);
    try {
      const res = await fetch('/api/db/migrate', { method: 'POST' });
      const json = (await res.json()) as { ok: boolean; error?: string };
      setDbMsg(json.ok ? 'Schema verified and migrated in Neon PostgreSQL.' : (json.error ?? 'Migration failed.'));
    } catch {
      setDbMsg('Migration request failed.');
    } finally {
      setDbBusy(false);
    }
  };

  const handlePaletteKey = (key: keyof SpherePalette, val: string) => {
    onUpdateSettings((prev) => ({
      ...prev,
      appearance: {
        ...prev.appearance,
        preset: 'custom_rgb',
        palette: { ...prev.appearance.palette, [key]: val },
      },
    }));
  };

  const paletteFields: Array<{ key: keyof SpherePalette; label: string }> = [
    { key: 'mainParticles', label: 'Main particles' },
    { key: 'particleCores', label: 'Particle cores' },
    { key: 'particleGlow', label: 'Particle glow' },
    { key: 'orbitalTrails', label: 'Orbital trails' },
    { key: 'energyWaves', label: 'Energy waves' },
    { key: 'disintegration', label: 'Disintegration effects' },
    { key: 'reconstruction', label: 'Reconstruction effects' },
  ];

  const sliderRow = (
    label: string,
    value: number,
    min: number,
    max: number,
    step: number,
    onChange: (v: number) => void,
    suffix = '',
  ) => (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-300">{label}</span>
        <span className="font-mono-tabular text-slate-400">
          {value.toFixed(step < 0.1 ? 2 : 1)}
          {suffix}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="vision-slider"
      />
    </div>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="VISION Settings"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 p-4"
    >
      <div className="flex h-[min(780px,92vh)] w-[min(1060px,96vw)] overflow-hidden rounded-2xl border border-slate-500/20 bg-[#070b15] shadow-2xl">
        {/* Left category rail */}
        <nav
          aria-label="Settings categories"
          className="flex w-[215px] shrink-0 flex-col border-r border-slate-500/12 bg-[#050810] p-3"
        >
          <div className="mb-3 px-2.5 pt-1 text-sm font-semibold text-slate-100">
            Settings
          </div>
          <div className="vision-scroll flex-1 space-y-0.5 overflow-y-auto">
            {CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[13px] transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-blue-500/18 text-blue-100 border border-blue-400/25'
                      : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-100 border border-transparent'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* Right content panel */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-13 shrink-0 items-center justify-between border-b border-slate-500/12 px-6">
            <span className="text-xs text-slate-400">
              {CATEGORIES.find((c) => c.id === category)?.label}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Settings"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </header>

          <div className="vision-scroll flex-1 overflow-y-auto px-6 py-5">
            {category === 'general' && (
              <div className="space-y-6 max-w-xl">
                <div>
                  <h3 className="text-base font-semibold text-slate-100">General</h3>
                  <p className="mt-1 text-xs text-slate-400">
                    Workspace startup preferences, language, and account identity.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="space-y-1.5 text-xs">
                    <span className="text-slate-300">Display name</span>
                    <input
                      type="text"
                      value={settings.general.displayName}
                      onChange={(e) =>
                        onUpdateSettings((p) => ({
                          ...p,
                          general: { ...p.general, displayName: e.target.value },
                        }))
                      }
                      className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#0b1120] px-3 text-slate-100 outline-none focus:border-blue-400/50"
                    />
                  </label>
                  <label className="space-y-1.5 text-xs">
                    <span className="text-slate-300">Language</span>
                    <select
                      value={settings.general.language}
                      onChange={(e) =>
                        onUpdateSettings((p) => ({
                          ...p,
                          general: {
                            ...p.general,
                            language: e.target.value as VisionSettings['general']['language'],
                          },
                        }))
                      }
                      className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#0b1120] px-3 text-slate-100 outline-none"
                    >
                      <option value="en">English</option>
                      <option value="hi">Hindi</option>
                      <option value="en-IN">Hindi-English (Hinglish)</option>
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="space-y-1.5 text-xs">
                    <span className="text-slate-300">Startup layout</span>
                    <select
                      value={settings.general.startupMode}
                      onChange={(e) =>
                        onUpdateSettings((p) => ({
                          ...p,
                          general: {
                            ...p.general,
                            startupMode: e.target.value as VisionSettings['general']['startupMode'],
                          },
                        }))
                      }
                      className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#0b1120] px-3 text-slate-100 outline-none"
                    >
                      <option value="workspace">Three-section workspace</option>
                      <option value="sphere_focus">Sphere focus</option>
                      <option value="browser_split">Browser expanded</option>
                    </select>
                  </label>

                  <label className="space-y-1.5 text-xs">
                    <span className="text-slate-300">Default AI provider</span>
                    <select
                      value={settings.ai.defaultProvider}
                      onChange={(e) =>
                        onUpdateSettings((p) => ({
                          ...p,
                          ai: { ...p.ai, defaultProvider: e.target.value as AIProviderId },
                        }))
                      }
                      className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#0b1120] px-3 text-slate-100 outline-none"
                    >
                      <option value="openrouter">OpenRouter</option>
                      <option value="nvidia">NVIDIA</option>
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="space-y-1.5 text-xs">
                    <span className="text-slate-300">Assistant name</span>
                    <input
                      type="text"
                      value={settings.general.assistantName ?? 'VISION'}
                      onChange={(e) =>
                        onUpdateSettings((p) => ({
                          ...p,
                          general: { ...p.general, assistantName: e.target.value },
                        }))
                      }
                      className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#0b1120] px-3 text-slate-100 outline-none focus:border-blue-400/50"
                    />
                  </label>
                  <label className="space-y-1.5 text-xs">
                    <span className="text-slate-300">Start behaviour</span>
                    <select
                      value={settings.general.startBehavior ?? 'awake'}
                      onChange={(e) =>
                        onUpdateSettings((p) => ({
                          ...p,
                          general: {
                            ...p.general,
                            startBehavior: e.target.value as 'awake' | 'standby',
                          },
                        }))
                      }
                      className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#0b1120] px-3 text-slate-100 outline-none"
                    >
                      <option value="awake">Start Awake (sphere active)</option>
                      <option value="standby">Start in Standby (sphere paused)</option>
                    </select>
                  </label>
                </div>

                <label className="flex items-center justify-between rounded-lg border border-slate-500/15 bg-[#0a1020] px-3.5 py-2.5 text-xs">
                  <span className="text-slate-200">Enable desktop notifications</span>
                  <input
                    type="checkbox"
                    checked={settings.general.notifications}
                    onChange={(e) =>
                      onUpdateSettings((p) => ({
                        ...p,
                        general: { ...p.general, notifications: e.target.checked },
                      }))
                    }
                    className="h-4 w-4 accent-blue-500"
                  />
                </label>
              </div>
            )}

            {category === 'voice' && (
              <VoiceSettingsTab
                settings={settings}
                onUpdateSettings={onUpdateSettings}
                kokoroStatus={kokoroStatus}
                localSttStatus={localSttStatus}
                bridgeConfig={bridgeConfig}
                sttCapability={sttCapability}
                onSaveBridgeConfig={onSaveBridgeConfig}
                onClearBridgeConfig={onClearBridgeConfig}
                onRefreshKokoroStatus={onRefreshKokoroStatus ?? (async () => {})}
                onSetupKokoro={onSetupKokoro ?? (async () => {})}
                onUnloadKokoro={onUnloadKokoro ?? (async () => {})}
                onPreviewVoice={
                  onPreviewVoice ??
                  (async () => ({ ok: false, error: 'Voice preview handler unavailable.' }))
                }
                onStopPreview={() => onStopPreview?.()}
                elevenLabsStatus={elevenLabsStatus}
                onRefreshElevenLabsStatus={onRefreshElevenLabsStatus}
                onPreviewElevenLabs={onPreviewElevenLabs}
                activeTtsEngine={activeTtsEngine}
                ttsFallbackNotice={ttsFallbackNotice}
                onResetTtsBreakers={onResetTtsBreakers}
                onOpenSecrets={() => setCategory('secrets')}
              />
            )}

            {category === 'wake' && (
              <div className="space-y-5 max-w-xl text-xs">
                <div>
                  <h3 className="text-base font-semibold text-slate-100">Wake &amp; Standby</h3>
                  <p className="mt-1 text-slate-400">
                    Control how VISION enters and leaves dormant standby mode. While in Standby, the particle sphere collapses to the ground plane, rendering pauses, and hardware microphones release unless opt-in wake listening is enabled.
                  </p>
                </div>

                <div className="rounded-xl border border-amber-400/25 bg-amber-950/25 p-4 space-y-1.5">
                  <div className="font-medium text-amber-200">
                    {sttCapability?.statusLabel ?? 'Manual Wake & Text Input (No Offline STT Installed)'}
                  </div>
                  <p className="text-slate-300 leading-relaxed">
                    {sttCapability?.explanation ??
                      'Always-on offline wake-word detection ("VISION") requires a dedicated local wake-word engine (such as openWakeWord or Porcupine) in the native desktop companion. VISION never fakes offline wake-word listening or silently enables cloud APIs.'}
                  </p>
                </div>

                <label className="flex items-center justify-between rounded-lg border border-slate-500/15 bg-[#0a1020] px-3.5 py-2.5">
                  <span className="text-slate-200">
                    Enable wake-word listener when in Standby (requires STT engine)
                  </span>
                  <input
                    type="checkbox"
                    checked={settings.voice.wakeWordEnabled}
                    onChange={(e) =>
                      onUpdateSettings((p) => ({
                        ...p,
                        voice: { ...p.voice, wakeWordEnabled: e.target.checked },
                      }))
                    }
                    className="h-4 w-4 accent-blue-500"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="space-y-1.5">
                    <span className="text-slate-300">Wake phrase</span>
                    <input
                      type="text"
                      value={settings.voice.wakePhrase || 'VISION'}
                      onChange={(e) =>
                        onUpdateSettings((p) => ({
                          ...p,
                          voice: { ...p.voice, wakePhrase: e.target.value || 'VISION' },
                        }))
                      }
                      className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#0b1120] px-3 text-slate-100 outline-none"
                    />
                  </label>
                  <label className="space-y-1.5">
                    <span className="text-slate-300">Activation cooldown (ms)</span>
                    <input
                      type="number"
                      min={800}
                      max={10000}
                      step={100}
                      value={settings.voice.wakeCooldownMs ?? 2500}
                      onChange={(e) =>
                        onUpdateSettings((p) => ({
                          ...p,
                          voice: {
                            ...p.voice,
                            wakeCooldownMs: Math.max(800, Math.min(10000, Number(e.target.value) || 2500)),
                          },
                        }))
                      }
                      className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#0b1120] px-3 font-mono-tabular text-slate-100 outline-none"
                    />
                  </label>
                </div>

                <label className="block space-y-1.5">
                  <span className="text-slate-300">Operating mode</span>
                  <select
                    value={settings.voice.operatingMode ?? 'always_on_wake'}
                    onChange={(e) =>
                      onUpdateSettings((p) => ({
                        ...p,
                        voice: {
                          ...p.voice,
                          operatingMode: e.target.value as 'always_on_wake' | 'continuous' | 'push_to_talk',
                        },
                      }))
                    }
                    className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#0b1120] px-3 text-slate-100 outline-none"
                  >
                    <option value="always_on_wake">Wake-word standby</option>
                    <option value="continuous">Continuous conversation</option>
                    <option value="push_to_talk">Push-to-talk (manual mic)</option>
                  </select>
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="space-y-1.5">
                    <span className="text-slate-300">Wake acknowledgement phrase</span>
                    <input
                      type="text"
                      value={settings.voice.ackPhrase ?? 'Yes?'}
                      onChange={(e) =>
                        onUpdateSettings((p) => ({
                          ...p,
                          voice: { ...p.voice, ackPhrase: e.target.value },
                        }))
                      }
                      className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#0b1120] px-3 text-slate-100 outline-none"
                    />
                  </label>
                  <label className="space-y-1.5">
                    <span className="text-slate-300">Inactivity timeout (sec · 0 = never)</span>
                    <input
                      type="number"
                      min={0}
                      max={600}
                      value={settings.voice.inactivityTimeoutSec ?? 0}
                      onChange={(e) => {
                        const raw = Number(e.target.value);
                        const safe = !Number.isFinite(raw) || raw <= 0 ? 0 : Math.min(600, Math.round(raw));
                        onUpdateSettings((p) => ({
                          ...p,
                          voice: {
                            ...p.voice,
                            inactivityTimeoutSec: safe,
                          },
                        }));
                      }}
                      className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#0b1120] px-3 font-mono-tabular text-slate-100 outline-none"
                    />
                  </label>
                </div>

                <label className="flex items-center justify-between rounded-lg border border-slate-500/15 bg-[#0a1020] px-3.5 py-2.5">
                  <span className="text-slate-200">Speak wake acknowledgement via local Kokoro-82M</span>
                  <input
                    type="checkbox"
                    checked={settings.voice.voiceAcknowledgement}
                    onChange={(e) =>
                      onUpdateSettings((p) => ({
                        ...p,
                        voice: { ...p.voice, voiceAcknowledgement: e.target.checked },
                      }))
                    }
                    className="h-4 w-4 accent-blue-500"
                  />
                </label>

                <label className="flex items-center justify-between rounded-lg border border-slate-500/15 bg-[#0a1020] px-3.5 py-2.5">
                  <span className="text-slate-200">Automatically return to listening after speaking</span>
                  <input
                    type="checkbox"
                    checked={settings.voice.autoListenAfterResponse}
                    onChange={(e) =>
                      onUpdateSettings((p) => ({
                        ...p,
                        voice: { ...p.voice, autoListenAfterResponse: e.target.checked },
                      }))
                    }
                    className="h-4 w-4 accent-blue-500"
                  />
                </label>
              </div>
            )}

            {category === 'appearance' && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-base font-semibold text-slate-100">Appearance &amp; Color Engine</h3>
                  <p className="mt-1 text-xs text-slate-400">
                    Customize the atomic sphere palette, illumination, and independent visual channels.
                  </p>
                </div>

                <div>
                  <div className="mb-2 text-xs font-medium text-slate-300">Presets</div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {COLOR_PRESET_LIST.map((preset) => {
                      const active = settings.appearance.preset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() =>
                            onUpdateSettings((p) => ({
                              ...p,
                              appearance: {
                                ...p.appearance,
                                preset: preset.id as ColorPresetId,
                                palette:
                                  preset.id === 'custom_rgb'
                                    ? p.appearance.palette
                                    : { ...COLOR_PRESETS[preset.id].palette },
                              },
                            }))
                          }
                          className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-xs transition-colors ${
                            active
                              ? 'border-blue-400/50 bg-blue-500/14 text-white'
                              : 'border-slate-500/15 bg-[#0a1020] text-slate-300 hover:border-slate-400/35'
                          }`}
                        >
                          <span
                            className="h-3.5 w-3.5 rounded-full shrink-0 border border-white/20"
                            style={{ backgroundColor: preset.swatch }}
                          />
                          <span className="truncate">{preset.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-3 rounded-xl border border-slate-500/15 bg-[#0a1020] p-4">
                    <div className="text-xs font-medium text-slate-200">Independent Color Channels</div>
                    {paletteFields.map((f) => (
                      <div key={f.key} className="flex items-center justify-between gap-3 text-xs">
                        <span className="text-slate-400">{f.label}</span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono-tabular text-[11px] text-slate-500">
                            {settings.appearance.palette[f.key]}
                          </span>
                          <input
                            type="color"
                            value={settings.appearance.palette[f.key]}
                            onChange={(e) => handlePaletteKey(f.key, e.target.value)}
                            aria-label={`${f.label} color`}
                            className="h-6 w-8 cursor-pointer rounded border border-slate-500/25 bg-transparent"
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-4 rounded-xl border border-slate-500/15 bg-[#0a1020] p-4">
                    {sliderRow('Brightness', settings.appearance.brightness, 0.3, 2.0, 0.05, (v) =>
                      onUpdateSettings((p) => ({ ...p, appearance: { ...p.appearance, brightness: v } })),
                    )}
                    {sliderRow('Glow intensity', settings.appearance.glowIntensity, 0.2, 2.0, 0.05, (v) =>
                      onUpdateSettings((p) => ({ ...p, appearance: { ...p.appearance, glowIntensity: v } })),
                    )}
                    {sliderRow('Color saturation', settings.appearance.saturation, 0.0, 1.6, 0.05, (v) =>
                      onUpdateSettings((p) => ({ ...p, appearance: { ...p.appearance, saturation: v } })),
                    )}
                    {sliderRow('Transition speed', settings.appearance.transitionSpeed, 0.5, 6.0, 0.1, (v) =>
                      onUpdateSettings((p) => ({ ...p, appearance: { ...p.appearance, transitionSpeed: v } })),
                    )}
                    {sliderRow('Particle size', settings.appearance.particleSize, 0.5, 2.2, 0.05, (v) =>
                      onUpdateSettings((p) => ({ ...p, appearance: { ...p.appearance, particleSize: v } })),
                    )}
                    {sliderRow('Wave intensity', settings.appearance.waveIntensity, 0.1, 2.0, 0.05, (v) =>
                      onUpdateSettings((p) => ({ ...p, appearance: { ...p.appearance, waveIntensity: v } })),
                    )}
                    {sliderRow('Color blending', settings.appearance.colorBlending, 0.0, 1.0, 0.05, (v) =>
                      onUpdateSettings((p) => ({ ...p, appearance: { ...p.appearance, colorBlending: v } })),
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4">
                  <label className="flex items-center gap-2.5 text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={settings.appearance.emotionColorOverride}
                      onChange={(e) =>
                        onUpdateSettings((p) => ({
                          ...p,
                          appearance: { ...p.appearance, emotionColorOverride: e.target.checked },
                        }))
                      }
                      className="h-4 w-4 accent-blue-500"
                    />
                    Allow emotional states to smoothly blend with active color theme
                  </label>

                  <select
                    value={settings.appearance.backgroundStyle}
                    onChange={(e) =>
                      onUpdateSettings((p) => ({
                        ...p,
                        appearance: {
                          ...p.appearance,
                          backgroundStyle: e.target.value as VisionSettings['appearance']['backgroundStyle'],
                        },
                      }))
                    }
                    aria-label="Workspace background style"
                    className="h-8 rounded-lg border border-slate-500/20 bg-[#0b1120] px-2.5 text-xs text-slate-200 outline-none"
                  >
                    <option value="obsidian_radial">Obsidian radial</option>
                    <option value="matte_black">Matte black</option>
                    <option value="deep_navy">Deep navy</option>
                  </select>
                </div>
              </div>
            )}

            {category === 'particles' && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-base font-semibold text-slate-100">Atomic Particle Engine</h3>
                  <p className="mt-1 text-xs text-slate-400">
                    Hardware-adaptive GPU shader simulation targeting up to 1,000,000 compact particles with real frame-time monitoring and VRAM safeguards.
                  </p>
                </div>

                {telemetry && (
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                    <div className="rounded-lg border border-slate-500/15 bg-[#0a1020] p-3">
                      <div className="text-slate-500">Actually rendered</div>
                      <div className="mt-1 font-mono-tabular text-sm font-medium text-emerald-300">
                        {(telemetry.renderedParticles ?? telemetry.activeParticles).toLocaleString()}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-500/15 bg-[#0a1020] p-3">
                      <div className="text-slate-500">Ground particles</div>
                      <div className="mt-1 font-mono-tabular text-sm font-medium text-sky-300">
                        {(telemetry.groundParticles ?? 0).toLocaleString()}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-500/15 bg-[#0a1020] p-3">
                      <div className="text-slate-500">Configured target</div>
                      <div className="mt-1 font-mono-tabular text-sm font-medium text-slate-100">
                        {(telemetry.configuredTarget ?? telemetry.targetCapacity).toLocaleString()}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-500/15 bg-[#0a1020] p-3">
                      <div className="text-slate-500">Frame rate</div>
                      <div className="mt-1 font-mono-tabular text-sm font-medium text-slate-100">
                        {telemetry.fps} FPS
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-500/15 bg-[#0a1020] p-3">
                      <div className="text-slate-500">Backend</div>
                      <div className="mt-1 font-mono-tabular text-sm font-medium text-slate-100">
                        {telemetry.backend} {telemetry.isSoftwareGl ? '(SW)' : ''}
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="space-y-1.5 text-xs">
                    <span className="text-slate-300">Quality tier</span>
                    <select
                      value={settings.particleEngine.qualityPreset}
                      onChange={(e) =>
                        onUpdateSettings((p) => ({
                          ...p,
                          particleEngine: {
                            ...p.particleEngine,
                            qualityPreset: e.target.value as ParticleQualityPreset,
                          },
                        }))
                      }
                      className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#0b1120] px-3 text-slate-100 outline-none"
                    >
                      <option value="performance">Performance (50K)</option>
                      <option value="balanced">Balanced (100K)</option>
                      <option value="medium">Medium (250K)</option>
                      <option value="high">High (500K)</option>
                      <option value="ultra">Ultra (1,000,000)</option>
                      <option value="adaptive">Adaptive (Auto-scaled)</option>
                    </select>
                  </label>

                  <label className="space-y-1.5 text-xs">
                    <span className="text-slate-300">GPU rendering mode</span>
                    <select
                      value={settings.particleEngine.gpuMode}
                      onChange={(e) =>
                        onUpdateSettings((p) => ({
                          ...p,
                          particleEngine: {
                            ...p.particleEngine,
                            gpuMode: e.target.value as VisionSettings['particleEngine']['gpuMode'],
                          },
                        }))
                      }
                      className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#0b1120] px-3 text-slate-100 outline-none"
                    >
                      <option value="auto">Auto (WebGPU / WebGL2 fallback)</option>
                      <option value="webgpu">Prefer WebGPU</option>
                      <option value="webgl2">WebGL2</option>
                    </select>
                  </label>
                </div>

                <div className="space-y-4 rounded-xl border border-slate-500/15 bg-[#0a1020] p-4">
                  {sliderRow('Animation speed', settings.particleEngine.animationSpeed, 0.2, 2.5, 0.05, (v) =>
                    onUpdateSettings((p) => ({ ...p, particleEngine: { ...p.particleEngine, animationSpeed: v } })),
                  )}
                  {sliderRow('Zoom sensitivity', settings.particleEngine.zoomSensitivity, 0.3, 2.5, 0.05, (v) =>
                    onUpdateSettings((p) => ({ ...p, particleEngine: { ...p.particleEngine, zoomSensitivity: v } })),
                  )}
                  {sliderRow('Disintegration speed', settings.particleEngine.disintegrationSpeed, 0.2, 3.0, 0.05, (v) =>
                    onUpdateSettings((p) => ({ ...p, particleEngine: { ...p.particleEngine, disintegrationSpeed: v } })),
                  )}
                  {sliderRow('Reconstruction speed', settings.particleEngine.reconstructionSpeed, 0.2, 3.0, 0.05, (v) =>
                    onUpdateSettings((p) => ({ ...p, particleEngine: { ...p.particleEngine, reconstructionSpeed: v } })),
                  )}
                  {sliderRow('Sleep/wake transition speed', settings.particleEngine.sleepTransitionSpeed, 0.2, 2.5, 0.05, (v) =>
                    onUpdateSettings((p) => ({ ...p, particleEngine: { ...p.particleEngine, sleepTransitionSpeed: v } })),
                  )}
                </div>

                <div className="space-y-4 rounded-xl border border-slate-500/15 bg-[#0a1020] p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-200">Physical Body &amp; Framing</span>
                    <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.particleEngine.autoFraming !== false}
                        onChange={(e) =>
                          onUpdateSettings((p) => ({
                            ...p,
                            particleEngine: { ...p.particleEngine, autoFraming: e.target.checked },
                          }))
                        }
                        className="accent-sky-400"
                      />
                      Auto-frame shapes
                    </label>
                  </div>
                  {sliderRow('Body scale', settings.particleEngine.bodyScale ?? 1.0, 0.65, 1.45, 0.05, (v) =>
                    onUpdateSettings((p) => ({ ...p, particleEngine: { ...p.particleEngine, bodyScale: v } })),
                  )}
                  <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
                    <span>Controls: Drag to orbit · Shift/Right-drag to pan · Click for energy wave · Scroll/Pinch to zoom · Double-click to reset view</span>
                  </div>
                </div>

                <div className="space-y-4 rounded-xl border border-slate-500/15 bg-[#0a1020] p-4">
                  <div className="text-xs font-medium text-slate-200">Mouse &amp; Trackpad Interaction</div>
                  {sliderRow('Mouse sensitivity', settings.particleEngine.mouseSensitivity ?? 1.0, 0.0, 2.0, 0.05, (v) =>
                    onUpdateSettings((p) => ({ ...p, particleEngine: { ...p.particleEngine, mouseSensitivity: v } })),
                  )}
                  {sliderRow('Particle attraction', settings.particleEngine.mouseAttraction ?? 0.45, 0.0, 2.0, 0.05, (v) =>
                    onUpdateSettings((p) => ({ ...p, particleEngine: { ...p.particleEngine, mouseAttraction: v } })),
                  )}
                  {sliderRow('Particle repulsion', settings.particleEngine.mouseRepulsion ?? 0.65, 0.0, 2.0, 0.05, (v) =>
                    onUpdateSettings((p) => ({ ...p, particleEngine: { ...p.particleEngine, mouseRepulsion: v } })),
                  )}
                  {sliderRow('Deformation & trail strength', settings.particleEngine.mouseDeformStrength ?? 0.75, 0.0, 2.0, 0.05, (v) =>
                    onUpdateSettings((p) => ({ ...p, particleEngine: { ...p.particleEngine, mouseDeformStrength: v } })),
                  )}
                  {sliderRow('Interaction radius', settings.particleEngine.mouseRadius ?? 0.95, 0.3, 2.2, 0.05, (v) =>
                    onUpdateSettings((p) => ({ ...p, particleEngine: { ...p.particleEngine, mouseRadius: v } })),
                  )}
                  {sliderRow('Rotation speed', settings.particleEngine.rotationSpeed ?? 1.0, 0.2, 2.5, 0.05, (v) =>
                    onUpdateSettings((p) => ({ ...p, particleEngine: { ...p.particleEngine, rotationSpeed: v } })),
                  )}
                  {sliderRow('Orbit momentum', settings.particleEngine.momentum ?? 0.9, 0.0, 0.98, 0.02, (v) =>
                    onUpdateSettings((p) => ({ ...p, particleEngine: { ...p.particleEngine, momentum: v } })),
                  )}
                </div>

                <div className="space-y-4 rounded-xl border border-slate-500/15 bg-[#0a1020] p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-200">Speaking &amp; Shape Animation</span>
                    <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.particleEngine.shapeSpecificAnimation !== false}
                        onChange={(e) =>
                          onUpdateSettings((p) => ({
                            ...p,
                            particleEngine: { ...p.particleEngine, shapeSpecificAnimation: e.target.checked },
                          }))
                        }
                        className="accent-sky-400"
                      />
                      Shape-specific motion
                    </label>
                  </div>
                  {sliderRow('Idle motion', settings.particleEngine.idleMotionIntensity ?? 1.0, 0.0, 2.0, 0.05, (v) =>
                    onUpdateSettings((p) => ({ ...p, particleEngine: { ...p.particleEngine, idleMotionIntensity: v } })),
                  )}
                  {sliderRow('Speaking intensity', settings.particleEngine.speakingIntensity ?? 1.15, 0.0, 2.0, 0.05, (v) =>
                    onUpdateSettings((p) => ({ ...p, particleEngine: { ...p.particleEngine, speakingIntensity: v } })),
                  )}
                  {sliderRow('Listening glow intensity', settings.particleEngine.listeningGlowIntensity ?? 1.15, 0.2, 2.5, 0.05, (v) =>
                    onUpdateSettings((p) => ({ ...p, particleEngine: { ...p.particleEngine, listeningGlowIntensity: v } })),
                  )}
                </div>

                <div className="space-y-4 rounded-xl border border-slate-500/15 bg-[#0a1020] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-200">Living Particle Ground</span>
                    <div className="flex items-center gap-4">
                      <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={settings.particleEngine.particleGroundEnabled !== false}
                          onChange={(e) =>
                            onUpdateSettings((p) => ({
                              ...p,
                              particleEngine: { ...p.particleEngine, particleGroundEnabled: e.target.checked },
                            }))
                          }
                          className="accent-sky-400"
                        />
                        Enabled
                      </label>
                      <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={settings.particleEngine.particleGroundAnimation !== false}
                          onChange={(e) =>
                            onUpdateSettings((p) => ({
                              ...p,
                              particleEngine: { ...p.particleEngine, particleGroundAnimation: e.target.checked },
                            }))
                          }
                          className="accent-sky-400"
                        />
                        Animated waves
                      </label>
                    </div>
                  </div>
                  {sliderRow('Particle ground intensity', settings.particleEngine.particleGroundIntensity ?? 1.0, 0.0, 2.0, 0.05, (v) =>
                    onUpdateSettings((p) => ({ ...p, particleEngine: { ...p.particleEngine, particleGroundIntensity: v } })),
                  )}
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-medium text-slate-300">Disintegration &amp; Reconstruction controls</div>
                  <div className="flex flex-wrap gap-2">
                    {(['partial', 'gentle', 'full', 'explosive', 'vortex'] as DisintegrationMode[]).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => onTriggerDisintegration(mode)}
                        className="rounded-lg border border-slate-500/20 bg-[#0b1120] px-3 py-1.5 text-xs capitalize text-slate-200 hover:border-blue-400/40"
                      >
                        {mode}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => onTriggerReconstruction('rapid')}
                      className="rounded-lg border border-blue-500/35 bg-blue-500/15 px-3 py-1.5 text-xs text-blue-200 hover:bg-blue-500/25"
                    >
                      Rapid reconstruct
                    </button>
                    <button
                      type="button"
                      onClick={() => onTriggerReconstruction('slow')}
                      className="rounded-lg border border-slate-500/20 bg-[#0b1120] px-3 py-1.5 text-xs text-slate-200 hover:border-blue-400/40"
                    >
                      Slow reconstruct
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeOperationalState(operationalState === 'sleep' ? 'idle' : 'sleep')
                      }
                      className="rounded-lg border border-violet-500/30 bg-violet-500/15 px-3 py-1.5 text-xs text-violet-200 hover:bg-violet-500/25"
                    >
                      {operationalState === 'sleep' ? 'Wake sphere' : 'Test sleep mode'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {category === 'emotion' && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-base font-semibold text-slate-100">22-State Emotion Engine</h3>
                  <p className="mt-1 text-xs text-slate-400">
                    Separates user emotion, VISION&apos;s empathetic conversational emotion, and active operational state.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="rounded-lg border border-slate-500/15 bg-[#0a1020] p-3">
                    <div className="text-slate-500">Detected user emotion</div>
                    <div className="mt-1 text-sm font-medium capitalize text-slate-100">
                      {detectedUserEmotion}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-500/15 bg-[#0a1020] p-3">
                    <div className="text-slate-500">VISION response emotion</div>
                    <div className="mt-1 text-sm font-medium capitalize text-blue-200">
                      {settings.emotion.manualEmotion ?? visionEmotion}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-500/15 bg-[#0a1020] p-3">
                    <div className="text-slate-500">Operational state</div>
                    <div className="mt-1 text-sm font-medium capitalize text-violet-200">
                      {operationalState.replace('_', ' ')}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="flex items-center justify-between rounded-lg border border-slate-500/15 bg-[#0a1020] px-3.5 py-2.5 text-xs">
                    <span className="text-slate-200">Contextual emotion detection</span>
                    <input
                      type="checkbox"
                      checked={settings.emotion.detectionEnabled}
                      onChange={(e) =>
                        onUpdateSettings((p) => ({
                          ...p,
                          emotion: { ...p.emotion, detectionEnabled: e.target.checked },
                        }))
                      }
                      className="h-4 w-4 accent-blue-500"
                    />
                  </label>
                  <label className="flex items-center justify-between rounded-lg border border-slate-500/15 bg-[#0a1020] px-3.5 py-2.5 text-xs">
                    <span className="text-slate-200">Emotional sphere animation</span>
                    <input
                      type="checkbox"
                      checked={settings.emotion.animationEnabled}
                      onChange={(e) =>
                        onUpdateSettings((p) => ({
                          ...p,
                          emotion: { ...p.emotion, animationEnabled: e.target.checked },
                        }))
                      }
                      className="h-4 w-4 accent-blue-500"
                    />
                  </label>
                  <label className="flex items-center justify-between rounded-lg border border-slate-500/15 bg-[#0a1020] px-3.5 py-2.5 text-xs">
                    <span className="text-slate-200">Expressive emotional pacing with local voice</span>
                    <input
                      type="checkbox"
                      checked={settings.emotion.voiceExpressionEnabled !== false}
                      onChange={(e) =>
                        onUpdateSettings((p) => ({
                          ...p,
                          emotion: { ...p.emotion, voiceExpressionEnabled: e.target.checked },
                        }))
                      }
                      className="h-4 w-4 accent-blue-500"
                    />
                  </label>
                  <label className="flex items-center justify-between rounded-lg border border-slate-500/15 bg-[#0a1020] px-3.5 py-2.5 text-xs">
                    <span className="text-slate-200">Default resting emotion</span>
                    <select
                      value={settings.emotion.defaultEmotion ?? 'calmness'}
                      onChange={(e) =>
                        onUpdateSettings((p) => ({
                          ...p,
                          emotion: { ...p.emotion, defaultEmotion: e.target.value as EmotionId },
                        }))
                      }
                      className="rounded border border-slate-500/20 bg-[#050811] px-2 py-1 text-slate-200 outline-none"
                    >
                      {EMOTION_LIST.map((em) => (
                        <option key={em.id} value={em.id}>
                          {em.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                {sliderRow('Emotion intensity', settings.emotion.intensity, 0.0, 1.5, 0.05, (v) =>
                  onUpdateSettings((p) => ({ ...p, emotion: { ...p.emotion, intensity: v } })),
                )}

                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-300">
                      Manual emotion selector (for testing)
                    </span>
                    {settings.emotion.manualEmotion && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSettings((p) => ({
                            ...p,
                            emotion: { ...p.emotion, manualEmotion: null },
                          }))
                        }
                        className="text-xs text-blue-400 hover:text-blue-300"
                      >
                        Reset to automatic
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                    {EMOTION_LIST.map((em) => {
                      const active = settings.emotion.manualEmotion === em.id;
                      return (
                        <button
                          key={em.id}
                          type="button"
                          onClick={() =>
                            onUpdateSettings((p) => ({
                              ...p,
                              emotion: { ...p.emotion, manualEmotion: active ? null : em.id },
                            }))
                          }
                          title={em.description}
                          className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition-colors ${
                            active
                              ? 'border-blue-400/50 bg-blue-500/18 text-white'
                              : 'border-slate-500/15 bg-[#0a1020] text-slate-300 hover:border-slate-400/35'
                          }`}
                        >
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: em.primaryColor }}
                          />
                          <span className="truncate">{em.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Navarasa & OKLCH Colour Alchemy Controls */}
                <div className="space-y-3 rounded-xl border border-slate-500/15 bg-[#0a1020] p-4">
                  <div className="text-xs font-medium text-slate-200">
                    Navarasa &amp; OKLCH Colour Alchemy Tuning
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {sliderRow(
                      'Colour alchemy intensity',
                      settings.navarasa?.colourIntensity ?? 1.08,
                      0.3,
                      1.45,
                      0.05,
                      (v) =>
                        onUpdateSettings((p) => ({
                          ...p,
                          navarasa: {
                            restingColorHex: p.navarasa?.restingColorHex ?? '#3b82f6',
                            colourIntensity: v,
                            motionIntensity: p.navarasa?.motionIntensity ?? 1.0,
                            voiceReactivity: p.navarasa?.voiceReactivity ?? 1.0,
                            developerDiagnostics: p.navarasa?.developerDiagnostics ?? true,
                            rasaPaletteOverrides: p.navarasa?.rasaPaletteOverrides ?? {},
                          },
                        })),
                    )}
                    {sliderRow(
                      'Emotional motion intensity',
                      settings.navarasa?.motionIntensity ?? 1.0,
                      0.3,
                      1.8,
                      0.05,
                      (v) =>
                        onUpdateSettings((p) => ({
                          ...p,
                          navarasa: {
                            restingColorHex: p.navarasa?.restingColorHex ?? '#3b82f6',
                            colourIntensity: p.navarasa?.colourIntensity ?? 1.08,
                            motionIntensity: v,
                            voiceReactivity: p.navarasa?.voiceReactivity ?? 1.0,
                            developerDiagnostics: p.navarasa?.developerDiagnostics ?? true,
                            rasaPaletteOverrides: p.navarasa?.rasaPaletteOverrides ?? {},
                          },
                        })),
                    )}
                    {sliderRow(
                      'Voice reactivity gain',
                      settings.navarasa?.voiceReactivity ?? 1.0,
                      0.0,
                      1.8,
                      0.05,
                      (v) =>
                        onUpdateSettings((p) => ({
                          ...p,
                          navarasa: {
                            restingColorHex: p.navarasa?.restingColorHex ?? '#3b82f6',
                            colourIntensity: p.navarasa?.colourIntensity ?? 1.08,
                            motionIntensity: p.navarasa?.motionIntensity ?? 1.0,
                            voiceReactivity: v,
                            developerDiagnostics: p.navarasa?.developerDiagnostics ?? true,
                            rasaPaletteOverrides: p.navarasa?.rasaPaletteOverrides ?? {},
                          },
                        })),
                    )}
                    <label className="flex items-center justify-between gap-3 rounded-lg border border-slate-500/15 bg-[#080e1c] px-3 py-2 text-xs">
                      <span className="text-slate-300">Default resting colour</span>
                      <input
                        type="color"
                        value={settings.navarasa?.restingColorHex ?? '#3b82f6'}
                        onChange={(e) =>
                          onUpdateSettings((p) => ({
                            ...p,
                            navarasa: {
                              restingColorHex: e.target.value,
                              colourIntensity: p.navarasa?.colourIntensity ?? 1.08,
                              motionIntensity: p.navarasa?.motionIntensity ?? 1.0,
                              voiceReactivity: p.navarasa?.voiceReactivity ?? 1.0,
                              developerDiagnostics: p.navarasa?.developerDiagnostics ?? true,
                              rasaPaletteOverrides: p.navarasa?.rasaPaletteOverrides ?? {},
                            },
                          }))
                        }
                        className="h-7 w-10 cursor-pointer rounded border border-white/15 bg-transparent"
                      />
                    </label>
                  </div>
                </div>
              </div>
            )}

            {category === 'providers' && (
              <AIControlCentre
                settings={settings}
                onUpdateSettings={onUpdateSettings}
                secrets={secrets}
                onSaveSecret={onSaveSecret}
                onRemoveSecret={onRemoveSecret}
                onTestSecret={onTestSecret}
                openrouterCatalog={openrouterCatalog}
                nvidiaCatalog={nvidiaCatalog}
                catalogLoading={catalogLoading}
                onRefreshCatalog={onRefreshCatalog}
                usageEntries={usageEntries}
                onClearUsage={onClearUsage}
                neonConnected={neonConnected}
              />
            )}

            {category === 'secrets' && (
              <SecretsTab
                secrets={secrets}
                nvidiaBaseUrl={settings.ai.nvidia.baseUrl}
                onSaveSecret={onSaveSecret}
                onRemoveSecret={onRemoveSecret}
                onTestSecret={onTestSecret}
              />
            )}

            {category === 'database' && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-base font-semibold text-slate-100">Neon PostgreSQL &amp; Memory</h3>
                  <p className="mt-1 text-xs text-slate-400">
                    Storage status:{' '}
                    <span className={neonConnected ? 'text-emerald-300' : 'text-amber-300'}>
                      {neonConnected ? 'Connected to Neon PostgreSQL' : 'Local browser session storage'}
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={dbBusy}
                    onClick={handleDbMigrate}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-500/20 bg-[#0c1428] px-3 text-xs font-medium text-slate-200 hover:border-blue-400/40 disabled:opacity-40"
                  >
                    {dbBusy && <Loader2 className="h-3 w-3 animate-spin" />}
                    Run schema migration
                  </button>
                  <button
                    type="button"
                    onClick={onExportData}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-500/20 bg-[#0c1428] px-3 text-xs font-medium text-slate-200 hover:border-blue-400/40"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export JSON backup
                  </button>
                </div>
                {dbMsg && <p className="text-xs text-slate-300">{dbMsg}</p>}

                {/* Long-term Memory manager */}
                <div className="space-y-3 rounded-xl border border-slate-500/15 bg-[#0a1020] p-4">
                  <div className="text-sm font-medium text-slate-100">Long-term memory records</div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!newMemoryText.trim()) return;
                      onAddMemory(newMemoryCat, newMemoryText.trim());
                      setNewMemoryText('');
                    }}
                    className="flex flex-wrap items-center gap-2"
                  >
                    <select
                      value={newMemoryCat}
                      onChange={(e) => setNewMemoryCat(e.target.value as MemoryRecord['category'])}
                      aria-label="Memory category"
                      className="h-9 rounded-lg border border-slate-500/20 bg-[#050811] px-2.5 text-xs text-slate-200 outline-none"
                    >
                      <option value="preference">Preference</option>
                      <option value="fact">Fact</option>
                      <option value="workflow">Workflow</option>
                      <option value="context">Context</option>
                    </select>
                    <input
                      type="text"
                      value={newMemoryText}
                      onChange={(e) => setNewMemoryText(e.target.value)}
                      placeholder="Add a persistent memory note..."
                      className="h-9 min-w-[200px] flex-1 rounded-lg border border-slate-500/20 bg-[#050811] px-3 text-xs text-slate-100 placeholder-slate-500 outline-none"
                    />
                    <button
                      type="submit"
                      className="inline-flex h-9 items-center gap-1 rounded-lg bg-blue-600 px-3 text-xs font-medium text-white hover:bg-blue-500"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add
                    </button>
                  </form>

                  {memories.length === 0 ? (
                    <p className="py-2 text-xs text-slate-500">No stored memories yet.</p>
                  ) : (
                    <div className="space-y-2 max-h-64 overflow-y-auto vision-scroll">
                      {memories.map((mem) => (
                        <div
                          key={mem.id}
                          className="flex items-start justify-between gap-3 rounded-lg border border-slate-500/12 bg-[#060912] px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <span className="capitalize text-blue-300 font-medium">{mem.category}</span>
                            <span aria-hidden="true" className="mx-1.5 text-slate-600">·</span>
                            <span className="text-slate-200">{mem.content}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => onDeleteMemory(mem.id)}
                            aria-label="Delete memory"
                            className="shrink-0 text-slate-500 hover:text-red-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {category === 'browser' && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-base font-semibold text-slate-100">Browser</h3>
                  <p className="mt-1 text-xs text-slate-400">
                    Search engine, page rendering mode, bookmarks, and browsing history.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5 text-xs">
                    <span className="text-slate-300">Default search engine</span>
                    <div className="flex h-9 w-full items-center rounded-lg border border-slate-500/20 bg-[#0b1120] px-3 text-slate-200">
                      Google (permanent)
                    </div>
                  </div>

                  <div className="space-y-1.5 text-xs">
                    <span className="text-slate-300">Search API (AI Search / Preview)</span>
                    <div className="flex h-9 w-full items-center rounded-lg border border-slate-500/20 bg-[#0b1120] px-3 text-slate-300">
                      Optional in Settings → Secrets (Serper / Brave)
                    </div>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-500/14 bg-[#080d18] px-3.5 py-2.5 text-[11px] leading-relaxed text-slate-400">
                  Google is permanently locked as the browser search engine and works with zero API key inside embedded
                  Chromium (<code className="font-mono-tabular text-slate-300">npm run desktop</code>). In web preview,
                  optional <strong className="text-slate-200">Serper</strong> or{' '}
                  <strong className="text-slate-200">Brave Search</strong> keys enable direct Google/vertical API
                  results; otherwise VISION uses live DuckDuckGo and Wikipedia results while keeping Google Search URLs.
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-medium text-slate-300">Bookmarks ({bookmarks.length})</div>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto vision-scroll">
                    {bookmarks.map((bm) => (
                      <div
                        key={bm.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-500/12 bg-[#0a1020] px-3 py-1.5 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-medium text-slate-200">{bm.title}</div>
                          <div className="truncate font-mono-tabular text-[10.5px] text-slate-500">{bm.url}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemoveBookmark(bm.id)}
                          aria-label={`Remove bookmark ${bm.title}`}
                          className="text-slate-500 hover:text-red-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-300">History ({history.length})</span>
                    {history.length > 0 && (
                      <button
                        type="button"
                        onClick={onClearHistory}
                        className="text-xs text-red-300 hover:text-red-200"
                      >
                        Clear history
                      </button>
                    )}
                  </div>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto vision-scroll">
                    {history.length === 0 ? (
                      <p className="text-xs text-slate-500">No browsing history yet.</p>
                    ) : (
                      history.slice(0, 30).map((h) => (
                        <div
                          key={h.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-slate-500/10 bg-[#0a1020] px-3 py-1.5 text-xs"
                        >
                          <span className="truncate text-slate-300">{h.title || h.url}</span>
                          <span className="shrink-0 font-mono-tabular text-[10.5px] text-slate-500">
                            {new Date(h.visitedAt).toLocaleTimeString()}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}

            {category === 'diagnostics' && (
              <SphereDiagnosticsLab
                diagnostics={sphereDiagnostics ?? null}
                onApplyNavarasa={(vec, label) => onApplyNavarasa?.(vec, label)}
                onApplyHexColor={(hex, label) => onApplyHexColor?.(hex, label)}
                onMorphShape={(shape, reason) => onMorphShape?.(shape, reason)}
                onResetOriginal={() => onResetOriginalForm?.()}
              />
            )}

            {category === 'privacy' && (
              <div className="space-y-5 max-w-xl text-xs">
                <div>
                  <h3 className="text-base font-semibold text-slate-100">Privacy &amp; Audio Handling</h3>
                  <p className="mt-1 text-slate-400">
                    Transparency on local voice synthesis, microphone status, and data retention.
                  </p>
                </div>
                <div className="rounded-xl border border-slate-500/15 bg-[#0a1020] p-4 space-y-2.5 text-slate-300 leading-relaxed">
                  <p>
                    <strong className="text-slate-100">Local voice output:</strong> Spoken replies are synthesized locally by Kokoro-82M running on <span className="font-mono-tabular">127.0.0.1:8880</span>. No voice audio is sent to any cloud TTS API or third-party voice vendor.
                  </p>
                  <p>
                    <strong className="text-slate-100">Microphone input:</strong> Cloud speech-to-text has been removed. VISION never silently enables browser speech recognition.
                  </p>
                  <p>
                    <strong className="text-slate-100">API Keys:</strong> All credentials are stored encrypted on the server with AES-256-GCM.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={onClearHistory}
                    className="rounded-lg border border-slate-500/25 bg-[#0c1428] px-3 py-2 text-xs text-slate-200 hover:border-red-400/40 hover:text-red-200"
                  >
                    Clear browsing history
                  </button>
                  {onClearAllChats && (
                    <button
                      type="button"
                      onClick={onClearAllChats}
                      className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-200 hover:bg-red-500/20"
                    >
                      Clear all conversations
                    </button>
                  )}
                </div>
              </div>
            )}

            {category === 'about' && (
              <div className="space-y-4 max-w-xl text-xs leading-relaxed text-slate-300">
                <h3 className="font-display text-xl font-semibold tracking-[0.16em] text-slate-100">
                  VISION 3.0
                </h3>
                <p>
                  VISION 3.0 is an AI assistant, integrated browser, and living 3D atomic particle workspace. Reasoning runs on your configured NVIDIA or OpenRouter LLM (default: NVIDIA Nemotron 3.5 Super VL), while spoken voice output runs locally through Kokoro-82M with no cloud voice API keys.
                </p>
                <div className="rounded-xl border border-slate-500/15 bg-[#0a1020] p-4 space-y-2 text-[11.5px]">
                  <div className="font-medium text-slate-200">Runtime notes</div>
                  <p className="text-slate-400">
                    In web preview, external websites open through the built-in Reader Proxy (or direct frame when permitted), desktop OS actions honestly require the native Electron bridge, and offline wake-word detection is manual-only. While in Standby, the particle sphere render loop is paused completely.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
