import { openSqliteDatabase, type SqliteDb } from "./sqlite";
import path from "path";
import { getDataDir } from "./config";

export type ProviderApiType = "chat_completions" | "responses";

export type ProviderRow = {
  id: string;
  name: string;
  prefix: string;
  type: "openai" | "anthropic" | "custom";
  api_type: ProviderApiType;
  base_url: string;
  api_keys_json: string;
  models_json: string;
  enabled: number;
  last_status: string;
  last_checked_at: string | null;
  rr_index: number;
  created_at: string;
};

export type ThinkingLevel = "default" | "off" | "minimal" | "low" | "medium" | "high" | "max";

export type ComboTarget = {
  providerId: string;
  model: string;
  thinking?: ThinkingLevel;
};

export type ComboStrategy = "fallback" | "round_robin" | "fastest";

export type ComboRow = {
  id: string;
  name: string;
  strategy: ComboStrategy;
  targets_json: string;
  enabled: number;
  created_at: string;
};

export type ApiKeyRow = {
  id: string;
  name: string;
  key_value: string;
  token_limit: number;
  tokens_used: number;
  enabled: number;
  expires_at: string | null;
  rpm_limit: number;
  allowed_models_json: string;
  created_at: string;
  updated_at: string;
};

export type ModelPricingRow = {
  model: string;
  input_per_1m: number;
  output_per_1m: number;
  updated_at: string;
};

export type WebhookSetting = {
  enabled: boolean;
  discordUrl: string;
  telegramBotToken: string;
  telegramChatId: string;
  notifyLowQuota: boolean;
  notifyProviderDown: boolean;
};

export type UsageLogRow = {
  id: number;
  api_key_id: string | null;
  provider_id: string | null;
  model: string;
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  cached: number;
  latency_ms: number;
  status_code: number;
  client_ip: string;
  created_at: string;
};

export type BlacklistRow = {
  ip: string;
  reason: string;
  created_at: string;
};

export type PromptInjectionSetting = {
  enabled: boolean;
  content: string;
};

export type TokenCacheSetting = {
  enabled: boolean;
  ttlMinutes: number;
};

export type MediaAdapterPool = {
  enabled: boolean;
  roundRobin: boolean;
  models: string[];
};

export type MediaAdaptersSetting = {
  vision: MediaAdapterPool;
  audio: MediaAdapterPool;
};

const globalDb = globalThis as typeof globalThis & {
  __relayOneDb?: SqliteDb;
};

export function getDbPath(): string {
  return path.join(getDataDir(), "relayone.sqlite");
}

function initSchema(db: SqliteDb): void {
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");

  db.exec(`
    CREATE TABLE IF NOT EXISTS providers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('openai', 'anthropic', 'custom')),
      base_url TEXT NOT NULL,
      api_keys_json TEXT NOT NULL DEFAULT '[]',
      models_json TEXT NOT NULL DEFAULT '[]',
      enabled INTEGER NOT NULL DEFAULT 1,
      last_status TEXT NOT NULL DEFAULT 'unchecked',
      last_checked_at TEXT,
      rr_index INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS combos (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      targets_json TEXT NOT NULL DEFAULT '[]',
      enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS api_keys (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      key_value TEXT NOT NULL UNIQUE,
      token_limit INTEGER NOT NULL DEFAULT 1000,
      tokens_used INTEGER NOT NULL DEFAULT 0,
      enabled INTEGER NOT NULL DEFAULT 1,
      expires_at TEXT,
      rpm_limit INTEGER NOT NULL DEFAULT 0,
      allowed_models_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS model_pricing (
      model TEXT PRIMARY KEY,
      input_per_1m REAL NOT NULL DEFAULT 0,
      output_per_1m REAL NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS usage_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      api_key_id TEXT,
      provider_id TEXT,
      model TEXT NOT NULL,
      prompt_tokens INTEGER NOT NULL DEFAULT 0,
      completion_tokens INTEGER NOT NULL DEFAULT 0,
      total_tokens INTEGER NOT NULL DEFAULT 0,
      cached INTEGER NOT NULL DEFAULT 0,
      latency_ms INTEGER NOT NULL DEFAULT 0,
      status_code INTEGER NOT NULL DEFAULT 200,
      client_ip TEXT NOT NULL DEFAULT '127.0.0.1',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS token_cache (
      cache_key TEXT PRIMARY KEY,
      model TEXT NOT NULL,
      response_json TEXT NOT NULL,
      prompt_tokens INTEGER NOT NULL DEFAULT 0,
      completion_tokens INTEGER NOT NULL DEFAULT 0,
      hit_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ip_blacklist (
      ip TEXT PRIMARY KEY,
      reason TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_usage_created ON usage_logs(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_usage_model ON usage_logs(model);
    CREATE INDEX IF NOT EXISTS idx_usage_key ON usage_logs(api_key_id);
  `);

  const insertSetting = db.prepare(
    "INSERT OR IGNORE INTO settings (key, value_json) VALUES (?, ?)"
  );
  insertSetting.run(
    "prompt_injection",
    JSON.stringify({ enabled: false, content: "" } satisfies PromptInjectionSetting)
  );
  const keyCols = (db.prepare("PRAGMA table_info(api_keys)").all() as Array<{ name: string }>).map(
    (c) => c.name
  );
  if (!keyCols.includes("expires_at")) {
    db.exec("ALTER TABLE api_keys ADD COLUMN expires_at TEXT");
  }
  if (!keyCols.includes("rpm_limit")) {
    db.exec("ALTER TABLE api_keys ADD COLUMN rpm_limit INTEGER NOT NULL DEFAULT 0");
  }
  if (!keyCols.includes("allowed_models_json")) {
    db.exec("ALTER TABLE api_keys ADD COLUMN allowed_models_json TEXT NOT NULL DEFAULT '[]'");
  }

  const logCols = (db.prepare("PRAGMA table_info(usage_logs)").all() as Array<{ name: string }>).map(
    (c) => c.name
  );
  if (!logCols.includes("saved_tokens")) {
    db.exec("ALTER TABLE usage_logs ADD COLUMN saved_tokens INTEGER NOT NULL DEFAULT 0");
  }
  if (!logCols.includes("request_payload")) {
    db.exec("ALTER TABLE usage_logs ADD COLUMN request_payload TEXT");
  }
  if (!logCols.includes("response_payload")) {
    db.exec("ALTER TABLE usage_logs ADD COLUMN response_payload TEXT");
  }
  if (!logCols.includes("fallback_trace")) {
    db.exec("ALTER TABLE usage_logs ADD COLUMN fallback_trace TEXT");
  }

  const provCols = (db.prepare("PRAGMA table_info(providers)").all() as Array<{ name: string }>).map(
    (c) => c.name
  );
  if (!provCols.includes("prefix")) {
    db.exec("ALTER TABLE providers ADD COLUMN prefix TEXT NOT NULL DEFAULT ''");
  }
  if (!provCols.includes("api_type")) {
    db.exec("ALTER TABLE providers ADD COLUMN api_type TEXT NOT NULL DEFAULT 'chat_completions'");
  }

  const comboCols = (db.prepare("PRAGMA table_info(combos)").all() as Array<{ name: string }>).map(
    (c) => c.name
  );
  if (!comboCols.includes("strategy")) {
    db.exec("ALTER TABLE combos ADD COLUMN strategy TEXT NOT NULL DEFAULT 'fallback'");
  }
  insertSetting.run(
    "token_saver",
    JSON.stringify({ compressToolOutputs: true, efficiencyMode: "off" })
  );
  insertSetting.run(
    "debug_logging",
    JSON.stringify({ enabled: false })
  );
  insertSetting.run(
    "media_adapters",
    JSON.stringify({
      vision: { enabled: false, roundRobin: false, models: [] },
      audio: { enabled: false, roundRobin: false, models: [] }
    } satisfies MediaAdaptersSetting)
  );

  insertSetting.run(
    "token_cache",
    JSON.stringify({ enabled: true, ttlMinutes: 1440 } satisfies TokenCacheSetting)
  );
  insertSetting.run(
    "webhook_notifications",
    JSON.stringify({
      enabled: false,
      discordUrl: "",
      telegramBotToken: "",
      telegramChatId: "",
      notifyLowQuota: true,
      notifyProviderDown: true
    } satisfies WebhookSetting)
  );

  const pricingCount = db.prepare("SELECT COUNT(*) as c FROM model_pricing").get() as { c: number };
  if (pricingCount.c === 0) {
    const nowP = new Date().toISOString();
    const seedPrice = db.prepare(
      "INSERT OR IGNORE INTO model_pricing (model, input_per_1m, output_per_1m, updated_at) VALUES (?, ?, ?, ?)"
    );
    const defaultPrices: Array<[string, number, number]> = [
      ["gpt-4o", 2.5, 10.0],
      ["gpt-4o-mini", 0.15, 0.6],
      ["gpt-4.1", 2.0, 8.0],
      ["o3-mini", 1.1, 4.4],
      ["claude-3-7-sonnet-latest", 3.0, 15.0],
      ["claude-3-5-sonnet-latest", 3.0, 15.0],
      ["claude-3-5-haiku-latest", 0.8, 4.0],
      ["deepseek-chat", 0.27, 1.1],
      ["deepseek-reasoner", 0.55, 2.19],
      ["gemini-2.5-pro", 1.25, 10.0],
      ["gemini-2.5-flash", 0.15, 0.6],
      ["grok-3", 3.0, 15.0],
      ["grok-3-mini", 0.3, 0.5]
    ];
    for (const [m, inp, outp] of defaultPrices) {
      seedPrice.run(m, inp, outp, nowP);
    }
  }

  const providerCount = db.prepare("SELECT COUNT(*) as c FROM providers").get() as { c: number };
  if (providerCount.c === 0) {
    const now = new Date().toISOString();
    const seedProvider = db.prepare(
      `INSERT INTO providers (id, name, prefix, type, api_type, base_url, api_keys_json, models_json, enabled, last_status, created_at)
       VALUES (?, ?, ?, ?, 'chat_completions', ?, ?, ?, ?, ?, ?)`
    );
    const defaults: Array<[string, string, string, "openai" | "anthropic" | "custom", string, string[]]> = [
      ["prv_openai_default", "OpenAI", "oa", "openai", "https://api.openai.com/v1", ["gpt-4o", "gpt-4o-mini", "gpt-4.1", "o3-mini"]],
      ["prv_anthropic_default", "Anthropic (Claude)", "an", "anthropic", "https://api.anthropic.com", ["claude-3-7-sonnet-latest", "claude-3-5-sonnet-latest", "claude-3-5-haiku-latest"]],
      ["prv_openrouter_default", "OpenRouter", "or", "custom", "https://openrouter.ai/api/v1", ["openai/gpt-4o", "anthropic/claude-3.7-sonnet", "deepseek/deepseek-chat-v3-0324", "google/gemini-2.5-pro"]],
      ["prv_gemini_default", "Google Gemini", "gm", "custom", "https://generativelanguage.googleapis.com/v1beta/openai", ["gemini-2.5-pro", "gemini-2.5-flash"]],
      ["prv_deepseek_default", "DeepSeek", "ds", "custom", "https://api.deepseek.com/v1", ["deepseek-chat", "deepseek-reasoner"]],
      ["prv_groq_default", "Groq", "gq", "custom", "https://api.groq.com/openai/v1", ["llama-3.3-70b-versatile", "qwen-qwq-32b"]],
      ["prv_mistral_default", "Mistral AI", "ms", "custom", "https://api.mistral.ai/v1", ["mistral-large-latest", "codestral-latest"]],
      ["prv_xai_default", "xAI (Grok)", "xa", "custom", "https://api.x.ai/v1", ["grok-3", "grok-3-mini"]]
    ];
    for (const [id, name, prefix, type, url, models] of defaults) {
      seedProvider.run(id, name, prefix, type, url, JSON.stringify([]), JSON.stringify(models), 0, "unchecked", now);
    }
  }
}

export function getDb(): SqliteDb {
  if (!globalDb.__relayOneDb) {
    const db = openSqliteDatabase(getDbPath());
    initSchema(db);
    globalDb.__relayOneDb = db;
  }
  return globalDb.__relayOneDb;
}

export function getSetting<T>(key: string, fallback: T): T {
  const db = getDb();
  const row = db.prepare("SELECT value_json FROM settings WHERE key = ?").get(key) as
    | { value_json: string }
    | undefined;
  if (!row) return fallback;
  try {
    return JSON.parse(row.value_json) as T;
  } catch {
    return fallback;
  }
}

export function setSetting<T>(key: string, value: T): void {
  const db = getDb();
  db.prepare(
    "INSERT INTO settings (key, value_json) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json"
  ).run(key, JSON.stringify(value));
}
