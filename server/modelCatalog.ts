import { getDecryptedSecret } from './secrets';
import { validateExternalHttpUrl } from '../src/utils/urlSecurity';
import {
  NVIDIA_REFERENCE_MODELS,
  normalizeNvidiaModel,
  normalizeOpenRouterModel,
  type OpenRouterRawModel,
} from '../src/utils/modelCatalog';
import type { AIProviderId, ModelCatalogResponse, ModelMetadata } from '../src/types/vision';

interface CacheEntry {
  response: ModelCatalogResponse;
  expiresAt: number;
}

const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const catalogCache = new Map<string, CacheEntry>();

function normalizeBaseUrl(raw: string | undefined, fallback: string): string {
  const candidate = (raw ?? '').trim() || fallback;
  const check = validateExternalHttpUrl(candidate);
  if (!check.ok) {
    throw new Error(`Invalid provider base URL: ${check.error}`);
  }
  return check.url.toString().replace(/\/+$/, '');
}

export function clearModelCatalogCache(provider?: AIProviderId): void {
  if (!provider) {
    catalogCache.clear();
    return;
  }
  for (const key of catalogCache.keys()) {
    if (key.startsWith(`${provider}:`)) {
      catalogCache.delete(key);
    }
  }
}

export async function fetchOpenRouterCatalog(forceRefresh = false): Promise<ModelCatalogResponse> {
  const apiKey = getDecryptedSecret('openrouter');
  const cacheKey = `openrouter:${apiKey ? 'auth' : 'public'}`;
  const cached = catalogCache.get(cacheKey);
  if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
    return cached.response;
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'HTTP-Referer': process.env.APP_URL || 'http://localhost:3000',
    'X-Title': 'VISION',
    ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
  };

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    const res = await fetch('https://openrouter.ai/api/v1/models', {
      method: 'GET',
      headers,
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return {
        provider: 'openrouter',
        models: cached?.response.models ?? [],
        fetchedAt: new Date().toISOString(),
        totalCount: cached?.response.totalCount ?? 0,
        source: 'api',
        configured: Boolean(apiKey),
        error: `OpenRouter returned HTTP ${res.status}: ${errText.slice(0, 180) || res.statusText}`,
      };
    }

    const json = (await res.json()) as { data?: OpenRouterRawModel[] };
    const rawList = Array.isArray(json.data) ? json.data : [];
    const models: ModelMetadata[] = [];
    for (const item of rawList) {
      const normalized = normalizeOpenRouterModel(item);
      if (normalized) models.push(normalized);
    }
    models.sort((a, b) => a.name.localeCompare(b.name));

    const response: ModelCatalogResponse = {
      provider: 'openrouter',
      models,
      fetchedAt: new Date().toISOString(),
      totalCount: models.length,
      source: 'api',
      configured: Boolean(apiKey),
    };
    catalogCache.set(cacheKey, { response, expiresAt: Date.now() + CACHE_TTL_MS });
    return response;
  } catch (err) {
    return {
      provider: 'openrouter',
      models: cached?.response.models ?? [],
      fetchedAt: new Date().toISOString(),
      totalCount: cached?.response.totalCount ?? 0,
      source: 'api',
      configured: Boolean(apiKey),
      error: err instanceof Error ? err.message.slice(0, 220) : 'Unable to reach OpenRouter model catalogue.',
    };
  }
}

export async function fetchNvidiaCatalog(
  nvidiaBaseUrl?: string,
  forceRefresh = false,
): Promise<ModelCatalogResponse> {
  const apiKey = getDecryptedSecret('nvidia');
  let baseUrl: string;
  try {
    baseUrl = normalizeBaseUrl(nvidiaBaseUrl, 'https://integrate.api.nvidia.com/v1');
  } catch (err) {
    return {
      provider: 'nvidia',
      models: NVIDIA_REFERENCE_MODELS.map((m) => normalizeNvidiaModel(m, 'reference')!).filter(Boolean),
      fetchedAt: new Date().toISOString(),
      totalCount: NVIDIA_REFERENCE_MODELS.length,
      source: 'reference',
      configured: Boolean(apiKey),
      error: err instanceof Error ? err.message : 'Invalid NVIDIA base URL.',
    };
  }

  if (!apiKey) {
    const refModels = NVIDIA_REFERENCE_MODELS.map((m) => normalizeNvidiaModel(m, 'reference')!).filter(Boolean);
    return {
      provider: 'nvidia',
      models: refModels,
      fetchedAt: new Date().toISOString(),
      totalCount: refModels.length,
      source: 'reference',
      configured: false,
      error: 'NVIDIA API key is not configured. Showing reference NIM model IDs until a key is added and verified.',
    };
  }

  const cacheKey = `nvidia:${baseUrl}`;
  const cached = catalogCache.get(cacheKey);
  if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
    return cached.response;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    const res = await fetch(`${baseUrl}/models`, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return {
        provider: 'nvidia',
        models: cached?.response.models ?? [],
        fetchedAt: new Date().toISOString(),
        totalCount: cached?.response.totalCount ?? 0,
        source: cached ? cached.response.source : 'api',
        configured: true,
        error: `NVIDIA returned HTTP ${res.status}: ${errText.slice(0, 180) || res.statusText}`,
      };
    }

    const json = (await res.json()) as {
      data?: Array<{ id?: string; owned_by?: string; name?: string; context_length?: number }>;
    };
    const rawList = Array.isArray(json.data) ? json.data : [];
    const models: ModelMetadata[] = [];
    for (const item of rawList) {
      const normalized = normalizeNvidiaModel(item, 'api');
      if (normalized) models.push(normalized);
    }
    models.sort((a, b) => a.name.localeCompare(b.name));

    const response: ModelCatalogResponse = {
      provider: 'nvidia',
      models,
      fetchedAt: new Date().toISOString(),
      totalCount: models.length,
      source: 'api',
      configured: true,
    };
    catalogCache.set(cacheKey, { response, expiresAt: Date.now() + CACHE_TTL_MS });
    return response;
  } catch (err) {
    return {
      provider: 'nvidia',
      models: cached?.response.models ?? [],
      fetchedAt: new Date().toISOString(),
      totalCount: cached?.response.totalCount ?? 0,
      source: 'api',
      configured: true,
      error: err instanceof Error ? err.message.slice(0, 220) : 'Unable to reach NVIDIA model catalogue.',
    };
  }
}

export async function fetchProviderCatalog(
  provider: AIProviderId,
  options?: { nvidiaBaseUrl?: string; refresh?: boolean },
): Promise<ModelCatalogResponse> {
  if (provider === 'openrouter') {
    return fetchOpenRouterCatalog(Boolean(options?.refresh));
  }
  return fetchNvidiaCatalog(options?.nvidiaBaseUrl, Boolean(options?.refresh));
}

export async function lookupModelMetadata(
  provider: AIProviderId,
  modelId: string,
  nvidiaBaseUrl?: string,
): Promise<ModelMetadata | null> {
  try {
    const catalog = await fetchProviderCatalog(provider, { nvidiaBaseUrl, refresh: false });
    return catalog.models.find((m) => m.id === modelId) ?? null;
  } catch {
    return null;
  }
}
