import { useState } from 'react';
import {
  Activity,
  FlaskConical,
  Mic,
  Palette,
  RotateCcw,
  Shapes,
  Volume2,
} from 'lucide-react';
import {
  NAVARASA_DEFINITIONS,
  NAVARASA_IDS,
  createEmptyNavarasaVector,
  type NavarasaId,
  type NavarasaVector,
  type SphereDiagnosticsData,
} from '../../engine/sphere';
import type { MorphShapeId } from '../../engine/morphology/types';

interface SphereDiagnosticsLabProps {
  diagnostics: SphereDiagnosticsData | null;
  onApplyNavarasa: (vector: Partial<NavarasaVector> | null, label: string) => void;
  onApplyHexColor: (hex: string, label?: string) => void;
  onMorphShape: (shape: MorphShapeId, reason?: string) => void;
  onResetOriginal: () => void;
}

const FUSION_PRESETS: Array<{ label: string; vector: Partial<NavarasaVector>; swatch: string }> = [
  { label: 'Raudra (Crimson)', vector: { raudra: 0.95 }, swatch: 'linear-gradient(90deg,#ef4444,#f97316)' },
  { label: 'Śānta (Moonlight)', vector: { shanta: 0.92 }, swatch: 'linear-gradient(90deg,#e2e8f0,#93c5fd)' },
  { label: 'Adbhuta (Wonder)', vector: { adbhuta: 0.92 }, swatch: 'linear-gradient(90deg,#facc15,#06b6d4,#a855f7)' },
  { label: 'Karuṇā (Dove Grey)', vector: { karuna: 0.92 }, swatch: 'linear-gradient(90deg,#94a3b8,#7da8d6,#b4a7d6)' },
  { label: 'Śṛṅgāra (Emerald+Rose)', vector: { shringara: 0.92 }, swatch: 'linear-gradient(90deg,#10b981,#f472b6)' },
  { label: 'Vīra (Gold+Saffron)', vector: { vira: 0.92 }, swatch: 'linear-gradient(90deg,#f59e0b,#ea580c)' },
  { label: 'Hāsya (Pearl+Gold)', vector: { hasya: 0.92 }, swatch: 'linear-gradient(90deg,#f8fafc,#fde68a)' },
  { label: 'Bhayānaka (Indigo)', vector: { bhayanaka: 0.92 }, swatch: 'linear-gradient(90deg,#312e81,#4c1d95,#93c5fd)' },
  { label: 'Bībhatsa (Deep Blue)', vector: { bibhatsa: 0.92 }, swatch: 'linear-gradient(90deg,#1d4ed8,#0e7490,#38bdf8)' },
  {
    label: 'Adbhuta + Vīra + Hāsya',
    vector: { adbhuta: 0.78, vira: 0.65, hasya: 0.56 },
    swatch: 'linear-gradient(90deg,#facc15,#f59e0b,#f8fafc)',
  },
  {
    label: 'Karuṇā + Śānta',
    vector: { karuna: 0.66, shanta: 0.58 },
    swatch: 'linear-gradient(90deg,#94a3b8,#e2e8f0,#93c5fd)',
  },
  {
    label: 'Śṛṅgāra + Hāsya',
    vector: { shringara: 0.68, hasya: 0.58 },
    swatch: 'linear-gradient(90deg,#10b981,#f472b6,#fde68a)',
  },
  {
    label: 'Raudra + Vīra',
    vector: { raudra: 0.72, vira: 0.6 },
    swatch: 'linear-gradient(90deg,#ef4444,#f59e0b)',
  },
];

const MORPH_TESTS: Array<{ id: MorphShapeId; label: string }> = [
  { id: 'atomic_sphere', label: 'Atomic Sphere' },
  { id: 'panda', label: 'Panda' },
  { id: 'butterfly', label: 'Butterfly' },
  { id: 'dragon', label: 'Dragon' },
  { id: 'flower', label: 'Flower' },
  { id: 'galaxy', label: 'Galaxy' },
];

export function SphereDiagnosticsLab({
  diagnostics,
  onApplyNavarasa,
  onApplyHexColor,
  onMorphShape,
  onResetOriginal,
}: SphereDiagnosticsLabProps) {
  const [sliderVec, setSliderVec] = useState<NavarasaVector>(() => {
    const empty = createEmptyNavarasaVector();
    if (diagnostics?.navarasa) return { ...diagnostics.navarasa };
    empty.shanta = 0.4;
    empty.adbhuta = 0.28;
    empty.vira = 0.24;
    return empty;
  });
  const [customHex, setCustomHex] = useState('#ef4444');

  const handleSliderChange = (id: NavarasaId, val: number) => {
    const next = { ...sliderVec, [id]: val };
    setSliderVec(next);
    onApplyNavarasa(next, 'Diagnostics Lab Mix');
  };

  const applyPreset = (preset: (typeof FUSION_PRESETS)[number]) => {
    const next = createEmptyNavarasaVector();
    for (const id of NAVARASA_IDS) {
      next[id] = preset.vector[id] ?? 0;
    }
    setSliderVec(next);
    onApplyNavarasa(next, preset.label);
  };

  const handleReset = () => {
    const empty = createEmptyNavarasaVector();
    empty.shanta = 0.4;
    empty.adbhuta = 0.28;
    empty.vira = 0.24;
    setSliderVec(empty);
    onResetOriginal();
  };

  const vramMb = diagnostics
    ? (diagnostics.estimatedGpuMemoryBytes / (1024 * 1024)).toFixed(1)
    : '0.0';
  const budgetMb = diagnostics
    ? (diagnostics.vramBudgetBytes / (1024 * 1024)).toFixed(0)
    : '512';

  return (
    <div className="space-y-5 text-slate-200">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
        <div className="flex items-center gap-2.5">
          <FlaskConical className="h-4 w-4 text-cyan-400" />
          <div>
            <h3 className="text-sm font-medium text-white">Sphere &amp; Navarasa Diagnostics Lab</h3>
            <p className="text-[11px] text-slate-400">
              Developer testing console — honest GPU metrics, 9-Rasa OKLCH mixing &amp; real audio monitors.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.05] px-3 py-1.5 text-xs text-slate-200 transition hover:bg-white/10"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset Original
        </button>
      </div>

      {/* Honest Telemetry Grid */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-lg border border-white/10 bg-black/30 p-3">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Target Particles</div>
          <div className="mt-1 font-mono text-sm text-white">
            {diagnostics ? diagnostics.configuredTarget.toLocaleString() : '—'}
          </div>
        </div>
        <div className="rounded-lg border border-white/10 bg-black/30 p-3">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Allocated GPU</div>
          <div className="mt-1 font-mono text-sm text-cyan-300">
            {diagnostics ? diagnostics.allocatedParticles.toLocaleString() : '—'}
          </div>
        </div>
        <div className="rounded-lg border border-white/10 bg-black/30 p-3">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Actually Rendered</div>
          <div className="mt-1 font-mono text-sm text-emerald-300">
            {diagnostics ? diagnostics.renderedParticles.toLocaleString() : '—'}
          </div>
        </div>
        <div className="rounded-lg border border-white/10 bg-black/30 p-3">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">FPS / Frame Time</div>
          <div className="mt-1 font-mono text-sm text-white">
            {diagnostics ? `${diagnostics.avgFps} fps · ${diagnostics.frameTimeMs} ms` : '—'}
          </div>
        </div>
        <div className="rounded-lg border border-white/10 bg-black/30 p-3">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">VRAM Used / Cap</div>
          <div className="mt-1 font-mono text-xs text-slate-200">
            {vramMb} / {budgetMb} MB
          </div>
        </div>
        <div className="rounded-lg border border-white/10 bg-black/30 p-3">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Quality Tier</div>
          <div className="mt-1 font-mono text-xs uppercase text-violet-300">
            {diagnostics
              ? `${diagnostics.qualityLevel} (${diagnostics.effectiveQualityTier})`
              : '—'}
          </div>
        </div>
        <div className="rounded-lg border border-white/10 bg-black/30 p-3 sm:col-span-2">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">GPU Backend</div>
          <div className="mt-1 truncate font-mono text-[11px] text-slate-300">
            {diagnostics
              ? `${diagnostics.backend} · ${diagnostics.isSoftwareGl ? 'Software GL Cap' : 'Hardware'} · ${diagnostics.rendererString}`
              : 'Initializing...'}
          </div>
        </div>
      </div>

      {/* Live Colour Alchemy Preview */}
      {diagnostics && (
        <div className="rounded-xl border border-white/10 bg-black/25 p-3.5">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-white">
              <Palette className="h-3.5 w-3.5 text-amber-300" />
              Active OKLCH Fusion: {diagnostics.colourAlchemy.fusionLabel}
            </span>
            <span className="font-mono text-[11px] text-slate-400">
              {diagnostics.motionMode} · {diagnostics.dominantRasa}
            </span>
          </div>
          <div
            className="h-3 w-full rounded-full border border-white/10"
            style={{
              background: `linear-gradient(90deg, ${diagnostics.colourAlchemy.dominantHex} 0%, ${diagnostics.colourAlchemy.secondaryHex} 55%, ${diagnostics.colourAlchemy.accentHex} 100%)`,
            }}
          />
          <div className="mt-2 flex flex-wrap gap-3 font-mono text-[11px] text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full border border-white/20"
                style={{ backgroundColor: diagnostics.colourAlchemy.dominantHex }}
              />
              Primary {diagnostics.colourAlchemy.dominantHex}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full border border-white/20"
                style={{ backgroundColor: diagnostics.colourAlchemy.secondaryHex }}
              />
              Secondary {diagnostics.colourAlchemy.secondaryHex}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full border border-white/20"
                style={{ backgroundColor: diagnostics.colourAlchemy.accentHex }}
              />
              Accent {diagnostics.colourAlchemy.accentHex}
            </span>
          </div>
        </div>
      )}

      {/* Quick Pure & Multi-Rasa Presets */}
      <div className="space-y-2">
        <div className="text-xs font-medium text-slate-300">Pure &amp; Multi-Rasa Fusion Presets</div>
        <div className="flex flex-wrap gap-2">
          {FUSION_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => applyPreset(p)}
              className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[11px] text-slate-200 transition hover:border-white/25 hover:bg-white/10"
            >
              <span
                className="h-2.5 w-4 rounded-sm border border-white/20"
                style={{ background: p.swatch }}
              />
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* 9 Navarasa Sliders */}
      <div className="space-y-2.5 rounded-xl border border-white/10 bg-black/25 p-4">
        <div className="flex items-center justify-between">
          <div className="text-xs font-medium text-white">9 Navarasa Channel Mixers</div>
          <span className="text-[10px] text-slate-400">Simultaneous OKLCH blending</span>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {NAVARASA_IDS.map((id) => {
            const def = NAVARASA_DEFINITIONS[id];
            const val = sliderVec[id] ?? 0;
            return (
              <div key={id} className="rounded-lg border border-white/10 bg-white/[0.02] p-2.5">
                <div className="mb-1 flex items-center justify-between text-[11px]">
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-100">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: def.palette.primary }}
                    />
                    {def.sanskritName}
                  </span>
                  <span className="font-mono text-[10px] text-slate-400">{Math.round(val * 100)}%</span>
                </div>
                <div className="mb-1.5 text-[10px] text-slate-400">{def.englishName}</div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={val}
                  onChange={(e) => handleSliderChange(id, parseFloat(e.target.value))}
                  className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-white/10 accent-cyan-400"
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* Manual Colour Override + Morph Coexistence Tests */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-2.5 rounded-xl border border-white/10 bg-black/25 p-3.5">
          <div className="flex items-center gap-1.5 text-xs font-medium text-white">
            <Palette className="h-3.5 w-3.5 text-pink-300" />
            Manual Particle Colour Test
          </div>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={customHex}
              onChange={(e) => setCustomHex(e.target.value)}
              className="h-8 w-10 cursor-pointer rounded border border-white/20 bg-transparent"
            />
            <input
              type="text"
              value={customHex}
              onChange={(e) => setCustomHex(e.target.value)}
              className="flex-1 rounded-lg border border-white/15 bg-black/40 px-2.5 py-1.5 font-mono text-xs text-white"
            />
            <button
              type="button"
              onClick={() => onApplyHexColor(customHex, `Manual (${customHex})`)}
              className="rounded-lg bg-cyan-500/20 px-3 py-1.5 text-xs font-medium text-cyan-200 transition hover:bg-cyan-500/30"
            >
              Apply
            </button>
          </div>
        </div>

        <div className="space-y-2.5 rounded-xl border border-white/10 bg-black/25 p-3.5">
          <div className="flex items-center gap-1.5 text-xs font-medium text-white">
            <Shapes className="h-3.5 w-3.5 text-emerald-300" />
            Morph + Emotion Coexistence
          </div>
          <div className="flex flex-wrap gap-1.5">
            {MORPH_TESTS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onMorphShape(m.id, `Diagnostics test: ${m.label}`)}
                className={`rounded-md border px-2.5 py-1 text-[11px] transition ${
                  diagnostics?.activeMorphShape === m.id
                    ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-100'
                    : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Live Audio Reactivity Monitor */}
      <div className="rounded-xl border border-white/10 bg-black/25 p-3.5">
        <div className="mb-2 flex items-center justify-between text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-white">
            <Activity className="h-3.5 w-3.5 text-cyan-300" />
            Live Audio-Reactivity Monitor (Real Web Audio)
          </span>
          <div className="flex items-center gap-3 text-[11px] text-slate-300">
            <span className="inline-flex items-center gap-1">
              <Mic className={`h-3 w-3 ${diagnostics?.audio.micActive ? 'text-emerald-400' : 'text-slate-500'}`} />
              Mic {diagnostics?.audio.micActive ? 'ON' : 'OFF'}
            </span>
            <span className="inline-flex items-center gap-1">
              <Volume2 className={`h-3 w-3 ${diagnostics?.audio.outputActive ? 'text-cyan-400' : 'text-slate-500'}`} />
              TTS {diagnostics?.audio.outputActive ? 'ON' : 'OFF'}
            </span>
          </div>
        </div>
        <div className="grid grid-cols-5 gap-2 font-mono text-[10px] text-slate-400">
          {(['rms', 'peak', 'low', 'mid', 'high'] as const).map((k) => {
            const v = diagnostics?.audio[k] ?? 0;
            return (
              <div key={k} className="space-y-1">
                <div className="flex justify-between">
                  <span className="uppercase">{k}</span>
                  <span className="text-slate-200">{Math.round(v * 100)}%</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded bg-white/10">
                  <div
                    className="h-full bg-gradient-to-r from-cyan-400 to-violet-400 transition-all duration-100"
                    style={{ width: `${Math.min(100, Math.round(v * 100))}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
