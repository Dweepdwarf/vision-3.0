import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  Globe,
  Home,
  Info,
  Loader2,
  Lock,
  Maximize2,
  Minimize2,
  Plus,
  RotateCw,
  Search,
  ShieldAlert,
  Sparkles,
  Star,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  AISearchResult,
  BookmarkItem,
  BrowserSearchPayload,
  BrowserSettings,
  BrowserTab,
  DeepResearchProgressState,
  PageAskAction,
  PageAskResult,
  SearchSourceItem,
  SearchVertical,
} from '../types/vision';
import {
  buildGoogleVerticalUrl,
  isSafeHttpUrl,
  normalizeBrowserInput,
} from '../utils/urlSecurity';
import {
  SearchIntelligencePanel,
  type IntelligenceTabMode,
} from './SearchIntelligencePanel';
import { BrowserAssistantBar } from './BrowserAssistantBar';
import type {
  BrowserTaskPlan,
  PendingConfirmation,
} from '../engine/browser/types';
import type {
  ElectronDownloadSnapshot,
  ElectronPermissionPrompt,
} from '../types/electron';
import type { HistoryItem } from '../types/vision';

interface BrowserPanelProps {
  tabs: BrowserTab[];
  activeTabId: string;
  bookmarks: BookmarkItem[];
  browserSettings: BrowserSettings;
  isFullscreen: boolean;
  displayName: string;
  isElectronMode: boolean;
  hideNativeView: boolean;
  onToggleFullscreen: () => void;
  onSelectTab: (id: string) => void;
  onNewTab: (url?: string) => void;
  onCloseTab: (id: string) => void;
  onNavigateTab: (tabId: string, rawInput: string) => void;
  onBack: (tabId: string) => void;
  onForward: (tabId: string) => void;
  onRefresh: (tabId: string) => void;
  onStop: (tabId: string) => void;
  onHome: (tabId: string) => void;
  onFindInPage: (tabId: string, query: string, forward?: boolean) => void;
  onStopFindInPage: (tabId: string) => void;
  onToggleBookmark: (url: string, title: string) => void;
  onToggleRenderMode: (tabId: string) => void;
  onOpenBrowserSettings: () => void;
  onOpenSecrets: () => void;
  aiOnline: boolean;
  searchResultsByTab: Record<string, BrowserSearchPayload>;
  pageHtmlByTab: Record<
    string,
    {
      title: string;
      description: string;
      textContent: string;
      links: Array<{ text: string; url: string }>;
      status: number;
      favicon?: string;
      iframeBlocked?: boolean;
    }
  >;
  // VISION Search Intelligence props
  intelligenceOpen: boolean;
  intelligenceMode: IntelligenceTabMode;
  onToggleIntelligence: (open: boolean, mode?: IntelligenceTabMode) => void;
  onChangeIntelligenceMode: (mode: IntelligenceTabMode) => void;
  aiSearchResult: AISearchResult | null;
  aiSearchLoading: boolean;
  aiSearchError: string | null;
  onRunAISearch: (query: string, followUpInstruction?: string) => void;
  onOpenAllSources: (sources: SearchSourceItem[]) => void;
  pageAskResult: PageAskResult | null;
  pageAskLoading: boolean;
  pageAskError: string | null;
  onAskAboutPage: (params: {
    action: PageAskAction;
    question?: string;
    selectedParagraph?: string;
  }) => void;
  researchState: DeepResearchProgressState;
  onStartResearch: (objective: string) => void;
  onCancelResearch: () => void;
  // Enhanced browser engine props
  history?: HistoryItem[];
  downloads?: ElectronDownloadSnapshot[];
  permissionPrompt?: ElectronPermissionPrompt | null;
  onRespondPermission?: (reqId: string, granted: boolean) => void;
  onZoomChange?: (tabId: string, factor: number) => void;
  zoomByTab?: Record<string, number>;
  findMatchInfo?: { tabId: string; activeMatchOrdinal: number; matches: number } | null;
  browserTaskPlan?: BrowserTaskPlan | null;
  pendingConfirmations?: PendingConfirmation[];
  onRunBrowserTask?: (prompt: string) => void;
  onStopBrowserTask?: () => void;
  onConfirmBrowserAction?: (confirmationId: string) => void;
  onDenyBrowserAction?: (confirmationId: string) => void;
  onSummarizeActiveTab?: () => void;
  onExplainSelection?: () => void;
  onCompareOpenTabs?: () => void;
  lastAgentReply?: string | null;
  lastAgentNote?: string | null;
  onClearAgentReply?: () => void;
}

function TabFavicon({ src, isLoading }: { src?: string; isLoading?: boolean }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (isLoading) {
    return <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-blue-400" />;
  }
  if (src && !failed) {
    return (
      <img
        src={src}
        alt=""
        width={14}
        height={14}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="h-3.5 w-3.5 shrink-0 rounded-[2px] object-contain"
      />
    );
  }
  return <Globe className="h-3.5 w-3.5 shrink-0 text-blue-300/80" />;
}

function HighlightedText({
  text,
  query,
  activeMatchIndex,
}: {
  text: string;
  query: string;
  activeMatchIndex: number;
}) {
  const trimmed = query.trim();
  if (!trimmed) return <>{text}</>;

  const lowerText = text.toLowerCase();
  const lowerQuery = trimmed.toLowerCase();
  const parts: Array<{ value: string; isMatch: boolean; matchIdx?: number }> = [];
  let cursor = 0;
  let matchIdx = 0;

  while (cursor < text.length) {
    const found = lowerText.indexOf(lowerQuery, cursor);
    if (found === -1) {
      parts.push({ value: text.slice(cursor), isMatch: false });
      break;
    }
    if (found > cursor) {
      parts.push({ value: text.slice(cursor, found), isMatch: false });
    }
    parts.push({
      value: text.slice(found, found + trimmed.length),
      isMatch: true,
      matchIdx,
    });
    matchIdx += 1;
    cursor = found + trimmed.length;
  }

  return (
    <>
      {parts.map((part, idx) =>
        part.isMatch ? (
          <mark
            key={idx}
            data-match-idx={part.matchIdx}
            className={`rounded-[2px] px-0.5 ${
              part.matchIdx === activeMatchIndex
                ? 'bg-blue-500 text-white'
                : 'bg-blue-400/30 text-blue-100'
            }`}
          >
            {part.value}
          </mark>
        ) : (
          <span key={idx}>{part.value}</span>
        ),
      )}
    </>
  );
}

export function BrowserPanel({
  tabs,
  activeTabId,
  bookmarks,
  browserSettings,
  isFullscreen,
  displayName,
  isElectronMode,
  hideNativeView,
  onToggleFullscreen,
  onSelectTab,
  onNewTab,
  onCloseTab,
  onNavigateTab,
  onBack,
  onForward,
  onRefresh,
  onStop,
  onHome,
  onFindInPage,
  onStopFindInPage,
  onToggleBookmark,
  onToggleRenderMode,
  onOpenBrowserSettings,
  onOpenSecrets,
  aiOnline,
  searchResultsByTab,
  pageHtmlByTab,
  intelligenceOpen,
  intelligenceMode,
  onToggleIntelligence,
  onChangeIntelligenceMode,
  aiSearchResult,
  aiSearchLoading,
  aiSearchError,
  onRunAISearch,
  onOpenAllSources,
  pageAskResult,
  pageAskLoading,
  pageAskError,
  onAskAboutPage,
  researchState,
  onStartResearch,
  onCancelResearch,
  history = [],
  downloads = [],
  permissionPrompt = null,
  onRespondPermission,
  onZoomChange,
  zoomByTab = {},
  findMatchInfo = null,
  browserTaskPlan = null,
  pendingConfirmations = [],
  onRunBrowserTask,
  onStopBrowserTask,
  onConfirmBrowserAction,
  onDenyBrowserAction,
  onSummarizeActiveTab,
  onExplainSelection,
  onCompareOpenTabs,
  lastAgentReply = null,
  lastAgentNote = null,
  onClearAgentReply,
}: BrowserPanelProps) {
  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];
  const [addressValue, setAddressValue] = useState(activeTab?.displayUrl ?? '');
  const [startSearch, setStartSearch] = useState('');
  const [startMode, setStartMode] = useState<'google' | 'ai'>('google');
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [downloadsOpen, setDownloadsOpen] = useState(false);

  // Live Google search autocomplete state
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [suggestIdx, setSuggestIdx] = useState(-1);
  const addressFocusedRef = useRef(false);

  const viewAnchorRef = useRef<HTMLDivElement | null>(null);
  const addressInputRef = useRef<HTMLInputElement | null>(null);
  const findInputRef = useRef<HTMLInputElement | null>(null);
  const readerContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setAddressValue(activeTab?.url === 'about:vision' ? '' : (activeTab?.url ?? ''));
    if (addressInputRef.current) {
      addressInputRef.current.scrollLeft = 0;
    }
  }, [activeTab?.id, activeTab?.url]);

  // Keep native Electron WebContentsView aligned with the browser panel slot
  useEffect(() => {
    if (!isElectronMode || !window.visionBrowser) return;
    const bridge = window.visionBrowser;
    const shouldShow =
      Boolean(activeTab) &&
      activeTab.url !== 'about:vision' &&
      !activeTab.error &&
      !hideNativeView &&
      !historyOpen &&
      !downloadsOpen;

    if (!shouldShow) {
      void bridge.setVisible(false);
      return;
    }

    const syncBounds = () => {
      const el = viewAnchorRef.current;
      if (!el) {
        void bridge.setVisible(false);
        return;
      }
      const rect = el.getBoundingClientRect();
      if (rect.width < 20 || rect.height < 20) {
        void bridge.setVisible(false);
        return;
      }
      void bridge.setBounds({
        x: Math.round(rect.left),
        y: Math.round(rect.top),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      });
      void bridge.setVisible(true);
    };

    syncBounds();
    const ro = new ResizeObserver(syncBounds);
    if (viewAnchorRef.current) ro.observe(viewAnchorRef.current);
    window.addEventListener('resize', syncBounds);
    window.addEventListener('scroll', syncBounds, true);

    return () => {
      ro.disconnect();
      window.removeEventListener('resize', syncBounds);
      window.removeEventListener('scroll', syncBounds, true);
    };
  }, [
    isElectronMode,
    activeTab?.id,
    activeTab?.url,
    activeTab?.error,
    hideNativeView,
    isFullscreen,
    findOpen,
    intelligenceOpen,
    historyOpen,
    downloadsOpen,
    permissionPrompt?.id,
  ]);

  // Debounced Google autocomplete suggestions when typing in address bar
  useEffect(() => {
    if (!addressFocusedRef.current) return;
    const trimmed = addressValue.trim();
    if (trimmed.length < 2 || /^https?:\/\//i.test(trimmed)) {
      setSuggestions([]);
      setSuggestOpen(false);
      return;
    }
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/browser/suggest?q=${encodeURIComponent(trimmed)}`);
        if (!res.ok) return;
        const json = (await res.json()) as { suggestions?: string[] };
        const items = Array.isArray(json.suggestions) ? json.suggestions : [];
        if (addressFocusedRef.current && items.length > 0) {
          setSuggestions(items);
          setSuggestOpen(true);
          setSuggestIdx(-1);
        } else {
          setSuggestions([]);
          setSuggestOpen(false);
        }
      } catch {
        setSuggestions([]);
        setSuggestOpen(false);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [addressValue]);

  // Hide native view when unmounting
  useEffect(() => {
    if (!isElectronMode || !window.visionBrowser) return;
    return () => {
      void window.visionBrowser?.setVisible(false);
    };
  }, [isElectronMode]);

  const fetchedPage = activeTab ? pageHtmlByTab[activeTab.id] : undefined;
  const searchData = activeTab ? searchResultsByTab[activeTab.id] : undefined;

  const readerMatchCount = useMemo(() => {
    const q = findQuery.trim().toLowerCase();
    if (!q || isElectronMode || !fetchedPage?.textContent) return 0;
    const text = fetchedPage.textContent.toLowerCase();
    let count = 0;
    let pos = 0;
    while (pos < text.length) {
      const found = text.indexOf(q, pos);
      if (found === -1) break;
      count += 1;
      pos = found + q.length;
    }
    return count;
  }, [findQuery, isElectronMode, fetchedPage?.textContent]);

  useEffect(() => {
    setActiveMatchIdx(0);
  }, [findQuery, activeTab?.id]);

  useEffect(() => {
    if (isElectronMode || !findOpen || !findQuery.trim() || !readerContainerRef.current) return;
    const activeMark = readerContainerRef.current.querySelector<HTMLElement>(
      `mark[data-match-idx="${activeMatchIdx}"]`,
    );
    activeMark?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [activeMatchIdx, findOpen, findQuery, isElectronMode]);

  if (!activeTab) return null;

  const isBookmarked = bookmarks.some((b) => b.url === activeTab.url);
  const canGoBack = activeTab.canGoBack ?? activeTab.historyIndex > 0;
  const canGoForward = activeTab.canGoForward ?? activeTab.historyIndex < activeTab.history.length - 1;
  const isHttps = activeTab.url.startsWith('https://');
  const isBlockedFrame = Boolean(activeTab.iframeBlocked ?? fetchedPage?.iframeBlocked);

  const handleAddressSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const target = addressValue.trim();
    if (!target) {
      onHome(activeTab.id);
      return;
    }
    onNavigateTab(activeTab.id, normalizeBrowserInput(target, browserSettings.searchEngine));
  };

  const toggleFindBar = () => {
    setFindOpen((prev) => {
      const next = !prev;
      if (next) {
        setTimeout(() => findInputRef.current?.focus(), 0);
      } else {
        setFindQuery('');
        onStopFindInPage(activeTab.id);
      }
      return next;
    });
  };

  const handleFindStep = (forward: boolean) => {
    const q = findQuery.trim();
    if (!q) return;
    if (isElectronMode) {
      onFindInPage(activeTab.id, q, forward);
    } else if (readerMatchCount > 0) {
      setActiveMatchIdx((prev) =>
        forward ? (prev + 1) % readerMatchCount : (prev - 1 + readerMatchCount) % readerMatchCount,
      );
    }
  };

  return (
    <section
      aria-label="Integrated browser"
      className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-400/14 bg-[#05080f]"
    >
      {/* Rounded Tab Bar matching reference */}
      <div className="flex h-11 items-center gap-1.5 bg-[#080c14] px-2.5 pt-1.5">
        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto no-scrollbar">
          {tabs.map((tab) => {
            const active = tab.id === activeTab.id;
            return (
              <div
                key={tab.id}
                className={`group flex h-8 max-w-[180px] shrink-0 items-center gap-2 rounded-t-xl rounded-b-md border px-3 text-xs transition-colors ${
                  active
                    ? 'border-slate-500/20 bg-[#101624] text-slate-100'
                    : 'border-transparent bg-transparent text-slate-400 hover:bg-slate-800/45 hover:text-slate-200'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectTab(tab.id)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  <TabFavicon src={tab.favicon} isLoading={tab.isLoading} />
                  <span className="truncate font-medium">{tab.title || 'New Tab'}</span>
                </button>
                {tabs.length > 1 && (
                  <button
                    type="button"
                    aria-label={`Close tab ${tab.title}`}
                    onClick={() => onCloseTab(tab.id)}
                    className="rounded p-0.5 text-slate-500 hover:bg-slate-700/70 hover:text-slate-200"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            );
          })}
          <button
            type="button"
            onClick={() => onNewTab('about:vision')}
            aria-label="New browser tab"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-800/60 hover:text-slate-100"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={onToggleFullscreen}
          aria-label={isFullscreen ? 'Exit browser fullscreen' : 'Fullscreen browser'}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800/60 hover:text-slate-100"
          title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen browser'}
        >
          {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
        </button>
      </div>

      {/* Navigation & Pill Address Bar */}
      <div className="flex h-11 items-center gap-0.5 border-b border-slate-500/12 bg-[#080c14] px-2 pb-1">
        <button
          type="button"
          onClick={() => onBack(activeTab.id)}
          disabled={!canGoBack}
          aria-label="Browser back"
          title="Back"
          className="flex h-6.5 w-6.5 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-800/70 hover:text-slate-100 disabled:pointer-events-none disabled:opacity-30"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onForward(activeTab.id)}
          disabled={!canGoForward}
          aria-label="Browser forward"
          title="Forward"
          className="flex h-6.5 w-6.5 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-800/70 hover:text-slate-100 disabled:pointer-events-none disabled:opacity-30"
        >
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
        {activeTab.isLoading ? (
          <button
            type="button"
            onClick={() => onStop(activeTab.id)}
            aria-label="Stop loading"
            title="Stop loading"
            className="flex h-6.5 w-6.5 shrink-0 items-center justify-center rounded-full text-blue-300 hover:bg-slate-800/70 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onRefresh(activeTab.id)}
            aria-label="Refresh page"
            title="Reload"
            className="flex h-6.5 w-6.5 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-800/70 hover:text-slate-100"
          >
            <RotateCw className="h-3.5 w-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={() => onHome(activeTab.id)}
          aria-label="Browser home"
          title="Home"
          className="flex h-6.5 w-6.5 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-800/70 hover:text-slate-100"
        >
          <Home className="h-3.5 w-3.5" />
        </button>

        <form onSubmit={handleAddressSubmit} className="relative mx-0.5 flex min-w-0 flex-1 items-center">
          {isHttps ? (
            <Lock className="pointer-events-none absolute left-2.5 h-3 w-3 text-emerald-400/80" />
          ) : (
            <Globe className="pointer-events-none absolute left-2.5 h-3 w-3 text-slate-400" />
          )}
          <input
            ref={addressInputRef}
            type="text"
            value={addressValue}
            onFocus={() => {
              addressFocusedRef.current = true;
            }}
            onChange={(e) => setAddressValue(e.target.value)}
            onKeyDown={(e) => {
              if (!suggestOpen || suggestions.length === 0) return;
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSuggestIdx((prev) => (prev + 1) % suggestions.length);
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSuggestIdx((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
              } else if (e.key === 'Escape') {
                setSuggestOpen(false);
                setSuggestIdx(-1);
              } else if (e.key === 'Enter' && suggestIdx >= 0) {
                e.preventDefault();
                const picked = suggestions[suggestIdx];
                setAddressValue(picked);
                setSuggestOpen(false);
                onNavigateTab(activeTab.id, normalizeBrowserInput(picked, browserSettings.searchEngine));
              }
            }}
            onBlur={(e) => {
              addressFocusedRef.current = false;
              e.currentTarget.scrollLeft = 0;
              window.setTimeout(() => setSuggestOpen(false), 140);
            }}
            placeholder={`Search ${browserSettings.searchEngine === 'google' ? 'Google' : browserSettings.searchEngine} or enter URL`}
            aria-label="Browser address bar"
            autoComplete="off"
            className="h-8 w-full rounded-full border border-slate-500/22 bg-[#04070d] pl-7 pr-2.5 font-mono-tabular text-[11px] text-slate-200 placeholder-slate-500 outline-none focus:border-blue-400/50"
          />
          {suggestOpen && suggestions.length > 0 && (
            <ul
              role="listbox"
              aria-label="Search suggestions"
              className="absolute left-0 right-0 top-9 z-30 overflow-hidden rounded-xl border border-slate-500/25 bg-[#080e1a] py-1 shadow-xl"
            >
              {suggestions.map((item, idx) => (
                <li key={item} role="option" aria-selected={idx === suggestIdx}>
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setAddressValue(item);
                      setSuggestOpen(false);
                      onNavigateTab(
                        activeTab.id,
                        normalizeBrowserInput(item, browserSettings.searchEngine),
                      );
                    }}
                    className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-[11.5px] transition-colors ${
                      idx === suggestIdx
                        ? 'bg-blue-500/20 text-white'
                        : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                    }`}
                  >
                    <Search className="h-3 w-3 shrink-0 text-slate-500" />
                    <span className="truncate">{item}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </form>

        <button
          type="button"
          onClick={() => onToggleIntelligence(!intelligenceOpen, activeTab.url !== 'about:vision' && !searchData ? 'page_ask' : 'ai_search')}
          aria-label="Toggle VISION search intelligence"
          title="VISION AI Search, Ask Page & Deep Research"
          className={`flex h-6.5 items-center gap-1 shrink-0 rounded-full px-2 text-[10.5px] font-medium transition-colors ${
            intelligenceOpen
              ? 'bg-indigo-500/25 text-indigo-100 border border-indigo-400/35'
              : 'text-indigo-300/90 hover:bg-slate-800/70 hover:text-indigo-100 border border-transparent'
          }`}
        >
          <Sparkles className="h-3 w-3" />
          <span className="hidden sm:inline">VISION</span>
        </button>

        <button
          type="button"
          onClick={toggleFindBar}
          aria-label="Find in page"
          title="Find in page"
          className={`flex h-6.5 w-6.5 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-slate-800/70 hover:text-slate-100 ${
            findOpen ? 'bg-blue-500/20 text-blue-300' : 'text-slate-400'
          }`}
        >
          <Search className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={() =>
            activeTab.url !== 'about:vision' &&
            onToggleBookmark(activeTab.url, activeTab.title || activeTab.url)
          }
          disabled={activeTab.url === 'about:vision'}
          aria-label={isBookmarked ? 'Remove bookmark' : 'Bookmark current page'}
          title={isBookmarked ? 'Remove bookmark' : 'Bookmark page'}
          className="flex h-6.5 w-6.5 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-800/70 hover:text-blue-300 disabled:opacity-30"
        >
          <Star className={`h-3.5 w-3.5 ${isBookmarked ? 'fill-blue-400 text-blue-400' : ''}`} />
        </button>

        <button
          type="button"
          onClick={() => {
            setHistoryOpen((v) => !v);
            setDownloadsOpen(false);
          }}
          aria-label="Browser history"
          title="History"
          className={`flex h-6.5 w-6.5 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-slate-800/70 hover:text-slate-100 ${
            historyOpen ? 'bg-blue-500/20 text-blue-300' : 'text-slate-400'
          }`}
        >
          <Clock className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={() => {
            setDownloadsOpen((v) => !v);
            setHistoryOpen(false);
          }}
          aria-label="Downloads"
          title="Downloads"
          className={`relative flex h-6.5 w-6.5 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-slate-800/70 hover:text-slate-100 ${
            downloadsOpen ? 'bg-blue-500/20 text-blue-300' : 'text-slate-400'
          }`}
        >
          <Download className="h-3.5 w-3.5" />
          {downloads.some((d) => d.state === 'progressing') && (
            <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-blue-400" />
          )}
        </button>

        {isFullscreen ? (
          <div className="flex shrink-0 items-center rounded-full border border-slate-500/18 bg-[#050912] px-0.5">
            <button
              type="button"
              onClick={() => onZoomChange?.(activeTab.id, (zoomByTab[activeTab.id] ?? 1) - 0.1)}
              aria-label="Zoom out"
              title="Zoom out"
              className="flex h-5.5 w-5.5 items-center justify-center rounded-full text-slate-400 hover:text-white"
            >
              <ZoomOut className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => onZoomChange?.(activeTab.id, 1)}
              title="Reset zoom"
              className="px-1 font-mono-tabular text-[9.5px] text-slate-400 hover:text-white"
            >
              {Math.round((zoomByTab[activeTab.id] ?? 1) * 100)}%
            </button>
            <button
              type="button"
              onClick={() => onZoomChange?.(activeTab.id, (zoomByTab[activeTab.id] ?? 1) + 0.1)}
              aria-label="Zoom in"
              title="Zoom in"
              className="flex h-5.5 w-5.5 items-center justify-center rounded-full text-slate-400 hover:text-white"
            >
              <ZoomIn className="h-3 w-3" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              const cur = zoomByTab[activeTab.id] ?? 1;
              const next = cur >= 1.25 ? 0.9 : cur >= 1.1 ? 1.25 : cur >= 1 ? 1.1 : 1;
              onZoomChange?.(activeTab.id, next);
            }}
            aria-label="Cycle zoom"
            title="Cycle page zoom (90% / 100% / 110% / 125%)"
            className="hidden sm:flex h-6 shrink-0 items-center rounded-full border border-slate-500/18 bg-[#050912] px-1.5 font-mono-tabular text-[9.5px] text-slate-400 hover:text-white"
          >
            {Math.round((zoomByTab[activeTab.id] ?? 1) * 100)}%
          </button>
        )}

        <button
          type="button"
          onClick={onOpenBrowserSettings}
          aria-label="Browser settings"
          title="Browser settings"
          className="ml-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 text-[10px] font-semibold text-white hover:opacity-90"
        >
          {(displayName || 'U').slice(0, 1).toUpperCase()}
        </button>
      </div>

      {/* Site Permission Request Banner (Electron desktop mode) */}
      {permissionPrompt && onRespondPermission && (
        <div className="flex items-center justify-between gap-2 border-b border-amber-400/25 bg-amber-950/35 px-3 py-1.5 text-[11px] text-amber-100">
          <div className="flex min-w-0 items-center gap-1.5">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-amber-300" />
            <span className="truncate">
              <strong>{permissionPrompt.origin}</strong> requests <strong>{permissionPrompt.permission}</strong> permission.
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => onRespondPermission(permissionPrompt.id, true)}
              className="rounded border border-emerald-400/35 bg-emerald-500/20 px-2 py-0.5 text-[10.5px] font-medium text-emerald-100 hover:bg-emerald-500/30"
            >
              Allow
            </button>
            <button
              type="button"
              onClick={() => onRespondPermission(permissionPrompt.id, false)}
              className="rounded border border-slate-500/30 bg-slate-900/60 px-2 py-0.5 text-[10.5px] text-slate-300 hover:text-white"
            >
              Deny
            </button>
          </div>
        </div>
      )}

      {/* History Drawer */}
      {historyOpen && (
        <div className="max-h-56 overflow-y-auto border-b border-slate-500/16 bg-[#070b14] px-3 py-2">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-medium text-slate-300">History</span>
            <button
              type="button"
              onClick={() => setHistoryOpen(false)}
              className="rounded p-0.5 text-slate-500 hover:text-slate-200"
              aria-label="Close history"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          {history.length === 0 ? (
            <p className="py-2 text-[11px] text-slate-500">No browsing history yet.</p>
          ) : (
            <div className="space-y-1">
              {history.slice(0, 30).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setHistoryOpen(false);
                    onNavigateTab(activeTab.id, item.url);
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1 text-left text-[11px] hover:bg-slate-800/60"
                >
                  <span className="truncate font-medium text-slate-200">{item.title || item.url}</span>
                  <span className="shrink-0 font-mono-tabular text-[10px] text-slate-500">
                    {item.url.replace(/^https?:\/\//, '').split('/')[0]}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Downloads Drawer */}
      {downloadsOpen && (
        <div className="max-h-56 overflow-y-auto border-b border-slate-500/16 bg-[#070b14] px-3 py-2">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-medium text-slate-300">Downloads</span>
            <button
              type="button"
              onClick={() => setDownloadsOpen(false)}
              className="rounded p-0.5 text-slate-500 hover:text-slate-200"
              aria-label="Close downloads"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          {!isElectronMode ? (
            <p className="py-2 text-[11px] text-slate-400">
              Managed downloads require the VISION desktop application (<code className="font-mono-tabular text-slate-200">npm run desktop</code>).
            </p>
          ) : downloads.length === 0 ? (
            <p className="py-2 text-[11px] text-slate-500">No downloads yet.</p>
          ) : (
            <div className="space-y-1.5">
              {downloads.map((d) => (
                <div
                  key={d.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-500/12 bg-[#0a1020] px-2.5 py-1.5 text-[11px]"
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium text-slate-200">{d.filename}</div>
                    <div className="font-mono-tabular text-[10px] text-slate-500">
                      {d.state} · {Math.round(d.receivedBytes / 1024)} KB
                      {d.totalBytes > 0 ? ` / ${Math.round(d.totalBytes / 1024)} KB` : ''}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Collapsible Find-in-page bar */}
      {findOpen && (
        <div className="flex h-9 items-center gap-1.5 border-b border-slate-500/12 bg-[#070b13] px-3 text-xs">
          <Search className="h-3.5 w-3.5 shrink-0 text-slate-500" />
          <input
            ref={findInputRef}
            type="text"
            value={findQuery}
            onChange={(e) => {
              const next = e.target.value;
              setFindQuery(next);
              if (isElectronMode) {
                if (next.trim()) onFindInPage(activeTab.id, next, true);
                else onStopFindInPage(activeTab.id);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleFindStep(!e.shiftKey);
              } else if (e.key === 'Escape') {
                toggleFindBar();
              }
            }}
            placeholder="Find in page..."
            aria-label="Find in page query"
            className="min-w-0 flex-1 bg-transparent text-xs text-slate-200 placeholder-slate-500 outline-none"
          />
          {findQuery.trim() && (
            <span className="font-mono-tabular text-[10.5px] text-slate-500">
              {isElectronMode
                ? findMatchInfo && findMatchInfo.tabId === activeTab.id
                  ? `${findMatchInfo.activeMatchOrdinal}/${findMatchInfo.matches}`
                  : ''
                : readerMatchCount > 0
                  ? `${activeMatchIdx + 1}/${readerMatchCount}`
                  : '0'}
            </span>
          )}
          <button
            type="button"
            onClick={() => handleFindStep(false)}
            aria-label="Previous match"
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
          >
            <ChevronUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleFindStep(true)}
            aria-label="Next match"
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={toggleFindBar}
            aria-label="Close find bar"
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Collapsible VISION AI Search / Ask Page / Deep Research Panel */}
      {intelligenceOpen && (
        <SearchIntelligencePanel
          mode={intelligenceMode}
          onChangeMode={onChangeIntelligenceMode}
          onClose={() => onToggleIntelligence(false)}
          aiOnline={aiOnline}
          onOpenSecrets={onOpenSecrets}
          activeUrl={activeTab.url}
          activeTitle={activeTab.title}
          currentQuery={searchData?.query ?? ''}
          aiSearchResult={aiSearchResult}
          aiSearchLoading={aiSearchLoading}
          aiSearchError={aiSearchError}
          onRunAISearch={onRunAISearch}
          onOpenSource={(url, newTab) => {
            if (!isSafeHttpUrl(url)) return;
            if (newTab) onNewTab(url);
            else onNavigateTab(activeTab.id, url);
          }}
          onOpenAllSources={onOpenAllSources}
          pageAskResult={pageAskResult}
          pageAskLoading={pageAskLoading}
          pageAskError={pageAskError}
          onAskAboutPage={onAskAboutPage}
          researchState={researchState}
          onStartResearch={onStartResearch}
          onCancelResearch={onCancelResearch}
        />
      )}

      {/* Viewport */}
      <div className="relative min-h-0 flex-1 overflow-hidden bg-[#03050a]">
        {activeTab.url === 'about:vision' ? (
          <div className="vision-scroll flex h-full flex-col items-center justify-center overflow-y-auto px-6 py-8">
            <div className="w-full max-w-md space-y-5">
              <div className="space-y-1.5 text-center">
                <h2 className="font-display text-xl font-medium tracking-[0.06em] text-white">
                  Browser
                </h2>
                <p className="text-xs text-slate-400">
                  {isElectronMode
                    ? 'Embedded Chromium is active. Google Search and websites open directly inside VISION.'
                    : 'Google Search default, live web results, and VISION AI Search intelligence inside VISION.'}
                </p>
              </div>

              <div className="flex items-center justify-center gap-1 rounded-full border border-slate-500/18 bg-[#070b14] p-0.5 text-[11px] w-fit mx-auto">
                <button
                  type="button"
                  onClick={() => setStartMode('google')}
                  className={`rounded-full px-3 py-1 font-medium transition-colors ${
                    startMode === 'google'
                      ? 'bg-blue-500/22 text-blue-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Google Search
                </button>
                <button
                  type="button"
                  onClick={() => setStartMode('ai')}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-medium transition-colors ${
                    startMode === 'ai'
                      ? 'bg-indigo-500/25 text-indigo-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Sparkles className="h-3 w-3" />
                  AI Search
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const q = startSearch.trim();
                  if (!q) return;
                  if (startMode === 'ai') {
                    onNavigateTab(activeTab.id, q);
                    onToggleIntelligence(true, 'ai_search');
                    onRunAISearch(q);
                  } else {
                    onNavigateTab(activeTab.id, q);
                  }
                }}
                className="relative"
              >
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  value={startSearch}
                  onChange={(e) => setStartSearch(e.target.value)}
                  placeholder={
                    startMode === 'ai'
                      ? 'Ask VISION to search & synthesize sources...'
                      : 'Search Google or enter a domain...'
                  }
                  aria-label="Browser start search"
                  className="h-10 w-full rounded-full border border-slate-500/22 bg-[#080e1a] pl-10 pr-4 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-blue-400/50"
                />
              </form>

              <div>
                <div className="mb-2.5 text-[11px] font-medium text-slate-500">Bookmarks</div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {bookmarks.map((bm) => (
                    <button
                      key={bm.id}
                      type="button"
                      onClick={() => onNavigateTab(activeTab.id, bm.url)}
                      className="flex flex-col items-start rounded-xl border border-slate-500/14 bg-[#090f1d] px-3 py-2.5 text-left transition-colors hover:border-blue-400/35 hover:bg-[#10182d]"
                    >
                      <span className="w-full truncate text-xs font-medium text-slate-200">
                        {bm.title}
                      </span>
                      <span className="mt-0.5 w-full truncate font-mono-tabular text-[10px] text-slate-500">
                        {bm.url.replace(/^https?:\/\//, '').split('/')[0]}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        ) : activeTab.error ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
            <p className="text-sm font-medium text-slate-200">Unable to load this page</p>
            <p className="max-w-sm text-xs text-slate-400">{activeTab.error}</p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onRefresh(activeTab.id)}
                className="rounded-lg border border-slate-500/25 bg-[#0e1528] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
              >
                Retry
              </button>
              <button
                type="button"
                onClick={() => onHome(activeTab.id)}
                className="rounded-lg border border-slate-500/20 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800/70"
              >
                Home
              </button>
            </div>
          </div>
        ) : isElectronMode ? (
          <div
            ref={viewAnchorRef}
            data-testid="electron-browser-host"
            className="flex h-full w-full items-center justify-center bg-[#03050a]"
          >
            {hideNativeView && (
              <span className="text-xs text-slate-500">
                Browser view paused while dialog is open.
              </span>
            )}
          </div>
        ) : activeTab.isLoading ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-slate-400">
            <Loader2 className="h-5 w-5 animate-spin text-blue-400" />
            <span className="max-w-[80%] truncate text-xs">Loading {activeTab.url}...</span>
            <button
              type="button"
              onClick={() => onStop(activeTab.id)}
              className="rounded-lg border border-slate-500/25 px-3 py-1 text-[11px] text-slate-300 hover:bg-slate-800/70"
            >
              Stop loading
            </button>
          </div>
        ) : searchData ? (
          <div className="vision-scroll h-full space-y-3 overflow-y-auto px-4 py-3.5">
            <div className="space-y-2.5 border-b border-slate-500/12 pb-2.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-medium text-slate-100">
                    {searchData.query}
                  </h3>
                  <p className="text-[10.5px] text-slate-500">
                    {searchData.results.length} results · {searchData.providerLabel}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onToggleIntelligence(true, 'ai_search');
                      onRunAISearch(searchData.query);
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-indigo-400/30 bg-indigo-500/15 px-2 py-1 text-[10.5px] font-medium text-indigo-200 hover:bg-indigo-500/25"
                  >
                    <Sparkles className="h-3 w-3" />
                    AI Search
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onToggleIntelligence(true, 'deep_research');
                      onStartResearch(searchData.query);
                    }}
                    className="rounded-md border border-slate-500/20 px-2 py-1 text-[10.5px] text-slate-300 hover:text-white"
                  >
                    Deep Research
                  </button>
                  <button
                    type="button"
                    onClick={() => onRefresh(activeTab.id)}
                    aria-label="Refresh search results"
                    className="inline-flex items-center rounded-md border border-slate-500/20 p-1 text-slate-300 hover:text-white"
                  >
                    <RotateCw className="h-3 w-3" />
                  </button>
                </div>
              </div>

              {/* Google Search Vertical Tabs */}
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'images', label: 'Images' },
                    { id: 'news', label: 'News' },
                    { id: 'videos', label: 'Videos' },
                    { id: 'maps', label: 'Maps' },
                  ] as Array<{ id: SearchVertical; label: string }>
                ).map((v) => {
                  const active = (searchData.vertical || 'all') === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() =>
                        onNavigateTab(activeTab.id, buildGoogleVerticalUrl(searchData.query, v.id))
                      }
                      className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-blue-500/20 text-blue-200 border border-blue-400/30'
                          : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200 border border-transparent'
                      }`}
                    >
                      {v.label}
                    </button>
                  );
                })}
              </div>

              {searchData.note && (
                <div className="flex items-start gap-1.5 rounded-lg border border-slate-500/14 bg-[#070c17] px-2.5 py-1.5 text-[10.5px] leading-relaxed text-slate-400">
                  <Info className="mt-0.5 h-3 w-3 shrink-0 text-blue-400/80" />
                  <span>{searchData.note}</span>
                </div>
              )}
            </div>

            {searchData.error && <p className="text-xs text-amber-300">{searchData.error}</p>}
            {searchData.results.length === 0 ? (
              <p className="text-xs text-slate-400">
                No results were returned for this query. Try a different search term above.
              </p>
            ) : searchData.vertical === 'images' && searchData.results.some((r) => r.thumbnailUrl || r.imageUrl) ? (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {searchData.results.map((r) => {
                  const img = r.thumbnailUrl || r.imageUrl;
                  if (!isSafeHttpUrl(r.url)) return null;
                  return (
                    <button
                      key={r.url}
                      type="button"
                      onClick={() => onNavigateTab(activeTab.id, r.url)}
                      className="group overflow-hidden rounded-xl border border-slate-500/14 bg-[#0a1020] text-left transition-colors hover:border-blue-400/35"
                    >
                      {img && isSafeHttpUrl(img) ? (
                        <img
                          src={img}
                          alt={r.title}
                          referrerPolicy="no-referrer"
                          className="h-28 w-full object-cover bg-[#04070d]"
                        />
                      ) : (
                        <div className="flex h-28 items-center justify-center bg-[#04070d] text-[10px] text-slate-500">
                          No preview
                        </div>
                      )}
                      <div className="p-2">
                        <div className="truncate text-[11px] font-medium text-slate-200 group-hover:text-blue-200">
                          {r.title}
                        </div>
                        <div className="truncate text-[10px] text-slate-500">{r.sourceName}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-2.5">
                {searchData.results.map((r, idx) => {
                  if (!isSafeHttpUrl(r.url)) return null;
                  return (
                    <article
                      key={`${r.url}-${idx}`}
                      className="rounded-xl border border-slate-500/12 bg-[#0a1020] p-3 transition-colors hover:border-blue-400/30"
                    >
                      <div className="flex items-start gap-2.5">
                        {r.thumbnailUrl && isSafeHttpUrl(r.thumbnailUrl) && (
                          <img
                            src={r.thumbnailUrl}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="h-14 w-20 shrink-0 rounded-lg object-cover bg-[#04070d]"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono-tabular text-[10px] text-slate-500">
                              [{r.id ?? idx + 1}]
                            </span>
                            <button
                              type="button"
                              onClick={() => onNavigateTab(activeTab.id, r.url)}
                              className="truncate text-left text-[13px] font-medium text-blue-300 hover:text-blue-200 hover:underline"
                            >
                              {r.title}
                            </button>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[10.5px] text-slate-500">
                            <span className="truncate font-mono-tabular max-w-[280px]">{r.url}</span>
                            {r.publishedDate && (
                              <span className="text-slate-400">· {r.publishedDate}</span>
                            )}
                            {r.duration && <span className="text-slate-400">· {r.duration}</span>}
                            {typeof r.rating === 'number' && (
                              <span className="text-amber-300">· ★ {r.rating}</span>
                            )}
                          </div>
                          {(r.snippet || r.address) && (
                            <p className="mt-1 text-xs leading-relaxed text-slate-300">
                              {r.address || r.snippet}
                            </p>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        ) : isBlockedFrame ? (
          <div className="vision-scroll flex h-full flex-col items-center justify-center overflow-y-auto px-6 py-8">
            <div className="w-full max-w-md space-y-4 rounded-2xl border border-slate-500/20 bg-[#080e1a] p-5 text-center">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border border-amber-400/25 bg-amber-500/10 text-amber-300">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-sm font-medium text-white">
                  Full browser mode requires the VISION desktop application.
                </h3>
                <p className="text-xs leading-relaxed text-slate-400">
                  <strong className="text-slate-200">
                    {activeTab.url.replace(/^https?:\/\//, '').split('/')[0]}
                  </strong>{' '}
                  protects itself from web iframe embedding (<code className="font-mono-tabular text-slate-300">X-Frame-Options</code> / <code className="font-mono-tabular text-slate-300">CSP frame-ancestors</code>). VISION respects this security policy and does not bypass it.
                </p>
                <p className="text-[11px] leading-relaxed text-slate-400">
                  Run <code className="rounded bg-slate-900 px-1.5 py-0.5 font-mono-tabular text-blue-200">npm run desktop</code> on your computer to open this site natively inside VISION&apos;s embedded Chromium browser with full session login and AI page control.
                </p>
              </div>
              {fetchedPage && fetchedPage.description && (
                <div className="rounded-xl border border-slate-500/14 bg-[#050912] p-3 text-left">
                  <div className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
                    Extracted preview metadata
                  </div>
                  <div className="mt-1 text-xs font-medium text-slate-200">{fetchedPage.title}</div>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
                    {fetchedPage.description}
                  </p>
                </div>
              )}
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onSummarizeActiveTab?.()}
                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-400/35 bg-indigo-500/18 px-3 py-1.5 text-xs font-medium text-indigo-100 hover:bg-indigo-500/28"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Ask VISION about page
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onNavigateTab(
                      activeTab.id,
                      activeTab.url.replace(/^https?:\/\//, '').split('/')[0],
                    )
                  }
                  className="rounded-lg border border-slate-500/25 bg-[#0e1528] px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-800"
                >
                  Search this site
                </button>
                <button
                  type="button"
                  onClick={() => onHome(activeTab.id)}
                  className="rounded-lg border border-slate-500/20 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800/70"
                >
                  Home
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex h-full flex-col">
            <div className="flex items-center justify-between gap-2 border-b border-slate-500/15 bg-[#070b14] px-3 py-1 text-[10.5px] text-slate-400">
              <span className="truncate">
                Web preview mode · Some sites limit embedding or scripts. Run{' '}
                <code className="font-mono-tabular text-slate-200">npm run desktop</code> for embedded Chromium.
              </span>
            </div>
            <iframe
              title={activeTab.title || 'Web page'}
              src={activeTab.url}
              sandbox="allow-scripts allow-forms allow-same-origin"
              referrerPolicy="no-referrer"
              style={{
                zoom: zoomByTab[activeTab.id] ?? 1,
              }}
              className="min-h-0 flex-1 w-full border-0 bg-white"
            />
          </div>
        )}
      </div>

      {/* Compact integrated VISION Browser Assistant Bar */}
      <BrowserAssistantBar
        isElectronMode={isElectronMode}
        activeTitle={activeTab.title || 'New Tab'}
        activeUrl={activeTab.url}
        tabCount={tabs.length}
        aiOnline={aiOnline}
        taskPlan={browserTaskPlan}
        pendingConfirmations={pendingConfirmations}
        onRunPrompt={(p) => onRunBrowserTask?.(p)}
        onSummarizePage={() => onSummarizeActiveTab?.()}
        onExplainSelection={() => onExplainSelection?.()}
        onCompareTabs={() => onCompareOpenTabs?.()}
        onOpenFind={toggleFindBar}
        onFocusSearch={() => addressInputRef.current?.focus()}
        onStopTask={() => onStopBrowserTask?.()}
        onConfirmAction={(id) => onConfirmBrowserAction?.(id)}
        onDenyAction={(id) => onDenyBrowserAction?.(id)}
        lastAgentReply={lastAgentReply}
        lastAgentNote={lastAgentNote}
        onClearReply={onClearAgentReply}
      />
    </section>
  );
}
