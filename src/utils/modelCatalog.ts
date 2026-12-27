import type {
  AdvancedAIParams,
  AIProviderId,
  FallbackConfig,
  ModelCapabilities,
  ModelCategoryId,
  ModelMetadata,
  ModelPricing,
} from '../types/vision';

export interface CategoryMeta {
  id: ModelCategoryId;
  label: string;
  shortLabel: string;
  description: string;
}

export const MODEL_CATEGORIES: CategoryMeta[] = [
  { id: 'general', label: 'General-purpose AI', shortLabel: 'General', description: 'Everyday conversation, Q&A, and assistance' },
  { id: 'reasoning', label: 'Advanced reasoning', shortLabel: 'Reasoning', description: 'Models advertising reasoning parameters or thinking architecture' },
  { id: 'coding', label: 'Coding & software eng.', shortLabel: 'Coding', description: 'Models suited for code generation and engineering' },
  { id: 'math', label: 'Mathematics', shortLabel: 'Math', description: 'Reasoning and math-focused model families' },
  { id: 'research', label: 'Deep research', shortLabel: 'Research', description: 'Search-augmented or long-context synthesis models' },
  { id: 'writing', label: 'Writing & editing', shortLabel: 'Writing', description: 'Text generation and editorial workflows' },
  { id: 'fast', label: 'Fast / lightweight', shortLabel: 'Fast', description: 'Mini, flash, turbo, haiku, or compact variants' },
  { id: 'free', label: 'Free models', shortLabel: 'Free', description: 'Models with exact $0 input and $0 output pricing from the API' },
  { id: 'vision', label: 'Vision / image input', shortLabel: 'Vision', description: 'Models declaring image input modality' },
  { id: 'multimodal', label: 'Multimodal', shortLabel: 'Multimodal', description: 'Models accepting multiple input or output modalities' },
  { id: 'long_context', label: 'Long context (100K+)', shortLabel: '100K+', description: 'Context window of at least 100,000 tokens' },
  { id: 'tool_calling', label: 'Tool calling', shortLabel: 'Tools', description: 'Models advertising tools support in supported_parameters' },
  { id: 'json_mode', label: 'Structured / JSON', shortLabel: 'JSON', description: 'Models advertising response_format or structured_outputs' },
  { id: 'low_cost', label: 'Low-cost / budget', shortLabel: 'Budget', description: 'Paid models priced at or under $0.50 per 1M input tokens' },
  { id: 'open_weights', label: 'Open-weights', shortLabel: 'Open', description: 'Llama, Qwen, Mistral, DeepSeek, Gemma, Phi, and similar families' },
  { id: 'enterprise', label: 'Frontier / flagship', shortLabel: 'Frontier', description: 'Flagship and pro-tier models from major labs' },
];

export const OPEN_WEIGHT_VENDORS = new Set([
  'meta-llama',
  'meta',
  'qwen',
  'mistralai',
  'deepseek',
  'deepseek-ai',
  'google',
  'microsoft',
  'nvidia',
  'cohere',
  'allenai',
  'nousresearch',
  'gryphe',
  'huggingfaceh4',
  '01-ai',
]);

export function extractVendor(modelId: string): string {
  const parts = modelId.split('/');
  return parts.length > 1 ? parts[0] : 'unknown';
}

export function parsePerTokenPrice(raw: unknown): number | undefined {
  if (raw === null || raw === undefined || raw === '') return undefined;
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num) || num < 0) return undefined;
  // Convert USD per token to USD per 1M tokens, rounding away floating-point noise
  return Math.round(num * 1_000_000 * 100_000) / 100_000;
}

export function normalizePricing(rawPricing?: {
  prompt?: unknown;
  completion?: unknown;
  image?: unknown;
}): ModelPricing | undefined {
  if (!rawPricing) return undefined;
  const promptPerMillion = parsePerTokenPrice(rawPricing.prompt);
  const completionPerMillion = parsePerTokenPrice(rawPricing.completion);
  const imageRaw = rawPricing.image !== undefined && rawPricing.image !== '' ? Number(rawPricing.image) : undefined;
  const imagePerUnit =
    imageRaw !== undefined && Number.isFinite(imageRaw) && imageRaw >= 0 ? imageRaw : undefined;

  if (promptPerMillion === undefined && completionPerMillion === undefined && imagePerUnit === undefined) {
    return undefined;
  }

  const isFree =
    promptPerMillion === 0 &&
    completionPerMillion === 0 &&
    (imagePerUnit === undefined || imagePerUnit === 0);

  return {
    promptPerMillion,
    completionPerMillion,
    imagePerUnit,
    isFree,
    currency: 'USD',
  };
}

export function deriveCapabilities(
  inputModalities: string[],
  outputModalities: string[],
  supportedParameters: string[],
  id: string,
): ModelCapabilities {
  const params = new Set(supportedParameters.map((p) => p.toLowerCase()));
  const inputs = new Set(inputModalities.map((m) => m.toLowerCase()));
  const outputs = new Set(outputModalities.map((m) => m.toLowerCase()));
  const lowerId = id.toLowerCase();

  const vision = inputs.has('image');
  const multimodal =
    inputs.size > 1 ||
    outputs.size > 1 ||
    inputs.has('image') ||
    inputs.has('audio') ||
    inputs.has('video') ||
    inputs.has('file');

  const toolCalling = params.has('tools') || params.has('tool_choice');
  const reasoning =
    params.has('reasoning') ||
    params.has('include_reasoning') ||
    /\b(r1|o1|o3|o4|thinking|reasoning|qwq)\b/.test(lowerId);
  const jsonMode = params.has('response_format') || params.has('structured_outputs');

  // OpenAI-compatible chat endpoints support streaming unless explicitly disabled
  const streaming = !lowerId.includes(':no-stream');

  return {
    streaming,
    toolCalling,
    reasoning,
    vision,
    multimodal,
    jsonMode,
  };
}

export function classifyModelCategories(meta: {
  id: string;
  name: string;
  vendor: string;
  description?: string;
  contextLength?: number;
  pricing?: ModelPricing;
  capabilities: ModelCapabilities;
}): ModelCategoryId[] {
  const cats = new Set<ModelCategoryId>();
  const text = `${meta.id} ${meta.name} ${meta.description ?? ''}`.toLowerCase();
  const idName = `${meta.id} ${meta.name}`.toLowerCase();

  if (meta.pricing?.isFree) cats.add('free');
  if (
    meta.pricing &&
    !meta.pricing.isFree &&
    meta.pricing.promptPerMillion !== undefined &&
    meta.pricing.promptPerMillion > 0 &&
    meta.pricing.promptPerMillion <= 0.5
  ) {
    cats.add('low_cost');
  }

  if (meta.capabilities.vision) cats.add('vision');
  if (meta.capabilities.multimodal) cats.add('multimodal');
  if (meta.capabilities.toolCalling) cats.add('tool_calling');
  if (meta.capabilities.jsonMode) cats.add('json_mode');
  if (meta.capabilities.reasoning) {
    cats.add('reasoning');
    cats.add('math');
  }

  if (typeof meta.contextLength === 'number' && meta.contextLength >= 100_000) {
    cats.add('long_context');
  }

  if (/\b(code|coder|codestral|codellama|devstral|starcoder|programming|software)\b/.test(idName)) {
    cats.add('coding');
  }

  if (/\b(math|mathstral|wizardmath|deepseek-r1|qwq|o1|o3|o4)\b/.test(idName)) {
    cats.add('math');
  }

  if (
    /\b(sonar|perplexity|search|research|deep-research)\b/.test(idName) ||
    (typeof meta.contextLength === 'number' && meta.contextLength >= 128_000 && meta.capabilities.toolCalling)
  ) {
    cats.add('research');
  }

  if (/\b(mini|flash|nano|lite|haiku|instant|small|tiny|turbo|8b|7b|3b|2b|1b|9b)\b/.test(idName)) {
    cats.add('fast');
  }

  if (/\b(opus|sonnet|gpt-4o|gpt-5|gpt-4\.1|o1|o3|gemini-2\.5-pro|claude|command-a|405b|671b|large)\b/.test(idName)) {
    cats.add('enterprise');
  }

  if (
    OPEN_WEIGHT_VENDORS.has(meta.vendor.toLowerCase()) &&
    !/\b(gemini|palm|bard|command-r-plus)\b/.test(idName) &&
    (/\b(llama|qwen|mistral|mixtral|deepseek|gemma|phi|nemotron|olmo|yi-|hermes|dolphin|solar)\b/.test(idName) ||
      meta.vendor.toLowerCase() === 'meta-llama' ||
      meta.vendor.toLowerCase() === 'deepseek' ||
      meta.vendor.toLowerCase() === 'deepseek-ai' ||
      meta.vendor.toLowerCase() === 'nvidia')
  ) {
    cats.add('open_weights');
  }

  if (
    /\b(writing|creative|story|editorial|instruct|chat|sonnet|gpt-4|claude|llama|mistral|qwen)\b/.test(idName) ||
    text.includes('writing')
  ) {
    cats.add('writing');
  }

  if (
    cats.size === 0 ||
    /\b(instruct|chat|assistant|sonnet|gpt-|claude|llama|qwen|mistral|gemma|command)\b/.test(idName)
  ) {
    cats.add('general');
  }

  return Array.from(cats);
}

export interface OpenRouterRawModel {
  id?: string;
  name?: string;
  description?: string;
  context_length?: number;
  pricing?: {
    prompt?: string | number;
    completion?: string | number;
    image?: string | number;
  };
  architecture?: {
    modality?: string;
    input_modalities?: string[];
    output_modalities?: string[];
  };
  top_provider?: {
    max_completion_tokens?: number;
    context_length?: number;
  };
  supported_parameters?: string[];
}

export function normalizeOpenRouterModel(raw: OpenRouterRawModel): ModelMetadata | null {
  if (!raw || typeof raw.id !== 'string' || !raw.id.trim()) return null;
  const id = raw.id.trim();
  const vendor = extractVendor(id);
  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : id;
  const description = typeof raw.description === 'string' ? raw.description.trim().slice(0, 600) : undefined;
  const contextLength =
    typeof raw.context_length === 'number' && raw.context_length > 0
      ? raw.context_length
      : typeof raw.top_provider?.context_length === 'number' && raw.top_provider.context_length > 0
        ? raw.top_provider.context_length
        : undefined;
  const maxOutputTokens =
    typeof raw.top_provider?.max_completion_tokens === 'number' && raw.top_provider.max_completion_tokens > 0
      ? raw.top_provider.max_completion_tokens
      : undefined;

  const inputModalities = Array.isArray(raw.architecture?.input_modalities)
    ? raw.architecture!.input_modalities.filter((m): m is string => typeof m === 'string')
    : parseModalitiesFromString(raw.architecture?.modality, 'input');

  const outputModalities = Array.isArray(raw.architecture?.output_modalities)
    ? raw.architecture!.output_modalities.filter((m): m is string => typeof m === 'string')
    : parseModalitiesFromString(raw.architecture?.modality, 'output');

  const supportedParameters = Array.isArray(raw.supported_parameters)
    ? raw.supported_parameters.filter((p): p is string => typeof p === 'string')
    : [];

  const pricing = normalizePricing(raw.pricing);
  const capabilities = deriveCapabilities(inputModalities, outputModalities, supportedParameters, id);
  const categories = classifyModelCategories({
    id,
    name,
    vendor,
    description,
    contextLength,
    pricing,
    capabilities,
  });

  return {
    id,
    name,
    provider: 'openrouter',
    vendor,
    description,
    contextLength,
    maxOutputTokens,
    pricing,
    inputModalities: inputModalities.length > 0 ? inputModalities : ['text'],
    outputModalities: outputModalities.length > 0 ? outputModalities : ['text'],
    supportedParameters,
    capabilities,
    categories,
    available: true,
    source: 'api',
  };
}

function parseModalitiesFromString(modality: string | undefined, side: 'input' | 'output'): string[] {
  if (!modality || !modality.includes('->')) return ['text'];
  const [left, right] = modality.split('->');
  const part = side === 'input' ? left : right;
  const list = part
    .split('+')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return list.length > 0 ? list : ['text'];
}

export function normalizeNvidiaModel(
  raw: { id?: string; owned_by?: string; name?: string; context_length?: number },
  source: 'api' | 'reference' = 'api',
): ModelMetadata | null {
  if (!raw || typeof raw.id !== 'string' || !raw.id.trim()) return null;
  const id = raw.id.trim();
  const vendor = raw.owned_by?.trim() || extractVendor(id);
  const shortName = raw.name?.trim() || id.split('/').pop() || id;
  const lower = id.toLowerCase();

  const vision = /\b(vision|vlm|llava|neva|phi-3\.5-vision|llama-3\.2-\d+b-vision|kosmos)\b/.test(lower);
  const reasoning = /\b(r1|qwq|thinking|reasoning|nemotron-.*-reasoning)\b/.test(lower);
  const inputModalities = vision ? ['text', 'image'] : ['text'];
  const outputModalities = ['text'];
  const supportedParameters = reasoning
    ? ['max_tokens', 'temperature', 'top_p', 'stream']
    : ['temperature', 'top_p', 'max_tokens', 'tools', 'stream'];

  const capabilities: ModelCapabilities = {
    streaming: true,
    toolCalling: !reasoning && !vision,
    reasoning,
    vision,
    multimodal: vision,
    jsonMode: false,
  };

  const categories = classifyModelCategories({
    id,
    name: shortName,
    vendor,
    contextLength: raw.context_length,
    capabilities,
  });

  return {
    id,
    name: shortName,
    provider: 'nvidia',
    vendor,
    contextLength: raw.context_length,
    inputModalities,
    outputModalities,
    supportedParameters,
    capabilities,
    categories,
    available: source === 'api',
    source,
    notes:
      source === 'reference'
        ? 'Reference NVIDIA NIM model ID. Add and verify an NVIDIA API key to confirm live availability on your account.'
        : undefined,
  };
}

export const NVIDIA_REFERENCE_MODELS: Array<{ id: string; name: string; context_length?: number }> = [
  { id: 'meta/llama-3.3-70b-instruct', name: 'Llama 3.3 70B Instruct', context_length: 131072 },
  { id: 'meta/llama-3.1-405b-instruct', name: 'Llama 3.1 405B Instruct', context_length: 131072 },
  { id: 'meta/llama-3.1-70b-instruct', name: 'Llama 3.1 70B Instruct', context_length: 131072 },
  { id: 'meta/llama-3.1-8b-instruct', name: 'Llama 3.1 8B Instruct', context_length: 131072 },
  { id: 'meta/llama-3.2-90b-vision-instruct', name: 'Llama 3.2 90B Vision Instruct', context_length: 131072 },
  { id: 'nvidia/llama-3.1-nemotron-70b-instruct', name: 'Nemotron 70B Instruct', context_length: 131072 },
  { id: 'deepseek-ai/deepseek-r1', name: 'DeepSeek R1', context_length: 128000 },
  { id: 'qwen/qwen2.5-72b-instruct', name: 'Qwen 2.5 72B Instruct', context_length: 32768 },
  { id: 'qwen/qwen2.5-coder-32b-instruct', name: 'Qwen 2.5 Coder 32B Instruct', context_length: 32768 },
  { id: 'mistralai/mixtral-8x22b-instruct-v0.1', name: 'Mixtral 8x22B Instruct', context_length: 65536 },
  { id: 'mistralai/codestral-22b-instruct-v0.1', name: 'Codestral 22B Instruct', context_length: 32768 },
  { id: 'google/gemma-2-27b-it', name: 'Gemma 2 27B IT', context_length: 8192 },
];

export function filterSupportedParams(
  params: AdvancedAIParams | undefined,
  modelMeta: ModelMetadata | null | undefined,
  provider: AIProviderId,
): Record<string, unknown> {
  if (!params) return {};
  const supported =
    modelMeta?.supportedParameters && modelMeta.supportedParameters.length > 0
      ? new Set(modelMeta.supportedParameters.map((p) => p.toLowerCase()))
      : null;

  const canSend = (key: string) => (supported ? supported.has(key.toLowerCase()) : true);
  const body: Record<string, unknown> = {};

  if (typeof params.temperature === 'number' && Number.isFinite(params.temperature) && canSend('temperature')) {
    body.temperature = Math.min(2, Math.max(0, params.temperature));
  }
  if (typeof params.topP === 'number' && Number.isFinite(params.topP) && canSend('top_p')) {
    body.top_p = Math.min(1, Math.max(0, params.topP));
  }
  if (typeof params.maxTokens === 'number' && Number.isFinite(params.maxTokens) && params.maxTokens > 0) {
    const capped =
      typeof modelMeta?.maxOutputTokens === 'number' && modelMeta.maxOutputTokens > 0
        ? Math.min(Math.floor(params.maxTokens), modelMeta.maxOutputTokens)
        : Math.floor(params.maxTokens);
    if (canSend('max_tokens')) {
      body.max_tokens = capped;
    } else if (canSend('max_completion_tokens')) {
      body.max_completion_tokens = capped;
    }
  }
  if (
    provider === 'openrouter' &&
    params.reasoningEffort &&
    (canSend('reasoning') || canSend('include_reasoning'))
  ) {
    body.reasoning = { effort: params.reasoningEffort };
  }

  return body;
}

export function estimateCostUsd(
  pricing: ModelPricing | undefined,
  promptTokens: number | undefined,
  completionTokens: number | undefined,
): number | undefined {
  if (!pricing) return undefined;
  if (pricing.isFree) return 0;
  if (promptTokens === undefined && completionTokens === undefined) return undefined;
  if (pricing.promptPerMillion === undefined && pricing.completionPerMillion === undefined) return undefined;

  const pCost =
    promptTokens !== undefined && pricing.promptPerMillion !== undefined
      ? (promptTokens / 1_000_000) * pricing.promptPerMillion
      : 0;
  const cCost =
    completionTokens !== undefined && pricing.completionPerMillion !== undefined
      ? (completionTokens / 1_000_000) * pricing.completionPerMillion
      : 0;
  return Math.round((pCost + cCost) * 1_000_000) / 1_000_000;
}

export type AIErrorKind =
  | 'PROVIDER_NOT_CONFIGURED'
  | 'INVALID_KEY'
  | 'RATE_LIMIT'
  | 'MODEL_UNAVAILABLE'
  | 'TIMEOUT'
  | 'CANCELLED'
  | 'SERVER_ERROR'
  | 'BAD_REQUEST';

export function classifyHttpError(status: number, message: string): AIErrorKind {
  const lower = message.toLowerCase();
  if (status === 401 || status === 403 || lower.includes('invalid api key') || lower.includes('unauthorized')) {
    return 'INVALID_KEY';
  }
  if (status === 429 || lower.includes('rate limit') || lower.includes('quota')) {
    return 'RATE_LIMIT';
  }
  if (
    status === 404 ||
    lower.includes('model not found') ||
    lower.includes('does not exist') ||
    lower.includes('unavailable') ||
    lower.includes('no endpoints found')
  ) {
    return 'MODEL_UNAVAILABLE';
  }
  if (status === 408 || status === 504 || lower.includes('timeout') || lower.includes('timed out')) {
    return 'TIMEOUT';
  }
  if (status >= 500) {
    return 'SERVER_ERROR';
  }
  return 'BAD_REQUEST';
}

export function shouldTriggerFallback(
  config: FallbackConfig | undefined | null,
  errorKind: AIErrorKind,
): boolean {
  if (!config || !config.enabled) return false;
  if (!config.first && !config.second) return false;
  if (errorKind === 'CANCELLED' || errorKind === 'BAD_REQUEST' || errorKind === 'INVALID_KEY') {
    return false;
  }
  if (errorKind === 'MODEL_UNAVAILABLE' || errorKind === 'PROVIDER_NOT_CONFIGURED') {
    return config.onUnavailable;
  }
  if (errorKind === 'RATE_LIMIT') {
    return config.onRateLimit;
  }
  if (errorKind === 'SERVER_ERROR' || errorKind === 'TIMEOUT') {
    return config.onServerError;
  }
  return false;
}

export function formatPricePerMillion(value: number | undefined, isFree?: boolean): string {
  if (isFree) return 'Free';
  if (value === undefined) return '—';
  if (value === 0) return '$0';
  if (value < 0.01) return `$${value.toFixed(4)}`;
  if (value < 1) return `$${value.toFixed(3)}`;
  return `$${value.toFixed(2)}`;
}

export function formatContextWindow(tokens: number | undefined): string {
  if (!tokens || tokens <= 0) return '—';
  if (tokens >= 1_000_000) {
    const m = tokens / 1_000_000;
    return `${Number.isInteger(m) ? m : m.toFixed(1)}M`;
  }
  if (tokens >= 1_000) {
    return `${Math.round(tokens / 1_000)}K`;
  }
  return String(tokens);
}

export function formatUsdCost(cost: number | undefined): string {
  if (cost === undefined) return '—';
  if (cost === 0) return '$0.00';
  if (cost < 0.0001) return `<$0.0001`;
  if (cost < 0.01) return `$${cost.toFixed(4)}`;
  return `$${cost.toFixed(3)}`;
}
