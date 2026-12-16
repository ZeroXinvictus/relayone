import crypto from "crypto";
import { NextResponse } from "next/server";
import {
  getDb,
  getSetting,
  type ApiKeyRow,
  type ComboRow,
  type ComboTarget,
  type PromptInjectionSetting,
  type ProviderRow,
  type ThinkingLevel,
  type TokenCacheSetting
} from "./db";
import { isKeyCoolingDown, markKeyCooldown } from "./cooldown";
import { checkKeyRpmLimit, extractClientIp, validateUpstreamUrl } from "./security";
import { notifyWebhookAsync } from "./webhook";
import { emitGatewayEvent } from "./events";
import {
  applyTokenSaver,
  sanitizeDebugPayload,
  type DebugLoggingSetting,
  type TokenSaverSetting
} from "./compressor";
import {
  applyPromptInjection,
  buildAnthropicUpstreamPayload,
  buildOpenAIUpstreamPayload,
  createAnthropicSseStream,
  createOpenAISseStream,
  formatAsAnthropicJson,
  formatAsOpenAIJson,
  normalizeAnthropicUpstreamResponse,
  normalizeOpenAIUpstreamResponse,
  parseAnthropicRequest,
  parseOpenAIRequest,
  type NormalizedRequest,
  type NormalizedResponse
} from "./translator";

function extractGatewayKey(req: Request): string {
  const auth = req.headers.get("authorization");
  if (auth && auth.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  const xKey = req.headers.get("x-api-key");
  if (xKey) return xKey.trim();
  return "";
}

function resolveTargets(modelInput: string): Array<{ provider: ProviderRow; model: string; thinking?: ThinkingLevel }> {
  const db = getDb();
  const combo = db
    .prepare("SELECT * FROM combos WHERE name = ? AND enabled = 1")
    .get(modelInput) as ComboRow | undefined;

  if (combo) {
    const targets = JSON.parse(combo.targets_json || "[]") as ComboTarget[];
    const resolved: Array<{ provider: ProviderRow; model: string; thinking?: ThinkingLevel }> = [];
    for (const target of targets) {
      const provider = db
        .prepare("SELECT * FROM providers WHERE id = ? AND enabled = 1")
        .get(target.providerId) as ProviderRow | undefined;
      if (provider) {
        resolved.push({ provider, model: target.model, thinking: target.thinking });
      }
    }
    return resolved;
  }

  const allProviders = db
    .prepare("SELECT * FROM providers WHERE enabled = 1")
    .all() as ProviderRow[];

  const exactModelProviders = allProviders.filter((p) => {
    try {
      const models = JSON.parse(p.models_json || "[]") as string[];
      return models.includes(modelInput);
    } catch {
      return false;
    }
  });
  if (exactModelProviders.length > 0) {
    return exactModelProviders.map((provider) => ({ provider, model: modelInput }));
  }

  if (modelInput.includes("/")) {
    const slashIdx = modelInput.indexOf("/");
    const prefix = modelInput.slice(0, slashIdx).toLowerCase();
    const cleanModel = modelInput.slice(slashIdx + 1);
    const matched = allProviders.filter(
      (p) => p.name.toLowerCase() === prefix || p.id.toLowerCase() === prefix || p.type === prefix
    );
    if (matched.length > 0) {
      return matched.map((provider) => ({ provider, model: cleanModel }));
    }
  }

  if (modelInput.toLowerCase().startsWith("claude")) {
    const anth = allProviders.filter((p) => p.type === "anthropic");
    if (anth.length > 0) return anth.map((provider) => ({ provider, model: modelInput }));
  }

  return allProviders.map((provider) => ({ provider, model: modelInput }));
}

function buildCacheKey(format: "openai" | "anthropic", req: NormalizedRequest): string {
  const canonical = JSON.stringify({
    format,
    model: req.model,
    systemPrompt: req.systemPrompt,
    messages: req.messages,
    temperature: req.temperature ?? null,
    maxTokens: req.maxTokens ?? null
  });
  return crypto.createHash("sha256").update(canonical).digest("hex");
}

async function callSingleProviderKey(
  provider: ProviderRow,
  apiKey: string,
  targetModel: string,
  req: NormalizedRequest,
  thinking?: ThinkingLevel
): Promise<{ ok: true; data: NormalizedResponse } | { ok: false; status: number; message: string }> {
  const urlCheck = validateUpstreamUrl(provider.base_url);
  if (!urlCheck.ok || !urlCheck.normalized) {
    return { ok: false, status: 400, message: urlCheck.error || "Invalid upstream URL" };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);

  try {
    if (provider.type === "anthropic") {
      const endpoint = urlCheck.normalized.endsWith("/v1/messages")
        ? urlCheck.normalized
        : urlCheck.normalized.endsWith("/v1")
        ? `${urlCheck.normalized}/messages`
        : `${urlCheck.normalized}/v1/messages`;
      const payload = buildAnthropicUpstreamPayload(req, targetModel, thinking);
      const upstream = await fetch(endpoint, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01"
        },
        body: JSON.stringify(payload),
        redirect: "error",
        signal: controller.signal
      });
      if (!upstream.ok) {
        return { ok: false, status: upstream.status, message: `Anthropic upstream status ${upstream.status}` };
      }
      const json = (await upstream.json()) as Record<string, unknown>;
      return { ok: true, data: normalizeAnthropicUpstreamResponse(json, targetModel, req) };
    }

    const endpoint = urlCheck.normalized.endsWith("/chat/completions")
      ? urlCheck.normalized
      : `${urlCheck.normalized}/chat/completions`;
    const payload = buildOpenAIUpstreamPayload(req, targetModel, thinking);
    const upstream = await fetch(endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify(payload),
      redirect: "error",
        signal: controller.signal
    });
    if (!upstream.ok) {
      return { ok: false, status: upstream.status, message: `Provider upstream status ${upstream.status}` };
    }
    const json = (await upstream.json()) as Record<string, unknown>;
    return { ok: true, data: normalizeOpenAIUpstreamResponse(json, targetModel, req) };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Upstream request failed";
    return { ok: false, status: 502, message };
  } finally {
    clearTimeout(timeout);
  }
}

export async function handleGatewayRequest(
  req: Request,
  format: "openai" | "anthropic"
): Promise<Response> {
  const startedAt = Date.now();
  const db = getDb();
  const clientIp = extractClientIp(req);

  const blocked = db.prepare("SELECT ip, reason FROM ip_blacklist WHERE ip = ?").get(clientIp) as
    | { ip: string; reason: string }
    | undefined;
  if (blocked) {
    return NextResponse.json(
      {
        error: {
          code: "ip_blacklisted",
          message: blocked.reason || "Access denied: IP address is blacklisted"
        }
      },
      { status: 403 }
    );
  }

  const requireApiKey = getSetting<{ enabled: boolean }>("require_api_key", { enabled: true }).enabled;
  const keyValue = extractGatewayKey(req);
  let keyRow: ApiKeyRow | undefined;

  if (!keyValue) {
    if (requireApiKey) {
      return NextResponse.json(
        { error: { code: "missing_api_key", message: "API key required in Authorization or x-api-key header" } },
        { status: 401 }
      );
    }
    const nowIso = new Date().toISOString();
    keyRow = {
      id: "__local__",
      name: "Local Open",
      key_value: "",
      token_limit: 999999999,
      tokens_used: 0,
      enabled: 1,
      expires_at: null,
      rpm_limit: 0,
      allowed_models_json: "[]",
      created_at: nowIso,
      updated_at: nowIso
    };
  } else {
    keyRow = db
      .prepare("SELECT * FROM api_keys WHERE key_value = ?")
      .get(keyValue) as ApiKeyRow | undefined;
    if (!keyRow || keyRow.enabled !== 1) {
      return NextResponse.json(
        { error: { code: "invalid_api_key", message: "Invalid or disabled API key" } },
        { status: 401 }
      );
    }
  }

  if (keyRow.expires_at && Number.isFinite(Date.parse(keyRow.expires_at)) && Date.now() > Date.parse(keyRow.expires_at)) {
    return NextResponse.json(
      {
        error: {
          code: "api_key_expired",
          message: "API key has expired. Please contact admin to renew.",
          expires_at: keyRow.expires_at
        }
      },
      { status: 403 }
    );
  }

  const rpmCheck = checkKeyRpmLimit(keyRow.id, keyRow.rpm_limit || 0);
  if (!rpmCheck.allowed) {
    return NextResponse.json(
      {
        error: {
          code: "rate_limit_exceeded",
          message: `Rate limit exceeded (${keyRow.rpm_limit} RPM). Retry in ${rpmCheck.retryAfterSec}s.`,
          retry_after_sec: rpmCheck.retryAfterSec
        }
      },
      { status: 429, headers: { "retry-after": String(rpmCheck.retryAfterSec) } }
    );
  }

  if (keyRow.tokens_used >= keyRow.token_limit) {
    notifyWebhookAsync(
      "low_quota",
      `exhausted:${keyRow.id}`,
      "API Key Quota Exhausted",
      `Key "${keyRow.name}" reached ${keyRow.tokens_used}/${keyRow.token_limit} tokens.`
    );
    return NextResponse.json(
      {
        error: {
          code: "token_quota_exhausted",
          message: "API key token quota has been exhausted. Please contact admin to top up.",
          token_limit: keyRow.token_limit,
          tokens_used: keyRow.tokens_used,
          tokens_remaining: 0
        }
      },
      { status: 402 }
    );
  }

  let rawBody: Record<string, unknown>;
  try {
    rawBody = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: { code: "invalid_json", message: "Request body must be valid JSON" } },
      { status: 400 }
    );
  }

  let normalized = format === "openai" ? parseOpenAIRequest(rawBody) : parseAnthropicRequest(rawBody);
  if (!normalized.model || normalized.messages.length === 0) {
    return NextResponse.json(
      { error: { code: "invalid_request", message: "Fields 'model' and non-empty 'messages' are required" } },
      { status: 400 }
    );
  }

  let allowedModels: string[] = [];
  try {
    const parsed = JSON.parse(keyRow.allowed_models_json || "[]");
    if (Array.isArray(parsed)) {
      allowedModels = parsed.map((m) => String(m).trim()).filter(Boolean);
    }
  } catch {
    allowedModels = [];
  }
  if (allowedModels.length > 0 && !allowedModels.includes(normalized.model)) {
    return NextResponse.json(
      {
        error: {
          code: "model_not_allowed",
          message: `API key is not permitted to access model '${normalized.model}'.`,
          allowed_models: allowedModels
        }
      },
      { status: 403 }
    );
  }

  const promptSetting = getSetting<PromptInjectionSetting>("prompt_injection", {
    enabled: false,
    content: ""
  });
  if (promptSetting.enabled && promptSetting.content.trim()) {
    normalized = applyPromptInjection(normalized, promptSetting.content);
  }

  const tokenSaverSetting = getSetting<TokenSaverSetting>("token_saver", {
    compressToolOutputs: true,
    efficiencyMode: "off"
  });
  const saverResult = applyTokenSaver(normalized, tokenSaverSetting);
  normalized = saverResult.request;
  const savedTokens = saverResult.savedTokens;

  const debugSetting = getSetting<DebugLoggingSetting>("debug_logging", { enabled: false });
  const debugReqJson = debugSetting.enabled ? sanitizeDebugPayload(rawBody) : null;

  const cacheSetting = getSetting<TokenCacheSetting>("token_cache", {
    enabled: true,
    ttlMinutes: 1440
  });
  const cacheKey = buildCacheKey(format, normalized);

  if (cacheSetting.enabled) {
    const cachedRow = db
      .prepare("SELECT * FROM token_cache WHERE cache_key = ?")
      .get(cacheKey) as
      | {
          cache_key: string;
          response_json: string;
          prompt_tokens: number;
          completion_tokens: number;
          created_at: string;
        }
      | undefined;

    if (cachedRow) {
      const ageMinutes = (Date.now() - new Date(cachedRow.created_at).getTime()) / 60000;
      if (ageMinutes <= cacheSetting.ttlMinutes) {
        const cachedResp = JSON.parse(cachedRow.response_json) as NormalizedResponse;
        db.prepare("UPDATE token_cache SET hit_count = hit_count + 1 WHERE cache_key = ?").run(cacheKey);
        const cacheNow = new Date().toISOString();
        const cacheLatency = Date.now() - startedAt;
        const cacheInfo = db.prepare(
          `INSERT INTO usage_logs (api_key_id, provider_id, model, prompt_tokens, completion_tokens, total_tokens, cached, latency_ms, status_code, client_ip, created_at, saved_tokens, request_payload, response_payload, fallback_trace)
           VALUES (?, ?, ?, 0, 0, 0, 1, ?, 200, ?, ?, ?, ?, ?, ?)`
        ).run(
          keyRow.id,
          "cache",
          normalized.model,
          cacheLatency,
          clientIp,
          cacheNow,
          savedTokens,
          debugReqJson,
          debugSetting.enabled ? sanitizeDebugPayload(cachedResp) : null,
          JSON.stringify(["cache:HIT"])
        );
        emitGatewayEvent({
          type: "gateway_request",
          id: Number(cacheInfo.lastInsertRowid || 0),
          format,
          model: normalized.model,
          providerId: "cache",
          providerName: "Token Cache",
          apiKeyName: keyRow.name,
          totalTokens: 0,
          savedTokens,
          cached: true,
          latencyMs: cacheLatency,
          statusCode: 200,
          timestamp: cacheNow
        });

        if (normalized.stream) {
          const stream =
            format === "openai" ? createOpenAISseStream(cachedResp) : createAnthropicSseStream(cachedResp);
          return new Response(stream, {
            status: 200,
            headers: {
              "content-type": "text/event-stream; charset=utf-8",
              "cache-control": "no-cache",
              "x-relayone-cache": "HIT"
            }
          });
        }
        const jsonOut =
          format === "openai" ? formatAsOpenAIJson(cachedResp) : formatAsAnthropicJson(cachedResp);
        return NextResponse.json(jsonOut, {
          status: 200,
          headers: { "x-relayone-cache": "HIT" }
        });
      }
      db.prepare("DELETE FROM token_cache WHERE cache_key = ?").run(cacheKey);
    }
  }

  const targets = resolveTargets(normalized.model);
  if (targets.length === 0) {
    return NextResponse.json(
      { error: { code: "no_provider", message: "No active provider or combo configured for this model" } },
      { status: 503 }
    );
  }

  let lastError = "All upstream providers failed";
  let lastStatus = 502;
  const fallbackTrace: string[] = [];

  for (const target of targets) {
    const keys = JSON.parse(target.provider.api_keys_json || "[]") as string[];
    const validKeys = keys.map((k) => k.trim()).filter(Boolean);
    if (validKeys.length === 0) continue;

    const startIdx = target.provider.rr_index % validKeys.length;
    for (let offset = 0; offset < validKeys.length; offset++) {
      const idx = (startIdx + offset) % validKeys.length;
      if (isKeyCoolingDown(target.provider.id, idx)) {
        lastError = `Provider ${target.provider.name} key #${idx + 1} is in cooldown`;
        lastStatus = 503;
        fallbackTrace.push(`${target.provider.name}#${idx + 1}: cooldown-skip`);
        continue;
      }
      const upstreamKey = validKeys[idx];
      const result = await callSingleProviderKey(target.provider, upstreamKey, target.model, normalized, target.thinking);

      if (result.ok) {
        const nextRr = (idx + 1) % validKeys.length;
        const totalTokens = result.data.promptTokens + result.data.completionTokens;
        const now = new Date().toISOString();

        fallbackTrace.push(`${target.provider.name}#${idx + 1}:${target.model} (200 OK)`);
        const reqLatency = Date.now() - startedAt;
        let insertedLogId = 0;
        const tx = db.transaction(() => {
          db.prepare("UPDATE providers SET rr_index = ?, last_status = 'online', last_checked_at = ? WHERE id = ?").run(
            nextRr,
            now,
            target.provider.id
          );
          if (keyRow.id !== "__local__") db.prepare("UPDATE api_keys SET tokens_used = tokens_used + ?, updated_at = ? WHERE id = ?").run(
            totalTokens,
            now,
            keyRow.id
          );
          const logRes = db.prepare(
            `INSERT INTO usage_logs (api_key_id, provider_id, model, prompt_tokens, completion_tokens, total_tokens, cached, latency_ms, status_code, client_ip, created_at, saved_tokens, request_payload, response_payload, fallback_trace)
             VALUES (?, ?, ?, ?, ?, ?, 0, ?, 200, ?, ?, ?, ?, ?, ?)`
          ).run(
            keyRow.id,
            target.provider.id,
            normalized.model,
            result.data.promptTokens,
            result.data.completionTokens,
            totalTokens,
            reqLatency,
            clientIp,
            now,
            savedTokens,
            debugReqJson,
            debugSetting.enabled ? sanitizeDebugPayload(result.data) : null,
            JSON.stringify(fallbackTrace)
          );
          insertedLogId = Number(logRes.lastInsertRowid || 0);
          if (cacheSetting.enabled) {
            db.prepare(
              `INSERT OR REPLACE INTO token_cache (cache_key, model, response_json, prompt_tokens, completion_tokens, hit_count, created_at)
               VALUES (?, ?, ?, ?, ?, 0, ?)`
            ).run(
              cacheKey,
              normalized.model,
              JSON.stringify(result.data),
              result.data.promptTokens,
              result.data.completionTokens,
              now
            );
          }
        });
        tx();

        emitGatewayEvent({
          type: "gateway_request",
          id: insertedLogId,
          format,
          model: normalized.model,
          providerId: target.provider.id,
          providerName: target.provider.name,
          apiKeyName: keyRow.name,
          totalTokens,
          savedTokens,
          cached: false,
          latencyMs: reqLatency,
          statusCode: 200,
          timestamp: now
        });

        const nextUsedTotal = keyRow.tokens_used + totalTokens;
        if (keyRow.token_limit > 0) {
          const remainingRatio = (keyRow.token_limit - nextUsedTotal) / keyRow.token_limit;
          if (remainingRatio <= 0.1) {
            notifyWebhookAsync(
              "low_quota",
              `low:${keyRow.id}`,
              remainingRatio <= 0 ? "API Key Quota Exhausted" : "API Key Low Quota (<10%)",
              `Key "${keyRow.name}" used ${nextUsedTotal}/${keyRow.token_limit} tokens on model ${normalized.model}.`
            );
          }
        }

        if (normalized.stream) {
          const stream =
            format === "openai" ? createOpenAISseStream(result.data) : createAnthropicSseStream(result.data);
          return new Response(stream, {
            status: 200,
            headers: {
              "content-type": "text/event-stream; charset=utf-8",
              "cache-control": "no-cache",
              "x-relayone-cache": "MISS",
              "x-relayone-provider": target.provider.name,
            "x-relayone-saved-tokens": String(savedTokens)
            }
          });
        }
        const jsonOut =
          format === "openai" ? formatAsOpenAIJson(result.data) : formatAsAnthropicJson(result.data);
        return NextResponse.json(jsonOut, {
          status: 200,
          headers: {
            "x-relayone-cache": "MISS",
            "x-relayone-provider": target.provider.name,
            "x-relayone-saved-tokens": String(savedTokens)
          }
        });
      }

      if (result.status === 429 || result.status >= 500) {
        const cdSec = result.status === 429 ? 60 : 45;
        markKeyCooldown(target.provider.id, target.provider.name, idx, result.status, result.message, cdSec);
        notifyWebhookAsync(
          "provider_down",
          `cd:${target.provider.id}:${idx}`,
          "Upstream Provider Cooldown Triggered",
          `Provider "${target.provider.name}" (key #${idx + 1}) returned HTTP ${result.status} (${result.message}). Cooldown ${cdSec}s.`
        );
      }
      fallbackTrace.push(`${target.provider.name}#${idx + 1}:${target.model} (${result.status})`);
      lastError = result.message;
      lastStatus = result.status;
    }
  }

  const failNow = new Date().toISOString();
  const failLatency = Date.now() - startedAt;
  const failRes = db.prepare(
    `INSERT INTO usage_logs (api_key_id, provider_id, model, prompt_tokens, completion_tokens, total_tokens, cached, latency_ms, status_code, client_ip, created_at, saved_tokens, request_payload, response_payload, fallback_trace)
     VALUES (?, NULL, ?, 0, 0, 0, 0, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    keyRow.id,
    normalized.model,
    failLatency,
    lastStatus,
    clientIp,
    failNow,
    savedTokens,
    debugReqJson,
    debugSetting.enabled ? sanitizeDebugPayload({ error: lastError }) : null,
    JSON.stringify(fallbackTrace)
  );
  emitGatewayEvent({
    type: "gateway_request",
    id: Number(failRes.lastInsertRowid || 0),
    format,
    model: normalized.model,
    providerId: null,
    providerName: "Upstream Error",
    apiKeyName: keyRow.name,
    totalTokens: 0,
    savedTokens,
    cached: false,
    latencyMs: failLatency,
    statusCode: lastStatus,
    timestamp: failNow
  });

  return NextResponse.json(
    { error: { code: "upstream_failed", message: lastError } },
    { status: lastStatus >= 400 && lastStatus < 600 ? lastStatus : 502 }
  );
}
