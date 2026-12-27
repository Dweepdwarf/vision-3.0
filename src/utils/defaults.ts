import type { BookmarkItem, VisionSettings } from '../types/vision';
import { COLOR_PRESETS } from '../engine/colorEngine';

export const DEFAULT_SETTINGS: VisionSettings = {
  general: {
    startupMode: 'workspace',
    language: 'en',
    notifications: true,
    displayName: 'Kabeer',
    userEmail: 'kabeer181106@gmail.com',
  },
  appearance: {
    preset: 'electric_blue',
    palette: { ...COLOR_PRESETS.electric_blue.palette },
    brightness: 1.12,
    glowIntensity: 1.15,
    saturation: 1.05,
    transitionSpeed: 2.8,
    particleSize: 1.0,
    waveIntensity: 1.05,
    colorBlending: 0.72,
    emotionColorOverride: true,
    backgroundStyle: 'obsidian_radial',
  },
  particleEngine: {
    targetCapacity: 10_000_000,
    qualityPreset: 'adaptive',
    gpuMode: 'auto',
    adaptiveRendering: true,
    zoomSensitivity: 1.0,
    disintegrationSpeed: 1.1,
    reconstructionSpeed: 1.15,
    sleepTransitionSpeed: 0.85,
    animationSpeed: 1.0,
    enableTrails: true,
    enableWaves: true,
    enableOrbitals: true,
    bodyScale: 1.0,
    autoFraming: true,
    mouseSensitivity: 1.0,
    mouseAttraction: 0.45,
    mouseRepulsion: 0.65,
    mouseDeformStrength: 0.75,
    mouseRadius: 0.95,
    rotationSpeed: 1.0,
    momentum: 0.9,
    idleMotionIntensity: 1.0,
    speakingIntensity: 1.15,
    listeningGlowIntensity: 1.15,
    particleGroundEnabled: true,
    particleGroundIntensity: 1.0,
    particleGroundAnimation: true,
    shapeSpecificAnimation: true,
  },
  emotion: {
    detectionEnabled: true,
    animationEnabled: true,
    intensity: 1.0,
    manualEmotion: null,
    customOverrides: {},
  },
  voice: {
    microphoneId: 'default',
    sensitivity: 0.65,
    mode: 'continuous',
    operatingMode: 'continuous',
    inactivityTimeoutSec: 30,
    ackPhrase: 'Yes?',
    localAckEnabled: true,
    minimizeToTray: false,
    language: 'en-US',
    autoSpeak: true,
    wakeWordEnabled: false,
    wakePhrase: 'VISION',
    autoListenAfterResponse: true,
    silenceTimeoutMs: 1800,
    voiceAcknowledgement: true,
    defaultVoiceMigrationVersion: 1,
    noiseSuppression: true,
    echoCancellation: true,
    autoGainControl: true,
    interruptOnSpeech: true,
    muted: false,
    outputVolume: 1.0,
    audioAnimation: {
      enabled: true,
      micReactive: true,
      speakerReactive: true,
      sensitivity: 1.15,
      particleIntensity: 1.0,
      waveIntensity: 1.1,
      frequencyBandIntensity: 1.0,
      idleIntensity: 1.0,
    },
    captions: {
      enabled: true,
      mode: 'compact',
      position: 'below_sphere',
      textSize: 'md',
      durationMs: 6000,
      showUserSpeech: true,
      showAssistantSpeech: true,
      syncWithPlayback: true,
    },
    reliability: {
      autoRetry: true,
      speechTimeoutMs: 35_000,
      interruptionSensitivity: 0.65,
      silenceDetection: true,
      sessionRecovery: true,
    },
    elevenLabs: {
      voiceId: 'pNInz6obpgDQGcFmaJgB', // Deep, calm, mature male voice preset ID
      voiceName: 'Adam (Deep Calm)',
      modelId: 'eleven_multilingual_v2',
      stability: 0.62,
      similarityBoost: 0.78,
      style: 0.25,
      speed: 0.98,
      speakerBoost: true,
      outputFormat: 'mp3_44100_128',
      favouriteVoiceIds: [],
    },
  },
  ai: {
    defaultProvider: 'openrouter',
    fallbackProvider: null,
    primary: {
      provider: 'openrouter',
      modelId: 'nvidia/nemotron-3.5-super-vl:free',
      modelName: 'NVIDIA: Nemotron 3.5 Super VL (free)',
      selectedAt: '2026-12-26T00:00:00.000Z',
    },
    shortcuts: [
      {
        id: 'slot-1',
        slotIndex: 0,
        enabled: true,
        provider: 'openrouter',
        modelId: 'nvidia/nemotron-3.5-super-vl:free',
        modelName: 'NVIDIA: Nemotron 3.5 Super VL (free)',
        displayName: 'Primary',
        icon: 'sparkles',
      },
      {
        id: 'slot-2',
        slotIndex: 1,
        enabled: true,
        provider: 'openrouter',
        modelId: 'openai/gpt-4o-mini',
        modelName: 'GPT-4o mini',
        displayName: 'Fast',
        icon: 'zap',
      },
      {
        id: 'slot-3',
        slotIndex: 2,
        enabled: true,
        provider: 'openrouter',
        modelId: 'deepseek/deepseek-r1',
        modelName: 'DeepSeek R1',
        displayName: 'Reason',
        icon: 'brain',
      },
      {
        id: 'slot-4',
        slotIndex: 3,
        enabled: true,
        provider: 'nvidia',
        modelId: 'meta/llama-3.3-70b-instruct',
        modelName: 'Llama 3.3 70B Instruct',
        displayName: 'NVIDIA',
        icon: 'cpu',
      },
      {
        id: 'slot-5',
        slotIndex: 4,
        enabled: true,
        provider: 'openrouter',
        modelId: 'qwen/qwen-2.5-coder-32b-instruct',
        modelName: 'Qwen 2.5 Coder 32B',
        displayName: 'Code',
        icon: 'code',
      },
    ],
    fallback: {
      enabled: false,
      first: null,
      second: null,
      onUnavailable: true,
      onRateLimit: true,
      onServerError: true,
    },
    params: {
      temperature: 0.65,
      maxTokens: 2048,
      topP: undefined,
      reasoningEffort: undefined,
      stream: true,
    },
    favourites: [],
    notes: {},
    recents: [],
    comparisonIds: [],
    nvidia: {
      baseUrl: 'https://integrate.api.nvidia.com/v1',
      model: 'meta/llama-3.3-70b-instruct',
    },
    openrouter: {
      model: 'nvidia/nemotron-3.5-super-vl:free',
      researchModel: 'perplexity/sonar-pro',
      summaryModel: 'openai/gpt-4o-mini',
    },
    defaultModelMigrationVersion: 1,
  },
  browser: {
    searchEngine: 'google',
    startupPage: 'about:vision',
    renderMode: 'iframe',
    blockTrackers: true,
    allowPopups: false,
    downloadLocation: 'Downloads',
  },
  identity: {
    shape: 'atomic_core',
    colorProfile: 'violet_blue',
    primaryColor: '#3b82f6',
    secondaryColor: '#7c3aed',
    brightness: 1.12,
    glowIntensity: 1.15,
    orbitalSpeed: 1.0,
    waveIntensity: 1.05,
    particleDensity: 1.0,
  },
  navarasa: {
    restingColorHex: '#3b82f6',
    colourIntensity: 1.08,
    motionIntensity: 1.0,
    voiceReactivity: 1.0,
    developerDiagnostics: true,
    rasaPaletteOverrides: {},
  },
};

export const DEFAULT_IDENTITY_PREFERENCE = DEFAULT_SETTINGS.identity!;

export const DEFAULT_HOME_SHORTCUTS = DEFAULT_SETTINGS.ai.shortcuts;

export const DEFAULT_BOOKMARKS: BookmarkItem[] = [
  {
    id: 'bm-wiki',
    title: 'Wikipedia',
    url: 'https://en.wikipedia.org/wiki/Main_Page',
    createdAt: '2026-12-26T00:00:00.000Z',
  },
  {
    id: 'bm-hn',
    title: 'Hacker News',
    url: 'https://news.ycombinator.com',
    createdAt: '2026-12-26T00:00:00.000Z',
  },
  {
    id: 'bm-mdn',
    title: 'MDN Web Docs',
    url: 'https://developer.mozilla.org',
    createdAt: '2026-12-26T00:00:00.000Z',
  },
  {
    id: 'bm-arxiv',
    title: 'arXiv',
    url: 'https://arxiv.org',
    createdAt: '2026-12-26T00:00:00.000Z',
  },
  {
    id: 'bm-github',
    title: 'GitHub',
    url: 'https://github.com',
    createdAt: '2026-12-26T00:00:00.000Z',
  },
  {
    id: 'bm-youtube',
    title: 'YouTube',
    url: 'https://www.youtube.com',
    createdAt: '2026-12-26T00:00:00.000Z',
  },
];

export const NVIDIA_DEFAULT_MODELS = [
  'meta/llama-3.3-70b-instruct',
  'meta/llama-3.1-405b-instruct',
  'nvidia/llama-3.1-nemotron-70b-instruct',
  'deepseek-ai/deepseek-r1',
  'mistralai/mixtral-8x22b-instruct-v0.1',
  'qwen/qwen2.5-72b-instruct',
];

export const OPENROUTER_DEFAULT_MODELS = [
  'nvidia/nemotron-3.5-super-vl:free',
  'anthropic/claude-3.5-sonnet',
  'openai/gpt-4o',
  'openai/gpt-4o-mini',
  'meta-llama/llama-3.3-70b-instruct',
  'deepseek/deepseek-r1',
  'mistralai/mistral-large-2411',
];

export const ELEVENLABS_MODELS = [
  { id: 'eleven_multilingual_v2', label: 'Multilingual v2 (English + Hindi)' },
  { id: 'eleven_turbo_v2_5', label: 'Turbo v2.5 (Low Latency)' },
  { id: 'eleven_flash_v2_5', label: 'Flash v2.5 (Fastest)' },
  { id: 'eleven_monolingual_v1', label: 'Monolingual v1 (English)' },
];

export const STORAGE_KEYS = {
  settings: 'vision.settings.v2',
  conversations: 'vision.conversations.v2',
  memories: 'vision.memories.v2',
  bookmarks: 'vision.bookmarks.v2',
  history: 'vision.history.v2',
  aiUsage: 'vision.ai_usage.v1',
};

export function modelKey(provider: string, modelId: string): string {
  return `${provider}::${modelId}`;
}

export function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
