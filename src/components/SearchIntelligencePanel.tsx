import { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  CheckCircle2,
  ExternalLink,
  FileSearch,
  GitCompare,
  HelpCircle,
  Loader2,
  Microscope,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import type {
  AISearchResult,
  DeepResearchProgressState,
  PageAskAction,
  PageAskResult,
  SearchSourceItem,
} from '../types/vision';
import { isSafeHttpUrl } from '../utils/urlSecurity';

export type IntelligenceTabMode = 'ai_search' | 'page_ask' | 'deep_research';

interface SearchIntelligencePanelProps {
  mode: IntelligenceTabMode;
  onChangeMode: (mode: IntelligenceTabMode) => void;
  onClose: () => void;
  aiOnline: boolean;
  onOpenSecrets: () => void;

  // Current tab info
  activeUrl: string;
  activeTitle: string;
  currentQuery: string;

  // AI Search state
  aiSearchResult: AISearchResult | null;
  aiSearchLoading: boolean;
  aiSearchError: string | null;
  onRunAISearch: (query: string, followUpInstruction?: string) => void;
  onOpenSource: (url: string, newTab?: boolean) => void;
  onOpenAllSources: (sources: SearchSourceItem[]) => void;

  // Ask VISION About This Page state
  pageAskResult: PageAskResult | null;
  pageAskLoading: boolean;
  pageAskError: string | null;
  onAskAboutPage: (params: {
    action: PageAskAction;
    question?: string;
    selectedParagraph?: string;
  }) => void;

  // Deep Research state
  researchState: DeepResearchProgressState;
  onStartResearch: (objective: string) => void;
  onCancelResearch: () => void;
}

const PAGE_ASK_ACTIONS: Array<{ id: PageAskAction; label: string }> = [
  { id: 'summarize', label: 'Summarise' },
  { id: 'simplify', label: 'Explain simply' },
  { id: 'facts', label: 'Important facts' },
  { id: 'arguments', label: 'Main arguments' },
  { id: 'statistics', label: 'Statistics' },
  { id: 'compare', label: 'Compare source' },
  { id: 'credibility', label: 'Credibility' },
  { id: 'paragraph', label: 'Explain paragraph' },
];

function SourceRow({
  source,
  onOpen,
}: {
  source: SearchSourceItem;
  onOpen: (url: string, newTab?: boolean) => void;
}) {
  const safe = isSafeHttpUrl(source.url);
  if (!safe) return null;

  return (
    <div className="flex items-start justify-between gap-2 rounded-lg border border-slate-500/12 bg-[#060a14] px-2.5 py-2">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="shrink-0 rounded bg-blue-500/18 px-1.5 py-0.5 font-mono-tabular text-[10px] font-medium text-blue-300">
            [{source.id}]
          </span>
          <button
            type="button"
            onClick={() => onOpen(source.url, false)}
            className="truncate text-left text-[11.5px] font-medium text-blue-200 hover:text-blue-100 hover:underline"
          >
            {source.title}
          </button>
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-slate-500">
          <span className="truncate font-mono-tabular max-w-[200px]">
            {source.sourceName || source.url.replace(/^https?:\/\//, '').split('/')[0]}
          </span>
          {source.publishedDate && (
            <span className="inline-flex items-center gap-0.5 text-slate-400">
              <Calendar className="h-2.5 w-2.5" />
              {source.publishedDate}
            </span>
          )}
          {source.accessible === true && (
            <span className="text-emerald-400/90">Read</span>
          )}
          {source.accessible === false && (
            <span className="text-amber-300/90" title={source.accessError}>
              Snippet only
            </span>
          )}
        </div>
      </div>
      <button
        type="button"
        onClick={() => onOpen(source.url, true)}
        title="Open source in new VISION tab"
        aria-label={`Open ${source.title} in new tab`}
        className="shrink-0 rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-slate-200"
      >
        <ExternalLink className="h-3 w-3" />
      </button>
    </div>
  );
}

export function SearchIntelligencePanel({
  mode,
  onChangeMode,
  onClose,
  aiOnline,
  onOpenSecrets,
  activeUrl,
  activeTitle,
  currentQuery,
  aiSearchResult,
  aiSearchLoading,
  aiSearchError,
  onRunAISearch,
  onOpenSource,
  onOpenAllSources,
  pageAskResult,
  pageAskLoading,
  pageAskError,
  onAskAboutPage,
  researchState,
  onStartResearch,
  onCancelResearch,
}: SearchIntelligencePanelProps) {
  const [searchPrompt, setSearchPrompt] = useState(currentQuery);
  const [pageQuestion, setPageQuestion] = useState('');
  const [paragraphInput, setParagraphInput] = useState('');
  const [showParagraphBox, setShowParagraphBox] = useState(false);
  const [researchInput, setResearchInput] = useState(currentQuery);

  const hasWebPage = activeUrl && activeUrl !== 'about:vision';
  const effectiveQuery = searchPrompt.trim() || currentQuery.trim();

  return (
    <div
      aria-label="VISION Search Intelligence"
      className="flex max-h-[54%] min-h-[190px] flex-col border-b border-slate-500/18 bg-[#070b14]"
    >
      {/* Compact Header Tabs */}
      <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-slate-500/12 px-2.5">
        <div className="flex min-w-0 items-center gap-1 overflow-x-auto no-scrollbar">
          <span className="mr-1 inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold tracking-wide text-indigo-300">
            <Sparkles className="h-3.5 w-3.5" />
            VISION
          </span>

          <button
            type="button"
            onClick={() => onChangeMode('ai_search')}
            className={`shrink-0 rounded-md px-2 py-1 text-[10.5px] font-medium transition-colors ${
              mode === 'ai_search'
                ? 'bg-blue-500/20 text-blue-100'
                : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
            }`}
          >
            AI Search
          </button>
          <button
            type="button"
            onClick={() => onChangeMode('page_ask')}
            className={`shrink-0 rounded-md px-2 py-1 text-[10.5px] font-medium transition-colors ${
              mode === 'page_ask'
                ? 'bg-blue-500/20 text-blue-100'
                : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
            }`}
          >
            Ask Page
          </button>
          <button
            type="button"
            onClick={() => onChangeMode('deep_research')}
            className={`shrink-0 rounded-md px-2 py-1 text-[10.5px] font-medium transition-colors ${
              mode === 'deep_research'
                ? 'bg-blue-500/20 text-blue-100'
                : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
            }`}
          >
            Deep Research
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close VISION panel"
          title="Collapse VISION panel"
          className="shrink-0 rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-slate-200"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Body */}
      <div className="vision-scroll min-h-0 flex-1 space-y-2.5 overflow-y-auto px-3 py-2.5 text-[11.5px] text-slate-200">
        {!aiOnline && (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-500/25 bg-amber-950/25 px-2.5 py-2 text-[11px] text-amber-200">
            <span>Add an NVIDIA or OpenRouter API key to activate VISION AI analysis.</span>
            <button
              type="button"
              onClick={onOpenSecrets}
              className="shrink-0 rounded bg-amber-500/20 px-2 py-0.5 text-[10.5px] font-medium text-amber-100 hover:bg-amber-500/30"
            >
              Secrets
            </button>
          </div>
        )}

        {/* AI SEARCH VIEW */}
        {mode === 'ai_search' && (
          <div className="space-y-2.5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!effectiveQuery) return;
                onRunAISearch(effectiveQuery);
              }}
              className="flex items-center gap-1.5"
            >
              <input
                type="text"
                value={searchPrompt}
                onChange={(e) => setSearchPrompt(e.target.value)}
                placeholder={currentQuery || 'Ask VISION to search and synthesize sources...'}
                aria-label="AI search query"
                className="h-7.5 min-w-0 flex-1 rounded-lg border border-slate-500/20 bg-[#04070e] px-2.5 text-[11px] text-slate-100 placeholder-slate-500 outline-none focus:border-blue-400/50"
              />
              <button
                type="submit"
                disabled={aiSearchLoading || !effectiveQuery}
                className="inline-flex h-7.5 shrink-0 items-center gap-1 rounded-lg bg-blue-600 px-2.5 text-[11px] font-medium text-white hover:bg-blue-500 disabled:opacity-45"
              >
                {aiSearchLoading ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <FileSearch className="h-3 w-3" />
                )}
                Search
              </button>
            </form>

            {aiSearchError && (
              <div className="rounded-lg border border-red-500/25 bg-red-950/25 px-2.5 py-2 text-[11px] text-red-200">
                {aiSearchError}
              </div>
            )}

            {aiSearchLoading && (
              <div className="flex items-center gap-2 rounded-lg border border-slate-500/14 bg-[#0a1020] px-3 py-2.5 text-[11px] text-slate-300">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-400" />
                <span>Searching live sources, reading accessible pages, and synthesizing...</span>
              </div>
            )}

            {!aiSearchLoading && aiSearchResult && (
              <div className="space-y-2.5">
                <div className="rounded-xl border border-slate-500/14 bg-[#0a1020] p-2.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-slate-400">
                    <span>
                      Source index: <span className="text-slate-200">{aiSearchResult.providerLabel}</span>
                    </span>
                    <span className="font-mono-tabular">
                      {aiSearchResult.aiProvider} · {aiSearchResult.aiModel}
                    </span>
                  </div>

                  <p className="leading-relaxed text-slate-100 whitespace-pre-wrap">
                    {aiSearchResult.answer}
                  </p>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        onRunAISearch(
                          aiSearchResult.query,
                          'Summarise the findings into a concise 3-bullet executive brief with source IDs.',
                        )
                      }
                      className="rounded-md border border-slate-500/20 bg-[#070c18] px-2 py-1 text-[10.5px] text-slate-200 hover:border-blue-400/40"
                    >
                      Summarise
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onRunAISearch(
                          aiSearchResult.query,
                          'Compare all retrieved sources directly: where do they agree, differ, and which has stronger evidence?',
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-slate-500/20 bg-[#070c18] px-2 py-1 text-[10.5px] text-slate-200 hover:border-blue-400/40"
                    >
                      <GitCompare className="h-2.5 w-2.5" />
                      Compare sources
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onRunAISearch(
                          aiSearchResult.query,
                          'Explain this topic in greater depth with clear definitions and context grounded strictly in the retrieved sources.',
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-slate-500/20 bg-[#070c18] px-2 py-1 text-[10.5px] text-slate-200 hover:border-blue-400/40"
                    >
                      <BookOpen className="h-2.5 w-2.5" />
                      Explain further
                    </button>
                    {aiSearchResult.sources.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onOpenAllSources(aiSearchResult.sources.slice(0, 3))}
                        className="inline-flex items-center gap-1 rounded-md border border-blue-400/30 bg-blue-500/14 px-2 py-1 text-[10.5px] text-blue-200 hover:bg-blue-500/22"
                      >
                        <ExternalLink className="h-2.5 w-2.5" />
                        Open sources
                      </button>
                    )}
                  </div>
                </div>

                {aiSearchResult.keyFindings.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[10.5px] font-medium text-slate-400">Key findings</div>
                    <ul className="space-y-1 pl-3.5 list-disc text-[11px] text-slate-200">
                      {aiSearchResult.keyFindings.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {aiSearchResult.importantDates.length > 0 && (
                  <div className="space-y-1">
                    <div className="flex items-center gap-1 text-[10.5px] font-medium text-slate-400">
                      <Calendar className="h-3 w-3" />
                      Important dates
                    </div>
                    <ul className="space-y-0.5 text-[11px] text-slate-300">
                      {aiSearchResult.importantDates.map((d, idx) => (
                        <li key={idx} className="font-mono-tabular text-[10.5px]">
                          • {d}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {(aiSearchResult.disagreements.length > 0 || aiSearchResult.uncertainPoints.length > 0) && (
                  <div className="rounded-lg border border-amber-500/20 bg-amber-950/15 p-2 space-y-1.5 text-[10.5px]">
                    {aiSearchResult.disagreements.length > 0 && (
                      <div>
                        <div className="flex items-center gap-1 font-medium text-amber-200">
                          <AlertTriangle className="h-3 w-3" />
                          Disagreements between sources
                        </div>
                        <ul className="mt-0.5 space-y-0.5 text-amber-100/90">
                          {aiSearchResult.disagreements.map((d, i) => (
                            <li key={i}>• {d}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {aiSearchResult.uncertainPoints.length > 0 && (
                      <div>
                        <div className="flex items-center gap-1 font-medium text-slate-300">
                          <HelpCircle className="h-3 w-3" />
                          Uncertain / needs verification
                        </div>
                        <ul className="mt-0.5 space-y-0.5 text-slate-400">
                          {aiSearchResult.uncertainPoints.map((u, i) => (
                            <li key={i}>• {u}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

                {aiSearchResult.sources.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10.5px] font-medium text-slate-400">
                      Sources &amp; references ({aiSearchResult.sources.length})
                    </div>
                    <div className="space-y-1">
                      {aiSearchResult.sources.slice(0, 6).map((s) => (
                        <SourceRow key={s.url} source={s} onOpen={onOpenSource} />
                      ))}
                    </div>
                  </div>
                )}

                {aiSearchResult.relatedQuestions.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[10.5px] font-medium text-slate-400">Related questions</div>
                    <div className="flex flex-wrap gap-1.5">
                      {aiSearchResult.relatedQuestions.map((q, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            setSearchPrompt(q);
                            onRunAISearch(q);
                          }}
                          className="rounded-md border border-slate-500/18 bg-[#0b101d] px-2 py-1 text-left text-[10.5px] text-blue-200 hover:border-blue-400/40"
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {!aiSearchLoading && !aiSearchResult && !aiSearchError && (
              <p className="text-[11px] text-slate-400">
                Enter a query or click Search to gather real web sources and synthesize a cited answer with VISION.
              </p>
            )}
          </div>
        )}

        {/* ASK VISION ABOUT THIS PAGE */}
        {mode === 'page_ask' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-500/12 bg-[#060a14] px-2.5 py-1.5 text-[10.5px]">
              <span className="truncate text-slate-300">
                {hasWebPage ? activeTitle || activeUrl : 'No active webpage open'}
              </span>
              {hasWebPage && (
                <span className="shrink-0 font-mono-tabular text-[10px] text-slate-500">
                  {activeUrl.replace(/^https?:\/\//, '').split('/')[0]}
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {PAGE_ASK_ACTIONS.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  disabled={pageAskLoading || !hasWebPage}
                  onClick={() => {
                    if (a.id === 'paragraph') {
                      setShowParagraphBox(true);
                      return;
                    }
                    onAskAboutPage({ action: a.id });
                  }}
                  className="rounded-md border border-slate-500/18 bg-[#0b1120] px-2 py-1 text-[10.5px] text-slate-200 hover:border-blue-400/40 disabled:opacity-40"
                >
                  {a.label}
                </button>
              ))}
            </div>

            {showParagraphBox && (
              <div className="space-y-1.5 rounded-lg border border-slate-500/18 bg-[#050811] p-2">
                <textarea
                  value={paragraphInput}
                  onChange={(e) => setParagraphInput(e.target.value)}
                  rows={2}
                  placeholder="Paste the paragraph you want VISION to explain..."
                  className="w-full resize-none rounded border border-slate-500/15 bg-[#04070e] p-1.5 text-[11px] text-slate-100 placeholder-slate-500 outline-none focus:border-blue-400/50"
                />
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowParagraphBox(false)}
                    className="rounded px-2 py-0.5 text-[10.5px] text-slate-400 hover:text-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!paragraphInput.trim() || pageAskLoading}
                    onClick={() => {
                      onAskAboutPage({ action: 'paragraph', selectedParagraph: paragraphInput.trim() });
                      setShowParagraphBox(false);
                    }}
                    className="rounded bg-blue-600 px-2.5 py-0.5 text-[10.5px] font-medium text-white hover:bg-blue-500 disabled:opacity-45"
                  >
                    Explain
                  </button>
                </div>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!pageQuestion.trim() || !hasWebPage) return;
                onAskAboutPage({ action: 'custom', question: pageQuestion.trim() });
              }}
              className="flex items-center gap-1.5"
            >
              <input
                type="text"
                value={pageQuestion}
                onChange={(e) => setPageQuestion(e.target.value)}
                disabled={!hasWebPage}
                placeholder={
                  hasWebPage ? 'Ask anything about this page...' : 'Open a website first to ask VISION'
                }
                aria-label="Ask VISION about this page"
                className="h-7.5 min-w-0 flex-1 rounded-lg border border-slate-500/20 bg-[#04070e] px-2.5 text-[11px] text-slate-100 placeholder-slate-500 outline-none focus:border-blue-400/50 disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={pageAskLoading || !hasWebPage || !pageQuestion.trim()}
                className="h-7.5 shrink-0 rounded-lg bg-blue-600 px-2.5 text-[11px] font-medium text-white hover:bg-blue-500 disabled:opacity-45"
              >
                Ask
              </button>
            </form>

            {pageAskError && (
              <div className="rounded-lg border border-red-500/25 bg-red-950/25 px-2.5 py-2 text-[11px] text-red-200">
                {pageAskError}
              </div>
            )}

            {pageAskLoading && (
              <div className="flex items-center gap-2 rounded-lg border border-slate-500/14 bg-[#0a1020] px-3 py-2 text-[11px] text-slate-300">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-400" />
                <span>Reading accessible page content...</span>
              </div>
            )}

            {!pageAskLoading && pageAskResult && (
              <div
                className={`rounded-xl border p-2.5 space-y-1.5 ${
                  pageAskResult.accessible
                    ? 'border-slate-500/14 bg-[#0a1020]'
                    : 'border-amber-500/25 bg-amber-950/20'
                }`}
              >
                {!pageAskResult.accessible && (
                  <div className="flex items-center gap-1.5 text-[10.5px] font-medium text-amber-200">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Page content inaccessible
                  </div>
                )}
                <p className="leading-relaxed text-slate-100 whitespace-pre-wrap">
                  {pageAskResult.answer}
                </p>
                {pageAskResult.keyPoints.length > 0 && (
                  <ul className="space-y-0.5 pl-3.5 list-disc text-[11px] text-slate-300">
                    {pageAskResult.keyPoints.map((kp, i) => (
                      <li key={i}>{kp}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}

        {/* DEEP RESEARCH MODE */}
        {mode === 'deep_research' && (
          <div className="space-y-2.5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const obj = researchInput.trim() || currentQuery.trim();
                if (!obj) return;
                onStartResearch(obj);
              }}
              className="flex items-center gap-1.5"
            >
              <input
                type="text"
                value={researchInput}
                onChange={(e) => setResearchInput(e.target.value)}
                placeholder="Enter a complex research objective..."
                aria-label="Deep research objective"
                className="h-7.5 min-w-0 flex-1 rounded-lg border border-slate-500/20 bg-[#04070e] px-2.5 text-[11px] text-slate-100 placeholder-slate-500 outline-none focus:border-blue-400/50"
              />
              {['planning', 'searching', 'reading', 'synthesizing'].includes(researchState.status) ? (
                <button
                  type="button"
                  onClick={onCancelResearch}
                  className="inline-flex h-7.5 shrink-0 items-center gap-1 rounded-lg border border-red-500/35 bg-red-500/18 px-2.5 text-[11px] font-medium text-red-200 hover:bg-red-500/28"
                >
                  <Square className="h-2.5 w-2.5 fill-current" />
                  Cancel
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!researchInput.trim() && !currentQuery.trim()}
                  className="inline-flex h-7.5 shrink-0 items-center gap-1 rounded-lg bg-indigo-600 px-2.5 text-[11px] font-medium text-white hover:bg-indigo-500 disabled:opacity-45"
                >
                  <Microscope className="h-3 w-3" />
                  Research
                </button>
              )}
            </form>

            {researchState.status !== 'idle' && (
              <div className="rounded-lg border border-slate-500/14 bg-[#060a14] p-2 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[10.5px]">
                  <span className="flex items-center gap-1.5 text-slate-200">
                    {['planning', 'searching', 'reading', 'synthesizing'].includes(
                      researchState.status,
                    ) && <Loader2 className="h-3 w-3 animate-spin text-indigo-400" />}
                    {researchState.status === 'done' && (
                      <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                    )}
                    {researchState.phaseMessage || researchState.status}
                  </span>
                  <span className="font-mono-tabular text-[10px] text-slate-500">
                    {researchState.sourcesCollected.length} sources
                  </span>
                </div>

                {researchState.subtopics.length > 0 && (
                  <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                    {researchState.subtopics.map((st) => (
                      <div
                        key={st.id}
                        className="flex items-center justify-between gap-1.5 rounded bg-[#0b101d] px-2 py-1 text-[10px]"
                      >
                        <span className="truncate text-slate-300">{st.title}</span>
                        <span
                          className={`shrink-0 capitalize ${
                            st.status === 'done'
                              ? 'text-emerald-400'
                              : st.status === 'error'
                                ? 'text-red-300'
                                : st.status === 'pending'
                                  ? 'text-slate-500'
                                  : 'text-blue-300'
                          }`}
                        >
                          {st.status}
                          {st.sourceCount > 0 ? ` (${st.sourceCount})` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {researchState.error && (
              <div className="rounded-lg border border-red-500/25 bg-red-950/25 px-2.5 py-2 text-[11px] text-red-200">
                {researchState.error}
              </div>
            )}

            {researchState.report && (
              <div className="space-y-2.5">
                <div className="rounded-xl border border-slate-500/14 bg-[#0a1020] p-2.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-slate-400">
                    <span>{researchState.report.providerLabel}</span>
                    <span className="font-mono-tabular">
                      {researchState.report.aiProvider} · {researchState.report.aiModel}
                    </span>
                  </div>
                  <p className="leading-relaxed text-slate-100 whitespace-pre-wrap">
                    {researchState.report.summary}
                  </p>
                  {researchState.report.sources.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onOpenAllSources(researchState.report!.sources.slice(0, 3))}
                      className="inline-flex items-center gap-1 rounded-md border border-blue-400/30 bg-blue-500/14 px-2 py-1 text-[10.5px] text-blue-200 hover:bg-blue-500/22"
                    >
                      <ExternalLink className="h-2.5 w-2.5" />
                      Open top sources
                    </button>
                  )}
                </div>

                {researchState.report.subtopics.map((st, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-slate-500/12 bg-[#080d18] p-2.5 space-y-1"
                  >
                    <div className="text-[11px] font-medium text-blue-200">{st.title}</div>
                    <p className="text-[11px] leading-relaxed text-slate-300">{st.findings}</p>
                    {st.sourceIds.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {st.sourceIds.map((sid) => {
                          const src = researchState.report!.sources.find((s) => s.id === sid);
                          if (!src || !isSafeHttpUrl(src.url)) return null;
                          return (
                            <button
                              key={sid}
                              type="button"
                              onClick={() => onOpenSource(src.url, true)}
                              className="rounded bg-blue-500/14 px-1.5 py-0.5 font-mono-tabular text-[9.5px] text-blue-300 hover:bg-blue-500/25"
                            >
                              [{sid}] {src.sourceName || 'source'}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}

                {(researchState.report.contradictions.length > 0 ||
                  researchState.report.missingEvidence.length > 0) && (
                  <div className="rounded-lg border border-amber-500/20 bg-amber-950/15 p-2 space-y-1.5 text-[10.5px]">
                    {researchState.report.contradictions.length > 0 && (
                      <div>
                        <div className="font-medium text-amber-200">Contradictions</div>
                        <ul className="mt-0.5 space-y-0.5 text-amber-100/90">
                          {researchState.report.contradictions.map((c, i) => (
                            <li key={i}>• {c}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {researchState.report.missingEvidence.length > 0 && (
                      <div>
                        <div className="font-medium text-slate-300">Missing evidence</div>
                        <ul className="mt-0.5 space-y-0.5 text-slate-400">
                          {researchState.report.missingEvidence.map((m, i) => (
                            <li key={i}>• {m}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

                {researchState.report.sources.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[10.5px] font-medium text-slate-400">
                      Citations &amp; sources ({researchState.report.sources.length})
                    </div>
                    {researchState.report.sources.map((s) => (
                      <SourceRow key={s.url} source={s} onOpen={onOpenSource} />
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
