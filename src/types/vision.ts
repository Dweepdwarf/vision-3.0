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

export type ParticleQualityPreset = 'low' | 'balanced' | 'high' | 'ultra' | 'adaptive';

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
  intensity: number; // 0.0 - 1.5
  manualEmotion: EmotionId | null;
  customOverrides: Partial<Record<EmotionId, Partial<EmotionVisualMapping>>>;
}

export type VoiceMode = 'push_to_talk' | 'continuous';
export type VoiceLanguage = 'en-US' | 'hi-IN' | 'en-IN';

export interface ElevenLabsSettings {
  voiceId: string;
  voiceName: string;
  modelId: string;
  stability: number;
  similarityBoost: number;
  style: number;
  speed: number;
  outputFormat: string;
}

export interface VoiceSettings {
  microphoneId: string;
  sensitivity: number;
  mode: VoiceMode;
  language: VoiceLanguage;
  autoSpeak: boolean;
  elevenLabs: ElevenLabsSettings;
}

export type AIProviderId = 'nvidia' | 'openrouter';
export type SecretProviderId = 'nvidia' | 'openrouter' | 'elevenlabs' | 'neon';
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

export interface AIProviderSettings {
  defaultProvider: AIProviderId;
  fallbackProvider: AIProviderId | null;
  nvidia: {
    baseUrl: string;
    model: string;
  };
  openrouter: {
    model: string;
    researchModel: string;
    summaryModel: string;
  };
}

export interface GeneralSettings {
  startupMode: 'workspace' | 'sphere_focus' | 'browser_split';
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

export interface VisionSettings {
  general: GeneralSettings;
  appearance: AppearanceSettings;
  particleEngine: ParticleEngineSettings;
  emotion: EmotionSettings;
  voice: VoiceSettings;
  ai: AIProviderSettings;
  browser: BrowserSettings;
}

export type WorkspaceMode = 'browse' | 'search' | 'research' | 'assist';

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
  userEmotion?: EmotionId;
  visionEmotion?: EmotionId;
  attachments?: ChatAttachment[];
  pageContextUrl?: string;
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  };
  error?: boolean;
}

export interface Conversation {
  id: string;
  title: string;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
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
  | 'appearance'
  | 'particles'
  | 'emotion'
  | 'voice'
  | 'providers'
  | 'secrets'
  | 'database'
  | 'browser'
  | 'about';

export interface EngineTelemetry {
  activeParticles: number;
  targetCapacity: number;
  fps: number;
  backend: 'WebGL2' | 'WebGPU';
  isSoftwareGl: boolean;
  disintegrationAmount: number;
  zoomLevel: number;
}
