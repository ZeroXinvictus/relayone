"use client";

import { useEffect, useMemo, useState } from "react";
import { Maximize2, Minus, Plus } from "lucide-react";
import { BrandLogo } from "./BrandLogo";
import { RelayCanvas3D } from "./RelayCanvas3D";
import type { CooldownItem, GatewayLiveEvent, ProviderItem } from "./types";

type Topology3DProps = {
  providers: ProviderItem[];
  cooldowns: CooldownItem[];
  activeKeys: number;
  tunnelRunning: boolean;
  totalRequests: number;
  sseConnected?: boolean;
  liveEvent?: GatewayLiveEvent | null;
};

type NodeState = "active" | "error" | "idle";

export function Topology3D({
  providers,
  cooldowns,
  totalRequests,
  sseConnected = false,
  liveEvent = null
}: Topology3DProps) {
  const [zoom, setZoom] = useState(1);
  const [pulseCount, setPulseCount] = useState(0);

  useEffect(() => {
    if (liveEvent) {
      setPulseCount((c) => c + 1);
    }
  }, [liveEvent]);

  const cooldownIds = useMemo(() => new Set(cooldowns.map((c) => c.providerId)), [cooldowns]);

  const visibleNodes = useMemo(() => {
    const list = providers.slice(0, 6);
    const total = Math.max(1, list.length);
    const cx = 240;
    const cy = 140;
    const rx = 152;
    const ry = 92;

    return list.map((p, idx) => {
      const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / total;
      const x = cx + Math.cos(angle) * rx;
      const y = cy + Math.sin(angle) * ry;
      let state: NodeState = "idle";
      if (cooldownIds.has(p.id) || p.last_status === "offline") {
        state = "error";
      } else if (p.enabled && p.key_count > 0) {
        state = "active";
      }
      const isLiveHit = liveEvent?.providerId === p.id;
      return { provider: p, x, y, state, isLiveHit, idx };
    });
  }, [providers, cooldownIds, liveEvent]);

  const activeCount = visibleNodes.filter((n) => n.state === "active").length;

  const zoomIn = () => setZoom((z) => Math.min(1.4, Number((z + 0.15).toFixed(2))));
  const zoomOut = () => setZoom((z) => Math.max(0.75, Number((z - 0.15).toFixed(2))));
  const zoomReset = () => setZoom(1);

  return (
    <div className="relay-surface rounded-panel p-4 sm:p-5 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <span className={`h-2 w-2 rounded-full ${sseConnected ? "bg-mint animate-pulse" : "bg-ash/50"}`} />
          <h3 className="text-sm font-semibold text-ink">Live Routing Graph</h3>
        </div>
        <div className="font-mono text-[11px] text-ash tabular-nums">
          {sseConnected ? "SSE Live" : "Standby"} · {activeCount}/{providers.length} active
        </div>
      </div>

      <div className="relative h-[280px] sm:h-[310px] w-full rounded-control bg-canvas border border-edge overflow-hidden hero-grid">
        <RelayCanvas3D compact pulseSignal={pulseCount} className="absolute inset-0 z-0 opacity-75" />

        <div
          className="absolute inset-0 z-10 transition-transform duration-300 ease-out origin-center"
          style={{ transform: `scale(${zoom})` }}
        >
          <svg
            viewBox="0 0 480 280"
            preserveAspectRatio="xMidYMid meet"
            className="w-full h-full block"
          >
            {visibleNodes.map((node) => {
              const stroke =
                node.state === "active"
                  ? "#9fd3ae"
                  : node.state === "error"
                  ? "#f08a8f"
                  : "#9db0ff";
              const mx = (240 + node.x) / 2;
              const my = (140 + node.y) / 2 - (node.y < 140 ? 14 : -14);
              const pathD = `M 240 140 Q ${mx} ${my} ${node.x} ${node.y}`;
              return (
                <g key={`edge-${node.provider.id}`}>
                  <path
                    d={pathD}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={node.isLiveHit ? 2.5 : node.state === "active" ? 1.6 : 1.1}
                    strokeOpacity={node.state === "idle" ? 0.35 : 0.85}
                    className={node.state === "active" ? "relay-dash-active" : "relay-dash-idle"}
                  />
                  {node.state === "active" ? (
                    <circle r={node.isLiveHit ? "3.4" : "2.6"} fill="#9fd3ae">
                      <animateMotion dur={node.isLiveHit ? "1.3s" : "2.6s"} repeatCount="indefinite" path={pathD} />
                    </circle>
                  ) : null}
                </g>
              );
            })}
          </svg>

          <div
            className="absolute -translate-x-1/2 -translate-y-1/2"
            style={{ left: "50%", top: "50%" }}
          >
            <div className="relative">
              <span
                className="pointer-events-none absolute -inset-2 rounded-control border border-slateaccent/45 relay-pulse-ring"
                aria-hidden="true"
              />
              <div className="relative inline-flex items-center gap-2 rounded-control bg-surface/95 backdrop-blur-md border border-slateaccent/65 px-3 py-1.5 shadow-lg transition-transform duration-300 hover:scale-105">
                <img
                  src="/logos/relayone.png"
                  alt="RelayOne"
                  className="h-5 w-5 rounded border border-edge object-cover shrink-0"
                />
                <div className="leading-none">
                  <div className="text-[11px] font-bold text-ink">RelayOne</div>
                  <div className="text-[9px] font-mono text-ash mt-0.5 tabular-nums">
                    {totalRequests} req
                  </div>
                </div>
              </div>
            </div>
          </div>

          {visibleNodes.map((node) => {
            const leftPct = (node.x / 480) * 100;
            const topPct = (node.y / 280) * 100;
            const dotCls =
              node.state === "active"
                ? "bg-mint animate-pulse"
                : node.state === "error"
                ? "bg-coral"
                : "bg-ash/50";
            return (
              <div
                key={`node-${node.provider.id}`}
                className="absolute -translate-x-1/2 -translate-y-1/2"
                style={{ left: `${leftPct}%`, top: `${topPct}%` }}
              >
                <div
                  className="relay-float"
                  style={{ animationDelay: `${(node.idx * 0.55).toFixed(2)}s` }}
                >
                  <div
                    className={`inline-flex items-center gap-1.5 rounded-lg bg-surface/92 backdrop-blur-sm border px-2 py-1 shadow-md max-w-[124px] transition-all duration-300 hover:scale-105 ${
                      node.isLiveHit
                        ? "border-mint ring-2 ring-mint/25"
                        : node.state === "active"
                        ? "border-mint/45"
                        : node.state === "error"
                        ? "border-coral/50"
                        : "border-edge"
                    }`}
                  >
                    <BrandLogo brand={node.provider.name} size="sm" />
                    <span className="text-[10px] font-medium text-ink truncate">
                      {node.provider.name}
                    </span>
                    <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${dotCls}`} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="absolute left-2.5 bottom-2.5 z-20 flex flex-col rounded-lg bg-surface/95 backdrop-blur-sm border border-edge overflow-hidden shadow">
          <button
            type="button"
            onClick={zoomIn}
            className="p-1.5 text-ash hover:text-ink hover:bg-muted transition-colors border-b border-edge"
            aria-label="Zoom in"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={zoomOut}
            className="p-1.5 text-ash hover:text-ink hover:bg-muted transition-colors border-b border-edge"
            aria-label="Zoom out"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={zoomReset}
            className="p-1.5 text-ash hover:text-ink hover:bg-muted transition-colors"
            aria-label="Reset zoom"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="flex items-center gap-4 text-[11px] text-ash">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-mint" />
          Active
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-coral" />
          Error
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-ash/50" />
          Idle
        </span>
      </div>
    </div>
  );
}
