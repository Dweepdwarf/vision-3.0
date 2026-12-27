import assert from 'node:assert/strict';
import test from 'node:test';
import {
  classifyHttpError,
  estimateCostUsd,
  filterSupportedParams,
  MODEL_CATEGORIES,
  normalizeOpenRouterModel,
  parsePerTokenPrice,
  shouldTriggerFallback,
} from './modelCatalog';

test('MODEL_CATEGORIES defines all 16 requested categories', () => {
  assert.equal(MODEL_CATEGORIES.length, 16);
  const ids = new Set(MODEL_CATEGORIES.map((c) => c.id));
  assert.equal(ids.size, 16);
  assert.ok(ids.has('general'));
  assert.ok(ids.has('reasoning'));
  assert.ok(ids.has('coding'));
  assert.ok(ids.has('free'));
  assert.ok(ids.has('vision'));
  assert.ok(ids.has('long_context'));
  assert.ok(ids.has('tool_calling'));
});

test('normalizeOpenRouterModel converts pricing, capabilities, and categories accurately', () => {
  const model = normalizeOpenRouterModel({
    id: 'openai/gpt-4o-mini',
    name: 'GPT-4o mini',
    context_length: 128000,
    top_provider: { max_completion_tokens: 16384 },
    pricing: { prompt: '0.00000015', completion: '0.0000006' },
    architecture: { input_modalities: ['text', 'image'], output_modalities: ['text'] },
    supported_parameters: ['temperature', 'top_p', 'max_tokens', 'tools', 'response_format'],
  });
  assert.ok(model);
  assert.equal(model.vendor, 'openai');
  assert.equal(model.pricing?.promptPerMillion, 0.15);
  assert.equal(model.pricing?.completionPerMillion, 0.6);
  assert.equal(model.pricing?.isFree, false);
  assert.equal(model.capabilities.vision, true);
  assert.equal(model.capabilities.toolCalling, true);
  assert.equal(model.capabilities.jsonMode, true);
  assert.ok(model.categories.includes('low_cost'));
  assert.ok(model.categories.includes('long_context'));
  assert.ok(model.categories.includes('fast'));
  assert.ok(model.categories.includes('vision'));
  assert.ok(model.categories.includes('tool_calling'));
});

test('strict free detection only marks exact zero-priced models free', () => {
  const freeModel = normalizeOpenRouterModel({
    id: 'meta-llama/llama-3.3-70b-instruct:free',
    name: 'Llama 3.3 70B (free)',
    pricing: { prompt: '0', completion: '0' },
  });
  assert.ok(freeModel);
  assert.equal(freeModel.pricing?.isFree, true);
  assert.ok(freeModel.categories.includes('free'));

  const missingPrice = normalizeOpenRouterModel({
    id: 'unknown/mystery-model',
    name: 'Mystery',
  });
  assert.ok(missingPrice);
  assert.equal(missingPrice.pricing, undefined);
  assert.equal(missingPrice.categories.includes('free'), false);
  assert.equal(parsePerTokenPrice(''), undefined);
});

test('filterSupportedParams omits unsupported parameters and caps maxTokens', () => {
  const reasoningOnly = normalizeOpenRouterModel({
    id: 'openai/o3-mini',
    name: 'o3-mini',
    top_provider: { max_completion_tokens: 4000 },
    supported_parameters: ['max_completion_tokens', 'reasoning'],
  });
  assert.ok(reasoningOnly);
  const filtered = filterSupportedParams(
    { temperature: 0.7, topP: 0.9, maxTokens: 9000, reasoningEffort: 'high', stream: true },
    reasoningOnly,
    'openrouter',
  );
  assert.equal('temperature' in filtered, false);
  assert.equal('top_p' in filtered, false);
  assert.equal(filtered.max_completion_tokens, 4000);
  assert.deepEqual(filtered.reasoning, { effort: 'high' });
});

test('estimateCostUsd computes exact USD or returns undefined when pricing/tokens missing', () => {
  assert.equal(estimateCostUsd(undefined, 1000, 500), undefined);
  assert.equal(
    estimateCostUsd({ promptPerMillion: 3, completionPerMillion: 15, isFree: false, currency: 'USD' }, undefined, undefined),
    undefined,
  );
  assert.equal(
    estimateCostUsd({ promptPerMillion: 0, completionPerMillion: 0, isFree: true, currency: 'USD' }, 1000, 500),
    0,
  );
  const cost = estimateCostUsd(
    { promptPerMillion: 3, completionPerMillion: 15, isFree: false, currency: 'USD' },
    1000,
    2000,
  );
  assert.equal(cost, 0.033);
});

test('classifyHttpError and shouldTriggerFallback enforce strict explicit policy', () => {
  assert.equal(classifyHttpError(401, 'Unauthorized'), 'INVALID_KEY');
  assert.equal(classifyHttpError(429, 'Rate limit exceeded'), 'RATE_LIMIT');
  assert.equal(classifyHttpError(404, 'Model not found'), 'MODEL_UNAVAILABLE');
  assert.equal(classifyHttpError(504, 'Gateway timeout'), 'TIMEOUT');
  assert.equal(classifyHttpError(500, 'Internal error'), 'SERVER_ERROR');

  const cfg = {
    enabled: false,
    first: { provider: 'nvidia' as const, modelId: 'meta/llama-3.3-70b-instruct', modelName: 'Llama' },
    second: null,
    onUnavailable: true,
    onRateLimit: true,
    onServerError: true,
  };
  assert.equal(shouldTriggerFallback(cfg, 'RATE_LIMIT'), false);

  const enabledCfg = { ...cfg, enabled: true };
  assert.equal(shouldTriggerFallback(enabledCfg, 'RATE_LIMIT'), true);
  assert.equal(shouldTriggerFallback(enabledCfg, 'INVALID_KEY'), false);
  assert.equal(shouldTriggerFallback(enabledCfg, 'CANCELLED'), false);
  assert.equal(shouldTriggerFallback({ ...enabledCfg, onRateLimit: false }, 'RATE_LIMIT'), false);
});

test('normalizeOpenRouterModel handles nvidia/nemotron-3.5-super-vl:free accurately', () => {
  const model = normalizeOpenRouterModel({
    id: 'nvidia/nemotron-3.5-super-vl:free',
    name: 'NVIDIA: Nemotron 3.5 Super VL (free)',
    context_length: 1_000_000,
    pricing: { prompt: '0', completion: '0' },
    architecture: { input_modalities: ['text', 'image', 'video'], output_modalities: ['text'] },
    supported_parameters: [
      'include_reasoning',
      'max_tokens',
      'reasoning',
      'response_format',
      'seed',
      'structured_outputs',
      'temperature',
      'tool_choice',
      'tools',
      'top_p',
    ],
  });
  assert.ok(model);
  assert.equal(model.id, 'nvidia/nemotron-3.5-super-vl:free');
  assert.equal(model.provider, 'openrouter');
  assert.equal(model.pricing?.isFree, true);
  assert.equal(model.capabilities.vision, true);
  assert.equal(model.capabilities.reasoning, true);
  assert.equal(model.capabilities.toolCalling, true);
  assert.equal(model.capabilities.jsonMode, true);
  assert.ok(model.categories.includes('free'));
  assert.ok(model.categories.includes('long_context'));
  assert.ok(model.categories.includes('open_weights'));
});
