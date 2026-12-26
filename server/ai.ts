import type { Response } from 'express';
import { getDecryptedSecret } from './secrets';
import { validateExternalHttpUrl } from '../src/utils/urlSecurity';
import type { AIProviderId } from '../src/types/vision';

export interface ChatCompletionMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ProviderModelInfo {
  id: string;
  name: string;
  contextLength?: number;
}

function normalizeBaseUrl(raw: string, fallback: string): string {
  const candidate = raw.trim() || fallback;
  const check = validateExternalHttpUrl(candidate);
  if (!check.ok) {
    throw new Error(`Invalid provider base URL: ${check.error}`);
  }
  return check.url.toString().replace(/\/+$/, '');
}

function getProviderConfig(provider: AIProviderId, nvidiaBaseUrl?: string) {
  const apiKey = getDecryptedSecret(provider);
  if (provider === 'nvidia') {
    return {
      apiKey,
      baseUrl: normalizeBaseUrl(
        nvidiaBaseUrl ?? 'https://integrate.api.nvidia.com/v1',
        'https://integrate.api.nvidia.com/v1',
      ),
      headers: {
        'Content-Type': 'application/json',
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      },
    };
  }

  return {
    apiKey,
    baseUrl: 'https://openrouter.ai/api/v1',
    headers: {
      'Content-Type': 'application/json',
      ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      'HTTP-Referer': process.env.APP_URL || 'http://localhost:3000',
      'X-Title': 'VISION',
    },
  };
}

export async function testAIProviderConnection(
  provider: AIProviderId,
  nvidiaBaseUrl?: string,
): Promise<{ ok: boolean; modelCount?: number; error?: string }> {
  const cfg = getProviderConfig(provider, nvidiaBaseUrl);
  if (!cfg.apiKey) {
    return {
      ok: false,
      error: `${provider === 'nvidia' ? 'NVIDIA' : 'OpenRouter'} API key is not configured.`,
    };
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    const res = await fetch(`${cfg.baseUrl}/models`, {
      method: 'GET',
      headers: cfg.headers,
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      return {
        ok: false,
        error: `HTTP ${res.status}: ${body.slice(0, 180) || res.statusText}`,
      };
    }
    const json = (await res.json().catch(() => ({}))) as { data?: unknown[] };
    return {
      ok: true,
      modelCount: Array.isArray(json.data) ? json.data.length : undefined,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message.slice(0, 200) : 'Connection failed.',
    };
  }
}

export async function listProviderModels(
  provider: AIProviderId,
  nvidiaBaseUrl?: string,
): Promise<{ models: ProviderModelInfo[]; error?: string }> {
  const cfg = getProviderConfig(provider, nvidiaBaseUrl);
  if (!cfg.apiKey) {
    return {
      models: [],
      error: `${provider === 'nvidia' ? 'NVIDIA' : 'OpenRouter'} API key is not configured.`,
    };
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12_000);
    const res = await fetch(`${cfg.baseUrl}/models`, {
      method: 'GET',
      headers: cfg.headers,
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      return { models: [], error: `HTTP ${res.status}: ${res.statusText}` };
    }
    const json = (await res.json()) as {
      data?: Array<{ id?: string; name?: string; context_length?: number }>;
    };
    const items = Array.isArray(json.data) ? json.data : [];
    return {
      models: items
        .filter((m) => typeof m.id === 'string' && m.id.length > 0)
        .slice(0, 120)
        .map((m) => ({
          id: m.id!,
          name: m.name || m.id!,
          contextLength: typeof m.context_length === 'number' ? m.context_length : undefined,
        })),
    };
  } catch (err) {
    return {
      models: [],
      error: err instanceof Error ? err.message.slice(0, 200) : 'Failed to list models.',
    };
  }
}

export async function streamChatCompletion(options: {
  provider: AIProviderId;
  fallbackProvider: AIProviderId | null;
  model: string;
  nvidiaBaseUrl?: string;
  messages: ChatCompletionMessage[];
  temperature?: number;
  res: Response;
}): Promise<void> {
  const providersToTry: AIProviderId[] = [options.provider];
  if (options.fallbackProvider && options.fallbackProvider !== options.provider) {
    providersToTry.push(options.fallbackProvider);
  }

  let chosen: { provider: AIProviderId; cfg: ReturnType<typeof getProviderConfig> } | null = null;
  for (const p of providersToTry) {
    const cfg = getProviderConfig(p, options.nvidiaBaseUrl);
    if (cfg.apiKey) {
      chosen = { provider: p, cfg };
      break;
    }
  }

  if (!chosen) {
    options.res.status(503).json({
      error: 'No AI provider is configured. Add an NVIDIA or OpenRouter API key in Settings → Secrets.',
      code: 'PROVIDER_NOT_CONFIGURED',
    });
    return;
  }

  let activeModel = options.model;
  // If we fell back to a different provider, pick a sensible compatible default model
  if (chosen.provider !== options.provider) {
    activeModel =
      chosen.provider === 'nvidia'
        ? 'meta/llama-3.3-70b-instruct'
        : 'openai/gpt-4o-mini';
  }

  const upstreamRes = await fetch(`${chosen.cfg.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: chosen.cfg.headers,
    body: JSON.stringify({
      model: activeModel,
      messages: options.messages,
      temperature: options.temperature ?? 0.65,
      stream: true,
    }),
  });

  if (!upstreamRes.ok || !upstreamRes.body) {
    const errText = await upstreamRes.text().catch(() => '');
    options.res.status(upstreamRes.status || 502).json({
      error: `${chosen.provider === 'nvidia' ? 'NVIDIA' : 'OpenRouter'} returned HTTP ${upstreamRes.status}: ${errText.slice(0, 300) || upstreamRes.statusText}`,
      provider: chosen.provider,
    });
    return;
  }

  options.res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  options.res.setHeader('Cache-Control', 'no-cache, no-transform');
  options.res.setHeader('Connection', 'keep-alive');
  options.res.flushHeaders?.();

  const sendEvent = (payload: Record<string, unknown>) => {
    options.res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  sendEvent({
    type: 'meta',
    provider: chosen.provider,
    model: activeModel,
    fallbackUsed: chosen.provider !== options.provider,
  });

  const reader = upstreamRes.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) continue;
        const dataStr = line.slice(5).trim();
        if (!dataStr) continue;
        if (dataStr === '[DONE]') {
          sendEvent({ type: 'done' });
          options.res.end();
          return;
        }
        try {
          const parsed = JSON.parse(dataStr) as {
            choices?: Array<{ delta?: { content?: string } }>;
            usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
          };
          const delta = parsed.choices?.[0]?.delta?.content;
          if (typeof delta === 'string' && delta.length > 0) {
            sendEvent({ type: 'delta', text: delta });
          }
          if (parsed.usage) {
            sendEvent({
              type: 'usage',
              usage: {
                promptTokens: parsed.usage.prompt_tokens,
                completionTokens: parsed.usage.completion_tokens,
                totalTokens: parsed.usage.total_tokens,
              },
            });
          }
        } catch {
          // Skip malformed SSE keepalive chunks
        }
      }
    }
    sendEvent({ type: 'done' });
    options.res.end();
  } catch (err) {
    sendEvent({
      type: 'error',
      error: err instanceof Error ? err.message.slice(0, 200) : 'Stream interrupted.',
    });
    options.res.end();
  }
}
