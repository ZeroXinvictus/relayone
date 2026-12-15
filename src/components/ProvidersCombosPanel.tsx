"use client";

import { useState } from "react";
import { Activity, Brain, Download, Layers, Plus, Search, Trash2, X } from "lucide-react";
import type { Dict } from "@/lib/i18n";
import { BrandLogo } from "./BrandLogo";
import { Button3D } from "./Button3D";
import { ConfirmDialog, Modal } from "./Modal";
import type { ComboItem, ProviderItem, ThinkingLevel } from "./types";

type ProvidersPanelProps = {
  providers: ProviderItem[];
  t: Dict;
  onRefresh: () => void;
  onNotify: (msg: string) => void;
};

export function ProvidersPanel({ providers, t, onRefresh, onNotify }: ProvidersPanelProps) {
  const [search, setSearch] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [keysModalProvider, setKeysModalProvider] = useState<ProviderItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProviderItem | null>(null);

  const [name, setName] = useState("");
  const [type, setType] = useState<"openai" | "anthropic" | "custom">("custom");
  const [baseUrl, setBaseUrl] = useState("");
  const [apiKeys, setApiKeys] = useState("");
  const [models, setModels] = useState("");
  const [checkingId, setCheckingId] = useState("");
  const [fetchingId, setFetchingId] = useState("");
  const [fetchingForm, setFetchingForm] = useState(false);
  const [editingKeysText, setEditingKeysText] = useState("");

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/providers", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name,
        type,
        base_url: baseUrl,
        api_keys: apiKeys,
        models,
        enabled: true
      })
    });
    const data = (await res.json()) as { error?: string };
    if (res.ok) {
      setName("");
      setBaseUrl("");
      setApiKeys("");
      setModels("");
      setAddOpen(false);
      onNotify("Provider saved");
      onRefresh();
    } else {
      onNotify(data.error || "Failed to save provider");
    }
  };

  const handleFetchModelsFromForm = async () => {
    if (!baseUrl.trim()) {
      onNotify("Isi Base URL terlebih dahulu");
      return;
    }
    setFetchingForm(true);
    try {
      const res = await fetch("/api/admin/providers/fetch-models", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          type,
          base_url: baseUrl,
          api_keys: apiKeys
        })
      });
      const data = (await res.json()) as { ok?: boolean; models?: string[]; count?: number; error?: string };
      if (res.ok && data.models && data.models.length > 0) {
        setModels(data.models.join(", "));
        onNotify(`Fetched ${data.count || data.models.length} models`);
      } else {
        onNotify(data.error || "Failed to fetch models");
      }
    } finally {
      setFetchingForm(false);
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
      const data = (await res.json()) as { ok?: boolean; count?: number; latency_ms?: number; error?: string };
      if (res.ok && data.ok) {
        onNotify(`Fetched ${data.count || 0} models (${data.latency_ms || 0}ms)`);
        onRefresh();
      } else {
        onNotify(data.error || "Failed to fetch models");
      }
    } finally {
      setFetchingId("");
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

  const handleUpdateKeys = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keysModalProvider) return;
    const res = await fetch(`/api/admin/providers/${keysModalProvider.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ api_keys: editingKeysText, enabled: true })
    });
    if (res.ok) {
      setKeysModalProvider(null);
      setEditingKeysText("");
      onNotify("Provider keys updated");
      onRefresh();
    }
  };

  const handleToggle = async (p: ProviderItem) => {
    await fetch(`/api/admin/providers/${p.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ enabled: !p.enabled })
    });
    onRefresh();
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    await fetch(`/api/admin/providers/${deleteTarget.id}`, { method: "DELETE" });
    setDeleteTarget(null);
    onNotify("Provider deleted");
    onRefresh();
  };

  const filteredProviders = providers.filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      p.base_url.toLowerCase().includes(q) ||
      p.models.some((m) => m.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-5">
      <div className="relay-surface rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-ash absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari provider, base URL, atau model..."
            className="relay-input w-full rounded-xl pl-10 pr-3.5 py-2 text-xs"
          />
        </div>
        <Button3D variant="primary" size="sm" onClick={() => setAddOpen(true)}>
          <Plus className="h-4 w-4" />
          <span>{t.addProviderTitle}</span>
        </Button3D>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {filteredProviders.map((p) => (
          <div key={p.id} className="relay-surface rounded-2xl p-5 space-y-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <BrandLogo brand={p.name} size="md" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-ink">{p.name}</span>
                    <span className="rounded-md bg-muted border border-edge px-2 py-0.5 text-[11px] font-mono text-ash">
                      {p.type}
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                        p.last_status === "online"
                          ? "bg-mint/15 text-mint"
                          : p.last_status === "offline"
                          ? "bg-coral/15 text-coral"
                          : "bg-muted text-ash"
                      }`}
                    >
                      {p.last_status === "online"
                        ? t.statusOnline
                        : p.last_status === "offline"
                        ? t.statusOffline
                        : t.statusUnchecked}
                    </span>
                  </div>
                  <div className="font-mono text-xs text-ash mt-1 break-all">{p.base_url}</div>
                </div>
              </div>
              <Button3D variant="neutral" size="sm" onClick={() => handleToggle(p)}>
                {p.enabled ? t.active : t.disabled}
              </Button3D>
            </div>

            <div className="text-xs text-ash flex flex-wrap gap-1.5">
              <span className="rounded-lg bg-canvas border border-edge px-2.5 py-1 font-mono text-ink/90">
                {p.key_count} API key(s)
              </span>
              {p.models.slice(0, 5).map((m) => (
                <span key={m} className="rounded-lg bg-canvas border border-edge px-2.5 py-1 font-mono">
                  {m}
                </span>
              ))}
              {p.models.length > 5 ? (
                <span className="rounded-lg bg-muted border border-edge px-2.5 py-1 font-mono text-ash">
                  +{p.models.length - 5}
                </span>
              ) : null}
            </div>

            <div className="flex items-center gap-2 flex-wrap pt-1">
              <Button3D
                variant="mint"
                size="sm"
                onClick={() => handleCheck(p.id)}
                disabled={checkingId === p.id}
              >
                <Activity className="h-3.5 w-3.5" />
                <span>{checkingId === p.id ? "..." : t.checkStatusBtn}</span>
              </Button3D>
              <Button3D
                variant="neutral"
                size="sm"
                onClick={() => handleFetchModelsForProvider(p.id)}
                disabled={fetchingId === p.id}
              >
                <Download className="h-3.5 w-3.5" />
                <span>{fetchingId === p.id ? t.fetchingModels : t.fetchModelsBtn}</span>
              </Button3D>
              <Button3D
                variant="neutral"
                size="sm"
                onClick={() => {
                  setKeysModalProvider(p);
                  setEditingKeysText("");
                }}
              >
                Set / Bulk Keys
              </Button3D>
              <Button3D variant="danger" size="sm" onClick={() => setDeleteTarget(p)}>
                <Trash2 className="h-3.5 w-3.5" />
              </Button3D>
            </div>
          </div>
        ))}
      </div>

      <Modal
        open={addOpen}
        title={t.addProviderTitle}
        subtitle="Isi Base URL + API key, lalu klik Fetch Model untuk tarik daftar model otomatis."
        onClose={() => setAddOpen(false)}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleAdd} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t.providerName}
              className="relay-input rounded-xl px-3.5 py-2.5 text-sm"
              required
            />
            <select
              value={type}
              onChange={(e) => {
                const v = e.target.value as "openai" | "anthropic" | "custom";
                setType(v);
                if (v === "openai" && !baseUrl) setBaseUrl("https://api.openai.com/v1");
                if (v === "anthropic" && !baseUrl) setBaseUrl("https://api.anthropic.com");
              }}
              className="relay-input rounded-xl px-3.5 py-2.5 text-sm"
            >
              <option value="openai">OpenAI</option>
              <option value="anthropic">Anthropic</option>
              <option value="custom">Custom (OpenAI Compatible)</option>
            </select>
            <input
              type="url"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="https://api.example.com/v1"
              className="relay-input rounded-xl px-3.5 py-2.5 text-sm font-mono"
              required
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <textarea
              rows={4}
              value={apiKeys}
              onChange={(e) => setApiKeys(e.target.value)}
              placeholder={t.apiKeysBulk}
              className="relay-input rounded-xl px-3.5 py-2.5 text-xs font-mono"
            />
            <textarea
              rows={4}
              value={models}
              onChange={(e) => setModels(e.target.value)}
              placeholder={`${t.modelsList}\ngpt-4o, claude-3-7-sonnet-latest`}
              className="relay-input rounded-xl px-3.5 py-2.5 text-xs font-mono"
            />
          </div>
          <div className="flex items-center justify-between gap-2.5 flex-wrap pt-1">
            <Button3D
              type="button"
              variant="mint"
              size="sm"
              onClick={handleFetchModelsFromForm}
              disabled={fetchingForm}
            >
              <Download className="h-3.5 w-3.5" />
              <span>{fetchingForm ? t.fetchingModels : t.fetchModelsBtn}</span>
            </Button3D>
            <div className="flex items-center gap-2">
              <Button3D type="button" variant="neutral" size="sm" onClick={() => setAddOpen(false)}>
                Batal
              </Button3D>
              <Button3D type="submit" variant="primary" size="sm">
                <Plus className="h-3.5 w-3.5" />
                <span>{t.saveProviderBtn}</span>
              </Button3D>
            </div>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(keysModalProvider)}
        title={`Set / Bulk API Keys — ${keysModalProvider?.name || ""}`}
        subtitle="Masukkan 1 API key per baris untuk round-robin dan auto-failover."
        onClose={() => setKeysModalProvider(null)}
      >
        <form onSubmit={handleUpdateKeys} className="space-y-4">
          <textarea
            rows={5}
            value={editingKeysText}
            onChange={(e) => setEditingKeysText(e.target.value)}
            placeholder={t.apiKeysBulk}
            className="relay-input w-full rounded-xl px-3.5 py-2.5 text-xs font-mono"
            required
          />
          <div className="flex justify-end gap-2">
            <Button3D type="button" variant="neutral" size="sm" onClick={() => setKeysModalProvider(null)}>
              Batal
            </Button3D>
            <Button3D type="submit" variant="primary" size="sm">
              {t.saveSettingsBtn}
            </Button3D>
          </div>
        </form>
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

const THINKING_OPTIONS: Array<{ value: ThinkingLevel; label: string }> = [
  { value: "default", label: "Thinking: Default" },
  { value: "off", label: "Thinking: Off" },
  { value: "minimal", label: "Thinking: Minimal" },
  { value: "low", label: "Thinking: Low" },
  { value: "medium", label: "Thinking: Medium" },
  { value: "high", label: "Thinking: High" },
  { value: "max", label: "Thinking: Max" }
];

type CombosPanelProps = {
  combos: ComboItem[];
  providers: ProviderItem[];
  t: Dict;
  onRefresh: () => void;
  onNotify: (msg: string) => void;
};

export function CombosPanel({ combos, providers, t, onRefresh, onNotify }: CombosPanelProps) {
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ComboItem | null>(null);
  const [name, setName] = useState("");
  const [targets, setTargets] = useState<Array<{ providerId: string; model: string; thinking: ThinkingLevel }>>([
    { providerId: providers[0]?.id || "", model: providers[0]?.models[0] || "gpt-4o", thinking: "default" }
  ]);

  const addTarget = () => {
    setTargets((prev) => [
      ...prev,
      { providerId: providers[0]?.id || "", model: providers[0]?.models[0] || "gpt-4o-mini", thinking: "default" }
    ]);
  };

  const removeTarget = (idx: number) => {
    setTargets((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/combos", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, targets })
    });
    const d = (await res.json()) as { error?: string };
    if (res.ok) {
      setName("");
      setCreateOpen(false);
      onNotify("Combo created");
      onRefresh();
    } else {
      onNotify(d.error || "Failed to create combo");
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    await fetch(`/api/admin/combos/${deleteTarget.id}`, { method: "DELETE" });
    setDeleteTarget(null);
    onNotify("Combo deleted");
    onRefresh();
  };

  const providerNameMap = new Map(providers.map((p) => [p.id, p.name]));
  const providerModelMap = new Map(providers.map((p) => [p.id, p.models]));

  const filteredCombos = combos.filter((c) => {
    const q = search.trim().toLowerCase();
    return !q || c.name.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-5">
      <div className="relay-surface rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-ash absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama combo..."
            className="relay-input w-full rounded-xl pl-10 pr-3.5 py-2 text-xs"
          />
        </div>
        <Button3D variant="primary" size="sm" onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" />
          <span>{t.addComboTitle}</span>
        </Button3D>
      </div>

      {filteredCombos.length === 0 ? (
        <div className="relay-surface rounded-2xl p-8 text-center space-y-3">
          <Layers className="h-7 w-7 text-ash mx-auto" />
          <div className="text-sm text-ink font-medium">
            {combos.length === 0 ? "Belum ada combo fallback." : "Combo tidak ditemukan."}
          </div>
          {combos.length === 0 ? (
            <Button3D variant="primary" size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              <span>{t.addComboTitle}</span>
            </Button3D>
          ) : null}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredCombos.map((c) => (
            <div key={c.id} className="relay-surface rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-mono font-semibold text-ink">{c.name}</span>
                <Button3D variant="danger" size="sm" onClick={() => setDeleteTarget(c)}>
                  <Trash2 className="h-3.5 w-3.5" />
                </Button3D>
              </div>
              <div className="space-y-1.5">
                {c.targets.map((tg, i) => (
                  <div
                    key={`${tg.providerId}-${tg.model}-${i}`}
                    className="rounded-xl bg-canvas border border-edge px-3 py-2 text-xs flex items-center justify-between gap-2 flex-wrap"
                  >
                    <span className="flex items-center gap-2 text-ash">
                      <BrandLogo brand={providerNameMap.get(tg.providerId) || tg.providerId} size="sm" />
                      <span>{providerNameMap.get(tg.providerId) || tg.providerId}</span>
                    </span>
                    <div className="flex items-center gap-2">
                      {tg.thinking && tg.thinking !== "default" ? (
                        <span className="rounded-md bg-slateaccent/15 text-slateaccent px-2 py-0.5 text-[10px] font-mono">
                          thinking:{tg.thinking}
                        </span>
                      ) : null}
                      <span className="font-mono text-ink">{tg.model}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={createOpen}
        title={t.addComboTitle}
        subtitle="Susun urutan provider + model fallback beserta level thinking untuk tiap target."
        onClose={() => setCreateOpen(false)}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={`${t.comboName} (e.g. smart-fallback)`}
            className="relay-input w-full rounded-xl px-3.5 py-2.5 text-sm font-mono"
            required
          />

          <div className="space-y-2.5">
            <div className="text-xs text-ash flex items-center justify-between gap-2">
              <span>{t.comboTargets}</span>
              <span className="inline-flex items-center gap-1 text-[11px] text-slateaccent">
                <Brain className="h-3.5 w-3.5" />
                {t.thinkingLabel}
              </span>
            </div>
            {targets.map((target, idx) => {
              const availModels = providerModelMap.get(target.providerId) || [];
              const listId = `combo-models-${idx}`;
              return (
                <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                  <select
                    value={target.providerId}
                    onChange={(e) => {
                      const pid = e.target.value;
                      const firstModel = providerModelMap.get(pid)?.[0] || target.model;
                      const next = [...targets];
                      next[idx] = { ...next[idx], providerId: pid, model: firstModel };
                      setTargets(next);
                    }}
                    className="relay-input sm:col-span-4 rounded-xl px-3 py-2 text-sm"
                  >
                    <option value="">Select Provider</option>
                    {providers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.type})
                      </option>
                    ))}
                  </select>
                  <div className="sm:col-span-4">
                    <input
                      type="text"
                      list={listId}
                      value={target.model}
                      onChange={(e) => {
                        const next = [...targets];
                        next[idx] = { ...next[idx], model: e.target.value };
                        setTargets(next);
                      }}
                      placeholder="Model ID"
                      className="relay-input w-full rounded-xl px-3 py-2 text-sm font-mono"
                      required
                    />
                    <datalist id={listId}>
                      {availModels.map((m) => (
                        <option key={m} value={m} />
                      ))}
                    </datalist>
                  </div>
                  <select
                    value={target.thinking}
                    onChange={(e) => {
                      const next = [...targets];
                      next[idx] = { ...next[idx], thinking: e.target.value as ThinkingLevel };
                      setTargets(next);
                    }}
                    className="relay-input sm:col-span-3 rounded-xl px-3 py-2 text-xs font-mono"
                  >
                    {THINKING_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <div className="sm:col-span-1 flex justify-end">
                    {targets.length > 1 ? (
                      <Button3D type="button" variant="danger" size="sm" onClick={() => removeTarget(idx)}>
                        <X className="h-3.5 w-3.5" />
                      </Button3D>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2.5 flex-wrap pt-2">
            <Button3D type="button" variant="neutral" size="sm" onClick={addTarget}>
              <Plus className="h-3.5 w-3.5" />
              <span>{t.addTargetBtn}</span>
            </Button3D>
            <div className="flex items-center gap-2">
              <Button3D type="button" variant="neutral" size="sm" onClick={() => setCreateOpen(false)}>
                Batal
              </Button3D>
              <Button3D type="submit" variant="primary" size="sm">
                {t.saveComboBtn}
              </Button3D>
            </div>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Combo?"
        message={`Combo "${deleteTarget?.name || ""}" akan dihapus permanen. Client yang memakai model ID ini tidak lagi bisa me-route melalui combo ini.`}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
