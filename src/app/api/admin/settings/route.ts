import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/config";
import { clearCooldown, getActiveCooldowns } from "@/lib/cooldown";
import {
  getDb,
  getSetting,
  setSetting,
  type PromptInjectionSetting,
  type MediaAdaptersSetting,
  type TokenCacheSetting,
  type WebhookSetting
} from "@/lib/db";
import { pushConsoleLog } from "@/lib/events";
import { sanitizeText } from "@/lib/security";
import { getWebhookSetting } from "@/lib/webhook";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const db = getDb();
  const cacheCount = (db.prepare("SELECT COUNT(*) as c FROM token_cache").get() as { c: number }).c;
  return NextResponse.json({
    prompt_injection: getSetting<PromptInjectionSetting>("prompt_injection", {
      enabled: false,
      content: ""
    }),
    token_cache: getSetting<TokenCacheSetting>("token_cache", {
      enabled: true,
      ttlMinutes: 1440
    }),
    webhook_notifications: getWebhookSetting(),
    cooldowns: getActiveCooldowns(),
    cache_entries: cacheCount
  });
}

export async function POST(req: Request) {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  let body: {
    action?: string;
    cooldown_id?: string;
    prompt_injection?: Partial<PromptInjectionSetting>;
    token_cache?: Partial<TokenCacheSetting>;
    webhook_notifications?: Partial<WebhookSetting>;
    token_saver?: { compressToolOutputs?: boolean; efficiencyMode?: "off" | "terse" | "yagni" };
    debug_logging?: { enabled?: boolean };
    require_api_key?: boolean;
    media_adapters?: Partial<MediaAdaptersSetting>;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (body.action === "clear_cache") {
    getDb().prepare("DELETE FROM token_cache").run();
    return NextResponse.json({ ok: true, cache_entries: 0 });
  }

  if (body.action === "clear_cooldown") {
    clearCooldown(body.cooldown_id);
    return NextResponse.json({ ok: true, cooldowns: getActiveCooldowns() });
  }

  if (body.prompt_injection) {
    const current = getSetting<PromptInjectionSetting>("prompt_injection", {
      enabled: false,
      content: ""
    });
    const next: PromptInjectionSetting = {
      enabled:
        body.prompt_injection.enabled !== undefined
          ? Boolean(body.prompt_injection.enabled)
          : current.enabled,
      content:
        body.prompt_injection.content !== undefined
          ? sanitizeText(body.prompt_injection.content, 8000)
          : current.content
    };
    setSetting("prompt_injection", next);
  }

  if (body.token_cache) {
    const current = getSetting<TokenCacheSetting>("token_cache", {
      enabled: true,
      ttlMinutes: 1440
    });
    const ttl = Number(body.token_cache.ttlMinutes ?? current.ttlMinutes);
    const next: TokenCacheSetting = {
      enabled:
        body.token_cache.enabled !== undefined ? Boolean(body.token_cache.enabled) : current.enabled,
      ttlMinutes: Number.isFinite(ttl) && ttl >= 1 && ttl <= 43200 ? Math.floor(ttl) : current.ttlMinutes
    };
    setSetting("token_cache", next);
  }

  if (body.webhook_notifications) {
    const current = getWebhookSetting();
    const next: WebhookSetting = {
      enabled:
        body.webhook_notifications.enabled !== undefined
          ? Boolean(body.webhook_notifications.enabled)
          : current.enabled,
      discordUrl:
        body.webhook_notifications.discordUrl !== undefined
          ? sanitizeText(body.webhook_notifications.discordUrl, 500)
          : current.discordUrl,
      telegramBotToken:
        body.webhook_notifications.telegramBotToken !== undefined
          ? sanitizeText(body.webhook_notifications.telegramBotToken, 200)
          : current.telegramBotToken,
      telegramChatId:
        body.webhook_notifications.telegramChatId !== undefined
          ? sanitizeText(body.webhook_notifications.telegramChatId, 100)
          : current.telegramChatId,
      notifyLowQuota:
        body.webhook_notifications.notifyLowQuota !== undefined
          ? Boolean(body.webhook_notifications.notifyLowQuota)
          : current.notifyLowQuota,
      notifyProviderDown:
        body.webhook_notifications.notifyProviderDown !== undefined
          ? Boolean(body.webhook_notifications.notifyProviderDown)
          : current.notifyProviderDown
    };
    setSetting("webhook_notifications", next);
  }

  if (body.token_saver) {
    const current = getSetting<{ compressToolOutputs: boolean; efficiencyMode: "off" | "terse" | "yagni" }>(
      "token_saver",
      { compressToolOutputs: true, efficiencyMode: "off" }
    );
    const mode = body.token_saver.efficiencyMode;
    const validMode = mode === "terse" || mode === "yagni" || mode === "off" ? mode : current.efficiencyMode;
    pushConsoleLog("info", `[TokenSaver] RTK=${body.token_saver.compressToolOutputs !== undefined ? Boolean(body.token_saver.compressToolOutputs) : current.compressToolOutputs} mode=${validMode}`);
    setSetting("token_saver", {
      compressToolOutputs:
        body.token_saver.compressToolOutputs !== undefined
          ? Boolean(body.token_saver.compressToolOutputs)
          : current.compressToolOutputs,
      efficiencyMode: validMode
    });
  }

  if (body.debug_logging) {
    setSetting("debug_logging", { enabled: Boolean(body.debug_logging.enabled) });
    pushConsoleLog("info", `[Settings] Debug Inspector ${body.debug_logging.enabled ? "enabled" : "disabled"}`);
  }

  if (body.require_api_key !== undefined) {
    const enabled = Boolean(body.require_api_key);
    setSetting("require_api_key", { enabled });
    pushConsoleLog("info", `[Security] Require API key ${enabled ? "ON" : "OFF (local open mode)"}`);
  }

  if (body.media_adapters) {
    const current = getSetting<MediaAdaptersSetting>("media_adapters", {
      vision: { enabled: false, roundRobin: false, models: [] },
      audio: { enabled: false, roundRobin: false, models: [] }
    });
    const sanitizePool = (incoming: Partial<MediaAdaptersSetting["vision"]> | undefined, prev: MediaAdaptersSetting["vision"]) => ({
      enabled: incoming?.enabled !== undefined ? Boolean(incoming.enabled) : prev.enabled,
      roundRobin: incoming?.roundRobin !== undefined ? Boolean(incoming.roundRobin) : prev.roundRobin,
      models: Array.isArray(incoming?.models)
        ? incoming.models.map((m) => sanitizeText(String(m), 120)).filter(Boolean).slice(0, 50)
        : prev.models
    });
    setSetting("media_adapters", {
      vision: sanitizePool(body.media_adapters.vision, current.vision),
      audio: sanitizePool(body.media_adapters.audio, current.audio)
    });
  }

  return NextResponse.json({
    ok: true,
    prompt_injection: getSetting<PromptInjectionSetting>("prompt_injection", {
      enabled: false,
      content: ""
    }),
    token_cache: getSetting<TokenCacheSetting>("token_cache", {
      enabled: true,
      ttlMinutes: 1440
    }),
    webhook_notifications: getWebhookSetting(),
    cooldowns: getActiveCooldowns(),
    token_saver: getSetting("token_saver", { compressToolOutputs: true, efficiencyMode: "off" }),
    debug_logging: getSetting("debug_logging", { enabled: false })
  });
}
