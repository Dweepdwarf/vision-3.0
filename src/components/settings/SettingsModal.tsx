import { useEffect, useState } from 'react';
import {
  Atom,
  Cpu,
  Database,
  Download,
  Globe,
  HeartPulse,
  Info,
  KeyRound,
  Loader2,
  Mic,
  Palette,
  Plus,
  RefreshCw,
  Sliders,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import type {
  AIProviderId,
  BookmarkItem,
  ColorPresetId,
  DisintegrationMode,
  EmotionId,
  EngineTelemetry,
  HistoryItem,
  MemoryRecord,
  OperationalState,
  ParticleQualityPreset,
  ProviderSecretMeta,
  ReconstructionMode,
  SecretProviderId,
  SettingsCategory,
  SpherePalette,
  VisionSettings,
} from '../../types/vision';
import { COLOR_PRESET_LIST, COLOR_PRESETS } from '../../engine/colorEngine';
import { EMOTION_LIST } from '../../engine/emotionEngine';
import {
  ELEVENLABS_MODELS,
  NVIDIA_DEFAULT_MODELS,
  OPENROUTER_DEFAULT_MODELS,
} from '../../utils/defaults';
import { listAudioInputDevices } from '../../engine/AudioEngine';
import { SecretsTab } from './SecretsTab';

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
  onTestVoice: (text: string) => Promise<{ ok: boolean; error?: string }>;
  neonConnected: boolean;
}

const CATEGORIES: Array<{ id: SettingsCategory; label: string; icon: typeof Sliders }> = [
  { id: 'general', label: 'General', icon: Sliders },
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'particles', label: 'Particle Engine', icon: Atom },
  { id: 'emotion', label: 'Emotion Engine', icon: HeartPulse },
  { id: 'voice', label: 'Voice & Audio', icon: Mic },
  { id: 'providers', label: 'AI Providers', icon: Cpu },
  { id: 'secrets', label: 'Secrets', icon: KeyRound },
  { id: 'database', label: 'Database & Memory', icon: Database },
  { id: 'browser', label: 'Browser', icon: Globe },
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
  onTestVoice,
  neonConnected,
}: SettingsModalProps) {
  const [category, setCategory] = useState<SettingsCategory>(initialCategory);
  const [microphones, setMicrophones] = useState<Array<{ id: string; label: string }>>([]);
  const [openRouterModels, setOpenRouterModels] = useState<string[]>(OPENROUTER_DEFAULT_MODELS);
  const [nvidiaModels, setNvidiaModels] = useState<string[]>(NVIDIA_DEFAULT_MODELS);
  const [loadingModels, setLoadingModels] = useState<string | null>(null);
  const [modelMessage, setModelMessage] = useState<string | null>(null);
  const [voices, setVoices] = useState<Array<{ voiceId: string; name: string }>>([]);
  const [voiceMsg, setVoiceMsg] = useState<string | null>(null);
  const [newMemoryText, setNewMemoryText] = useState('');
  const [newMemoryCat, setNewMemoryCat] = useState<MemoryRecord['category']>('preference');
  const [dbMsg, setDbMsg] = useState<string | null>(null);
  const [dbBusy, setDbBusy] = useState(false);

  useEffect(() => {
    setCategory(initialCategory);
  }, [initialCategory, open]);

  useEffect(() => {
    if (open && category === 'voice') {
      listAudioInputDevices().then(setMicrophones);
    }
  }, [open, category]);

  if (!open) return null;

  const discoverModels = async (provider: AIProviderId) => {
    setLoadingModels(provider);
    setModelMessage(null);
    try {
      const qs =
        provider === 'nvidia'
          ? `?baseUrl=${encodeURIComponent(settings.ai.nvidia.baseUrl)}`
          : '';
      const res = await fetch(`/api/ai/models/${provider}${qs}`);
      const json = (await res.json()) as {
        models?: Array<{ id: string }>;
        error?: string;
      };
      if (json.error) {
        setModelMessage(json.error);
      } else if (json.models && json.models.length > 0) {
        const ids = json.models.map((m) => m.id);
        if (provider === 'openrouter') setOpenRouterModels(ids);
        else setNvidiaModels(ids);
        setModelMessage(`Loaded ${ids.length} models from ${provider === 'openrouter' ? 'OpenRouter' : 'NVIDIA'}.`);
      } else {
        setModelMessage('No models returned by provider.');
      }
    } catch {
      setModelMessage('Unable to fetch models from provider.');
    } finally {
      setLoadingModels(null);
    }
  };

  const loadElevenVoices = async () => {
    setVoiceMsg('Loading ElevenLabs voices...');
    try {
      const res = await fetch('/api/voice/voices');
      const json = (await res.json()) as {
        voices?: Array<{ voiceId: string; name: string }>;
        error?: string;
      };
      if (json.error) {
        setVoiceMsg(json.error);
      } else if (json.voices?.length) {
        setVoices(json.voices);
        setVoiceMsg(`Loaded ${json.voices.length} ElevenLabs voices.`);
      } else {
        setVoiceMsg('No voices found on account.');
      }
    } catch {
      setVoiceMsg('Unable to connect to ElevenLabs.');
    }
  };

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
                    GPU-accelerated shader simulation designed around a 10-million-atom capacity architecture with adaptive hardware scaling.
                  </p>
                </div>

                {telemetry && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div className="rounded-lg border border-slate-500/15 bg-[#0a1020] p-3">
                      <div className="text-slate-500">Active GPU atoms</div>
                      <div className="mt-1 font-mono-tabular text-sm font-medium text-slate-100">
                        {telemetry.activeParticles.toLocaleString()}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-500/15 bg-[#0a1020] p-3">
                      <div className="text-slate-500">Architecture target</div>
                      <div className="mt-1 font-mono-tabular text-sm font-medium text-slate-100">
                        {(telemetry.targetCapacity / 1_000_000).toFixed(0)}M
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
                        {telemetry.backend}
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="space-y-1.5 text-xs">
                    <span className="text-slate-300">Quality preset</span>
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
                      <option value="low">Low</option>
                      <option value="balanced">Balanced</option>
                      <option value="high">High</option>
                      <option value="ultra">Ultra</option>
                      <option value="adaptive">Adaptive</option>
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
              </div>
            )}

            {category === 'voice' && (
              <div className="space-y-6 max-w-2xl">
                <div>
                  <h3 className="text-base font-semibold text-slate-100">Voice &amp; ElevenLabs Audio</h3>
                  <p className="mt-1 text-xs text-slate-400">
                    Configure microphone capture, English/Hindi speech recognition, and ElevenLabs voice synthesis.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="space-y-1.5 text-xs">
                    <span className="text-slate-300">Microphone</span>
                    <select
                      value={settings.voice.microphoneId}
                      onChange={(e) =>
                        onUpdateSettings((p) => ({
                          ...p,
                          voice: { ...p.voice, microphoneId: e.target.value },
                        }))
                      }
                      className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#0b1120] px-3 text-slate-100 outline-none"
                    >
                      {microphones.length === 0 && (
                        <option value="default">System default microphone</option>
                      )}
                      {microphones.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1.5 text-xs">
                    <span className="text-slate-300">Speech language</span>
                    <select
                      value={settings.voice.language}
                      onChange={(e) =>
                        onUpdateSettings((p) => ({
                          ...p,
                          voice: {
                            ...p.voice,
                            language: e.target.value as VisionSettings['voice']['language'],
                          },
                        }))
                      }
                      className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#0b1120] px-3 text-slate-100 outline-none"
                    >
                      <option value="en-US">English (en-US)</option>
                      <option value="hi-IN">Hindi (hi-IN)</option>
                      <option value="en-IN">Hindi-English Code-Switch (en-IN)</option>
                    </select>
                  </label>

                  <label className="space-y-1.5 text-xs">
                    <span className="text-slate-300">Interaction mode</span>
                    <select
                      value={settings.voice.mode}
                      onChange={(e) =>
                        onUpdateSettings((p) => ({
                          ...p,
                          voice: {
                            ...p.voice,
                            mode: e.target.value as VisionSettings['voice']['mode'],
                          },
                        }))
                      }
                      className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#0b1120] px-3 text-slate-100 outline-none"
                    >
                      <option value="push_to_talk">Push-to-talk</option>
                      <option value="continuous">Continuous conversation</option>
                    </select>
                  </label>

                  <label className="flex items-center justify-between rounded-lg border border-slate-500/15 bg-[#0a1020] px-3.5 mt-5 h-9 text-xs">
                    <span className="text-slate-200">Auto-speak responses</span>
                    <input
                      type="checkbox"
                      checked={settings.voice.autoSpeak}
                      onChange={(e) =>
                        onUpdateSettings((p) => ({
                          ...p,
                          voice: { ...p.voice, autoSpeak: e.target.checked },
                        }))
                      }
                      className="h-4 w-4 accent-blue-500"
                    />
                  </label>
                </div>

                <div className="space-y-4 rounded-xl border border-slate-500/15 bg-[#0a1020] p-4">
                  <div className="flex items-center justify-between">
                    <div className="text-xs font-medium text-slate-100">ElevenLabs Voice Settings</div>
                    <button
                      type="button"
                      onClick={loadElevenVoices}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-500/20 px-2.5 py-1 text-[11px] text-slate-300 hover:text-white"
                    >
                      <RefreshCw className="h-3 w-3" />
                      Load voices
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="space-y-1.5 text-xs">
                      <span className="text-slate-400">Voice ID</span>
                      <input
                        type="text"
                        value={settings.voice.elevenLabs.voiceId}
                        onChange={(e) =>
                          onUpdateSettings((p) => ({
                            ...p,
                            voice: {
                              ...p.voice,
                              elevenLabs: { ...p.voice.elevenLabs, voiceId: e.target.value },
                            },
                          }))
                        }
                        className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#050811] px-3 font-mono-tabular text-xs text-slate-100 outline-none"
                      />
                    </label>

                    <label className="space-y-1.5 text-xs">
                      <span className="text-slate-400">Model</span>
                      <select
                        value={settings.voice.elevenLabs.modelId}
                        onChange={(e) =>
                          onUpdateSettings((p) => ({
                            ...p,
                            voice: {
                              ...p.voice,
                              elevenLabs: { ...p.voice.elevenLabs, modelId: e.target.value },
                            },
                          }))
                        }
                        className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#050811] px-3 text-slate-100 outline-none"
                      >
                        {ELEVENLABS_MODELS.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  {voices.length > 0 && (
                    <label className="block space-y-1.5 text-xs">
                      <span className="text-slate-400">Select account voice</span>
                      <select
                        value={settings.voice.elevenLabs.voiceId}
                        onChange={(e) => {
                          const found = voices.find((v) => v.voiceId === e.target.value);
                          onUpdateSettings((p) => ({
                            ...p,
                            voice: {
                              ...p.voice,
                              elevenLabs: {
                                ...p.voice.elevenLabs,
                                voiceId: e.target.value,
                                voiceName: found?.name ?? e.target.value,
                              },
                            },
                          }));
                        }}
                        className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#050811] px-3 text-slate-100 outline-none"
                      >
                        {voices.map((v) => (
                          <option key={v.voiceId} value={v.voiceId}>
                            {v.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  {sliderRow('Stability', settings.voice.elevenLabs.stability, 0, 1, 0.02, (v) =>
                    onUpdateSettings((p) => ({
                      ...p,
                      voice: { ...p.voice, elevenLabs: { ...p.voice.elevenLabs, stability: v } },
                    })),
                  )}
                  {sliderRow('Similarity boost', settings.voice.elevenLabs.similarityBoost, 0, 1, 0.02, (v) =>
                    onUpdateSettings((p) => ({
                      ...p,
                      voice: { ...p.voice, elevenLabs: { ...p.voice.elevenLabs, similarityBoost: v } },
                    })),
                  )}
                  {sliderRow('Style', settings.voice.elevenLabs.style, 0, 1, 0.02, (v) =>
                    onUpdateSettings((p) => ({
                      ...p,
                      voice: { ...p.voice, elevenLabs: { ...p.voice.elevenLabs, style: v } },
                    })),
                  )}
                  {sliderRow('Speaking speed', settings.voice.elevenLabs.speed, 0.7, 1.2, 0.02, (v) =>
                    onUpdateSettings((p) => ({
                      ...p,
                      voice: { ...p.voice, elevenLabs: { ...p.voice.elevenLabs, speed: v } },
                    })),
                    'x',
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={async () => {
                        setVoiceMsg('Synthesizing test sample...');
                        const res = await onTestVoice('VISION online. All audio systems are ready.');
                        setVoiceMsg(res.ok ? 'Playback started.' : (res.error ?? 'Voice test failed.'));
                      }}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-blue-400/30 bg-blue-500/15 px-3 text-xs font-medium text-blue-200 hover:bg-blue-500/25"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                      Test Voice
                    </button>
                    {voiceMsg && <span className="text-[11px] text-slate-400">{voiceMsg}</span>}
                  </div>
                </div>
              </div>
            )}

            {category === 'providers' && (
              <div className="space-y-6 max-w-2xl">
                <div>
                  <h3 className="text-base font-semibold text-slate-100">AI Providers</h3>
                  <p className="mt-1 text-xs text-slate-400">
                    Configure NVIDIA and OpenRouter model selection and automatic fallback routing. Add API keys under Settings → Secrets.
                  </p>
                </div>

                {modelMessage && (
                  <div className="rounded-lg border border-slate-500/20 bg-[#0b1120] px-3 py-2 text-xs text-slate-300">
                    {modelMessage}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="space-y-1.5 text-xs">
                    <span className="text-slate-300">Active provider</span>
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
                  <label className="space-y-1.5 text-xs">
                    <span className="text-slate-300">Fallback provider</span>
                    <select
                      value={settings.ai.fallbackProvider ?? ''}
                      onChange={(e) =>
                        onUpdateSettings((p) => ({
                          ...p,
                          ai: {
                            ...p.ai,
                            fallbackProvider: (e.target.value || null) as AIProviderId | null,
                          },
                        }))
                      }
                      className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#0b1120] px-3 text-slate-100 outline-none"
                    >
                      <option value="">None</option>
                      <option value="nvidia">NVIDIA</option>
                      <option value="openrouter">OpenRouter</option>
                    </select>
                  </label>
                </div>

                {/* OpenRouter */}
                <div className="space-y-3 rounded-xl border border-slate-500/15 bg-[#0a1020] p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-slate-100">OpenRouter</span>
                    <button
                      type="button"
                      onClick={() => discoverModels('openrouter')}
                      disabled={loadingModels === 'openrouter'}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-500/20 px-2.5 py-1 text-[11px] text-slate-300 hover:text-white disabled:opacity-40"
                    >
                      {loadingModels === 'openrouter' ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <RefreshCw className="h-3 w-3" />
                      )}
                      Discover models
                    </button>
                  </div>
                  <label className="block space-y-1 text-xs">
                    <span className="text-slate-400">Default model</span>
                    <select
                      value={settings.ai.openrouter.model}
                      onChange={(e) =>
                        onUpdateSettings((p) => ({
                          ...p,
                          ai: {
                            ...p.ai,
                            openrouter: { ...p.ai.openrouter, model: e.target.value },
                          },
                        }))
                      }
                      className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#050811] px-3 font-mono-tabular text-xs text-slate-100 outline-none"
                    >
                      {openRouterModels.map((id) => (
                        <option key={id} value={id}>
                          {id}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                {/* NVIDIA */}
                <div className="space-y-3 rounded-xl border border-slate-500/15 bg-[#0a1020] p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-slate-100">NVIDIA NIM</span>
                    <button
                      type="button"
                      onClick={() => discoverModels('nvidia')}
                      disabled={loadingModels === 'nvidia'}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-500/20 px-2.5 py-1 text-[11px] text-slate-300 hover:text-white disabled:opacity-40"
                    >
                      {loadingModels === 'nvidia' ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <RefreshCw className="h-3 w-3" />
                      )}
                      Discover models
                    </button>
                  </div>
                  <label className="block space-y-1 text-xs">
                    <span className="text-slate-400">Base URL</span>
                    <input
                      type="text"
                      value={settings.ai.nvidia.baseUrl}
                      onChange={(e) =>
                        onUpdateSettings((p) => ({
                          ...p,
                          ai: {
                            ...p.ai,
                            nvidia: { ...p.ai.nvidia, baseUrl: e.target.value },
                          },
                        }))
                      }
                      className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#050811] px-3 font-mono-tabular text-xs text-slate-100 outline-none"
                    />
                  </label>
                  <label className="block space-y-1 text-xs">
                    <span className="text-slate-400">Model</span>
                    <select
                      value={settings.ai.nvidia.model}
                      onChange={(e) =>
                        onUpdateSettings((p) => ({
                          ...p,
                          ai: {
                            ...p.ai,
                            nvidia: { ...p.ai.nvidia, model: e.target.value },
                          },
                        }))
                      }
                      className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#050811] px-3 font-mono-tabular text-xs text-slate-100 outline-none"
                    >
                      {nvidiaModels.map((id) => (
                        <option key={id} value={id}>
                          {id}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>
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
                  <label className="space-y-1.5 text-xs">
                    <span className="text-slate-300">Default search engine</span>
                    <select
                      value={settings.browser.searchEngine}
                      onChange={(e) =>
                        onUpdateSettings((p) => ({
                          ...p,
                          browser: {
                            ...p.browser,
                            searchEngine: e.target.value as VisionSettings['browser']['searchEngine'],
                          },
                        }))
                      }
                      className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#0b1120] px-3 text-slate-100 outline-none"
                    >
                      <option value="google">Google</option>
                      <option value="duckduckgo">DuckDuckGo</option>
                      <option value="bing">Bing</option>
                      <option value="brave">Brave Search</option>
                    </select>
                  </label>

                  <div className="space-y-1.5 text-xs">
                    <span className="text-slate-300">View mode</span>
                    <div className="flex h-9 w-full items-center rounded-lg border border-slate-500/20 bg-[#0b1120] px-3 text-slate-200">
                      Live frame (permanent)
                    </div>
                  </div>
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

            {category === 'about' && (
              <div className="space-y-4 max-w-xl text-xs leading-relaxed text-slate-300">
                <h3 className="font-display text-xl font-semibold tracking-[0.16em] text-slate-100">
                  VISION
                </h3>
                <p>
                  VISION is a modular personal AI workspace featuring a custom GLSL Three.js atomic particle engine
                  (designed around a 10-million-atom architecture with adaptive hardware scaling), a 22-state empathetic
                  emotion engine, real-time Web Audio reactivity, ElevenLabs speech synthesis, an integrated multi-tab
                  browser with server-side content extraction, an encrypted Unified Secret Manager, NVIDIA and OpenRouter
                  AI orchestration, and Neon PostgreSQL persistent memory.
                </p>
                <div className="rounded-xl border border-slate-500/15 bg-[#0a1020] p-4 space-y-2 text-[11.5px]">
                  <div className="font-medium text-slate-200">Runtime notes</div>
                  <p className="text-slate-400">
                    When running inside a web browser preview, external websites open via the built-in Reader Proxy
                    (or direct sandboxed frame when permitted by the target site), and local secrets are stored in an
                    AES-256-GCM encrypted server vault. Native Electron desktop packaging is separate from this web runtime.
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
