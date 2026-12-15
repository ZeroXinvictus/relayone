import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/config";
import type { WebhookSetting } from "@/lib/db";
import { dispatchWebhookMessage, getWebhookSetting } from "@/lib/webhook";

export const runtime = "nodejs";

export async function POST(req: Request) {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let override: WebhookSetting | undefined;
  try {
    const body = (await req.json()) as { webhook?: Partial<WebhookSetting> };
    if (body.webhook) {
      const current = getWebhookSetting();
      override = {
        enabled: true,
        discordUrl: body.webhook.discordUrl ?? current.discordUrl,
        telegramBotToken: body.webhook.telegramBotToken ?? current.telegramBotToken,
        telegramChatId: body.webhook.telegramChatId ?? current.telegramChatId,
        notifyLowQuota: current.notifyLowQuota,
        notifyProviderDown: current.notifyProviderDown
      };
    }
  } catch {
    override = undefined;
  }

  const cfg = override || { ...getWebhookSetting(), enabled: true };
  if (!cfg.discordUrl.trim() && !(cfg.telegramBotToken.trim() && cfg.telegramChatId.trim())) {
    return NextResponse.json(
      { ok: false, error: "Configure a Discord webhook URL or Telegram Bot Token + Chat ID first" },
      { status: 400 }
    );
  }

  const result = await dispatchWebhookMessage(
    "Test Notification",
    "RelayOne webhook alert channel is connected and working.",
    cfg
  );

  return NextResponse.json({
    ok: result.sent.length > 0 && result.errors.length === 0,
    sent: result.sent,
    errors: result.errors
  });
}
