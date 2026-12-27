import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Cpu,
  HardDrive,
  Link2,
  Loader2,
  Mic,
  Play,
  Power,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Square,
  Terminal,
  Trash2,
  Volume2,
  XCircle,
} from 'lucide-react';
import type {
  ElevenLabsServiceStatus,
  ElevenLabsVoiceEntry,
  KokoroBridgeConfigSummary,
  KokoroConnectionState,
  KokoroServiceStatus,
  KokoroVoiceEntry,
  LocalSttStatus,
  TtsEngineId,
  TtsFallbackMode,
  VisionSettings,
  VoiceRecognitionLanguage,
  VoiceSttEngineMode,
} from '../../types/vision';
import {
  listAudioInputDevices,
  type AudioInputDeviceInfo,
  type SpeechRecognitionCapability,
} from '../../engine/voice';
import {
  DEFAULT_DUAL_TTS_SETTINGS,
  DEFAULT_ELEVENLABS_SETTINGS,
  VERIFIED_ELEVENLABS_VOICES,
  VERIFIED_KOKORO_VOICES,
} from '../../utils/defaults';

interface VoiceSettingsTabProps {
  settings: VisionSettings;
  onUpdateSettings: (updater: (prev: VisionSettings) => VisionSettings) => void;
  kokoroStatus: KokoroServiceStatus | null;
  localSttStatus?: LocalSttStatus | null;
  bridgeConfig?: KokoroBridgeConfigSummary | null;
  sttCapability?: SpeechRecognitionCapability | null;
  onSaveBridgeConfig?: (params: {
    serviceUrl: string;
    authToken?: string;
    clearToken?: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  onClearBridgeConfig?: () => Promise<{ ok: boolean; error?: string }>;
  onRefreshKokoroStatus: () => Promise<void>;
  onSetupKokoro: (voice?: string) => Promise<void>;
  onUnloadKokoro: () => Promise<void>;
  onPreviewVoice: (voiceId: string) => Promise<{ ok: boolean; error?: string }>;
  onStopPreview: () => void;
  elevenLabsStatus?: ElevenLabsServiceStatus | null;
  onRefreshElevenLabsStatus?: () => Promise<void>;
  onPreviewElevenLabs?: (voiceId: string) => Promise<{ ok: boolean; error?: string }>;
  activeTtsEngine?: TtsEngineId | null;
  ttsFallbackNotice?: string | null;
  onResetTtsBreakers?: () => void;
  onOpenSecrets?: () => void;
}

const CONNECTION_BADGE: Record<
  KokoroConnectionState,
  { label: string; className: string }
> = {
  connected: {
    label: 'Connected',
    className: 'border-emerald-400/35 bg-emerald-950/40 text-emerald-200',
  },
  starting: {
    label: 'Starting',
    className: 'border-sky-400/35 bg-sky-950/40 text-sky-200',
  },
  generating: {
    label: 'Generating speech',
    className: 'border-blue-400/35 bg-blue-950/40 text-blue-200',
  },
  disconnected: {
    label: 'Disconnected',
    className: 'border-slate-500/30 bg-slate-900/60 text-slate-300',
  },
  error: {
    label: 'Error',
    className: 'border-red-400/35 bg-red-950/40 text-red-200',
  },
};

export function VoiceSettingsTab({
  settings,
  onUpdateSettings,
  kokoroStatus,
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
  onOpenSecrets,
}: VoiceSettingsTabProps) {
  const kokoro = settings.voice.kokoro;
  const eleven = settings.voice.elevenlabs ?? DEFAULT_ELEVENLABS_SETTINGS;
  const dualTts = settings.voice.dualTts ?? DEFAULT_DUAL_TTS_SETTINGS;
  const [voices, setVoices] = useState<KokoroVoiceEntry[]>(VERIFIED_KOKORO_VOICES);
  const [elevenVoices, setElevenVoices] = useState<ElevenLabsVoiceEntry[]>(VERIFIED_ELEVENLABS_VOICES);
  const [elevenVoicesSource, setElevenVoicesSource] = useState<'api' | 'verified_catalog'>('verified_catalog');
  const [elevenFeedback, setElevenFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [devices, setDevices] = useState<AudioInputDeviceInfo[]>([]);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [bridgeUrl, setBridgeUrl] = useState(bridgeConfig?.serviceUrl || 'http://127.0.0.1:8880');
  const [bridgeToken, setBridgeToken] = useState('');
  const [bridgeFeedback, setBridgeFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (bridgeConfig?.serviceUrl) {
      setBridgeUrl(bridgeConfig.serviceUrl);
    }
  }, [bridgeConfig?.serviceUrl]);

  const refreshDevices = useCallback(async () => {
    const list = await listAudioInputDevices();
    setDevices(list);
  }, []);

  useEffect(() => {
    void refreshDevices();
  }, [refreshDevices]);

  useEffect(() => {
    let active = true;
    void fetch('/api/voice/voices')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { voices?: KokoroVoiceEntry[] } | null) => {
        if (active && data?.voices && data.voices.length > 0) {
          setVoices(data.voices);
        }
      })
      .catch(() => {
        // Keep verified built-in catalog
      });
    return () => {
      active = false;
    };
  }, [kokoroStatus?.reachable]);

  useEffect(() => {
    let active = true;
    void fetch('/api/voice/elevenlabs/voices')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { voices?: ElevenLabsVoiceEntry[]; source?: 'api' | 'verified_catalog' } | null) => {
        if (active && data?.voices && data.voices.length > 0) {
          setElevenVoices(data.voices);
          if (data.source) setElevenVoicesSource(data.source);
        }
      })
      .catch(() => {
        // Keep verified catalog
      });
    return () => {
      active = false;
    };
  }, [elevenLabsStatus?.configured, elevenLabsStatus?.status]);

  const englishVoices = voices.filter((v) => v.langCode === 'b' || v.langCode === 'a');
  const hindiVoices = voices.filter((v) => v.langCode === 'h');
  const connectionState: KokoroConnectionState =
    kokoroStatus?.connectionState ??
    (kokoroStatus?.generating
      ? 'generating'
      : kokoroStatus?.status === 'downloading' || kokoroStatus?.status === 'loading'
        ? 'starting'
        : kokoroStatus?.status === 'ready' || kokoroStatus?.reachable
          ? 'connected'
          : kokoroStatus?.status === 'error'
            ? 'error'
            : 'disconnected');
  const badge = CONNECTION_BADGE[connectionState];

  const handleAction = async (name: string, fn: () => Promise<void>) => {
    setBusyAction(name);
    setFeedback(null);
    try {
      await fn();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Action failed.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handlePreview = async () => {
    setBusyAction('preview');
    setFeedback(null);
    const res = await onPreviewVoice(kokoro.voiceId);
    setBusyAction(null);
    if (res.ok) {
      setFeedback({ type: 'ok', text: `Playing local preview with ${kokoro.voiceName}.` });
    } else {
      setFeedback({
        type: 'err',
        text: res.error || 'Unable to synthesize preview audio.',
      });
    }
  };

  const handleSaveBridge = async () => {
    if (!onSaveBridgeConfig) return;
    setBusyAction('bridge_save');
    setBridgeFeedback(null);
    const res = await onSaveBridgeConfig({
      serviceUrl: bridgeUrl.trim(),
      authToken: bridgeToken.trim() || undefined,
    });
    setBusyAction(null);
    if (res.ok) {
      setBridgeToken('');
      setBridgeFeedback({
        type: 'ok',
        text: 'Companion bridge saved on the server. Status refreshed.',
      });
    } else {
      setBridgeFeedback({
        type: 'err',
        text: res.error || 'Failed to save companion bridge URL.',
      });
    }
  };

  const handleResetBridge = async () => {
    if (!onClearBridgeConfig) return;
    setBusyAction('bridge_reset');
    setBridgeFeedback(null);
    const res = await onClearBridgeConfig();
    setBusyAction(null);
    if (res.ok) {
      setBridgeToken('');
      setBridgeUrl('http://127.0.0.1:8880');
      setBridgeFeedback({
        type: 'ok',
        text: 'Reset to local loopback (http://127.0.0.1:8880).',
      });
    } else {
      setBridgeFeedback({
        type: 'err',
        text: res.error || 'Failed to reset bridge.',
      });
    }
  };

  const handlePreviewEleven = async () => {
    if (!onPreviewElevenLabs) return;
    setBusyAction('preview_eleven');
    setElevenFeedback(null);
    const res = await onPreviewElevenLabs(eleven.voiceId);
    setBusyAction(null);
    if (res.ok) {
      setElevenFeedback({ type: 'ok', text: `Playing ElevenLabs preview (${eleven.voiceName}).` });
    } else {
      setElevenFeedback({ type: 'err', text: res.error || 'ElevenLabs preview failed.' });
    }
  };

  const elBadgeClass =
    elevenLabsStatus?.status === 'ready'
      ? 'border-emerald-400/35 bg-emerald-950/40 text-emerald-200'
      : elevenLabsStatus?.status === 'quota_exceeded' || elevenLabsStatus?.status === 'unauthorized'
        ? 'border-red-400/35 bg-red-950/40 text-red-200'
        : elevenLabsStatus?.status === 'error'
          ? 'border-amber-400/35 bg-amber-950/40 text-amber-200'
          : 'border-slate-500/30 bg-slate-900/60 text-slate-300';

  const elBadgeLabel =
    elevenLabsStatus?.status === 'ready'
      ? 'Connected'
      : elevenLabsStatus?.status === 'quota_exceeded'
        ? 'Quota exceeded'
        : elevenLabsStatus?.status === 'unauthorized'
          ? 'Invalid key'
          : elevenLabsStatus?.status === 'error'
            ? 'Unreachable'
            : 'Key not set';

  const elQuotaPct =
    elevenLabsStatus?.characterLimit && elevenLabsStatus.characterLimit > 0
      ? Math.min(100, Math.round(((elevenLabsStatus.characterCount ?? 0) / elevenLabsStatus.characterLimit) * 100))
      : null;

  return (
    <div className="space-y-6 max-w-2xl text-xs">
      <div>
        <h3 className="text-base font-semibold text-slate-100">Dual Voice Engine · ElevenLabs &amp; Kokoro-82M</h3>
        <p className="mt-1 text-slate-400 leading-relaxed">
          Choose your primary speech synthesizer (<span className="text-slate-200">ElevenLabs Cloud</span> or{' '}
          <span className="text-slate-200">Kokoro-82M Local</span>) and an automatic fallback engine.
          Your primary selection is never overwritten silently during a fallback.
        </p>
      </div>

      {/* Dual TTS routing card */}
      <div className="rounded-xl border border-blue-400/25 bg-[#090f1e] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-slate-100 font-medium">
            <Sparkles className="h-4 w-4 text-sky-400" />
            <span>Primary &amp; Automatic Fallback Routing</span>
          </div>
          <span className="rounded-md border border-slate-500/25 bg-[#050811] px-2 py-0.5 font-mono-tabular text-[10.5px] text-slate-200">
            {activeTtsEngine
              ? `Last active: ${activeTtsEngine === 'elevenlabs' ? 'ElevenLabs' : 'Kokoro-82M'}`
              : dualTts.primary === 'elevenlabs'
                ? `Primary: ElevenLabs (${elevenLabsStatus?.status === 'ready' ? 'connected' : elBadgeLabel.toLowerCase()})`
                : `Primary: Kokoro-82M (${connectionState})`}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1.5">
            <span className="text-slate-300">Primary voice engine</span>
            <select
              aria-label="Primary TTS engine"
              value={dualTts.primary}
              onChange={(e) => {
                const nextPrimary = e.target.value as TtsEngineId;
                onUpdateSettings((prev) => {
                  const prevFallback = prev.voice.dualTts?.fallback ?? 'elevenlabs';
                  const nextFallback: TtsFallbackMode =
                    prevFallback === nextPrimary
                      ? nextPrimary === 'elevenlabs'
                        ? 'kokoro'
                        : 'elevenlabs'
                      : prevFallback;
                  return {
                    ...prev,
                    voice: {
                      ...prev.voice,
                      dualTts: {
                        ...(prev.voice.dualTts ?? DEFAULT_DUAL_TTS_SETTINGS),
                        primary: nextPrimary,
                        fallback: nextFallback,
                      },
                    },
                  };
                });
              }}
              className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#050811] px-2.5 text-slate-100 outline-none focus:border-blue-400/50"
            >
              <option value="elevenlabs">ElevenLabs (Cloud · API Key Required)</option>
              <option value="kokoro">Kokoro-82M (Local · Offline-Capable)</option>
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="text-slate-300">Fallback engine</span>
            <select
              aria-label="Fallback TTS engine"
              value={dualTts.fallback}
              onChange={(e) =>
                onUpdateSettings((prev) => ({
                  ...prev,
                  voice: {
                    ...prev.voice,
                    dualTts: {
                      ...(prev.voice.dualTts ?? DEFAULT_DUAL_TTS_SETTINGS),
                      fallback: e.target.value as TtsFallbackMode,
                    },
                  },
                }))
              }
              className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#050811] px-2.5 text-slate-100 outline-none focus:border-blue-400/50"
            >
              {dualTts.primary !== 'kokoro' && (
                <option value="kokoro">Automatic → Kokoro-82M (Local)</option>
              )}
              {dualTts.primary !== 'elevenlabs' && (
                <option value="elevenlabs">Automatic → ElevenLabs (Cloud)</option>
              )}
              <option value="disabled">Disabled (Report errors only)</option>
            </select>
          </label>
        </div>

        {ttsFallbackNotice && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-400/30 bg-amber-950/30 px-3 py-2 text-[11px] text-amber-200">
            <span>{ttsFallbackNotice}</span>
            {onResetTtsBreakers && (
              <button
                type="button"
                onClick={onResetTtsBreakers}
                className="rounded border border-amber-400/35 px-2 py-0.5 text-[10.5px] hover:bg-amber-900/40"
              >
                Retry primary now
              </button>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
          <span>
            Cooldown before retrying a failing primary:{' '}
            <span className="font-mono-tabular text-slate-200">{dualTts.cooldownSec}s</span>
          </span>
          {onResetTtsBreakers && (
            <button
              type="button"
              onClick={onResetTtsBreakers}
              className="inline-flex items-center gap-1 rounded-md border border-slate-500/20 bg-[#050811] px-2 py-1 text-[10.5px] text-slate-300 hover:border-blue-400/40"
            >
              <RefreshCw className="h-3 w-3" />
              Reset engine cooldowns
            </button>
          )}
        </div>
      </div>

      {/* ElevenLabs Cloud TTS section */}
      <div className="rounded-xl border border-slate-500/20 bg-[#090f1e] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cloud className="h-4 w-4 text-violet-400" />
            <span className="text-sm font-medium text-slate-100">ElevenLabs Cloud TTS</span>
          </div>
          <span className={`rounded-md border px-2 py-0.5 text-[10.5px] font-medium ${elBadgeClass}`}>
            {elBadgeLabel}
          </span>
        </div>

        <p className="text-[11px] text-slate-400 leading-relaxed">
          {elevenLabsStatus?.message ||
            'Cloud neural speech synthesis requiring internet access and an ElevenLabs API key stored in Settings → Secrets.'}
        </p>

        {elQuotaPct !== null && elevenLabsStatus && (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10.5px] text-slate-400">
              <span>Plan: {elevenLabsStatus.tier || 'Active'}</span>
              <span className="font-mono-tabular text-slate-200">
                {(elevenLabsStatus.characterCount ?? 0).toLocaleString()} /{' '}
                {(elevenLabsStatus.characterLimit ?? 0).toLocaleString()} chars ({elQuotaPct}%)
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full transition-[width] duration-300 ${
                  elQuotaPct >= 95 ? 'bg-red-400' : elQuotaPct >= 80 ? 'bg-amber-400' : 'bg-violet-400'
                }`}
                style={{ width: `${elQuotaPct}%` }}
              />
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1.5">
            <span className="text-slate-300">
              ElevenLabs voice{' '}
              <span className="text-[10px] text-slate-500">
                ({elevenVoicesSource === 'api' ? 'Live account' : 'Preset catalog'})
              </span>
            </span>
            <select
              aria-label="ElevenLabs voice"
              value={eleven.voiceId}
              onChange={(e) => {
                const picked = elevenVoices.find((v) => v.id === e.target.value);
                onUpdateSettings((prev) => ({
                  ...prev,
                  voice: {
                    ...prev.voice,
                    elevenlabs: {
                      ...(prev.voice.elevenlabs ?? DEFAULT_ELEVENLABS_SETTINGS),
                      voiceId: e.target.value,
                      voiceName: picked?.name ?? e.target.value,
                    },
                  },
                }));
              }}
              className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#050811] px-2.5 text-slate-100 outline-none focus:border-blue-400/50"
            >
              {elevenVoices.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} · {v.accent}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="text-slate-300">ElevenLabs model</span>
            <select
              aria-label="ElevenLabs model"
              value={eleven.modelId}
              onChange={(e) =>
                onUpdateSettings((prev) => ({
                  ...prev,
                  voice: {
                    ...prev.voice,
                    elevenlabs: {
                      ...(prev.voice.elevenlabs ?? DEFAULT_ELEVENLABS_SETTINGS),
                      modelId: e.target.value,
                    },
                  },
                }))
              }
              className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#050811] px-2.5 text-slate-100 outline-none focus:border-blue-400/50"
            >
              <option value="eleven_multilingual_v2">Multilingual v2 (Balanced)</option>
              <option value="eleven_flash_v2_5">Flash v2.5 (Low Latency)</option>
              <option value="eleven_turbo_v2_5">Turbo v2.5 (Fast Quality)</option>
            </select>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-slate-400">Stability</span>
              <span className="font-mono-tabular text-slate-200">{eleven.stability.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={eleven.stability}
              onChange={(e) =>
                onUpdateSettings((prev) => ({
                  ...prev,
                  voice: {
                    ...prev.voice,
                    elevenlabs: {
                      ...(prev.voice.elevenlabs ?? DEFAULT_ELEVENLABS_SETTINGS),
                      stability: parseFloat(e.target.value),
                    },
                  },
                }))
              }
              className="vision-slider"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-slate-400">Similarity</span>
              <span className="font-mono-tabular text-slate-200">{eleven.similarityBoost.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={eleven.similarityBoost}
              onChange={(e) =>
                onUpdateSettings((prev) => ({
                  ...prev,
                  voice: {
                    ...prev.voice,
                    elevenlabs: {
                      ...(prev.voice.elevenlabs ?? DEFAULT_ELEVENLABS_SETTINGS),
                      similarityBoost: parseFloat(e.target.value),
                    },
                  },
                }))
              }
              className="vision-slider"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-slate-400">Speed</span>
              <span className="font-mono-tabular text-slate-200">{eleven.speed.toFixed(2)}×</span>
            </div>
            <input
              type="range"
              min={0.7}
              max={1.2}
              step={0.02}
              value={eleven.speed}
              onChange={(e) =>
                onUpdateSettings((prev) => ({
                  ...prev,
                  voice: {
                    ...prev.voice,
                    elevenlabs: {
                      ...(prev.voice.elevenlabs ?? DEFAULT_ELEVENLABS_SETTINGS),
                      speed: parseFloat(e.target.value),
                    },
                  },
                }))
              }
              className="vision-slider"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busyAction === 'preview_eleven' || !onPreviewElevenLabs}
            onClick={() => void handlePreviewEleven()}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-violet-400/35 bg-violet-500/18 px-3 text-xs font-medium text-violet-100 hover:bg-violet-500/28 disabled:opacity-50"
          >
            {busyAction === 'preview_eleven' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
            Preview ElevenLabs
          </button>

          {onRefreshElevenLabsStatus && (
            <button
              type="button"
              disabled={Boolean(busyAction)}
              onClick={() => void handleAction('refresh_el', onRefreshElevenLabsStatus)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-500/25 bg-[#0c1428] px-3 text-xs text-slate-200 hover:border-blue-400/40 disabled:opacity-50"
            >
              <RefreshCw className={`h-3 w-3 ${busyAction === 'refresh_el' ? 'animate-spin' : ''}`} />
              Check Quota
            </button>
          )}

          {onOpenSecrets && (
            <button
              type="button"
              onClick={onOpenSecrets}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-500/25 bg-[#0c1428] px-3 text-xs text-slate-300 hover:text-white"
            >
              Manage API Key
            </button>
          )}

          {elevenFeedback && (
            <span className={elevenFeedback.type === 'ok' ? 'text-emerald-300' : 'text-red-300'}>
              {elevenFeedback.text}
            </span>
          )}
        </div>

        <p className="text-[10.5px] text-slate-500">
          Note: ElevenLabs requires internet access and consumes characters from your ElevenLabs account quota. API keys remain strictly encrypted on the server.
        </p>
      </div>

      {/* Local Kokoro-82M section header */}
      <div className="pt-2 border-t border-slate-500/15">
        <h4 className="text-sm font-semibold text-slate-100">Kokoro-82M · Local Offline Engine</h4>
        <p className="mt-1 text-[11px] text-slate-400 leading-relaxed">
          Runs locally via <span className="font-mono-tabular text-slate-200">hexgrad/Kokoro-82M</span> with no API keys or character quotas. Works as either Primary or automatic local Fallback.
        </p>
      </div>

      {/* Live local engine status */}
      <div className="rounded-xl border border-slate-500/20 bg-[#090f1e] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {connectionState === 'connected' || connectionState === 'generating' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            ) : connectionState === 'error' ? (
              <XCircle className="h-4 w-4 text-red-400" />
            ) : (
              <Cpu className="h-4 w-4 text-blue-400" />
            )}
            <span className="text-sm font-medium text-slate-100">Kokoro-82M Companion Status</span>
          </div>

          <span className={`rounded-md border px-2 py-0.5 text-[10.5px] font-medium ${badge.className}`}>
            {badge.label}
          </span>
        </div>

        <p className="text-[11.5px] text-slate-300 leading-relaxed">
          {kokoroStatus?.message ||
            'Checking Kokoro-82M companion service (loopback http://127.0.0.1:8880)…'}
        </p>

        {(kokoroStatus?.status === 'downloading' || kokoroStatus?.status === 'loading') && (
          <div className="space-y-1">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full bg-blue-400 transition-[width] duration-300"
                style={{ width: `${Math.max(4, Math.min(100, kokoroStatus.progress || 8))}%` }}
              />
            </div>
            <div className="text-[10.5px] font-mono-tabular text-slate-400">
              {Math.round(kokoroStatus.progress || 0)}%
            </div>
          </div>
        )}

        {kokoroStatus?.lastError && (
          <div className="rounded-lg border border-red-500/25 bg-red-950/35 px-3 py-2 text-[11px] text-red-200 break-words">
            {kokoroStatus.lastError}
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
          <div className="rounded-lg border border-slate-500/12 bg-[#050811] px-2.5 py-2">
            <div className="text-slate-500">Device</div>
            <div className="mt-0.5 font-mono-tabular text-slate-200 uppercase">
              {kokoroStatus?.device || '—'}
            </div>
          </div>
          <div className="rounded-lg border border-slate-500/12 bg-[#050811] px-2.5 py-2">
            <div className="text-slate-500">GPU / VRAM</div>
            <div className="mt-0.5 font-mono-tabular text-slate-200 truncate" title={kokoroStatus?.gpuName || ''}>
              {kokoroStatus?.gpuName
                ? `${kokoroStatus.vramMb ? `${kokoroStatus.vramMb} MB` : 'CUDA'}`
                : 'CPU fallback'}
            </div>
          </div>
          <div className="rounded-lg border border-slate-500/12 bg-[#050811] px-2.5 py-2">
            <div className="text-slate-500">Mode / Cache</div>
            <div className="mt-0.5 font-mono-tabular text-slate-200">
              {kokoroStatus?.connectionMode === 'remote_https' ? 'HTTPS' : 'Loopback'}
              {typeof kokoroStatus?.cacheEntries === 'number' ? ` · ${kokoroStatus.cacheEntries}` : ''}
            </div>
          </div>
          <div className="rounded-lg border border-slate-500/12 bg-[#050811] px-2.5 py-2">
            <div className="text-slate-500">Last synth</div>
            <div className="mt-0.5 font-mono-tabular text-slate-200">
              {kokoroStatus?.lastLatencyMs ? `${kokoroStatus.lastLatencyMs} ms` : 'Not measured'}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() => void handleAction('setup', () => onSetupKokoro(kokoro.voiceId))}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50"
          >
            {busyAction === 'setup' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Power className="h-3.5 w-3.5" />
            )}
            {kokoroStatus?.reachable ? 'Load Model' : 'Start / Load Local Service'}
          </button>

          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() => void handleAction('refresh', onRefreshKokoroStatus)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-500/25 bg-[#0c1428] px-3 text-xs text-slate-200 hover:border-blue-400/40 disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${busyAction === 'refresh' ? 'animate-spin' : ''}`} />
            Check Status
          </button>

          <button
            type="button"
            disabled={Boolean(busyAction) || !kokoroStatus?.reachable}
            onClick={() => void handleAction('unload', onUnloadKokoro)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-500/25 bg-[#0c1428] px-3 text-xs text-slate-300 hover:border-red-400/40 hover:text-red-200 disabled:opacity-40"
          >
            <Trash2 className="h-3 w-3" />
            Unload VRAM
          </button>
        </div>
      </div>

      {/* Secure Remote HTTPS Companion Bridge (for Google AI Studio preview -> Windows 11) */}
      <div className="rounded-xl border border-slate-500/20 bg-[#090f1e] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-slate-100 font-medium">
            <Link2 className="h-4 w-4 text-sky-400" />
            Windows 11 Companion Bridge (Optional HTTPS Tunnel)
          </div>
          {bridgeConfig?.authConfigured && (
            <span className="inline-flex items-center gap-1 text-[10.5px] text-emerald-300">
              <ShieldCheck className="h-3 w-3" />
              Token set ({bridgeConfig.maskedToken})
            </span>
          )}
        </div>
        <p className="text-[11px] text-slate-400 leading-relaxed">
          Google AI Studio&apos;s cloud preview cannot reach your PC&apos;s <span className="font-mono-tabular text-slate-300">127.0.0.1:8880</span> directly.
          When running VISION locally on Windows 11, leave the default loopback address. To connect this remote preview to your Windows PC, expose your companion via an authenticated HTTPS tunnel (Cloudflare Tunnel or Tailscale Serve) and configure it below. Tokens stay strictly server-side.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1">
            <span className="text-slate-300">Companion URL</span>
            <input
              type="url"
              value={bridgeUrl}
              onChange={(e) => setBridgeUrl(e.target.value)}
              placeholder="https://kokoro.yourdomain.com"
              className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#050811] px-2.5 font-mono-tabular text-[11px] text-slate-100 outline-none focus:border-blue-400/50"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-300">Bearer auth token (server-side)</span>
            <input
              type="password"
              value={bridgeToken}
              onChange={(e) => setBridgeToken(e.target.value)}
              placeholder={bridgeConfig?.authConfigured ? 'Leave blank to keep saved token' : 'Optional for loopback'}
              className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#050811] px-2.5 font-mono-tabular text-[11px] text-slate-100 outline-none focus:border-blue-400/50"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={Boolean(busyAction) || !onSaveBridgeConfig}
            onClick={() => void handleSaveBridge()}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-blue-400/35 bg-blue-500/18 px-3 text-xs font-medium text-blue-100 hover:bg-blue-500/28 disabled:opacity-50"
          >
            {busyAction === 'bridge_save' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Save &amp; Test Bridge
          </button>
          <button
            type="button"
            disabled={Boolean(busyAction) || !onClearBridgeConfig || bridgeConfig?.isDefaultLoopback}
            onClick={() => void handleResetBridge()}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-500/25 bg-[#0c1428] px-3 text-xs text-slate-300 hover:text-white disabled:opacity-40"
          >
            Reset to Loopback
          </button>
          {bridgeFeedback && (
            <span className={bridgeFeedback.type === 'ok' ? 'text-emerald-300' : 'text-red-300'}>
              {bridgeFeedback.text}
            </span>
          )}
        </div>
      </div>

      {/* Microphone, Recognition & Interaction Mode */}
      <div className="rounded-xl border border-slate-500/18 bg-[#090f1e] p-4 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-slate-100 font-medium">
            <Mic className="h-4 w-4 text-sky-400" />
            Microphone &amp; Speech Input
          </div>
          <button
            type="button"
            onClick={() => void refreshDevices()}
            className="inline-flex items-center gap-1 rounded-md border border-slate-500/20 bg-[#050811] px-2 py-1 text-[10.5px] text-slate-300 hover:border-blue-400/40"
          >
            <RefreshCw className="h-3 w-3" />
            Refresh mics
          </button>
        </div>

        <div className="rounded-lg border border-amber-400/25 bg-amber-950/20 px-3 py-2 text-[11px] leading-relaxed text-amber-100/95">
          <span className="font-medium">
            {sttCapability?.statusLabel ?? 'Manual Wake & Text Input (No Offline STT Installed)'}:
          </span>{' '}
          {sttCapability?.explanation ??
            'No offline wake-word/STT runtime is installed in this browser preview. You can opt into the Browser Speech API below (not offline), or use manual Wake + text input with local Kokoro-82M TTS.'}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-500/18 bg-[#050811] px-3 py-2 text-[11px]">
          <span className="text-slate-300">
            Local Offline STT (<span className="font-mono-tabular text-slate-200">faster-whisper</span>)
          </span>
          {localSttStatus?.reachable && localSttStatus?.installed ? (
            <span className="rounded border border-emerald-400/35 bg-emerald-950/40 px-2 py-0.5 text-[10.5px] font-medium text-emerald-200">
              Connected &amp; Installed{localSttStatus.model ? ` (${localSttStatus.model})` : ''}
            </span>
          ) : localSttStatus?.reachable ? (
            <span className="rounded border border-amber-400/35 bg-amber-950/40 px-2 py-0.5 text-[10.5px] font-medium text-amber-200">
              Service Connected · Not Installed
            </span>
          ) : (
            <span className="rounded border border-slate-500/30 bg-slate-900/60 px-2 py-0.5 text-[10.5px] font-medium text-slate-300">
              Disconnected
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="space-y-1.5">
            <span className="text-slate-300">Microphone device</span>
            <select
              value={settings.voice.microphoneId || 'default'}
              onChange={(e) =>
                onUpdateSettings((prev) => ({
                  ...prev,
                  voice: { ...prev.voice, microphoneId: e.target.value },
                }))
              }
              className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#050811] px-2.5 text-slate-100 outline-none focus:border-blue-400/50"
            >
              <option value="default">System default microphone</option>
              {devices.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="text-slate-300">Voice interaction mode</span>
            <select
              value={settings.voice.operatingMode ?? 'always_on_wake'}
              onChange={(e) =>
                onUpdateSettings((prev) => ({
                  ...prev,
                  voice: {
                    ...prev.voice,
                    operatingMode: e.target.value as 'always_on_wake' | 'continuous' | 'push_to_talk',
                  },
                }))
              }
              className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#050811] px-2.5 text-slate-100 outline-none focus:border-blue-400/50"
            >
              <option value="always_on_wake">Wake-word standby (&ldquo;VISION&rdquo;)</option>
              <option value="continuous">Continuous conversation</option>
              <option value="push_to_talk">Push-to-talk (manual mic)</option>
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="text-slate-300">Speech recognition engine</span>
            <select
              value={settings.voice.sttEngine ?? 'manual_only'}
              onChange={(e) =>
                onUpdateSettings((prev) => ({
                  ...prev,
                  voice: {
                    ...prev.voice,
                    sttEngine: e.target.value as VoiceSttEngineMode,
                  },
                }))
              }
              className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#050811] px-2.5 text-slate-100 outline-none focus:border-blue-400/50"
            >
              <option value="manual_only">Manual Wake &amp; Text Only (Offline-Safe)</option>
              <option value="browser_opt_in">Browser Speech API (Opt-In · NOT Offline)</option>
            </select>
            <span className="block text-[10.5px] text-slate-500">
              Never silently enabled. Browser Speech API may route mic audio via your browser vendor.
            </span>
          </label>

          <label className="space-y-1.5">
            <span className="text-slate-300">Recognition language</span>
            <select
              value={settings.voice.recognitionLanguage ?? 'en-IN'}
              onChange={(e) =>
                onUpdateSettings((prev) => ({
                  ...prev,
                  voice: {
                    ...prev.voice,
                    recognitionLanguage: e.target.value as VoiceRecognitionLanguage,
                  },
                }))
              }
              className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#050811] px-2.5 text-slate-100 outline-none focus:border-blue-400/50"
            >
              <option value="en-IN">English (India · en-IN)</option>
              <option value="en-GB">English (UK · en-GB)</option>
              <option value="en-US">English (US · en-US)</option>
              <option value="hi-IN">Hindi (hi-IN)</option>
            </select>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-slate-300">Microphone sensitivity (VAD)</span>
              <span className="font-mono-tabular text-slate-400">
                {Math.round((settings.voice.sensitivity ?? 0.65) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.1}
              max={1}
              step={0.05}
              value={settings.voice.sensitivity ?? 0.65}
              onChange={(e) =>
                onUpdateSettings((prev) => ({
                  ...prev,
                  voice: { ...prev.voice, sensitivity: parseFloat(e.target.value) },
                }))
              }
              className="vision-slider"
            />
          </div>

          <label className="flex items-center justify-between rounded-lg border border-slate-500/15 bg-[#050811] px-3 py-2.5">
            <span className="text-slate-200">Interrupt VISION on loud sustained speech (noise-gated; “stop” always works)</span>
            <input
              type="checkbox"
              checked={settings.voice.interruptOnSpeech}
              onChange={(e) =>
                onUpdateSettings((prev) => ({
                  ...prev,
                  voice: { ...prev.voice, interruptOnSpeech: e.target.checked },
                }))
              }
              className="h-4 w-4 accent-blue-500"
            />
          </label>
        </div>
      </div>

      {/* Voice selection */}
      <div className="rounded-xl border border-slate-500/18 bg-[#090f1e] p-4 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="space-y-1.5">
            <span className="text-slate-300">Primary English voice</span>
            <select
              value={kokoro.voiceId}
              onChange={(e) => {
                const picked = voices.find((v) => v.id === e.target.value);
                onUpdateSettings((prev) => ({
                  ...prev,
                  voice: {
                    ...prev.voice,
                    kokoro: {
                      ...prev.voice.kokoro,
                      voiceId: e.target.value,
                      voiceName: picked?.name ?? e.target.value,
                    },
                  },
                }));
              }}
              className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#050811] px-2.5 text-slate-100 outline-none focus:border-blue-400/50"
            >
              {englishVoices.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} · {v.qualityGrade}
                </option>
              ))}
            </select>
            <span className="block text-[10.5px] text-slate-500">
              {voices.find((v) => v.id === kokoro.voiceId)?.description}
            </span>
          </label>

          <label className="space-y-1.5">
            <span className="text-slate-300">Hindi voice (Devanagari script only)</span>
            <select
              value={kokoro.hindiVoiceId}
              onChange={(e) =>
                onUpdateSettings((prev) => ({
                  ...prev,
                  voice: {
                    ...prev.voice,
                    kokoro: {
                      ...prev.voice.kokoro,
                      hindiVoiceId: e.target.value,
                    },
                  },
                }))
              }
              className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#050811] px-2.5 text-slate-100 outline-none focus:border-blue-400/50"
            >
              {hindiVoices.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
            <span className="block text-[10.5px] text-slate-500">
              Used only when the reply contains Devanagari script (requires espeak-ng hi).
            </span>
          </label>
        </div>

        <p className="rounded-lg border border-slate-500/15 bg-[#050811] px-3 py-2 text-[10.5px] leading-relaxed text-slate-400">
          Voice honesty note: <span className="font-mono-tabular text-slate-300">bm_george</span> (British Male) is the closest mature, calm, warm Kokoro-82M voice. Kokoro-82M does not ship a dedicated Indian English voice, and Hindi requires <span className="font-mono-tabular text-slate-300">espeak-ng</span> with Hindi language data.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-slate-300">Speaking pace</span>
              <span className="font-mono-tabular text-slate-400">{kokoro.speed.toFixed(2)}×</span>
            </div>
            <input
              type="range"
              min={0.75}
              max={1.25}
              step={0.02}
              value={kokoro.speed}
              onChange={(e) =>
                onUpdateSettings((prev) => ({
                  ...prev,
                  voice: {
                    ...prev.voice,
                    kokoro: { ...prev.voice.kokoro, speed: parseFloat(e.target.value) },
                  },
                }))
              }
              className="vision-slider"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-slate-300">Output volume</span>
              <span className="font-mono-tabular text-slate-400">
                {Math.round((settings.voice.outputVolume ?? 1) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.voice.outputVolume ?? 1}
              onChange={(e) =>
                onUpdateSettings((prev) => ({
                  ...prev,
                  voice: { ...prev.voice, outputVolume: parseFloat(e.target.value) },
                }))
              }
              className="vision-slider"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
          <label className="flex items-center justify-between rounded-lg border border-slate-500/15 bg-[#050811] px-3 py-2">
            <span className="text-slate-200">Auto-speak VISION replies</span>
            <input
              type="checkbox"
              checked={settings.voice.autoSpeak}
              onChange={(e) =>
                onUpdateSettings((prev) => ({
                  ...prev,
                  voice: { ...prev.voice, autoSpeak: e.target.checked },
                }))
              }
              className="h-4 w-4 accent-blue-500"
            />
          </label>

          <label className="flex items-center justify-between rounded-lg border border-slate-500/15 bg-[#050811] px-3 py-2">
            <span className="text-slate-200">Auto-switch to Hindi voice on Devanagari</span>
            <input
              type="checkbox"
              checked={kokoro.autoDetectScript}
              onChange={(e) =>
                onUpdateSettings((prev) => ({
                  ...prev,
                  voice: {
                    ...prev.voice,
                    kokoro: { ...prev.voice.kokoro, autoDetectScript: e.target.checked },
                  },
                }))
              }
              className="h-4 w-4 accent-blue-500"
            />
          </label>

          <label className="flex items-center justify-between rounded-lg border border-slate-500/15 bg-[#050811] px-3 py-2">
            <span className="text-slate-200">Mute speaker output</span>
            <input
              type="checkbox"
              checked={settings.voice.muted}
              onChange={(e) =>
                onUpdateSettings((prev) => ({
                  ...prev,
                  voice: { ...prev.voice, muted: e.target.checked },
                }))
              }
              className="h-4 w-4 accent-blue-500"
            />
          </label>

          <label className="flex items-center justify-between rounded-lg border border-slate-500/15 bg-[#050811] px-3 py-2">
            <span className="text-slate-200">Reactive sphere audio waves</span>
            <input
              type="checkbox"
              checked={settings.voice.audioAnimation.speakerReactive}
              onChange={(e) =>
                onUpdateSettings((prev) => ({
                  ...prev,
                  voice: {
                    ...prev.voice,
                    audioAnimation: {
                      ...prev.voice.audioAnimation,
                      speakerReactive: e.target.checked,
                    },
                  },
                }))
              }
              className="h-4 w-4 accent-blue-500"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            disabled={busyAction === 'preview'}
            onClick={() => void handlePreview()}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-blue-400/35 bg-blue-500/16 px-3 text-xs font-medium text-blue-100 hover:bg-blue-500/25 disabled:opacity-50"
          >
            {busyAction === 'preview' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
            Preview Local Voice
          </button>

          <button
            type="button"
            onClick={onStopPreview}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-500/25 bg-[#0c1428] px-3 text-xs text-slate-300 hover:text-white"
          >
            <Square className="h-3 w-3" />
            Stop
          </button>

          {feedback && (
            <span className={feedback.type === 'ok' ? 'text-emerald-300' : 'text-red-300'}>
              {feedback.text}
            </span>
          )}
        </div>
      </div>

      {/* Windows 11 local setup guide */}
      <div className="rounded-xl border border-slate-500/15 bg-[#060b16] p-4 space-y-2.5">
        <div className="flex items-center gap-2 text-slate-200 font-medium">
          <Terminal className="h-4 w-4 text-sky-400" />
          Windows 11 One-Time Setup (Offline-Capable)
        </div>
        <p className="text-[11px] text-slate-400 leading-relaxed">
          Install Python 3.10–3.12 and <span className="font-mono-tabular text-slate-200">espeak-ng</span>,
          then run these scripts once to cache <span className="font-mono-tabular text-slate-200">Kokoro-82M</span>{' '}
          locally (CUDA GPU accelerated when NVIDIA drivers are present, automatic CPU fallback otherwise):
        </p>
        <div className="rounded-lg border border-slate-500/15 bg-[#03060d] p-3 font-mono-tabular text-[11px] text-sky-200 space-y-1">
          <div>.\kokoro_service\setup_windows.ps1</div>
          <div>.\kokoro_service\start_kokoro.ps1</div>
        </div>
        <div className="flex items-center gap-1.5 text-[10.5px] text-slate-500">
          <HardDrive className="h-3.5 w-3.5 shrink-0" />
          <span>
            Cache directory: {kokoroStatus?.cacheDir || 'Default Hugging Face cache (~/.cache/huggingface)'}
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-[10.5px] text-slate-500">
          <Volume2 className="h-3.5 w-3.5 shrink-0" />
          <span>
            Active endpoint: {kokoroStatus?.serviceUrl || 'http://127.0.0.1:8880'}.
          </span>
        </div>
      </div>
    </div>
  );
}
