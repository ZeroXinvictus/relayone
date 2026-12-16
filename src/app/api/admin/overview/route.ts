import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/config";
import { getActiveCooldowns } from "@/lib/cooldown";
import {
  getDb,
  getSetting,
  type ModelPricingRow,
  type PromptInjectionSetting,
  type TokenCacheSetting
} from "@/lib/db";
import { getTunnelStatus } from "@/lib/tunnel";
import { getWebhookSetting } from "@/lib/webhook";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function resolveSinceIso(rangeParam: string | null): string | null {
  const now = new Date();
  if (rangeParam === "today") {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return start.toISOString();
  }
  if (rangeParam === "24h") {
    return new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  }
  if (rangeParam === "7d") {
    return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
  }
  if (rangeParam === "30d") {
    return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
  }
  return null;
}

export async function GET(req: Request) {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(req.url);
  const range = url.searchParams.get("range") || "all";
  const sinceIso = resolveSinceIso(range);
  const whereClause = sinceIso ? "WHERE created_at >= ?" : "";
  const whereAliasClause = sinceIso ? "WHERE u.created_at >= ?" : "";
  const params = sinceIso ? [sinceIso] : [];

  const db = getDb();
  const totals = db
    .prepare(
      `SELECT
        COUNT(*) as total_requests,
        COALESCE(SUM(total_tokens), 0) as total_tokens,
        COALESCE(SUM(prompt_tokens), 0) as total_input_tokens,
        COALESCE(SUM(completion_tokens), 0) as total_output_tokens,
        COALESCE(SUM(CASE WHEN cached = 1 THEN total_tokens ELSE 0 END), 0) as total_cached_tokens,
        COALESCE(SUM(cached), 0) as cache_hits,
        COALESCE(AVG(latency_ms), 0) as avg_latency,
        COALESCE(SUM(saved_tokens), 0) as total_saved_tokens
       FROM usage_logs
       ${whereClause}`
    )
    .get(...params) as {
    total_requests: number;
    total_tokens: number;
    total_input_tokens: number;
    total_output_tokens: number;
    total_cached_tokens: number;
    cache_hits: number;
    avg_latency: number;
    total_saved_tokens: number;
  };

  const activeKeys = (
    db.prepare("SELECT COUNT(*) as c FROM api_keys WHERE enabled = 1").get() as { c: number }
  ).c;
  const activeProviders = (
    db.prepare("SELECT COUNT(*) as c FROM providers WHERE enabled = 1").get() as { c: number }
  ).c;
  const cacheEntries = (
    db.prepare("SELECT COUNT(*) as c FROM token_cache").get() as { c: number }
  ).c;

  const pricingRows = db.prepare("SELECT * FROM model_pricing ORDER BY model ASC").all() as ModelPricingRow[];
  const priceMap = new Map(pricingRows.map((p) => [p.model.toLowerCase(), p]));

  const rawModelUsage = db
    .prepare(
      `SELECT
        model,
        COUNT(*) as requests,
        COALESCE(SUM(total_tokens), 0) as tokens,
        COALESCE(SUM(prompt_tokens), 0) as prompt_tokens,
        COALESCE(SUM(completion_tokens), 0) as completion_tokens,
        COALESCE(SUM(cached), 0) as cache_hits
       FROM usage_logs
       ${whereClause}
       GROUP BY model
       ORDER BY tokens DESC
       LIMIT 12`
    )
    .all(...params) as Array<{
    model: string;
    requests: number;
    tokens: number;
    prompt_tokens: number;
    completion_tokens: number;
    cache_hits: number;
  }>;

  let totalEstimatedCostUsd = 0;
  const modelUsage = rawModelUsage.map((m) => {
    const p = priceMap.get(m.model.toLowerCase());
    const estCost = p
      ? (m.prompt_tokens / 1000000) * p.input_per_1m + (m.completion_tokens / 1000000) * p.output_per_1m
      : 0;
    totalEstimatedCostUsd += estCost;
    return {
      ...m,
      estimated_cost_usd: Number(estCost.toFixed(6))
    };
  });

  const recentLogs = db
    .prepare(
      `SELECT u.*, k.name as api_key_name
       FROM usage_logs u
       LEFT JOIN api_keys k ON k.id = u.api_key_id
       ${whereAliasClause}
       ORDER BY u.id DESC
       LIMIT 20`
    )
    .all(...params);

  const promptInjection = getSetting<PromptInjectionSetting>("prompt_injection", {
    enabled: false,
    content: ""
  });
  const tokenCache = getSetting<TokenCacheSetting>("token_cache", {
    enabled: true,
    ttlMinutes: 1440
  });
  const webhookNotifications = getWebhookSetting();
  const tokenSaver = getSetting("token_saver", { compressToolOutputs: true, efficiencyMode: "off" });
  const debugLogging = getSetting("debug_logging", { enabled: false });
  const requireApiKey = getSetting<{ enabled: boolean }>("require_api_key", { enabled: true }).enabled;
  const mediaAdapters = getSetting("media_adapters", {
    vision: { enabled: false, roundRobin: false, models: [] },
    audio: { enabled: false, roundRobin: false, models: [] }
  });

  return NextResponse.json({
    range,
    totals: {
      ...totals,
      avg_latency: Math.round(totals.avg_latency || 0),
      active_keys: activeKeys,
      active_providers: activeProviders,
      cache_entries: cacheEntries,
      total_estimated_cost_usd: Number(totalEstimatedCostUsd.toFixed(6))
    },
    model_usage: modelUsage,
    recent_logs: recentLogs,
    cooldowns: getActiveCooldowns(),
    pricing: pricingRows,
    settings: {
      prompt_injection: promptInjection,
      token_cache: tokenCache,
      webhook_notifications: webhookNotifications,
      token_saver: tokenSaver,
      debug_logging: debugLogging,
      require_api_key: requireApiKey,
      media_adapters: mediaAdapters
    },
    tunnel: getTunnelStatus()
  });
}
