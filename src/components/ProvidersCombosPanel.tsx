"use client";

import { useMemo, useState } from "react";
import {
  Activity,
  AudioLines,
  Brain,
  Check,
  ChevronRight,
  Copy,
  Download,
  Eye,
  Info,
  Layers,
  Pencil,
  Play,
  Plus,
  Search,
  Trash2,
  X
} from "lucide-react";
import type { Dict } from "@/lib/i18n";
import { BrandLogo } from "./BrandLogo";
import { Button3D } from "./Button3D";
import { ConfirmDialog, Modal } from "./Modal";
import type { ComboItem, ComboStrategy, ProviderItem, ThinkingLevel } from "./types";

function hasVisionCapability(model: string): boolean {
  const m = model.toLowerCase();
  return (
    m.includes("gpt-4o") ||
    m.includes("gpt-4.1") ||
    m.includes("claude-3") ||
    m.includes("claude-4") ||
    m.includes("claude-sonnet") ||
    m.includes("claude-haiku") ||
    m.includes("gemini") ||
    m.includes("vision") ||
    m.includes("grok-2-vision") ||
    m.includes("grok-3") ||
    m.includes("qwen-vl") ||
    m.includes("mimo")
  );
}

function hasThinkingCapability(model: string): boolean {
  const m = model.toLowerCase();
  return (
    m.includes("o1") ||
    m.includes("o3") ||
    m.includes("r1") ||
    m.includes("reasoner") ||
    m.includes("thinking") ||
    m.includes("qwq") ||
    m.includes("gemini-2.5") ||
    m.includes("gemini-3") ||
    m.includes("claude-3-7") ||
    m.includes("claude-3.7") ||
    m.includes("claude-4") ||
    m.includes("claude-sonnet-4") ||
    m.includes("claude-sonnet-5")
  );
}

function matchesSmartQuery(text: string, query: string): boolean {
  const q = query.trim();
  if (!q) return true;
  const regexMatch = q.match(/^\/(.+)\/([gimsuy]*)$/);
  if (regexMatch) {
    try {
      const re = new RegExp(regexMatch[1], regexMatch[2] || "i");
      return re.test(text);
    } catch {
      return text.toLowerCase().includes(q.toLowerCase());
    }
  }
  const tokens = q.split(/\s+/).filter(Boolean);
  const lower = text.toLowerCase();
  for (const tok of tokens) {
    if ((tok.startsWith("-") || tok.startsWith("!")) && tok.length > 1) {
      const excl = tok.slice(1).toLowerCase();
      if (lower.includes(excl)) return false;
    } else if (!lower.includes(tok.toLowerCase())) {
      return false;
    }
  }
  return true;
}

type ProvidersPanelProps = {
  providers: ProviderItem[];
  t: Dict;
  onRefresh: () => void;
  onNotify: (msg: string) => void;
};

type AddModalMode = "openai" | "anthropic" | null;

export function ProvidersPanel({ providers, t, onRefresh, onNotify }: ProvidersPanelProps) {
  const [search, setSearch] = useState("");
  const [filterScope, setFilterScope] = useState<"all" | "custom" | "builtin">("all");
  const [addMode, setAddMode] = useState<AddModalMode>(null);
  const [detailProvider, setDetailProvider] = useState<ProviderItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProviderItem | null>(null);

  const [formName, setFormName] = useState("");
  const [formPrefix, setFormPrefix] = useState("");
  const [formApiType, setFormApiType] = useState<"chat_completions" | "responses">("chat_completions");
  const [formBaseUrl, setFormBaseUrl] = useState("");
  const [formApiKey, setFormApiKey] = useState("");
  const [formModelId, setFormModelId] = useState("");
  const [formCheckedModels, setFormCheckedModels] = useState<string[]>([]);
  const [formCheckState, setFormCheckState] = useState<{ ok: boolean; text: string } | null>(null);
  const [formChecking, setFormChecking] = useState(false);

  const [detailName, setDetailName] = useState("");
  const [detailPrefix, setDetailPrefix] = useState("");
  const [detailApiType, setDetailApiType] = useState<"chat_completions" | "responses">("chat_completions");
  const [detailBaseUrl, setDetailBaseUrl] = useState("");
  const [detailKeysText, setDetailKeysText] = useState("");
  const [detailModelsText, setDetailModelsText] = useState("");
  const [detailModelSearch, setDetailModelSearch] = useState("");
  const [detailEnabled, setDetailEnabled] = useState(true);

  const [checkingId, setCheckingId] = useState("");
  const [fetchingId, setFetchingId] = useState("");
  const [testingAll, setTestingAll] = useState(false);

  const openAddModal = (mode: "openai" | "anthropic") => {
    setAddMode(mode);
    setFormName("");
    setFormPrefix("");
    setFormApiType("chat_completions");
    setFormBaseUrl(mode === "anthropic" ? "https://api.anthropic.com/v1" : "https://api.openai.com/v1");
    setFormApiKey("");
    setFormModelId("");
    setFormCheckedModels([]);
    setFormCheckState(null);
  };

  const openDetailModal = (p: ProviderItem) => {
    setDetailProvider(p);
    setDetailName(p.name);
    setDetailPrefix(p.prefix || "");
    setDetailApiType(p.api_type || "chat_completions");
    setDetailBaseUrl(p.base_url);
    setDetailKeysText("");
    setDetailModelsText(p.models.join("\n"));
    setDetailModelSearch("");
    setDetailEnabled(p.enabled);
  };

  const handlePreCreateCheck = async () => {
    if (!formBaseUrl.trim()) {
      setFormCheckState({ ok: false, text: "Base URL is required" });
      return;
    }
    setFormChecking(true);
    setFormCheckState(null);
    try {
      const res = await fetch("/api/admin/providers/check-raw", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          type: addMode === "anthropic" ? "anthropic" : "openai",
          api_type: formApiType,
          base_url: formBaseUrl,
          api_key: formApiKey,
          model_id: formModelId
        })
      });
      const data = (await res.json()) as {
        ok?: boolean;
        latency_ms?: number;
        detail?: string;
        error?: string;
        models?: string[];
      };
      if (data.ok) {
        if (Array.isArray(data.models) && data.models.length > 0) {
          setFormCheckedModels(data.models);
        }
        setFormCheckState({
          ok: true,
          text: `${data.detail || "Connected"} (${data.latency_ms || 0}ms)`
        });
      } else {
        setFormCheckState({
          ok: false,
          text: data.detail || data.error || "Connection failed"
        });
      }
    } finally {
      setFormChecking(false);
    }
  };

  const handleCreateProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addMode) return;
    const modelsList =
      formCheckedModels.length > 0
        ? formCheckedModels
        : formModelId.trim()
        ? [formModelId.trim()]
        : [];
    const res = await fetch("/api/admin/providers", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: formName,
        prefix: formPrefix,
        type: addMode === "anthropic" ? "anthropic" : "custom",
        api_type: addMode === "anthropic" ? "chat_completions" : formApiType,
        base_url: formBaseUrl,
        api_keys: formApiKey.trim() ? [formApiKey.trim()] : [],
        models: modelsList,
        enabled: true
      })
    });
    const data = (await res.json()) as { error?: string };
    if (res.ok) {
      setAddMode(null);
      onNotify("Provider created");
      onRefresh();
    } else {
      onNotify(data.error || "Failed to create provider");
    }
  };

  const handleSaveDetail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailProvider) return;
    const payload: Record<string, unknown> = {
      name: detailName,
      prefix: detailPrefix,
      api_type: detailApiType,
      base_url: detailBaseUrl,
      models: detailModelsText,
      enabled: detailEnabled
    };
    if (detailKeysText.trim()) {
      payload.api_keys = detailKeysText;
    }
    const res = await fetch(`/api/admin/providers/${detailProvider.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = (await res.json()) as { error?: string };
    if (res.ok) {
      setDetailProvider(null);
      onNotify("Provider updated");
      onRefresh();
    } else {
      onNotify(data.error || "Failed to update provider");
    }
  };

  const handleCheck = async (id: string) => {
    setCheckingId(id);
    try {
      const res = await fetch(`/api/admin/providers/${id}/check`, { method: "POST" });
      const data = (await res.json()) as { status?: string; detail?: string; latency_ms?: number };
      onNotify(`${data.status?.toUpperCase() || "CHECK"} (${data.latency_ms || 0}ms): ${data.detail || ""}`);
      onRefresh();
    } finally {
      setCheckingId("");
    }
  };

  const handleFetchModelsForProvider = async (id: string) => {
    setFetchingId(id);
    try {
      const res = await fetch("/api/admin/providers/fetch-models", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ provider_id: id, save: true })
      });
      const data = (await res.json()) as { ok?: boolean; models?: string[]; count?: number; latency_ms?: number; error?: string };
      if (res.ok && data.ok) {
        if (data.models && detailProvider?.id === id) {
          setDetailModelsText(data.models.join("\n"));
        }
        onNotify(`Fetched ${data.count || 0} models (${data.latency_ms || 0}ms)`);
        onRefresh();
      } else {
        onNotify(data.error || "Failed to fetch models");
      }
    } finally {
      setFetchingId("");
    }
  };

  const handleTestAll = async () => {
    const withKeys = providers.filter((p) => p.key_count > 0);
    if (withKeys.length === 0) {
      onNotify("No providers with API keys to test");
      return;
    }
    setTestingAll(true);
    let okCount = 0;
    try {
      for (const p of withKeys) {
        const res = await fetch(`/api/admin/providers/${p.id}/check`, { method: "POST" });
        const d = (await res.json()) as { status?: string };
        if (d.status === "online") okCount += 1;
      }
      onNotify(`Tested ${withKeys.length} providers · ${okCount} online`);
      onRefresh();
    } finally {
      setTestingAll(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    await fetch(`/api/admin/providers/${deleteTarget.id}`, { method: "DELETE" });
    setDeleteTarget(null);
    setDetailProvider(null);
    onNotify("Provider deleted");
    onRefresh();
  };

  const filteredProviders = useMemo(() => {
    return providers.filter((p) => {
      const isBuiltIn = p.id.endsWith("_default");
      if (filterScope === "custom" && isBuiltIn) return false;
      if (filterScope === "builtin" && !isBuiltIn) return false;
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.prefix || "").toLowerCase().includes(q) ||
        p.base_url.toLowerCase().includes(q) ||
        p.models.some((m) => m.toLowerCase().includes(q))
      );
    });
  }, [providers, filterScope, search]);

  const customProviders = filteredProviders.filter((p) => !p.id.endsWith("_default"));
  const builtinProviders = filteredProviders.filter((p) => p.id.endsWith("_default"));

  const renderProviderRow = (p: ProviderItem) => {
    const statusDot =
      p.last_status === "online"
        ? "bg-mint"
        : p.last_status === "offline"
        ? "bg-coral"
        : "bg-ash/40";
    return (
      <button
        key={p.id}
        type="button"
        onClick={() => openDetailModal(p)}
        className="w-full text-left relay-surface rounded-control px-4 py-3.5 flex items-center justify-between gap-3 hover:border-slateaccent/50 transition-colors group"
      >
        <div className="flex items-center gap-3 min-w-0">
          <BrandLogo brand={p.name} size="md" />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-sm text-ink truncate">{p.name}</span>
              <span className={`h-2 w-2 rounded-full shrink-0 ${statusDot}`} />
            </div>
            <div className="flex items-center gap-2 mt-0.5 flex-wrap text-xs text-ash">
              <span>
                {p.key_count > 0 ? `${p.key_count} connection${p.key_count > 1 ? "s" : ""}` : "No connections"}
              </span>
              {p.prefix ? (
                <span className="rounded-md bg-canvas border border-edge px-1.5 py-0.5 text-[10px] font-mono text-ash">
                  {p.prefix}/
                </span>
              ) : null}
              {p.api_type === "responses" ? (
                <span className="rounded-md bg-canvas border border-edge px-1.5 py-0.5 text-[10px] font-mono text-slateaccent">
                  Responses
                </span>
              ) : null}
            </div>
          </div>
        </div>
        <ChevronRight className="h-4 w-4 text-ash group-hover:text-ink shrink-0 transition-colors" />
      </button>
    );
  };

  const detailParsedModels = detailModelsText
    .split(/[,\r\n]+/)
    .map((m) => m.trim())
    .filter(Boolean);
  const filteredDetailModels = detailParsedModels.filter((m) =>
    matchesSmartQuery(m, detailModelSearch)
  );

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2.5">
        <select
          value={filterScope}
          onChange={(e) => setFilterScope(e.target.value as "all" | "custom" | "builtin")}
          className="relay-input rounded-control px-3 py-2 text-xs shrink-0"
          aria-label="Filter provider scope"
        >
          <option value="all">All</option>
          <option value="custom">Custom</option>
          <option value="builtin">Built-in</option>
        </select>
        <div className="relative flex-1 min-w-0">
          <Search className="h-4 w-4 text-ash absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search provider..."
            className="relay-input w-full rounded-control pl-9 pr-3 py-2 text-xs"
          />
        </div>
      </div>

      <section className="space-y-3">
        <h2 className="text-sm font-bold text-ink tracking-[-0.01em]">Custom Providers</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <Button3D variant="primary" size="md" className="w-full" onClick={() => openAddModal("anthropic")}>
            <Plus className="h-4 w-4" />
            <span>Add Anthropic Compatible</span>
          </Button3D>
          <Button3D variant="neutral" size="md" className="w-full" onClick={() => openAddModal("openai")}>
            <Plus className="h-4 w-4" />
            <span>Add OpenAI Compatible</span>
          </Button3D>
        </div>

        {customProviders.length > 0 ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5 pt-1">
            {customProviders.map(renderProviderRow)}
          </div>
        ) : null}
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-ink tracking-[-0.01em]">Built-in Providers</h2>
          <Button3D variant="neutral" size="sm" onClick={handleTestAll} disabled={testingAll}>
            <Play className="h-3.5 w-3.5" />
            <span>{testingAll ? "Testing..." : "Test All"}</span>
          </Button3D>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
          {builtinProviders.map(renderProviderRow)}
        </div>
      </section>

      <Modal
        open={addMode !== null}
        title={addMode === "anthropic" ? "Add Anthropic Compatible" : "Add OpenAI Compatible"}
        onClose={() => setAddMode(null)}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleCreateProvider} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-ink">Name</label>
            <input
              type="text"
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              placeholder={addMode === "anthropic" ? "Anthropic Compatible (Prod)" : "OpenAI Compatible (Prod)"}
              className="relay-input w-full rounded-control px-3.5 py-2.5 text-sm"
              required
            />
            <p className="text-[11px] text-ash">Required. A friendly label for this node.</p>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-ink">Prefix</label>
            <input
              type="text"
              value={formPrefix}
              onChange={(e) => setFormPrefix(e.target.value)}
              placeholder={addMode === "anthropic" ? "ac-prod" : "oc-prod"}
              className="relay-input w-full rounded-control px-3.5 py-2.5 text-sm font-mono"
              required
            />
            <p className="text-[11px] text-ash">Required. Used as the provider prefix for model IDs.</p>
          </div>

          {addMode === "openai" ? (
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-ink">API Type</label>
              <select
                value={formApiType}
                onChange={(e) => setFormApiType(e.target.value as "chat_completions" | "responses")}
                className="relay-input w-full rounded-control px-3.5 py-2.5 text-sm"
              >
                <option value="chat_completions">Chat Completions</option>
                <option value="responses">Responses</option>
              </select>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-ink">Base URL</label>
            <div className="relative">
              <input
                type="url"
                value={formBaseUrl}
                onChange={(e) => setFormBaseUrl(e.target.value)}
                placeholder={addMode === "anthropic" ? "https://api.anthropic.com/v1" : "https://api.openai.com/v1"}
                className="relay-input w-full rounded-control pl-3.5 pr-9 py-2.5 text-sm font-mono"
                required
              />
              {formBaseUrl ? (
                <button
                  type="button"
                  onClick={() => setFormBaseUrl("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ash hover:text-ink p-1"
                  aria-label="Clear Base URL"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>
            <p className="text-[11px] text-ash">
              {addMode === "anthropic"
                ? "Use the base URL (ending in /v1) for your Anthropic-compatible API. The system will append /messages."
                : "Use the base URL (ending in /v1) for your OpenAI-compatible API."}
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-ink">API Key (for Check)</label>
            <input
              type="password"
              value={formApiKey}
              onChange={(e) => setFormApiKey(e.target.value)}
              placeholder="sk-..."
              className="relay-input w-full rounded-control px-3.5 py-2.5 text-sm font-mono"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-ink">Model ID (optional)</label>
            <input
              type="text"
              value={formModelId}
              onChange={(e) => setFormModelId(e.target.value)}
              placeholder={addMode === "anthropic" ? "e.g. claude-3-opus" : "e.g. gpt-4o, claude-3-opus"}
              className="relay-input w-full rounded-control px-3.5 py-2.5 text-sm font-mono"
            />
            <p className="text-[11px] text-ash">
              If provider lacks /models endpoint, enter a model ID to validate via chat/completions instead.
            </p>
          </div>

          {formCheckState ? (
            <div
              className={`rounded-control border px-3 py-2 text-xs font-mono ${
                formCheckState.ok
                  ? "bg-mint/10 border-mint/30 text-mint"
                  : "bg-coral/10 border-coral/30 text-coral"
              }`}
            >
              {formCheckState.text}
            </div>
          ) : null}

          <div className="space-y-2.5 pt-1">
            <Button3D
              type="button"
              variant="neutral"
              size="md"
              className="w-full"
              onClick={handlePreCreateCheck}
              disabled={formChecking}
            >
              <Activity className="h-4 w-4" />
              <span>{formChecking ? "Checking..." : "Check"}</span>
            </Button3D>
            <Button3D type="submit" variant="primary" size="md" className="w-full">
              <span>Create</span>
            </Button3D>
          </div>
        </form>
      </Modal>

      <Modal
        open={detailProvider !== null}
        title={detailProvider?.name || "Provider"}
        subtitle={detailProvider ? `${detailProvider.type} · ${detailProvider.key_count} connection(s)` : undefined}
        onClose={() => setDetailProvider(null)}
        maxWidthClass="max-w-xl"
      >
        {detailProvider ? (
          <form onSubmit={handleSaveDetail} className="space-y-4">
            <div className="flex items-center justify-between gap-2 rounded-control bg-canvas border border-edge px-3.5 py-2.5">
              <div className="flex items-center gap-2 text-xs">
                <span
                  className={`h-2 w-2 rounded-full ${
                    detailProvider.last_status === "online"
                      ? "bg-mint"
                      : detailProvider.last_status === "offline"
                      ? "bg-coral"
                      : "bg-ash/40"
                  }`}
                />
                <span className="text-ink font-medium">
                  {detailEnabled ? t.active : t.disabled}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Button3D
                  type="button"
                  variant="mint"
                  size="sm"
                  onClick={() => handleCheck(detailProvider.id)}
                  disabled={checkingId === detailProvider.id}
                >
                  <Activity className="h-3.5 w-3.5" />
                  <span>{checkingId === detailProvider.id ? "..." : "Check"}</span>
                </Button3D>
                <Button3D
                  type="button"
                  variant="neutral"
                  size="sm"
                  onClick={() => setDetailEnabled((v) => !v)}
                >
                  {detailEnabled ? t.active : t.disabled}
                </Button3D>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-ash">Name</label>
                <input
                  type="text"
                  value={detailName}
                  onChange={(e) => setDetailName(e.target.value)}
                  className="relay-input w-full rounded-control px-3 py-2 text-xs"
                  required
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-ash">Prefix</label>
                <input
                  type="text"
                  value={detailPrefix}
                  onChange={(e) => setDetailPrefix(e.target.value)}
                  placeholder="e.g. oa"
                  className="relay-input w-full rounded-control px-3 py-2 text-xs font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-medium text-ash">Base URL</label>
                <input
                  type="url"
                  value={detailBaseUrl}
                  onChange={(e) => setDetailBaseUrl(e.target.value)}
                  className="relay-input w-full rounded-control px-3 py-2 text-xs font-mono"
                  required
                />
              </div>
              {detailProvider.type !== "anthropic" ? (
                <div className="space-y-1">
                  <label className="text-xs font-medium text-ash">API Type</label>
                  <select
                    value={detailApiType}
                    onChange={(e) => setDetailApiType(e.target.value as "chat_completions" | "responses")}
                    className="relay-input w-full rounded-control px-3 py-2 text-xs"
                  >
                    <option value="chat_completions">Chat Completions</option>
                    <option value="responses">Responses</option>
                  </select>
                </div>
              ) : null}
            </div>

            <div className="space-y-2 rounded-control bg-canvas border border-edge p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink">
                  Models ({detailParsedModels.length})
                </span>
                <Button3D
                  type="button"
                  variant="neutral"
                  size="sm"
                  onClick={() => handleFetchModelsForProvider(detailProvider.id)}
                  disabled={fetchingId === detailProvider.id}
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{fetchingId === detailProvider.id ? t.fetchingModels : t.fetchModelsBtn}</span>
                </Button3D>
              </div>
              {detailParsedModels.length > 0 ? (
                <>
                  <input
                    type="text"
                    value={detailModelSearch}
                    onChange={(e) => setDetailModelSearch(e.target.value)}
                    placeholder="Filter models..."
                    className="relay-input w-full rounded-lg px-2.5 py-1.5 text-xs"
                  />
                  <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto scroll-thin">
                    {filteredDetailModels.map((m) => (
                      <span
                        key={m}
                        className="inline-flex items-center gap-1 rounded-full bg-surface border border-edge px-2.5 py-0.5 text-[11px] font-mono text-ink"
                      >
                        <span>{m}</span>
                        {hasVisionCapability(m) ? <Eye className="h-3 w-3 text-slateaccent" /> : null}
                        {hasThinkingCapability(m) ? <Brain className="h-3 w-3 text-ambermute" /> : null}
                      </span>
                    ))}
                  </div>
                </>
              ) : null}
              <textarea
                rows={3}
                value={detailModelsText}
                onChange={(e) => setDetailModelsText(e.target.value)}
                placeholder="One model ID per line..."
                className="relay-input w-full rounded-lg px-3 py-2 text-xs font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-ink">
                API Keys ({detailProvider.key_count} saved)
              </label>
              {detailProvider.masked_keys.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {detailProvider.masked_keys.map((mk, idx) => (
                    <span
                      key={idx}
                      className="rounded-md bg-canvas border border-edge px-2 py-0.5 text-[11px] font-mono text-ash"
                    >
                      {mk}
                    </span>
                  ))}
                </div>
              ) : null}
              <textarea
                rows={3}
                value={detailKeysText}
                onChange={(e) => setDetailKeysText(e.target.value)}
                placeholder="Paste new API keys (1 per line) to replace existing keys..."
                className="relay-input w-full rounded-control px-3 py-2 text-xs font-mono"
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <Button3D type="button" variant="danger" size="sm" onClick={() => setDeleteTarget(detailProvider)}>
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete</span>
              </Button3D>
              <div className="flex items-center gap-2">
                <Button3D type="button" variant="neutral" size="sm" onClick={() => setDetailProvider(null)}>
                  Cancel
                </Button3D>
                <Button3D type="submit" variant="primary" size="sm">
                  Save
                </Button3D>
              </div>
            </div>
          </form>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Provider?"
        message={`Provider "${deleteTarget?.name || ""}" beserta daftar key upstream-nya akan dihapus dari gateway.`}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

type MediaAdapterPoolState = {
  enabled: boolean;
  roundRobin: boolean;
  models: string[];
};

type CombosPanelProps = {
  combos: ComboItem[];
  providers: ProviderItem[];
  mediaAdapters?: {
    vision: MediaAdapterPoolState;
    audio: MediaAdapterPoolState;
  };
  t: Dict;
  onRefresh: () => void;
  onNotify: (msg: string) => void;
};

type PickerContext = "combo" | "vision" | "audio" | null;

export function CombosPanel({
  combos,
  providers,
  mediaAdapters,
  t,
  onRefresh,
  onNotify
}: CombosPanelProps) {
  const [search, setSearch] = useState("");
  const [copiedId, setCopiedId] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingComboId, setEditingComboId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ComboItem | null>(null);

  const [name, setName] = useState("");
  const [strategy, setStrategy] = useState<ComboStrategy>("fallback");
  const [targets, setTargets] = useState<Array<{ providerId: string; model: string; thinking: ThinkingLevel }>>([]);

  const [pickerContext, setPickerContext] = useState<PickerContext>(null);
  const [pickerSearch, setPickerSearch] = useState("");

  const visionPool: MediaAdapterPoolState = mediaAdapters?.vision || {
    enabled: false,
    roundRobin: false,
    models: []
  };
  const audioPool: MediaAdapterPoolState = mediaAdapters?.audio || {
    enabled: false,
    roundRobin: false,
    models: []
  };

  const providerMap = useMemo(() => new Map(providers.map((p) => [p.id, p])), [providers]);

  const formatTargetLabel = (providerId: string, model: string) => {
    const p = providerMap.get(providerId);
    const pfx = p?.prefix?.trim();
    return pfx ? `${pfx}/${model}` : model;
  };

  const openCreateModal = () => {
    setEditingComboId(null);
    setName("");
    setStrategy("fallback");
    setTargets([]);
    setModalOpen(true);
  };

  const openEditModal = (c: ComboItem) => {
    setEditingComboId(c.id);
    setName(c.name);
    setStrategy(c.strategy || "fallback");
    setTargets(
      c.targets.map((tg) => ({
        providerId: tg.providerId,
        model: tg.model,
        thinking: tg.thinking || "default"
      }))
    );
    setModalOpen(true);
  };

  const handleSaveCombo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || targets.length === 0) {
      onNotify("Combo name and at least 1 model are required");
      return;
    }
    const url = editingComboId ? `/api/admin/combos/${editingComboId}` : "/api/admin/combos";
    const method = editingComboId ? "PATCH" : "POST";
    const res = await fetch(url, {
      method,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: name.trim(), strategy, targets })
    });
    const d = (await res.json()) as { error?: string };
    if (res.ok) {
      setModalOpen(false);
      onNotify(editingComboId ? "Combo updated" : "Combo created");
      onRefresh();
    } else {
      onNotify(d.error || "Failed to save combo");
    }
  };

  const handleStrategyChange = async (combo: ComboItem, nextStrategy: ComboStrategy) => {
    await fetch(`/api/admin/combos/${combo.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ strategy: nextStrategy })
    });
    onNotify("Strategy updated");
    onRefresh();
  };

  const handleCopyCombo = async (combo: ComboItem) => {
    try {
      await navigator.clipboard.writeText(combo.name);
      setCopiedId(combo.id);
      setTimeout(() => setCopiedId(""), 1500);
    } catch {
      onNotify(combo.name);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    await fetch(`/api/admin/combos/${deleteTarget.id}`, { method: "DELETE" });
    setDeleteTarget(null);
    onNotify("Combo deleted");
    onRefresh();
  };

  const saveMediaAdapters = async (next: { vision: MediaAdapterPoolState; audio: MediaAdapterPoolState }) => {
    await fetch("/api/admin/settings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ media_adapters: next })
    });
    onRefresh();
  };

  const allPickerGroups = useMemo(() => {
    return providers
      .map((p) => {
        const matched = p.models.filter((m) => {
          const full = p.prefix ? `${p.prefix}/${m}` : m;
          return matchesSmartQuery(`${p.name} ${full} ${m}`, pickerSearch);
        });
        return { provider: p, models: matched };
      })
      .filter((g) => g.models.length > 0);
  }, [providers, pickerSearch]);

  const totalPickerModels = allPickerGroups.reduce((acc, g) => acc + g.models.length, 0);

  const isSelectedInPicker = (providerId: string, model: string): boolean => {
    if (pickerContext === "combo") {
      return targets.some((tg) => tg.providerId === providerId && tg.model === model);
    }
    const label = formatTargetLabel(providerId, model);
    if (pickerContext === "vision") return visionPool.models.includes(label);
    if (pickerContext === "audio") return audioPool.models.includes(label);
    return false;
  };

  const togglePickerModel = (providerId: string, model: string) => {
    if (pickerContext === "combo") {
      setTargets((prev) => {
        const exists = prev.some((tg) => tg.providerId === providerId && tg.model === model);
        if (exists) {
          return prev.filter((tg) => !(tg.providerId === providerId && tg.model === model));
        }
        return [...prev, { providerId, model, thinking: "default" }];
      });
      return;
    }
    const label = formatTargetLabel(providerId, model);
    if (pickerContext === "vision") {
      const nextModels = visionPool.models.includes(label)
        ? visionPool.models.filter((x) => x !== label)
        : [...visionPool.models, label];
      void saveMediaAdapters({ vision: { ...visionPool, models: nextModels }, audio: audioPool });
    } else if (pickerContext === "audio") {
      const nextModels = audioPool.models.includes(label)
        ? audioPool.models.filter((x) => x !== label)
        : [...audioPool.models, label];
      void saveMediaAdapters({ vision: visionPool, audio: { ...audioPool, models: nextModels } });
    }
  };

  const handleSelectAllFiltered = () => {
    if (pickerContext === "combo") {
      setTargets((prev) => {
        const next = [...prev];
        for (const g of allPickerGroups) {
          for (const m of g.models) {
            if (!next.some((tg) => tg.providerId === g.provider.id && tg.model === m)) {
              next.push({ providerId: g.provider.id, model: m, thinking: "default" });
            }
          }
        }
        return next;
      });
      return;
    }
    const labels: string[] = [];
    for (const g of allPickerGroups) {
      for (const m of g.models) {
        labels.push(formatTargetLabel(g.provider.id, m));
      }
    }
    if (pickerContext === "vision") {
      const merged = Array.from(new Set([...visionPool.models, ...labels])).slice(0, 50);
      void saveMediaAdapters({ vision: { ...visionPool, models: merged }, audio: audioPool });
    } else if (pickerContext === "audio") {
      const merged = Array.from(new Set([...audioPool.models, ...labels])).slice(0, 50);
      void saveMediaAdapters({ vision: visionPool, audio: { ...audioPool, models: merged } });
    }
  };

  const filteredCombos = combos.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.targets.some((tg) => tg.model.toLowerCase().includes(q))
    );
  });

  const renderToggleSwitch = (checked: boolean, onClick: () => void, label: string) => (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onClick}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
        checked ? "bg-slateaccent border-slateaccent" : "bg-canvas border-edge"
      }`}
    >
      <span
        className={`inline-block h-4 w-4 rounded-full bg-ink transition-transform ${
          checked ? "translate-x-5" : "translate-x-1"
        }`}
      />
    </button>
  );

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <p className="text-xs text-ash leading-relaxed">
          Group models under one name, then pick a routing strategy per combo.
        </p>

        <div className="relative">
          <Search className="h-4 w-4 text-ash absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search combos..."
            className="relay-input w-full rounded-control pl-10 pr-3.5 py-2.5 text-xs"
          />
        </div>

        <Button3D variant="primary" size="md" className="w-full" onClick={openCreateModal}>
          <Plus className="h-4 w-4" />
          <span>Create Combo</span>
        </Button3D>
      </div>

      {filteredCombos.length === 0 ? (
        <div className="relay-surface rounded-panel p-8 text-center space-y-2">
          <Layers className="h-6 w-6 text-ash mx-auto" />
          <p className="text-xs text-ash">No combos yet. Create one to chain fallback models.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredCombos.map((c) => (
            <div key={c.id} className="relay-surface rounded-panel p-4 space-y-3.5">
              <div className="flex items-start gap-3">
                <div className="h-9 w-9 rounded-control bg-canvas border border-edge flex items-center justify-center shrink-0">
                  <Layers className="h-4 w-4 text-slateaccent" />
                </div>
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="font-mono text-sm font-semibold text-ink truncate">{c.name}</div>
                  <div className="flex flex-wrap gap-1.5">
                    {c.targets.slice(0, 3).map((tg, idx) => {
                      const label = formatTargetLabel(tg.providerId, tg.model);
                      return (
                        <span
                          key={`${tg.providerId}-${tg.model}-${idx}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-canvas border border-edge px-2 py-1 text-[11px] font-mono text-ink/90 max-w-full"
                        >
                          <span className="truncate">{label}</span>
                          {hasVisionCapability(tg.model) ? (
                            <Eye className="h-3 w-3 text-slateaccent shrink-0" />
                          ) : null}
                          {hasThinkingCapability(tg.model) ? (
                            <Brain className="h-3 w-3 text-ambermute shrink-0" />
                          ) : null}
                        </span>
                      );
                    })}
                    {c.targets.length > 3 ? (
                      <span className="inline-flex items-center px-1.5 text-[11px] text-ash font-mono">
                        +{c.targets.length - 3} more
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>

              <select
                value={c.strategy || "fallback"}
                onChange={(e) => handleStrategyChange(c, e.target.value as ComboStrategy)}
                className="relay-input w-full rounded-control px-3 py-2 text-xs"
                aria-label="Combo strategy"
              >
                <option value="fallback">Fallback — try in order</option>
                <option value="round_robin">Round Robin — balance load</option>
                <option value="fastest">Fastest — lowest latency</option>
              </select>

              <div className="grid grid-cols-3 border-t border-edge pt-2.5 text-xs">
                <button
                  type="button"
                  onClick={() => handleCopyCombo(c)}
                  className="flex flex-col items-center gap-1 text-ash hover:text-ink py-1 transition-colors"
                >
                  {copiedId === c.id ? (
                    <Check className="h-3.5 w-3.5 text-mint" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span className="text-[11px]">{copiedId === c.id ? "Copied" : "Copy"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => openEditModal(c)}
                  className="flex flex-col items-center gap-1 text-ash hover:text-ink py-1 transition-colors"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span className="text-[11px]">Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(c)}
                  className="flex flex-col items-center gap-1 text-coral/90 hover:text-coral py-1 transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span className="text-[11px]">Delete</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <section className="space-y-3 pt-2">
        <div>
          <h2 className="text-sm font-bold text-ink">Vision &amp; Audio Adapter</h2>
          <p className="text-xs text-ash mt-0.5">
            Your model can&apos;t read image/audio? Auto-switches to a model in the pool below.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          <div className="relay-surface rounded-panel p-4 space-y-3">
            <div className="flex items-center gap-3">
              {renderToggleSwitch(
                visionPool.enabled,
                () =>
                  void saveMediaAdapters({
                    vision: { ...visionPool, enabled: !visionPool.enabled },
                    audio: audioPool
                  }),
                "Enable Vision Adapter"
              )}
              <div className="h-8 w-8 rounded-lg bg-canvas border border-edge flex items-center justify-center shrink-0">
                <Eye className="h-4 w-4 text-slateaccent" />
              </div>
              <div className="min-w-0">
                <span className="text-sm font-semibold text-ink">Vision</span>
                <span className="text-xs text-ash ml-1.5">— images (png, jpg, webp, ...)</span>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              {renderToggleSwitch(
                visionPool.roundRobin,
                () =>
                  void saveMediaAdapters({
                    vision: { ...visionPool, roundRobin: !visionPool.roundRobin },
                    audio: audioPool
                  }),
                "Vision Round Robin"
              )}
              <span className="text-xs text-ash">Round</span>
            </div>

            {visionPool.models.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {visionPool.models.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() =>
                      void saveMediaAdapters({
                        vision: { ...visionPool, models: visionPool.models.filter((x) => x !== m) },
                        audio: audioPool
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-full bg-canvas border border-edge px-2.5 py-1 text-[11px] font-mono text-ink hover:border-coral/60"
                  >
                    <span>{m}</span>
                    <X className="h-3 w-3 text-ash" />
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-[11px] italic text-ash text-center py-1">No models in pool</p>
            )}

            <button
              type="button"
              onClick={() => {
                setPickerSearch("");
                setPickerContext("vision");
              }}
              className="w-full flex items-center justify-center gap-1.5 rounded-control border border-dashed border-edge py-2 text-xs text-ink hover:border-slateaccent/60 transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Model</span>
            </button>
          </div>

          <div className="relay-surface rounded-panel p-4 space-y-3">
            <div className="flex items-center gap-3">
              {renderToggleSwitch(
                audioPool.enabled,
                () =>
                  void saveMediaAdapters({
                    vision: visionPool,
                    audio: { ...audioPool, enabled: !audioPool.enabled }
                  }),
                "Enable Audio Adapter"
              )}
              <div className="h-8 w-8 rounded-lg bg-canvas border border-edge flex items-center justify-center shrink-0">
                <AudioLines className="h-4 w-4 text-mint" />
              </div>
              <div className="min-w-0">
                <span className="text-sm font-semibold text-ink">Audio</span>
                <span className="text-xs text-ash ml-1.5">— audio input</span>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              {renderToggleSwitch(
                audioPool.roundRobin,
                () =>
                  void saveMediaAdapters({
                    vision: visionPool,
                    audio: { ...audioPool, roundRobin: !audioPool.roundRobin }
                  }),
                "Audio Round Robin"
              )}
              <span className="text-xs text-ash">Round</span>
            </div>

            {audioPool.models.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {audioPool.models.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() =>
                      void saveMediaAdapters({
                        vision: visionPool,
                        audio: { ...audioPool, models: audioPool.models.filter((x) => x !== m) }
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-full bg-canvas border border-edge px-2.5 py-1 text-[11px] font-mono text-ink hover:border-coral/60"
                  >
                    <span>{m}</span>
                    <X className="h-3 w-3 text-ash" />
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-[11px] italic text-ash text-center py-1">No models in pool</p>
            )}

            <button
              type="button"
              onClick={() => {
                setPickerSearch("");
                setPickerContext("audio");
              }}
              className="w-full flex items-center justify-center gap-1.5 rounded-control border border-dashed border-edge py-2 text-xs text-ink hover:border-slateaccent/60 transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Model</span>
            </button>
          </div>
        </div>
      </section>

      <Modal
        open={modalOpen}
        title={editingComboId ? "Edit Combo" : "Create Combo"}
        onClose={() => setModalOpen(false)}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSaveCombo} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-ink">Combo Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="my-combo"
              className="relay-input w-full rounded-control px-3.5 py-2.5 text-sm font-mono"
              required
            />
            <p className="text-[11px] text-ash">Only letters, numbers, -, _ and . allowed</p>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-ink">Strategy</label>
            <select
              value={strategy}
              onChange={(e) => setStrategy(e.target.value as ComboStrategy)}
              className="relay-input w-full rounded-control px-3.5 py-2.5 text-xs"
            >
              <option value="fallback">Fallback — try in order</option>
              <option value="round_robin">Round Robin — balance load</option>
              <option value="fastest">Fastest — lowest latency</option>
            </select>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-ink">Models ({targets.length})</label>
            {targets.length === 0 ? (
              <div className="rounded-control border border-dashed border-edge py-6 text-center space-y-1.5">
                <Layers className="h-5 w-5 text-ash mx-auto" />
                <p className="text-xs text-ash">No models added yet</p>
              </div>
            ) : (
              <div className="space-y-1.5 max-h-48 overflow-y-auto scroll-thin">
                {targets.map((tg, idx) => (
                  <div
                    key={`${tg.providerId}-${tg.model}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded-control bg-canvas border border-edge px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-1.5 min-w-0 font-mono">
                      <span className="text-ash text-[10px]">#{idx + 1}</span>
                      <span className="truncate text-ink">{formatTargetLabel(tg.providerId, tg.model)}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTargets((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-ash hover:text-coral p-0.5 shrink-0"
                      aria-label="Remove model"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setPickerSearch("");
                setPickerContext("combo");
              }}
              className="w-full flex items-center justify-center gap-1.5 rounded-control border border-edge bg-canvas/70 py-2.5 text-xs font-semibold text-slateaccent hover:border-slateaccent/60 transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Model</span>
            </button>
          </div>

          <div className="space-y-2 pt-1">
            <Button3D type="submit" variant="primary" size="md" className="w-full">
              <span>{editingComboId ? "Save Changes" : "Create"}</span>
            </Button3D>
            <Button3D type="button" variant="neutral" size="md" className="w-full" onClick={() => setModalOpen(false)}>
              <span>Cancel</span>
            </Button3D>
          </div>
        </form>
      </Modal>

      <Modal
        open={pickerContext !== null}
        title={
          pickerContext === "vision"
            ? "Add Vision Model"
            : pickerContext === "audio"
            ? "Add Audio Model"
            : "Add Model to Combo"
        }
        onClose={() => setPickerContext(null)}
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-3.5">
          <div className="rounded-control bg-slateaccent/10 border border-slateaccent/25 px-3 py-2.5 flex items-start gap-2 text-[11px] text-ink/90 leading-relaxed">
            <Info className="h-3.5 w-3.5 text-slateaccent shrink-0 mt-0.5" />
            <span>
              Click to add, click again to remove. Search supports exclusions (e.g.{" "}
              <code className="font-mono text-ink">claude -haiku</code>) and RegEx (
              <code className="font-mono text-ink">/pattern/</code>).
            </span>
          </div>

          <div className="relative">
            <Search className="h-4 w-4 text-ash absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={pickerSearch}
              onChange={(e) => setPickerSearch(e.target.value)}
              placeholder="Search models (e.g. claude -haiku, /gpt-4/)"
              className="relay-input w-full rounded-control pl-9 pr-3 py-2 text-xs"
            />
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="text-ash font-mono">{totalPickerModels} models</span>
            <button
              type="button"
              onClick={handleSelectAllFiltered}
              className="rounded-lg bg-slateaccent/15 border border-slateaccent/30 px-2.5 py-1 text-[11px] font-medium text-slateaccent hover:bg-slateaccent/25 transition-colors"
            >
              Select All ({totalPickerModels})
            </button>
          </div>

          <div className="space-y-4 max-h-72 overflow-y-auto scroll-thin pr-1">
            {allPickerGroups.map(({ provider, models }) => (
              <div key={provider.id} className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-ink bg-canvas/80 rounded-lg px-2.5 py-1.5 border border-edge">
                  <BrandLogo brand={provider.name} size="sm" />
                  <span className="truncate">{provider.name}</span>
                  <span className="text-ash font-mono text-[11px]">({models.length})</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {models.map((m) => {
                    const active = isSelectedInPicker(provider.id, m);
                    return (
                      <button
                        key={`${provider.id}-${m}`}
                        type="button"
                        onClick={() => togglePickerModel(provider.id, m)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-mono transition-colors ${
                          active
                            ? "bg-slateaccent/20 border-slateaccent text-ink"
                            : "bg-canvas border-edge text-ink/85 hover:border-ash/60"
                        }`}
                      >
                        <span>{m}</span>
                        {hasVisionCapability(m) ? <Eye className="h-3 w-3 text-slateaccent" /> : null}
                        {hasThinkingCapability(m) ? <Brain className="h-3 w-3 text-ambermute" /> : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="pt-1">
            <Button3D type="button" variant="primary" size="md" className="w-full" onClick={() => setPickerContext(null)}>
              Done
            </Button3D>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Combo?"
        message={`Combo "${deleteTarget?.name || ""}" akan dihapus permanen.`}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
