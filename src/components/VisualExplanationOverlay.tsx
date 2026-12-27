import {
  ChevronLeft,
  ChevronRight,
  Gauge,
  Info,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import type { ProjectedVisualLabel, VisualPlaybackSnapshot } from '../engine/visual/types';

interface VisualExplanationOverlayProps {
  snapshot: VisualPlaybackSnapshot | null;
  labels: ProjectedVisualLabel[];
  showLabels: boolean;
  onTogglePause: () => void;
  onPrevScene: () => void;
  onNextScene: () => void;
  onReplay: () => void;
  onAdjustSpeed: (speed: number) => void;
  onStopRestore: () => void;
}

const SPEED_STEPS = [0.6, 1.0, 1.4, 1.8];

/**
 * Minimal, matte-black visual explanation overlay rendered above the Three.js
 * particle stage (strictly zero backdrop-blur over WebGL). Displays 3D-projected
 * scientific labels and crisp interactive playback controls.
 */
export function VisualExplanationOverlay({
  snapshot,
  labels,
  showLabels,
  onTogglePause,
  onPrevScene,
  onNextScene,
  onReplay,
  onAdjustSpeed,
  onStopRestore,
}: VisualExplanationOverlayProps) {
  if (!snapshot || !snapshot.active) return null;

  const cycleSpeed = () => {
    const idx = SPEED_STEPS.findIndex((s) => Math.abs(s - snapshot.speed) < 0.12);
    const next = SPEED_STEPS[(idx + 1) % SPEED_STEPS.length];
    onAdjustSpeed(next);
  };

  return (
    <div
      data-testid="visual-explanation-overlay"
      data-visual-subject={snapshot.subject}
      data-visual-scene={`${snapshot.sceneIndex + 1}/${snapshot.sceneCount}`}
      data-visual-domain={snapshot.domain}
      className="pointer-events-none absolute inset-0 z-30 overflow-hidden"
    >
      {/* 3D-projected scientific concept labels */}
      {showLabels &&
        labels
          .filter((l) => l.visible && l.opacity > 0.08)
          .map((lbl) => (
            <div
              key={lbl.id}
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 transition-opacity duration-200"
              style={{
                left: `${lbl.x}px`,
                top: `${lbl.y}px`,
                opacity: Math.max(0, Math.min(1, lbl.opacity)),
              }}
            >
              <div className="flex items-center gap-1.5 rounded-md border border-slate-400/25 bg-[#040812]/92 px-2 py-1 shadow-lg">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: lbl.colorHex }}
                />
                <div className="leading-tight">
                  <div className="whitespace-nowrap text-[10.5px] font-medium text-slate-100">
                    {lbl.text}
                  </div>
                  {lbl.subtext && (
                    <div className="whitespace-nowrap text-[9.5px] text-slate-400">
                      {lbl.subtext}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}

      {/* Top-center scene context strip */}
      <div className="pointer-events-auto absolute left-1/2 top-16 flex max-w-[92%] -translate-x-1/2 flex-col items-center gap-1.5">
        <div className="flex items-center gap-2 rounded-full border border-blue-400/30 bg-[#050b18]/94 px-3.5 py-1.5 shadow-xl">
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-sky-400" />
          <span className="truncate text-[11.5px] font-semibold text-slate-100">
            {snapshot.subject}
          </span>
          <span className="text-slate-600" aria-hidden="true">
            ·
          </span>
          <span className="font-mono-tabular whitespace-nowrap text-[11px] text-sky-300">
            {snapshot.sceneIndex + 1}/{snapshot.sceneCount}
          </span>
          <span className="hidden sm:inline truncate text-[11px] text-slate-300 max-w-[200px]">
            {snapshot.sceneTitle}
          </span>
          <span className="hidden md:inline rounded bg-slate-800/90 px-1.5 py-0.5 text-[9.5px] uppercase tracking-wider text-slate-400">
            {snapshot.source === 'ai_planned' ? 'AI Plan' : 'Model'}
          </span>
        </div>

        {snapshot.narrationCue && (
          <p className="max-w-[54ch] rounded-lg border border-slate-500/20 bg-[#040812]/90 px-3 py-1 text-center text-[11px] leading-snug text-slate-300">
            {snapshot.narrationCue}
          </p>
        )}

        {snapshot.accuracyNote && (
          <div className="flex max-w-[540px] items-start gap-1.5 rounded-md border border-slate-500/20 bg-[#040812]/88 px-2.5 py-1 text-[10px] leading-snug text-slate-400">
            <Info className="mt-0.5 h-3 w-3 shrink-0 text-slate-500" />
            <span className="text-center">{snapshot.accuracyNote}</span>
          </div>
        )}
      </div>

      {/* Compact bottom-stage interactive control bar */}
      <div className="pointer-events-auto absolute bottom-[174px] left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-slate-500/28 bg-[#050a16]/95 px-2.5 py-1 shadow-2xl">
        <button
          type="button"
          onClick={onPrevScene}
          disabled={snapshot.sceneIndex <= 0}
          aria-label="Previous explanation scene"
          className="flex h-7 w-7 items-center justify-center rounded-full text-slate-300 hover:bg-slate-800/80 hover:text-white disabled:opacity-35"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={onTogglePause}
          aria-label={snapshot.paused ? 'Resume visual explanation' : 'Pause visual explanation'}
          className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-600/90 text-white hover:bg-blue-500"
        >
          {snapshot.paused ? <Play className="h-3 w-3 fill-white" /> : <Pause className="h-3 w-3" />}
        </button>

        <button
          type="button"
          onClick={onNextScene}
          disabled={snapshot.sceneIndex >= snapshot.sceneCount - 1}
          aria-label="Next explanation scene"
          className="flex h-7 w-7 items-center justify-center rounded-full text-slate-300 hover:bg-slate-800/80 hover:text-white disabled:opacity-35"
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </button>

        <span aria-hidden="true" className="mx-0.5 h-3.5 w-px bg-slate-700/80" />

        <div className="hidden sm:flex items-center gap-1 px-1" aria-label="Scene progress">
          {Array.from({ length: snapshot.sceneCount }).map((_, idx) => {
            const active = idx === snapshot.sceneIndex;
            const done = idx < snapshot.sceneIndex;
            return (
              <span
                key={idx}
                className={`h-1.5 rounded-full transition-all ${
                  active
                    ? 'w-4 bg-sky-400'
                    : done
                      ? 'w-1.5 bg-blue-500/65'
                      : 'w-1.5 bg-slate-700'
                }`}
              />
            );
          })}
        </div>

        <button
          type="button"
          onClick={onReplay}
          aria-label="Replay visual explanation"
          title="Replay animation"
          className="flex h-7 w-7 items-center justify-center rounded-full text-slate-300 hover:bg-slate-800/80 hover:text-white"
        >
          <RotateCcw className="h-3 w-3" />
        </button>

        <button
          type="button"
          onClick={cycleSpeed}
          aria-label={`Change animation speed (currently ${snapshot.speed.toFixed(1)}x)`}
          title="Cycle animation speed"
          className="inline-flex h-7 items-center gap-1 rounded-full px-2 font-mono-tabular text-[10.5px] text-slate-200 hover:bg-slate-800/80"
        >
          <Gauge className="h-3 w-3 text-slate-400" />
          {snapshot.speed.toFixed(1)}×
        </button>

        <span aria-hidden="true" className="mx-0.5 h-3.5 w-px bg-slate-700/80" />

        <button
          type="button"
          onClick={onStopRestore}
          aria-label="Stop animation and return to sphere"
          className="inline-flex h-7 items-center gap-1 rounded-full border border-slate-500/25 bg-[#0c1428] px-2.5 text-[10.5px] font-medium text-slate-200 hover:border-red-400/50 hover:text-red-200 whitespace-nowrap"
        >
          <X className="h-3 w-3" />
          <span>Return to sphere</span>
        </button>
      </div>
    </div>
  );
}
