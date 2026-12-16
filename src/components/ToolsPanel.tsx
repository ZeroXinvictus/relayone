"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ArrowLeft, Check, ChevronRight, Code2, Copy, Wrench } from "lucide-react";
import { BrandLogo } from "./BrandLogo";
import type { Dict } from "@/lib/i18n";
import { Button3D } from "./Button3D";
import type { ApiKeyItem } from "./types";

type AgentDef = {
  id: string;
  name: string;
  category: string;
  protocol: "Anthropic Native" | "OpenAI Compatible";
  badge: "Ready" | "Guide";
  summaryId: string;
  summaryEn: string;
  installCmd: string;
  configLabel: string;
  buildConfig: (baseUrl: string, apiKey: string) => string;
};

const AGENTS: AgentDef[] = [
  {
    id: "claude-code",
    name: "Claude Code",
    category: "CLI Agent",
    protocol: "Anthropic Native",
    badge: "Ready",
    summaryId: "Agent coding resmi Anthropic — terhubung langsung ke /v1/messages RelayOne.",
    summaryEn: "Anthropic terminal coding agent — connects directly to RelayOne /v1/messages.",
    installCmd: "npm install -g @anthropic-ai/claude-code",
    configLabel: "Shell Environment (~/.bashrc or ~/.zshrc)",
    buildConfig: (base, key) =>
      `export ANTHROPIC_BASE_URL="${base}"\nexport ANTHROPIC_AUTH_TOKEN="${key}"\nexport ANTHROPIC_MODEL="<YOUR_MODEL_ID>"\nclaude`
  },
  {
    id: "opencode",
    name: "OpenCode",
    category: "CLI Agent",
    protocol: "OpenAI Compatible",
    badge: "Ready",
    summaryId: "Agent terminal open-source multi-provider dengan konfigurasi JSON.",
    summaryEn: "Open-source multi-provider terminal coding agent with JSON config.",
    installCmd: "npm install -g opencode-ai",
    configLabel: "~/.config/opencode/opencode.json",
    buildConfig: (base, key) =>
      JSON.stringify(
        {
          $schema: "https://opencode.ai/config.json",
          provider: {
            relayone: {
              npm: "@ai-sdk/openai-compatible",
              name: "RelayOne",
              options: {
                baseURL: `${base}/v1`,
                apiKey: key
              },
              models: {
                "<YOUR_MODEL_ID>": {
                  name: "<YOUR_MODEL_ID>"
                }
              }
            }
          },
          model: "relayone/<YOUR_MODEL_ID>"
        },
        null,
        2
      )
  },
  {
    id: "codex",
    name: "OpenAI Codex CLI / App",
    category: "CLI Agent",
    protocol: "OpenAI Compatible",
    badge: "Ready",
    summaryId: "Agent coding terminal OpenAI dengan dukungan custom Base URL.",
    summaryEn: "OpenAI terminal coding agent supporting custom OpenAI-compatible gateways.",
    installCmd: "npm install -g @openai/codex",
    configLabel: "Terminal Command",
    buildConfig: (base, key) =>
      `export OPENAI_BASE_URL="${base}/v1"\nexport OPENAI_API_KEY="${key}"\ncodex --model "<YOUR_MODEL_ID>"`
  },
  {
    id: "cursor",
    name: "Cursor",
    category: "AI Editor",
    protocol: "OpenAI Compatible",
    badge: "Guide",
    summaryId: "Override OpenAI Base URL langsung di pengaturan Models Cursor.",
    summaryEn: "Override the OpenAI Base URL inside Cursor Settings → Models.",
    installCmd: "Download from https://cursor.com",
    configLabel: "Cursor Settings → Models → Override OpenAI Base URL",
    buildConfig: (base, key) =>
      `OpenAI Base URL : ${base}/v1\nOpenAI API Key  : ${key}\nCustom Model    : <YOUR_MODEL_ID>`
  },
  {
    id: "cline",
    name: "Cline / Roo Code",
    category: "VS Code Extension",
    protocol: "OpenAI Compatible",
    badge: "Guide",
    summaryId: "Ekstensi AI coding otonom di VS Code dengan mode OpenAI Compatible.",
    summaryEn: "Autonomous VS Code coding extension using OpenAI Compatible provider mode.",
    installCmd: "code --install-extension saoudrizwan.claude-dev",
    configLabel: "Extension Settings → API Provider: OpenAI Compatible",
    buildConfig: (base, key) =>
      `API Provider : OpenAI Compatible\nBase URL     : ${base}/v1\nAPI Key      : ${key}\nModel ID     : <YOUR_MODEL_ID>`
  },
  {
    id: "hermes",
    name: "Hermes Agent",
    category: "CLI Agent",
    protocol: "OpenAI Compatible",
    badge: "Ready",
    summaryId: "Agent AI otonom dari Nous Research dengan dukungan custom gateway.",
    summaryEn: "Self-improving autonomous CLI agent by Nous Research with custom gateway support.",
    installCmd: "curl -fsSL https://hermesagent.com/install.sh | bash",
    configLabel: "Terminal Configuration (hermes config)",
    buildConfig: (base, key) =>
      `hermes config set model.provider custom\nhermes config set model.base_url "${base}/v1"\nhermes config set model.default "<YOUR_MODEL_ID>"\nexport OPENAI_API_KEY="${key}"\nhermes`
  },
  {
    id: "aider",
    name: "Aider",
    category: "CLI Agent",
    protocol: "OpenAI Compatible",
    badge: "Ready",
    summaryId: "Pair-programmer AI berbasis Git di terminal Python.",
    summaryEn: "Git-native AI pair programmer in your terminal.",
    installCmd: "pip install aider-chat",
    configLabel: "Terminal Command",
    buildConfig: (base, key) =>
      `export OPENAI_API_BASE="${base}/v1"\nexport OPENAI_API_KEY="${key}"\naider --model openai/<YOUR_MODEL_ID>`
  }
];

type ToolsPanelProps = {
  keys: ApiKeyItem[];
  origin: string;
  tunnelUrl: string | null;
  lang: "id" | "en";
  t: Dict;
};

export function ToolsPanel({ keys, origin, tunnelUrl, lang, t }: ToolsPanelProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedKeyId, setSelectedKeyId] = useState<string>(keys[0]?.id || "");
  const [copiedId, setCopiedId] = useState<string>("");
  const detailRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!selectedKeyId && keys.length > 0) {
      setSelectedKeyId(keys[0].id);
    }
  }, [keys, selectedKeyId]);

  useEffect(() => {
    if (selectedId && detailRef.current) {
      gsap.fromTo(
        detailRef.current,
        { opacity: 0, y: 10 },
        { opacity: 1, y: 0, duration: 0.28, ease: "power2.out" }
      );
    }
  }, [selectedId]);

  const activeBase = (tunnelUrl || origin || "http://localhost:20128").replace(/\/+$/, "");
  const activeKeyObj = keys.find((k) => k.id === selectedKeyId) || keys[0];
  const activeKeyValue = activeKeyObj?.key_value || "r1_sk_YOUR_API_KEY";
  const selectedAgent = AGENTS.find((a) => a.id === selectedId) || null;
  const hasKey = keys.length > 0;

  const copyText = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      setTimeout(() => setCopiedId(""), 1600);
    } catch {
      setCopiedId("");
    }
  };

  if (selectedAgent) {
    const configText = selectedAgent.buildConfig(activeBase, activeKeyValue);
    return (
      <div ref={detailRef} className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <Button3D variant="neutral" size="sm" onClick={() => setSelectedId(null)}>
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{t.toolsBack}</span>
          </Button3D>

          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs text-ash shrink-0">{t.toolsSelectKey}:</span>
            {keys.length > 0 ? (
              <select
                value={selectedKeyId}
                onChange={(e) => setSelectedKeyId(e.target.value)}
                className="relay-input rounded-control px-3 py-1.5 text-xs font-mono max-w-[220px]"
              >
                {keys.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.name}
                  </option>
                ))}
              </select>
            ) : (
              <span className="text-xs text-ambermute">{t.toolsNoKey}</span>
            )}
          </div>
        </div>

        <div className="relay-surface rounded-panel p-5 space-y-2">
          <div className="flex items-center gap-3">
            <BrandLogo brand={selectedAgent.name} size="lg" />
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold text-ink">{selectedAgent.name}</h2>
              <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                <span className="rounded-md bg-muted border border-edge px-2 py-0.5 text-[11px] text-ash">
                  {selectedAgent.category}
                </span>
                <span className="rounded-md bg-mint/15 text-mint px-2 py-0.5 text-[11px] font-medium">
                  {selectedAgent.protocol}
                </span>
              </div>
            </div>
          </div>
          <p className="text-xs text-ash pt-1 leading-relaxed">
            {lang === "id" ? selectedAgent.summaryId : selectedAgent.summaryEn}
          </p>
        </div>

        <div className="relay-surface rounded-panel p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-ink flex items-center gap-2">
              <Wrench className="h-3.5 w-3.5 text-slateaccent" />
              {t.toolsHowToInstall}
            </h3>
            <Button3D
              variant="neutral"
              size="sm"
              onClick={() => copyText("install", selectedAgent.installCmd)}
            >
              {copiedId === "install" ? (
                <Check className="h-3.5 w-3.5 text-mint" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span>{copiedId === "install" ? t.copied : t.copy}</span>
            </Button3D>
          </div>
          <pre className="rounded-control bg-canvas border border-edge p-3 text-xs font-mono text-ink overflow-x-auto">
            {selectedAgent.installCmd}
          </pre>
        </div>

        <div className="relay-surface rounded-panel p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h3 className="text-xs font-semibold text-ink flex items-center gap-2">
                <Code2 className="h-3.5 w-3.5 text-mint" />
                {t.toolsConfigTitle}
              </h3>
              <p className="text-[11px] text-ash mt-0.5 font-mono">{selectedAgent.configLabel}</p>
            </div>
            <Button3D variant="mint" size="sm" onClick={() => copyText("config", configText)}>
              {copiedId === "config" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedId === "config" ? t.copied : t.copy}</span>
            </Button3D>
          </div>

          <pre className="rounded-control bg-canvas border border-edge p-3.5 text-xs font-mono text-ink/95 overflow-x-auto leading-relaxed">
            {configText}
          </pre>

          <div className="rounded-control bg-muted/70 border border-edge px-3 py-2 text-xs text-ash">
            {t.toolsModelNote}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
        {AGENTS.map((agent) => {
          const isReady = agent.badge === "Ready" && hasKey;
          return (
            <button
              key={agent.id}
              type="button"
              onClick={() => setSelectedId(agent.id)}
              className="w-full text-left relay-surface rounded-control px-4 py-3.5 flex items-center justify-between gap-3 hover:border-slateaccent/50 transition-colors group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <BrandLogo brand={agent.name} size="md" />
                <div className="min-w-0">
                  <div className="font-semibold text-sm text-ink truncate">{agent.name}</div>
                  <div className="mt-1">
                    {isReady ? (
                      <span className="inline-block rounded-md bg-mint/15 text-mint px-2 py-0.5 text-[11px] font-medium">
                        Connected
                      </span>
                    ) : agent.badge === "Guide" ? (
                      <span className="inline-block rounded-md bg-slateaccent/15 text-slateaccent px-2 py-0.5 text-[11px] font-medium">
                        Guide
                      </span>
                    ) : (
                      <span className="inline-block rounded-md bg-muted border border-edge text-ash px-2 py-0.5 text-[11px]">
                        Setup
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-ash group-hover:text-ink shrink-0 transition-colors" />
            </button>
          );
        })}
      </div>
    </div>
  );
}
