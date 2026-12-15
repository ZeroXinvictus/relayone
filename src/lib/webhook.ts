import { getSetting, type WebhookSetting } from "./db";
import { validateUpstreamUrl } from "./security";

const globalAlerts = globalThis as typeof globalThis & {
  __relayOneAlertDedup?: Map<string, number>;
};

function getDedupMap(): Map<string, number> {
  if (!globalAlerts.__relayOneAlertDedup) {
    globalAlerts.__relayOneAlertDedup = new Map<string, number>();
  }
  return globalAlerts.__relayOneAlertDedup;
}

export const DEFAULT_WEBHOOK_SETTING: WebhookSetting = {
  enabled: false,
  discordUrl: "",
  telegramBotToken: "",
  telegramChatId: "",
  notifyLowQuota: true,
  notifyProviderDown: true
};

export function getWebhookSetting(): WebhookSetting {
  return getSetting<WebhookSetting>("webhook_notifications", DEFAULT_WEBHOOK_SETTING);
}

async function postJson(url: string, body: Record<string, unknown>): Promise<{ ok: boolean; error?: string }> {
  const check = validateUpstreamUrl(url);
  if (!check.ok || !check.normalized) {
    return { ok: false, error: check.error || "Invalid webhook URL" };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(check.normalized, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      redirect: "error",
      signal: controller.signal
    });
    if (!res.ok) {
      return { ok: false, error: `HTTP ${res.status}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Webhook request failed" };
  } finally {
    clearTimeout(timer);
  }
}

export async function dispatchWebhookMessage(
  title: string,
  detail: string,
  overrideSetting?: WebhookSetting
): Promise<{ sent: string[]; errors: string[] }> {
  const cfg = overrideSetting || getWebhookSetting();
  const sent: string[] = [];
  const errors: string[] = [];
  if (!cfg.enabled && !overrideSetting) {
    return { sent, errors };
  }

  const text = `[RelayOne] ${title}\n${detail}`;

  if (cfg.discordUrl.trim()) {
    const r = await postJson(cfg.discordUrl.trim(), {
      username: "RelayOne Gateway",
      content: text
    });
    if (r.ok) sent.push("discord");
    else errors.push(`Discord: ${r.error || "failed"}`);
  }

  if (cfg.telegramBotToken.trim() && cfg.telegramChatId.trim()) {
    const tgUrl = `https://api.telegram.org/bot${encodeURIComponent(cfg.telegramBotToken.trim())}/sendMessage`;
    const r = await postJson(tgUrl, {
      chat_id: cfg.telegramChatId.trim(),
      text
    });
    if (r.ok) sent.push("telegram");
    else errors.push(`Telegram: ${r.error || "failed"}`);
  }

  return { sent, errors };
}

export function notifyWebhookAsync(
  eventType: "low_quota" | "provider_down",
  dedupKey: string,
  title: string,
  detail: string
): void {
  const cfg = getWebhookSetting();
  if (!cfg.enabled) return;
  if (eventType === "low_quota" && !cfg.notifyLowQuota) return;
  if (eventType === "provider_down" && !cfg.notifyProviderDown) return;

  const map = getDedupMap();
  const now = Date.now();
  const lastSent = map.get(dedupKey) || 0;
  if (now - lastSent < 5 * 60 * 1000) return;
  map.set(dedupKey, now);

  void dispatchWebhookMessage(title, detail, cfg).catch(() => {});
}
