"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ArrowLeft, Check, Code2, Copy, Wrench } from "lucide-react";
import { BrandLogo } from "./BrandLogo";
import type { Dict } from "@/lib/i18n";
import { Button3D } from "./Button3D";
import type { ApiKeyItem } from "./types";

type AgentDef = {
  id: string;
  name: string;
  category: string;
  protocol: "Anthropic Native" | "OpenAI Compatible";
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
    name: "OpenAI Codex CLI",
    category: "CLI Agent",
    protocol: "OpenAI Compatible",
    summaryId: "Agent coding terminal OpenAI dengan dukungan custom Base URL.",
    summaryEn: "OpenAI terminal coding agent supporting custom OpenAI-compatible gateways.",
    installCmd: "npm install -g @openai/codex",
    configLabel: "Terminal Command",
    buildConfig: (base, key) =>
      `export OPENAI_BASE_URL="${base}/v1"\nexport OPENAI_API_KEY="${key}"\ncodex --model "<YOUR_MODEL_ID>"`
  },
  {
    id: "hermes",
    name: "Hermes Agent",
    category: "CLI Agent (Nous Research)",
    protocol: "OpenAI Compatible",
    summaryId: "Agent AI otonom dari Nous Research dengan learning loop & dukungan custom gateway.",
    summaryEn: "Self-improving autonomous CLI agent by Nous Research with custom gateway support.",
    installCmd: "curl -fsSL https://hermesagent.com/install.sh | bash",
    configLabel: "Terminal Configuration (hermes config)",
    buildConfig: (base, key) =>
      `hermes config set model.provider custom\nhermes config set model.base_url "${base}/v1"\nhermes config set model.default "<YOUR_MODEL_ID>"\nexport OPENAI_API_KEY="${key}"\nhermes`
  },
  {
    id: "cline",
    name: "Cline / Roo Code",
    category: "VS Code Extension",
    protocol: "OpenAI Compatible",
    summaryId: "Ekstensi AI coding otonom di VS Code dengan mode OpenAI Compatible.",
    summaryEn: "Autonomous VS Code coding extension using OpenAI Compatible provider mode.",
    installCmd: "code --install-extension saoudrizwan.claude-dev",
    configLabel: "Extension Settings → API Provider: OpenAI Compatible",
    buildConfig: (base, key) =>
      `API Provider : OpenAI Compatible\nBase URL     : ${base}/v1\nAPI Key      : ${key}\nModel ID     : <YOUR_MODEL_ID>`
  },
  {
    id: "cursor",
    name: "Cursor IDE",
    category: "AI Editor",
    protocol: "OpenAI Compatible",
    summaryId: "Override OpenAI Base URL langsung di pengaturan Models Cursor.",
    summaryEn: "Override the OpenAI Base URL inside Cursor Settings → Models.",
    installCmd: "Download from https://cursor.com",
    configLabel: "Cursor Settings → Models → Override OpenAI Base URL",
    buildConfig: (base, key) =>
      `OpenAI Base URL : ${base}/v1\nOpenAI API Key  : ${key}\nCustom Model    : <YOUR_MODEL_ID>`
  },
  {
    id: "aider",
    name: "Aider",
    category: "CLI Agent",
    protocol: "OpenAI Compatible",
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
        { opacity: 0, y: 12 },
        { opacity: 1, y: 0, duration: 0.36, ease: "power2.out" }
      );
    }
  }, [selectedId]);

  const activeBase = (tunnelUrl || origin || "http://localhost:20128").replace(/\/+$/, "");
  const activeKeyObj = keys.find((k) => k.id === selectedKeyId) || keys[0];
  const activeKeyValue = activeKeyObj?.key_value || "r1_sk_YOUR_API_KEY";
  const selectedAgent = AGENTS.find((a) => a.id === selectedId) || null;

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
      <div ref={detailRef} className="space-y-5">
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
                className="relay-input rounded-xl px-3 py-1.5 text-xs font-mono max-w-[220px]"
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

        <div className="relay-surface rounded-2xl p-6 space-y-2">
          <div className="flex items-center gap-2.5 flex-wrap">
            <BrandLogo brand={selectedAgent.name} size="lg" />
            <div className="min-w-0">
              <h2 className="font-display text-xl font-bold text-ink">{selectedAgent.name}</h2>
              <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                <span className="rounded-md bg-muted border border-edge px-2 py-0.5 text-[11px] text-ash">
                  {selectedAgent.category}
                </span>
                <span className="rounded-md bg-mint/15 text-mint px-2 py-0.5 text-[11px] font-medium">
                  {selectedAgent.protocol}
                </span>
              </div>
            </div>
          </div>
          <p className="text-xs text-ash pt-2 leading-relaxed">
            {lang === "id" ? selectedAgent.summaryId : selectedAgent.summaryEn}
          </p>
        </div>

        <div className="relay-surface rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
              <Wrench className="h-4 w-4 text-slateaccent" />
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
          <pre className="rounded-xl bg-canvas border border-edge p-3.5 text-xs font-mono text-ink overflow-x-auto">
            {selectedAgent.installCmd}
          </pre>
        </div>

        <div className="relay-surface rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
                <Code2 className="h-4 w-4 text-mint" />
                {t.toolsConfigTitle}
              </h3>
              <p className="text-[11px] text-ash mt-0.5 font-mono">{selectedAgent.configLabel}</p>
            </div>
            <Button3D variant="mint" size="sm" onClick={() => copyText("config", configText)}>
              {copiedId === "config" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedId === "config" ? t.copied : t.copy}</span>
            </Button3D>
          </div>

          <pre className="rounded-xl bg-canvas border border-edge p-4 text-xs font-mono text-ink/95 overflow-x-auto leading-relaxed">
            {configText}
          </pre>

          <div className="rounded-xl bg-muted/70 border border-edge px-3.5 py-2.5 text-xs text-ash">
            {t.toolsModelNote}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="relay-surface rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-ink">{t.toolsTitle}</h2>
          <p className="text-xs text-ash mt-1 leading-relaxed max-w-xl">{t.toolsSubtitle}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs text-ash">{t.toolsSelectKey}:</span>
          {keys.length > 0 ? (
            <select
              value={selectedKeyId}
              onChange={(e) => setSelectedKeyId(e.target.value)}
              className="relay-input rounded-xl px-3 py-2 text-xs font-mono max-w-[200px]"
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

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {AGENTS.map((agent) => (
          <button
            key={agent.id}
            type="button"
            onClick={() => setSelectedId(agent.id)}
            className="text-left relay-surface rounded-2xl p-5 space-y-3 hover:border-slateaccent/60 transition-all duration-200 flex flex-col justify-between"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <BrandLogo brand={agent.name} size="md" />
                <span className="rounded-md bg-muted border border-edge px-2 py-0.5 text-[11px] text-ash">
                  {agent.category}
                </span>
              </div>
              <div>
                <div className="font-semibold text-ink text-sm">{agent.name}</div>
                <p className="text-xs text-ash mt-1 leading-relaxed">
                  {lang === "id" ? agent.summaryId : agent.summaryEn}
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-edge/70 flex items-center justify-between text-xs">
              <span className="text-mint font-medium">{agent.protocol}</span>
              <span className="text-slateaccent font-medium">{t.toolsOpenGuide}</span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
