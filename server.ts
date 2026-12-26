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
  deleteConversationFromDb,
  deleteMemoryFromDb,
  exportDatabaseSnapshot,
  listMemoriesFromDb,
  loadAllConversationsFromDb,
  resetNeonPool,
  runNeonMigrations,
  testNeonConnection,
  upsertConversationInDb,
  upsertMemoryInDb,
} from './server/db';
import {
  listProviderModels,
  streamChatCompletion,
  testAIProviderConnection,
} from './server/ai';
import {
  listElevenLabsVoices,
  synthesizeElevenLabsSpeech,
  testElevenLabsConnection,
} from './server/elevenlabs';
import { fetchAndExtractPage, searchWebDuckDuckGo } from './server/browser';
import type { EmotionId, SecretProviderId } from './src/types/vision';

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

const SecretProviderSchema = z.enum(['nvidia', 'openrouter', 'elevenlabs', 'neon']);
const AIProviderSchema = z.enum(['nvidia', 'openrouter']);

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
  } else if (provider === 'elevenlabs') {
    const r = await testElevenLabsConnection();
    result = { ok: r.ok, error: r.error, detail: { voiceCount: r.voiceCount } };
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

// AI provider routes (NVIDIA + OpenRouter)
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

const ChatRequestSchema = z.object({
  provider: AIProviderSchema,
  fallbackProvider: AIProviderSchema.nullable().optional(),
  model: z.string().min(1).max(200),
  nvidiaBaseUrl: z.string().max(400).optional(),
  temperature: z.number().min(0).max(2).optional(),
  messages: z
    .array(
      z.object({
        role: z.enum(['system', 'user', 'assistant']),
        content: z.string().max(30_000),
      }),
    )
    .min(1)
    .max(60),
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
      fallbackProvider: parsed.data.fallbackProvider ?? null,
      model: parsed.data.model,
      nvidiaBaseUrl: parsed.data.nvidiaBaseUrl,
      temperature: parsed.data.temperature,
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

// ElevenLabs voice routes
app.get('/api/voice/voices', async (_req, res) => {
  try {
    const result = await listElevenLabsVoices();
    res.json(result);
  } catch (err) {
    res.status(502).json({
      voices: [],
      error: err instanceof Error ? err.message.slice(0, 200) : 'Unable to fetch voices.',
    });
  }
});

const SpeakSchema = z.object({
  text: z.string().min(1).max(2500),
  voiceId: z.string().min(1).max(120),
  modelId: z.string().min(1).max(120).optional(),
  stability: z.number().min(0).max(1).optional(),
  similarityBoost: z.number().min(0).max(1).optional(),
  style: z.number().min(0).max(1).optional(),
  speed: z.number().min(0.7).max(1.2).optional(),
  outputFormat: z.string().max(60).optional(),
  emotion: z.string().max(40).optional(),
});

app.post('/api/voice/speak', async (req, res) => {
  const parsed = SpeakSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid voice synthesis request.' });
    return;
  }
  try {
    const out = await synthesizeElevenLabsSpeech({
      text: parsed.data.text,
      voiceId: parsed.data.voiceId,
      modelId: parsed.data.modelId ?? 'eleven_multilingual_v2',
      stability: parsed.data.stability ?? 0.62,
      similarityBoost: parsed.data.similarityBoost ?? 0.78,
      style: parsed.data.style ?? 0.25,
      speed: parsed.data.speed ?? 0.98,
      outputFormat: parsed.data.outputFormat ?? 'mp3_44100_128',
      emotion: parsed.data.emotion as EmotionId | undefined,
    });
    if (!out.ok) {
      res.status(out.status).json({ error: out.error });
      return;
    }
    res.setHeader('Content-Type', out.contentType);
    res.setHeader('Cache-Control', 'no-store');
    res.send(out.audioBuffer);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message.slice(0, 200) : 'Voice synthesis failed.',
    });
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

app.get('/api/browser/search', async (req, res) => {
  const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!query || query.length > 400) {
    res.status(400).json({ error: 'Search query is required.' });
    return;
  }
  try {
    const results = await searchWebDuckDuckGo(query);
    res.json({ query, results });
  } catch (err) {
    res.status(502).json({
      query,
      results: [],
      error: err instanceof Error ? err.message.slice(0, 200) : 'Live search failed.',
    });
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
