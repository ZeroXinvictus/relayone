"use client";

import { useMemo, useState } from "react";
import { BarChart3 } from "lucide-react";
import type { OverviewData } from "./types";

type UsageTrafficChartProps = {
  logs: OverviewData["recent_logs"];
  title: string;
  emptyText: string;
};

export function UsageTrafficChart({ logs, title, emptyText }: UsageTrafficChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const series = useMemo(() => {
    const items = [...logs].slice(0, 20).reverse();
    return items.map((log, idx) => ({
      idx,
      model: log.model,
      tokens: log.cached ? 0 : log.total_tokens,
      rawTokens: log.total_tokens,
      latency: log.latency_ms,
      cached: Boolean(log.cached),
      status: log.status_code,
      time: log.created_at ? log.created_at.slice(11, 19) : `#${idx + 1}`
    }));
  }, [logs]);

  const maxTokens = Math.max(100, ...series.map((s) => s.rawTokens));
  const width = 560;
  const height = 160;
  const padX = 16;
  const padY = 18;
  const usableW = width - padX * 2;
  const usableH = height - padY * 2;

  const points = series.map((item, i) => {
    const x = series.length > 1 ? padX + (i / (series.length - 1)) * usableW : width / 2;
    const y = padY + usableH - (item.rawTokens / maxTokens) * usableH;
    return { x, y, item };
  });

  const linePath = points
    .map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(" ");

  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(height - padY).toFixed(1)} L ${points[0].x.toFixed(1)} ${(height - padY).toFixed(1)} Z`
      : "";

  const activePoint = hoveredIdx !== null ? points[hoveredIdx] : points[points.length - 1] || null;

  return (
    <div className="relay-surface rounded-xl p-5 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-ash" />
          <span>{title}</span>
        </h3>
        {activePoint ? (
          <div className="text-[11px] font-mono text-ash tabular-nums flex items-center gap-2">
            <span className="text-ink">{activePoint.item.model}</span>
            <span>·</span>
            <span className={activePoint.item.cached ? "text-mint" : "text-ink"}>
              {activePoint.item.cached ? "CACHE (0 tok)" : `${activePoint.item.rawTokens.toLocaleString()} tok`}
            </span>
            <span>·</span>
            <span>{activePoint.item.latency} ms</span>
          </div>
        ) : null}
      </div>

      {series.length === 0 ? (
        <div className="h-[160px] rounded-lg bg-canvas border border-edge flex items-center justify-center text-xs text-ash">
          {emptyText}
        </div>
      ) : (
        <div className="rounded-lg bg-canvas border border-edge p-2 overflow-hidden">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-auto min-h-[140px] block"
            preserveAspectRatio="xMidYMid meet"
            onMouseLeave={() => setHoveredIdx(null)}
          >
            <defs>
              <linearGradient id="relayTokenArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#9fd3ae" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#9fd3ae" stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {[0.25, 0.5, 0.75].map((ratio) => {
              const gy = padY + usableH * ratio;
              return (
                <line
                  key={ratio}
                  x1={padX}
                  y1={gy}
                  x2={width - padX}
                  y2={gy}
                  stroke="#32343b"
                  strokeDasharray="3 3"
                  strokeWidth="1"
                />
              );
            })}

            {areaPath ? <path d={areaPath} fill="url(#relayTokenArea)" /> : null}
            {linePath ? (
              <path
                d={linePath}
                fill="none"
                stroke="#9fd3ae"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ) : null}

            {points.map((pt, idx) => (
              <g key={idx}>
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={hoveredIdx === idx ? 4.5 : 2.8}
                  fill={pt.item.status >= 400 ? "#f08a8f" : pt.item.cached ? "#9db0ff" : "#9fd3ae"}
                  stroke="#202126"
                  strokeWidth="1.5"
                />
                <rect
                  x={pt.x - 12}
                  y={0}
                  width={24}
                  height={height}
                  fill="transparent"
                  onMouseEnter={() => setHoveredIdx(idx)}
                />
              </g>
            ))}
          </svg>
        </div>
      )}
    </div>
  );
}
