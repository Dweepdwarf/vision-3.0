import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Globe, MessageSquare, Minus, ShieldAlert, Square, X } from 'lucide-react';
import type {
  AIProviderId,
  BookmarkItem,
  BrowserTab,
  ChatAttachment,
  ChatMessage,
  ColorPresetId,
  Conversation,
  DisintegrationMode,
  EmotionId,
  EngineTelemetry,
  HistoryItem,
  MemoryRecord,
  OperationalState,
  PendingConfirmation,
  ProviderSecretMeta,
  ReconstructionMode,
  SecretProviderId,
  SettingsCategory,
  VisionSettings,
  WorkspaceMode,
} from './types/vision';
import type { ElectronBrowserState, ElectronTabSnapshot } from './types/electron';
import {
  DEFAULT_BOOKMARKS,
  DEFAULT_SETTINGS,
  NVIDIA_DEFAULT_MODELS,
  OPENROUTER_DEFAULT_MODELS,
  STORAGE_KEYS,
  createId,
} from './utils/defaults';
import { COLOR_PRESETS } from './engine/colorEngine';
import {
  detectEmotionFromText,
  selectVisionResponseEmotion,
} from './engine/emotionEngine';
import { VisionAudioEngine } from './engine/AudioEngine';
import { buildSearchUrl, normalizeBrowserInput } from './utils/urlSecurity';
import type { AtomicEngineState } from './engine/AtomicParticleEngine';
import { Sidebar } from './components/Sidebar';
import { CenterWorkspace } from './components/CenterWorkspace';
import { BrowserPanel } from './components/BrowserPanel';
import { AssistantPanel } from './components/AssistantPanel';
import { SettingsModal } from './components/settings/SettingsModal';

function readStored<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStored<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

interface SpeechRecInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const DEFAULT_TAB_ID = 'tab-home';

function makeHomeTab(): BrowserTab {
  return {
    id: DEFAULT_TAB_ID,
    title: 'New Tab',
    url: 'about:vision',
    displayUrl: '',
    history: ['about:vision'],
    historyIndex: 0,
    isLoading: false,
    renderMode: 'iframe',
    error: null,
  };
}

function mapElectronTab(snap: ElectronTabSnapshot): BrowserTab {
  return {
    id: snap.id,
    title: snap.title || (snap.url === 'about:vision' ? 'New Tab' : snap.url),
    url: snap.url,
    displayUrl: snap.url === 'about:vision' ? '' : snap.url,
    favicon: snap.favicon,
    history: [snap.url],
    historyIndex: 0,
    canGoBack: snap.canGoBack,
    canGoForward: snap.canGoForward,
    isLoading: snap.isLoading,
    renderMode: 'iframe',
    error: snap.error,
  };
}

export default function App() {
  const isElectronBrowser = Boolean(window.visionBrowser?.isElectron);
  const [settings, setSettings] = useState<VisionSettings>(() => {
    const saved = readStored<Partial<VisionSettings>>(STORAGE_KEYS.settings, {});
    return {
      ...DEFAULT_SETTINGS,
      ...saved,
      general: { ...DEFAULT_SETTINGS.general, ...saved.general },
      appearance: {
        ...DEFAULT_SETTINGS.appearance,
        ...saved.appearance,
        palette: { ...DEFAULT_SETTINGS.appearance.palette, ...saved.appearance?.palette },
      },
      particleEngine: { ...DEFAULT_SETTINGS.particleEngine, ...saved.particleEngine },
      emotion: { ...DEFAULT_SETTINGS.emotion, ...saved.emotion },
      voice: {
        ...DEFAULT_SETTINGS.voice,
        ...saved.voice,
        elevenLabs: { ...DEFAULT_SETTINGS.voice.elevenLabs, ...saved.voice?.elevenLabs },
      },
      ai: {
        ...DEFAULT_SETTINGS.ai,
        ...saved.ai,
        nvidia: { ...DEFAULT_SETTINGS.ai.nvidia, ...saved.ai?.nvidia },
        openrouter: { ...DEFAULT_SETTINGS.ai.openrouter, ...saved.ai?.openrouter },
      },
      browser: { ...DEFAULT_SETTINGS.browser, ...saved.browser, renderMode: 'iframe' },
    };
  });

  const [conversations, setConversations] = useState<Conversation[]>(() =>
    readStored<Conversation[]>(STORAGE_KEYS.conversations, []),
  );
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [memories, setMemories] = useState<MemoryRecord[]>(() =>
    readStored<MemoryRecord[]>(STORAGE_KEYS.memories, []),
  );
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>(() =>
    readStored<BookmarkItem[]>(STORAGE_KEYS.bookmarks, DEFAULT_BOOKMARKS),
  );
  const [history, setHistory] = useState<HistoryItem[]>(() =>
    readStored<HistoryItem[]>(STORAGE_KEYS.history, []),
  );

  const [secrets, setSecrets] = useState<ProviderSecretMeta[]>([]);
  const [neonConnected, setNeonConnected] = useState(false);

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [browserFullscreen, setBrowserFullscreen] = useState(false);
  const [mobilePane, setMobilePane] = useState<'workspace' | 'browser'>('workspace');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsCategory, setSettingsCategory] = useState<SettingsCategory>('general');
  const [showThread, setShowThread] = useState(false);

  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>('assist');
  const [operationalState, setOperationalState] = useState<OperationalState>('idle');
  const [detectedUserEmotion, setDetectedUserEmotion] = useState<EmotionId>('calmness');
  const [visionEmotion, setVisionEmotion] = useState<EmotionId>('confidence');
  const [disintegrationMode, setDisintegrationMode] = useState<DisintegrationMode>('none');
  const [reconstructionMode, setReconstructionMode] = useState<ReconstructionMode>('smooth');
  const [resetSignal, setResetSignal] = useState(0);
  const [telemetry, setTelemetry] = useState<EngineTelemetry | null>(null);

  const [inputValue, setInputValue] = useState('');
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [isListening, setIsListening] = useState(false);

  const [audioLevels, setAudioLevels] = useState({ energy: 0, bass: 0, mid: 0, high: 0 });
  const audioEngineRef = useRef<VisionAudioEngine | null>(null);
  const speechRecRef = useRef<SpeechRecInstance | null>(null);
  const audioPollRef = useRef<number>(0);

  const [tabs, setTabs] = useState<BrowserTab[]>([makeHomeTab()]);
  const [activeTabId, setActiveTabId] = useState<string>(DEFAULT_TAB_ID);
  const [searchResultsByTab, setSearchResultsByTab] = useState<
    Record<string, { query: string; results: Array<{ title: string; url: string; snippet: string }>; error?: string }>
  >({});
  const [pageHtmlByTab, setPageHtmlByTab] = useState<
    Record<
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
    >
  >({});
  const fetchAbortByTabRef = useRef<Record<string, AbortController>>({});
  const [confirmation, setConfirmation] = useState<PendingConfirmation | null>(null);

  // Persist local caches cleanly
  useEffect(() => writeStored(STORAGE_KEYS.settings, settings), [settings]);
  useEffect(() => writeStored(STORAGE_KEYS.conversations, conversations), [conversations]);
  useEffect(() => writeStored(STORAGE_KEYS.memories, memories), [memories]);
  useEffect(() => writeStored(STORAGE_KEYS.bookmarks, bookmarks), [bookmarks]);
  useEffect(() => writeStored(STORAGE_KEYS.history, history), [history]);

  // Initialize audio engine once
  useEffect(() => {
    const engine = new VisionAudioEngine();
    audioEngineRef.current = engine;
    return () => {
      cancelAnimationFrame(audioPollRef.current);
      speechRecRef.current?.stop();
      engine.dispose();
      audioEngineRef.current = null;
      Object.values(fetchAbortByTabRef.current).forEach((ctrl) => ctrl.abort());
    };
  }, []);

  // Hydrate and subscribe to native Electron Chromium browser state when running inside desktop shell
  useEffect(() => {
    const bridge = window.visionBrowser;
    if (!bridge?.isElectron) return;

    const applyState = (state: ElectronBrowserState) => {
      if (state.tabs.length > 0) {
        setTabs(state.tabs.map(mapElectronTab));
      }
      if (state.activeTabId) {
        setActiveTabId(state.activeTabId);
      }
    };

    void bridge.getState().then(applyState);
    const unsubState = bridge.onStateChange(applyState);
    const unsubProtocol = bridge.onProtocolRequest(({ url, protocol }) => {
      setConfirmation({
        id: createId('confirm'),
        title: `Open external ${protocol} link?`,
        description: `The embedded page requested to open "${url}" outside VISION.`,
        actionType: 'navigation',
        onConfirm: () => {
          void bridge.openExternalConfirmed(url);
          setConfirmation(null);
        },
      });
    });

    return () => {
      unsubState();
      unsubProtocol();
    };
  }, []);

  // Poll real audio amplitude/frequency only while listening or speaking
  useEffect(() => {
    if (operationalState !== 'listening' && operationalState !== 'speaking') {
      setAudioLevels({ energy: 0, bass: 0, mid: 0, high: 0 });
      return;
    }
    let active = true;
    const poll = () => {
      if (!active || !audioEngineRef.current) return;
      const m = audioEngineRef.current.sample();
      setAudioLevels(m);
      audioPollRef.current = window.setTimeout(poll, 70);
    };
    poll();
    return () => {
      active = false;
      clearTimeout(audioPollRef.current);
    };
  }, [operationalState]);

  const refreshSecrets = useCallback(async () => {
    try {
      const res = await fetch('/api/secrets');
      if (!res.ok) return;
      const json = (await res.json()) as { secrets?: ProviderSecretMeta[] };
      if (json.secrets) {
        setSecrets(json.secrets);
        const neon = json.secrets.find((s) => s.provider === 'neon');
        setNeonConnected(neon?.status === 'verified');
      }
    } catch {
      // Server unreachable during boot
    }
  }, []);

  useEffect(() => {
    refreshSecrets();
  }, [refreshSecrets]);

  // Hydrate conversations & memories from Neon PostgreSQL if configured
  useEffect(() => {
    if (!neonConnected) return;
    fetch('/api/db/conversations')
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { conversations?: Conversation[] } | null) => {
        if (json?.conversations && json.conversations.length > 0) {
          setConversations(json.conversations);
        }
      })
      .catch(() => undefined);
    fetch('/api/db/memories')
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { memories?: MemoryRecord[] } | null) => {
        if (json?.memories) {
          setMemories(json.memories);
        }
      })
      .catch(() => undefined);
  }, [neonConnected]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) ?? null,
    [conversations, activeConversationId],
  );
  const activeMessages = activeConversation?.messages ?? [];

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) ?? tabs[0],
    [tabs, activeTabId],
  );

  const activeProvider = settings.ai.defaultProvider;
  const activeModel =
    activeProvider === 'nvidia' ? settings.ai.nvidia.model : settings.ai.openrouter.model;

  const availableModels = useMemo(() => {
    const out: Array<{ provider: AIProviderId; model: string; label: string }> = [];
    for (const m of OPENROUTER_DEFAULT_MODELS) {
      out.push({ provider: 'openrouter', model: m, label: `OpenRouter · ${m.split('/').pop()}` });
    }
    for (const m of NVIDIA_DEFAULT_MODELS) {
      out.push({ provider: 'nvidia', model: m, label: `NVIDIA · ${m.split('/').pop()}` });
    }
    return out;
  }, []);

  const aiConfigured = useMemo(
    () =>
      secrets.some(
        (s) => (s.provider === 'nvidia' || s.provider === 'openrouter') && s.configured,
      ),
    [secrets],
  );

  const lastAssistantMessage = useMemo(() => {
    for (let i = activeMessages.length - 1; i >= 0; i--) {
      if (activeMessages[i].role === 'assistant' && activeMessages[i].content) {
        return activeMessages[i].content;
      }
    }
    return '';
  }, [activeMessages]);

  const engineState: AtomicEngineState = useMemo(
    () => ({
      appearance: settings.appearance,
      particleEngine: settings.particleEngine,
      emotion: settings.emotion,
      operationalState,
      detectedUserEmotion,
      visionEmotion,
      disintegrationMode,
      reconstructionMode,
      audioEnergy: audioLevels.energy,
      audioBass: audioLevels.bass,
      audioMid: audioLevels.mid,
      audioHigh: audioLevels.high,
    }),
    [
      settings.appearance,
      settings.particleEngine,
      settings.emotion,
      operationalState,
      detectedUserEmotion,
      visionEmotion,
      disintegrationMode,
      reconstructionMode,
      audioLevels,
    ],
  );

  const updateSettings = useCallback((updater: (prev: VisionSettings) => VisionSettings) => {
    setSettings((prev) => updater(prev));
  }, []);

  // Secret Manager handlers
  const handleSaveSecret = useCallback(async (provider: SecretProviderId, value: string) => {
    const res = await fetch(`/api/secrets/${provider}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ value }),
    });
    const json = (await res.json()) as { secret?: ProviderSecretMeta; error?: string };
    if (!res.ok) return { ok: false, error: json.error ?? 'Save failed.' };
    if (json.secret) {
      setSecrets((prev) => prev.map((s) => (s.provider === provider ? json.secret! : s)));
      if (provider === 'neon') setNeonConnected(false);
    }
    return { ok: true };
  }, []);

  const handleRemoveSecret = useCallback(async (provider: SecretProviderId) => {
    const res = await fetch(`/api/secrets/${provider}`, { method: 'DELETE' });
    const json = (await res.json()) as { secret?: ProviderSecretMeta; error?: string };
    if (!res.ok) return { ok: false, error: json.error ?? 'Delete failed.' };
    if (json.secret) {
      setSecrets((prev) => prev.map((s) => (s.provider === provider ? json.secret! : s)));
      if (provider === 'neon') setNeonConnected(false);
    }
    return { ok: true };
  }, []);

  const handleTestSecret = useCallback(
    async (provider: SecretProviderId) => {
      const res = await fetch(`/api/secrets/${provider}/test`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nvidiaBaseUrl: settings.ai.nvidia.baseUrl }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        error?: string | null;
        detail?: Record<string, unknown>;
        secret?: ProviderSecretMeta;
      };
      if (json.secret) {
        setSecrets((prev) => prev.map((s) => (s.provider === provider ? json.secret! : s)));
      }
      if (provider === 'neon') setNeonConnected(Boolean(json.ok));
      return { ok: Boolean(json.ok), error: json.error, detail: json.detail };
    },
    [settings.ai.nvidia.baseUrl],
  );

  // Sync conversation to Neon when connected
  const syncConversation = useCallback(
    (conv: Conversation) => {
      if (!neonConnected) return;
      fetch('/api/db/conversations', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(conv),
      }).catch(() => undefined);
    },
    [neonConnected],
  );

  // Real ElevenLabs TTS synthesis + audio-reactive sphere state
  const speakText = useCallback(
    async (text: string): Promise<{ ok: boolean; error?: string }> => {
      const clean = text.trim();
      if (!clean) return { ok: false, error: 'Nothing to speak.' };
      try {
        const res = await fetch('/api/voice/speak', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: clean,
            voiceId: settings.voice.elevenLabs.voiceId,
            modelId: settings.voice.elevenLabs.modelId,
            stability: settings.voice.elevenLabs.stability,
            similarityBoost: settings.voice.elevenLabs.similarityBoost,
            style: settings.voice.elevenLabs.style,
            speed: settings.voice.elevenLabs.speed,
            outputFormat: settings.voice.elevenLabs.outputFormat,
            emotion: settings.emotion.manualEmotion ?? visionEmotion,
          }),
        });
        if (!res.ok) {
          const json = (await res.json().catch(() => ({}))) as { error?: string };
          return { ok: false, error: json.error ?? `HTTP ${res.status}` };
        }
        const blob = await res.blob();
        setOperationalState('speaking');
        await audioEngineRef.current?.playAudioBlob(blob, () => {
          setOperationalState('idle');
        });
        return { ok: true };
      } catch (err) {
        setOperationalState('idle');
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Unable to play voice output.',
        };
      }
    },
    [settings.voice.elevenLabs, settings.emotion.manualEmotion, visionEmotion],
  );

  // Browser navigation logic (Electron WebContentsView or live web-preview search + SSRF-safe proxy)
  const loadTabUrl = useCallback(
    async (tabId: string, rawInput: string, pushHistory = true) => {
      const normalized = normalizeBrowserInput(rawInput, settings.browser.searchEngine);

      if (isElectronBrowser && window.visionBrowser) {
        if (normalized === 'about:vision') {
          await window.visionBrowser.navigate(tabId, 'about:vision');
          return;
        }
        const res = await window.visionBrowser.navigate(tabId, normalized);
        if (!res.ok && res.error) {
          setTabs((prev) =>
            prev.map((t) => (t.id === tabId ? { ...t, isLoading: false, error: res.error ?? null } : t)),
          );
          return;
        }
        setHistory((prev) => [
          {
            id: createId('hist'),
            title: normalized.replace(/^https?:\/\//, '').split('/')[0],
            url: normalized,
            visitedAt: new Date().toISOString(),
          },
          ...prev.slice(0, 99),
        ]);
        return;
      }

      // Cancel any in-flight request for this tab so Stop works immediately
      fetchAbortByTabRef.current[tabId]?.abort();
      const controller = new AbortController();
      fetchAbortByTabRef.current[tabId] = controller;

      setTabs((prev) =>
        prev.map((t) => {
          if (t.id !== tabId) return t;
          const nextHistory = pushHistory
            ? [...t.history.slice(0, t.historyIndex + 1), normalized]
            : t.history;
          return {
            ...t,
            url: normalized,
            displayUrl: normalized === 'about:vision' ? '' : normalized,
            title: normalized === 'about:vision' ? 'New Tab' : normalized.replace(/^https?:\/\//, '').split('/')[0],
            favicon: normalized === 'about:vision' ? undefined : t.favicon,
            iframeBlocked: false,
            history: nextHistory,
            historyIndex: pushHistory ? nextHistory.length - 1 : t.historyIndex,
            isLoading: normalized !== 'about:vision',
            error: null,
          };
        }),
      );

      if (normalized === 'about:vision') {
        delete fetchAbortByTabRef.current[tabId];
        setSearchResultsByTab((prev) => {
          const next = { ...prev };
          delete next[tabId];
          return next;
        });
        setPageHtmlByTab((prev) => {
          const next = { ...prev };
          delete next[tabId];
          return next;
        });
        return;
      }

      // Detect search engine URL and run live backend web search
      let searchQuery: string | null = null;
      try {
        const parsed = new URL(normalized);
        if (
          /(google|duckduckgo|bing|search\.brave)\./i.test(parsed.hostname) &&
          parsed.searchParams.get('q')
        ) {
          searchQuery = parsed.searchParams.get('q');
        }
      } catch {
        // ignore
      }

      if (searchQuery) {
        setPageHtmlByTab((prev) => {
          const next = { ...prev };
          delete next[tabId];
          return next;
        });
        try {
          const res = await fetch(`/api/browser/search?q=${encodeURIComponent(searchQuery)}`, {
            signal: controller.signal,
          });
          const json = (await res.json()) as {
            results?: Array<{ title: string; url: string; snippet: string }>;
            error?: string;
          };
          setSearchResultsByTab((prev) => ({
            ...prev,
            [tabId]: {
              query: searchQuery!,
              results: json.results ?? [],
              error: json.error,
            },
          }));
          setTabs((prev) =>
            prev.map((t) =>
              t.id === tabId
                ? { ...t, title: `Search: ${searchQuery}`, favicon: undefined, isLoading: false }
                : t,
            ),
          );
          setHistory((prev) => [
            { id: createId('hist'), title: `Search: ${searchQuery}`, url: normalized, visitedAt: new Date().toISOString() },
            ...prev.slice(0, 99),
          ]);
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') return;
          setTabs((prev) =>
            prev.map((t) =>
              t.id === tabId ? { ...t, isLoading: false, error: 'Live search request failed.' } : t,
            ),
          );
        } finally {
          if (fetchAbortByTabRef.current[tabId] === controller) {
            delete fetchAbortByTabRef.current[tabId];
          }
        }
        return;
      }

      // Clear search view when navigating to a regular site
      setSearchResultsByTab((prev) => {
        const next = { ...prev };
        delete next[tabId];
        return next;
      });

      // Silently extract metadata, framing headers, and readable text so VISION stays aware of the live frame
      try {
        const res = await fetch('/api/browser/fetch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: normalized }),
          signal: controller.signal,
        });
        const json = (await res.json()) as {
          finalUrl?: string;
          title?: string;
          description?: string;
          excerpt?: string;
          textContent?: string;
          links?: Array<{ text: string; url: string }>;
          status?: number;
          favicon?: string;
          iframeBlocked?: boolean;
          error?: string;
        };
        if (!res.ok) {
          setTabs((prev) => prev.map((t) => (t.id === tabId ? { ...t, isLoading: false } : t)));
          return;
        }
        const title = json.title || normalized;
        setPageHtmlByTab((prev) => ({
          ...prev,
          [tabId]: {
            title,
            description: json.description ?? '',
            textContent: json.textContent ?? '',
            links: json.links ?? [],
            status: json.status ?? 200,
            favicon: json.favicon,
            iframeBlocked: Boolean(json.iframeBlocked),
          },
        }));
        setTabs((prev) =>
          prev.map((t) =>
            t.id === tabId
              ? {
                  ...t,
                  url: json.finalUrl || normalized,
                  title,
                  favicon: json.favicon,
                  iframeBlocked: Boolean(json.iframeBlocked),
                  pageTitle: title,
                  pageExcerpt: json.excerpt,
                  isLoading: false,
                  renderMode: 'iframe',
                  error: null,
                }
              : t,
          ),
        );
        setHistory((prev) => [
          { id: createId('hist'), title, url: json.finalUrl || normalized, visitedAt: new Date().toISOString() },
          ...prev.slice(0, 99),
        ]);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setTabs((prev) => prev.map((t) => (t.id === tabId ? { ...t, isLoading: false } : t)));
      } finally {
        if (fetchAbortByTabRef.current[tabId] === controller) {
          delete fetchAbortByTabRef.current[tabId];
        }
      }
    },
    [isElectronBrowser, settings.browser.searchEngine],
  );

  // Send real chat message with SSE streaming & emotion intelligence
  const sendMessage = useCallback(
    async (overridePrompt?: string) => {
      const text = (overridePrompt ?? inputValue).trim();
      if (!text || isSending) return;

      // Interrupt any active TTS playback
      audioEngineRef.current?.stopPlayback();

      const now = new Date().toISOString();
      const userEmo = settings.emotion.detectionEnabled
        ? detectEmotionFromText(text)
        : detectedUserEmotion;
      setDetectedUserEmotion(userEmo);

      const responseEmo = selectVisionResponseEmotion(userEmo, 'thinking');
      setVisionEmotion(responseEmo);
      setOperationalState('thinking');
      setShowThread(true);

      const userMsg: ChatMessage = {
        id: createId('msg'),
        role: 'user',
        content: text,
        createdAt: now,
        userEmotion: userEmo,
        attachments: attachments.length > 0 ? [...attachments] : undefined,
        pageContextUrl: activeTab?.url !== 'about:vision' ? activeTab?.url : undefined,
      };

      const assistantMsgId = createId('msg');
      const placeholderAssistant: ChatMessage = {
        id: assistantMsgId,
        role: 'assistant',
        content: '',
        createdAt: now,
        provider: activeProvider,
        model: activeModel,
        visionEmotion: responseEmo,
      };

      let convId = activeConversationId;
      let targetConv: Conversation;
      if (!convId) {
        convId = createId('conv');
        targetConv = {
          id: convId,
          title: text.slice(0, 42) + (text.length > 42 ? '…' : ''),
          pinned: false,
          createdAt: now,
          updatedAt: now,
          messages: [userMsg, placeholderAssistant],
        };
        setConversations((prev) => [targetConv, ...prev]);
        setActiveConversationId(convId);
      } else {
        const existing = conversations.find((c) => c.id === convId);
        targetConv = {
          ...(existing ?? {
            id: convId,
            title: text.slice(0, 42),
            pinned: false,
            createdAt: now,
            messages: [],
          }),
          updatedAt: now,
          messages: [...(existing?.messages ?? []), userMsg, placeholderAssistant],
        };
        setConversations((prev) =>
          prev.map((c) => (c.id === convId ? targetConv : c)),
        );
      }

      if (!overridePrompt) setInputValue('');
      setAttachments([]);
      setIsSending(true);

      // Build grounded system prompt with permitted long-term memory + current browser page excerpt
      const memorySummary =
        memories.length > 0
          ? `\nUser preferences & memory:\n${memories.slice(0, 12).map((m) => `- [${m.category}] ${m.content}`).join('\n')}`
          : '';
      let activePageTitle = activeTab ? pageHtmlByTab[activeTab.id]?.title : undefined;
      let activePageUrl = activeTab?.url;
      let activePageText = activeTab ? pageHtmlByTab[activeTab.id]?.textContent : undefined;

      if (isElectronBrowser && window.visionBrowser && activeTab && activeTab.url !== 'about:vision') {
        const liveContent = await window.visionBrowser.readPageContent(activeTab.id).catch(() => null);
        if (liveContent) {
          activePageTitle = liveContent.title;
          activePageUrl = liveContent.url;
          activePageText = liveContent.textContent;
        }
      }

      const pageContext =
        activeTab && activeTab.url !== 'about:vision' && activePageText
          ? `\nCurrently open browser page: "${activePageTitle || activeTab.title}" (${activePageUrl || activeTab.url}).\nExcerpt:\n${activePageText.slice(0, 3500)}`
          : '';

      const langInstruction =
        settings.general.language === 'hi'
          ? 'Respond in Hindi.'
          : settings.general.language === 'en-IN'
            ? 'Respond naturally matching English, Hindi, or Hindi-English code-switching used by the user.'
            : 'Respond in clear, natural English.';

      const attachmentText = attachments
        .filter((a) => a.textContent)
        .map((a) => `\n[Attached file: ${a.name}]\n${a.textContent}`)
        .join('\n');

      const systemPrompt = `You are VISION, a calm, intelligent, concise personal AI desktop assistant. ${langInstruction} Be honest and never claim an external action succeeded unless confirmed.${memorySummary}${pageContext}`;

      const apiMessages = [
        { role: 'system' as const, content: systemPrompt },
        ...targetConv.messages
          .filter((m) => m.id !== assistantMsgId && (m.role === 'user' || m.role === 'assistant'))
          .slice(-14)
          .map((m) => ({
            role: m.role as 'user' | 'assistant',
            content: m.id === userMsg.id ? m.content + attachmentText : m.content,
          })),
      ];

      let accumulated = '';
      let usedProvider = activeProvider;
      let usedModel = activeModel;

      try {
        const res = await fetch('/api/ai/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            provider: activeProvider,
            fallbackProvider: settings.ai.fallbackProvider,
            model: activeModel,
            nvidiaBaseUrl: settings.ai.nvidia.baseUrl,
            messages: apiMessages,
          }),
        });

        if (!res.ok || !res.body) {
          const errJson = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(errJson.error ?? `Provider returned HTTP ${res.status}.`);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';

          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line.startsWith('data:')) continue;
            const jsonStr = line.slice(5).trim();
            if (!jsonStr) continue;
            try {
              const evt = JSON.parse(jsonStr) as {
                type: string;
                text?: string;
                error?: string;
                provider?: AIProviderId;
                model?: string;
                usage?: ChatMessage['usage'];
              };
              if (evt.type === 'meta') {
                if (evt.provider) usedProvider = evt.provider;
                if (evt.model) usedModel = evt.model;
              } else if (evt.type === 'delta' && evt.text) {
                accumulated += evt.text;
                setConversations((prev) =>
                  prev.map((c) =>
                    c.id !== convId
                      ? c
                      : {
                          ...c,
                          messages: c.messages.map((m) =>
                            m.id === assistantMsgId
                              ? { ...m, content: accumulated, provider: usedProvider, model: usedModel }
                              : m,
                          ),
                        },
                  ),
                );
              } else if (evt.type === 'usage' && evt.usage) {
                setConversations((prev) =>
                  prev.map((c) =>
                    c.id !== convId
                      ? c
                      : {
                          ...c,
                          messages: c.messages.map((m) =>
                            m.id === assistantMsgId ? { ...m, usage: evt.usage } : m,
                          ),
                        },
                  ),
                );
              } else if (evt.type === 'error') {
                throw new Error(evt.error ?? 'Stream error');
              }
            } catch (parseErr) {
              if (parseErr instanceof Error && parseErr.message !== 'Unexpected end of JSON input') {
                // ignore malformed keepalive JSON
              }
            }
          }
        }

        const finalVisionEmo = selectVisionResponseEmotion(userEmo, 'idle');
        setVisionEmotion(finalVisionEmo);

        const finalizedConv: Conversation = {
          ...targetConv,
          updatedAt: new Date().toISOString(),
          messages: targetConv.messages.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  content: accumulated || '(Empty response received from provider.)',
                  provider: usedProvider,
                  model: usedModel,
                  visionEmotion: finalVisionEmo,
                }
              : m,
          ),
        };
        setConversations((prev) => prev.map((c) => (c.id === convId ? finalizedConv : c)));
        syncConversation(finalizedConv);

        if (settings.voice.autoSpeak && accumulated) {
          await speakText(accumulated);
        } else {
          setOperationalState('idle');
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to reach AI provider.';
        setVisionEmotion('concern');
        setOperationalState('idle');
        setConversations((prev) =>
          prev.map((c) =>
            c.id !== convId
              ? c
              : {
                  ...c,
                  messages: c.messages.map((m) =>
                    m.id === assistantMsgId
                      ? { ...m, content: msg, error: true, visionEmotion: 'concern' }
                      : m,
                  ),
                },
          ),
        );
      } finally {
        setIsSending(false);
      }
    },
    [
      inputValue,
      isSending,
      settings,
      detectedUserEmotion,
      attachments,
      activeTab,
      activeProvider,
      activeModel,
      activeConversationId,
      conversations,
      memories,
      pageHtmlByTab,
      isElectronBrowser,
      syncConversation,
      speakText,
    ],
  );

  // Voice input toggle (real Web Speech API + Web Audio API microphone analysis)
  const toggleVoice = useCallback(async () => {
    if (isListening) {
      speechRecRef.current?.stop();
      audioEngineRef.current?.stopMicrophone();
      setIsListening(false);
      setOperationalState('idle');
      return;
    }

    audioEngineRef.current?.stopPlayback();
    const micOk = await audioEngineRef.current?.startMicrophone(settings.voice.microphoneId);
    setOperationalState('listening');
    setIsListening(true);

    const SpeechRecognitionCtor = (
      window as unknown as {
        SpeechRecognition?: new () => SpeechRecInstance;
        webkitSpeechRecognition?: new () => SpeechRecInstance;
      }
    ).SpeechRecognition ||
      (
        window as unknown as {
          webkitSpeechRecognition?: new () => SpeechRecInstance;
        }
      ).webkitSpeechRecognition;

    if (!SpeechRecognitionCtor) {
      if (!micOk) {
        setIsListening(false);
        setOperationalState('idle');
      }
      return;
    }

    const rec = new SpeechRecognitionCtor();
    rec.lang = settings.voice.language;
    rec.continuous = settings.voice.mode === 'continuous';
    rec.interimResults = true;
    speechRecRef.current = rec;

    rec.onresult = (event) => {
      let transcript = '';
      let isFinal = false;
      for (let i = 0; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
        if (event.results[i].isFinal) isFinal = true;
      }
      setInputValue(transcript.trim());
      if (isFinal && transcript.trim()) {
        setOperationalState('audio_received');
        if (settings.voice.mode === 'push_to_talk') {
          rec.stop();
          audioEngineRef.current?.stopMicrophone();
          setIsListening(false);
          sendMessage(transcript.trim());
        }
      }
    };
    rec.onerror = () => {
      setIsListening(false);
      audioEngineRef.current?.stopMicrophone();
      setOperationalState('idle');
    };
    rec.onend = () => {
      setIsListening(false);
      audioEngineRef.current?.stopMicrophone();
      setOperationalState((cur) => (cur === 'listening' ? 'idle' : cur));
    };

    try {
      rec.start();
    } catch {
      setIsListening(false);
      setOperationalState('idle');
    }
  }, [isListening, settings.voice.microphoneId, settings.voice.language, settings.voice.mode, sendMessage]);

  // Quick actions below main input
  const handleWorkspaceQuickAction = useCallback(
    (action: 'search_google' | 'open_instagram' | 'research' | 'summarize') => {
      if (action === 'search_google') {
        const q = inputValue.trim();
        if (q) {
          loadTabUrl(activeTabId, buildSearchUrl(q, 'google'));
          setMobilePane('browser');
        } else {
          loadTabUrl(activeTabId, 'about:vision');
          setMobilePane('browser');
        }
        return;
      }
      if (action === 'open_instagram') {
        loadTabUrl(activeTabId, 'https://www.instagram.com');
        setMobilePane('browser');
        setBrowserFullscreen(false);
        return;
      }
      if (action === 'research') {
        setWorkspaceMode('research');
        const q = inputValue.trim();
        if (q) sendMessage(`Research this topic thoroughly and summarize key sources: ${q}`);
        return;
      }
      if (action === 'summarize') {
        if (activeTab && activeTab.url !== 'about:vision') {
          sendMessage(`Summarise the currently open web page (${activeTab.title}).`);
        } else {
          setShowThread(true);
          setInputValue('Open a webpage in the browser panel, then ask me to summarise it.');
        }
      }
    },
    [inputValue, activeTabId, activeTab, loadTabUrl, sendMessage],
  );

  const handleAssistantQuickAction = useCallback(
    (action: 'summarize' | 'extract' | 'related' | 'open_secrets') => {
      if (action === 'open_secrets') {
        setSettingsCategory('secrets');
        setSettingsOpen(true);
        return;
      }
      if (action === 'summarize' && activeTab && activeTab.url !== 'about:vision') {
        sendMessage(`Summarise the key points of "${activeTab.title}" (${activeTab.url}).`);
      } else if (action === 'extract' && activeTab && activeTab.url !== 'about:vision') {
        sendMessage(`Extract the most important factual details, names, and dates from "${activeTab.title}".`);
      } else if (action === 'related' && activeTab && activeTab.title) {
        loadTabUrl(activeTab.id, buildSearchUrl(activeTab.title, settings.browser.searchEngine));
      }
    },
    [activeTab, sendMessage, loadTabUrl, settings.browser.searchEngine],
  );

  // Memory management
  const handleAddMemory = useCallback(
    (category: MemoryRecord['category'], content: string) => {
      const now = new Date().toISOString();
      const rec: MemoryRecord = {
        id: createId('mem'),
        category,
        content,
        source: 'user',
        createdAt: now,
        updatedAt: now,
      };
      setMemories((prev) => [rec, ...prev]);
      if (neonConnected) {
        fetch('/api/db/memories', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(rec),
        }).catch(() => undefined);
      }
    },
    [neonConnected],
  );

  const handleDeleteMemory = useCallback(
    (id: string) => {
      setMemories((prev) => prev.filter((m) => m.id !== id));
      if (neonConnected) {
        fetch(`/api/db/memories/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => undefined);
      }
    },
    [neonConnected],
  );

  const handleExportData = useCallback(async () => {
    let payload: unknown = {
      exportedAt: new Date().toISOString(),
      source: 'local',
      conversations,
      memories,
      bookmarks,
      history,
    };
    if (neonConnected) {
      const res = await fetch('/api/db/export').catch(() => null);
      if (res?.ok) {
        payload = await res.json();
      }
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vision-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [neonConnected, conversations, memories, bookmarks, history]);

  const handleDeleteConversation = useCallback(
    (id: string) => {
      const conv = conversations.find((c) => c.id === id);
      setConfirmation({
        id: createId('confirm'),
        title: 'Delete conversation?',
        description: `This will permanently delete "${conv?.title ?? 'this conversation'}".`,
        actionType: 'delete',
        onConfirm: () => {
          setConversations((prev) => prev.filter((c) => c.id !== id));
          if (activeConversationId === id) {
            setActiveConversationId(null);
            setShowThread(false);
          }
          if (neonConnected) {
            fetch(`/api/db/conversations/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(
              () => undefined,
            );
          }
          setConfirmation(null);
        },
      });
    },
    [conversations, activeConversationId, neonConnected],
  );

  const handleTogglePin = useCallback(
    (id: string) => {
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== id) return c;
          const updated = { ...c, pinned: !c.pinned, updatedAt: new Date().toISOString() };
          syncConversation(updated);
          return updated;
        }),
      );
    },
    [syncConversation],
  );

  const handleRenameConversation = useCallback(
    (id: string, title: string) => {
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== id) return c;
          const updated = { ...c, title, updatedAt: new Date().toISOString() };
          syncConversation(updated);
          return updated;
        }),
      );
    },
    [syncConversation],
  );

  const handleSelectTab = useCallback(
    (id: string) => {
      if (isElectronBrowser && window.visionBrowser) {
        void window.visionBrowser.switchTab(id);
        return;
      }
      setActiveTabId(id);
    },
    [isElectronBrowser],
  );

  const handleNewTab = useCallback(
    (url?: string) => {
      if (isElectronBrowser && window.visionBrowser) {
        void window.visionBrowser.createTab(url ?? 'about:vision', true);
        return;
      }
      const newTab = {
        ...makeHomeTab(),
        id: createId('tab'),
      };
      setTabs((prev) => [...prev, newTab]);
      setActiveTabId(newTab.id);
      if (url && url !== 'about:vision') {
        setTimeout(() => loadTabUrl(newTab.id, url), 0);
      }
    },
    [isElectronBrowser, loadTabUrl],
  );

  const handleCloseTab = useCallback(
    (id: string) => {
      if (isElectronBrowser && window.visionBrowser) {
        void window.visionBrowser.closeTab(id);
        return;
      }
      fetchAbortByTabRef.current[id]?.abort();
      delete fetchAbortByTabRef.current[id];
      setTabs((prev) => {
        if (prev.length <= 1) return prev;
        const idx = prev.findIndex((t) => t.id === id);
        const next = prev.filter((t) => t.id !== id);
        if (activeTabId === id) {
          setActiveTabId(next[Math.max(0, idx - 1)].id);
        }
        return next;
      });
    },
    [isElectronBrowser, activeTabId],
  );

  const handleBack = useCallback(
    (tabId: string) => {
      if (isElectronBrowser && window.visionBrowser) {
        void window.visionBrowser.goBack(tabId);
        return;
      }
      const tab = tabs.find((t) => t.id === tabId);
      if (!tab || tab.historyIndex <= 0) return;
      const newIndex = tab.historyIndex - 1;
      const url = tab.history[newIndex];
      setTabs((prev) =>
        prev.map((t) => (t.id === tabId ? { ...t, historyIndex: newIndex } : t)),
      );
      loadTabUrl(tabId, url, false);
    },
    [isElectronBrowser, tabs, loadTabUrl],
  );

  const handleForward = useCallback(
    (tabId: string) => {
      if (isElectronBrowser && window.visionBrowser) {
        void window.visionBrowser.goForward(tabId);
        return;
      }
      const tab = tabs.find((t) => t.id === tabId);
      if (!tab || tab.historyIndex >= tab.history.length - 1) return;
      const newIndex = tab.historyIndex + 1;
      const url = tab.history[newIndex];
      setTabs((prev) =>
        prev.map((t) => (t.id === tabId ? { ...t, historyIndex: newIndex } : t)),
      );
      loadTabUrl(tabId, url, false);
    },
    [isElectronBrowser, tabs, loadTabUrl],
  );

  const handleRefresh = useCallback(
    (tabId: string) => {
      if (isElectronBrowser && window.visionBrowser) {
        void window.visionBrowser.reload(tabId);
        return;
      }
      const tab = tabs.find((t) => t.id === tabId);
      if (!tab) return;
      loadTabUrl(tabId, tab.url, false);
    },
    [isElectronBrowser, tabs, loadTabUrl],
  );

  const handleStop = useCallback(
    (tabId: string) => {
      if (isElectronBrowser && window.visionBrowser) {
        void window.visionBrowser.stop(tabId);
        return;
      }
      fetchAbortByTabRef.current[tabId]?.abort();
      delete fetchAbortByTabRef.current[tabId];
      setTabs((prev) => prev.map((t) => (t.id === tabId ? { ...t, isLoading: false } : t)));
    },
    [isElectronBrowser],
  );

  const handleHome = useCallback(
    (tabId: string) => {
      loadTabUrl(tabId, 'about:vision');
    },
    [loadTabUrl],
  );

  const handleFindInPage = useCallback(
    (tabId: string, query: string, forward = true) => {
      if (isElectronBrowser && window.visionBrowser) {
        void window.visionBrowser.findInPage(tabId, query, forward);
      }
    },
    [isElectronBrowser],
  );

  const handleStopFindInPage = useCallback(
    (tabId: string) => {
      if (isElectronBrowser && window.visionBrowser) {
        void window.visionBrowser.stopFindInPage(tabId);
      }
    },
    [isElectronBrowser],
  );

  const handleToggleBookmark = useCallback((url: string, title: string) => {
    setBookmarks((prev) => {
      const exists = prev.some((b) => b.url === url);
      if (exists) return prev.filter((b) => b.url !== url);
      return [{ id: createId('bm'), title, url, createdAt: new Date().toISOString() }, ...prev];
    });
  }, []);

  const handleToggleRenderMode = useCallback((tabId: string) => {
    setTabs((prev) =>
      prev.map((t) => (t.id === tabId ? { ...t, renderMode: 'iframe' } : t)),
    );
  }, []);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#020409] text-slate-100">
      {/* Slim obsidian desktop window bar matching reference */}
      <header className="hidden lg:flex h-8 shrink-0 items-center justify-between border-b border-slate-500/10 bg-[#03050a] px-3.5 select-none">
        <div className="flex items-center gap-2">
          <svg
            width="13"
            height="13"
            viewBox="0 0 16 16"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <path
              d="M8 1L14.5 8L8 15L1.5 8L8 1Z"
              fill="url(#topbar-diamond-grad)"
              stroke="#60a5fa"
              strokeWidth="0.8"
              strokeOpacity="0.7"
            />
            <defs>
              <linearGradient id="topbar-diamond-grad" x1="2" y1="2" x2="14" y2="14" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#93c5fd" />
                <stop offset="100%" stopColor="#2563eb" />
              </linearGradient>
            </defs>
          </svg>
        </div>

        <div className="flex items-center gap-3 text-slate-400">
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="flex h-5 w-5 items-center justify-center rounded hover:bg-slate-800/70 hover:text-slate-100 transition-colors"
          >
            <Minus className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => setBrowserFullscreen((v) => !v)}
            aria-label={browserFullscreen ? 'Restore split layout' : 'Maximize browser panel'}
            title={browserFullscreen ? 'Restore split layout' : 'Maximize browser panel'}
            className="flex h-5 w-5 items-center justify-center rounded hover:bg-slate-800/70 hover:text-slate-100 transition-colors"
          >
            <Square className="h-2.5 w-2.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (browserFullscreen) setBrowserFullscreen(false);
              else if (settingsOpen) setSettingsOpen(false);
              else setOperationalState((s) => (s === 'sleep' ? 'idle' : 'sleep'));
            }}
            aria-label={operationalState === 'sleep' ? 'Wake VISION' : 'Toggle sleep mode'}
            title={operationalState === 'sleep' ? 'Wake VISION' : 'Toggle sleep mode'}
            className="flex h-5 w-5 items-center justify-center rounded hover:bg-slate-800/70 hover:text-slate-100 transition-colors"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
      {/* Left Navigation Sidebar */}
      {!browserFullscreen && (
        <div className="hidden lg:flex h-full shrink-0">
          <Sidebar
            collapsed={sidebarCollapsed}
            onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
            conversations={conversations}
            activeConversationId={activeConversationId}
            onSelectConversation={(id) => {
              setActiveConversationId(id);
              setShowThread(true);
            }}
            onNewChat={() => {
              setActiveConversationId(null);
              setShowThread(false);
              setInputValue('');
            }}
            onTogglePin={handleTogglePin}
            onRenameConversation={handleRenameConversation}
            onDeleteConversation={handleDeleteConversation}
            onOpenSettings={() => {
              setSettingsCategory('general');
              setSettingsOpen(true);
            }}
            onOpenAbout={() => {
              setSettingsCategory('about');
              setSettingsOpen(true);
            }}
            displayName={settings.general.displayName}
            userEmail={settings.general.userEmail}
          />
        </div>
      )}

      {/* Mobile top switcher */}
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-slate-500/15 bg-[#070b14] px-3 lg:hidden">
        <span className="font-display text-sm font-semibold tracking-[0.16em]">VISION</span>
        <div className="flex items-center gap-1 rounded-lg bg-[#0d1426] p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setMobilePane('workspace')}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 ${
              mobilePane === 'workspace' ? 'bg-blue-500/25 text-white' : 'text-slate-400'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            VISION
          </button>
          <button
            type="button"
            onClick={() => setMobilePane('browser')}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 ${
              mobilePane === 'browser' ? 'bg-blue-500/25 text-white' : 'text-slate-400'
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            Browser
          </button>
        </div>
        <button
          type="button"
          onClick={() => {
            setSettingsCategory('secrets');
            setSettingsOpen(true);
          }}
          className="text-xs text-slate-300"
        >
          Settings
        </button>
      </div>

      {/* Main Framed Stage: Center Workspace Card + Right Browser/Assistant Cards */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2.5 p-2 lg:flex-row lg:p-2.5">
        {/* Center VISION Workspace */}
        {!browserFullscreen && (
          <div
            className={`min-h-0 min-w-0 flex-1 ${
              mobilePane === 'workspace' ? 'flex' : 'hidden lg:flex'
            }`}
          >
            <CenterWorkspace
              engineState={engineState}
              telemetry={telemetry}
              onTelemetry={setTelemetry}
              aiOnline={aiConfigured}
              onOpenSecrets={() => {
                setSettingsCategory('secrets');
                setSettingsOpen(true);
              }}
              workspaceMode={workspaceMode}
              onChangeMode={setWorkspaceMode}
              messages={activeMessages}
              isSending={isSending}
              inputValue={inputValue}
              onInputChange={setInputValue}
              onSend={() => sendMessage()}
              attachments={attachments}
              onAddAttachment={(att) => setAttachments((prev) => [...prev, att])}
              onRemoveAttachment={(id) => setAttachments((prev) => prev.filter((a) => a.id !== id))}
              activeProvider={activeProvider}
              activeModel={activeModel}
              onSelectProviderModel={(provider, model) =>
                updateSettings((p) => ({
                  ...p,
                  ai: {
                    ...p.ai,
                    defaultProvider: provider,
                    nvidia: provider === 'nvidia' ? { ...p.ai.nvidia, model } : p.ai.nvidia,
                    openrouter: provider === 'openrouter' ? { ...p.ai.openrouter, model } : p.ai.openrouter,
                  },
                }))
              }
              availableModels={availableModels}
              isListening={isListening}
              onToggleVoice={toggleVoice}
              onQuickAction={handleWorkspaceQuickAction}
              onChangeOperationalState={(s) => {
                setOperationalState(s);
                if (s === 'sleep') setVisionEmotion('sleepiness');
                else if (s === 'idle' && visionEmotion === 'sleepiness') setVisionEmotion('confidence');
              }}
              onChangeDisintegration={setDisintegrationMode}
              onSelectManualEmotion={(em) =>
                updateSettings((p) => ({ ...p, emotion: { ...p.emotion, manualEmotion: em } }))
              }
              onSelectColorPreset={(presetId: ColorPresetId) =>
                updateSettings((p) => ({
                  ...p,
                  appearance: {
                    ...p.appearance,
                    preset: presetId,
                    palette: { ...COLOR_PRESETS[presetId].palette },
                  },
                }))
              }
              resetSignal={resetSignal}
              onResetCamera={() => {
                setDisintegrationMode('none');
                setResetSignal((n) => n + 1);
              }}
              onSpeakMessage={(msg) => {
                speakText(msg.content);
              }}
              backgroundStyle={settings.appearance.backgroundStyle}
              showThread={showThread}
              onToggleThread={() => setShowThread((v) => !v)}
            />
          </div>
        )}

        {/* Right Column: Integrated Browser Card + Bottom-Right VISION Assistant Card */}
        <div
          className={`flex min-h-0 flex-col gap-2.5 ${
            browserFullscreen
              ? 'flex-1 w-full'
              : `lg:w-[40%] lg:min-w-[420px] lg:max-w-[580px] ${
                  mobilePane === 'browser' ? 'flex flex-1' : 'hidden lg:flex'
                }`
          }`}
        >
          <BrowserPanel
            tabs={tabs}
            activeTabId={activeTabId}
            bookmarks={bookmarks}
            browserSettings={settings.browser}
            isFullscreen={browserFullscreen}
            displayName={settings.general.displayName}
            isElectronMode={isElectronBrowser}
            hideNativeView={settingsOpen || Boolean(confirmation)}
            onToggleFullscreen={() => setBrowserFullscreen((v) => !v)}
            onSelectTab={handleSelectTab}
            onNewTab={handleNewTab}
            onCloseTab={handleCloseTab}
            onNavigateTab={loadTabUrl}
            onBack={handleBack}
            onForward={handleForward}
            onRefresh={handleRefresh}
            onStop={handleStop}
            onHome={handleHome}
            onFindInPage={handleFindInPage}
            onStopFindInPage={handleStopFindInPage}
            onToggleBookmark={handleToggleBookmark}
            onToggleRenderMode={handleToggleRenderMode}
            onOpenBrowserSettings={() => {
              setSettingsCategory('browser');
              setSettingsOpen(true);
            }}
            searchResultsByTab={searchResultsByTab}
            pageHtmlByTab={pageHtmlByTab}
          />

          {!browserFullscreen && (
            <AssistantPanel
              operationalState={operationalState}
              aiOnline={aiConfigured}
              accentColor={settings.appearance.palette.mainParticles}
              secondaryColor={settings.appearance.palette.orbitalTrails}
              activeUrl={activeTab?.url ?? 'about:vision'}
              activePageTitle={activeTab?.title ?? ''}
              lastAssistantMessage={lastAssistantMessage}
              isVoiceActive={isListening}
              onToggleVoice={toggleVoice}
              onQuickAction={handleAssistantQuickAction}
            />
          )}
        </div>
      </div>
      </div>

      {/* Complete Settings & Secret Manager Modal */}
      <SettingsModal
        open={settingsOpen}
        initialCategory={settingsCategory}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onUpdateSettings={updateSettings}
        secrets={secrets}
        onSaveSecret={handleSaveSecret}
        onRemoveSecret={handleRemoveSecret}
        onTestSecret={handleTestSecret}
        telemetry={telemetry}
        detectedUserEmotion={detectedUserEmotion}
        visionEmotion={visionEmotion}
        operationalState={operationalState}
        onChangeOperationalState={setOperationalState}
        onTriggerDisintegration={(mode) => {
          setOperationalState('idle');
          setDisintegrationMode(mode);
        }}
        onTriggerReconstruction={(mode) => {
          setReconstructionMode(mode);
          setDisintegrationMode('none');
          setOperationalState('idle');
        }}
        memories={memories}
        onAddMemory={handleAddMemory}
        onDeleteMemory={handleDeleteMemory}
        bookmarks={bookmarks}
        onRemoveBookmark={(id) => setBookmarks((prev) => prev.filter((b) => b.id !== id))}
        history={history}
        onClearHistory={() => setHistory([])}
        onExportData={handleExportData}
        onTestVoice={speakText}
        neonConnected={neonConnected}
      />

      {/* Consequential action confirmation dialog */}
      {confirmation && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="confirm-title"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4"
        >
          <div className="w-full max-w-sm rounded-xl border border-slate-500/25 bg-[#0a1020] p-5 space-y-4">
            <div className="flex items-start gap-3">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
              <div>
                <h2 id="confirm-title" className="text-sm font-semibold text-slate-100">
                  {confirmation.title}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  {confirmation.description}
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmation(null)}
                className="rounded-lg border border-slate-500/20 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmation.onConfirm}
                className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-500"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
