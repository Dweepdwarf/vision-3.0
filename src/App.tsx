import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Globe, MessageSquare, Minus, ShieldAlert, Square, X } from 'lucide-react';
import type {
  AIProviderId,
  AISearchResult,
  AIUsageEntry,
  AudioMetricsFrame,
  BookmarkItem,
  BrowserSearchPayload,
  BrowserTab,
  CaptionMode,
  ChatAttachment,
  ChatMessage,
  ColorPresetId,
  ColourProfileId,
  Conversation,
  DeepResearchProgressState,
  DeepResearchReport,
  DeepResearchSubtopic,
  DisintegrationMode,
  EmotionId,
  EmotionWeight,
  EngineTelemetry,
  HistoryItem,
  HomeShortcutSlot,
  LiveCaptionState,
  MemoryRecord,
  ModelCatalogResponse,
  OperationalState,
  PageAskAction,
  PageAskResult,
  PendingConfirmation,
  PhysicalShapeId,
  ProviderSecretMeta,
  ReconstructionMode,
  SearchSourceItem,
  SecretProviderId,
  SettingsCategory,
  SpeechLifecycleState,
  VisionSettings,
  VoiceSessionState,
  WorkspaceMode,
} from './types/vision';
import type { ElectronBrowserState, ElectronTabSnapshot } from './types/electron';
import {
  DEFAULT_BOOKMARKS,
  DEFAULT_IDENTITY_PREFERENCE,
  DEFAULT_SETTINGS,
  NVIDIA_DEFAULT_MODELS,
  OPENROUTER_DEFAULT_MODELS,
  STORAGE_KEYS,
  createId,
} from './utils/defaults';
import {
  COLOR_PRESETS,
  COLOUR_PROFILES,
  mapPresetToColourProfile,
} from './engine/colorEngine';
import {
  detectBlendedEmotionsFromText,
  detectEmotionFromText,
  selectVisionResponseEmotion,
} from './engine/emotionEngine';
import { VISIONIdentityController } from './engine/VISIONIdentityController';
import type { AtomicParticleEngine } from './engine/AtomicParticleEngine';
import {
  MORPH_SHAPE_CATALOG,
  understandShapeRequest,
  type MorphShapeId,
} from './engine/morphology';
import { VisionAudioEngine, listAudioInputDevices } from './engine/AudioEngine';
import {
  buildSearchUrl,
  extractSearchFromUrl,
  isSafeHttpUrl,
  normalizeBrowserInput,
} from './utils/urlSecurity';
import {
  KNOWN_VOICE_SITES,
  isDuplicateTranscript,
  isIntentionalCancellation,
  matchWakePhrase,
  parseVoiceControlAction,
  prepareTextForSpeech,
  shouldAcceptRequestEvent,
} from './utils/voiceCommands';
import type { AtomicEngineState } from './engine/AtomicParticleEngine';
import { Sidebar } from './components/Sidebar';
import { CenterWorkspace } from './components/CenterWorkspace';
import { BrowserPanel } from './components/BrowserPanel';
import type { IntelligenceTabMode } from './components/SearchIntelligencePanel';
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
        audioAnimation: {
          ...DEFAULT_SETTINGS.voice.audioAnimation,
          ...saved.voice?.audioAnimation,
        },
        captions: {
          ...DEFAULT_SETTINGS.voice.captions,
          ...saved.voice?.captions,
        },
        reliability: {
          ...DEFAULT_SETTINGS.voice.reliability,
          ...saved.voice?.reliability,
        },
        elevenLabs: {
          ...DEFAULT_SETTINGS.voice.elevenLabs,
          ...saved.voice?.elevenLabs,
          favouriteVoiceIds: Array.isArray(saved.voice?.elevenLabs?.favouriteVoiceIds)
            ? saved.voice!.elevenLabs!.favouriteVoiceIds
            : [],
        },
      },
      ai: {
        ...DEFAULT_SETTINGS.ai,
        ...saved.ai,
        primary: { ...DEFAULT_SETTINGS.ai.primary, ...saved.ai?.primary },
        shortcuts:
          Array.isArray(saved.ai?.shortcuts) && saved.ai!.shortcuts.length === 5
            ? saved.ai!.shortcuts
            : DEFAULT_SETTINGS.ai.shortcuts,
        fallback: { ...DEFAULT_SETTINGS.ai.fallback, ...saved.ai?.fallback },
        params: { ...DEFAULT_SETTINGS.ai.params, ...saved.ai?.params },
        favourites: Array.isArray(saved.ai?.favourites) ? saved.ai!.favourites : [],
        notes: saved.ai?.notes && typeof saved.ai.notes === 'object' ? saved.ai.notes : {},
        recents: Array.isArray(saved.ai?.recents) ? saved.ai!.recents : [],
        comparisonIds: Array.isArray(saved.ai?.comparisonIds) ? saved.ai!.comparisonIds : [],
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
  const [openrouterCatalog, setOpenrouterCatalog] = useState<ModelCatalogResponse | null>(null);
  const [nvidiaCatalog, setNvidiaCatalog] = useState<ModelCatalogResponse | null>(null);
  const [catalogLoading, setCatalogLoading] = useState<Record<AIProviderId, boolean>>({
    openrouter: false,
    nvidia: false,
  });
  const [usageEntries, setUsageEntries] = useState<AIUsageEntry[]>(() =>
    readStored<AIUsageEntry[]>(STORAGE_KEYS.aiUsage, []),
  );
  const chatAbortRef = useRef<AbortController | null>(null);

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
  const [voiceSessionState, setVoiceSessionState] = useState<VoiceSessionState>('idle');
  const [, setSpeechLifecycle] = useState<SpeechLifecycleState>('idle');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [micLabel, setMicLabel] = useState('System default mic');
  const [liveCaption, setLiveCaption] = useState<LiveCaptionState>({
    id: 'cap-init',
    kind: 'none',
    text: '',
    progress: 0,
    visible: false,
    timestamp: 0,
  });

  const audioEngineRef = useRef<VisionAudioEngine | null>(null);
  const particleEngineRef = useRef<AtomicParticleEngine | null>(null);
  const identityControllerRef = useRef<VISIONIdentityController | null>(null);
  if (!identityControllerRef.current) {
    identityControllerRef.current = new VISIONIdentityController(
      settings.identity ?? DEFAULT_IDENTITY_PREFERENCE,
    );
  }
  const [emotionWeights, setEmotionWeights] = useState<EmotionWeight[]>([
    { id: 'confidence', weight: 1 },
  ]);
  const speechRecRef = useRef<SpeechRecInstance | null>(null);
  const wakeRecRef = useRef<SpeechRecInstance | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const activeVoiceReqIdRef = useRef<string | null>(null);
  const voiceSessionIdRef = useRef<string>(createId('vsess'));
  const lastFailedSpeechRef = useRef<string | null>(null);
  const captionFadeTimerRef = useRef<number>(0);
  const captionSyncTimerRef = useRef<number>(0);
  const lastTranscriptRef = useRef<{ text: string; at: number }>({ text: '', at: 0 });
  const bargeInTimerRef = useRef<number>(0);
  const startVoiceSessionRef = useRef<() => Promise<void>>(async () => undefined);
  const handleNewTabRef = useRef<(url?: string) => void>(() => undefined);
  const handleBackRef = useRef<(tabId: string) => void>(() => undefined);
  const activeVoiceSessionRef = useRef(false);
  const interruptedRef = useRef(false);
  const zeroAudioFrameRef = useRef<AudioMetricsFrame>({
    rms: 0,
    peak: 0,
    low: 0,
    mid: 0,
    high: 0,
    intensity: 0,
    voiceActive: false,
    speechOnset: false,
    silenceMs: 0,
    source: 'none',
  });

  const [tabs, setTabs] = useState<BrowserTab[]>([makeHomeTab()]);
  const [activeTabId, setActiveTabId] = useState<string>(DEFAULT_TAB_ID);
  const [searchResultsByTab, setSearchResultsByTab] = useState<Record<string, BrowserSearchPayload>>({});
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

  // VISION Search Intelligence & Research Session state
  const [intelligenceOpen, setIntelligenceOpen] = useState(false);
  const [intelligenceMode, setIntelligenceMode] = useState<IntelligenceTabMode>('ai_search');
  const [aiSearchResult, setAiSearchResult] = useState<AISearchResult | null>(null);
  const [aiSearchLoading, setAiSearchLoading] = useState(false);
  const [aiSearchError, setAiSearchError] = useState<string | null>(null);
  const [pageAskResult, setPageAskResult] = useState<PageAskResult | null>(null);
  const [pageAskLoading, setPageAskLoading] = useState(false);
  const [pageAskError, setPageAskError] = useState<string | null>(null);
  const [sessionVisitedPages, setSessionVisitedPages] = useState<
    Array<{ title: string; url: string; excerpt?: string; visitedAt: string }>
  >([]);
  const [researchState, setResearchState] = useState<DeepResearchProgressState>({
    status: 'idle',
    objective: '',
    phaseMessage: '',
    subtopics: [],
    sourcesCollected: [],
    report: null,
    error: null,
  });
  const researchAbortRef = useRef<AbortController | null>(null);
  const aiSearchAbortRef = useRef<AbortController | null>(null);
  const pageAskAbortRef = useRef<AbortController | null>(null);

  // Persist local caches cleanly
  useEffect(() => writeStored(STORAGE_KEYS.settings, settings), [settings]);
  useEffect(() => writeStored(STORAGE_KEYS.conversations, conversations), [conversations]);
  useEffect(() => writeStored(STORAGE_KEYS.memories, memories), [memories]);
  useEffect(() => writeStored(STORAGE_KEYS.bookmarks, bookmarks), [bookmarks]);
  useEffect(() => writeStored(STORAGE_KEYS.history, history), [history]);
  useEffect(() => writeStored(STORAGE_KEYS.aiUsage, usageEntries.slice(0, 500)), [usageEntries]);

  // Initialize audio engine once
  useEffect(() => {
    const engine = new VisionAudioEngine();
    audioEngineRef.current = engine;
    return () => {
      activeVoiceReqIdRef.current = null;
      window.clearInterval(bargeInTimerRef.current);
      window.clearInterval(captionSyncTimerRef.current);
      window.clearTimeout(captionFadeTimerRef.current);
      speechRecRef.current?.stop();
      wakeRecRef.current?.stop();
      ttsAbortRef.current?.abort();
      engine.dispose();
      audioEngineRef.current = null;
      Object.values(fetchAbortByTabRef.current).forEach((ctrl) => ctrl.abort());
      researchAbortRef.current?.abort();
      aiSearchAbortRef.current?.abort();
      pageAskAbortRef.current?.abort();
      chatAbortRef.current?.abort();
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

  // Keep audio engine sensitivity synced & resolve active microphone label
  useEffect(() => {
    audioEngineRef.current?.setSensitivity(settings.voice.sensitivity);
  }, [settings.voice.sensitivity]);

  useEffect(() => {
    const updateMicLabel = () => {
      listAudioInputDevices().then((list) => {
        const chosen =
          list.find((d) => d.id === settings.voice.microphoneId) ?? list[0];
        if (chosen) setMicLabel(chosen.label);
      });
    };
    updateMicLabel();
    navigator.mediaDevices?.addEventListener?.('devicechange', updateMicLabel);
    return () => {
      navigator.mediaDevices?.removeEventListener?.('devicechange', updateMicLabel);
    };
  }, [settings.voice.microphoneId]);

  // Zero-re-render audio telemetry sampler passed straight to 60 FPS sphere & waves
  const sampleAudio = useCallback((): Readonly<AudioMetricsFrame> => {
    const engine = audioEngineRef.current;
    if (!engine) return zeroAudioFrameRef.current;
    return engine.sampleMetrics('auto');
  }, []);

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

  const refreshCatalog = useCallback(
    async (provider: AIProviderId, force = false) => {
      setCatalogLoading((prev) => ({ ...prev, [provider]: true }));
      try {
        const params = new URLSearchParams();
        if (force) params.set('refresh', '1');
        if (provider === 'nvidia' && settings.ai.nvidia.baseUrl) {
          params.set('baseUrl', settings.ai.nvidia.baseUrl);
        }
        const qs = params.toString();
        const res = await fetch(`/api/ai/catalog/${provider}${qs ? `?${qs}` : ''}`);
        if (!res.ok) return;
        const json = (await res.json()) as ModelCatalogResponse;
        if (provider === 'openrouter') setOpenrouterCatalog(json);
        else setNvidiaCatalog(json);
      } catch {
        // Keep previous catalogue snapshot
      } finally {
        setCatalogLoading((prev) => ({ ...prev, [provider]: false }));
      }
    },
    [settings.ai.nvidia.baseUrl],
  );

  useEffect(() => {
    void refreshCatalog('openrouter', false);
    void refreshCatalog('nvidia', false);
  }, [refreshCatalog]);

  // Hydrate conversations, memories, AI preferences & usage from Neon PostgreSQL if connected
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
    fetch('/api/ai/usage?limit=500')
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { entries?: AIUsageEntry[] } | null) => {
        if (json?.entries && json.entries.length > 0) {
          setUsageEntries(json.entries);
        }
      })
      .catch(() => undefined);
    fetch('/api/ai/preferences')
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { preferences?: Partial<VisionSettings['ai']> } | null) => {
        if (json?.preferences) {
          const remote = json.preferences;
          setSettings((prev) => ({
            ...prev,
            ai: {
              ...prev.ai,
              ...(remote.primary ? { primary: remote.primary } : {}),
              ...(Array.isArray(remote.shortcuts) && remote.shortcuts.length === 5
                ? { shortcuts: remote.shortcuts }
                : {}),
              ...(remote.fallback ? { fallback: remote.fallback } : {}),
              ...(remote.params ? { params: remote.params } : {}),
              ...(Array.isArray(remote.favourites) ? { favourites: remote.favourites } : {}),
              ...(remote.notes ? { notes: remote.notes } : {}),
              ...(Array.isArray(remote.recents) ? { recents: remote.recents } : {}),
              ...(Array.isArray(remote.comparisonIds) ? { comparisonIds: remote.comparisonIds } : {}),
            },
          }));
        }
      })
      .catch(() => undefined);
  }, [neonConnected]);

  // Debounced sync of AI control centre preferences to Neon when connected
  useEffect(() => {
    if (!neonConnected) return;
    const timer = window.setTimeout(() => {
      fetch('/api/ai/preferences', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          primary: settings.ai.primary,
          shortcuts: settings.ai.shortcuts,
          fallback: settings.ai.fallback,
          params: settings.ai.params,
          favourites: settings.ai.favourites,
          notes: settings.ai.notes,
          recents: settings.ai.recents,
          comparisonIds: settings.ai.comparisonIds,
        }),
      }).catch(() => undefined);
    }, 900);
    return () => clearTimeout(timer);
  }, [
    neonConnected,
    settings.ai.primary,
    settings.ai.shortcuts,
    settings.ai.fallback,
    settings.ai.params,
    settings.ai.favourites,
    settings.ai.notes,
    settings.ai.recents,
    settings.ai.comparisonIds,
  ]);

  const recordUsage = useCallback(
    (entry: AIUsageEntry) => {
      setUsageEntries((prev) => [entry, ...prev].slice(0, 500));
      if (neonConnected) {
        fetch('/api/ai/usage', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(entry),
        }).catch(() => undefined);
      }
    },
    [neonConnected],
  );

  const handleClearUsage = useCallback(() => {
    setUsageEntries([]);
    if (neonConnected) {
      fetch('/api/ai/usage', { method: 'DELETE' }).catch(() => undefined);
    }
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

  // Per-conversation model takes priority; new chats inherit configured Primary AI
  const activeProvider: AIProviderId =
    activeConversation?.provider ?? settings.ai.primary.provider ?? settings.ai.defaultProvider;
  const activeModel: string =
    activeConversation?.model ??
    settings.ai.primary.modelId ??
    (activeProvider === 'nvidia' ? settings.ai.nvidia.model : settings.ai.openrouter.model);
  const activeModelName: string = useMemo(() => {
    if (activeConversation?.modelName) return activeConversation.modelName;
    if (
      activeProvider === settings.ai.primary.provider &&
      activeModel === settings.ai.primary.modelId &&
      settings.ai.primary.modelName
    ) {
      return settings.ai.primary.modelName;
    }
    const list =
      activeProvider === 'openrouter' ? openrouterCatalog?.models : nvidiaCatalog?.models;
    const found = list?.find((m) => m.id === activeModel);
    return found?.name ?? activeModel.split('/').pop() ?? activeModel;
  }, [
    activeConversation?.modelName,
    activeProvider,
    activeModel,
    settings.ai.primary,
    openrouterCatalog?.models,
    nvidiaCatalog?.models,
  ]);

  const isPrimaryActive =
    activeProvider === settings.ai.primary.provider &&
    activeModel === settings.ai.primary.modelId;

  const availableModels = useMemo(() => {
    const out: Array<{ provider: AIProviderId; model: string; label: string }> = [];
    const seen = new Set<string>();
    const add = (provider: AIProviderId, model: string, name?: string) => {
      const k = `${provider}::${model}`;
      if (!model || seen.has(k)) return;
      seen.add(k);
      const prefix = provider === 'openrouter' ? 'OpenRouter' : 'NVIDIA';
      out.push({ provider, model, label: `${prefix} · ${name || model.split('/').pop() || model}` });
    };

    // Always include Primary, configured shortcuts, and recents first
    add(settings.ai.primary.provider, settings.ai.primary.modelId, settings.ai.primary.modelName);
    for (const s of settings.ai.shortcuts) {
      add(s.provider, s.modelId, s.modelName);
    }
    for (const r of settings.ai.recents.slice(0, 6)) {
      add(r.provider, r.modelId, r.modelName);
    }
    for (const m of (openrouterCatalog?.models ?? []).slice(0, 60)) {
      add('openrouter', m.id, m.name);
    }
    for (const m of (nvidiaCatalog?.models ?? []).slice(0, 40)) {
      add('nvidia', m.id, m.name);
    }
    if (!openrouterCatalog?.models?.length) {
      for (const m of OPENROUTER_DEFAULT_MODELS) add('openrouter', m);
    }
    if (!nvidiaCatalog?.models?.length) {
      for (const m of NVIDIA_DEFAULT_MODELS) add('nvidia', m);
    }
    return out;
  }, [
    settings.ai.primary,
    settings.ai.shortcuts,
    settings.ai.recents,
    openrouterCatalog?.models,
    nvidiaCatalog?.models,
  ]);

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
      voiceSessionState,
      audioAnimation: settings.voice.audioAnimation,
      detectedUserEmotion,
      visionEmotion,
      emotionWeights,
      disintegrationMode,
      reconstructionMode,
      audioEnergy: 0,
      audioBass: 0,
      audioMid: 0,
      audioHigh: 0,
    }),
    [
      settings.appearance,
      settings.particleEngine,
      settings.emotion,
      settings.voice.audioAnimation,
      operationalState,
      voiceSessionState,
      detectedUserEmotion,
      visionEmotion,
      emotionWeights,
      disintegrationMode,
      reconstructionMode,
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
      if (json.ok && (provider === 'openrouter' || provider === 'nvidia')) {
        void refreshCatalog(provider, true);
      }
      return { ok: Boolean(json.ok), error: json.error, detail: json.detail };
    },
    [settings.ai.nvidia.baseUrl, refreshCatalog],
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

  const clearCaptionTimers = useCallback(() => {
    if (captionFadeTimerRef.current) {
      window.clearTimeout(captionFadeTimerRef.current);
      captionFadeTimerRef.current = 0;
    }
    if (captionSyncTimerRef.current) {
      window.clearInterval(captionSyncTimerRef.current);
      captionSyncTimerRef.current = 0;
    }
  }, []);

  const showLiveCaption = useCallback(
    (
      kind: LiveCaptionState['kind'],
      text: string,
      opts?: { progress?: number; autoHide?: boolean; fadeMs?: number; retryable?: boolean },
    ) => {
      if (captionFadeTimerRef.current) {
        window.clearTimeout(captionFadeTimerRef.current);
        captionFadeTimerRef.current = 0;
      }
      const nextId = createId('cap');
      setLiveCaption({
        id: nextId,
        kind,
        text,
        progress: opts?.progress ?? 0,
        visible: true,
        retryable: opts?.retryable,
        timestamp: Date.now(),
      });
      if (opts?.autoHide) {
        const delay = opts.fadeMs ?? settings.voice.captions.durationMs ?? 6000;
        captionFadeTimerRef.current = window.setTimeout(() => {
          setLiveCaption((cur) => (cur.id === nextId ? { ...cur, visible: false } : cur));
        }, Math.max(1200, delay));
      }
    },
    [settings.voice.captions.durationMs],
  );

  const stopSpeaking = useCallback(
    (markInterrupted = false) => {
      activeVoiceReqIdRef.current = null;
      clearCaptionTimers();
      ttsAbortRef.current?.abort();
      ttsAbortRef.current = null;
      audioEngineRef.current?.stopPlayback();
      setVoiceError(null);
      if (markInterrupted) {
        interruptedRef.current = true;
        setSpeechLifecycle('intentionally_interrupted');
        setVoiceSessionState('interrupted');
        setOperationalState('listening');
        showLiveCaption('interrupted', 'Stopped.', { autoHide: true, fadeMs: 1800 });
        window.setTimeout(() => {
          setVoiceSessionState((cur) => (cur === 'interrupted' ? 'idle' : cur));
        }, 450);
      } else {
        setSpeechLifecycle((cur) =>
          cur === 'generating_speech' || cur === 'playing_speech' ? 'intentionally_interrupted' : cur,
        );
        setVoiceSessionState((cur) => (cur === 'speaking' ? 'idle' : cur));
        setOperationalState((cur) => (cur === 'speaking' ? 'idle' : cur));
      }
    },
    [clearCaptionTimers, showLiveCaption],
  );

  // Real ElevenLabs streaming TTS synthesis with strict request-ID fencing,
  // safe single auto-retry on transient failure, and playback-synced live captions.
  const speakText = useCallback(
    async (text: string, opts?: { attempt?: number }): Promise<{ ok: boolean; error?: string }> => {
      const prepared = prepareTextForSpeech(text);
      if (!prepared) return { ok: false, error: 'Nothing to speak.' };
      const attempt = opts?.attempt ?? 0;

      // Cancel any superseded request intentionally and fence callbacks via monotonic request ID
      const prevAbort = ttsAbortRef.current;
      const reqId = createId('vreq');
      activeVoiceReqIdRef.current = reqId;
      if (!voiceSessionIdRef.current) voiceSessionIdRef.current = createId('vsess');
      clearCaptionTimers();
      prevAbort?.abort();
      const ac = new AbortController();
      ttsAbortRef.current = ac;
      interruptedRef.current = false;
      audioEngineRef.current?.stopPlayback();
      setVoiceError(null);

      try {
        setSpeechLifecycle('generating_speech');
        setVoiceSessionState('processing');
        if (settings.voice.captions.showAssistantSpeech && attempt === 0) {
          showLiveCaption('assistant_response', prepared, { progress: 0 });
        }

        const res = await fetch('/api/voice/speak', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: ac.signal,
          body: JSON.stringify({
            text: prepared,
            voiceId: settings.voice.elevenLabs.voiceId,
            modelId: settings.voice.elevenLabs.modelId,
            stability: settings.voice.elevenLabs.stability,
            similarityBoost: settings.voice.elevenLabs.similarityBoost,
            style: settings.voice.elevenLabs.style,
            speed: settings.voice.elevenLabs.speed,
            speakerBoost: settings.voice.elevenLabs.speakerBoost,
            outputFormat: settings.voice.elevenLabs.outputFormat,
            timeoutMs: settings.voice.reliability.speechTimeoutMs,
            requestId: reqId,
            sessionId: voiceSessionIdRef.current,
            emotion: settings.emotion.manualEmotion ?? visionEmotion,
            stream: true,
          }),
        });

        if (!shouldAcceptRequestEvent(activeVoiceReqIdRef.current, reqId)) {
          return { ok: false };
        }

        if (!res.ok) {
          const json = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
          if (isIntentionalCancellation(json.code) || isIntentionalCancellation(json.error)) {
            return { ok: false };
          }
          const isTransient = res.status >= 502 && res.status <= 504;
          if (
            isTransient &&
            settings.voice.reliability.autoRetry &&
            attempt === 0 &&
            shouldAcceptRequestEvent(activeVoiceReqIdRef.current, reqId)
          ) {
            return await speakText(text, { attempt: 1 });
          }
          const msg = json.error ?? `ElevenLabs HTTP ${res.status}`;
          lastFailedSpeechRef.current = text;
          setSpeechLifecycle('failed');
          setVoiceError(msg);
          setVoiceSessionState('error');
          setOperationalState('idle');
          showLiveCaption('error', `${msg}`, { autoHide: false, retryable: true });
          return { ok: false, error: msg };
        }

        const blob = await res.blob();
        if (ac.signal.aborted || !shouldAcceptRequestEvent(activeVoiceReqIdRef.current, reqId)) {
          return { ok: false };
        }

        lastFailedSpeechRef.current = null;
        setSpeechLifecycle('playing_speech');
        setOperationalState('speaking');
        setVoiceSessionState('speaking');

        if (settings.voice.captions.showAssistantSpeech) {
          showLiveCaption('speaking', prepared, { progress: 0 });
          if (settings.voice.captions.syncWithPlayback) {
            captionSyncTimerRef.current = window.setInterval(() => {
              if (!shouldAcceptRequestEvent(activeVoiceReqIdRef.current, reqId)) {
                window.clearInterval(captionSyncTimerRef.current);
                captionSyncTimerRef.current = 0;
                return;
              }
              const prog = audioEngineRef.current?.getPlaybackProgress();
              if (!prog) return;
              setLiveCaption((cur) =>
                cur.kind === 'speaking' ? { ...cur, progress: prog.ratio } : cur,
              );
            }, 85);
          }
        }

        await audioEngineRef.current?.playAudioBlob(
          blob,
          () => {
            if (!shouldAcceptRequestEvent(activeVoiceReqIdRef.current, reqId)) return;
            window.clearInterval(captionSyncTimerRef.current);
            captionSyncTimerRef.current = 0;
            activeVoiceReqIdRef.current = null;
            if (ttsAbortRef.current === ac) ttsAbortRef.current = null;
            setOperationalState('idle');
            if (!interruptedRef.current) {
              setSpeechLifecycle('completed');
              setVoiceSessionState('idle');
              if (settings.voice.captions.showAssistantSpeech) {
                showLiveCaption('assistant_response', prepared, { progress: 1, autoHide: true });
              }
              if (
                settings.voice.autoListenAfterResponse &&
                settings.voice.mode === 'continuous' &&
                !settings.voice.muted
              ) {
                window.setTimeout(() => {
                  if (!settings.voice.muted && !activeVoiceSessionRef.current) {
                    void startVoiceSessionRef.current();
                  }
                }, 260);
              }
            }
          },
          reqId,
        );
        return { ok: true };
      } catch (err) {
        if (!shouldAcceptRequestEvent(activeVoiceReqIdRef.current, reqId)) {
          return { ok: false };
        }
        if (isIntentionalCancellation(err)) {
          return { ok: false };
        }
        if (
          err instanceof TypeError &&
          settings.voice.reliability.autoRetry &&
          attempt === 0
        ) {
          return await speakText(text, { attempt: 1 });
        }
        const msg = err instanceof Error ? err.message : 'Unable to play voice output.';
        lastFailedSpeechRef.current = text;
        setSpeechLifecycle('failed');
        setVoiceError(msg);
        setVoiceSessionState('error');
        setOperationalState('idle');
        showLiveCaption('error', msg, { autoHide: false, retryable: true });
        return { ok: false, error: msg };
      }
    },
    [
      clearCaptionTimers,
      showLiveCaption,
      settings.voice.elevenLabs,
      settings.voice.reliability,
      settings.voice.captions.showAssistantSpeech,
      settings.voice.captions.syncWithPlayback,
      settings.voice.autoListenAfterResponse,
      settings.voice.mode,
      settings.voice.muted,
      settings.emotion.manualEmotion,
      visionEmotion,
    ],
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

      // Detect search engine URL (including Google Images/News/Videos/Maps verticals)
      const parsedSearch = extractSearchFromUrl(normalized);
      if (parsedSearch) {
        setPageHtmlByTab((prev) => {
          const next = { ...prev };
          delete next[tabId];
          return next;
        });
        try {
          const res = await fetch(
            `/api/browser/search?q=${encodeURIComponent(parsedSearch.query)}&vertical=${encodeURIComponent(parsedSearch.vertical)}`,
            { signal: controller.signal },
          );
          const json = (await res.json()) as Partial<BrowserSearchPayload> & { error?: string };
          const payload: BrowserSearchPayload = {
            query: parsedSearch.query,
            vertical: json.vertical ?? parsedSearch.vertical,
            canonicalGoogleUrl: json.canonicalGoogleUrl ?? normalized,
            searchProvider: json.searchProvider ?? 'duckduckgo_wiki',
            providerLabel: json.providerLabel ?? 'Live Web Search',
            results: Array.isArray(json.results) ? json.results : [],
            note: json.note,
            error: json.error,
          };
          setSearchResultsByTab((prev) => ({ ...prev, [tabId]: payload }));
          setTabs((prev) =>
            prev.map((t) =>
              t.id === tabId
                ? {
                    ...t,
                    title:
                      parsedSearch.vertical === 'all'
                        ? `Search: ${parsedSearch.query}`
                        : `Google ${parsedSearch.vertical[0].toUpperCase() + parsedSearch.vertical.slice(1)}: ${parsedSearch.query}`,
                    favicon: undefined,
                    isLoading: false,
                  }
                : t,
            ),
          );
          setHistory((prev) => [
            {
              id: createId('hist'),
              title: `Search: ${parsedSearch.query}`,
              url: normalized,
              visitedAt: new Date().toISOString(),
            },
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
        setSessionVisitedPages((prev) => [
          {
            title,
            url: json.finalUrl || normalized,
            excerpt: json.excerpt?.slice(0, 400),
            visitedAt: new Date().toISOString(),
          },
          ...prev.filter((p) => p.url !== (json.finalUrl || normalized)).slice(0, 11),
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

  // Build compact browsing & research context string for VISION follow-ups
  const buildResearchContextSummary = useCallback((): string => {
    const parts: string[] = [];
    const activeSearch = activeTab ? searchResultsByTab[activeTab.id] : undefined;
    if (activeSearch) {
      parts.push(
        `Current browser search query: "${activeSearch.query}" (vertical: ${activeSearch.vertical}, backend: ${activeSearch.providerLabel}).`,
      );
      if (activeSearch.results.length > 0) {
        parts.push(
          `Visible search results:\n${activeSearch.results
            .slice(0, 6)
            .map((r, i) => `[${r.id ?? i + 1}] ${r.title} (${r.url})`)
            .join('\n')}`,
        );
      }
    }
    if (aiSearchResult) {
      parts.push(
        `Latest AI Search for "${aiSearchResult.query}":\n${aiSearchResult.answer.slice(0, 900)}`,
      );
      if (aiSearchResult.sources.length > 0) {
        parts.push(
          `AI Search sources:\n${aiSearchResult.sources
            .slice(0, 6)
            .map(
              (s) =>
                `[${s.id}] ${s.title} — ${s.url}${s.publishedDate ? ` (${s.publishedDate})` : ''}`,
            )
            .join('\n')}`,
        );
      }
    } else if (researchState.report) {
      parts.push(
        `Latest Deep Research on "${researchState.report.objective}":\n${researchState.report.summary.slice(0, 900)}`,
      );
      parts.push(
        `Research sources:\n${researchState.report.sources
          .slice(0, 8)
          .map((s) => `[${s.id}] ${s.title} — ${s.url}`)
          .join('\n')}`,
      );
    }
    if (sessionVisitedPages.length > 0) {
      parts.push(
        `Pages opened during this session:\n${sessionVisitedPages
          .slice(0, 5)
          .map((p) => `- ${p.title} (${p.url})`)
          .join('\n')}`,
      );
    }
    return parts.join('\n\n');
  }, [activeTab, searchResultsByTab, aiSearchResult, researchState.report, sessionVisitedPages]);

  const handleToggleIntelligence = useCallback((open: boolean, mode?: IntelligenceTabMode) => {
    setIntelligenceOpen(open);
    if (mode) setIntelligenceMode(mode);
  }, []);

  const handleRunAISearch = useCallback(
    async (query: string, followUpInstruction?: string) => {
      const clean = query.trim();
      if (!clean) return;
      aiSearchAbortRef.current?.abort();
      const ac = new AbortController();
      aiSearchAbortRef.current = ac;

      setIntelligenceOpen(true);
      setIntelligenceMode('ai_search');
      setAiSearchLoading(true);
      setAiSearchError(null);
      setOperationalState('thinking');

      try {
        const res = await fetch('/api/ai/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: ac.signal,
          body: JSON.stringify({
            query: clean,
            vertical: activeTab ? searchResultsByTab[activeTab.id]?.vertical ?? 'all' : 'all',
            followUpInstruction,
            priorContext: buildResearchContextSummary().slice(0, 2000),
            provider: activeProvider,
            fallbackProvider: settings.ai.fallbackProvider,
            model: activeModel,
            nvidiaBaseUrl: settings.ai.nvidia.baseUrl,
            language: settings.general.language,
          }),
        });
        const json = (await res.json()) as AISearchResult & { error?: string };
        if (!res.ok) {
          throw new Error(json.error ?? `AI Search returned HTTP ${res.status}.`);
        }
        setAiSearchResult(json);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setAiSearchError(err instanceof Error ? err.message : 'AI Search failed.');
      } finally {
        if (aiSearchAbortRef.current === ac) aiSearchAbortRef.current = null;
        setAiSearchLoading(false);
        setOperationalState('idle');
      }
    },
    [
      activeTab,
      searchResultsByTab,
      buildResearchContextSummary,
      activeProvider,
      settings.ai.fallbackProvider,
      settings.ai.nvidia.baseUrl,
      settings.general.language,
      activeModel,
    ],
  );

  const handleOpenAllSources = useCallback(
    (sources: SearchSourceItem[]) => {
      const valid = sources.filter((s) => isSafeHttpUrl(s.url)).slice(0, 3);
      valid.forEach((src, i) => {
        window.setTimeout(() => {
          if (isElectronBrowser && window.visionBrowser) {
            void window.visionBrowser.createTab(src.url, i === 0);
          } else {
            const newTab = { ...makeHomeTab(), id: createId('tab') };
            setTabs((prev) => [...prev, newTab]);
            if (i === 0) setActiveTabId(newTab.id);
            setTimeout(() => loadTabUrl(newTab.id, src.url), 0);
          }
        }, i * 120);
      });
    },
    [isElectronBrowser, loadTabUrl],
  );

  const handleAskAboutPage = useCallback(
    async (params: {
      action: PageAskAction;
      question?: string;
      selectedParagraph?: string;
    }) => {
      if (!activeTab || activeTab.url === 'about:vision') return;
      pageAskAbortRef.current?.abort();
      const ac = new AbortController();
      pageAskAbortRef.current = ac;

      setIntelligenceOpen(true);
      setIntelligenceMode('page_ask');
      setPageAskLoading(true);
      setPageAskError(null);
      setOperationalState('thinking');

      try {
        let pageText = pageHtmlByTab[activeTab.id]?.textContent ?? '';
        let pageTitle = pageHtmlByTab[activeTab.id]?.title ?? activeTab.title;
        let pageUrl = activeTab.url;

        if (isElectronBrowser && window.visionBrowser) {
          const live = await window.visionBrowser.readPageContent(activeTab.id).catch(() => null);
          if (live) {
            pageText = live.textContent;
            pageTitle = live.title;
            pageUrl = live.url;
          }
        }

        const compareContext =
          params.action === 'compare' ? buildResearchContextSummary().slice(0, 3500) : undefined;

        const res = await fetch('/api/ai/page-ask', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: ac.signal,
          body: JSON.stringify({
            action: params.action,
            question: params.question,
            selectedParagraph: params.selectedParagraph,
            pageUrl,
            pageTitle,
            pageText: pageText || undefined,
            compareContext,
            provider: activeProvider,
            fallbackProvider: settings.ai.fallbackProvider,
            model: activeModel,
            nvidiaBaseUrl: settings.ai.nvidia.baseUrl,
            language: settings.general.language,
          }),
        });
        const json = (await res.json()) as PageAskResult & { error?: string };
        if (!res.ok) {
          throw new Error(json.error ?? `Unable to analyze page (HTTP ${res.status}).`);
        }
        setPageAskResult(json);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setPageAskError(err instanceof Error ? err.message : 'Unable to analyze this page.');
      } finally {
        if (pageAskAbortRef.current === ac) pageAskAbortRef.current = null;
        setPageAskLoading(false);
        setOperationalState('idle');
      }
    },
    [
      activeTab,
      pageHtmlByTab,
      isElectronBrowser,
      buildResearchContextSummary,
      activeProvider,
      settings.ai.fallbackProvider,
      settings.ai.nvidia.baseUrl,
      settings.general.language,
      activeModel,
    ],
  );

  const handleCancelDeepResearch = useCallback(() => {
    researchAbortRef.current?.abort();
    researchAbortRef.current = null;
    setResearchState((prev) => ({
      ...prev,
      status: 'cancelled',
      phaseMessage: 'Research cancelled.',
    }));
    setOperationalState('idle');
  }, []);

  const handleStartDeepResearch = useCallback(
    async (objective: string) => {
      const clean = objective.trim();
      if (!clean) return;
      researchAbortRef.current?.abort();
      const ac = new AbortController();
      researchAbortRef.current = ac;

      setIntelligenceOpen(true);
      setIntelligenceMode('deep_research');
      setMobilePane('browser');
      setOperationalState('thinking');
      setResearchState({
        status: 'planning',
        objective: clean,
        phaseMessage: 'Starting deep research...',
        subtopics: [],
        sourcesCollected: [],
        report: null,
        error: null,
      });

      try {
        const res = await fetch('/api/ai/research', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: ac.signal,
          body: JSON.stringify({
            objective: clean,
            priorContext: buildResearchContextSummary().slice(0, 1500),
            provider: activeProvider,
            fallbackProvider: settings.ai.fallbackProvider,
            model: activeModel,
            nvidiaBaseUrl: settings.ai.nvidia.baseUrl,
            language: settings.general.language,
          }),
        });
        if (!res.ok || !res.body) {
          const errJson = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(errJson.error ?? `Research failed (HTTP ${res.status}).`);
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
                status?: DeepResearchProgressState['status'];
                message?: string;
                phaseMessage?: string;
                subtopics?: DeepResearchSubtopic[];
                subtopic?: DeepResearchSubtopic;
                source?: SearchSourceItem;
                report?: DeepResearchReport;
                error?: string;
              };
              if (evt.type === 'phase') {
                setResearchState((prev) => ({
                  ...prev,
                  status: evt.status ?? prev.status,
                  phaseMessage: evt.message ?? prev.phaseMessage,
                }));
              } else if (evt.type === 'subtopics' && evt.subtopics) {
                setResearchState((prev) => ({ ...prev, subtopics: evt.subtopics! }));
              } else if (evt.type === 'subtopic_update' && evt.subtopic) {
                setResearchState((prev) => ({
                  ...prev,
                  phaseMessage: evt.phaseMessage ?? prev.phaseMessage,
                  subtopics: prev.subtopics.map((s) =>
                    s.id === evt.subtopic!.id ? evt.subtopic! : s,
                  ),
                }));
              } else if (evt.type === 'source' && evt.source) {
                setResearchState((prev) => ({
                  ...prev,
                  sourcesCollected: prev.sourcesCollected.some((s) => s.url === evt.source!.url)
                    ? prev.sourcesCollected
                    : [...prev.sourcesCollected, evt.source!],
                }));
              } else if (evt.type === 'report' && evt.report) {
                setResearchState((prev) => ({
                  ...prev,
                  status: 'done',
                  phaseMessage: `Report ready (${evt.report!.sources.length} sources)`,
                  report: evt.report!,
                }));
              } else if (evt.type === 'error') {
                throw new Error(evt.error ?? 'Deep research failed.');
              }
            } catch (parseErr) {
              if (parseErr instanceof Error && !parseErr.message.includes('JSON')) {
                throw parseErr;
              }
            }
          }
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setResearchState((prev) => ({
          ...prev,
          status: 'error',
          error: err instanceof Error ? err.message : 'Deep research failed.',
          phaseMessage: 'Research stopped due to error.',
        }));
      } finally {
        if (researchAbortRef.current === ac) researchAbortRef.current = null;
        setOperationalState('idle');
      }
    },
    [
      buildResearchContextSummary,
      activeProvider,
      settings.ai.fallbackProvider,
      settings.ai.nvidia.baseUrl,
      settings.general.language,
      activeModel,
    ],
  );

  // Send real chat message with SSE streaming & emotion intelligence
  const sendMessage = useCallback(
    async (overridePrompt?: string, opts?: { fromVoice?: boolean; skipMorph?: boolean }) => {
      const text = (overridePrompt ?? inputValue).trim();
      if (!text || isSending) return;
      const fromVoice = Boolean(opts?.fromVoice);

      // Supersede any prior TTS cleanly using fenced stopSpeaking (never surfaces generic cancel error)
      if (activeVoiceReqIdRef.current || audioEngineRef.current?.isPlayingOutput()) {
        stopSpeaking(false);
      }

      // Immediately morph VISION's own atomic particle body on natural-language shape requests
      // WITHOUT interrupting or blocking the AI conversation reply or TTS!
      const morphIntent = opts?.skipMorph ? null : understandShapeRequest(text);
      if (morphIntent?.detected && particleEngineRef.current) {
        if (morphIntent.action === 'flap') {
          if (particleEngineRef.current.getActiveMorphShape() === 'atomic_sphere') {
            void particleEngineRef.current.morphToShape('butterfly', {
              source: fromVoice ? 'voice' : 'user',
              reason: 'Transforming into butterfly to flap wings',
              keepTalking: morphIntent.keepTalking,
              flapBoost: true,
            });
          } else {
            particleEngineRef.current.triggerWingFlap();
          }
        } else {
          void particleEngineRef.current.morphToShape(morphIntent.shapeId, {
            customDescription: morphIntent.customDescription,
            source: fromVoice ? 'voice' : 'user',
            reason:
              morphIntent.action === 'restore_original'
                ? 'Returned to original atomic form'
                : `Transforming into ${morphIntent.label}`,
            keepTalking: morphIntent.keepTalking,
            flapBoost: MORPH_SHAPE_CATALOG[morphIntent.shapeId]?.hasWings,
          });
        }
      }

      // Natural follow-up command: "open the second source" / "open source 2" / "open first result"
      const openSourceMatch = text.match(
        /^\s*open\s+(?:the\s+)?(first|second|third|fourth|fifth|1st|2nd|3rd|4th|5th|\d+)(?:st|nd|rd|th)?\s+(?:source|result|link)\b/i,
      );
      if (openSourceMatch) {
        const ordinalMap: Record<string, number> = {
          first: 1,
          '1st': 1,
          second: 2,
          '2nd': 2,
          third: 3,
          '3rd': 3,
          fourth: 4,
          '4th': 4,
          fifth: 5,
          '5th': 5,
        };
        const rawIdx = openSourceMatch[1].toLowerCase();
        const idx = ordinalMap[rawIdx] ?? parseInt(rawIdx, 10);
        const sourceList =
          aiSearchResult?.sources?.length
            ? aiSearchResult.sources
            : researchState.report?.sources?.length
              ? researchState.report.sources
              : activeTab
                ? searchResultsByTab[activeTab.id]?.results ?? []
                : [];
        const picked = Number.isFinite(idx) && idx >= 1 ? sourceList[idx - 1] : undefined;
        if (picked && isSafeHttpUrl(picked.url)) {
          if (!overridePrompt) setInputValue('');
          loadTabUrl(activeTabId, picked.url);
          setMobilePane('browser');
          const now = new Date().toISOString();
          const uMsg: ChatMessage = { id: createId('msg'), role: 'user', content: text, createdAt: now };
          const aMsg: ChatMessage = {
            id: createId('msg'),
            role: 'assistant',
            content: `Opening source [${idx}] "${picked.title}" inside the VISION browser tab.`,
            createdAt: now,
          };
          if (!fromVoice) setShowThread(true);
          else if (settings.voice.captions.showAssistantSpeech) {
            showLiveCaption('assistant_response', aMsg.content, { autoHide: true });
          }
          if (!activeConversationId) {
            const newConv: Conversation = {
              id: createId('conv'),
              title: text.slice(0, 42),
              pinned: false,
              createdAt: now,
              updatedAt: now,
              messages: [uMsg, aMsg],
            };
            setConversations((prev) => [newConv, ...prev]);
            setActiveConversationId(newConv.id);
          } else {
            setConversations((prev) =>
              prev.map((c) =>
                c.id === activeConversationId
                  ? { ...c, updatedAt: now, messages: [...c.messages, uMsg, aMsg] }
                  : c,
              ),
            );
          }
          return;
        }
      }

      // Natural command: "search <query>" triggers Google Search + VISION AI Search
      const searchCmdMatch = text.match(/^\s*search(?:\s+(?:google|the web))?\s+(?:for\s+)?(.{2,200})$/i);
      if (searchCmdMatch && !text.includes('?')) {
        const q = searchCmdMatch[1].replace(/[.]+$/, '').trim();
        if (q) {
          if (!overridePrompt) setInputValue('');
          loadTabUrl(activeTabId, buildSearchUrl(q, settings.browser.searchEngine));
          setMobilePane('browser');
          void handleRunAISearch(q);
          return;
        }
      }

      const now = new Date().toISOString();
      const userEmo = settings.emotion.detectionEnabled
        ? detectEmotionFromText(text)
        : detectedUserEmotion;
      setDetectedUserEmotion(userEmo);

      const responseEmo = selectVisionResponseEmotion(userEmo, 'thinking');
      setVisionEmotion(responseEmo);
      if (settings.emotion.detectionEnabled) {
        const blendedUser = detectBlendedEmotionsFromText(text);
        setEmotionWeights([
          { id: responseEmo, weight: 0.65 },
          ...(blendedUser.slice(0, 1).map((e) => ({ id: e.id, weight: 0.35 }))),
        ]);
      } else {
        setEmotionWeights([{ id: responseEmo, weight: 1 }]);
      }
      setOperationalState('thinking');
      setSpeechLifecycle('receiving_ai');
      if (!fromVoice) {
        setShowThread(true);
      } else {
        showLiveCaption('processing', 'Thinking…');
      }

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
        modelName: activeModelName,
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
          provider: activeProvider,
          model: activeModel,
          modelName: activeModelName,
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
          provider: activeProvider,
          model: activeModel,
          modelName: activeModelName,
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

      // Track recent model usage cleanly
      updateSettings((p) => {
        const nextRecents = [
          {
            provider: activeProvider,
            modelId: activeModel,
            modelName: activeModelName,
            usedAt: now,
          },
          ...p.ai.recents.filter(
            (r) => !(r.provider === activeProvider && r.modelId === activeModel),
          ),
        ].slice(0, 12);
        return { ...p, ai: { ...p.ai, recents: nextRecents } };
      });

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

      const researchContextBlock = buildResearchContextSummary();
      const activeMorphCtx = particleEngineRef.current
        ? {
            shapeId: particleEngineRef.current.getActiveMorphShape(),
            label: particleEngineRef.current.getActiveMorphLabel(),
          }
        : undefined;
      const identityPrompt = identityControllerRef.current
        ? `\n\n${identityControllerRef.current.buildIdentitySystemPrompt(undefined, activeMorphCtx)}`
        : '';
      const systemPrompt = `You are VISION, a calm, intelligent, concise personal AI desktop assistant with integrated browser, search intelligence, and voice control. ${langInstruction} Be honest, cite numbered sources [n] when answering from search/research context, and never fabricate URLs, facts, or dates. Never claim an external action succeeded unless confirmed.${identityPrompt}${memorySummary}${pageContext}${researchContextBlock ? `\n\nActive search & browsing context:\n${researchContextBlock}` : ''}`;

      const apiMessages = [
        { role: 'system' as const, content: systemPrompt },
        ...targetConv.messages
          .filter((m) => m.id !== assistantMsgId && (m.role === 'user' || m.role === 'assistant') && !m.error)
          .slice(-16)
          .map((m) => ({
            role: m.role as 'user' | 'assistant',
            content: m.id === userMsg.id ? m.content + attachmentText : m.content,
          })),
      ];

      chatAbortRef.current?.abort();
      const ac = new AbortController();
      chatAbortRef.current = ac;
      const reqStart = Date.now();

      let accumulated = '';
      let usedProvider: AIProviderId = activeProvider;
      let usedModel = activeModel;
      let usedModelName = activeModelName;
      let fallbackFrom: ChatMessage['fallbackFrom'];
      let finalUsage: ChatMessage['usage'];
      let finalCost: number | undefined;
      let finalLatency: number | undefined;

      try {
        const res = await fetch('/api/ai/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: ac.signal,
          body: JSON.stringify({
            provider: activeProvider,
            model: activeModel,
            modelName: activeModelName,
            nvidiaBaseUrl: settings.ai.nvidia.baseUrl,
            params: settings.ai.params,
            fallbackConfig: settings.ai.fallback.enabled ? settings.ai.fallback : null,
            messages: apiMessages,
          }),
        });

        if (!res.ok) {
          const errJson = (await res.json().catch(() => ({}))) as {
            error?: string;
            code?: string;
            retryable?: boolean;
          };
          const err = new Error(errJson.error ?? `Provider returned HTTP ${res.status}.`);
          (err as Error & { code?: string; retryable?: boolean }).code = errJson.code;
          (err as Error & { code?: string; retryable?: boolean }).retryable = errJson.retryable;
          throw err;
        }

        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const json = (await res.json()) as {
            content?: string;
            provider?: AIProviderId;
            model?: string;
            modelName?: string;
            fallbackFrom?: ChatMessage['fallbackFrom'];
            usage?: ChatMessage['usage'];
            estimatedCostUsd?: number;
            latencyMs?: number;
          };
          accumulated = json.content ?? '';
          usedProvider = json.provider ?? activeProvider;
          usedModel = json.model ?? activeModel;
          usedModelName = json.modelName ?? activeModelName;
          fallbackFrom = json.fallbackFrom;
          finalUsage = json.usage;
          finalCost = json.estimatedCostUsd;
          finalLatency = json.latencyMs ?? Date.now() - reqStart;
        } else {
          if (!res.body) throw new Error('Empty response stream received from server.');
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
              let evt: {
                type: string;
                text?: string;
                error?: string;
                code?: string;
                provider?: AIProviderId;
                model?: string;
                modelName?: string;
                fallbackFrom?: ChatMessage['fallbackFrom'];
                usage?: ChatMessage['usage'];
                estimatedCostUsd?: number;
                latencyMs?: number;
              };
              try {
                evt = JSON.parse(jsonStr);
              } catch {
                continue;
              }
              if (evt.type === 'meta') {
                if (evt.provider) usedProvider = evt.provider;
                if (evt.model) usedModel = evt.model;
                if (evt.modelName) usedModelName = evt.modelName;
                if (evt.fallbackFrom) fallbackFrom = evt.fallbackFrom;
              } else if (evt.type === 'delta' && evt.text) {
                accumulated += evt.text;
                const displayText = VISIONIdentityController.stripMarkers(accumulated);
                if (fromVoice && settings.voice.captions.showAssistantSpeech && displayText) {
                  showLiveCaption('assistant_response', displayText, { progress: 0 });
                }
                setConversations((prev) =>
                  prev.map((c) =>
                    c.id !== convId
                      ? c
                      : {
                          ...c,
                          messages: c.messages.map((m) =>
                            m.id === assistantMsgId
                              ? {
                                  ...m,
                                  content: displayText,
                                  provider: usedProvider,
                                  model: usedModel,
                                  modelName: usedModelName,
                                  fallbackFrom,
                                }
                              : m,
                          ),
                        },
                  ),
                );
              } else if (evt.type === 'usage' && evt.usage) {
                finalUsage = evt.usage;
                finalCost = evt.estimatedCostUsd;
                setConversations((prev) =>
                  prev.map((c) =>
                    c.id !== convId
                      ? c
                      : {
                          ...c,
                          messages: c.messages.map((m) =>
                            m.id === assistantMsgId
                              ? { ...m, usage: evt.usage, estimatedCostUsd: evt.estimatedCostUsd }
                              : m,
                          ),
                        },
                  ),
                );
              } else if (evt.type === 'done') {
                if (evt.usage) finalUsage = evt.usage;
                if (evt.estimatedCostUsd !== undefined) finalCost = evt.estimatedCostUsd;
                if (evt.latencyMs !== undefined) finalLatency = evt.latencyMs;
              } else if (evt.type === 'error') {
                const streamErr = new Error(evt.error ?? 'Stream error');
                (streamErr as Error & { code?: string }).code = evt.code;
                throw streamErr;
              }
            }
          }
          finalLatency = finalLatency ?? Date.now() - reqStart;
        }

        const finalVisionEmo = selectVisionResponseEmotion(userEmo, 'idle');
        setVisionEmotion(finalVisionEmo);
        setEmotionWeights(
          userEmo !== finalVisionEmo
            ? [
                { id: finalVisionEmo, weight: 0.72 },
                { id: userEmo, weight: 0.28 },
              ]
            : [{ id: finalVisionEmo, weight: 1 }],
        );

        // Parse optional AI-initiated [[VISION_MORPH:{"shape":"..."}]] tag safely before stripping
        const morphTagRx = /\[\[VISION_MORPH:([\s\S]*?)\]\]/g;
        let lastMorphJson: string | null = null;
        let mTag: RegExpExecArray | null;
        while ((mTag = morphTagRx.exec(accumulated)) !== null) {
          lastMorphJson = mTag[1].trim();
        }
        if (lastMorphJson && particleEngineRef.current) {
          try {
            const parsedMorph = JSON.parse(lastMorphJson) as {
              shape?: string;
              reason?: string;
              customDescription?: string;
            };
            const shapeKey = parsedMorph.shape as MorphShapeId | undefined;
            if (shapeKey && shapeKey in MORPH_SHAPE_CATALOG) {
              void particleEngineRef.current.morphToShape(shapeKey, {
                source: 'ai',
                reason: parsedMorph.reason ?? `AI morphed into ${MORPH_SHAPE_CATALOG[shapeKey].label}`,
                customDescription: parsedMorph.customDescription,
                emotion: finalVisionEmo,
                flapBoost: MORPH_SHAPE_CATALOG[shapeKey].hasWings,
              });
            }
          } catch {
            // Malformed AI tag is safely ignored and stripped
          }
        }

        // Apply any validated physical expression intent proposed by VISION and strip raw JSON tags
        const expressionResult = identityControllerRef.current
          ? identityControllerRef.current.applyAIResponseText(accumulated)
          : { cleanText: VISIONIdentityController.stripMarkers(accumulated), appliedIntent: null, validationError: null };
        const cleanReply = expressionResult.cleanText;

        const finalizedConv: Conversation = {
          ...targetConv,
          provider: activeProvider,
          model: activeModel,
          modelName: activeModelName,
          updatedAt: new Date().toISOString(),
          messages: targetConv.messages.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  content: cleanReply || '(Empty response received from provider.)',
                  provider: usedProvider,
                  model: usedModel,
                  modelName: usedModelName,
                  fallbackFrom,
                  usage: finalUsage,
                  estimatedCostUsd: finalCost,
                  latencyMs: finalLatency,
                  visionEmotion: finalVisionEmo,
                }
              : m,
          ),
        };
        setConversations((prev) => prev.map((c) => (c.id === convId ? finalizedConv : c)));
        syncConversation(finalizedConv);

        recordUsage({
          id: createId('use'),
          timestamp: new Date().toISOString(),
          provider: usedProvider,
          modelId: usedModel,
          modelName: usedModelName,
          promptTokens: finalUsage?.promptTokens,
          completionTokens: finalUsage?.completionTokens,
          totalTokens: finalUsage?.totalTokens,
          estimatedCostUsd: finalCost,
          latencyMs: finalLatency,
          status: 'ok',
          fallbackUsed: Boolean(fallbackFrom),
          conversationId: convId,
        });

        if (settings.voice.autoSpeak && !settings.voice.muted && cleanReply) {
          await speakText(cleanReply);
        } else {
          setSpeechLifecycle('completed');
          setOperationalState('idle');
          setVoiceSessionState((cur) => (cur === 'processing' ? 'idle' : cur));
          if (fromVoice && settings.voice.captions.showAssistantSpeech && cleanReply) {
            showLiveCaption('assistant_response', cleanReply, { autoHide: true });
          }
        }
      } catch (err) {
        const isAbort = err instanceof DOMException && err.name === 'AbortError';
        const latencyMs = Date.now() - reqStart;
        const msg = isAbort
          ? accumulated
            ? `${accumulated}\n\n[Generation stopped]`
            : 'Generation cancelled.'
          : err instanceof Error
            ? err.message
            : 'Unable to reach AI provider.';
        const errCode = isAbort
          ? 'CANCELLED'
          : (err as Error & { code?: string }).code;

        setVisionEmotion(isAbort ? 'calmness' : 'concern');
        setOperationalState('idle');
        setConversations((prev) =>
          prev.map((c) =>
            c.id !== convId
              ? c
              : {
                  ...c,
                  messages: c.messages.map((m) =>
                    m.id === assistantMsgId
                      ? {
                          ...m,
                          content: msg,
                          error: !isAbort,
                          cancelled: isAbort,
                          retryable: true,
                          errorCode: errCode,
                          visionEmotion: isAbort ? 'calmness' : 'concern',
                        }
                      : m,
                  ),
                },
          ),
        );

        recordUsage({
          id: createId('use'),
          timestamp: new Date().toISOString(),
          provider: usedProvider,
          modelId: usedModel,
          modelName: usedModelName,
          latencyMs,
          status: isAbort ? 'cancelled' : 'error',
          conversationId: convId,
          errorCode: errCode,
        });
      } finally {
        if (chatAbortRef.current === ac) chatAbortRef.current = null;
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
      activeModelName,
      activeConversationId,
      conversations,
      memories,
      pageHtmlByTab,
      isElectronBrowser,
      syncConversation,
      recordUsage,
      updateSettings,
      speakText,
      aiSearchResult,
      researchState.report,
      searchResultsByTab,
      loadTabUrl,
      activeTabId,
      buildResearchContextSummary,
      handleRunAISearch,
      stopSpeaking,
      showLiveCaption,
    ],
  );

  const handleCancelStream = useCallback(() => {
    chatAbortRef.current?.abort();
  }, []);

  const handleRetryMessage = useCallback(
    (assistantMsgId: string) => {
      if (!activeConversation || isSending) return;
      const idx = activeConversation.messages.findIndex((m) => m.id === assistantMsgId);
      if (idx <= 0) return;
      for (let i = idx - 1; i >= 0; i--) {
        if (activeConversation.messages[i].role === 'user') {
          const prompt = activeConversation.messages[i].content;
          void sendMessage(prompt);
          break;
        }
      }
    },
    [activeConversation, isSending, sendMessage],
  );

  const handleSelectChatModel = useCallback(
    (provider: AIProviderId, model: string, modelName?: string) => {
      const resolvedName =
        modelName ||
        (provider === 'openrouter' ? openrouterCatalog?.models : nvidiaCatalog?.models)?.find(
          (m) => m.id === model,
        )?.name ||
        model.split('/').pop() ||
        model;

      if (activeConversationId) {
        setConversations((prev) =>
          prev.map((c) => {
            if (c.id !== activeConversationId) return c;
            const updated: Conversation = {
              ...c,
              provider,
              model,
              modelName: resolvedName,
              updatedAt: new Date().toISOString(),
            };
            syncConversation(updated);
            return updated;
          }),
        );
      } else {
        updateSettings((p) => ({
          ...p,
          ai: {
            ...p.ai,
            defaultProvider: provider,
            primary: {
              provider,
              modelId: model,
              modelName: resolvedName,
              selectedAt: new Date().toISOString(),
            },
            nvidia: provider === 'nvidia' ? { ...p.ai.nvidia, model } : p.ai.nvidia,
            openrouter: provider === 'openrouter' ? { ...p.ai.openrouter, model } : p.ai.openrouter,
          },
        }));
      }

      updateSettings((p) => ({
        ...p,
        ai: {
          ...p.ai,
          recents: [
            { provider, modelId: model, modelName: resolvedName, usedAt: new Date().toISOString() },
            ...p.ai.recents.filter((r) => !(r.provider === provider && r.modelId === model)),
          ].slice(0, 12),
        },
      }));
    },
    [activeConversationId, openrouterCatalog?.models, nvidiaCatalog?.models, syncConversation, updateSettings],
  );

  const handleSelectShortcut = useCallback(
    (slot: HomeShortcutSlot) => {
      handleSelectChatModel(slot.provider, slot.modelId, slot.modelName);
    },
    [handleSelectChatModel],
  );

  const handleToggleMute = useCallback(() => {
    setSettings((prev) => {
      const nextMuted = !prev.voice.muted;
      if (nextMuted) {
        activeVoiceReqIdRef.current = null;
        clearCaptionTimers();
        speechRecRef.current?.stop();
        wakeRecRef.current?.stop();
        ttsAbortRef.current?.abort();
        ttsAbortRef.current = null;
        audioEngineRef.current?.stopMicrophone();
        audioEngineRef.current?.stopPlayback();
        audioEngineRef.current?.stopPreview();
        activeVoiceSessionRef.current = false;
        setIsListening(false);
        setSpeechLifecycle('idle');
        setVoiceSessionState('idle');
        setOperationalState('idle');
      }
      return { ...prev, voice: { ...prev.voice, muted: nextMuted } };
    });
  }, [clearCaptionTimers]);

  const executeVoiceUtterance = useCallback(
    (rawText: string) => {
      const trimmed = rawText.trim();
      if (!trimmed) return;
      const now = Date.now();
      if (isDuplicateTranscript(lastTranscriptRef.current.text, lastTranscriptRef.current.at, trimmed, now)) {
        return;
      }
      lastTranscriptRef.current = { text: trimmed, at: now };

      const stripped = matchWakePhrase(trimmed, settings.voice.wakePhrase);
      const commandText = stripped.detected && stripped.remainder ? stripped.remainder : trimmed;
      const action = parseVoiceControlAction(commandText);

      if (action.type === 'stop_speaking') {
        stopSpeaking(true);
        return;
      }
      if (action.type === 'open_chat') {
        setShowThread(true);
        return;
      }
      if (action.type === 'close_chat') {
        setShowThread(false);
        return;
      }
      if (action.type === 'mute') {
        if (!settings.voice.muted) handleToggleMute();
        return;
      }
      if (action.type === 'unmute') {
        if (settings.voice.muted) handleToggleMute();
        return;
      }
      if (action.type === 'go_back') {
        if (activeTab) handleBackRef.current(activeTab.id);
        return;
      }
      if (action.type === 'new_tab') {
        handleNewTabRef.current();
        setMobilePane('browser');
        return;
      }
      if (action.type === 'explain_page') {
        if (activeTab && activeTab.url !== 'about:vision') {
          setIntelligenceMode('page_ask');
          setIntelligenceOpen(true);
          setMobilePane('browser');
          void handleAskAboutPage({ action: 'summarize' });
        } else {
          void sendMessage('Explain the current page. If none is open, tell me clearly.', { fromVoice: true });
        }
        return;
      }
      if (action.type === 'summarize_conversation') {
        void sendMessage('Summarise our current conversation concisely in bullet points.', { fromVoice: true });
        return;
      }
      if (action.type === 'switch_model_role') {
        const slots = settings.ai.shortcuts;
        const matchSlot =
          action.role === 'primary'
            ? slots.find((s) => s.slotIndex === 0)
            : action.role === 'fast'
              ? slots.find((s) => /fast|quick/i.test(s.displayName))
              : action.role === 'reasoning'
                ? slots.find((s) => /reason|think/i.test(s.displayName))
                : action.role === 'coding'
                  ? slots.find((s) => /cod/i.test(s.displayName))
                  : slots.find((s) => s.provider === 'nvidia');
        if (matchSlot) {
          handleSelectChatModel(matchSlot.provider, matchSlot.modelId, matchSlot.modelName);
          const ackText = `Switched to ${matchSlot.displayName}, ${matchSlot.modelName}.`;
          if (settings.voice.captions.showAssistantSpeech) {
            showLiveCaption('assistant_response', ackText, { autoHide: true });
          }
          if (settings.voice.autoSpeak) {
            void speakText(ackText);
          }
          return;
        }
        void sendMessage(`Switch to my ${action.role} model.`, { fromVoice: true });
        return;
      }
      if (action.type === 'open_site') {
        const url = KNOWN_VOICE_SITES[action.target];
        if (url) {
          loadTabUrl(activeTabId, url);
          setMobilePane('browser');
          showLiveCaption('assistant_response', `Opening ${action.target}.`, { autoHide: true, fadeMs: 2600 });
          return;
        }
      }
      if (action.type === 'search') {
        loadTabUrl(activeTabId, buildSearchUrl(action.query, settings.browser.searchEngine));
        setMobilePane('browser');
        showLiveCaption('assistant_response', `Searching Google for "${action.query}".`, { autoHide: true, fadeMs: 3200 });
        void handleRunAISearch(action.query);
        return;
      }

      // Immediately start voice-requested shape morph asynchronously and STILL let AI reply & speak!
      const voiceMorph = understandShapeRequest(commandText);
      if (voiceMorph.detected && particleEngineRef.current) {
        if (voiceMorph.action === 'flap') {
          if (particleEngineRef.current.getActiveMorphShape() === 'atomic_sphere') {
            void particleEngineRef.current.morphToShape('butterfly', {
              source: 'voice',
              reason: 'Voice requested wing flap',
              keepTalking: true,
              flapBoost: true,
            });
          } else {
            particleEngineRef.current.triggerWingFlap();
          }
        } else {
          void particleEngineRef.current.morphToShape(voiceMorph.shapeId, {
            customDescription: voiceMorph.customDescription,
            source: 'voice',
            reason:
              voiceMorph.action === 'restore_original'
                ? 'Voice requested original atomic form'
                : `Voice morph into ${voiceMorph.label}`,
            keepTalking: voiceMorph.keepTalking,
            flapBoost: MORPH_SHAPE_CATALOG[voiceMorph.shapeId]?.hasWings,
          });
        }
      }

      setSpeechLifecycle('request_pending');
      setVoiceSessionState('processing');
      void sendMessage(commandText, { fromVoice: true, skipMorph: voiceMorph.detected });
    },
    [
      settings.voice.wakePhrase,
      settings.voice.muted,
      settings.voice.autoSpeak,
      settings.voice.captions.showAssistantSpeech,
      settings.ai.shortcuts,
      settings.browser.searchEngine,
      stopSpeaking,
      handleToggleMute,
      activeTab,
      activeTabId,
      handleAskAboutPage,
      handleSelectChatModel,
      handleRunAISearch,
      loadTabUrl,
      showLiveCaption,
      speakText,
      sendMessage,
    ],
  );

  // Full active voice listening session (real Web Speech API + Web Audio API Worklet/FFT + silence end + barge-in)
  const startVoiceSession = useCallback(async () => {
    if (settings.voice.muted) return;

    // Barge-in if VISION is speaking
    if (voiceSessionState === 'speaking' || audioEngineRef.current?.isPlayingOutput()) {
      stopSpeaking(true);
    }

    wakeRecRef.current?.stop();
    wakeRecRef.current = null;
    speechRecRef.current?.stop();
    setVoiceError(null);

    const micRes = await audioEngineRef.current?.startMicrophone({
      deviceId: settings.voice.microphoneId,
      echoCancellation: settings.voice.echoCancellation,
      noiseSuppression: settings.voice.noiseSuppression,
      autoGainControl: settings.voice.autoGainControl,
      sensitivity: settings.voice.sensitivity,
    });
    if (micRes && !micRes.ok) {
      setVoiceError(micRes.error ?? 'Microphone unavailable.');
      setVoiceSessionState('error');
      setIsListening(false);
      activeVoiceSessionRef.current = false;
      setOperationalState('idle');
      return;
    }

    activeVoiceSessionRef.current = true;
    voiceSessionIdRef.current = createId('vsess');
    setOperationalState('listening');
    setVoiceSessionState('listening');
    setIsListening(true);
    if (settings.voice.captions.showUserSpeech) {
      showLiveCaption('listening', 'Listening…');
    }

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
      setVoiceError('Live mic meter active. Browser speech-to-text is unavailable in this browser.');
      return;
    }

    const rec = new SpeechRecognitionCtor();
    rec.lang = settings.voice.language;
    rec.continuous = settings.voice.mode === 'continuous';
    rec.interimResults = true;
    speechRecRef.current = rec;

    let silenceTimer = 0;
    const clearSilenceTimer = () => {
      if (silenceTimer) {
        window.clearTimeout(silenceTimer);
        silenceTimer = 0;
      }
    };

    rec.onresult = (event) => {
      let transcript = '';
      let isFinal = false;
      for (let i = 0; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
        if (event.results[i].isFinal) isFinal = true;
      }
      const clean = transcript.trim();
      setInputValue(clean);
      if (clean && settings.voice.captions.showUserSpeech) {
        showLiveCaption('user_transcript', clean);
      }

      clearSilenceTimer();
      if (isFinal && clean) {
        setOperationalState('audio_received');
        if (settings.voice.mode === 'push_to_talk') {
          rec.stop();
          audioEngineRef.current?.stopMicrophone();
          activeVoiceSessionRef.current = false;
          setIsListening(false);
          executeVoiceUtterance(clean);
        } else if (settings.voice.reliability.silenceDetection) {
          // Wait briefly for trailing speech in continuous mode, then dispatch
          silenceTimer = window.setTimeout(() => {
            rec.stop();
            audioEngineRef.current?.stopMicrophone();
            activeVoiceSessionRef.current = false;
            setIsListening(false);
            executeVoiceUtterance(clean);
          }, Math.min(2500, Math.max(600, settings.voice.silenceTimeoutMs * 0.45)));
        }
      } else if (clean && settings.voice.reliability.silenceDetection) {
        silenceTimer = window.setTimeout(() => {
          rec.stop();
          audioEngineRef.current?.stopMicrophone();
          activeVoiceSessionRef.current = false;
          setIsListening(false);
          executeVoiceUtterance(clean);
        }, settings.voice.silenceTimeoutMs);
      }
    };

    rec.onerror = (ev) => {
      clearSilenceTimer();
      activeVoiceSessionRef.current = false;
      setIsListening(false);
      audioEngineRef.current?.stopMicrophone();
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        setVoiceError('Microphone permission denied.');
        setVoiceSessionState('error');
      } else if (ev.error !== 'no-speech' && ev.error !== 'aborted') {
        setVoiceError(`Speech error: ${ev.error}`);
        setVoiceSessionState('error');
      } else {
        setVoiceSessionState('idle');
      }
      setOperationalState('idle');
    };

    rec.onend = () => {
      clearSilenceTimer();
      activeVoiceSessionRef.current = false;
      setIsListening(false);
      audioEngineRef.current?.stopMicrophone();
      setOperationalState((cur) => (cur === 'listening' ? 'idle' : cur));
      setVoiceSessionState((cur) => (cur === 'listening' ? 'idle' : cur));
    };

    try {
      rec.start();
    } catch {
      clearSilenceTimer();
      activeVoiceSessionRef.current = false;
      setIsListening(false);
      setVoiceSessionState('error');
      setVoiceError('Could not start speech recognition.');
      setOperationalState('idle');
    }
  }, [
    settings.voice.muted,
    settings.voice.microphoneId,
    settings.voice.echoCancellation,
    settings.voice.noiseSuppression,
    settings.voice.autoGainControl,
    settings.voice.sensitivity,
    settings.voice.language,
    settings.voice.mode,
    settings.voice.silenceTimeoutMs,
    settings.voice.reliability.silenceDetection,
    settings.voice.captions.showUserSpeech,
    voiceSessionState,
    stopSpeaking,
    showLiveCaption,
    executeVoiceUtterance,
  ]);

  startVoiceSessionRef.current = startVoiceSession;

  const toggleVoice = useCallback(async () => {
    if (isListening || activeVoiceSessionRef.current) {
      speechRecRef.current?.stop();
      audioEngineRef.current?.stopMicrophone();
      activeVoiceSessionRef.current = false;
      setIsListening(false);
      setVoiceSessionState('idle');
      setOperationalState('idle');
      return;
    }
    await startVoiceSession();
  }, [isListening, startVoiceSession]);

  // Local wake-word detection loop (default: "VISION").
  // Uses local SpeechRecognition transcript matching — NEVER uploads continuous mic audio to cloud AI.
  useEffect(() => {
    if (!settings.voice.wakeWordEnabled || settings.voice.muted || isListening || voiceSessionState === 'speaking') {
      wakeRecRef.current?.stop();
      wakeRecRef.current = null;
      return;
    }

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
      setVoiceError('Wake-word listener requires browser SpeechRecognition support.');
      return;
    }

    let cancelled = false;
    const rec = new SpeechRecognitionCtor();
    rec.lang = settings.voice.language;
    rec.continuous = true;
    rec.interimResults = true;
    wakeRecRef.current = rec;

    rec.onresult = (event) => {
      if (cancelled || activeVoiceSessionRef.current) return;
      let transcript = '';
      for (let i = Math.max(0, event.results.length - 3); i < event.results.length; i++) {
        transcript += ` ${event.results[i][0].transcript}`;
      }
      const match = matchWakePhrase(transcript, settings.voice.wakePhrase);
      if (match.detected) {
        cancelled = true;
        rec.stop();
        wakeRecRef.current = null;
        if (settings.voice.voiceAcknowledgement) {
          audioEngineRef.current?.playActivationChime('wake');
        }
        setVoiceSessionState('wake_detected');
        setOperationalState('audio_received');
        if (match.remainder.length >= 3) {
          window.setTimeout(() => executeVoiceUtterance(match.remainder), 140);
        } else {
          window.setTimeout(() => {
            void startVoiceSessionRef.current();
          }, 220);
        }
      }
    };

    rec.onerror = (ev) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        setVoiceError('Microphone permission denied for wake-word detection.');
        setVoiceSessionState('error');
        cancelled = true;
      }
    };

    rec.onend = () => {
      if (
        !cancelled &&
        settings.voice.wakeWordEnabled &&
        settings.voice.reliability.sessionRecovery &&
        !settings.voice.muted &&
        !activeVoiceSessionRef.current
      ) {
        window.setTimeout(() => {
          if (!cancelled) {
            try {
              rec.start();
            } catch {
              // ignore restart race
            }
          }
        }, 450);
      }
    };

    try {
      rec.start();
    } catch {
      // ignore if browser requires user gesture first
    }

    return () => {
      cancelled = true;
      try {
        rec.stop();
      } catch {
        // ignore
      }
      if (wakeRecRef.current === rec) wakeRecRef.current = null;
    };
  }, [
    settings.voice.wakeWordEnabled,
    settings.voice.wakePhrase,
    settings.voice.muted,
    settings.voice.language,
    settings.voice.voiceAcknowledgement,
    settings.voice.reliability.sessionRecovery,
    isListening,
    voiceSessionState,
    executeVoiceUtterance,
  ]);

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
        const q = inputValue.trim() || (activeTab ? searchResultsByTab[activeTab.id]?.query ?? '' : '');
        if (q) {
          void handleStartDeepResearch(q);
        } else {
          setIntelligenceOpen(true);
          setIntelligenceMode('deep_research');
          setMobilePane('browser');
        }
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
    [inputValue, activeTabId, activeTab, loadTabUrl, sendMessage, searchResultsByTab, handleStartDeepResearch],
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
  handleNewTabRef.current = handleNewTab;
  handleBackRef.current = handleBack;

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
              onOpenAISettings={() => {
                setSettingsCategory('providers');
                setSettingsOpen(true);
              }}
              workspaceMode={workspaceMode}
              onChangeMode={setWorkspaceMode}
              messages={activeMessages}
              isSending={isSending}
              inputValue={inputValue}
              onInputChange={setInputValue}
              onSend={() => sendMessage()}
              onCancelStream={handleCancelStream}
              onRetryMessage={handleRetryMessage}
              attachments={attachments}
              onAddAttachment={(att) => setAttachments((prev) => [...prev, att])}
              onRemoveAttachment={(id) => setAttachments((prev) => prev.filter((a) => a.id !== id))}
              activeProvider={activeProvider}
              activeModel={activeModel}
              activeModelName={activeModelName}
              isPrimaryActive={isPrimaryActive}
              shortcuts={settings.ai.shortcuts}
              onSelectShortcut={handleSelectShortcut}
              onSelectProviderModel={handleSelectChatModel}
              availableModels={availableModels}
              openrouterCatalog={openrouterCatalog}
              nvidiaCatalog={nvidiaCatalog}
              catalogLoading={catalogLoading}
              onRefreshCatalog={refreshCatalog}
              favourites={settings.ai.favourites}
              onToggleFavourite={(key) =>
                updateSettings((p) => {
                  const exists = p.ai.favourites.includes(key);
                  return {
                    ...p,
                    ai: {
                      ...p.ai,
                      favourites: exists
                        ? p.ai.favourites.filter((k) => k !== key)
                        : [...p.ai.favourites, key],
                    },
                  };
                })
              }
              isListening={isListening}
              voiceSessionState={voiceSessionState}
              voiceMode={settings.voice.mode}
              wakeWordEnabled={settings.voice.wakeWordEnabled}
              wakePhrase={settings.voice.wakePhrase}
              voiceMuted={settings.voice.muted}
              voiceError={voiceError}
              micLabel={micLabel}
              onToggleVoice={toggleVoice}
              onToggleMute={handleToggleMute}
              onStopSpeaking={() => stopSpeaking(true)}
              onOpenVoiceSettings={() => {
                setSettingsCategory('voice');
                setSettingsOpen(true);
              }}
              sampleAudio={sampleAudio}
              identityController={identityControllerRef.current ?? undefined}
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
              onSelectColorPreset={(presetId: ColorPresetId) => {
                const profileId = mapPresetToColourProfile(presetId);
                const prof = COLOUR_PROFILES[profileId];
                identityControllerRef.current?.setUserPreference(
                  {
                    colorProfile: profileId,
                    primaryColor: prof.primaryColor,
                    secondaryColor: prof.secondaryColor,
                  },
                  `Switched colour to ${prof.label}`,
                );
                updateSettings((p) => ({
                  ...p,
                  appearance: {
                    ...p.appearance,
                    preset: presetId,
                    palette: { ...COLOR_PRESETS[presetId].palette },
                  },
                  identity: identityControllerRef.current?.memory.getUserPreference(),
                }));
              }}
              onSelectShape={(shape: PhysicalShapeId) => {
                identityControllerRef.current?.setUserPreference(
                  { shape },
                  `Switched form to ${shape.replace('_', ' ')}`,
                );
                updateSettings((p) => ({
                  ...p,
                  identity: identityControllerRef.current?.memory.getUserPreference(),
                }));
              }}
              onEngineReady={(engine) => {
                particleEngineRef.current = engine;
              }}
              onMorphToShape={(morphId: MorphShapeId) => {
                void particleEngineRef.current?.morphToShape(morphId, {
                  source: 'user',
                  reason:
                    morphId === 'atomic_sphere'
                      ? 'Returned to original atomic form'
                      : `Selected ${MORPH_SHAPE_CATALOG[morphId]?.label ?? morphId}`,
                  flapBoost: MORPH_SHAPE_CATALOG[morphId]?.hasWings,
                });
              }}
              onSelectColourProfile={(profileId: ColourProfileId) => {
                const prof = COLOUR_PROFILES[profileId];
                identityControllerRef.current?.setUserPreference(
                  {
                    colorProfile: profileId,
                    primaryColor: prof.primaryColor,
                    secondaryColor: prof.secondaryColor,
                  },
                  `Switched colour to ${prof.label}`,
                );
                updateSettings((p) => ({
                  ...p,
                  appearance: {
                    ...p.appearance,
                    preset: prof.linkedPreset ?? p.appearance.preset,
                    palette: { ...prof.palette },
                  },
                  identity: identityControllerRef.current?.memory.getUserPreference(),
                }));
              }}
              onResetOriginalForm={() => {
                void particleEngineRef.current?.morphToShape('atomic_sphere', {
                  source: 'user',
                  reason: 'Returned to original atomic form',
                });
                identityControllerRef.current?.resetToOriginalForm(true);
                setDisintegrationMode('none');
                setOperationalState('idle');
                setVisionEmotion('confidence');
                setEmotionWeights([{ id: 'confidence', weight: 1 }]);
                updateSettings((p) => ({
                  ...p,
                  emotion: { ...p.emotion, manualEmotion: null },
                  appearance: {
                    ...p.appearance,
                    preset: 'electric_blue',
                    palette: { ...COLOUR_PROFILES.violet_blue.palette },
                  },
                  identity: identityControllerRef.current?.memory.getUserPreference(),
                }));
              }}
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
              liveCaption={liveCaption}
              captionSettings={settings.voice.captions}
              onCycleCaptionMode={() => {
                updateSettings((p) => {
                  const order: CaptionMode[] = ['compact', 'expanded', 'hidden'];
                  const idx = order.indexOf(p.voice.captions.mode);
                  const nextMode = order[(idx + 1) % order.length];
                  return {
                    ...p,
                    voice: {
                      ...p.voice,
                      captions: { ...p.voice.captions, enabled: nextMode !== 'hidden', mode: nextMode },
                    },
                  };
                });
              }}
              onRetryLastSpeech={() => {
                if (lastFailedSpeechRef.current) {
                  void speakText(lastFailedSpeechRef.current);
                }
              }}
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
            onOpenSecrets={() => {
              setSettingsCategory('secrets');
              setSettingsOpen(true);
            }}
            aiOnline={aiConfigured}
            searchResultsByTab={searchResultsByTab}
            pageHtmlByTab={pageHtmlByTab}
            intelligenceOpen={intelligenceOpen}
            intelligenceMode={intelligenceMode}
            onToggleIntelligence={handleToggleIntelligence}
            onChangeIntelligenceMode={setIntelligenceMode}
            aiSearchResult={aiSearchResult}
            aiSearchLoading={aiSearchLoading}
            aiSearchError={aiSearchError}
            onRunAISearch={handleRunAISearch}
            onOpenAllSources={handleOpenAllSources}
            pageAskResult={pageAskResult}
            pageAskLoading={pageAskLoading}
            pageAskError={pageAskError}
            onAskAboutPage={handleAskAboutPage}
            researchState={researchState}
            onStartResearch={handleStartDeepResearch}
            onCancelResearch={handleCancelDeepResearch}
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
        openrouterCatalog={openrouterCatalog}
        nvidiaCatalog={nvidiaCatalog}
        catalogLoading={catalogLoading}
        onRefreshCatalog={refreshCatalog}
        usageEntries={usageEntries}
        onClearUsage={handleClearUsage}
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
        onStopSpeaking={() => stopSpeaking(false)}
        voiceSessionState={voiceSessionState}
        audioEngine={audioEngineRef.current}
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
