import { Mic, MicOff, Sparkles, Volume2 } from 'lucide-react';
import type { OperationalState } from '../types/vision';
import { OPERATIONAL_STATE_LABELS } from '../engine/emotionEngine';
import { MiniSphere } from './MiniSphere';

interface AssistantPanelProps {
  operationalState: OperationalState;
  aiOnline: boolean;
  accentColor?: string;
  secondaryColor?: string;
  activeUrl: string;
  activePageTitle: string;
  lastAssistantMessage: string;
  isVoiceActive: boolean;
  onToggleVoice: () => void;
  onQuickAction: (action: 'summarize' | 'extract' | 'related' | 'open_secrets') => void;
}

export function AssistantPanel({
  operationalState,
  aiOnline,
  accentColor = '#3b82f6',
  secondaryColor = '#60a5fa',
  activeUrl,
  activePageTitle,
  lastAssistantMessage,
  isVoiceActive,
  onToggleVoice,
  onQuickAction,
}: AssistantPanelProps) {
  const hasWebPage = activeUrl !== 'about:vision';
  const statusLabel =
    operationalState !== 'idle'
      ? OPERATIONAL_STATE_LABELS[operationalState]
      : aiOnline
        ? 'Active'
        : 'Offline';

  return (
    <section
      aria-label="VISION Assistant panel"
      className="flex min-h-[168px] shrink-0 flex-col justify-between overflow-hidden rounded-2xl border border-slate-400/14 bg-[#060a14] px-4 py-3"
    >
      {/* Header row matching reference */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="h-4 w-4 shrink-0 text-indigo-400" />
          <span className="text-[13.5px] font-medium text-slate-100 whitespace-nowrap truncate">
            VISION Assistant
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              aiOnline || operationalState !== 'idle'
                ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                : 'bg-slate-500'
            }`}
          />
          <span
            className={`text-[12px] font-medium whitespace-nowrap ${
              aiOnline || operationalState !== 'idle'
                ? 'text-emerald-300'
                : 'text-slate-400'
            }`}
          >
            {statusLabel}
          </span>
        </div>
      </div>

      {/* Main row: Mini particle sphere on left + rounded message box on right */}
      <div className="mt-2 flex min-h-0 flex-1 items-center gap-3.5">
        <MiniSphere
          size={82}
          accentColor={accentColor}
          secondaryColor={secondaryColor}
          operationalState={operationalState}
        />

        <div className="flex h-full min-h-[96px] min-w-0 flex-1 flex-col justify-between rounded-xl border border-slate-500/14 bg-[#0b101d] px-3.5 py-2.5">
          <p className="vision-scroll min-h-0 flex-1 overflow-y-auto text-[12px] leading-[1.4] text-slate-200">
            {lastAssistantMessage ||
              (aiOnline
                ? hasWebPage
                  ? `${activePageTitle || activeUrl} is now open. Would you like me to summarise this page or extract key details?`
                  : 'Ready whenever you are. Search the web, open a site, or speak using the microphone.'
                : 'Add an NVIDIA or OpenRouter key in Settings → Secrets to activate live assistant responses.')}
          </p>

          <div className="mt-1.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto min-w-0">
              {hasWebPage ? (
                <>
                  <button
                    type="button"
                    onClick={() => onQuickAction('summarize')}
                    className="rounded-md bg-blue-500/14 px-2 py-0.5 text-[10.5px] font-medium text-blue-200 hover:bg-blue-500/24 whitespace-nowrap shrink-0"
                  >
                    Summarise
                  </button>
                  <button
                    type="button"
                    onClick={() => onQuickAction('extract')}
                    className="rounded-md bg-slate-800/80 px-2 py-0.5 text-[10.5px] font-medium text-slate-300 hover:text-white whitespace-nowrap shrink-0"
                  >
                    Extract facts
                  </button>
                  <button
                    type="button"
                    onClick={() => onQuickAction('related')}
                    className="rounded-md bg-slate-800/80 px-2 py-0.5 text-[10.5px] font-medium text-slate-300 hover:text-white whitespace-nowrap shrink-0"
                  >
                    Related
                  </button>
                </>
              ) : !aiOnline ? (
                <button
                  type="button"
                  onClick={() => onQuickAction('open_secrets')}
                  className="rounded-md bg-blue-500/14 px-2 py-0.5 text-[10.5px] font-medium text-blue-200 hover:bg-blue-500/24 whitespace-nowrap shrink-0"
                >
                  Configure Secrets
                </button>
              ) : operationalState === 'speaking' ? (
                <span className="inline-flex items-center gap-1 text-[10.5px] text-blue-300 whitespace-nowrap">
                  <Volume2 className="h-3 w-3" /> Speaking
                </span>
              ) : (
                <span className="text-[10.5px] text-slate-500 whitespace-nowrap">
                  Listening ready
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={onToggleVoice}
              aria-label={isVoiceActive ? 'Stop voice listening' : 'Start voice listening'}
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-colors ${
                isVoiceActive
                  ? 'bg-blue-500/25 text-blue-200'
                  : 'text-slate-400 hover:bg-slate-800/80 hover:text-slate-100'
              }`}
            >
              {isVoiceActive ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
