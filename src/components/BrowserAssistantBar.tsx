import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  GitCompare,
  Loader2,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Square,
  XCircle,
} from 'lucide-react';
import type {
  BrowserTaskPlan,
  PendingConfirmation,
} from '../engine/browser/types';

interface BrowserAssistantBarProps {
  isElectronMode: boolean;
  activeTitle: string;
  activeUrl: string;
  tabCount: number;
  aiOnline: boolean;
  taskPlan: BrowserTaskPlan | null;
  pendingConfirmations: PendingConfirmation[];
  onRunPrompt: (prompt: string) => void;
  onSummarizePage: () => void;
  onExplainSelection: () => void;
  onCompareTabs: () => void;
  onOpenFind: () => void;
  onFocusSearch: () => void;
  onStopTask: () => void;
  onConfirmAction: (confirmationId: string) => void;
  onDenyAction: (confirmationId: string) => void;
  lastAgentReply?: string | null;
  lastAgentNote?: string | null;
  onClearReply?: () => void;
}

export function BrowserAssistantBar({
  isElectronMode,
  activeTitle,
  activeUrl,
  tabCount,
  aiOnline,
  taskPlan,
  pendingConfirmations,
  onRunPrompt,
  onSummarizePage,
  onExplainSelection,
  onCompareTabs,
  onOpenFind,
  onFocusSearch,
  onStopTask,
  onConfirmAction,
  onDenyAction,
  lastAgentReply,
  lastAgentNote,
  onClearReply,
}: BrowserAssistantBarProps) {
  const [prompt, setPrompt] = useState('');
  const running = taskPlan?.status === 'running';
  const awaiting = taskPlan?.status === 'awaiting_confirmation' || pendingConfirmations.length > 0;
  const hasPage = Boolean(activeUrl && activeUrl !== 'about:vision');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed) return;
    setPrompt('');
    onRunPrompt(trimmed);
  };

  return (
    <div className="shrink-0 border-t border-slate-500/16 bg-[#070b14] px-2.5 py-2 space-y-1.5">
      {/* Consequential action confirmation gate */}
      {pendingConfirmations.length > 0 && (
        <div className="rounded-xl border border-amber-400/35 bg-amber-950/35 px-2.5 py-2 text-[11px] text-amber-100">
          <div className="flex items-start gap-2">
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="font-medium text-amber-100">Confirmation required before browser action</div>
              <p className="text-[10.5px] leading-snug text-amber-200/90">
                {pendingConfirmations[0].reason}
              </p>
              <div className="truncate font-mono-tabular text-[10px] text-amber-300/80">
                {pendingConfirmations[0].summary}
              </div>
              <div className="flex items-center gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => onConfirmAction(pendingConfirmations[0].id)}
                  className="rounded-md bg-amber-500/25 border border-amber-400/40 px-2.5 py-0.5 text-[10.5px] font-medium text-amber-100 hover:bg-amber-500/35"
                >
                  Approve action
                </button>
                <button
                  type="button"
                  onClick={() => onDenyAction(pendingConfirmations[0].id)}
                  className="rounded-md border border-slate-500/30 bg-slate-900/60 px-2.5 py-0.5 text-[10.5px] text-slate-300 hover:text-white"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Real task step status strip */}
      {taskPlan && taskPlan.steps.length > 0 && (running || awaiting || taskPlan.status === 'failed' || taskPlan.status === 'cancelled') && (
        <div className="flex items-center gap-2 rounded-lg border border-slate-500/18 bg-[#050912] px-2 py-1 text-[10.5px] text-slate-300">
          {running ? (
            <Loader2 className="h-3 w-3 shrink-0 animate-spin text-blue-400" />
          ) : awaiting ? (
            <AlertTriangle className="h-3 w-3 shrink-0 text-amber-300" />
          ) : taskPlan.status === 'failed' || taskPlan.status === 'cancelled' ? (
            <XCircle className="h-3 w-3 shrink-0 text-rose-400" />
          ) : (
            <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-400" />
          )}
          <span className="min-w-0 flex-1 truncate">
            {taskPlan.steps[taskPlan.steps.length - 1]?.resultSummary ||
              taskPlan.steps[taskPlan.steps.length - 1]?.description ||
              taskPlan.goal}
          </span>
          {(running || awaiting) && (
            <button
              type="button"
              onClick={onStopTask}
              className="inline-flex shrink-0 items-center gap-1 rounded border border-rose-400/30 bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-medium text-rose-200 hover:bg-rose-500/25"
            >
              <Square className="h-2.5 w-2.5 fill-current" />
              Stop
            </button>
          )}
        </div>
      )}

      {/* Compact AI response preview when triggered directly inside browser bar */}
      {lastAgentReply && !running && (
        <div className="rounded-lg border border-indigo-400/20 bg-[#090f1d] px-2.5 py-1.5 text-[11px] text-slate-200">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className="line-clamp-3 whitespace-pre-wrap leading-relaxed">{lastAgentReply}</p>
              {lastAgentNote && (
                <p className="mt-1 text-[10px] text-slate-400">{lastAgentNote}</p>
              )}
            </div>
            {onClearReply && (
              <button
                type="button"
                onClick={onClearReply}
                className="shrink-0 rounded px-1 text-[10px] text-slate-500 hover:text-slate-200"
                aria-label="Dismiss browser assistant note"
              >
                ×
              </button>
            )}
          </div>
        </div>
      )}

      {/* Quick actions row */}
      <div className="flex flex-wrap items-center gap-1">
        <span
          className={`shrink-0 rounded px-1.5 py-0.5 font-mono-tabular text-[9.5px] font-medium ${
            isElectronMode
              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/25'
              : 'bg-amber-500/12 text-amber-200/90 border border-amber-400/20'
          }`}
          title={
            isElectronMode
              ? 'Embedded Chromium WebContentsView active'
              : 'Web preview mode (run npm run desktop for embedded Chromium)'
          }
        >
          {isElectronMode ? 'Chromium' : 'Preview'}
        </span>
        <button
          type="button"
          onClick={onSummarizePage}
          disabled={!hasPage || running}
          className="shrink-0 rounded-md border border-slate-500/18 bg-[#0b1120] px-2 py-0.5 text-[10.5px] text-slate-300 hover:border-indigo-400/35 hover:text-white disabled:opacity-40"
        >
          Summarise
        </button>
        <button
          type="button"
          onClick={onExplainSelection}
          disabled={!hasPage || running}
          className="shrink-0 rounded-md border border-slate-500/18 bg-[#0b1120] px-2 py-0.5 text-[10.5px] text-slate-300 hover:border-indigo-400/35 hover:text-white disabled:opacity-40"
        >
          Explain selected
        </button>
        <button
          type="button"
          onClick={onOpenFind}
          disabled={!hasPage}
          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-500/18 bg-[#0b1120] px-2 py-0.5 text-[10.5px] text-slate-300 hover:border-blue-400/35 hover:text-white disabled:opacity-40"
        >
          <Search className="h-2.5 w-2.5" />
          Find
        </button>
        <button
          type="button"
          onClick={onCompareTabs}
          disabled={tabCount < 2 || running}
          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-500/18 bg-[#0b1120] px-2 py-0.5 text-[10.5px] text-slate-300 hover:border-indigo-400/35 hover:text-white disabled:opacity-40"
        >
          <GitCompare className="h-2.5 w-2.5" />
          Compare tabs
        </button>
        <button
          type="button"
          onClick={onFocusSearch}
          className="shrink-0 rounded-md border border-slate-500/18 bg-[#0b1120] px-2 py-0.5 text-[10.5px] text-slate-300 hover:border-blue-400/35 hover:text-white"
        >
          Search web
        </button>
      </div>

      {/* Compact prompt bar tied strictly to the active tab */}
      <form onSubmit={submit} className="flex items-center gap-1.5">
        <div className="relative min-w-0 flex-1">
          <Sparkles className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-indigo-300/80" />
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={
              !aiOnline
                ? 'Configure an AI provider in Settings to ask about this page...'
                : hasPage
                  ? `Ask VISION about "${activeTitle.slice(0, 28)}" or run a task...`
                  : 'Ask VISION to open a site, search, or run a browser task...'
            }
            aria-label="Ask VISION about this browser tab"
            className="h-7.5 w-full rounded-lg border border-slate-500/20 bg-[#04070d] pl-7 pr-2 text-[11px] text-slate-200 placeholder-slate-500 outline-none focus:border-indigo-400/50"
          />
        </div>
        {running ? (
          <button
            type="button"
            onClick={onStopTask}
            aria-label="Stop browser task"
            className="flex h-7.5 items-center gap-1 rounded-lg border border-rose-400/35 bg-rose-500/20 px-2.5 text-[11px] font-medium text-rose-100 hover:bg-rose-500/30"
          >
            <Square className="h-3 w-3 fill-current" />
            Stop
          </button>
        ) : (
          <button
            type="submit"
            disabled={!prompt.trim()}
            aria-label="Send browser task to VISION"
            className="flex h-7.5 w-7.5 shrink-0 items-center justify-center rounded-lg bg-indigo-500/25 text-indigo-200 border border-indigo-400/30 hover:bg-indigo-500/35 hover:text-white disabled:opacity-40"
          >
            <Send className="h-3 w-3" />
          </button>
        )}
      </form>
    </div>
  );
}
