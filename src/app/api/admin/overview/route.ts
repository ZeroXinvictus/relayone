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

export async function GET() {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = getDb();
  const totals = db
    .prepare(
      `SELECT
        COUNT(*) as total_requests,
        COALESCE(SUM(total_tokens), 0) as total_tokens,
        COALESCE(SUM(cached), 0) as cache_hits,
        COALESCE(AVG(latency_ms), 0) as avg_latency,
        COALESCE(SUM(saved_tokens), 0) as total_saved_tokens
       FROM usage_logs`
    )
    .get() as {
    total_requests: number;
    total_tokens: number;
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
       GROUP BY model
       ORDER BY tokens DESC
       LIMIT 12`
    )
    .all() as Array<{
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
       ORDER BY u.id DESC
       LIMIT 20`
    )
    .all();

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

  return NextResponse.json({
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
      debug_logging: debugLogging
    },
    tunnel: getTunnelStatus()
  });
}
