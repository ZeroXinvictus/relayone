"use client";

import { useState } from "react";
import { Activity, AlertTriangle, Check, Copy, Cpu, DatabaseZap, DollarSign, Download, KeyRound, Layers, RefreshCw } from "lucide-react";
import type { Dict } from "@/lib/i18n";
import { Button3D } from "./Button3D";
import { Modal } from "./Modal";
import { Topology3D } from "./Topology3D";
import { UsageTrafficChart } from "./UsageTrafficChart";
import type { GatewayLiveEvent, OverviewData, ProviderItem, UsageRange } from "./types";

type OverviewPanelProps = {
  data: OverviewData | null;
  providers: ProviderItem[];
  t: Dict;
  origin: string;
  sseConnected: boolean;
  liveEvent: GatewayLiveEvent | null;
  usageRange: UsageRange;
  onUsageRangeChange: (r: UsageRange) => void;
  autoRefreshSec: 0 | 5 | 15;
  onAutoRefreshChange: (sec: 0 | 5 | 15) => void;
  onRefresh: () => void;
};

type LogDetail = {
  id: number;
  model: string;
  api_key_name: string | null;
  provider_name: string | null;
  provider_id: string | null;
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  saved_tokens?: number;
  cached: number;
  latency_ms: number;
  status_code: number;
  client_ip: string;
  created_at: string;
  request_payload?: string | null;
  response_payload?: string | null;
  fallback_trace?: string | null;
};

export function OverviewPanel({
  data,
  providers,
  t,
  origin,
  sseConnected,
  liveEvent,
  usageRange,
  onUsageRangeChange,
  autoRefreshSec,
  onAutoRefreshChange,
  onRefresh
}: OverviewPanelProps) {
  const [copiedId, setCopiedId] = useState<string>("");
  const [inspectLog, setInspectLog] = useState<LogDetail | null>(null);
  const [inspectLoading, setInspectLoading] = useState(false);

  const copyText = async (id: string, val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedId(id);
      setTimeout(() => setCopiedId(""), 1600);
    } catch {
      setCopiedId("");
    }
  };

  const openInspector = async (logId: number) => {
    setInspectLoading(true);
    try {
      const res = await fetch(`/api/admin/logs/${logId}`);
      if (res.ok) {
        const d = (await res.json()) as { log: LogDetail };
        setInspectLog(d.log);
      }
    } finally {
      setInspectLoading(false);
    }
  };

  const base = data?.tunnel.running && data?.tunnel.url ? data.tunnel.url : origin || "http://localhost:20128";
  const maxModelTokens = Math.max(1, ...(data?.model_usage.map((m) => m.tokens) || [1]));

  const formatRelative = (iso: string): string => {
    const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
    if (diffSec < 60) return `${diffSec}s ago`;
    const mins = Math.floor(diffSec / 60);
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return `${Math.floor(hrs / 24)}d ago`;
  };

  const parseTrace = (raw?: string | null): string[] => {
    if (!raw) return [];
    try {
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr.map(String) : [];
    } catch {
      return [];
    }
  };

  return (
    <div className="space-y-5">
      <div className="relay-surface rounded-xl p-5">
        <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
          <div className="flex items-center gap-2.5">
            <span className="h-2 w-2 rounded-full bg-mint" />
            <h2 className="text-sm font-semibold text-ink">
              {data?.tunnel.running && data.tunnel.url ? t.tunnelRunning : t.quickEndpoint}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex items-center rounded-lg bg-canvas border border-edge p-0.5 text-[11px]">
              <span className="px-2 text-ash">{t.autoRefreshLabel}</span>
              {([0, 5, 15] as const).map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => onAutoRefreshChange(sec)}
                  className={`px-2 py-1 rounded-md font-mono transition-colors ${
                    autoRefreshSec === sec
                      ? "bg-muted text-ink font-medium"
                      : "text-ash hover:text-ink"
                  }`}
                >
                  {sec === 0 ? "Off" : `${sec}s`}
                </button>
              ))}
            </div>
            <Button3D variant="neutral" size="sm" onClick={onRefresh}>
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{t.refreshBtn}</span>
            </Button3D>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="rounded-lg bg-canvas border border-edge px-3.5 py-2.5 flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="text-[11px] text-ash">OpenAI Base URL</div>
              <div className="font-mono text-xs text-ink truncate mt-0.5">{`${base}/v1`}</div>
            </div>
            <Button3D
              variant="neutral"
              size="sm"
              onClick={() => copyText("openai", `${base}/v1`)}
              className="shrink-0"
              aria-label="Copy OpenAI Base URL"
            >
              {copiedId === "openai" ? <Check className="h-3.5 w-3.5 text-mint" /> : <Copy className="h-3.5 w-3.5" />}
            </Button3D>
          </div>

          <div className="rounded-lg bg-canvas border border-edge px-3.5 py-2.5 flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="text-[11px] text-ash">Anthropic Messages</div>
              <div className="font-mono text-xs text-ink truncate mt-0.5">{`${base}/v1/messages`}</div>
            </div>
            <Button3D
              variant="neutral"
              size="sm"
              onClick={() => copyText("anthropic", `${base}/v1/messages`)}
              className="shrink-0"
              aria-label="Copy Anthropic Endpoint"
            >
              {copiedId === "anthropic" ? <Check className="h-3.5 w-3.5 text-mint" /> : <Copy className="h-3.5 w-3.5" />}
            </Button3D>
          </div>
        </div>
      </div>

      {data?.cooldowns && data.cooldowns.length > 0 ? (
        <div className="rounded-xl bg-ambermute/10 border border-ambermute/30 px-4 py-3 flex items-center justify-between gap-3 flex-wrap text-xs">
          <div className="flex items-center gap-2 text-ambermute font-medium">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span className="tabular-nums">
              {data.cooldowns.length} {t.cooldownTitle}:{" "}
              {data.cooldowns.map((c) => `${c.providerName} (#${c.keyIndex + 1}, ${c.remainingSec}s)`).join(" · ")}
            </span>
          </div>
          <Button3D variant="neutral" size="sm" onClick={onRefresh}>
            {t.refreshBtn}
          </Button3D>
        </div>
      ) : null}

      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="inline-flex items-center rounded-control bg-surface border border-edge p-1 gap-0.5">
          {(
            [
              ["today", "Today"],
              ["24h", "24h"],
              ["7d", "7D"],
              ["30d", "30D"],
              ["all", "All"]
            ] as Array<[UsageRange, string]>
          ).map(([val, lbl]) => (
            <button
              key={val}
              type="button"
              onClick={() => onUsageRangeChange(val)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                usageRange === val
                  ? "bg-muted text-ink border border-edge"
                  : "text-ash hover:text-ink border border-transparent"
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
        <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-ash">
          <span className={`h-2 w-2 rounded-full ${sseConnected ? "bg-mint" : "bg-ash/40"}`} />
          <span>{sseConnected ? "Real-Time SSE" : "Reconnecting"}</span>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relay-surface rounded-panel p-4">
          <div className="flex items-center justify-between text-ash text-[11px] uppercase tracking-wide">
            <span>{t.totalRequests}</span>
            <Activity className="h-3.5 w-3.5 text-ash" />
          </div>
          <div className="font-display text-2xl font-semibold text-ink mt-2 tabular-nums">
            {(data?.totals.total_requests || 0).toLocaleString()}
          </div>
          <div className="text-[11px] text-ash mt-1 tabular-nums">
            {data?.totals.active_keys || 0} keys · {data?.totals.active_providers || 0} prov
          </div>
        </div>

        <div className="relay-surface rounded-panel p-4">
          <div className="flex items-center justify-between text-ash text-[11px] uppercase tracking-wide">
            <span>Input Tokens</span>
            <Cpu className="h-3.5 w-3.5 text-ambermute" />
          </div>
          <div className="font-display text-2xl font-semibold text-ambermute mt-2 tabular-nums">
            {(data?.totals.total_input_tokens ?? data?.totals.total_tokens ?? 0).toLocaleString()}
          </div>
          {data?.totals.total_saved_tokens ? (
            <div className="text-[11px] font-mono text-mint mt-1 tabular-nums">
              -{data.totals.total_saved_tokens.toLocaleString()} RTK saved
            </div>
          ) : null}
        </div>

        <div className="relay-surface rounded-panel p-4">
          <div className="flex items-center justify-between text-ash text-[11px] uppercase tracking-wide">
            <span>Cached</span>
            <DatabaseZap className="h-3.5 w-3.5 text-slateaccent" />
          </div>
          <div className="font-display text-2xl font-semibold text-slateaccent mt-2 tabular-nums">
            {(data?.totals.total_cached_tokens ?? 0).toLocaleString()}
          </div>
          <div className="text-[11px] text-ash mt-1 tabular-nums">
            {(data?.totals.cache_hits || 0).toLocaleString()} hits
          </div>
        </div>

        <div className="relay-surface rounded-panel p-4">
          <div className="flex items-center justify-between text-ash text-[11px] uppercase tracking-wide">
            <span>Output Tokens</span>
            <KeyRound className="h-3.5 w-3.5 text-mint" />
          </div>
          <div className="font-display text-2xl font-semibold text-mint mt-2 tabular-nums">
            {(data?.totals.total_output_tokens ?? 0).toLocaleString()}
          </div>
          <div className="text-[11px] text-ash mt-1 tabular-nums">
            avg {data?.totals.avg_latency || 0} ms
          </div>
        </div>

        <div className="relay-surface rounded-panel p-4 col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between text-ash text-[11px] uppercase tracking-wide">
            <span>{t.estimatedCost}</span>
            <DollarSign className="h-3.5 w-3.5 text-ambermute" />
          </div>
          <div className="font-display text-2xl font-semibold text-ink mt-2 tabular-nums">
            ~${(data?.totals.total_estimated_cost_usd || 0).toFixed(4)}
          </div>
          <div className="text-[11px] text-ash mt-1">Estimated</div>
        </div>
      </div>

      <Topology3D
        providers={providers}
        cooldowns={data?.cooldowns || []}
        activeKeys={data?.totals.active_keys || 0}
        tunnelRunning={Boolean(data?.tunnel.running)}
        totalRequests={data?.totals.total_requests || 0}
        sseConnected={sseConnected}
        liveEvent={liveEvent}
      />

      <UsageTrafficChart
        logs={data?.recent_logs || []}
        title={`${t.totalTokens} & Latency`}
        emptyText={t.noUsageYet}
      />

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        <div className="lg:col-span-2 relay-surface rounded-xl p-5">
          <h3 className="text-sm font-semibold text-ink flex items-center gap-2 mb-4">
            <Layers className="h-4 w-4 text-ash" />
            {t.modelBreakdown}
          </h3>

          {!data || data.model_usage.length === 0 ? (
            <p className="text-xs text-ash py-6">{t.noUsageYet}</p>
          ) : (
            <div className="space-y-3.5">
              {data.model_usage.map((m) => {
                const pct = Math.max(4, Math.round((m.tokens / maxModelTokens) * 100));
                return (
                  <div key={m.model} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-mono text-ink truncate">{m.model}</span>
                      <span className="text-ash tabular-nums shrink-0">
                        {m.tokens.toLocaleString()} tok · {m.requests} req
                        {m.estimated_cost_usd ? ` · $${m.estimated_cost_usd.toFixed(4)}` : ""}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-canvas border border-edge overflow-hidden">
                      <div
                        className="h-full rounded-full bg-ink/80 transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-3 relay-surface rounded-xl p-5 overflow-hidden">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h3 className="text-sm font-semibold text-ink">{t.recentActivity}</h3>
            <a href="/api/admin/logs/export" download>
              <Button3D variant="neutral" size="sm">
                <Download className="h-3.5 w-3.5" />
                <span>{t.exportCsvBtn}</span>
              </Button3D>
            </a>
          </div>
          {!data || data.recent_logs.length === 0 ? (
            <p className="text-xs text-ash py-6">{t.noUsageYet}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-edge text-ash">
                    <th className="pb-2.5 pr-2 font-medium">Model</th>
                    <th className="pb-2.5 px-1.5 font-medium text-right whitespace-nowrap">In / Out</th>
                    <th className="pb-2.5 pl-1.5 font-medium text-right whitespace-nowrap">When</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-edge/60 tabular-nums">
                  {data.recent_logs.slice(0, 10).map((log) => (
                    <tr
                      key={log.id}
                      onClick={() => {
                        if (!inspectLoading) void openInspector(log.id);
                      }}
                      className="text-ink/90 hover:bg-muted/40 transition-colors cursor-pointer"
                      title="Tap to inspect request payload"
                    >
                      <td className="py-2.5 pr-2 max-w-[130px] sm:max-w-[250px]">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`h-2 w-2 rounded-full shrink-0 ${
                              log.status_code < 400 ? "bg-mint" : "bg-coral"
                            }`}
                          />
                          <span className="font-mono text-[11px] truncate text-ink">{log.model}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-1.5 font-mono text-[10px] sm:text-[11px] text-right whitespace-nowrap">
                        {log.cached ? (
                          <span className="text-mint">CACHE</span>
                        ) : (
                          <span>
                            <span className="text-ambermute">{(log.prompt_tokens ?? 0).toLocaleString()}↑</span>{" "}
                            <span className="text-mint">{(log.completion_tokens ?? log.total_tokens).toLocaleString()}↓</span>
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pl-1.5 text-ash text-[10px] sm:text-[11px] text-right whitespace-nowrap">
                        {formatRelative(log.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <Modal
        open={inspectLog !== null}
        onClose={() => setInspectLog(null)}
        title={inspectLog ? `Request #${inspectLog.id} · ${inspectLog.model}` : "Debug Inspector"}
        subtitle={inspectLog ? `${inspectLog.created_at} · IP ${inspectLog.client_ip}` : undefined}
        maxWidthClass="max-w-2xl"
      >
        {inspectLog ? (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums">
              <div className="rounded-lg bg-canvas border border-edge p-2.5">
                <div className="text-[10px] text-ash">Status</div>
                <div className={`font-mono font-semibold mt-0.5 ${inspectLog.status_code < 400 ? "text-mint" : "text-coral"}`}>
                  HTTP {inspectLog.status_code}
                </div>
              </div>
              <div className="rounded-lg bg-canvas border border-edge p-2.5">
                <div className="text-[10px] text-ash">Latency</div>
                <div className="font-mono font-semibold text-ink mt-0.5">{inspectLog.latency_ms} ms</div>
              </div>
              <div className="rounded-lg bg-canvas border border-edge p-2.5">
                <div className="text-[10px] text-ash">Tokens</div>
                <div className="font-mono font-semibold text-ink mt-0.5">{inspectLog.total_tokens.toLocaleString()}</div>
              </div>
              <div className="rounded-lg bg-canvas border border-edge p-2.5">
                <div className="text-[10px] text-ash">Token Saver</div>
                <div className="font-mono font-semibold text-mint mt-0.5">
                  -{(inspectLog.saved_tokens || 0).toLocaleString()} tok
                </div>
              </div>
            </div>

            {parseTrace(inspectLog.fallback_trace).length > 0 ? (
              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-ash">Fallback &amp; Routing Trace</div>
                <div className="flex flex-wrap gap-1.5">
                  {parseTrace(inspectLog.fallback_trace).map((step, i) => (
                    <span
                      key={i}
                      className="rounded-md bg-canvas border border-edge px-2 py-1 font-mono text-[11px] text-ink"
                    >
                      {`${i + 1}. ${step}`}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <div className="text-[11px] font-medium text-ash">Request Payload</div>
              <pre className="rounded-lg bg-canvas border border-edge p-3 font-mono text-[11px] text-ink/90 overflow-x-auto max-h-48 whitespace-pre-wrap break-all">
                {inspectLog.request_payload || "Debug logging was disabled for this request."}
              </pre>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-medium text-ash">Response Payload</div>
              <pre className="rounded-lg bg-canvas border border-edge p-3 font-mono text-[11px] text-ink/90 overflow-x-auto max-h-48 whitespace-pre-wrap break-all">
                {inspectLog.response_payload || "Debug logging was disabled for this request."}
              </pre>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
