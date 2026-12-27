import { AlertCircle, Maximize2, MessageSquare, RotateCcw, Square, Volume2 } from 'lucide-react';
import type { CaptionSettings, LiveCaptionState } from '../types/vision';
import { computeCaptionReveal } from '../utils/voiceCommands';

interface LiveCaptionOverlayProps {
  caption: LiveCaptionState;
  settings: CaptionSettings;
  onRetry?: () => void;
  onStopSpeaking?: () => void;
  onOpenChat?: () => void;
  onToggleMode?: () => void;
  hasMessages?: boolean;
}

/**
 * Floating translucent live caption subtitle anchored near the atomic sphere.
 * Never resizes layout, covers the sphere center, overlaps the VISION title,
 * or opens the full chat view automatically.
 */
export function LiveCaptionOverlay({
  caption,
  settings,
  onRetry,
  onStopSpeaking,
  onOpenChat,
  onToggleMode,
  hasMessages = false,
}: LiveCaptionOverlayProps) {
  if (!settings.enabled || settings.mode === 'hidden' || caption.kind === 'none') {
    return null;
  }

  const isExpanded = settings.mode === 'expanded';
  const show = caption.visible && (caption.text.length > 0 || caption.kind === 'listening' || caption.kind === 'processing');

  const sizeClass =
    settings.textSize === 'sm'
      ? isExpanded
        ? 'text-[12px] leading-relaxed'
        : 'text-[11.5px] leading-snug'
      : settings.textSize === 'lg'
        ? isExpanded
          ? 'text-[15.5px] leading-relaxed'
          : 'text-[14px] leading-snug'
        : isExpanded
          ? 'text-[13.5px] leading-relaxed'
          : 'text-[12.5px] leading-snug';

  const positionClass =
    settings.position === 'above_sphere'
      ? 'top-14 left-1/2 -translate-x-1/2'
      : settings.position === 'center_lower'
        ? 'bottom-6 left-1/2 -translate-x-1/2'
        : 'bottom-20 left-1/2 -translate-x-1/2';

  const accentBorder =
    caption.kind === 'error'
      ? 'border-red-400/35 shadow-[0_0_24px_rgba(239,68,68,0.14)]'
      : caption.kind === 'interrupted'
        ? 'border-amber-400/30 shadow-[0_0_18px_rgba(245,158,11,0.10)]'
        : caption.kind === 'listening' || caption.kind === 'user_transcript'
          ? 'border-sky-400/35 shadow-[0_0_22px_rgba(56,189,248,0.15)]'
          : caption.kind === 'speaking'
            ? 'border-violet-400/40 shadow-[0_0_26px_rgba(139,92,246,0.2)]'
            : 'border-blue-400/28 shadow-[0_0_22px_rgba(59,130,246,0.14)]';

  const dotClass =
    caption.kind === 'error'
      ? 'bg-red-400'
      : caption.kind === 'interrupted'
        ? 'bg-amber-400'
        : caption.kind === 'listening' || caption.kind === 'user_transcript'
          ? 'bg-sky-400 animate-pulse'
          : caption.kind === 'speaking'
            ? 'bg-violet-400 animate-pulse'
            : caption.kind === 'processing'
              ? 'bg-blue-400 animate-pulse'
              : 'bg-blue-300';

  const kindLabel =
    caption.kind === 'listening'
      ? 'Listening'
      : caption.kind === 'user_transcript'
        ? 'You'
        : caption.kind === 'processing'
          ? 'Thinking'
          : caption.kind === 'speaking'
            ? 'VISION'
            : caption.kind === 'assistant_response'
              ? 'VISION'
              : caption.kind === 'interrupted'
                ? 'Stopped'
                : caption.kind === 'error'
                  ? 'Voice issue'
                  : '';

  const reveal =
    caption.kind === 'speaking' && settings.syncWithPlayback && caption.progress > 0
      ? computeCaptionReveal(caption.text, caption.progress)
      : null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      data-testid="live-caption-overlay"
      data-caption-kind={caption.kind}
      data-caption-mode={settings.mode}
      className={`pointer-events-none absolute z-20 transition-all duration-300 ease-out ${
        isExpanded ? 'w-[min(92%,600px)]' : 'w-[min(92%,500px)]'
      } ${positionClass} ${
        show ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'
      }`}
    >
      <div
        className={`pointer-events-auto rounded-2xl border bg-[#060b18]/82 backdrop-blur-md transition-colors ${accentBorder} ${
          isExpanded ? 'px-4 py-3' : 'px-3.5 py-2'
        }`}
      >
        <div className="flex items-start gap-2.5">
          <div className="mt-1.5 flex shrink-0 items-center gap-1.5">
            {caption.kind === 'error' ? (
              <AlertCircle className="h-3.5 w-3.5 text-red-400" />
            ) : caption.kind === 'speaking' ? (
              <Volume2 className="h-3.5 w-3.5 text-violet-300" />
            ) : (
              <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
            )}
            {kindLabel && (
              <span className="text-[10px] font-medium uppercase tracking-[0.08em] text-slate-400 whitespace-nowrap">
                {kindLabel}
              </span>
            )}
          </div>

          <div
            className={`min-w-0 flex-1 ${sizeClass} ${
              caption.kind === 'error'
                ? 'text-red-100'
                : caption.kind === 'interrupted'
                  ? 'text-amber-100'
                  : caption.kind === 'user_transcript'
                    ? 'text-sky-100'
                    : 'text-slate-100'
            } ${isExpanded ? 'max-h-[160px] overflow-y-auto vision-scroll' : 'line-clamp-2'}`}
          >
            {reveal ? (
              <>
                <span className="text-white">{reveal.spoken}</span>
                {reveal.upcoming && (
                  <span className="text-slate-400/75">{reveal.spoken ? ' ' : ''}{reveal.upcoming}</span>
                )}
              </>
            ) : (
              caption.text || (caption.kind === 'listening' ? 'Listening…' : 'Thinking…')
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {caption.kind === 'error' && caption.retryable && onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex h-6 items-center gap-1 rounded-md border border-red-400/35 bg-red-500/15 px-2 text-[10px] font-medium text-red-100 hover:bg-red-500/25"
              >
                <RotateCcw className="h-2.5 w-2.5" />
                Retry
              </button>
            )}
            {caption.kind === 'speaking' && onStopSpeaking && (
              <button
                type="button"
                onClick={onStopSpeaking}
                aria-label="Stop speaking"
                title="Stop speaking"
                className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-slate-500/25 bg-[#0b1326] text-slate-300 hover:border-red-400/40 hover:text-red-200"
              >
                <Square className="h-2.5 w-2.5 fill-current" />
              </button>
            )}
            {onToggleMode && (
              <button
                type="button"
                onClick={onToggleMode}
                aria-label={isExpanded ? 'Switch to compact captions' : 'Expand live caption'}
                title={isExpanded ? 'Compact caption' : 'Expand caption'}
                className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-slate-500/20 bg-[#0b1326]/80 text-slate-400 hover:text-slate-100"
              >
                <Maximize2 className="h-2.5 w-2.5" />
              </button>
            )}
            {hasMessages && onOpenChat && (
              <button
                type="button"
                onClick={onOpenChat}
                aria-label="Open full chat"
                title="Open chat"
                className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-slate-500/20 bg-[#0b1326]/80 text-slate-400 hover:text-blue-200"
              >
                <MessageSquare className="h-2.5 w-2.5" />
              </button>
            )}
          </div>
        </div>

        {caption.kind === 'speaking' && settings.syncWithPlayback && caption.progress > 0 && (
          <div className="mt-1.5 h-[2px] w-full overflow-hidden rounded-full bg-slate-700/40">
            <div
              className="h-full rounded-full bg-gradient-to-r from-blue-400 to-violet-400 transition-[width] duration-100 linear"
              style={{ width: `${Math.round(Math.min(100, caption.progress * 100))}%` }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
