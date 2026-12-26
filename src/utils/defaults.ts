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
    mode: 'push_to_talk',
    language: 'en-US',
    autoSpeak: false,
    elevenLabs: {
      voiceId: 'pNInz6obpgDQGcFmaJgB', // Deep, calm male voice preset ID
      voiceName: 'Adam (Deep Calm)',
      modelId: 'eleven_multilingual_v2',
      stability: 0.62,
      similarityBoost: 0.78,
      style: 0.25,
      speed: 0.98,
      outputFormat: 'mp3_44100_128',
    },
  },
  ai: {
    defaultProvider: 'openrouter',
    fallbackProvider: 'nvidia',
    nvidia: {
      baseUrl: 'https://integrate.api.nvidia.com/v1',
      model: 'meta/llama-3.3-70b-instruct',
    },
    openrouter: {
      model: 'anthropic/claude-3.5-sonnet',
      researchModel: 'perplexity/sonar-pro',
      summaryModel: 'openai/gpt-4o-mini',
    },
  },
  browser: {
    searchEngine: 'google',
    startupPage: 'about:vision',
    renderMode: 'iframe',
    blockTrackers: true,
    allowPopups: false,
    downloadLocation: 'Downloads',
  },
};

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
};

export function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
