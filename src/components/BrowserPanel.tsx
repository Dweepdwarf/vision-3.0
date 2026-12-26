import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronUp,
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
  Star,
  X,
} from 'lucide-react';
import type { BookmarkItem, BrowserSettings, BrowserTab } from '../types/vision';
import { normalizeBrowserInput } from '../utils/urlSecurity';

interface SearchResultItem {
  title: string;
  url: string;
  snippet: string;
}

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
  searchResultsByTab: Record<string, { query: string; results: SearchResultItem[]; error?: string }>;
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
  searchResultsByTab,
  pageHtmlByTab,
}: BrowserPanelProps) {
  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];
  const [addressValue, setAddressValue] = useState(activeTab?.displayUrl ?? '');
  const [startSearch, setStartSearch] = useState('');
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);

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
      !hideNativeView;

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
  }, [isElectronMode, activeTab?.id, activeTab?.url, activeTab?.error, hideNativeView, isFullscreen, findOpen]);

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
            onChange={(e) => setAddressValue(e.target.value)}
            onBlur={(e) => {
              e.currentTarget.scrollLeft = 0;
            }}
            placeholder="Search or enter URL"
            aria-label="Browser address bar"
            className="h-8 w-full rounded-full border border-slate-500/22 bg-[#04070d] pl-7 pr-2.5 font-mono-tabular text-[11px] text-slate-200 placeholder-slate-500 outline-none focus:border-blue-400/50"
          />
        </form>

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
          onClick={onOpenBrowserSettings}
          aria-label="Browser settings"
          title="Browser settings"
          className="ml-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 text-[10px] font-semibold text-white hover:opacity-90"
        >
          {(displayName || 'U').slice(0, 1).toUpperCase()}
        </button>
      </div>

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
          {!isElectronMode && findQuery.trim() && (
            <span className="font-mono-tabular text-[10.5px] text-slate-500">
              {readerMatchCount > 0 ? `${activeMatchIdx + 1}/${readerMatchCount}` : '0'}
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

      {/* Viewport */}
      <div className="relative min-h-0 flex-1 overflow-hidden bg-[#03050a]">
        {activeTab.url === 'about:vision' ? (
          <div className="vision-scroll flex h-full flex-col items-center justify-center overflow-y-auto px-6 py-8">
            <div className="w-full max-w-md space-y-6">
              <div className="space-y-1.5 text-center">
                <h2 className="font-display text-xl font-medium tracking-[0.06em] text-white">
                  Browser
                </h2>
                <p className="text-xs text-slate-400">
                  {isElectronMode
                    ? 'Embedded Chromium is active. Search or open any website inside VISION.'
                    : 'Search the live web or open public sites directly inside VISION.'}
                </p>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!startSearch.trim()) return;
                  onNavigateTab(activeTab.id, startSearch.trim());
                }}
                className="relative"
              >
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  value={startSearch}
                  onChange={(e) => setStartSearch(e.target.value)}
                  placeholder="Search Google or enter a domain..."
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
          <div className="vision-scroll h-full space-y-4 overflow-y-auto px-5 py-4">
            <div className="flex items-center justify-between border-b border-slate-500/12 pb-2.5">
              <div>
                <h3 className="text-sm font-medium text-slate-100">
                  Web search: {searchData.query}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {searchData.results.length} results retrieved inside VISION
                </p>
              </div>
              <button
                type="button"
                onClick={() => onRefresh(activeTab.id)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-500/20 px-2 py-1 text-[11px] text-slate-300 hover:text-white"
              >
                <RotateCw className="h-3 w-3" />
                Refresh
              </button>
            </div>
            {searchData.error && <p className="text-xs text-amber-300">{searchData.error}</p>}
            {searchData.results.length === 0 ? (
              <p className="text-xs text-slate-400">
                No results were returned for this query. Try a different search term above.
              </p>
            ) : (
              <div className="space-y-3">
                {searchData.results.map((r) => (
                  <article
                    key={r.url}
                    className="rounded-xl border border-slate-500/12 bg-[#0a1020] p-3 transition-colors hover:border-blue-400/30"
                  >
                    <button
                      type="button"
                      onClick={() => onNavigateTab(activeTab.id, r.url)}
                      className="text-left text-[13px] font-medium text-blue-300 hover:text-blue-200 hover:underline"
                    >
                      {r.title}
                    </button>
                    <div className="mt-0.5 truncate font-mono-tabular text-[10.5px] text-slate-500">
                      {r.url}
                    </div>
                    {r.snippet && (
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{r.snippet}</p>
                    )}
                  </article>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="flex h-full flex-col">
            {isBlockedFrame && (
              <div className="flex items-center gap-2 border-b border-amber-500/20 bg-amber-950/35 px-3 py-1.5 text-[11px] text-amber-200">
                <Info className="h-3.5 w-3.5 shrink-0" />
                <span className="min-w-0 truncate">
                  This site blocks web iframe embedding (X-Frame-Options/CSP). Run{' '}
                  <code className="font-mono-tabular text-amber-100">npm run desktop</code> for embedded Chromium.
                </span>
              </div>
            )}
            <iframe
              title={activeTab.title || 'Web page'}
              src={activeTab.url}
              sandbox="allow-scripts allow-forms allow-same-origin"
              referrerPolicy="no-referrer"
              className="min-h-0 flex-1 w-full border-0 bg-white"
            />
          </div>
        )}
      </div>
    </section>
  );
}
