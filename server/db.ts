import { Pool } from 'pg';
import { getDecryptedSecret } from './secrets';
import type {
  AIUsageEntry,
  BookmarkItem,
  ChatMessage,
  Conversation,
  HistoryItem,
  MemoryRecord,
} from '../src/types/vision';

let activePool: Pool | null = null;
let activeConnStringHash: string | null = null;

function hashString(str: string): string {
  // Simple non-cryptographic cache key in memory only
  let h = 5381;
  for (let i = 0; i < str.length; i++) {
    h = (h * 33) ^ str.charCodeAt(i);
  }
  return String(h >>> 0) + ':' + str.length;
}

export function getNeonPool(): Pool | null {
  const connString = getDecryptedSecret('neon');
  if (!connString) return null;

  const h = hashString(connString);
  if (activePool && activeConnStringHash === h) {
    return activePool;
  }

  if (activePool) {
    activePool.end().catch(() => undefined);
    activePool = null;
  }

  const requiresNoSsl = /[?&]sslmode=disable\b/i.test(connString);
  try {
    activePool = new Pool({
      connectionString: connString,
      ssl: requiresNoSsl ? false : { rejectUnauthorized: true },
      max: 5,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    });
    activeConnStringHash = h;
    return activePool;
  } catch (err) {
    console.warn('[AI Studio] Database not connected — falling back to local mode:', err instanceof Error ? err.message : err);
    activePool = null;
    activeConnStringHash = null;
    return null;
  }
}

export function resetNeonPool(): void {
  if (activePool) {
    activePool.end().catch(() => undefined);
    activePool = null;
    activeConnStringHash = null;
  }
}

export async function testNeonConnection(): Promise<{
  ok: boolean;
  database?: string;
  version?: string;
  error?: string;
}> {
  const pool = getNeonPool();
  if (!pool) {
    return {
      ok: false,
      error: 'Neon PostgreSQL connection string is not configured.',
    };
  }
  try {
    const res = await pool.query<{ version: string; current_database: string }>(
      'SELECT version(), current_database()',
    );
    const row = res.rows[0];
    return {
      ok: true,
      database: row?.current_database ?? 'postgres',
      version: row?.version?.split(' ').slice(0, 2).join(' ') ?? 'PostgreSQL',
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to connect to Neon PostgreSQL.';
    return { ok: false, error: msg.slice(0, 240) };
  }
}

export async function runNeonMigrations(): Promise<{ ok: boolean; error?: string }> {
  const pool = getNeonPool();
  if (!pool) {
    return { ok: false, error: 'Neon PostgreSQL connection string is not configured.' };
  }
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS conversations (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        pinned BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
        role TEXT NOT NULL,
        content TEXT NOT NULL,
        provider TEXT,
        model TEXT,
        user_emotion TEXT,
        vision_emotion TEXT,
        page_context_url TEXT,
        usage_json JSONB,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id, created_at);
      CREATE TABLE IF NOT EXISTS memories (
        id TEXT PRIMARY KEY,
        category TEXT NOT NULL,
        content TEXT NOT NULL,
        source TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS bookmarks (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        url TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS browser_history (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        url TEXT NOT NULL,
        visited_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS preferences (
        key TEXT PRIMARY KEY,
        value_json JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      ALTER TABLE conversations ADD COLUMN IF NOT EXISTS selected_provider TEXT;
      ALTER TABLE conversations ADD COLUMN IF NOT EXISTS selected_model TEXT;
      ALTER TABLE conversations ADD COLUMN IF NOT EXISTS selected_model_name TEXT;
      CREATE TABLE IF NOT EXISTS ai_usage (
        id TEXT PRIMARY KEY,
        timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        provider TEXT NOT NULL,
        model_id TEXT NOT NULL,
        model_name TEXT,
        prompt_tokens INTEGER,
        completion_tokens INTEGER,
        total_tokens INTEGER,
        estimated_cost_usd DOUBLE PRECISION,
        latency_ms INTEGER,
        status TEXT NOT NULL,
        fallback_used BOOLEAN NOT NULL DEFAULT FALSE,
        conversation_id TEXT,
        error_code TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_ai_usage_timestamp ON ai_usage(timestamp DESC);
    `);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message.slice(0, 240) : 'Migration failed.',
    };
  }
}

export async function loadAllConversationsFromDb(): Promise<Conversation[] | null> {
  const pool = getNeonPool();
  if (!pool) return null;
  await runNeonMigrations();

  const convRes = await pool.query<{
    id: string;
    title: string;
    pinned: boolean;
    selected_provider: string | null;
    selected_model: string | null;
    selected_model_name: string | null;
    created_at: Date;
    updated_at: Date;
  }>(
    'SELECT id, title, pinned, selected_provider, selected_model, selected_model_name, created_at, updated_at FROM conversations ORDER BY updated_at DESC LIMIT 200',
  );

  const msgRes = await pool.query<{
    id: string;
    conversation_id: string;
    role: string;
    content: string;
    provider: string | null;
    model: string | null;
    user_emotion: string | null;
    vision_emotion: string | null;
    page_context_url: string | null;
    usage_json: ChatMessage['usage'] | null;
    created_at: Date;
  }>(
    'SELECT id, conversation_id, role, content, provider, model, user_emotion, vision_emotion, page_context_url, usage_json, created_at FROM messages ORDER BY created_at ASC',
  );

  const byConv = new Map<string, ChatMessage[]>();
  for (const row of msgRes.rows) {
    const arr = byConv.get(row.conversation_id) ?? [];
    arr.push({
      id: row.id,
      role: (row.role === 'user' || row.role === 'system' ? row.role : 'assistant') as ChatMessage['role'],
      content: row.content,
      createdAt: new Date(row.created_at).toISOString(),
      provider: row.provider as ChatMessage['provider'],
      model: row.model ?? undefined,
      userEmotion: (row.user_emotion ?? undefined) as ChatMessage['userEmotion'],
      visionEmotion: (row.vision_emotion ?? undefined) as ChatMessage['visionEmotion'],
      pageContextUrl: row.page_context_url ?? undefined,
      usage: row.usage_json ?? undefined,
    });
    byConv.set(row.conversation_id, arr);
  }

  return convRes.rows.map((c) => ({
    id: c.id,
    title: c.title,
    pinned: c.pinned,
    provider: (c.selected_provider ?? undefined) as Conversation['provider'],
    model: c.selected_model ?? undefined,
    modelName: c.selected_model_name ?? undefined,
    createdAt: new Date(c.created_at).toISOString(),
    updatedAt: new Date(c.updated_at).toISOString(),
    messages: byConv.get(c.id) ?? [],
  }));
}

export async function upsertConversationInDb(conv: Conversation): Promise<void> {
  const pool = getNeonPool();
  if (!pool) throw new Error('Neon database is not configured.');
  await runNeonMigrations();

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `INSERT INTO conversations (id, title, pinned, selected_provider, selected_model, selected_model_name, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (id) DO UPDATE SET
         title = EXCLUDED.title,
         pinned = EXCLUDED.pinned,
         selected_provider = EXCLUDED.selected_provider,
         selected_model = EXCLUDED.selected_model,
         selected_model_name = EXCLUDED.selected_model_name,
         updated_at = EXCLUDED.updated_at`,
      [
        conv.id,
        conv.title,
        conv.pinned,
        conv.provider ?? null,
        conv.model ?? null,
        conv.modelName ?? null,
        conv.createdAt,
        conv.updatedAt,
      ],
    );

    for (const msg of conv.messages) {
      await client.query(
        `INSERT INTO messages (id, conversation_id, role, content, provider, model, user_emotion, vision_emotion, page_context_url, usage_json, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         ON CONFLICT (id) DO UPDATE SET content = EXCLUDED.content, provider = EXCLUDED.provider, model = EXCLUDED.model, usage_json = EXCLUDED.usage_json`,
        [
          msg.id,
          conv.id,
          msg.role,
          msg.content,
          msg.provider ?? null,
          msg.model ?? null,
          msg.userEmotion ?? null,
          msg.visionEmotion ?? null,
          msg.pageContextUrl ?? null,
          msg.usage ? JSON.stringify(msg.usage) : null,
          msg.createdAt,
        ],
      );
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function deleteConversationFromDb(id: string): Promise<void> {
  const pool = getNeonPool();
  if (!pool) throw new Error('Neon database is not configured.');
  await pool.query('DELETE FROM conversations WHERE id = $1', [id]);
}

export async function listMemoriesFromDb(): Promise<MemoryRecord[]> {
  const pool = getNeonPool();
  if (!pool) throw new Error('Neon database is not configured.');
  await runNeonMigrations();
  const res = await pool.query<{
    id: string;
    category: string;
    content: string;
    source: string | null;
    created_at: Date;
    updated_at: Date;
  }>('SELECT id, category, content, source, created_at, updated_at FROM memories ORDER BY updated_at DESC LIMIT 300');

  return res.rows.map((r) => ({
    id: r.id,
    category: r.category as MemoryRecord['category'],
    content: r.content,
    source: r.source ?? undefined,
    createdAt: new Date(r.created_at).toISOString(),
    updatedAt: new Date(r.updated_at).toISOString(),
  }));
}

export async function upsertMemoryInDb(memory: MemoryRecord): Promise<void> {
  const pool = getNeonPool();
  if (!pool) throw new Error('Neon database is not configured.');
  await runNeonMigrations();
  await pool.query(
    `INSERT INTO memories (id, category, content, source, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (id) DO UPDATE SET category = EXCLUDED.category, content = EXCLUDED.content, source = EXCLUDED.source, updated_at = EXCLUDED.updated_at`,
    [
      memory.id,
      memory.category,
      memory.content,
      memory.source ?? null,
      memory.createdAt,
      memory.updatedAt,
    ],
  );
}

export async function deleteMemoryFromDb(id: string): Promise<void> {
  const pool = getNeonPool();
  if (!pool) throw new Error('Neon database is not configured.');
  await pool.query('DELETE FROM memories WHERE id = $1', [id]);
}

export async function exportDatabaseSnapshot(): Promise<{
  exportedAt: string;
  conversations: Conversation[];
  memories: MemoryRecord[];
  bookmarks: BookmarkItem[];
  history: HistoryItem[];
}> {
  const pool = getNeonPool();
  if (!pool) throw new Error('Neon database is not configured.');
  await runNeonMigrations();

  const [conversations, memories, bmRes, histRes] = await Promise.all([
    loadAllConversationsFromDb(),
    listMemoriesFromDb(),
    pool.query<{ id: string; title: string; url: string; created_at: Date }>(
      'SELECT id, title, url, created_at FROM bookmarks ORDER BY created_at DESC',
    ),
    pool.query<{ id: string; title: string; url: string; visited_at: Date }>(
      'SELECT id, title, url, visited_at FROM browser_history ORDER BY visited_at DESC LIMIT 500',
    ),
  ]);

  return {
    exportedAt: new Date().toISOString(),
    conversations: conversations ?? [],
    memories,
    bookmarks: bmRes.rows.map((b) => ({
      id: b.id,
      title: b.title,
      url: b.url,
      createdAt: new Date(b.created_at).toISOString(),
    })),
    history: histRes.rows.map((h) => ({
      id: h.id,
      title: h.title,
      url: h.url,
      visitedAt: new Date(h.visited_at).toISOString(),
    })),
  };
}

export async function getPreferenceFromDb<T = unknown>(key: string): Promise<T | null> {
  const pool = getNeonPool();
  if (!pool) return null;
  await runNeonMigrations();
  const res = await pool.query<{ value_json: T }>(
    'SELECT value_json FROM preferences WHERE key = $1 LIMIT 1',
    [key],
  );
  return res.rows[0]?.value_json ?? null;
}

export async function setPreferenceInDb(key: string, value: unknown): Promise<void> {
  const pool = getNeonPool();
  if (!pool) throw new Error('Neon database is not configured.');
  await runNeonMigrations();
  await pool.query(
    `INSERT INTO preferences (key, value_json, updated_at)
     VALUES ($1, $2::jsonb, NOW())
     ON CONFLICT (key) DO UPDATE SET value_json = EXCLUDED.value_json, updated_at = NOW()`,
    [key, JSON.stringify(value)],
  );
}

export async function recordUsageInDb(entry: AIUsageEntry): Promise<void> {
  const pool = getNeonPool();
  if (!pool) throw new Error('Neon database is not configured.');
  await runNeonMigrations();
  await pool.query(
    `INSERT INTO ai_usage (
       id, timestamp, provider, model_id, model_name, prompt_tokens, completion_tokens,
       total_tokens, estimated_cost_usd, latency_ms, status, fallback_used, conversation_id, error_code
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
     ON CONFLICT (id) DO NOTHING`,
    [
      entry.id,
      entry.timestamp,
      entry.provider,
      entry.modelId,
      entry.modelName ?? null,
      entry.promptTokens ?? null,
      entry.completionTokens ?? null,
      entry.totalTokens ?? null,
      entry.estimatedCostUsd ?? null,
      entry.latencyMs ?? null,
      entry.status,
      Boolean(entry.fallbackUsed),
      entry.conversationId ?? null,
      entry.errorCode ?? null,
    ],
  );
}

export async function listUsageFromDb(limit = 500): Promise<AIUsageEntry[] | null> {
  const pool = getNeonPool();
  if (!pool) return null;
  await runNeonMigrations();
  const safeLimit = Math.min(Math.max(1, Math.floor(limit)), 1000);
  const res = await pool.query<{
    id: string;
    timestamp: Date;
    provider: string;
    model_id: string;
    model_name: string | null;
    prompt_tokens: number | null;
    completion_tokens: number | null;
    total_tokens: number | null;
    estimated_cost_usd: number | null;
    latency_ms: number | null;
    status: string;
    fallback_used: boolean;
    conversation_id: string | null;
    error_code: string | null;
  }>(
    `SELECT id, timestamp, provider, model_id, model_name, prompt_tokens, completion_tokens,
            total_tokens, estimated_cost_usd, latency_ms, status, fallback_used, conversation_id, error_code
     FROM ai_usage ORDER BY timestamp DESC LIMIT $1`,
    [safeLimit],
  );
  return res.rows.map((r) => ({
    id: r.id,
    timestamp: new Date(r.timestamp).toISOString(),
    provider: r.provider === 'nvidia' ? 'nvidia' : 'openrouter',
    modelId: r.model_id,
    modelName: r.model_name ?? undefined,
    promptTokens: r.prompt_tokens ?? undefined,
    completionTokens: r.completion_tokens ?? undefined,
    totalTokens: r.total_tokens ?? undefined,
    estimatedCostUsd: r.estimated_cost_usd ?? undefined,
    latencyMs: r.latency_ms ?? undefined,
    status: (r.status === 'error' || r.status === 'cancelled' ? r.status : 'ok') as AIUsageEntry['status'],
    fallbackUsed: r.fallback_used,
    conversationId: r.conversation_id ?? undefined,
    errorCode: r.error_code ?? undefined,
  }));
}

export async function clearUsageInDb(): Promise<void> {
  const pool = getNeonPool();
  if (!pool) throw new Error('Neon database is not configured.');
  await runNeonMigrations();
  await pool.query('DELETE FROM ai_usage');
}
