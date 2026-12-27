import type { Response } from 'express';
import { getDecryptedSecret } from './secrets';
import { validateExternalHttpUrl } from '../src/utils/urlSecurity';
import {
  classifyHttpError,
  estimateCostUsd,
  filterSupportedParams,
  shouldTriggerFallback,
  type AIErrorKind,
} from '../src/utils/modelCatalog';
import { lookupModelMetadata } from './modelCatalog';
import type {
  AdvancedAIParams,
  AIProviderId,
  FallbackConfig,
  ModelMetadata,
} from '../src/types/vision';

export interface ChatCompletionMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ProviderModelInfo {
  id: string;
  name: string;
  contextLength?: number;
}

interface ProviderAdapter {
  id: AIProviderId;
  label: string;
  resolveConfig: (nvidiaBaseUrl?: string) => {
    apiKey: string | null;
    baseUrl: string;
    headers: Record<string, string>;
  };
  buildRequestBody: (args: {
    model: string;
    messages: ChatCompletionMessage[];
    stream: boolean;
    params?: AdvancedAIParams;
    modelMeta?: ModelMetadata | null;
    includeStreamUsage: boolean;
  }) => Record<string, unknown>;
}

const REQUEST_TIMEOUT_MS = 65_000;

function normalizeBaseUrl(raw: string, fallback: string): string {
  const candidate = raw.trim() || fallback;
  const check = validateExternalHttpUrl(candidate);
  if (!check.ok) {
    throw new Error(`Invalid provider base URL: ${check.error}`);
  }
  return check.url.toString().replace(/\/+$/, '');
}

const openrouterAdapter: ProviderAdapter = {
  id: 'openrouter',
  label: 'OpenRouter',
  resolveConfig: () => {
    const apiKey = getDecryptedSecret('openrouter');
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
  },
  buildRequestBody: ({ model, messages, stream, params, modelMeta, includeStreamUsage }) => {
    const filtered = filterSupportedParams(params, modelMeta, 'openrouter');
    return {
      model,
      messages,
      stream,
      ...filtered,
      ...(stream && includeStreamUsage ? { stream_options: { include_usage: true } } : {}),
    };
  },
};

const nvidiaAdapter: ProviderAdapter = {
  id: 'nvidia',
  label: 'NVIDIA NIM',
  resolveConfig: (nvidiaBaseUrl?: string) => {
    const apiKey = getDecryptedSecret('nvidia');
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
  },
  buildRequestBody: ({ model, messages, stream, params, modelMeta, includeStreamUsage }) => {
    const filtered = filterSupportedParams(params, modelMeta, 'nvidia');
    return {
      model,
      messages,
      stream,
      ...filtered,
      ...(stream && includeStreamUsage ? { stream_options: { include_usage: true } } : {}),
    };
  },
};

const ADAPTERS: Record<AIProviderId, ProviderAdapter> = {
  openrouter: openrouterAdapter,
  nvidia: nvidiaAdapter,
};

function getAdapter(provider: AIProviderId): ProviderAdapter {
  return ADAPTERS[provider];
}

export async function testAIProviderConnection(
  provider: AIProviderId,
  nvidiaBaseUrl?: string,
): Promise<{ ok: boolean; modelCount?: number; error?: string }> {
  const adapter = getAdapter(provider);
  let cfg: ReturnType<ProviderAdapter['resolveConfig']>;
  try {
    cfg = adapter.resolveConfig(nvidiaBaseUrl);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Invalid provider configuration.' };
  }

  if (!cfg.apiKey) {
    return {
      ok: false,
      error: `${adapter.label} API key is not configured.`,
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    // OpenRouter's /auth/key verifies the key directly; NVIDIA uses /models
    const endpoint =
      provider === 'openrouter'
        ? `${cfg.baseUrl}/auth/key`
        : `${cfg.baseUrl}/models`;

    const res = await fetch(endpoint, {
      method: 'GET',
      headers: cfg.headers,
      signal: controller.signal,
    });

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      return {
        ok: false,
        error: `HTTP ${res.status}: ${body.slice(0, 180) || res.statusText}`,
      };
    }

    if (provider === 'openrouter') {
      const modelsRes = await fetch(`${cfg.baseUrl}/models`, {
        method: 'GET',
        headers: cfg.headers,
        signal: controller.signal,
      }).catch(() => null);
      const modelsJson = (await modelsRes?.json().catch(() => ({}))) as { data?: unknown[] };
      return {
        ok: true,
        modelCount: Array.isArray(modelsJson?.data) ? modelsJson.data.length : undefined,
      };
    }

    const json = (await res.json().catch(() => ({}))) as { data?: unknown[] };
    return {
      ok: true,
      modelCount: Array.isArray(json.data) ? json.data.length : undefined,
    };
  } catch (err) {
    const isTimeout = err instanceof DOMException && err.name === 'AbortError';
    return {
      ok: false,
      error: isTimeout
        ? `Connection to ${adapter.label} timed out.`
        : err instanceof Error
          ? err.message.slice(0, 200)
          : 'Connection failed.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function listProviderModels(
  provider: AIProviderId,
  nvidiaBaseUrl?: string,
): Promise<{ models: ProviderModelInfo[]; error?: string }> {
  const adapter = getAdapter(provider);
  let cfg: ReturnType<ProviderAdapter['resolveConfig']>;
  try {
    cfg = adapter.resolveConfig(nvidiaBaseUrl);
  } catch (err) {
    return { models: [], error: err instanceof Error ? err.message : 'Invalid provider URL.' };
  }

  if (provider === 'nvidia' && !cfg.apiKey) {
    return {
      models: [],
      error: 'NVIDIA API key is not configured.',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 14_000);
  try {
    const res = await fetch(`${cfg.baseUrl}/models`, {
      method: 'GET',
      headers: cfg.headers,
      signal: controller.signal,
    });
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
  } finally {
    clearTimeout(timer);
  }
}

interface ExecutionTarget {
  provider: AIProviderId;
  model: string;
  modelName?: string;
}

interface AttemptResult {
  ok: boolean;
  response?: globalThis.Response;
  error?: string;
  errorKind?: AIErrorKind;
  statusCode?: number;
  modelMeta?: ModelMetadata | null;
}

async function performUpstreamCall(args: {
  target: ExecutionTarget;
  nvidiaBaseUrl?: string;
  messages: ChatCompletionMessage[];
  params?: AdvancedAIParams;
  stream: boolean;
  signal: AbortSignal;
}): Promise<AttemptResult> {
  const adapter = getAdapter(args.target.provider);
  let cfg: ReturnType<ProviderAdapter['resolveConfig']>;
  try {
    cfg = adapter.resolveConfig(args.nvidiaBaseUrl);
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid provider base URL.',
      errorKind: 'BAD_REQUEST',
      statusCode: 400,
    };
  }

  if (!cfg.apiKey) {
    return {
      ok: false,
      error: `${adapter.label} API key is not configured. Add it in Settings → Secrets or AI Providers.`,
      errorKind: 'PROVIDER_NOT_CONFIGURED',
      statusCode: 503,
    };
  }

  const modelMeta = await lookupModelMetadata(
    args.target.provider,
    args.target.model,
    args.nvidiaBaseUrl,
  );

  const callWithStreamOption = async (includeStreamUsage: boolean) => {
    const body = adapter.buildRequestBody({
      model: args.target.model,
      messages: args.messages,
      stream: args.stream,
      params: args.params,
      modelMeta,
      includeStreamUsage,
    });
    return fetch(`${cfg.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: cfg.headers,
      signal: args.signal,
      body: JSON.stringify(body),
    });
  };

  try {
    let upstreamRes = await callWithStreamOption(args.stream);
    if (!upstreamRes.ok && args.stream && upstreamRes.status === 400) {
      const errPreview = await upstreamRes.text().catch(() => '');
      // Some models/endpoints reject stream_options; retry cleanly once without it
      if (/stream_options|unknown|unsupported|extra/i.test(errPreview)) {
        upstreamRes = await callWithStreamOption(false);
      } else {
        const errorKind = classifyHttpError(upstreamRes.status, errPreview);
        return {
          ok: false,
          error: `${adapter.label} returned HTTP ${upstreamRes.status}: ${errPreview.slice(0, 280) || upstreamRes.statusText}`,
          errorKind,
          statusCode: upstreamRes.status,
          modelMeta,
        };
      }
    }

    if (!upstreamRes.ok) {
      const errText = await upstreamRes.text().catch(() => '');
      const errorKind = classifyHttpError(upstreamRes.status, errText);
      return {
        ok: false,
        error: `${adapter.label} returned HTTP ${upstreamRes.status}: ${errText.slice(0, 280) || upstreamRes.statusText}`,
        errorKind,
        statusCode: upstreamRes.status || 502,
        modelMeta,
      };
    }

    return { ok: true, response: upstreamRes, modelMeta };
  } catch (err) {
    if (args.signal.aborted) {
      const message = err instanceof Error && err.message.includes('timeout')
        ? `${adapter.label} request timed out.`
        : 'Request cancelled.';
      const isTimeout = message.includes('timed out');
      return {
        ok: false,
        error: message,
        errorKind: isTimeout ? 'TIMEOUT' : 'CANCELLED',
        statusCode: isTimeout ? 504 : 499,
        modelMeta,
      };
    }
    const msg = err instanceof Error ? err.message.slice(0, 220) : 'Network request failed.';
    return {
      ok: false,
      error: `${adapter.label}: ${msg}`,
      errorKind: 'SERVER_ERROR',
      statusCode: 502,
      modelMeta,
    };
  }
}

function buildFallbackTargets(
  primary: ExecutionTarget,
  fallbackConfig?: FallbackConfig | null,
): ExecutionTarget[] {
  const targets: ExecutionTarget[] = [];
  if (!fallbackConfig?.enabled) return targets;

  const candidates = [fallbackConfig.first, fallbackConfig.second].filter(Boolean);
  for (const c of candidates) {
    if (!c || !c.modelId) continue;
    const isSame = c.provider === primary.provider && c.modelId === primary.model;
    const alreadyAdded = targets.some((t) => t.provider === c.provider && t.model === c.modelId);
    if (!isSame && !alreadyAdded) {
      targets.push({ provider: c.provider, model: c.modelId, modelName: c.modelName });
    }
  }
  return targets;
}

export async function streamChatCompletion(options: {
  provider: AIProviderId;
  model: string;
  modelName?: string;
  nvidiaBaseUrl?: string;
  messages: ChatCompletionMessage[];
  params?: AdvancedAIParams;
  temperature?: number;
  fallbackConfig?: FallbackConfig | null;
  res: Response;
}): Promise<void> {
  const startTime = Date.now();
  const primary: ExecutionTarget = {
    provider: options.provider,
    model: options.model,
    modelName: options.modelName,
  };
  const effectiveParams: AdvancedAIParams = {
    stream: options.params?.stream ?? true,
    temperature: options.params?.temperature ?? options.temperature,
    maxTokens: options.params?.maxTokens,
    topP: options.params?.topP,
    reasoningEffort: options.params?.reasoningEffort,
  };
  const shouldStream = effectiveParams.stream !== false;

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(new Error('timeout'));
  }, REQUEST_TIMEOUT_MS);

  const onClose = () => {
    if (!options.res.writableEnded) {
      controller.abort(new Error('client_disconnected'));
    }
  };
  options.res.on('close', onClose);

  try {
    const attemptChain: ExecutionTarget[] = [
      primary,
      ...buildFallbackTargets(primary, options.fallbackConfig),
    ];

    let activeTarget: ExecutionTarget = primary;
    let activeResult: AttemptResult | null = null;
    let fallbackFrom: { provider: AIProviderId; model: string; reason: string } | undefined;

    for (let i = 0; i < attemptChain.length; i++) {
      const target = attemptChain[i];
      const result = await performUpstreamCall({
        target,
        nvidiaBaseUrl: options.nvidiaBaseUrl,
        messages: options.messages,
        params: effectiveParams,
        stream: shouldStream,
        signal: controller.signal,
      });

      if (result.ok && result.response) {
        activeTarget = target;
        activeResult = result;
        break;
      }

      const kind: AIErrorKind = timedOut ? 'TIMEOUT' : result.errorKind ?? 'SERVER_ERROR';
      const canFallback =
        i === 0
          ? shouldTriggerFallback(options.fallbackConfig, kind)
          : i < attemptChain.length - 1 && shouldTriggerFallback(options.fallbackConfig, kind);

      if (!canFallback || i === attemptChain.length - 1 || (controller.signal.aborted && !timedOut)) {
        activeResult = { ...result, errorKind: kind };
        activeTarget = target;
        break;
      }

      if (!fallbackFrom) {
        fallbackFrom = {
          provider: primary.provider,
          model: primary.model,
          reason: result.error ?? `Error (${kind})`,
        };
      }
    }

    if (!activeResult?.ok || !activeResult.response) {
      const status = activeResult?.statusCode || 502;
      if (!options.res.headersSent && !options.res.writableEnded) {
        options.res.status(status === 499 ? 499 : status).json({
          error: activeResult?.error ?? 'AI request failed.',
          code: activeResult?.errorKind ?? 'SERVER_ERROR',
          provider: activeTarget.provider,
          model: activeTarget.model,
          retryable:
            activeResult?.errorKind !== 'PROVIDER_NOT_CONFIGURED' &&
            activeResult?.errorKind !== 'INVALID_KEY' &&
            activeResult?.errorKind !== 'BAD_REQUEST',
        });
      }
      return;
    }

    const upstreamRes = activeResult.response;
    const modelMeta = activeResult.modelMeta;

    // Non-streaming path returns structured JSON directly
    if (!shouldStream) {
      const json = (await upstreamRes.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
      };
      const content = json.choices?.[0]?.message?.content ?? '';
      const promptTokens = json.usage?.prompt_tokens;
      const completionTokens = json.usage?.completion_tokens;
      const totalTokens = json.usage?.total_tokens;
      const estimatedCostUsd = estimateCostUsd(modelMeta?.pricing, promptTokens, completionTokens);
      options.res.json({
        content,
        provider: activeTarget.provider,
        model: activeTarget.model,
        modelName: activeTarget.modelName ?? modelMeta?.name ?? activeTarget.model,
        fallbackUsed: Boolean(fallbackFrom),
        fallbackFrom,
        latencyMs: Date.now() - startTime,
        usage: json.usage
          ? { promptTokens, completionTokens, totalTokens }
          : undefined,
        estimatedCostUsd,
      });
      return;
    }

    if (!upstreamRes.body) {
      options.res.status(502).json({
        error: 'Provider returned an empty stream body.',
        code: 'SERVER_ERROR',
        provider: activeTarget.provider,
        model: activeTarget.model,
      });
      return;
    }

    options.res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    options.res.setHeader('Cache-Control', 'no-cache, no-transform');
    options.res.setHeader('Connection', 'keep-alive');
    options.res.flushHeaders?.();

    const sendEvent = (payload: Record<string, unknown>) => {
      if (!options.res.writableEnded) {
        options.res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    sendEvent({
      type: 'meta',
      provider: activeTarget.provider,
      model: activeTarget.model,
      modelName: activeTarget.modelName ?? modelMeta?.name ?? activeTarget.model,
      fallbackUsed: Boolean(fallbackFrom),
      fallbackFrom,
    });

    if (fallbackFrom) {
      sendEvent({
        type: 'fallback',
        fromProvider: fallbackFrom.provider,
        fromModel: fallbackFrom.model,
        toProvider: activeTarget.provider,
        toModel: activeTarget.model,
        toModelName: activeTarget.modelName ?? modelMeta?.name ?? activeTarget.model,
        reason: fallbackFrom.reason,
      });
    }

    const reader = upstreamRes.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let lastUsage: { promptTokens?: number; completionTokens?: number; totalTokens?: number } | undefined;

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
          const estimatedCostUsd = estimateCostUsd(
            modelMeta?.pricing,
            lastUsage?.promptTokens,
            lastUsage?.completionTokens,
          );
          sendEvent({
            type: 'done',
            latencyMs: Date.now() - startTime,
            usage: lastUsage,
            estimatedCostUsd,
          });
          options.res.end();
          return;
        }
        try {
          const parsed = JSON.parse(dataStr) as {
            choices?: Array<{ delta?: { content?: string } }>;
            usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
            error?: { message?: string };
          };
          if (parsed.error?.message) {
            sendEvent({
              type: 'error',
              error: parsed.error.message.slice(0, 260),
              code: 'SERVER_ERROR',
            });
            options.res.end();
            return;
          }
          const delta = parsed.choices?.[0]?.delta?.content;
          if (typeof delta === 'string' && delta.length > 0) {
            sendEvent({ type: 'delta', text: delta });
          }
          if (parsed.usage) {
            lastUsage = {
              promptTokens: parsed.usage.prompt_tokens,
              completionTokens: parsed.usage.completion_tokens,
              totalTokens: parsed.usage.total_tokens,
            };
            const estimatedCostUsd = estimateCostUsd(
              modelMeta?.pricing,
              lastUsage.promptTokens,
              lastUsage.completionTokens,
            );
            sendEvent({ type: 'usage', usage: lastUsage, estimatedCostUsd });
          }
        } catch {
          // Skip malformed SSE keepalive chunks
        }
      }
    }

    const estimatedCostUsd = estimateCostUsd(
      modelMeta?.pricing,
      lastUsage?.promptTokens,
      lastUsage?.completionTokens,
    );
    sendEvent({
      type: 'done',
      latencyMs: Date.now() - startTime,
      usage: lastUsage,
      estimatedCostUsd,
    });
    options.res.end();
  } catch (err) {
    if (!controller.signal.aborted || timedOut) {
      if (options.res.headersSent) {
        if (!options.res.writableEnded) {
          options.res.write(
            `data: ${JSON.stringify({
              type: 'error',
              error: timedOut
                ? 'AI provider request timed out.'
                : err instanceof Error
                  ? err.message.slice(0, 240)
                  : 'Stream interrupted.',
              code: timedOut ? 'TIMEOUT' : 'SERVER_ERROR',
            })}\n\n`,
          );
          options.res.end();
        }
      } else if (!options.res.writableEnded) {
        options.res.status(timedOut ? 504 : 502).json({
          error: timedOut
            ? 'AI provider request timed out.'
            : err instanceof Error
              ? err.message.slice(0, 240)
              : 'AI request failed.',
          code: timedOut ? 'TIMEOUT' : 'SERVER_ERROR',
        });
      }
    } else if (!options.res.writableEnded) {
      options.res.end();
    }
  } finally {
    clearTimeout(timer);
    options.res.removeListener('close', onClose);
  }
}

/**
 * Non-streaming helper used by search intelligence & deep research.
 * Honors explicit primary provider/model; only uses fallbackProvider when explicitly provided.
 */
export async function runChatCompletion(options: {
  provider: AIProviderId;
  fallbackProvider: AIProviderId | null;
  model: string;
  nvidiaBaseUrl?: string;
  messages: ChatCompletionMessage[];
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
}): Promise<{ content: string; provider: AIProviderId; model: string; fallbackUsed: boolean }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('timeout')), 55_000);
  const onExternalAbort = () => controller.abort();
  options.signal?.addEventListener('abort', onExternalAbort, { once: true });

  try {
    const res = await performUpstreamCall({
      target: { provider: options.provider, model: options.model },
      nvidiaBaseUrl: options.nvidiaBaseUrl,
      messages: options.messages,
      params: {
        stream: false,
        temperature: options.temperature ?? 0.3,
        maxTokens: options.maxTokens ?? 1800,
      },
      stream: false,
      signal: controller.signal,
    });

    if (!res.ok || !res.response) {
      const err = new Error(res.error ?? 'AI request failed.');
      (err as Error & { statusCode?: number }).statusCode = res.statusCode ?? 502;
      throw err;
    }

    const json = (await res.response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return {
      content: json.choices?.[0]?.message?.content ?? '',
      provider: options.provider,
      model: options.model,
      fallbackUsed: false,
    };
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', onExternalAbort);
  }
}

export interface AgentToolMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content:
    | string
    | null
    | Array<{ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }>;
  tool_call_id?: string;
  tool_calls?: Array<{
    id: string;
    type: 'function';
    function: { name: string; arguments: string };
  }>;
}

export interface AgentToolCallResult {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

/**
 * Runs one reasoning/tool-calling step on the user's EXACT configured primary
 * provider (OpenRouter or NVIDIA NIM) and model — never switching models silently.
 * If the selected model rejects native `tools`, transparently retries once using
 * a documented structured JSON tool-envelope prompt strategy and reports it.
 */
export async function runChatCompletionWithTools(options: {
  provider: AIProviderId;
  model: string;
  nvidiaBaseUrl?: string;
  messages: AgentToolMessage[];
  tools: Array<Record<string, unknown>>;
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
}): Promise<{
  content: string;
  toolCalls: AgentToolCallResult[];
  toolStrategy: 'native' | 'json_envelope';
  provider: AIProviderId;
  model: string;
  usage?: { promptTokens?: number; completionTokens?: number; totalTokens?: number };
  latencyMs: number;
  note?: string;
}> {
  const start = Date.now();
  const adapter = getAdapter(options.provider);
  const cfg = adapter.resolveConfig(options.nvidiaBaseUrl);
  if (!cfg.apiKey) {
    const err = new Error(`${adapter.label} API key is not configured. Add it in Settings → Secrets.`);
    (err as Error & { statusCode?: number }).statusCode = 503;
    throw err;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('timeout')), 60_000);
  const onAbort = () => controller.abort();
  options.signal?.addEventListener('abort', onAbort, { once: true });

  const parseJsonEnvelope = (text: string): { content: string; toolCalls: AgentToolCallResult[] } => {
    const match = text.match(/\[\[VISION_TOOL_CALL:(\{[\s\S]*?\})\]\]/);
    if (!match) return { content: text, toolCalls: [] };
    try {
      const parsed = JSON.parse(match[1]) as { name?: string; arguments?: Record<string, unknown> };
      if (parsed.name && typeof parsed.name === 'string') {
        const cleaned = text.replace(match[0], '').trim();
        return {
          content: cleaned,
          toolCalls: [
            {
              id: `env-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              name: parsed.name,
              arguments: parsed.arguments && typeof parsed.arguments === 'object' ? parsed.arguments : {},
            },
          ],
        };
      }
    } catch {
      // ignore malformed envelope
    }
    return { content: text, toolCalls: [] };
  };

  try {
    // 1. Attempt native OpenAI-compatible function calling
    const nativeRes = await fetch(`${cfg.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: cfg.headers,
      signal: controller.signal,
      body: JSON.stringify({
        model: options.model,
        messages: options.messages,
        tools: options.tools,
        tool_choice: 'auto',
        temperature: options.temperature ?? 0.25,
        max_tokens: options.maxTokens ?? 1800,
        stream: false,
      }),
    });

    if (nativeRes.ok) {
      const json = (await nativeRes.json()) as {
        choices?: Array<{
          message?: {
            content?: string | null;
            tool_calls?: Array<{
              id?: string;
              function?: { name?: string; arguments?: string };
            }>;
          };
        }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
      };
      const msg = json.choices?.[0]?.message;
      const toolCalls: AgentToolCallResult[] = [];
      for (const tc of msg?.tool_calls ?? []) {
        const fnName = tc.function?.name;
        if (!fnName) continue;
        let parsedArgs: Record<string, unknown> = {};
        if (typeof tc.function?.arguments === 'string' && tc.function.arguments.trim()) {
          try {
            const p = JSON.parse(tc.function.arguments);
            if (p && typeof p === 'object') parsedArgs = p as Record<string, unknown>;
          } catch {
            parsedArgs = {};
          }
        }
        toolCalls.push({
          id: tc.id || `tc-${Date.now()}-${toolCalls.length}`,
          name: fnName,
          arguments: parsedArgs,
        });
      }
      return {
        content: typeof msg?.content === 'string' ? msg.content : '',
        toolCalls,
        toolStrategy: 'native',
        provider: options.provider,
        model: options.model,
        usage: json.usage
          ? {
              promptTokens: json.usage.prompt_tokens,
              completionTokens: json.usage.completion_tokens,
              totalTokens: json.usage.total_tokens,
            }
          : undefined,
        latencyMs: Date.now() - start,
      };
    }

    const errText = await nativeRes.text().catch(() => '');
    const toolsUnsupported =
      nativeRes.status === 400 ||
      nativeRes.status === 422 ||
      /tool|function_call|unsupported|not support|unknown parameter/i.test(errText);

    if (!toolsUnsupported) {
      const err = new Error(`${adapter.label} returned HTTP ${nativeRes.status}: ${errText.slice(0, 260) || nativeRes.statusText}`);
      (err as Error & { statusCode?: number }).statusCode = nativeRes.status || 502;
      throw err;
    }

    // 2. Documented fallback for models without native tool-calling support (same model, NO silent switch!)
    const compactCatalog = options.tools
      .map((t) => {
        const fn = (t as { function?: { name?: string; description?: string; parameters?: { required?: string[] } } }).function;
        return `- ${fn?.name}: ${fn?.description ?? ''} (required: ${(fn?.parameters?.required ?? []).join(', ') || 'none'})`;
      })
      .join('\n');

    const fallbackMessages = options.messages.map((m) => {
      if (m.role === 'tool') {
        return {
          role: 'user' as const,
          content: `Tool execution result (${m.tool_call_id ?? 'tool'}): ${typeof m.content === 'string' ? m.content : JSON.stringify(m.content)}`,
        };
      }
      if (m.role === 'assistant' && m.tool_calls?.length) {
        return {
          role: 'assistant' as const,
          content: `${typeof m.content === 'string' ? m.content : ''} [Called tools: ${m.tool_calls.map((c) => c.function.name).join(', ')}]`.trim(),
        };
      }
      return {
        role: m.role as 'system' | 'user' | 'assistant',
        content: typeof m.content === 'string' ? m.content : Array.isArray(m.content) ? m.content.filter((p) => p.type === 'text').map((p) => (p as { text: string }).text).join('\n') : '',
      };
    });

    fallbackMessages.unshift({
      role: 'system',
      content: `This model does not support native function calling. To invoke a real browser tool, emit ONE marker exactly like:\n[[VISION_TOOL_CALL:{"name":"browser_navigate","arguments":{"url":"https://example.com"}}]]\nAvailable browser tools:\n${compactCatalog}\nOnly emit a tool marker when real browser access is needed. Otherwise answer normally.`,
    });

    const envRes = await fetch(`${cfg.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: cfg.headers,
      signal: controller.signal,
      body: JSON.stringify({
        model: options.model,
        messages: fallbackMessages,
        temperature: options.temperature ?? 0.25,
        max_tokens: options.maxTokens ?? 1800,
        stream: false,
      }),
    });

    if (!envRes.ok) {
      const envErr = await envRes.text().catch(() => '');
      const err = new Error(`${adapter.label} returned HTTP ${envRes.status}: ${envErr.slice(0, 260) || envRes.statusText}`);
      (err as Error & { statusCode?: number }).statusCode = envRes.status || 502;
      throw err;
    }

    const envJson = (await envRes.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
    };
    const rawContent = envJson.choices?.[0]?.message?.content ?? '';
    const parsed = parseJsonEnvelope(rawContent);
    return {
      content: parsed.content,
      toolCalls: parsed.toolCalls,
      toolStrategy: 'json_envelope',
      provider: options.provider,
      model: options.model,
      usage: envJson.usage
        ? {
            promptTokens: envJson.usage.prompt_tokens,
            completionTokens: envJson.usage.completion_tokens,
            totalTokens: envJson.usage.total_tokens,
          }
        : undefined,
      latencyMs: Date.now() - start,
      note: 'Model does not expose native function calling; using structured JSON tool-envelope orchestration on the same selected model.',
    };
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', onAbort);
  }
}
