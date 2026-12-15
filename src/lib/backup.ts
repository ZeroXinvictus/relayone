import { getDb } from "./db";
import { validateUpstreamUrl } from "./security";

export type BackupSnapshot = {
  version: number;
  exportedAt: string;
  providers: Record<string, unknown>[];
  combos: Record<string, unknown>[];
  api_keys: Record<string, unknown>[];
  ip_blacklist: Record<string, unknown>[];
  settings: Record<string, unknown>[];
  model_pricing?: Record<string, unknown>[];
  usage_logs: Record<string, unknown>[];
};

export function createBackupSnapshot(): BackupSnapshot {
  const db = getDb();
  return {
    version: 2,
    exportedAt: new Date().toISOString(),
    providers: db.prepare("SELECT * FROM providers").all() as Record<string, unknown>[],
    combos: db.prepare("SELECT * FROM combos").all() as Record<string, unknown>[],
    api_keys: db.prepare("SELECT * FROM api_keys").all() as Record<string, unknown>[],
    ip_blacklist: db.prepare("SELECT * FROM ip_blacklist").all() as Record<string, unknown>[],
    settings: db.prepare("SELECT * FROM settings").all() as Record<string, unknown>[],
    model_pricing: db.prepare("SELECT * FROM model_pricing").all() as Record<string, unknown>[],
    usage_logs: db.prepare("SELECT * FROM usage_logs ORDER BY id DESC LIMIT 5000").all() as Record<
      string,
      unknown
    >[]
  };
}

export function restoreBackupSnapshot(payload: unknown): { ok: boolean; error?: string } {
  if (!payload || typeof payload !== "object") {
    return { ok: false, error: "Invalid backup payload" };
  }
  const snap = payload as Partial<BackupSnapshot>;
  if (
    !Array.isArray(snap.providers) ||
    !Array.isArray(snap.combos) ||
    !Array.isArray(snap.api_keys) ||
    !Array.isArray(snap.ip_blacklist) ||
    !Array.isArray(snap.settings)
  ) {
    return { ok: false, error: "Backup file is missing required tables" };
  }

  for (const row of snap.providers) {
    const check = validateUpstreamUrl(String(row.base_url || ""));
    if (!check.ok) {
      return { ok: false, error: `Invalid provider base_url in backup: ${check.error || "blocked URL"}` };
    }
  }

  const db = getDb();
  const tx = db.transaction(() => {
    db.prepare("DELETE FROM providers").run();
    db.prepare("DELETE FROM combos").run();
    db.prepare("DELETE FROM api_keys").run();
    db.prepare("DELETE FROM ip_blacklist").run();
    db.prepare("DELETE FROM settings").run();
    db.prepare("DELETE FROM usage_logs").run();
    db.prepare("DELETE FROM token_cache").run();
    if (Array.isArray(snap.model_pricing)) {
      db.prepare("DELETE FROM model_pricing").run();
    }

    const insProv = db.prepare(
      `INSERT INTO providers (id, name, type, base_url, api_keys_json, models_json, enabled, last_status, last_checked_at, rr_index, created_at)
       VALUES (@id, @name, @type, @base_url, @api_keys_json, @models_json, @enabled, @last_status, @last_checked_at, @rr_index, @created_at)`
    );
    for (const row of snap.providers!) {
      const check = validateUpstreamUrl(String(row.base_url || ""));
      insProv.run({
        id: String(row.id),
        name: String(row.name),
        type: String(row.type),
        base_url: check.normalized || String(row.base_url),
        api_keys_json: String(row.api_keys_json || "[]"),
        models_json: String(row.models_json || "[]"),
        enabled: Number(row.enabled ? 1 : 0),
        last_status: String(row.last_status || "unchecked"),
        last_checked_at: row.last_checked_at ? String(row.last_checked_at) : null,
        rr_index: Number(row.rr_index || 0),
        created_at: String(row.created_at || new Date().toISOString())
      });
    }

    const insCombo = db.prepare(
      `INSERT INTO combos (id, name, targets_json, enabled, created_at)
       VALUES (@id, @name, @targets_json, @enabled, @created_at)`
    );
    for (const row of snap.combos!) {
      insCombo.run({
        id: String(row.id),
        name: String(row.name),
        targets_json: String(row.targets_json || "[]"),
        enabled: Number(row.enabled ? 1 : 0),
        created_at: String(row.created_at || new Date().toISOString())
      });
    }

    const insKey = db.prepare(
      `INSERT INTO api_keys (id, name, key_value, token_limit, tokens_used, enabled, expires_at, rpm_limit, allowed_models_json, created_at, updated_at)
       VALUES (@id, @name, @key_value, @token_limit, @tokens_used, @enabled, @expires_at, @rpm_limit, @allowed_models_json, @created_at, @updated_at)`
    );
    for (const row of snap.api_keys!) {
      insKey.run({
        id: String(row.id),
        name: String(row.name),
        key_value: String(row.key_value),
        token_limit: Number(row.token_limit || 0),
        tokens_used: Number(row.tokens_used || 0),
        enabled: Number(row.enabled ? 1 : 0),
        expires_at: row.expires_at ? String(row.expires_at) : null,
        rpm_limit: Number(row.rpm_limit || 0),
        allowed_models_json: String(row.allowed_models_json || "[]"),
        created_at: String(row.created_at || new Date().toISOString()),
        updated_at: String(row.updated_at || new Date().toISOString())
      });
    }

    const insIp = db.prepare(
      `INSERT INTO ip_blacklist (ip, reason, created_at) VALUES (@ip, @reason, @created_at)`
    );
    for (const row of snap.ip_blacklist!) {
      insIp.run({
        ip: String(row.ip),
        reason: String(row.reason || ""),
        created_at: String(row.created_at || new Date().toISOString())
      });
    }

    const insSetting = db.prepare(
      `INSERT INTO settings (key, value_json) VALUES (@key, @value_json)`
    );
    for (const row of snap.settings!) {
      insSetting.run({
        key: String(row.key),
        value_json: String(row.value_json || "{}")
      });
    }

    if (Array.isArray(snap.model_pricing)) {
      const insPrice = db.prepare(
        `INSERT OR REPLACE INTO model_pricing (model, input_per_1m, output_per_1m)
         VALUES (@model, @input_per_1m, @output_per_1m)`
      );
      for (const row of snap.model_pricing) {
        insPrice.run({
          model: String(row.model),
          input_per_1m: Number(row.input_per_1m || 0),
          output_per_1m: Number(row.output_per_1m || 0)
        });
      }
    }

    if (Array.isArray(snap.usage_logs)) {
      const insLog = db.prepare(
        `INSERT INTO usage_logs (api_key_id, provider_id, model, prompt_tokens, completion_tokens, total_tokens, cached, latency_ms, status_code, client_ip, created_at, saved_tokens, request_payload, response_payload, fallback_trace)
         VALUES (@api_key_id, @provider_id, @model, @prompt_tokens, @completion_tokens, @total_tokens, @cached, @latency_ms, @status_code, @client_ip, @created_at, @saved_tokens, @request_payload, @response_payload, @fallback_trace)`
      );
      for (const row of snap.usage_logs) {
        insLog.run({
          api_key_id: row.api_key_id ? String(row.api_key_id) : null,
          provider_id: row.provider_id ? String(row.provider_id) : null,
          model: String(row.model || "unknown"),
          prompt_tokens: Number(row.prompt_tokens || 0),
          completion_tokens: Number(row.completion_tokens || 0),
          total_tokens: Number(row.total_tokens || 0),
          cached: Number(row.cached ? 1 : 0),
          latency_ms: Number(row.latency_ms || 0),
          status_code: Number(row.status_code || 200),
          client_ip: String(row.client_ip || "127.0.0.1"),
          created_at: String(row.created_at || new Date().toISOString()),
          saved_tokens: Number(row.saved_tokens || 0),
          request_payload: row.request_payload ? String(row.request_payload) : null,
          response_payload: row.response_payload ? String(row.response_payload) : null,
          fallback_trace: row.fallback_trace ? String(row.fallback_trace) : null
        });
      }
    }
  });

  try {
    tx();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Restore failed" };
  }
}
