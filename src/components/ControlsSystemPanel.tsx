"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Ban,
  Bell,
  Bug,
  Check,
  DollarSign,
  Copy,
  Database,
  DatabaseZap,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Globe,
  Key,
  Sparkles,
  Terminal,
  Trash2,
  Upload,
  Zap
} from "lucide-react";
import type { Dict } from "@/lib/i18n";
import { Button3D } from "./Button3D";
import { ConfirmDialog } from "./Modal";
import type {
  BlacklistItem,
  ConsoleLogEntry,
  CooldownItem,
  DebugLoggingConfig,
  PricingItem,
  TokenSaverConfig,
  TunnelInfo,
  WebhookConfig
} from "./types";

type ControlsPanelProps = {
  promptInjection: { enabled: boolean; content: string };
  tokenCache: { enabled: boolean; ttlMinutes: number };
  tokenSaver: TokenSaverConfig;
  debugLogging: DebugLoggingConfig;
  webhook: WebhookConfig;
  cooldowns: CooldownItem[];
  pricing: PricingItem[];
  cacheEntries: number;
  blacklist: BlacklistItem[];
  t: Dict;
  onRefresh: () => void;
  onNotify: (msg: string) => void;
};

export function ControlsPanel({
  promptInjection,
  tokenCache,
  tokenSaver,
  debugLogging,
  webhook,
  cooldowns,
  pricing,
  cacheEntries,
  blacklist,
  t,
  onRefresh,
  onNotify
}: ControlsPanelProps) {
  const [piEnabled, setPiEnabled] = useState(promptInjection.enabled);
  const [piContent, setPiContent] = useState(promptInjection.content);
  const [cacheEnabled, setCacheEnabled] = useState(tokenCache.enabled);
  const [cacheTtl, setCacheTtl] = useState(String(tokenCache.ttlMinutes));
  const [compressTools, setCompressTools] = useState(tokenSaver.compressToolOutputs);
  const [efficiencyMode, setEfficiencyMode] = useState<TokenSaverConfig["efficiencyMode"]>(
    tokenSaver.efficiencyMode
  );
  const [debugEnabled, setDebugEnabled] = useState(debugLogging.enabled);
  const [ipInput, setIpInput] = useState("");
  const [ipReason, setIpReason] = useState("");
  const [whEnabled, setWhEnabled] = useState(webhook.enabled);
  const [whDiscord, setWhDiscord] = useState(webhook.discordUrl);
  const [whTgToken, setWhTgToken] = useState(webhook.telegramBotToken);
  const [whTgChat, setWhTgChat] = useState(webhook.telegramChatId);
  const [whLowQuota, setWhLowQuota] = useState(webhook.notifyLowQuota);
  const [whProvDown, setWhProvDown] = useState(webhook.notifyProviderDown);
  const [testingWh, setTestingWh] = useState(false);
  const [priceModel, setPriceModel] = useState("");
  const [priceIn, setPriceIn] = useState("1.0");
  const [priceOut, setPriceOut] = useState("4.0");

  useEffect(() => {
    setWhEnabled(webhook.enabled);
    setWhDiscord(webhook.discordUrl);
    setWhTgToken(webhook.telegramBotToken);
    setWhTgChat(webhook.telegramChatId);
    setWhLowQuota(webhook.notifyLowQuota);
    setWhProvDown(webhook.notifyProviderDown);
  }, [webhook]);

  useEffect(() => {
    setPiEnabled(promptInjection.enabled);
    setPiContent(promptInjection.content);
  }, [promptInjection]);

  useEffect(() => {
    setCacheEnabled(tokenCache.enabled);
    setCacheTtl(String(tokenCache.ttlMinutes));
  }, [tokenCache]);

  useEffect(() => {
    setCompressTools(tokenSaver.compressToolOutputs);
    setEfficiencyMode(tokenSaver.efficiencyMode);
  }, [tokenSaver]);

  useEffect(() => {
    setDebugEnabled(debugLogging.enabled);
  }, [debugLogging]);

  const savePromptAndCache = async () => {
    const res = await fetch("/api/admin/settings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        prompt_injection: { enabled: piEnabled, content: piContent },
        token_cache: { enabled: cacheEnabled, ttlMinutes: Number(cacheTtl) || 1440 }
      })
    });
    if (res.ok) {
      onNotify("Settings saved");
      onRefresh();
    }
  };

  const saveTokenSaver = async () => {
    const res = await fetch("/api/admin/settings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        token_saver: {
          compressToolOutputs: compressTools,
          efficiencyMode
        }
      })
    });
    if (res.ok) {
      onNotify("Token Saver updated");
      onRefresh();
    }
  };

  const saveDebugLogging = async () => {
    const res = await fetch("/api/admin/settings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        debug_logging: {
          enabled: debugEnabled
        }
      })
    });
    if (res.ok) {
      onNotify(debugEnabled ? "Debug Inspector enabled" : "Debug Inspector disabled");
      onRefresh();
    }
  };

  const clearCache = async () => {
    await fetch("/api/admin/settings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "clear_cache" })
    });
    onNotify("Token cache cleared");
    onRefresh();
  };

  const blockIp = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/blacklist", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ip: ipInput, reason: ipReason })
    });
    const d = (await res.json()) as { error?: string };
    if (res.ok) {
      setIpInput("");
      setIpReason("");
      onNotify("IP blocked");
      onRefresh();
    } else {
      onNotify(d.error || "Failed to block IP");
    }
  };

  const unblockIp = async (ip: string) => {
    await fetch(`/api/admin/blacklist?ip=${encodeURIComponent(ip)}`, { method: "DELETE" });
    onNotify(`Unblocked ${ip}`);
    onRefresh();
  };

  const saveWebhook = async () => {
    const res = await fetch("/api/admin/settings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        webhook_notifications: {
          enabled: whEnabled,
          discordUrl: whDiscord,
          telegramBotToken: whTgToken,
          telegramChatId: whTgChat,
          notifyLowQuota: whLowQuota,
          notifyProviderDown: whProvDown
        }
      })
    });
    if (res.ok) {
      onNotify("Webhook settings saved");
      onRefresh();
    }
  };

  const testWebhook = async () => {
    setTestingWh(true);
    try {
      const res = await fetch("/api/admin/webhook-test", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          webhook: {
            discordUrl: whDiscord,
            telegramBotToken: whTgToken,
            telegramChatId: whTgChat
          }
        })
      });
      const d = (await res.json()) as { ok?: boolean; sent?: string[]; errors?: string[]; error?: string };
      if (d.ok) {
        onNotify(`Webhook delivered: ${(d.sent || []).join(", ")}`);
      } else {
        onNotify(d.error || (d.errors || []).join("; ") || "Webhook test failed");
      }
    } finally {
      setTestingWh(false);
    }
  };

  const resetCooldown = async (cooldownId?: string) => {
    await fetch("/api/admin/settings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "clear_cooldown", cooldown_id: cooldownId })
    });
    onNotify("Cooldown reset");
    onRefresh();
  };

  const savePricing = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/pricing", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        model: priceModel,
        input_per_1m: Number(priceIn),
        output_per_1m: Number(priceOut)
      })
    });
    if (res.ok) {
      setPriceModel("");
      onNotify("Model pricing saved");
      onRefresh();
    }
  };

  const deletePricing = async (model: string) => {
    await fetch(`/api/admin/pricing?model=${encodeURIComponent(model)}`, { method: "DELETE" });
    onNotify("Pricing removed");
    onRefresh();
  };

  const efficiencyOptions: Array<{
    key: TokenSaverConfig["efficiencyMode"];
    label: string;
    hint: string;
  }> = [
    { key: "off", label: "Off", hint: "Standard responses" },
    { key: "terse", label: "Terse (Caveman)", hint: "Ultra-compact output, cuts verbosity" },
    { key: "yagni", label: "Minimal (YAGNI)", hint: "Direct code & minimal diffs only" }
  ];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="relay-surface rounded-panel p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
              <Zap className="h-4 w-4 text-mint" />
              Token Saver
            </h3>
            <span className="text-[11px] font-mono text-mint">Instant Sync</span>
          </div>

          <div className="divide-y divide-edge/70">
            <div className="py-3 first:pt-0 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-ink">
                  Compress tool output <span className="font-mono text-slateaccent">(RTK)</span>
                </div>
                <p className="text-[11px] text-ash mt-0.5 leading-snug">
                  git/grep/ls/tree/logs → 60-90% fewer input tokens
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={compressTools}
                aria-label="Compress tool output RTK"
                onClick={async () => {
                  const next = !compressTools;
                  setCompressTools(next);
                  await fetch("/api/admin/settings", {
                    method: "POST",
                    headers: { "content-type": "application/json" },
                    body: JSON.stringify({ token_saver: { compressToolOutputs: next, efficiencyMode } })
                  });
                  onNotify(next ? "RTK compression enabled" : "RTK compression disabled");
                  onRefresh();
                }}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
                  compressTools ? "bg-mint border-mint" : "bg-canvas border-edge"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-canvas transition-transform ${
                    compressTools ? "translate-x-5" : "translate-x-1"
                  }`}
                />
              </button>
            </div>

            <div className="py-3 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-ink">
                  Compress LLM output <span className="font-mono text-ambermute">(Caveman)</span>
                </div>
                <p className="text-[11px] text-ash mt-0.5 leading-snug">
                  Terse-style system prompt → ~65% fewer output tokens
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={efficiencyMode === "terse"}
                aria-label="Compress LLM output Caveman"
                onClick={async () => {
                  const next: TokenSaverConfig["efficiencyMode"] = efficiencyMode === "terse" ? "off" : "terse";
                  setEfficiencyMode(next);
                  await fetch("/api/admin/settings", {
                    method: "POST",
                    headers: { "content-type": "application/json" },
                    body: JSON.stringify({ token_saver: { compressToolOutputs: compressTools, efficiencyMode: next } })
                  });
                  onNotify(next === "terse" ? "Caveman mode enabled" : "Caveman mode disabled");
                  onRefresh();
                }}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
                  efficiencyMode === "terse" ? "bg-slateaccent border-slateaccent" : "bg-canvas border-edge"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-ink transition-transform ${
                    efficiencyMode === "terse" ? "translate-x-5" : "translate-x-1"
                  }`}
                />
              </button>
            </div>

            <div className="py-3 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-ink">
                  Lazy senior dev <span className="font-mono text-slateaccent">(YAGNI)</span>
                </div>
                <p className="text-[11px] text-ash mt-0.5 leading-snug">
                  Bias model toward minimal code: YAGNI, reuse stdlib, minimal diffs
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={efficiencyMode === "yagni"}
                aria-label="Lazy senior dev YAGNI"
                onClick={async () => {
                  const next: TokenSaverConfig["efficiencyMode"] = efficiencyMode === "yagni" ? "off" : "yagni";
                  setEfficiencyMode(next);
                  await fetch("/api/admin/settings", {
                    method: "POST",
                    headers: { "content-type": "application/json" },
                    body: JSON.stringify({ token_saver: { compressToolOutputs: compressTools, efficiencyMode: next } })
                  });
                  onNotify(next === "yagni" ? "YAGNI mode enabled" : "YAGNI mode disabled");
                  onRefresh();
                }}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
                  efficiencyMode === "yagni" ? "bg-slateaccent border-slateaccent" : "bg-canvas border-edge"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-ink transition-transform ${
                    efficiencyMode === "yagni" ? "translate-x-5" : "translate-x-1"
                  }`}
                />
              </button>
            </div>

            <div className="py-3 last:pb-0 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-ink">Custom prompt preset</div>
                <p className="text-[11px] text-ash mt-0.5 leading-snug">
                  Inject a global system prompt before incoming messages
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={piEnabled}
                aria-label="Custom prompt preset"
                onClick={async () => {
                  const next = !piEnabled;
                  setPiEnabled(next);
                  await fetch("/api/admin/settings", {
                    method: "POST",
                    headers: { "content-type": "application/json" },
                    body: JSON.stringify({ prompt_injection: { enabled: next, content: piContent } })
                  });
                  onNotify(next ? "Custom prompt preset enabled" : "Custom prompt preset disabled");
                  onRefresh();
                }}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
                  piEnabled ? "bg-slateaccent border-slateaccent" : "bg-canvas border-edge"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-ink transition-transform ${
                    piEnabled ? "translate-x-5" : "translate-x-1"
                  }`}
                />
              </button>
            </div>
          </div>
        </div>

        <div className="relay-surface rounded-xl p-5 space-y-4 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
                  <Bug className="h-4 w-4 text-ambermute" />
                  Request / Response Debug Inspector
                </h3>
                <p className="text-xs text-ash mt-1">
                  Captures sanitized request/response payloads and combo fallback traces in SQLite. Click any log row in Overview to inspect.
                </p>
              </div>
              <Button3D
                variant={debugEnabled ? "mint" : "neutral"}
                size="sm"
                onClick={() => setDebugEnabled(!debugEnabled)}
              >
                {debugEnabled ? t.active : t.disabled}
              </Button3D>
            </div>

            <div className="rounded-lg bg-canvas border border-edge p-3 text-xs text-ash space-y-1">
              <div className="text-ink font-medium">Automatic Redaction</div>
              <div>
                API keys (<span className="font-mono text-ink">sk-...</span>,{" "}
                <span className="font-mono text-ink">r1_sk_...</span>) are masked before storage. Payloads are capped at 8 KB per request to keep SQLite lean.
              </div>
            </div>
          </div>

          <div>
            <Button3D variant="primary" size="sm" onClick={saveDebugLogging}>
              {t.saveSettingsBtn}
            </Button3D>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="relay-surface rounded-xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-ash" />
                {t.promptInjectionTitle}
              </h3>
              <p className="text-xs text-ash mt-1">{t.promptInjectionDesc}</p>
            </div>
            <Button3D
              variant={piEnabled ? "mint" : "neutral"}
              size="sm"
              onClick={() => setPiEnabled(!piEnabled)}
            >
              {piEnabled ? t.active : t.disabled}
            </Button3D>
          </div>
          <textarea
            rows={4}
            value={piContent}
            onChange={(e) => setPiContent(e.target.value)}
            placeholder="You are a concise, accurate assistant."
            className="relay-input w-full rounded-lg px-3 py-2 text-xs font-mono"
          />
          <Button3D variant="primary" size="sm" onClick={savePromptAndCache}>
            {t.saveSettingsBtn}
          </Button3D>
        </div>

        <div className="relay-surface rounded-xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
                <DatabaseZap className="h-4 w-4 text-mint" />
                {t.tokenCacheTitle}
              </h3>
              <p className="text-xs text-ash mt-1">{t.tokenCacheDesc}</p>
            </div>
            <Button3D
              variant={cacheEnabled ? "mint" : "neutral"}
              size="sm"
              onClick={() => setCacheEnabled(!cacheEnabled)}
            >
              {cacheEnabled ? t.active : t.disabled}
            </Button3D>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-ash mb-1">TTL (minutes)</label>
              <input
                type="number"
                min={1}
                value={cacheTtl}
                onChange={(e) => setCacheTtl(e.target.value)}
                className="relay-input w-full rounded-lg px-3 py-2 text-xs font-mono tabular-nums"
              />
            </div>
            <div className="rounded-lg bg-canvas border border-edge p-3 flex flex-col justify-center">
              <span className="text-[11px] text-ash">Cached Responses</span>
              <span className="font-mono text-base font-semibold text-ink tabular-nums">{cacheEntries}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Button3D variant="primary" size="sm" onClick={savePromptAndCache}>
              {t.saveSettingsBtn}
            </Button3D>
            <Button3D variant="danger" size="sm" onClick={clearCache}>
              {t.clearCacheBtn}
            </Button3D>
          </div>
        </div>
      </div>

      <div className="relay-surface rounded-xl p-5 space-y-4">
        <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
          <Ban className="h-4 w-4 text-coral" />
          {t.ipBlacklistTitle}
        </h3>
        <form onSubmit={blockIp} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            value={ipInput}
            onChange={(e) => setIpInput(e.target.value)}
            placeholder={t.ipPlaceholder}
            className="relay-input rounded-lg px-3 py-2 text-xs font-mono"
            required
          />
          <input
            type="text"
            value={ipReason}
            onChange={(e) => setIpReason(e.target.value)}
            placeholder={t.reasonPlaceholder}
            className="relay-input rounded-lg px-3 py-2 text-xs"
          />
          <Button3D type="submit" variant="danger" size="sm">
            {t.blockIpBtn}
          </Button3D>
        </form>

        {blacklist.length > 0 ? (
          <div className="space-y-2">
            {blacklist.map((item) => (
              <div
                key={item.ip}
                className="rounded-lg bg-canvas border border-edge px-3.5 py-2 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="font-mono text-xs text-ink">{item.ip}</div>
                  {item.reason ? <div className="text-[11px] text-ash">{item.reason}</div> : null}
                </div>
                <Button3D variant="neutral" size="sm" onClick={() => unblockIp(item.ip)}>
                  {t.unblockBtn}
                </Button3D>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="relay-surface rounded-xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
                <Bell className="h-4 w-4 text-ash" />
                {t.webhookTitle}
              </h3>
              <p className="text-xs text-ash mt-1">{t.webhookDesc}</p>
            </div>
            <Button3D variant={whEnabled ? "mint" : "neutral"} size="sm" onClick={() => setWhEnabled(!whEnabled)}>
              {whEnabled ? t.active : t.disabled}
            </Button3D>
          </div>
          <div className="space-y-2.5">
            <input
              type="url"
              value={whDiscord}
              onChange={(e) => setWhDiscord(e.target.value)}
              placeholder="Discord Webhook URL"
              className="relay-input w-full rounded-lg px-3 py-2 text-xs font-mono"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="password"
                value={whTgToken}
                onChange={(e) => setWhTgToken(e.target.value)}
                placeholder="Telegram Bot Token"
                className="relay-input rounded-lg px-3 py-2 text-xs font-mono"
              />
              <input
                type="text"
                value={whTgChat}
                onChange={(e) => setWhTgChat(e.target.value)}
                placeholder="Telegram Chat ID"
                className="relay-input rounded-lg px-3 py-2 text-xs font-mono"
              />
            </div>
            <div className="flex items-center gap-4 text-xs text-ash pt-1 flex-wrap">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={whLowQuota} onChange={(e) => setWhLowQuota(e.target.checked)} />
                <span>{t.webhookLowQuota}</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={whProvDown} onChange={(e) => setWhProvDown(e.target.checked)} />
                <span>{t.webhookProviderDown}</span>
              </label>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <Button3D variant="primary" size="sm" onClick={saveWebhook}>
              {t.saveSettingsBtn}
            </Button3D>
            <Button3D variant="neutral" size="sm" onClick={testWebhook} disabled={testingWh}>
              {testingWh ? t.webhookSending : t.webhookTestBtn}
            </Button3D>
          </div>
        </div>

        <div className="relay-surface rounded-xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-ambermute" />
                {t.cooldownTitle}
              </h3>
              <p className="text-xs text-ash mt-1">{t.cooldownDesc}</p>
            </div>
            {cooldowns.length > 0 ? (
              <Button3D variant="neutral" size="sm" onClick={() => resetCooldown()}>
                {t.cooldownResetAll}
              </Button3D>
            ) : null}
          </div>
          {cooldowns.length === 0 ? (
            <div className="rounded-lg bg-canvas border border-edge p-3.5 text-xs text-ash">
              {t.cooldownHealthy}
            </div>
          ) : (
            <div className="space-y-2">
              {cooldowns.map((cd) => (
                <div
                  key={cd.id}
                  className="rounded-lg bg-canvas border border-edge px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs tabular-nums"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-ink">
                      {cd.providerName} · Key #{cd.keyIndex + 1} (HTTP {cd.status})
                    </div>
                    <div className="text-[11px] text-ash truncate">{cd.reason} · {cd.remainingSec}s</div>
                  </div>
                  <Button3D variant="neutral" size="sm" onClick={() => resetCooldown(cd.id)}>
                    {t.cooldownClear}
                  </Button3D>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="relay-surface rounded-xl p-5 space-y-4">
        <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
          <DollarSign className="h-4 w-4 text-mint" />
          {t.pricingTitle}
        </h3>
        <form onSubmit={savePricing} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input
            type="text"
            value={priceModel}
            onChange={(e) => setPriceModel(e.target.value)}
            placeholder="Model ID (e.g. gpt-4o)"
            className="relay-input sm:col-span-2 rounded-lg px-3 py-2 text-xs font-mono"
            required
          />
          <input
            type="number"
            step="0.01"
            min="0"
            value={priceIn}
            onChange={(e) => setPriceIn(e.target.value)}
            placeholder="Input $/1M"
            className="relay-input rounded-lg px-3 py-2 text-xs font-mono tabular-nums"
            required
          />
          <div className="flex gap-2">
            <input
              type="number"
              step="0.01"
              min="0"
              value={priceOut}
              onChange={(e) => setPriceOut(e.target.value)}
              placeholder="Output $/1M"
              className="relay-input flex-1 rounded-lg px-3 py-2 text-xs font-mono tabular-nums"
              required
            />
            <Button3D type="submit" variant="primary" size="sm">
              {t.pricingSave}
            </Button3D>
          </div>
        </form>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {pricing.map((p) => (
            <div
              key={p.model}
              className="rounded-lg bg-canvas border border-edge px-3 py-2 flex items-center justify-between gap-2 text-xs"
            >
              <div className="min-w-0">
                <div className="font-mono text-ink truncate">{p.model}</div>
                <div className="text-[11px] text-ash font-mono tabular-nums">
                  In ${p.input_per_1m} · Out ${p.output_per_1m}
                </div>
              </div>
              <button
                type="button"
                onClick={() => deletePricing(p.model)}
                className="text-[11px] text-coral hover:underline shrink-0"
              >
                {t.deleteBtn}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

type TunnelPanelProps = {
  tunnel: TunnelInfo | null;
  t: Dict;
  onRefresh: () => void;
  onNotify: (msg: string) => void;
};

export function TunnelPanel({ tunnel, t, onRefresh, onNotify }: TunnelPanelProps) {
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const runAction = async (action: "start" | "stop") => {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/tunnel", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action })
      });
      const d = (await res.json()) as { tunnel?: TunnelInfo; error?: string };
      if (d.tunnel?.error) {
        onNotify(d.tunnel.error);
      } else {
        onNotify(action === "start" ? "Tunnel started" : "Tunnel stopped");
      }
      onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const copyUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="relay-surface rounded-xl p-5 space-y-5 max-w-2xl">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
            <Globe className="h-4 w-4 text-ash" />
            {t.tunnelTitle}
          </h3>
          <p className="text-xs text-ash mt-1">{t.tunnelDesc}</p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium ${
            tunnel?.running ? "bg-mint/15 text-mint" : "bg-muted text-ash"
          }`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${tunnel?.running ? "bg-mint" : "bg-ash"}`} />
          {tunnel?.running ? t.tunnelRunning : t.tunnelStopped}
        </span>
      </div>

      <div className="rounded-control bg-canvas border border-edge p-4">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-2 text-xs font-mono">
          <div className="w-full sm:w-auto text-center rounded-md bg-surface border border-edge px-3 py-1.5 text-ink shrink-0">
            localhost:{tunnel?.port || 20128}
          </div>
          <div className="flex flex-col sm:flex-row sm:flex-1 items-center gap-1 sm:gap-1.5 sm:px-2">
            <div className={`w-px h-3 sm:w-auto sm:h-px sm:flex-1 ${tunnel?.running ? "bg-mint/70" : "bg-edge"}`} />
            <span className={`h-2 w-2 rounded-full shrink-0 ${tunnel?.running ? "bg-mint animate-pulse" : "bg-ash/40"}`} />
            <div className={`w-px h-3 sm:w-auto sm:h-px sm:flex-1 ${tunnel?.running ? "bg-mint/70" : "bg-edge"}`} />
          </div>
          <div className="w-full sm:w-auto text-center rounded-md bg-surface border border-edge px-3 py-1.5 text-ash shrink-0">
            Cloudflared Edge
          </div>
          <div className="flex flex-col sm:flex-row sm:flex-1 items-center gap-1 sm:gap-1.5 sm:px-2">
            <div className={`w-px h-3 sm:w-auto sm:h-px sm:flex-1 ${tunnel?.running ? "bg-mint/70" : "bg-edge"}`} />
            <span className={`h-2 w-2 rounded-full shrink-0 ${tunnel?.running ? "bg-mint animate-pulse" : "bg-ash/40"}`} />
            <div className={`w-px h-3 sm:w-auto sm:h-px sm:flex-1 ${tunnel?.running ? "bg-mint/70" : "bg-edge"}`} />
          </div>
          <div className={`w-full sm:w-auto text-center rounded-md border px-3 py-1.5 shrink-0 ${tunnel?.running ? "bg-mint/10 border-mint/35 text-mint" : "bg-surface border-edge text-ash"}`}>
            {tunnel?.running ? "Public HTTPS" : "Offline"}
          </div>
        </div>
      </div>

      <div className="rounded-lg bg-canvas border border-edge p-4 space-y-2 text-xs">
        <div className="flex items-center justify-between">
          <span className="text-ash">cloudflared</span>
          <span className={tunnel?.installed ? "text-mint font-medium" : "text-coral font-medium"}>
            {tunnel?.installed ? "Installed" : "Not Found"}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-ash">Port</span>
          <span className="font-mono text-ink tabular-nums">{tunnel?.port || 20128}</span>
        </div>
        {tunnel?.url ? (
          <div className="pt-2 border-t border-edge flex items-center justify-between gap-2">
            <span className="font-mono text-mint break-all">{tunnel.url}</span>
            <Button3D variant="neutral" size="sm" onClick={() => copyUrl(tunnel.url!)}>
              {copied ? <Check className="h-3.5 w-3.5 text-mint" /> : <Copy className="h-3.5 w-3.5" />}
            </Button3D>
          </div>
        ) : null}
        {tunnel?.error ? <div className="text-coral pt-1">{tunnel.error}</div> : null}
      </div>

      <div className="flex items-center gap-3">
        {tunnel?.running ? (
          <Button3D variant="danger" onClick={() => runAction("stop")} disabled={busy}>
            {busy ? "..." : t.stopTunnelBtn}
          </Button3D>
        ) : (
          <Button3D variant="primary" onClick={() => runAction("start")} disabled={busy}>
            {busy ? "..." : t.startTunnelBtn}
          </Button3D>
        )}
      </div>

      <div className="rounded-lg bg-canvas border border-edge p-3 text-xs text-ash font-mono">
        node bin/relayone.js start --port 20128 --tunnel
      </div>
    </div>
  );
}

type SystemPanelProps = {
  t: Dict;
  onRefresh: () => void;
  onNotify: (msg: string) => void;
};

export function SystemPanel({ t, onRefresh, onNotify }: SystemPanelProps) {
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [restoring, setRestoring] = useState(false);
  const [pruneDays, setPruneDays] = useState<number | null>(null);
  const [pruning, setPruning] = useState(false);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/auth/change-password", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ oldPassword, newPassword })
    });
    const d = (await res.json()) as { error?: string };
    if (res.ok) {
      setOldPassword("");
      setNewPassword("");
      onNotify("Admin password updated");
      onRefresh();
    } else {
      onNotify(d.error || "Password update failed");
    }
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRestoring(true);
    try {
      const text = await file.text();
      const res = await fetch("/api/admin/restore", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: text
      });
      const d = (await res.json()) as { error?: string };
      if (res.ok) {
        onNotify("Backup restored");
        onRefresh();
      } else {
        onNotify(d.error || "Restore failed");
      }
    } catch {
      onNotify("Invalid JSON file");
    } finally {
      setRestoring(false);
      e.target.value = "";
    }
  };

  const executePrune = async () => {
    if (pruneDays === null) return;
    setPruning(true);
    try {
      const res = await fetch("/api/admin/logs/prune", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ days: pruneDays })
      });
      const d = (await res.json()) as { ok?: boolean; deleted?: number; error?: string };
      if (res.ok) {
        onNotify(`Pruned ${d.deleted || 0} log rows`);
        onRefresh();
      } else {
        onNotify(d.error || "Prune failed");
      }
    } finally {
      setPruning(false);
      setPruneDays(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="relay-surface rounded-xl p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
              <Database className="h-4 w-4 text-ash" />
              {t.backupTitle}
            </h3>
            <p className="text-xs text-ash mt-1">{t.backupDesc}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <a href="/api/admin/backup" download>
              <Button3D variant="primary" size="md">
                <Download className="h-3.5 w-3.5" />
                <span>{t.downloadBackupBtn}</span>
              </Button3D>
            </a>

            <label className="cursor-pointer">
              <input type="file" accept="application/json" onChange={handleRestoreFile} className="hidden" />
              <span className="btn-3d btn-3d-neutral px-3.5 py-2 text-xs sm:text-sm inline-flex items-center gap-2">
                <Upload className="h-3.5 w-3.5" />
                <span>{restoring ? "..." : t.restoreBackupBtn}</span>
              </span>
            </label>
          </div>
        </div>

        <form onSubmit={handlePasswordSubmit} className="relay-surface rounded-xl p-5 space-y-3.5">
          <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
            <Key className="h-4 w-4 text-mint" />
            {t.changePasswordTitle}
          </h3>
          <div>
            <label className="block text-xs text-ash mb-1">{t.oldPasswordLabel}</label>
            <input
              type="password"
              value={oldPassword}
              onChange={(e) => setOldPassword(e.target.value)}
              className="relay-input w-full rounded-lg px-3 py-2 text-sm"
              required
            />
          </div>
          <div>
            <label className="block text-xs text-ash mb-1">{t.newPasswordLabel}</label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              minLength={6}
              className="relay-input w-full rounded-lg px-3 py-2 text-sm"
              required
            />
          </div>
          <Button3D type="submit" variant="primary" size="md">
            {t.savePasswordBtn}
          </Button3D>
        </form>
      </div>

      <div className="relay-surface rounded-xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-mint" />
              {t.logRetentionTitle}
            </h3>
            <p className="text-xs text-ash mt-1">{t.logRetentionDesc}</p>
          </div>
          <a href="/check" target="_blank" rel="noreferrer">
            <Button3D variant="neutral" size="sm">
              <ExternalLink className="h-3.5 w-3.5" />
              <span>{t.publicCheckPageBtn}</span>
            </Button3D>
          </a>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a href="/api/admin/logs/export" download>
            <Button3D variant="primary" size="sm">
              <Download className="h-3.5 w-3.5" />
              <span>{t.exportCsvBtn}</span>
            </Button3D>
          </a>
          {[30, 60, 90].map((days) => (
            <Button3D key={days} variant="neutral" size="sm" onClick={() => setPruneDays(days)}>
              <Trash2 className="h-3.5 w-3.5" />
              <span>{`${t.pruneOlderThan} ${days} ${t.daysUnit}`}</span>
            </Button3D>
          ))}
        </div>
      </div>

      <ConfirmDialog
        open={pruneDays !== null}
        onCancel={() => setPruneDays(null)}
        onConfirm={executePrune}
        title={t.pruneConfirmTitle}
        message={`${t.pruneOlderThan} ${pruneDays ?? 30} ${t.daysUnit} (usage_logs + PRAGMA optimize).`}
        confirmLabel={pruning ? "..." : t.pruneConfirmAction}
      />
    </div>
  );
}


type ConsoleLogPanelProps = {
  logs: ConsoleLogEntry[];
  sseConnected: boolean;
  onClear: () => void;
};

export function ConsoleLogPanel({ logs, sseConnected, onClear }: ConsoleLogPanelProps) {
  return (
    <div className="relay-surface rounded-panel p-4 sm:p-5 space-y-3.5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <Terminal className="h-4 w-4 text-mint" />
          <h3 className="text-sm font-semibold text-ink">Console Log</h3>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-canvas border border-edge px-2.5 py-0.5 text-[10px] font-mono text-ash">
            <span className={`h-1.5 w-1.5 rounded-full ${sseConnected ? "bg-mint" : "bg-coral"}`} />
            {sseConnected ? "SSE Live" : "Offline"}
          </span>
        </div>
        <Button3D variant="neutral" size="sm" onClick={onClear}>
          <Trash2 className="h-3.5 w-3.5" />
          <span>Clear</span>
        </Button3D>
      </div>

      <div className="rounded-control bg-canvas border border-edge p-3.5 font-mono text-[11px] leading-relaxed h-[460px] overflow-y-auto scroll-thin space-y-1.5">
        {logs.length === 0 ? (
          <div className="text-ash italic">Waiting for live gateway events...</div>
        ) : (
          logs.map((entry) => {
            const color =
              entry.level === "error"
                ? "text-coral"
                : entry.level === "warn"
                ? "text-ambermute"
                : "text-mint/95";
            const hhmmss = entry.ts.slice(11, 19);
            return (
              <div key={entry.id} className="break-words">
                <span className="text-ash mr-2">[{hhmmss}]</span>
                <span className={color}>{entry.message}</span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
