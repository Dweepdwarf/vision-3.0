export type OperationalState =
  | 'idle'
  | 'listening'
  | 'audio_received'
  | 'thinking'
  | 'speaking'
  | 'sleep';

export type EmotionId =
  | 'happiness'
  | 'sadness'
  | 'anger'
  | 'fear'
  | 'disgust'
  | 'surprise'
  | 'curiosity'
  | 'excitement'
  | 'amusement'
  | 'empathy'
  | 'confidence'
  | 'calmness'
  | 'confusion'
  | 'frustration'
  | 'focus'
  | 'determination'
  | 'thinking'
  | 'concern'
  | 'sleepiness'
  | 'pride'
  | 'playfulness'
  | 'analytical';

export type ColorPresetId =
  | 'electric_blue'
  | 'violet'
  | 'crimson_red'
  | 'arctic_cyan'
  | 'emerald_green'
  | 'amber'
  | 'white_plasma'
  | 'custom_rgb';

export interface SpherePalette {
  mainParticles: string;
  particleCores: string;
  particleGlow: string;
  orbitalTrails: string;
  energyWaves: string;
  disintegration: string;
  reconstruction: string;
}

export interface AppearanceSettings {
  preset: ColorPresetId;
  palette: SpherePalette;
  brightness: number; // 0.3 - 2.0
  glowIntensity: number; // 0.2 - 2.0
  saturation: number; // 0.0 - 1.6
  transitionSpeed: number; // 0.5 - 6.0
  particleSize: number; // 0.5 - 2.2
  waveIntensity: number; // 0.1 - 2.0
  colorBlending: number; // 0.0 - 1.0
  emotionColorOverride: boolean;
  backgroundStyle: 'matte_black' | 'deep_navy' | 'obsidian_radial';
}

export type ParticleQualityPreset =
  | 'low'
  | 'performance'
  | 'balanced'
  | 'medium'
  | 'high'
  | 'ultra'
  | 'adaptive';

export type DisintegrationMode =
  | 'none'
  | 'partial'
  | 'gentle'
  | 'full'
  | 'explosive'
  | 'vortex';

export type ReconstructionMode = 'rapid' | 'slow' | 'smooth';

export interface ParticleEngineSettings {
  targetCapacity: number; // up to 10_000_000 architectural target
  qualityPreset: ParticleQualityPreset;
  gpuMode: 'auto' | 'webgpu' | 'webgl2';
  adaptiveRendering: boolean;
  zoomSensitivity: number; // 0.3 - 2.5
  disintegrationSpeed: number; // 0.2 - 3.0
  reconstructionSpeed: number; // 0.2 - 3.0
  sleepTransitionSpeed: number; // 0.2 - 2.5
  animationSpeed: number; // 0.2 - 2.5
  enableTrails: boolean;
  enableWaves: boolean;
  enableOrbitals: boolean;
  // Physical body framing
  bodyScale?: number; // 0.65 - 1.45
  autoFraming?: boolean;
  // Full mouse & trackpad interaction
  mouseSensitivity?: number; // 0.0 - 2.0
  mouseAttraction?: number; // 0.0 - 2.0
  mouseRepulsion?: number; // 0.0 - 2.0
  mouseDeformStrength?: number; // 0.0 - 2.0
  mouseRadius?: number; // 0.3 - 2.2
  rotationSpeed?: number; // 0.2 - 2.5
  momentum?: number; // 0.0 - 1.0
  // Speech & shape animation
  idleMotionIntensity?: number; // 0.0 - 2.0
  speakingIntensity?: number; // 0.0 - 2.0
  listeningGlowIntensity?: number; // 0.0 - 2.0
  particleGroundEnabled?: boolean;
  particleGroundIntensity?: number; // 0.0 - 2.0
  particleGroundAnimation?: boolean;
  shapeSpecificAnimation?: boolean;
}

export interface EmotionVisualMapping {
  id: EmotionId;
  label: string;
  description: string;
  primaryColor: string;
  secondaryColor: string;
  waveColor: string;
  brightness: number;
  velocity: number;
  orbitalSpeed: number;
  waveAmplitude: number;
  waveSpeed: number;
  glow: number;
  density: number;
  disintegrationBias: number; // 0.0 - 0.5
  reconstructionRate: number; // 0.5 - 2.0
}

export interface EmotionSettings {
  detectionEnabled: boolean;
  animationEnabled: boolean;
  voiceExpressionEnabled?: boolean;
  defaultEmotion?: EmotionId;
  intensity: number; // 0.0 - 1.5
  manualEmotion: EmotionId | null;
  customOverrides: Partial<Record<EmotionId, Partial<EmotionVisualMapping>>>;
}

export type VoiceMode = 'push_to_talk' | 'continuous';
export type VoiceLanguage = 'en-US' | 'hi-IN' | 'en-IN';
export type VoiceSessionState =
  | 'idle'
  | 'wake_detected'
  | 'listening'
  | 'processing'
  | 'speaking'
  | 'interrupted'
  | 'error';

export type VoiceEngineState =
  | 'STANDBY'
  | 'WAKING'
  | 'AWAKE'
  | 'LISTENING'
  | 'TRANSCRIBING'
  | 'THINKING'
  | 'RESPONDING'
  | 'SPEAKING'
  | 'INTERRUPTED'
  | 'ERROR'
  | 'SLEEPING';

export type KokoroLangCode = 'a' | 'b' | 'h';

export interface KokoroVoiceEntry {
  id: string;
  name: string;
  langCode: KokoroLangCode;
  language: string;
  gender: 'male' | 'female';
  accent: string;
  description: string;
  qualityGrade: string;
}

export type KokoroConnectionState =
  | 'connected'
  | 'starting'
  | 'generating'
  | 'disconnected'
  | 'error';

export type VoiceSttEngineMode = 'manual_only' | 'browser_opt_in';
export type VoiceRecognitionLanguage = 'en-IN' | 'en-GB' | 'en-US' | 'hi-IN';

export interface KokoroBridgeConfigSummary {
  serviceUrl: string;
  connectionMode: 'loopback' | 'remote_https';
  authConfigured: boolean;
  maskedToken: string;
  isDefaultLoopback: boolean;
}

export interface LocalSttStatus {
  engine: 'faster-whisper';
  reachable: boolean;
  installed: boolean;
  loaded: boolean;
  model: string;
  device: string;
  offlineCapable: boolean;
  lastError: string | null;
}

export type WakeListenerState = 'active' | 'waiting_permission' | 'stopped' | 'error';

export interface KokoroServiceStatus {
  engine: 'kokoro-82m';
  repoId: string;
  reachable: boolean;
  installed: boolean;
  managedProcessRunning: boolean;
  modelVersion: string;
  status: 'unloaded' | 'downloading' | 'loading' | 'ready' | 'offline_service' | 'error';
  connectionState: KokoroConnectionState;
  connectionMode: 'loopback' | 'remote_https';
  authConfigured: boolean;
  generating: boolean;
  progress: number;
  message: string;
  lastError: string | null;
  device: string;
  gpuName: string | null;
  vramMb: number | null;
  loadedLanguages: string[];
  activeVoice: string;
  sampleRate: number;
  cacheDir: string;
  cacheEntries?: number;
  offlineMode: boolean;
  lastLatencyMs: number | null;
  serviceUrl: string;
  capabilities?: {
    britishEnglish: boolean;
    americanEnglish: boolean;
    indianEnglishDedicated: boolean;
    hindiRequiresEspeak: boolean;
  };
}

export interface VoiceEmotionPayload {
  emotion: EmotionId;
  intensity: number; // 0..1
  delivery: string;
  speaking_pace: 'slow' | 'moderate' | 'brisk';
  response_text: string;
}

export interface ToolCallRecord {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
  status: 'pending_confirmation' | 'executed' | 'denied' | 'unsupported_runtime' | 'error';
  result?: string;
  error?: string;
  runtime?: 'web_preview' | 'desktop_electron';
  executedAt: string;
}

export type SpeechLifecycleState =
  | 'idle'
  | 'request_pending'
  | 'receiving_ai'
  | 'generating_speech'
  | 'playing_speech'
  | 'intentionally_interrupted'
  | 'failed'
  | 'completed';

export type CaptionMode = 'compact' | 'expanded' | 'hidden';
export type CaptionPosition = 'below_sphere' | 'above_sphere' | 'center_lower';
export type CaptionSize = 'sm' | 'md' | 'lg';

export interface CaptionSettings {
  enabled: boolean;
  mode: CaptionMode;
  position: CaptionPosition;
  textSize: CaptionSize;
  durationMs: number; // 2000 - 15000 fade-out delay after completion
  showUserSpeech: boolean;
  showAssistantSpeech: boolean;
  syncWithPlayback: boolean;
}

export interface VoiceReliabilitySettings {
  autoRetry: boolean;
  speechTimeoutMs: number; // 10000 - 60000
  interruptionSensitivity: number; // 0.1 - 1.0
  silenceDetection: boolean;
  sessionRecovery: boolean;
}

export interface LiveCaptionState {
  id: string;
  kind:
    | 'none'
    | 'listening'
    | 'user_transcript'
    | 'processing'
    | 'assistant_response'
    | 'speaking'
    | 'interrupted'
    | 'error';
  text: string;
  progress: number; // 0..1 playback progress for synchronized caption reveal
  visible: boolean;
  retryable?: boolean;
  timestamp: number;
}

export interface KokoroSettings {
  voiceId: string;
  voiceName: string;
  hindiVoiceId: string;
  speed: number; // 0.65 - 1.35
  autoDetectScript: boolean;
  serviceUrl: string;
}

export type TtsEngineId = 'elevenlabs' | 'kokoro';
export type TtsFallbackMode = 'elevenlabs' | 'kokoro' | 'disabled';

export interface ElevenLabsVoiceEntry {
  id: string;
  name: string;
  category: string;
  accent: string;
  gender: string;
  description: string;
  previewUrl?: string;
  source: 'api' | 'verified_catalog';
}

export interface ElevenLabsServiceStatus {
  engine: 'elevenlabs';
  configured: boolean;
  reachable: boolean;
  status: 'not_configured' | 'configured' | 'ready' | 'quota_exceeded' | 'unauthorized' | 'error';
  message: string;
  lastError: string | null;
  tier: string | null;
  characterCount: number | null;
  characterLimit: number | null;
  charactersRemaining: number | null;
  lastLatencyMs: number | null;
  requiresInternet: true;
  billingNote: string;
}

export interface ElevenLabsSettings {
  voiceId: string;
  voiceName: string;
  modelId: string;
  speed: number; // 0.7 - 1.2
  stability: number; // 0 - 1
  similarityBoost: number; // 0 - 1
  style: number; // 0 - 1
}

export interface DualTtsSettings {
  primary: TtsEngineId;
  fallback: TtsFallbackMode;
  cooldownSec: number; // circuit breaker cooldown before retrying primary
}

export interface VisualSettings {
  mode: import('../engine/visual/types').VisualMode;
  showLabels: boolean;
  defaultSpeed: number; // 0.5 - 2.0
  preferAiPlanner: boolean;
}

export interface AudioMetricsFrame {
  rms: number; // 0..1 normalized real RMS volume
  peak: number; // 0..1 peak sample amplitude
  low: number; // 0..1 bass/fundamental band energy
  mid: number; // 0..1 vocal/midrange band energy
  high: number; // 0..1 sibilance/treble band energy
  intensity: number; // 0..1 smoothed combined energy
  voiceActive: boolean; // real VAD gate output
  speechOnset: boolean; // rising edge onset flag for barge-in/pulse
  silenceMs: number; // elapsed silence duration in ms
  source: 'none' | 'mic' | 'output';
}

export interface AudioAnimationSettings {
  enabled: boolean;
  micReactive: boolean;
  speakerReactive: boolean;
  sensitivity: number; // 0.3 - 2.2
  particleIntensity: number; // 0.0 - 2.0
  waveIntensity: number; // 0.0 - 2.0
  frequencyBandIntensity: number; // 0.0 - 2.0
  idleIntensity: number; // 0.2 - 1.8
}

export interface VoiceSettings {
  microphoneId: string;
  sensitivity: number; // 0.1 - 1.0 input VAD / reactivity sensitivity
  mode: VoiceMode;
  operatingMode?: 'always_on_wake' | 'continuous' | 'push_to_talk';
  inactivityTimeoutSec?: number; // 10 - 180 seconds before returning to standby
  ackPhrase?: string; // local acknowledgement spoken immediately after wake word
  localAckEnabled?: boolean; // zero-cloud local acknowledgement speech + chime
  minimizeToTray?: boolean; // optional Windows desktop tray mode (user-controlled)
  language: VoiceLanguage;
  autoSpeak: boolean;
  wakeWordEnabled: boolean;
  wakePhrase: string;
  autoListenAfterResponse: boolean;
  silenceTimeoutMs: number; // 800 - 6000
  voiceAcknowledgement: boolean;
  noiseSuppression: boolean;
  echoCancellation: boolean;
  autoGainControl: boolean;
  interruptOnSpeech: boolean;
  muted: boolean;
  outputVolume?: number; // 0.0 - 1.0
  browserVoiceURI?: string;
  defaultVoiceMigrationVersion?: number;
  sttEngine?: VoiceSttEngineMode;
  recognitionLanguage?: VoiceRecognitionLanguage;
  wakeCooldownMs?: number;
  audioAnimation: AudioAnimationSettings;
  captions: CaptionSettings;
  reliability: VoiceReliabilitySettings;
  kokoro: KokoroSettings;
  elevenlabs: ElevenLabsSettings;
  dualTts: DualTtsSettings;
}

export type AIProviderId = 'nvidia' | 'openrouter';
export type SecretProviderId =
  | 'nvidia'
  | 'openrouter'
  | 'neon'
  | 'serper'
  | 'brave_search'
  | 'elevenlabs';
export type ConnectionStatus = 'not_configured' | 'configured' | 'verified' | 'failed';

export interface ProviderSecretMeta {
  provider: SecretProviderId;
  label: string;
  credentialType: string;
  configured: boolean;
  maskedValue: string;
  status: ConnectionStatus;
  lastTestedAt: string | null;
  lastError: string | null;
  source: 'vault' | 'env' | 'none';
}

export type ModelCategoryId =
  | 'general'
  | 'reasoning'
  | 'coding'
  | 'math'
  | 'research'
  | 'writing'
  | 'fast'
  | 'free'
  | 'vision'
  | 'multimodal'
  | 'long_context'
  | 'tool_calling'
  | 'json_mode'
  | 'low_cost'
  | 'open_weights'
  | 'enterprise';

export interface ModelPricing {
  promptPerMillion?: number;
  completionPerMillion?: number;
  imagePerUnit?: number;
  isFree: boolean;
  currency: 'USD';
}

export interface ModelCapabilities {
  streaming: boolean;
  toolCalling: boolean;
  reasoning: boolean;
  vision: boolean;
  multimodal: boolean;
  jsonMode: boolean;
}

export interface ModelMetadata {
  id: string;
  name: string;
  provider: AIProviderId;
  vendor: string;
  description?: string;
  contextLength?: number;
  maxOutputTokens?: number;
  pricing?: ModelPricing;
  inputModalities: string[];
  outputModalities: string[];
  supportedParameters: string[];
  capabilities: ModelCapabilities;
  categories: ModelCategoryId[];
  available: boolean;
  source: 'api' | 'reference';
  rawStatus?: string;
  notes?: string;
}

export interface ModelCatalogResponse {
  provider: AIProviderId;
  models: ModelMetadata[];
  fetchedAt: string;
  totalCount: number;
  source: 'api' | 'reference';
  configured: boolean;
  error?: string;
}

export interface PrimaryAIConfig {
  provider: AIProviderId;
  modelId: string;
  modelName: string;
  selectedAt: string;
}

export type ShortcutIconId =
  | 'sparkles'
  | 'brain'
  | 'code'
  | 'zap'
  | 'globe'
  | 'cpu'
  | 'flask'
  | 'shield'
  | 'flame'
  | 'layers';

export interface HomeShortcutSlot {
  id: string;
  slotIndex: number;
  enabled: boolean;
  provider: AIProviderId;
  modelId: string;
  modelName: string;
  displayName: string;
  icon: ShortcutIconId;
}

export interface FallbackTarget {
  provider: AIProviderId;
  modelId: string;
  modelName: string;
}

export interface FallbackConfig {
  enabled: boolean;
  first: FallbackTarget | null;
  second: FallbackTarget | null;
  onUnavailable: boolean;
  onRateLimit: boolean;
  onServerError: boolean;
}

export interface AdvancedAIParams {
  temperature?: number;
  maxTokens?: number;
  topP?: number;
  reasoningEffort?: 'low' | 'medium' | 'high';
  stream: boolean;
}

export interface RecentModelEntry {
  provider: AIProviderId;
  modelId: string;
  modelName: string;
  usedAt: string;
}

export interface AIUsageEntry {
  id: string;
  timestamp: string;
  provider: AIProviderId;
  modelId: string;
  modelName?: string;
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  estimatedCostUsd?: number;
  latencyMs?: number;
  status: 'ok' | 'error' | 'cancelled';
  fallbackUsed?: boolean;
  conversationId?: string;
  errorCode?: string;
}

export type AIControlSection =
  | 'providers'
  | 'primary'
  | 'openrouter'
  | 'nvidia'
  | 'shortcuts'
  | 'compare'
  | 'favourites'
  | 'fallback'
  | 'usage'
  | 'parameters';

export interface AIProviderSettings {
  defaultProvider: AIProviderId;
  fallbackProvider: AIProviderId | null;
  primary: PrimaryAIConfig;
  shortcuts: HomeShortcutSlot[];
  fallback: FallbackConfig;
  params: AdvancedAIParams;
  favourites: string[]; // keyed as `${provider}::${modelId}`
  notes: Record<string, string>; // keyed as `${provider}::${modelId}`
  recents: RecentModelEntry[];
  comparisonIds: string[]; // keyed as `${provider}::${modelId}`
  nvidia: {
    baseUrl: string;
    model: string;
  };
  openrouter: {
    model: string;
    researchModel: string;
    summaryModel: string;
  };
  defaultModelMigrationVersion?: number;
}

export interface GeneralSettings {
  startupMode: 'workspace' | 'sphere_focus' | 'browser_split';
  startBehavior?: 'awake' | 'standby';
  assistantName?: string;
  language: 'en' | 'hi' | 'en-IN';
  notifications: boolean;
  displayName: string;
  userEmail: string;
}

export interface BrowserSettings {
  searchEngine: 'duckduckgo' | 'google' | 'bing' | 'brave';
  startupPage: string;
  renderMode: 'proxy' | 'iframe';
  blockTrackers: boolean;
  allowPopups: boolean;
  downloadLocation: string;
}

export interface NavarasaPreferences {
  restingColorHex: string;
  colourIntensity: number; // 0.3 - 1.45
  motionIntensity: number; // 0.3 - 1.8
  voiceReactivity: number; // 0.0 - 1.8
  developerDiagnostics: boolean;
  rasaPaletteOverrides: Partial<
    Record<
      | 'shringara'
      | 'hasya'
      | 'karuna'
      | 'raudra'
      | 'vira'
      | 'bhayanaka'
      | 'bibhatsa'
      | 'adbhuta'
      | 'shanta',
      { primary?: string; secondary?: string; accent?: string }
    >
  >;
}

export interface VisionSettings {
  general: GeneralSettings;
  appearance: AppearanceSettings;
  particleEngine: ParticleEngineSettings;
  emotion: EmotionSettings;
  voice: VoiceSettings;
  ai: AIProviderSettings;
  browser: BrowserSettings;
  visual?: VisualSettings;
  identity?: IdentityPreference;
  navarasa?: NavarasaPreferences;
}

export type SearchVertical = 'all' | 'images' | 'news' | 'videos' | 'maps';

export type SearchBackendId = 'serper' | 'brave_search' | 'duckduckgo_wiki';

export interface SearchSourceItem {
  id: number;
  title: string;
  url: string;
  snippet: string;
  publishedDate?: string;
  sourceName?: string;
  imageUrl?: string;
  thumbnailUrl?: string;
  accessible?: boolean;
  accessError?: string;
  address?: string;
  rating?: number;
  duration?: string;
}

export interface BrowserSearchPayload {
  query: string;
  vertical: SearchVertical;
  canonicalGoogleUrl: string;
  searchProvider: SearchBackendId;
  providerLabel: string;
  results: SearchSourceItem[];
  note?: string;
  error?: string;
}

export interface AISearchResult {
  query: string;
  vertical: SearchVertical;
  searchProvider: SearchBackendId;
  providerLabel: string;
  answer: string;
  keyFindings: string[];
  sources: SearchSourceItem[];
  importantDates: string[];
  disagreements: string[];
  uncertainPoints: string[];
  relatedQuestions: string[];
  aiProvider: AIProviderId;
  aiModel: string;
  generatedAt: string;
  note?: string;
}

export type PageAskAction =
  | 'summarize'
  | 'simplify'
  | 'facts'
  | 'arguments'
  | 'statistics'
  | 'compare'
  | 'credibility'
  | 'paragraph'
  | 'custom';

export interface PageAskResult {
  action: PageAskAction;
  question: string;
  url: string;
  title: string;
  accessible: boolean;
  limitationReason?: string;
  answer: string;
  keyPoints: string[];
  aiProvider?: AIProviderId;
  aiModel?: string;
  generatedAt: string;
}

export interface DeepResearchSubtopic {
  id: string;
  title: string;
  query: string;
  status: 'pending' | 'searching' | 'reading' | 'done' | 'error';
  sourceCount: number;
}

export interface DeepResearchReport {
  objective: string;
  summary: string;
  subtopics: Array<{
    title: string;
    findings: string;
    sourceIds: number[];
  }>;
  keyFindings: string[];
  contradictions: string[];
  missingEvidence: string[];
  importantDates: string[];
  relatedQuestions: string[];
  sources: SearchSourceItem[];
  searchProvider: SearchBackendId;
  providerLabel: string;
  aiProvider: AIProviderId;
  aiModel: string;
  generatedAt: string;
}

export interface DeepResearchProgressState {
  status: 'idle' | 'planning' | 'searching' | 'reading' | 'synthesizing' | 'done' | 'cancelled' | 'error';
  objective: string;
  phaseMessage: string;
  subtopics: DeepResearchSubtopic[];
  sourcesCollected: SearchSourceItem[];
  report: DeepResearchReport | null;
  error: string | null;
}

export interface ResearchSessionContext {
  activeTabId: string;
  activeUrl: string;
  activeTitle: string;
  currentSearchQuery: string;
  currentSearchVertical: SearchVertical;
  lastAISearchSummary?: string;
  lastSources: Array<{ id: number; title: string; url: string; publishedDate?: string; snippet?: string }>;
  visitedPages: Array<{ title: string; url: string; excerpt?: string; visitedAt: string }>;
}

export type WorkspaceMode = 'browse' | 'search' | 'research' | 'assist' | 'chat';

export interface ChatAttachment {
  id: string;
  name: string;
  type: string;
  size: number;
  textContent?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  createdAt: string;
  provider?: AIProviderId;
  model?: string;
  modelName?: string;
  userEmotion?: EmotionId;
  visionEmotion?: EmotionId;
  voiceEmotionPayload?: VoiceEmotionPayload;
  transcriptSource?: 'text' | 'voice';
  toolCalls?: ToolCallRecord[];
  attachments?: ChatAttachment[];
  pageContextUrl?: string;
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  };
  estimatedCostUsd?: number;
  latencyMs?: number;
  fallbackFrom?: {
    provider: AIProviderId;
    model: string;
    reason: string;
  };
  cancelled?: boolean;
  retryable?: boolean;
  errorCode?: string;
  error?: boolean;
}

export interface Conversation {
  id: string;
  title: string;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
  provider?: AIProviderId;
  model?: string;
  modelName?: string;
  messages: ChatMessage[];
}

export interface MemoryRecord {
  id: string;
  category: 'preference' | 'fact' | 'workflow' | 'context';
  content: string;
  source?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BrowserTab {
  id: string;
  title: string;
  url: string;
  displayUrl: string;
  favicon?: string;
  history: string[];
  historyIndex: number;
  canGoBack?: boolean;
  canGoForward?: boolean;
  isLoading: boolean;
  renderMode: 'proxy' | 'iframe';
  iframeBlocked?: boolean;
  error: string | null;
  pageSummary?: string;
  pageExcerpt?: string;
  pageTitle?: string;
}

export interface BookmarkItem {
  id: string;
  title: string;
  url: string;
  createdAt: string;
}

export interface HistoryItem {
  id: string;
  title: string;
  url: string;
  visitedAt: string;
}

export interface PendingConfirmation {
  id: string;
  title: string;
  description: string;
  actionType: 'navigation' | 'form' | 'message' | 'purchase' | 'delete';
  targetUrl?: string;
  onConfirm: () => void;
}

export type SettingsCategory =
  | 'general'
  | 'voice'
  | 'wake'
  | 'emotion'
  | 'appearance'
  | 'particles'
  | 'providers'
  | 'secrets'
  | 'database'
  | 'browser'
  | 'diagnostics'
  | 'privacy'
  | 'about';

export type PhysicalShapeId =
  | 'atomic_core'
  | 'expanded'
  | 'condensed'
  | 'vortex'
  | 'radiant'
  | 'exploratory'
  | 'dispersed'
  | 'reconstruction';

export type ColourProfileId =
  | 'violet_blue'
  | 'purple'
  | 'blue'
  | 'cyan'
  | 'crimson'
  | 'amber'
  | 'emerald'
  | 'ice_white'
  | 'violet_plasma'
  | 'custom';

export type CognitiveActivityId =
  | 'idle'
  | 'listening'
  | 'analyzing'
  | 'reasoning'
  | 'exploring'
  | 'creating'
  | 'speaking'
  | 'recovering'
  | 'resting';

export type ExpressionSource = 'default' | 'user' | 'ai' | 'emotion' | 'cognitive' | 'system';

export interface EmotionWeight {
  id: EmotionId;
  weight: number; // 0..1
}

export interface PhysicalExpressionIntent {
  shape?: PhysicalShapeId;
  primaryColor?: string;
  secondaryColor?: string;
  colorProfile?: ColourProfileId;
  energyIntensity?: number; // 0.25..2.0
  particleDensity?: number; // 0.4..1.4
  orbitalSpeed?: number; // 0.15..2.4
  orbitalTiltVariance?: number; // 0.0..1.5
  waveIntensity?: number; // 0.1..2.0
  waveSpeed?: number; // 0.2..2.2
  dispersion?: number; // 0.0..1.0
  reconstruction?: number; // 0.2..2.4
  movementIntensity?: number; // 0.2..2.2
  physicalStability?: number; // 0.1..1.0
  brightness?: number; // 0.35..1.85
  glow?: number; // 0.25..1.9
  transitionDuration?: number; // seconds, 0.25..8.0
  durationMs?: number; // temporary expression hold time before gracefully returning
  reason?: string;
  persistent?: boolean;
}

export interface PhysicalExpressionState {
  activeShape: PhysicalShapeId;
  shapeWeights: Record<PhysicalShapeId, number>;
  colorProfile: ColourProfileId;
  primaryColor: string;
  secondaryColor: string;
  palette: SpherePalette;
  // Core 14 physical control parameters
  particleDistribution: number; // 0.6..1.65 radial spread scale
  particleDensity: number; // 0.4..1.4
  orbitalConfig: number; // 0.0..1.5 tilt/eccentricity variation
  orbitalSpeed: number; // 0.15..2.4
  waveStructure: number; // 0.4..2.0 harmonic complexity
  waveIntensity: number; // 0.1..2.0
  waveSpeed: number; // 0.2..2.2
  brightness: number; // 0.35..1.85
  glowIntensity: number; // 0.25..1.9
  particleVelocity: number; // 0.2..2.4
  dispersion: number; // 0.0..1.0
  reconstruction: number; // 0.2..2.4
  movementIntensity: number; // 0.2..2.2
  physicalStability: number; // 0.1..1.0
  // Identity metadata
  primaryEmotion: EmotionId;
  secondaryEmotion: EmotionId | null;
  emotionWeights: EmotionWeight[];
  cognitiveActivity: CognitiveActivityId;
  reason: string;
  source: ExpressionSource;
  transitioning: boolean;
  transitionProgress: number; // 0..1
  temporary: boolean;
  expiresAt: number | null;
}

export interface IdentityPreference {
  shape: PhysicalShapeId;
  colorProfile: ColourProfileId;
  primaryColor: string;
  secondaryColor: string;
  brightness: number;
  glowIntensity: number;
  orbitalSpeed: number;
  waveIntensity: number;
  particleDensity: number;
}

export interface PhysicalTransitionRecord {
  id: string;
  timestamp: string;
  source: ExpressionSource;
  fromShape: PhysicalShapeId;
  toShape: PhysicalShapeId;
  fromColorProfile: ColourProfileId;
  toColorProfile: ColourProfileId;
  primaryColor: string;
  reason: string;
  persistent: boolean;
}

export interface PhysicalMemorySnapshot {
  current: {
    shape: PhysicalShapeId;
    colorProfile: ColourProfileId;
    primaryColor: string;
    secondaryColor: string;
    reason: string;
    source: ExpressionSource;
    temporary: boolean;
    expiresAt: number | null;
  };
  previous: {
    shape: PhysicalShapeId;
    colorProfile: ColourProfileId;
    primaryColor: string;
    secondaryColor: string;
    reason: string;
  } | null;
  userPreference: IdentityPreference;
  history: PhysicalTransitionRecord[];
}

export interface VisionIdentityContext {
  currentShape: PhysicalShapeId;
  currentShapeLabel: string;
  primaryColor: string;
  secondaryColor: string;
  colorProfile: ColourProfileId;
  colorProfileLabel: string;
  primaryEmotion: EmotionId;
  secondaryEmotion: EmotionId | null;
  cognitiveActivity: CognitiveActivityId;
  operationalState: OperationalState;
  voiceSessionState: VoiceSessionState;
  transitioning: boolean;
  temporary: boolean;
  lastChangeReason: string;
  lastChangeSource: ExpressionSource;
  lastChangeAt: string | null;
  brightness: number;
  energyLevel: number;
  dispersion: number;
  supportedShapes: PhysicalShapeId[];
  supportedColorProfiles: ColourProfileId[];
}

export interface EngineTelemetry {
  activeParticles: number;
  targetCapacity: number;
  configuredTarget?: number;
  allocatedParticles?: number;
  renderedParticles?: number;
  groundParticles?: number;
  frameTimeMs?: number;
  qualityLevel?: ParticleQualityPreset;
  estimatedGpuMemoryBytes?: number;
  vramBudgetBytes?: number;
  dominantRasa?: string;
  secondaryRasa?: string | null;
  fusionLabel?: string;
  motionMode?: string;
  fps: number;
  backend: 'WebGL2' | 'WebGPU';
  isSoftwareGl: boolean;
  disintegrationAmount: number;
  zoomLevel: number;
  activeShape?: PhysicalShapeId;
  colorProfile?: ColourProfileId;
  primaryColor?: string;
  secondaryColor?: string;
  accentColor?: string;
  transitionActive?: boolean;
  morphShape?: string;
  morphLabel?: string;
  morphAmount?: number;
  universeMetrics?: {
    universeCapacity: number;
    allocatedCapacity: number;
    residentGpuParticles: number;
    activeSimulatedParticles: number;
    renderedThisFrame: number;
    totalChunks: number;
    residentChunks: number;
    chunkSize: number;
    estimatedGpuMemoryBytes: number;
    backend: 'WebGPU' | 'WebGL2';
    qualityTier: 'eco' | 'balanced' | 'high' | 'ultra' | 'adaptive';
    fps: number;
    lastTransformMs: number;
  };
}

