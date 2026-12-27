import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import {
  listAllSecretMetadata,
  recordSecretTestResult,
  removeSecret,
  saveSecret,
} from './server/secrets';
import {
  clearUsageInDb,
  deleteConversationFromDb,
  deleteMemoryFromDb,
  exportDatabaseSnapshot,
  getPreferenceFromDb,
  listMemoriesFromDb,
  listUsageFromDb,
  loadAllConversationsFromDb,
  recordUsageInDb,
  resetNeonPool,
  runNeonMigrations,
  setPreferenceInDb,
  testNeonConnection,
  upsertConversationInDb,
  upsertMemoryInDb,
} from './server/db';
import {
  listProviderModels,
  runChatCompletionWithTools,
  streamChatCompletion,
  testAIProviderConnection,
} from './server/ai';
import { fetchProviderCatalog } from './server/modelCatalog';
import {
  fetchAndExtractPage,
  getSearchSuggestions,
  searchWebMulti,
  testBraveSearchConnection,
  testSerperConnection,
} from './server/browser';
import {
  askAboutPage,
  runAISearch,
  runDeepResearch,
} from './server/searchIntelligence';
import {
  clearKokoroBridgeConfig,
  getKokoroBridgeConfig,
  getKokoroStatus,
  getLocalSttStatus,
  listKokoroVoices,
  streamKokoroSpeech,
  transcribeWithLocalStt,
  triggerKokoroSetup,
  unloadKokoroModel,
  updateKokoroBridgeConfig,
} from './server/kokoro';
import {
  getElevenLabsStatus,
  listElevenLabsVoices,
  streamElevenLabsSpeech,
  testElevenLabsConnection,
} from './server/elevenlabs';
import { generateVisualExplanationPlan } from './server/visualPlanner';
import { executeServerTool } from './server/tools';
import type { SearchVertical, SecretProviderId } from './src/types/vision';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '2mb' }));

// Security headers (no X-Frame-Options so AI Studio iframe preview works cleanly)
app.use((_, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const SecretProviderSchema = z.enum([
  'nvidia',
  'openrouter',
  'neon',
  'serper',
  'brave_search',
  'elevenlabs',
]);
const AIProviderSchema = z.enum(['nvidia', 'openrouter']);
const SearchVerticalSchema = z.enum(['all', 'images', 'news', 'videos', 'maps']);

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'VISION' });
});

// Unified Secret Manager routes
app.get('/api/secrets', (_req, res) => {
  res.json({ secrets: listAllSecretMetadata() });
});

app.put('/api/secrets/:provider', (req, res) => {
  const providerParsed = SecretProviderSchema.safeParse(req.params.provider);
  const bodyParsed = z.object({ value: z.string().min(1).max(2048) }).safeParse(req.body);
  if (!providerParsed.success || !bodyParsed.success) {
    res.status(400).json({ error: 'Invalid provider or empty credential value.' });
    return;
  }
  try {
    const provider = providerParsed.data as SecretProviderId;
    const meta = saveSecret(provider, bodyParsed.data.value);
    if (provider === 'neon') resetNeonPool();
    res.json({ secret: meta });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to save secret.' });
  }
});

app.delete('/api/secrets/:provider', (req, res) => {
  const providerParsed = SecretProviderSchema.safeParse(req.params.provider);
  if (!providerParsed.success) {
    res.status(400).json({ error: 'Invalid provider.' });
    return;
  }
  const provider = providerParsed.data as SecretProviderId;
  const meta = removeSecret(provider);
  if (provider === 'neon') resetNeonPool();
  res.json({ secret: meta });
});

app.post('/api/secrets/:provider/test', async (req, res) => {
  const providerParsed = SecretProviderSchema.safeParse(req.params.provider);
  if (!providerParsed.success) {
    res.status(400).json({ error: 'Invalid provider.' });
    return;
  }
  const provider = providerParsed.data as SecretProviderId;
  const nvidiaBaseUrl =
    typeof req.body?.nvidiaBaseUrl === 'string' ? req.body.nvidiaBaseUrl : undefined;

  let result: { ok: boolean; error?: string; detail?: Record<string, unknown> };
  if (provider === 'nvidia' || provider === 'openrouter') {
    const r = await testAIProviderConnection(provider, nvidiaBaseUrl);
    result = { ok: r.ok, error: r.error, detail: { modelCount: r.modelCount } };
  } else if (provider === 'serper') {
    const r = await testSerperConnection();
    result = { ok: r.ok, error: r.error, detail: { resultCount: r.resultCount } };
  } else if (provider === 'brave_search') {
    const r = await testBraveSearchConnection();
    result = { ok: r.ok, error: r.error, detail: { resultCount: r.resultCount } };
  } else if (provider === 'elevenlabs') {
    const r = await testElevenLabsConnection();
    result = {
      ok: r.ok,
      error: r.error,
      detail: { tier: r.tier, charactersRemaining: r.charactersRemaining },
    };
  } else {
    const r = await testNeonConnection();
    result = { ok: r.ok, error: r.error, detail: { database: r.database, version: r.version } };
  }

  const secret = recordSecretTestResult(provider, result.ok, result.error ?? null);
  res.json({
    ok: result.ok,
    error: result.error ?? null,
    detail: result.detail ?? {},
    secret,
  });
});

// Local Kokoro-82M Voice routes (no cloud APIs, no API keys, no quotas)
app.get('/api/voice/status', async (_req, res) => {
  res.json(await getKokoroStatus());
});

app.get('/api/voice/voices', async (_req, res) => {
  res.json(await listKokoroVoices());
});

app.get('/api/voice/config', (_req, res) => {
  res.json(getKokoroBridgeConfig());
});

const VoiceConfigSchema = z.object({
  serviceUrl: z.string().min(1).max(300),
  authToken: z.string().max(300).optional(),
});

app.post('/api/voice/config', async (req, res) => {
  const parsed = VoiceConfigSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid companion bridge configuration.' });
    return;
  }
  const result = updateKokoroBridgeConfig(parsed.data);
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  const status = await getKokoroStatus();
  res.json({ config: result.config, status });
});

app.delete('/api/voice/config', async (_req, res) => {
  const config = clearKokoroBridgeConfig();
  const status = await getKokoroStatus();
  res.json({ config, status });
});

const VoiceSetupSchema = z.object({
  langCode: z.enum(['a', 'b', 'h']).optional(),
  voice: z.string().max(64).optional(),
});

app.post('/api/voice/setup', async (req, res) => {
  const parsed = VoiceSetupSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid Kokoro setup request.' });
    return;
  }
  const status = await triggerKokoroSetup(parsed.data);
  res.json(status);
});

app.post('/api/voice/unload', async (_req, res) => {
  const status = await unloadKokoroModel();
  res.json(status);
});

const VoiceSpeakSchema = z.object({
  text: z.string().min(1).max(2500),
  voice: z.string().max(64).optional(),
  speed: z.number().min(0.65).max(1.35).optional(),
  langCode: z.enum(['a', 'b', 'h']).optional(),
});

app.post('/api/voice/speak', async (req, res) => {
  const parsed = VoiceSpeakSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid local speech synthesis request.' });
    return;
  }
  await streamKokoroSpeech({
    ...parsed.data,
    res,
  });
});

app.post('/api/voice/preview', async (req, res) => {
  const parsed = VoiceSpeakSchema.safeParse({
    ...req.body,
    text:
      typeof req.body?.text === 'string' && req.body.text.trim()
        ? req.body.text.trim().slice(0, 400)
        : 'I am VISION, speaking locally through Kokoro.',
  });
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid voice preview request.' });
    return;
  }
  await streamKokoroSpeech({
    ...parsed.data,
    res,
  });
});

// ElevenLabs Cloud TTS routes (real REST API via server-side encrypted secret)
app.get('/api/voice/elevenlabs/status', async (_req, res) => {
  res.json(await getElevenLabsStatus());
});

app.get('/api/voice/elevenlabs/voices', async (_req, res) => {
  res.json(await listElevenLabsVoices());
});

const ElevenLabsSpeakSchema = z.object({
  text: z.string().min(1).max(2500),
  voiceId: z.string().max(64).optional(),
  modelId: z.string().max(64).optional(),
  speed: z.number().min(0.7).max(1.2).optional(),
  stability: z.number().min(0).max(1).optional(),
  similarityBoost: z.number().min(0).max(1).optional(),
  style: z.number().min(0).max(1).optional(),
});

app.post('/api/voice/elevenlabs/speak', async (req, res) => {
  const parsed = ElevenLabsSpeakSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid ElevenLabs synthesis request.' });
    return;
  }
  await streamElevenLabsSpeech({
    ...parsed.data,
    res,
  });
});

app.post('/api/voice/elevenlabs/preview', async (req, res) => {
  const parsed = ElevenLabsSpeakSchema.safeParse({
    ...req.body,
    text:
      typeof req.body?.text === 'string' && req.body.text.trim()
        ? req.body.text.trim().slice(0, 400)
        : 'I am VISION, speaking through ElevenLabs.',
  });
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid ElevenLabs preview request.' });
    return;
  }
  await streamElevenLabsSpeech({
    ...parsed.data,
    res,
  });
});

// AI-Powered Visual Explanation Plan endpoint (schema-validated JSON only, zero JS execution)
const VisualPlanRequestSchema = z.object({
  topic: z.string().min(2).max(400),
  provider: AIProviderSchema,
  model: z.string().min(1).max(200),
  nvidiaBaseUrl: z.string().max(400).optional(),
  educationalLevel: z.enum(['beginner', 'intermediate', 'advanced']).optional(),
});

app.post('/api/visual/plan', async (req, res) => {
  const parsed = VisualPlanRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid visual explanation plan request.' });
    return;
  }
  const ac = new AbortController();
  const onClose = () => {
    if (!res.writableEnded) ac.abort();
  };
  res.on('close', onClose);
  try {
    const result = await generateVisualExplanationPlan({
      ...parsed.data,
      signal: ac.signal,
    });
    if (!result.ok) {
      res.status(422).json({ ok: false, error: result.error });
      return;
    }
    res.json({ ok: true, plan: result.plan });
  } finally {
    res.off('close', onClose);
  }
});

app.get('/api/voice/stt/status', async (_req, res) => {
  const stt = await getLocalSttStatus();
  res.json(stt);
});

app.post('/api/voice/stt/transcribe', async (req, res) => {
  const { audioBase64, language } = (req.body ?? {}) as {
    audioBase64?: string;
    language?: string;
  };
  if (typeof audioBase64 !== 'string' || audioBase64.length < 16 || audioBase64.length > 6_000_000) {
    res.status(400).json({ error: 'Valid base64 audio payload is required.' });
    return;
  }
  const result = await transcribeWithLocalStt({ audioBase64, language });
  if (!result.ok) {
    res.status(result.status >= 400 && result.status < 600 ? result.status : 503).json({
      error: result.error,
    });
    return;
  }
  res.json(result);
});

// Safe typed PC/Browser tool execution endpoint (zero arbitrary shell execution)
const ToolExecuteSchema = z.object({
  name: z.string().min(1).max(80),
  arguments: z.record(z.string(), z.unknown()).default({}),
  confirmed: z.boolean().optional(),
});

app.post('/api/tools/execute', (req, res) => {
  const parsed = ToolExecuteSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid tool request payload.' });
    return;
  }
  const result = executeServerTool(parsed.data);
  res.json({ record: result });
});

// AI provider catalogue, test, preferences, usage & chat routes (NVIDIA + OpenRouter)
app.get('/api/ai/catalog/:provider', async (req, res) => {
  const parsed = AIProviderSchema.safeParse(req.params.provider);
  if (!parsed.success) {
    res.status(400).json({ error: 'Unsupported AI provider.' });
    return;
  }
  const baseUrl = typeof req.query.baseUrl === 'string' ? req.query.baseUrl : undefined;
  const refresh = req.query.refresh === '1' || req.query.refresh === 'true';
  try {
    const catalog = await fetchProviderCatalog(parsed.data, { nvidiaBaseUrl: baseUrl, refresh });
    res.json(catalog);
  } catch (err) {
    res.status(502).json({
      provider: parsed.data,
      models: [],
      fetchedAt: new Date().toISOString(),
      totalCount: 0,
      source: 'api',
      configured: false,
      error: err instanceof Error ? err.message.slice(0, 220) : 'Failed to load model catalogue.',
    });
  }
});

app.post('/api/ai/providers/:provider/test', async (req, res) => {
  const parsed = AIProviderSchema.safeParse(req.params.provider);
  if (!parsed.success) {
    res.status(400).json({ error: 'Unsupported AI provider.' });
    return;
  }
  const nvidiaBaseUrl =
    typeof req.body?.nvidiaBaseUrl === 'string' ? req.body.nvidiaBaseUrl : undefined;
  const r = await testAIProviderConnection(parsed.data, nvidiaBaseUrl);
  const secret = recordSecretTestResult(parsed.data, r.ok, r.error ?? null);
  res.json({
    ok: r.ok,
    error: r.error ?? null,
    detail: { modelCount: r.modelCount },
    secret,
  });
});

app.get('/api/ai/preferences', async (_req, res) => {
  try {
    const prefs = await getPreferenceFromDb('ai_control_centre');
    if (prefs === null) {
      res.status(503).json({ error: 'No stored preferences in Neon PostgreSQL.' });
      return;
    }
    res.json({ preferences: prefs });
  } catch (err) {
    res.status(503).json({ error: err instanceof Error ? err.message.slice(0, 200) : 'Database unavailable.' });
  }
});

app.put('/api/ai/preferences', async (req, res) => {
  if (!req.body || typeof req.body !== 'object') {
    res.status(400).json({ error: 'Invalid preferences payload.' });
    return;
  }
  try {
    await setPreferenceInDb('ai_control_centre', req.body);
    res.json({ ok: true });
  } catch (err) {
    res.status(503).json({ error: err instanceof Error ? err.message.slice(0, 200) : 'Database unavailable.' });
  }
});

const UsageEntrySchema = z.object({
  id: z.string().min(1).max(120),
  timestamp: z.string().min(1).max(60),
  provider: AIProviderSchema,
  modelId: z.string().min(1).max(200),
  modelName: z.string().max(240).optional(),
  promptTokens: z.number().int().min(0).optional(),
  completionTokens: z.number().int().min(0).optional(),
  totalTokens: z.number().int().min(0).optional(),
  estimatedCostUsd: z.number().min(0).optional(),
  latencyMs: z.number().int().min(0).optional(),
  status: z.enum(['ok', 'error', 'cancelled']),
  fallbackUsed: z.boolean().optional(),
  conversationId: z.string().max(120).optional(),
  errorCode: z.string().max(80).optional(),
});

app.get('/api/ai/usage', async (req, res) => {
  const limit = Number(req.query.limit) || 500;
  try {
    const entries = await listUsageFromDb(limit);
    if (entries === null) {
      res.status(503).json({ error: 'Neon PostgreSQL is not configured.' });
      return;
    }
    res.json({ entries });
  } catch (err) {
    res.status(503).json({ error: err instanceof Error ? err.message.slice(0, 200) : 'Database unavailable.' });
  }
});

app.post('/api/ai/usage', async (req, res) => {
  const parsed = UsageEntrySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid usage entry payload.' });
    return;
  }
  try {
    await recordUsageInDb(parsed.data);
    res.json({ ok: true });
  } catch (err) {
    res.status(503).json({ error: err instanceof Error ? err.message.slice(0, 200) : 'Database unavailable.' });
  }
});

app.delete('/api/ai/usage', async (_req, res) => {
  try {
    await clearUsageInDb();
    res.json({ ok: true });
  } catch (err) {
    res.status(503).json({ error: err instanceof Error ? err.message.slice(0, 200) : 'Database unavailable.' });
  }
});

app.get('/api/ai/models/:provider', async (req, res) => {
  const parsed = AIProviderSchema.safeParse(req.params.provider);
  if (!parsed.success) {
    res.status(400).json({ error: 'Unsupported AI provider.' });
    return;
  }
  const baseUrl = typeof req.query.baseUrl === 'string' ? req.query.baseUrl : undefined;
  const result = await listProviderModels(parsed.data, baseUrl);
  res.json(result);
});

const FallbackTargetSchema = z.object({
  provider: AIProviderSchema,
  modelId: z.string().min(1).max(200),
  modelName: z.string().max(240),
});

const ChatRequestSchema = z.object({
  provider: AIProviderSchema,
  model: z.string().min(1).max(200),
  modelName: z.string().max(240).optional(),
  nvidiaBaseUrl: z.string().max(400).optional(),
  temperature: z.number().min(0).max(2).optional(),
  params: z
    .object({
      temperature: z.number().min(0).max(2).optional(),
      maxTokens: z.number().int().min(1).max(128_000).optional(),
      topP: z.number().min(0).max(1).optional(),
      reasoningEffort: z.enum(['low', 'medium', 'high']).optional(),
      stream: z.boolean().default(true),
    })
    .optional(),
  fallbackConfig: z
    .object({
      enabled: z.boolean(),
      first: FallbackTargetSchema.nullable(),
      second: FallbackTargetSchema.nullable(),
      onUnavailable: z.boolean(),
      onRateLimit: z.boolean(),
      onServerError: z.boolean(),
    })
    .nullable()
    .optional(),
  messages: z
    .array(
      z.object({
        role: z.enum(['system', 'user', 'assistant']),
        content: z.string().max(30_000),
      }),
    )
    .min(1)
    .max(80),
});

app.post('/api/ai/chat', async (req, res) => {
  const parsed = ChatRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid chat request payload.' });
    return;
  }
  try {
    await streamChatCompletion({
      provider: parsed.data.provider,
      model: parsed.data.model,
      modelName: parsed.data.modelName,
      nvidiaBaseUrl: parsed.data.nvidiaBaseUrl,
      temperature: parsed.data.temperature,
      params: parsed.data.params,
      fallbackConfig: parsed.data.fallbackConfig ?? null,
      messages: parsed.data.messages,
      res,
    });
  } catch (err) {
    if (!res.headersSent) {
      res.status(502).json({
        error: err instanceof Error ? err.message.slice(0, 240) : 'AI request failed.',
      });
    } else {
      res.end();
    }
  }
});

// Neon PostgreSQL persistence routes
app.get('/api/db/status', async (_req, res) => {
  const status = await testNeonConnection();
  res.json(status);
});

app.post('/api/db/migrate', async (_req, res) => {
  const result = await runNeonMigrations();
  res.status(result.ok ? 200 : 400).json(result);
});

app.get('/api/db/conversations', async (_req, res) => {
  try {
    const list = await loadAllConversationsFromDb();
    if (list === null) {
      res.status(503).json({ error: 'Neon PostgreSQL is not configured.' });
      return;
    }
    res.json({ conversations: list });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Database read failed.' });
  }
});

app.put('/api/db/conversations', async (req, res) => {
  if (!req.body?.id || !req.body?.title) {
    res.status(400).json({ error: 'Invalid conversation payload.' });
    return;
  }
  try {
    await upsertConversationInDb(req.body);
    res.json({ ok: true });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Database write failed.' });
  }
});

app.delete('/api/db/conversations/:id', async (req, res) => {
  try {
    await deleteConversationFromDb(req.params.id);
    res.json({ ok: true });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Database delete failed.' });
  }
});

app.get('/api/db/memories', async (_req, res) => {
  try {
    const memories = await listMemoriesFromDb();
    res.json({ memories });
  } catch (err) {
    res.status(503).json({ error: err instanceof Error ? err.message : 'Database unavailable.' });
  }
});

app.put('/api/db/memories', async (req, res) => {
  if (!req.body?.id || !req.body?.content) {
    res.status(400).json({ error: 'Invalid memory payload.' });
    return;
  }
  try {
    await upsertMemoryInDb(req.body);
    res.json({ ok: true });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Database write failed.' });
  }
});

app.delete('/api/db/memories/:id', async (req, res) => {
  try {
    await deleteMemoryFromDb(req.params.id);
    res.json({ ok: true });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Database delete failed.' });
  }
});

app.get('/api/db/export', async (_req, res) => {
  try {
    const data = await exportDatabaseSnapshot();
    res.json(data);
  } catch (err) {
    res.status(503).json({ error: err instanceof Error ? err.message : 'Export failed.' });
  }
});

// Integrated Browser proxy & live web search routes
app.post('/api/browser/fetch', async (req, res) => {
  const parsed = z.object({ url: z.string().min(1).max(2048) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'A valid URL is required.' });
    return;
  }
  try {
    const page = await fetchAndExtractPage(parsed.data.url);
    res.json(page);
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message.slice(0, 240) : 'Unable to fetch webpage.',
    });
  }
});

app.post('/api/browser/inspect', async (req, res) => {
  const parsed = z.object({ url: z.string().min(1).max(2048) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'A valid URL is required.' });
    return;
  }
  try {
    const page = await fetchAndExtractPage(parsed.data.url);
    res.json({
      url: page.finalUrl,
      title: page.title,
      description: page.description,
      textContent: page.textContent,
      headings: page.headings,
      links: page.links.map((l, i) => ({ ref: `l${i + 1}`, text: l.text, url: l.url })),
      buttons: page.buttons,
      formFields: page.formFields,
      iframeBlocked: page.iframeBlocked,
      status: page.status,
      favicon: page.favicon,
    });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message.slice(0, 240) : 'Unable to inspect webpage.',
    });
  }
});

const BrowserAgentMessageSchema = z.object({
  role: z.enum(['system', 'user', 'assistant', 'tool']),
  content: z
    .union([
      z.string().max(40_000),
      z.null(),
      z.array(
        z.union([
          z.object({ type: z.literal('text'), text: z.string().max(20_000) }),
          z.object({
            type: z.literal('image_url'),
            image_url: z.object({ url: z.string().max(2_000_000) }),
          }),
        ]),
      ),
    ])
    .optional(),
  tool_call_id: z.string().max(120).optional(),
  tool_calls: z
    .array(
      z.object({
        id: z.string().max(120),
        type: z.literal('function'),
        function: z.object({ name: z.string().max(120), arguments: z.string().max(8000) }),
      }),
    )
    .optional(),
});

app.post('/api/ai/browser-agent', async (req, res) => {
  const parsed = z
    .object({
      provider: AIProviderSchema,
      model: z.string().min(1).max(200),
      nvidiaBaseUrl: z.string().max(400).optional(),
      messages: z.array(BrowserAgentMessageSchema).min(1).max(60),
      tools: z.array(z.record(z.string(), z.unknown())).max(30),
      temperature: z.number().min(0).max(2).optional(),
      maxTokens: z.number().int().min(64).max(8000).optional(),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid browser-agent request payload.' });
    return;
  }

  const ac = new AbortController();
  const onClose = () => {
    if (!res.writableEnded) ac.abort();
  };
  res.on('close', onClose);

  try {
    const out = await runChatCompletionWithTools({
      provider: parsed.data.provider,
      model: parsed.data.model,
      nvidiaBaseUrl: parsed.data.nvidiaBaseUrl,
      messages: parsed.data.messages.map((m) => ({
        role: m.role,
        content: m.content ?? '',
        tool_call_id: m.tool_call_id,
        tool_calls: m.tool_calls,
      })),
      tools: parsed.data.tools,
      temperature: parsed.data.temperature,
      maxTokens: parsed.data.maxTokens,
      signal: ac.signal,
    });
    res.json(out);
  } catch (err) {
    const status = (err as Error & { statusCode?: number }).statusCode || 502;
    if (!res.headersSent) {
      res.status(status).json({
        error: err instanceof Error ? err.message.slice(0, 260) : 'Browser agent request failed.',
      });
    }
  } finally {
    res.off('close', onClose);
  }
});

app.get('/api/browser/search', async (req, res) => {
  const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const verticalParsed = SearchVerticalSchema.safeParse(req.query.vertical ?? 'all');
  const vertical: SearchVertical = verticalParsed.success ? verticalParsed.data : 'all';

  if (!query || query.length > 400) {
    res.status(400).json({ error: 'Search query is required.' });
    return;
  }
  try {
    const payload = await searchWebMulti(query, vertical);
    res.json(payload);
  } catch (err) {
    res.status(502).json({
      query,
      vertical,
      results: [],
      error: err instanceof Error ? err.message.slice(0, 200) : 'Live search failed.',
    });
  }
});

app.get('/api/browser/suggest', async (req, res) => {
  const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!query || query.length < 2 || query.length > 160) {
    res.json({ query, suggestions: [] });
    return;
  }
  const suggestions = await getSearchSuggestions(query);
  res.json({ query, suggestions });
});

const AISearchSchema = z.object({
  query: z.string().min(1).max(400),
  vertical: SearchVerticalSchema.optional(),
  followUpInstruction: z.string().max(600).optional(),
  priorContext: z.string().max(3000).optional(),
  provider: AIProviderSchema,
  fallbackProvider: AIProviderSchema.nullable().optional(),
  model: z.string().min(1).max(200),
  nvidiaBaseUrl: z.string().max(400).optional(),
  language: z.string().max(20).optional(),
});

app.post('/api/ai/search', async (req, res) => {
  const parsed = AISearchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid AI search request.' });
    return;
  }
  const ac = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) ac.abort();
  });
  try {
    const result = await runAISearch({
      ...parsed.data,
      fallbackProvider: parsed.data.fallbackProvider ?? null,
      signal: ac.signal,
    });
    res.json(result);
  } catch (err) {
    const status = (err as Error & { statusCode?: number }).statusCode || 502;
    res.status(status).json({
      error: err instanceof Error ? err.message.slice(0, 260) : 'AI search failed.',
    });
  }
});

const PageAskSchema = z.object({
  action: z.enum([
    'summarize',
    'simplify',
    'facts',
    'arguments',
    'statistics',
    'compare',
    'credibility',
    'paragraph',
    'custom',
  ]),
  question: z.string().max(1000).optional(),
  selectedParagraph: z.string().max(4000).optional(),
  pageUrl: z.string().min(1).max(2048),
  pageTitle: z.string().max(400).optional(),
  pageText: z.string().max(20_000).optional(),
  compareContext: z.string().max(6000).optional(),
  provider: AIProviderSchema,
  fallbackProvider: AIProviderSchema.nullable().optional(),
  model: z.string().min(1).max(200),
  nvidiaBaseUrl: z.string().max(400).optional(),
  language: z.string().max(20).optional(),
});

app.post('/api/ai/page-ask', async (req, res) => {
  const parsed = PageAskSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid page analysis request.' });
    return;
  }
  const ac = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) ac.abort();
  });
  try {
    const result = await askAboutPage({
      ...parsed.data,
      fallbackProvider: parsed.data.fallbackProvider ?? null,
      signal: ac.signal,
    });
    res.json(result);
  } catch (err) {
    const status = (err as Error & { statusCode?: number }).statusCode || 502;
    res.status(status).json({
      error: err instanceof Error ? err.message.slice(0, 260) : 'Unable to analyze this page.',
    });
  }
});

const DeepResearchSchema = z.object({
  objective: z.string().min(3).max(600),
  priorContext: z.string().max(2000).optional(),
  provider: AIProviderSchema,
  fallbackProvider: AIProviderSchema.nullable().optional(),
  model: z.string().min(1).max(200),
  nvidiaBaseUrl: z.string().max(400).optional(),
  language: z.string().max(20).optional(),
});

app.post('/api/ai/research', async (req, res) => {
  const parsed = DeepResearchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a clear research objective.' });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const ac = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) ac.abort();
  });

  const sendEvent = (payload: Record<string, unknown>) => {
    if (res.writableEnded || ac.signal.aborted) return;
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  try {
    await runDeepResearch({
      ...parsed.data,
      fallbackProvider: parsed.data.fallbackProvider ?? null,
      signal: ac.signal,
      onEvent: sendEvent,
    });
    sendEvent({ type: 'done' });
    if (!res.writableEnded) res.end();
  } catch (err) {
    if (ac.signal.aborted) {
      if (!res.writableEnded) res.end();
      return;
    }
    sendEvent({
      type: 'error',
      error: err instanceof Error ? err.message.slice(0, 260) : 'Deep research failed.',
    });
    if (!res.writableEnded) res.end();
  }
});

// Mount Vite in dev, serve dist/ in production
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get(/^(?!\/api).*/, (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VISION server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start VISION server:', err);
  process.exit(1);
});
