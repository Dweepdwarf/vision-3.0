import { useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  Captions,
  Mic,
  MicOff,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  CaptionMode,
  CaptionPosition,
  CaptionSize,
  VisionSettings,
  VoiceSessionState,
} from '../../types/vision';
import { ELEVENLABS_MODELS } from '../../utils/defaults';
import { listAudioInputDevices, VisionAudioEngine } from '../../engine/AudioEngine';
import { VoiceCatalogueTab } from './VoiceCatalogueTab';

import type { VoiceLatencySnapshot, VoicePrivacyStatus } from '../../engine/voice';

interface VoiceSettingsTabProps {
  settings: VisionSettings;
  onUpdateSettings: (updater: (prev: VisionSettings) => VisionSettings) => void;
  onTestVoice: (text: string) => Promise<{ ok: boolean; error?: string }>;
  onStopSpeaking: () => void;
  voiceSessionState: VoiceSessionState;
  voicePrivacyStatus?: VoicePrivacyStatus;
  voiceLatency?: VoiceLatencySnapshot;
  audioEngine: VisionAudioEngine | null;
}

type VoiceSubTab = 'catalogue' | 'activation' | 'speech' | 'captions';

export function VoiceSettingsTab({
  settings,
  onUpdateSettings,
  onTestVoice,
  onStopSpeaking,
  voiceSessionState,
  voicePrivacyStatus,
  voiceLatency,
  audioEngine,
}: VoiceSettingsTabProps) {
  const [subTab, setSubTab] = useState<VoiceSubTab>('catalogue');
  const [microphones, setMicrophones] = useState<Array<{ id: string; label: string }>>([]);
  const [voiceMsg, setVoiceMsg] = useState<string | null>(null);
  const [testingMic, setTestingMic] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [micPeak, setMicPeak] = useState(0);
  const [micVad, setMicVad] = useState(false);
  const [micStatus, setMicStatus] = useState<string | null>(null);
  const meterTimerRef = useRef<number>(0);
  const localTestEngineRef = useRef<VisionAudioEngine | null>(null);

  const loadDevices = () => {
    listAudioInputDevices().then(setMicrophones);
  };

  useEffect(() => {
    loadDevices();
    const onChange = () => loadDevices();
    navigator.mediaDevices?.addEventListener?.('devicechange', onChange);
    return () => {
      navigator.mediaDevices?.removeEventListener?.('devicechange', onChange);
      window.clearInterval(meterTimerRef.current);
      if (localTestEngineRef.current) {
        localTestEngineRef.current.stopMicrophone();
        localTestEngineRef.current.dispose();
        localTestEngineRef.current = null;
      }
    };
  }, []);

  const stopMicTest = () => {
    window.clearInterval(meterTimerRef.current);
    meterTimerRef.current = 0;
    if (localTestEngineRef.current) {
      localTestEngineRef.current.stopMicrophone();
      localTestEngineRef.current.dispose();
      localTestEngineRef.current = null;
    }
    setTestingMic(false);
    setMicLevel(0);
    setMicPeak(0);
    setMicVad(false);
  };

  const toggleMicTest = async () => {
    if (testingMic) {
      stopMicTest();
      setMicStatus('Microphone test stopped.');
      return;
    }

    const engine = audioEngine ?? new VisionAudioEngine();
    const createdLocal = !audioEngine;
    if (createdLocal) localTestEngineRef.current = engine;

    const res = await engine.startMicrophone({
      deviceId: settings.voice.microphoneId,
      echoCancellation: settings.voice.echoCancellation,
      noiseSuppression: settings.voice.noiseSuppression,
      autoGainControl: settings.voice.autoGainControl,
      sensitivity: settings.voice.sensitivity,
    });
    if (!res.ok) {
      setMicStatus(res.error ?? 'Could not access microphone.');
      if (createdLocal) {
        engine.dispose();
        localTestEngineRef.current = null;
      }
      return;
    }

    setTestingMic(true);
    setMicStatus(
      res.usingWorklet
        ? 'Live input meter active (AudioWorklet + FFT).'
        : 'Live input meter active (AnalyserNode FFT fallback).',
    );
    loadDevices();

    window.clearInterval(meterTimerRef.current);
    meterTimerRef.current = window.setInterval(() => {
      const f = engine.sampleMetrics('mic');
      setMicLevel(f.rms);
      setMicPeak(f.peak);
      setMicVad(f.voiceActive);
    }, 65);
  };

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
          {step >= 100 ? Math.round(value) : value.toFixed(step < 0.1 ? 2 : 1)}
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

  const toggleRow = (label: string, desc: string, checked: boolean, onChange: (v: boolean) => void) => (
    <label className="flex items-start justify-between gap-3 rounded-lg border border-slate-500/14 bg-[#060b16] px-3 py-2.5 text-xs cursor-pointer">
      <div className="min-w-0">
        <div className="font-medium text-slate-200">{label}</div>
        <div className="mt-0.5 text-[10.5px] leading-snug text-slate-500">{desc}</div>
      </div>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-4 w-4 shrink-0 accent-blue-500"
      />
    </label>
  );

  const v = settings.voice;
  const anim = v.audioAnimation;
  const cap = v.captions;
  const rel = v.reliability;
  const modelSupportsStyle = !/flash|monolingual/i.test(v.elevenLabs.modelId);

  const tabs: Array<{ id: VoiceSubTab; label: string; icon: typeof Mic }> = [
    { id: 'catalogue', label: 'Voice Catalogue', icon: AudioLines },
    { id: 'activation', label: 'Activation & Mic', icon: Mic },
    { id: 'speech', label: 'Speech & Sphere', icon: Volume2 },
    { id: 'captions', label: 'Captions & Reliability', icon: Captions },
  ];

  return (
    <div className="space-y-5 max-w-2xl">
      <div>
        <h3 className="text-base font-semibold text-slate-100">Voice Intelligence &amp; Audio Engine</h3>
        <p className="mt-1 text-xs text-slate-400">
          Browse real ElevenLabs voices, tune wake-word activation and speech controls, and configure floating live captions and reliability.
        </p>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-500/15 pb-3">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors ${
                active
                  ? 'border-blue-400/45 bg-blue-500/18 text-blue-100'
                  : 'border-slate-500/18 bg-[#080e1c] text-slate-400 hover:text-slate-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {subTab === 'catalogue' && (
        <VoiceCatalogueTab
          settings={settings}
          onUpdateSettings={onUpdateSettings}
          audioEngine={audioEngine}
        />
      )}

      {subTab === 'activation' && (
        <div className="space-y-5">
          {/* Wake word & activation */}
          <section className="space-y-3.5 rounded-xl border border-slate-500/15 bg-[#0a1020] p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-100">
                <Sparkles className="h-3.5 w-3.5 text-blue-400" />
                Voice Activation &amp; Wake Word
              </div>
              <span className="inline-flex items-center gap-1 rounded border border-emerald-500/25 bg-emerald-950/35 px-2 py-0.5 text-[10px] text-emerald-300">
                <ShieldCheck className="h-3 w-3" />
                Local phrase matching
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {toggleRow(
                'Enable wake-word listening',
                'Phrase matching runs locally, but browser speech recognition may process microphone audio through browser/vendor services. Offline-only capture is not guaranteed.',
                v.wakeWordEnabled,
                (checked) =>
                  onUpdateSettings((p) => ({
                    ...p,
                    voice: { ...p.voice, wakeWordEnabled: checked },
                  })),
              )}
              {toggleRow(
                'Auto-listen after response',
                'Smoothly re-enter listening mode after VISION finishes speaking.',
                v.autoListenAfterResponse,
                (checked) =>
                  onUpdateSettings((p) => ({
                    ...p,
                    voice: { ...p.voice, autoListenAfterResponse: checked },
                  })),
              )}
              {toggleRow(
                'Wake acknowledgement chime',
                'Play a brief subtle earcon when the wake phrase activates listening.',
                v.voiceAcknowledgement,
                (checked) =>
                  onUpdateSettings((p) => ({
                    ...p,
                    voice: { ...p.voice, voiceAcknowledgement: checked },
                  })),
              )}
              {toggleRow(
                'Continuous conversation',
                'Keep listening turn-by-turn without pressing the mic until you say standby or sleep.',
                (v.operatingMode ?? (v.wakeWordEnabled ? 'always_on_wake' : v.mode)) === 'continuous' || v.mode === 'continuous',
                (checked) =>
                  onUpdateSettings((p) => ({
                    ...p,
                    voice: {
                      ...p.voice,
                      mode: checked ? 'continuous' : 'push_to_talk',
                      operatingMode: checked ? 'continuous' : (p.voice.wakeWordEnabled ? 'always_on_wake' : 'push_to_talk'),
                    },
                  })),
              )}
              {toggleRow(
                'Mute microphone',
                'Immediately disable all voice capture and wake-word monitoring.',
                v.muted,
                (checked) =>
                  onUpdateSettings((p) => ({
                    ...p,
                    voice: { ...p.voice, muted: checked },
                  })),
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <label className="space-y-1.5 text-xs">
                <span className="text-slate-300">Wake phrase</span>
                <input
                  type="text"
                  value={v.wakePhrase}
                  onChange={(e) =>
                    onUpdateSettings((p) => ({
                      ...p,
                      voice: { ...p.voice, wakePhrase: e.target.value || 'VISION' },
                    }))
                  }
                  placeholder="VISION"
                  className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#050811] px-3 text-xs text-slate-100 outline-none focus:border-blue-400/50"
                />
              </label>

              <label className="space-y-1.5 text-xs">
                <span className="text-slate-300">Operating mode</span>
                <select
                  value={v.operatingMode ?? (v.wakeWordEnabled ? 'always_on_wake' : v.mode)}
                  onChange={(e) => {
                    const next = e.target.value as 'always_on_wake' | 'continuous' | 'push_to_talk';
                    onUpdateSettings((p) => ({
                      ...p,
                      voice: {
                        ...p.voice,
                        operatingMode: next,
                        mode: next === 'push_to_talk' ? 'push_to_talk' : 'continuous',
                        wakeWordEnabled: next === 'always_on_wake',
                      },
                    }));
                  }}
                  className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#050811] px-3 text-xs text-slate-100 outline-none"
                >
                  <option value="always_on_wake">Always-on wake word (local standby)</option>
                  <option value="continuous">Continuous conversation</option>
                  <option value="push_to_talk">Push-to-talk</option>
                </select>
              </label>

              <label className="space-y-1.5 text-xs">
                <span className="text-slate-300">Instant local acknowledgement phrase</span>
                <input
                  type="text"
                  value={v.ackPhrase ?? 'Yes?'}
                  onChange={(e) =>
                    onUpdateSettings((p) => ({
                      ...p,
                      voice: { ...p.voice, ackPhrase: e.target.value || 'Yes?' },
                    }))
                  }
                  placeholder="Yes?"
                  className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#050811] px-3 text-xs text-slate-100 outline-none focus:border-blue-400/50"
                />
              </label>
            </div>

            {toggleRow(
              'Instant local acknowledgement (zero cloud call)',
              'Immediately respond locally with your acknowledgement phrase upon wake-word detection.',
              v.localAckEnabled ?? true,
              (checked) =>
                onUpdateSettings((p) => ({
                  ...p,
                  voice: { ...p.voice, localAckEnabled: checked },
                })),
            )}

            {sliderRow(
              'Inactivity timeout before returning to standby',
              v.inactivityTimeoutSec ?? 30,
              10,
              180,
              5,
              (val) =>
                onUpdateSettings((p) => ({
                  ...p,
                  voice: { ...p.voice, inactivityTimeoutSec: Math.round(val) },
                })),
              ' s',
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 rounded-lg border border-slate-500/14 bg-[#050811] p-3 text-[11px]">
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 font-medium text-emerald-300">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Privacy &amp; Standby Status
                </div>
                <p className="text-slate-400 leading-snug">
                  {voicePrivacyStatus?.detail ??
                    'Local wake-word matching only. Zero audio uploaded to cloud AI during standby.'}
                </p>
                <div className="text-[10.5px] text-slate-500 font-mono-tabular">
                  Cloud standby bytes: {voicePrivacyStatus?.cloudAudioBytesDuringStandby ?? 0} B · Raw recordings: None
                </div>
              </div>
              <div className="space-y-1">
                <div className="font-medium text-sky-300">Measured Latency (Hardware)</div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 font-mono-tabular text-[10.5px] text-slate-400">
                  <span>Wake → Ack:</span>
                  <span className="text-right text-slate-200">
                    {voiceLatency?.wakeAckLatencyMs != null ? `${voiceLatency.wakeAckLatencyMs} ms` : '—'}
                  </span>
                  <span>Prompt → Token:</span>
                  <span className="text-right text-slate-200">
                    {voiceLatency?.firstTokenLatencyMs != null ? `${voiceLatency.firstTokenLatencyMs} ms` : '—'}
                  </span>
                  <span>Prompt → Audio:</span>
                  <span className="text-right text-slate-200">
                    {voiceLatency?.firstAudioLatencyMs != null ? `${voiceLatency.firstAudioLatencyMs} ms` : '—'}
                  </span>
                  <span>Barge-in Stop:</span>
                  <span className="text-right text-slate-200">
                    {voiceLatency?.interruptionLatencyMs != null ? `${voiceLatency.interruptionLatencyMs} ms` : '—'}
                  </span>
                </div>
              </div>
            </div>

            {sliderRow(
              'Silence timeout before auto-stop',
              v.silenceTimeoutMs,
              800,
              6000,
              100,
              (val) =>
                onUpdateSettings((p) => ({
                  ...p,
                  voice: { ...p.voice, silenceTimeoutMs: Math.round(val) },
                })),
              ' ms',
            )}
          </section>

          {/* Microphone & Input Processing */}
          <section className="space-y-3.5 rounded-xl border border-slate-500/15 bg-[#0a1020] p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-100">
                <Mic className="h-3.5 w-3.5 text-sky-400" />
                Microphone &amp; Sound Detection
              </div>
              <button
                type="button"
                onClick={loadDevices}
                className="inline-flex items-center gap-1 rounded-md border border-slate-500/20 px-2 py-1 text-[10.5px] text-slate-300 hover:text-white"
              >
                <RefreshCw className="h-3 w-3" />
                Refresh
              </button>
            </div>

            <label className="block space-y-1.5 text-xs">
              <span className="text-slate-300">Audio input device</span>
              <select
                value={v.microphoneId}
                onChange={(e) =>
                  onUpdateSettings((p) => ({
                    ...p,
                    voice: { ...p.voice, microphoneId: e.target.value },
                  }))
                }
                className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#050811] px-3 text-xs text-slate-100 outline-none"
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

            {sliderRow(
              'Input sensitivity (VAD threshold)',
              v.sensitivity,
              0.1,
              1.0,
              0.02,
              (val) =>
                onUpdateSettings((p) => ({
                  ...p,
                  voice: { ...p.voice, sensitivity: val },
                })),
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {toggleRow(
                'Echo cancellation',
                'Prevents speaker output from triggering the mic.',
                v.echoCancellation,
                (checked) =>
                  onUpdateSettings((p) => ({ ...p, voice: { ...p.voice, echoCancellation: checked } })),
              )}
              {toggleRow(
                'Noise suppression',
                'Filters steady ambient room and fan noise.',
                v.noiseSuppression,
                (checked) =>
                  onUpdateSettings((p) => ({ ...p, voice: { ...p.voice, noiseSuppression: checked } })),
              )}
              {toggleRow(
                'Auto gain control',
                'Balances soft and loud microphone levels.',
                v.autoGainControl,
                (checked) =>
                  onUpdateSettings((p) => ({ ...p, voice: { ...p.voice, autoGainControl: checked } })),
              )}
            </div>

            <div className="rounded-lg border border-slate-500/14 bg-[#050811] p-3 space-y-2">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-2">
                  <span className="text-slate-300">Live microphone level</span>
                  {testingMic && (
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                        micVad
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {micVad ? 'Voice detected' : 'Quiet'}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={toggleMicTest}
                  className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-[11px] font-medium transition-colors ${
                    testingMic
                      ? 'border-red-400/40 bg-red-500/15 text-red-200 hover:bg-red-500/25'
                      : 'border-blue-400/35 bg-blue-500/14 text-blue-200 hover:bg-blue-500/22'
                  }`}
                >
                  {testingMic ? <MicOff className="h-3 w-3" /> : <Mic className="h-3 w-3" />}
                  {testingMic ? 'Stop test' : 'Test mic'}
                </button>
              </div>
              <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-slate-900">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-blue-500 via-sky-400 to-emerald-400 transition-[width] duration-75"
                  style={{ width: `${Math.round(Math.min(100, micLevel * 100))}%` }}
                />
                {micPeak > 0.02 && (
                  <div
                    className="absolute top-0 h-full w-0.5 bg-white/80"
                    style={{ left: `${Math.min(99, Math.round(micPeak * 100))}%` }}
                  />
                )}
              </div>
              {micStatus && <p className="text-[10.5px] text-slate-400">{micStatus}</p>}
            </div>
          </section>
        </div>
      )}

      {subTab === 'speech' && (
        <div className="space-y-5">
          {/* Speech synthesis tuning */}
          <section className="space-y-3.5 rounded-xl border border-slate-500/15 bg-[#0a1020] p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-100">
                <Volume2 className="h-3.5 w-3.5 text-violet-300" />
                Speech Output (ElevenLabs Primary)
              </div>
              <button
                type="button"
                onClick={() => setSubTab('catalogue')}
                className="text-[11px] text-blue-400 hover:text-blue-300"
              >
                Browse catalogue →
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1.5 text-xs">
                <span className="text-slate-300">Language (Speech &amp; Recognition)</span>
                <select
                  value={v.language}
                  onChange={(e) =>
                    onUpdateSettings((p) => ({
                      ...p,
                      voice: { ...p.voice, language: e.target.value as VisionSettings['voice']['language'] },
                    }))
                  }
                  className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#050811] px-3 text-xs text-slate-100 outline-none"
                >
                  <option value="en-US">English (en-US)</option>
                  <option value="hi-IN">Hindi (hi-IN)</option>
                  <option value="en-IN">Hindi-English / Hinglish (en-IN)</option>
                </select>
              </label>

              <label className="space-y-1.5 text-xs">
                <span className="text-slate-300">ElevenLabs model</span>
                <select
                  value={v.elevenLabs.modelId}
                  onChange={(e) =>
                    onUpdateSettings((p) => ({
                      ...p,
                      voice: {
                        ...p.voice,
                        elevenLabs: { ...p.voice.elevenLabs, modelId: e.target.value },
                      },
                    }))
                  }
                  className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#050811] px-3 text-xs text-slate-100 outline-none"
                >
                  {ELEVENLABS_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1.5 text-xs">
                <span className="text-slate-400">Active Voice ID</span>
                <input
                  type="text"
                  value={v.elevenLabs.voiceId}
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
              <div className="flex flex-col justify-end pb-2 text-[11px] text-slate-400">
                Selected voice: <span className="font-medium text-slate-200">{v.elevenLabs.voiceName}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {toggleRow(
                'Auto-speak responses',
                'Automatically speak assistant replies with ElevenLabs.',
                v.autoSpeak,
                (checked) => onUpdateSettings((p) => ({ ...p, voice: { ...p.voice, autoSpeak: checked } })),
              )}
              {toggleRow(
                'Interrupt on speech (barge-in)',
                'Stop speaking immediately when you speak or trigger the mic.',
                v.interruptOnSpeech,
                (checked) =>
                  onUpdateSettings((p) => ({ ...p, voice: { ...p.voice, interruptOnSpeech: checked } })),
              )}
            </div>

            {modelSupportsStyle &&
              toggleRow(
                'Speaker boost',
                'Enhances similarity and vocal presence for the selected ElevenLabs model.',
                v.elevenLabs.speakerBoost,
                (checked) =>
                  onUpdateSettings((p) => ({
                    ...p,
                    voice: { ...p.voice, elevenLabs: { ...p.voice.elevenLabs, speakerBoost: checked } },
                  })),
              )}

            <div className="space-y-3 pt-1">
              {sliderRow('Stability', v.elevenLabs.stability, 0, 1, 0.02, (val) =>
                onUpdateSettings((p) => ({
                  ...p,
                  voice: { ...p.voice, elevenLabs: { ...p.voice.elevenLabs, stability: val } },
                })),
              )}
              {sliderRow('Similarity boost', v.elevenLabs.similarityBoost, 0, 1, 0.02, (val) =>
                onUpdateSettings((p) => ({
                  ...p,
                  voice: { ...p.voice, elevenLabs: { ...p.voice.elevenLabs, similarityBoost: val } },
                })),
              )}
              {modelSupportsStyle ? (
                sliderRow('Style', v.elevenLabs.style, 0, 1, 0.02, (val) =>
                  onUpdateSettings((p) => ({
                    ...p,
                    voice: { ...p.voice, elevenLabs: { ...p.voice.elevenLabs, style: val } },
                  })),
                )
              ) : (
                <div className="rounded-lg border border-slate-500/12 bg-[#060b16] px-3 py-2 text-[11px] text-slate-500">
                  Style and speaker boost are not supported by <span className="font-mono-tabular text-slate-400">{v.elevenLabs.modelId}</span>. Switch to Multilingual v2 or Turbo v2.5 to enable them.
                </div>
              )}
              {sliderRow(
                'Speaking speed',
                v.elevenLabs.speed,
                0.7,
                1.2,
                0.02,
                (val) =>
                  onUpdateSettings((p) => ({
                    ...p,
                    voice: { ...p.voice, elevenLabs: { ...p.voice.elevenLabs, speed: val } },
                  })),
                'x',
              )}
              {sliderRow(
                'Audio volume',
                v.outputVolume ?? 1.0,
                0,
                1.0,
                0.02,
                (val) =>
                  onUpdateSettings((p) => ({
                    ...p,
                    voice: { ...p.voice, outputVolume: val },
                  })),
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={async () => {
                  setVoiceMsg('Streaming ElevenLabs preview...');
                  const res = await onTestVoice('Hello. I am VISION. How can I help you today?');
                  setVoiceMsg(res.ok ? 'Playback started.' : (res.error ?? 'Voice test failed.'));
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-blue-400/30 bg-blue-500/15 px-3 text-xs font-medium text-blue-200 hover:bg-blue-500/25"
              >
                <Volume2 className="h-3.5 w-3.5" />
                Test Active Voice
              </button>
              {voiceSessionState === 'speaking' && (
                <button
                  type="button"
                  onClick={onStopSpeaking}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-400/35 bg-red-500/15 px-3 text-xs font-medium text-red-200 hover:bg-red-500/25"
                >
                  <Square className="h-3 w-3 fill-current" />
                  Stop speaking
                </button>
              )}
              {voiceMsg && <span className="text-[11px] text-slate-400">{voiceMsg}</span>}
            </div>
          </section>

          {/* Audio-Reactive Sphere Animation */}
          <section className="space-y-3.5 rounded-xl border border-slate-500/15 bg-[#0a1020] p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-100">
              {anim.enabled ? (
                <Volume2 className="h-3.5 w-3.5 text-cyan-400" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 text-slate-500" />
              )}
              Audio-Reactive Atomic Animation
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {toggleRow(
                'Audio-reactive sphere',
                'Drive particles & waves from real FFT/RMS audio.',
                anim.enabled,
                (checked) =>
                  onUpdateSettings((p) => ({
                    ...p,
                    voice: {
                      ...p.voice,
                      audioAnimation: { ...p.voice.audioAnimation, enabled: checked },
                    },
                  })),
              )}
              {toggleRow(
                'Mic reactivity',
                'Respond to your voice while listening.',
                anim.micReactive,
                (checked) =>
                  onUpdateSettings((p) => ({
                    ...p,
                    voice: {
                      ...p.voice,
                      audioAnimation: { ...p.voice.audioAnimation, micReactive: checked },
                    },
                  })),
              )}
              {toggleRow(
                'Speaker reactivity',
                'Sync sphere strictly to played TTS audio.',
                anim.speakerReactive,
                (checked) =>
                  onUpdateSettings((p) => ({
                    ...p,
                    voice: {
                      ...p.voice,
                      audioAnimation: { ...p.voice.audioAnimation, speakerReactive: checked },
                    },
                  })),
              )}
            </div>

            <div className="space-y-3 pt-1">
              {sliderRow('Audio reaction sensitivity', anim.sensitivity, 0.3, 2.2, 0.05, (val) =>
                onUpdateSettings((p) => ({
                  ...p,
                  voice: {
                    ...p.voice,
                    audioAnimation: { ...p.voice.audioAnimation, sensitivity: val },
                  },
                })),
              )}
              {sliderRow('Particle reaction intensity', anim.particleIntensity, 0, 2.0, 0.05, (val) =>
                onUpdateSettings((p) => ({
                  ...p,
                  voice: {
                    ...p.voice,
                    audioAnimation: { ...p.voice.audioAnimation, particleIntensity: val },
                  },
                })),
              )}
              {sliderRow('Wave reaction intensity', anim.waveIntensity, 0, 2.0, 0.05, (val) =>
                onUpdateSettings((p) => ({
                  ...p,
                  voice: {
                    ...p.voice,
                    audioAnimation: { ...p.voice.audioAnimation, waveIntensity: val },
                  },
                })),
              )}
              {sliderRow('Frequency-band intensity', anim.frequencyBandIntensity, 0, 2.0, 0.05, (val) =>
                onUpdateSettings((p) => ({
                  ...p,
                  voice: {
                    ...p.voice,
                    audioAnimation: { ...p.voice.audioAnimation, frequencyBandIntensity: val },
                  },
                })),
              )}
              {sliderRow('Idle animation intensity', anim.idleIntensity, 0.2, 1.8, 0.05, (val) =>
                onUpdateSettings((p) => ({
                  ...p,
                  voice: {
                    ...p.voice,
                    audioAnimation: { ...p.voice.audioAnimation, idleIntensity: val },
                  },
                })),
              )}
              {sliderRow(
                'Listening glow intensity',
                settings.particleEngine.listeningGlowIntensity ?? 1.15,
                0.2,
                2.5,
                0.05,
                (val) =>
                  onUpdateSettings((p) => ({
                    ...p,
                    particleEngine: { ...p.particleEngine, listeningGlowIntensity: val },
                  })),
              )}
              {sliderRow(
                'Speaking particle intensity',
                settings.particleEngine.speakingIntensity ?? 1.15,
                0.0,
                2.0,
                0.05,
                (val) =>
                  onUpdateSettings((p) => ({
                    ...p,
                    particleEngine: { ...p.particleEngine, speakingIntensity: val },
                  })),
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
              {toggleRow(
                'Particle ground enabled',
                'Render the GPU-driven perspective particle ground beneath VISION.',
                settings.particleEngine.particleGroundEnabled !== false,
                (checked) =>
                  onUpdateSettings((p) => ({
                    ...p,
                    particleEngine: { ...p.particleEngine, particleGroundEnabled: checked },
                  })),
              )}
              {toggleRow(
                'Particle ground animation',
                'Animate subtle ground waves, listening ripples, and pointer reactivity.',
                settings.particleEngine.particleGroundAnimation !== false,
                (checked) =>
                  onUpdateSettings((p) => ({
                    ...p,
                    particleEngine: { ...p.particleEngine, particleGroundAnimation: checked },
                  })),
              )}
            </div>

            {sliderRow(
              'Particle ground intensity',
              settings.particleEngine.particleGroundIntensity ?? 1.0,
              0.0,
              2.0,
              0.05,
              (val) =>
                onUpdateSettings((p) => ({
                  ...p,
                  particleEngine: { ...p.particleEngine, particleGroundIntensity: val },
                })),
            )}
          </section>
        </div>
      )}

      {subTab === 'captions' && (
        <div className="space-y-5">
          {/* Floating Live Captions */}
          <section className="space-y-3.5 rounded-xl border border-slate-500/15 bg-[#0a1020] p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-100">
              <Captions className="h-3.5 w-3.5 text-sky-400" />
              Compact Live Captions
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {toggleRow(
                'Enable live captions',
                'Show floating translucent subtitles near the sphere instead of opening the full chat view.',
                cap.enabled,
                (checked) =>
                  onUpdateSettings((p) => ({
                    ...p,
                    voice: { ...p.voice, captions: { ...p.voice.captions, enabled: checked } },
                  })),
              )}
              {toggleRow(
                'Sync with audio playback',
                'Highlight spoken words in real time from actual ElevenLabs audio playback progress.',
                cap.syncWithPlayback,
                (checked) =>
                  onUpdateSettings((p) => ({
                    ...p,
                    voice: { ...p.voice, captions: { ...p.voice.captions, syncWithPlayback: checked } },
                  })),
              )}
              {toggleRow(
                'Show user speech',
                'Display your live recognized transcript as you speak.',
                cap.showUserSpeech,
                (checked) =>
                  onUpdateSettings((p) => ({
                    ...p,
                    voice: { ...p.voice, captions: { ...p.voice.captions, showUserSpeech: checked } },
                  })),
              )}
              {toggleRow(
                'Show assistant speech',
                'Display VISION responses in compact floating captions.',
                cap.showAssistantSpeech,
                (checked) =>
                  onUpdateSettings((p) => ({
                    ...p,
                    voice: { ...p.voice, captions: { ...p.voice.captions, showAssistantSpeech: checked } },
                  })),
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <label className="space-y-1.5 text-xs">
                <span className="text-slate-300">Display mode</span>
                <select
                  value={cap.mode}
                  onChange={(e) =>
                    onUpdateSettings((p) => ({
                      ...p,
                      voice: { ...p.voice, captions: { ...p.voice.captions, mode: e.target.value as CaptionMode } },
                    }))
                  }
                  className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#050811] px-3 text-xs text-slate-100 outline-none"
                >
                  <option value="compact">Compact (default)</option>
                  <option value="expanded">Expanded</option>
                  <option value="hidden">Hidden</option>
                </select>
              </label>

              <label className="space-y-1.5 text-xs">
                <span className="text-slate-300">Position</span>
                <select
                  value={cap.position}
                  onChange={(e) =>
                    onUpdateSettings((p) => ({
                      ...p,
                      voice: {
                        ...p.voice,
                        captions: { ...p.voice.captions, position: e.target.value as CaptionPosition },
                      },
                    }))
                  }
                  className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#050811] px-3 text-xs text-slate-100 outline-none"
                >
                  <option value="below_sphere">Below sphere</option>
                  <option value="above_sphere">Above sphere</option>
                  <option value="center_lower">Lower center</option>
                </select>
              </label>

              <label className="space-y-1.5 text-xs">
                <span className="text-slate-300">Text size</span>
                <select
                  value={cap.textSize}
                  onChange={(e) =>
                    onUpdateSettings((p) => ({
                      ...p,
                      voice: {
                        ...p.voice,
                        captions: { ...p.voice.captions, textSize: e.target.value as CaptionSize },
                      },
                    }))
                  }
                  className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#050811] px-3 text-xs text-slate-100 outline-none"
                >
                  <option value="sm">Small</option>
                  <option value="md">Medium</option>
                  <option value="lg">Large</option>
                </select>
              </label>
            </div>

            {sliderRow(
              'Caption duration after speech ends',
              cap.durationMs,
              2000,
              15000,
              500,
              (val) =>
                onUpdateSettings((p) => ({
                  ...p,
                  voice: { ...p.voice, captions: { ...p.voice.captions, durationMs: Math.round(val) } },
                })),
              ' ms',
            )}
          </section>

          {/* Voice Reliability */}
          <section className="space-y-3.5 rounded-xl border border-slate-500/15 bg-[#0a1020] p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-100">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              Speech Reliability &amp; Recovery
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {toggleRow(
                'Safe auto-retry',
                'Retry once automatically on transient network or 5xx errors (never on intentional cancel).',
                rel.autoRetry,
                (checked) =>
                  onUpdateSettings((p) => ({
                    ...p,
                    voice: { ...p.voice, reliability: { ...p.voice.reliability, autoRetry: checked } },
                  })),
              )}
              {toggleRow(
                'Silence detection',
                'Automatically finish listening after speech ends in push-to-talk or continuous mode.',
                rel.silenceDetection,
                (checked) =>
                  onUpdateSettings((p) => ({
                    ...p,
                    voice: { ...p.voice, reliability: { ...p.voice.reliability, silenceDetection: checked } },
                  })),
              )}
              {toggleRow(
                'Session recovery',
                'Recover wake-word listener gracefully after recoverable recognition hiccups.',
                rel.sessionRecovery,
                (checked) =>
                  onUpdateSettings((p) => ({
                    ...p,
                    voice: { ...p.voice, reliability: { ...p.voice.reliability, sessionRecovery: checked } },
                  })),
              )}
            </div>

            {sliderRow(
              'Speech request timeout',
              rel.speechTimeoutMs,
              10000,
              60000,
              1000,
              (val) =>
                onUpdateSettings((p) => ({
                  ...p,
                  voice: {
                    ...p.voice,
                    reliability: { ...p.voice.reliability, speechTimeoutMs: Math.round(val) },
                  },
                })),
              ' ms',
            )}

            {sliderRow(
              'Interruption sensitivity',
              rel.interruptionSensitivity,
              0.1,
              1.0,
              0.05,
              (val) =>
                onUpdateSettings((p) => ({
                  ...p,
                  voice: {
                    ...p.voice,
                    reliability: { ...p.voice.reliability, interruptionSensitivity: val },
                  },
                })),
            )}
          </section>
        </div>
      )}
    </div>
  );
}
