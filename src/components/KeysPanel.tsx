"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Clock, Copy, ExternalLink, Eye, EyeOff, Gauge, KeyRound, Plus, Search, ShieldCheck, Trash2 } from "lucide-react";
import type { Dict } from "@/lib/i18n";
import { Button3D } from "./Button3D";
import { ConfirmDialog, Modal } from "./Modal";
import type { ApiKeyItem } from "./types";

type KeysPanelProps = {
  keys: ApiKeyItem[];
  requireApiKey?: boolean;
  t: Dict;
  onRefresh: () => void;
  onNotify: (msg: string) => void;
};

type StatusFilter = "all" | "active" | "exhausted" | "expired";

const KEY_PRESETS = [
  { label: "Trial 1K · 3H", limit: "1000", days: "3", rpm: "10" },
  { label: "Starter 10K · 7H", limit: "10000", days: "7", rpm: "20" },
  { label: "Pro 100K · 30H", limit: "100000", days: "30", rpm: "60" }
];

export function KeysPanel({ keys, requireApiKey = true, t, onRefresh, onNotify }: KeysPanelProps) {
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [savingReqKey, setSavingReqKey] = useState(false);

  const toggleRequireApiKey = async () => {
    setSavingReqKey(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ require_api_key: !requireApiKey })
      });
      if (res.ok) {
        onNotify(!requireApiKey ? "Require API key enabled" : "Local open mode enabled");
        onRefresh();
      }
    } finally {
      setSavingReqKey(false);
    }
  };

  const maskKeyVal = (val: string) => {
    if (val.length <= 12) return "••••••••••••";
    return `${val.slice(0, 7)}••••••••${val.slice(-4)}`;
  };
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [checkOpen, setCheckOpen] = useState(false);
  const [editItem, setEditItem] = useState<ApiKeyItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ApiKeyItem | null>(null);

  const [name, setName] = useState("");
  const [limit, setLimit] = useState("1000");
  const [expiresDays, setExpiresDays] = useState("");
  const [rpmLimit, setRpmLimit] = useState("");
  const [allowedModels, setAllowedModels] = useState("");
  const [creating, setCreating] = useState(false);
  const [copiedId, setCopiedId] = useState("");

  const [editName, setEditName] = useState("");
  const [editLimit, setEditLimit] = useState("");
  const [editExpiresDays, setEditExpiresDays] = useState("");
  const [editRpm, setEditRpm] = useState("");
  const [editAllowed, setEditAllowed] = useState("");

  const [checkInput, setCheckInput] = useState("");
  const [checkResult, setCheckResult] = useState<Record<string, unknown> | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await fetch("/api/admin/keys", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name,
          token_limit: Number(limit),
          expires_days: expiresDays.trim() ? Number(expiresDays) : null,
          rpm_limit: rpmLimit.trim() ? Number(rpmLimit) : 0,
          allowed_models: allowedModels
        })
      });
      if (res.ok) {
        setName("");
        setLimit("1000");
        setExpiresDays("");
        setRpmLimit("");
        setAllowedModels("");
        setCreateOpen(false);
        onNotify("API key created");
        onRefresh();
      } else {
        const d = (await res.json()) as { error?: string };
        onNotify(d.error || "Failed to create key");
      }
    } finally {
      setCreating(false);
    }
  };

  const handleQuickTopUp = async (id: string, amount: number) => {
    const res = await fetch(`/api/admin/keys/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ add_tokens: amount })
    });
    if (res.ok) {
      onNotify(`+${amount.toLocaleString()} tokens added`);
      onRefresh();
    }
  };

  const openEditModal = (k: ApiKeyItem) => {
    setEditItem(k);
    setEditName(k.name);
    setEditLimit(String(k.token_limit));
    setEditExpiresDays("");
    setEditRpm(String(k.rpm_limit || 0));
    setEditAllowed((k.allowed_models || []).join(", "));
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editItem) return;
    const payload: Record<string, unknown> = {
      name: editName,
      token_limit: Number(editLimit),
      rpm_limit: editRpm.trim() ? Number(editRpm) : 0,
      allowed_models: editAllowed
    };
    if (editExpiresDays.trim() !== "") {
      payload.expires_days = Number(editExpiresDays);
    }
    const res = await fetch(`/api/admin/keys/${editItem.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload)
    });
    if (res.ok) {
      setEditItem(null);
      onNotify("API key updated");
      onRefresh();
    }
  };

  const handleToggle = async (item: ApiKeyItem) => {
    await fetch(`/api/admin/keys/${item.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ enabled: item.enabled !== 1 })
    });
    onRefresh();
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    await fetch(`/api/admin/keys/${deleteTarget.id}`, { method: "DELETE" });
    setDeleteTarget(null);
    onNotify("API key deleted");
    onRefresh();
  };

  const handleCheckKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkInput.trim()) return;
    const res = await fetch("/api/check-key", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ key: checkInput.trim() })
    });
    const data = (await res.json()) as Record<string, unknown>;
    setCheckResult(data);
  };

  const copyVal = async (id: string, val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedId(id);
      setTimeout(() => setCopiedId(""), 1500);
    } catch {
      setCopiedId("");
    }
  };

  const filteredKeys = keys.filter((k) => {
    const q = search.trim().toLowerCase();
    const matchText =
      !q || k.name.toLowerCase().includes(q) || k.key_value.toLowerCase().includes(q);
    if (!matchText) return false;
    const isExpired = Boolean(k.expires_at && Date.now() > Date.parse(k.expires_at));
    const isExhausted = k.tokens_used >= k.token_limit;
    if (statusFilter === "expired") return isExpired;
    if (statusFilter === "exhausted") return isExhausted && !isExpired;
    if (statusFilter === "active") return k.enabled === 1 && !isExpired && !isExhausted;
    return true;
  });

  return (
    <div className="space-y-5">
      <div className="relay-surface rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="h-4 w-4 text-ash absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama paket atau r1_sk_..."
              className="relay-input w-full rounded-xl pl-10 pr-3.5 py-2 text-xs"
            />
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {(
              [
                ["all", "Semua"],
                ["active", "Aktif"],
                ["exhausted", "Habis"],
                ["expired", "Expired"]
              ] as Array<[StatusFilter, string]>
            ).map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                onClick={() => setStatusFilter(val)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium border transition-colors ${
                  statusFilter === val
                    ? "bg-muted text-ink border-slateaccent/60"
                    : "bg-canvas text-ash border-edge hover:text-ink"
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <Link
            href="/check"
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded-xl bg-muted border border-edge px-3 py-2 text-xs text-ash hover:text-ink transition-colors"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>Halaman /check</span>
          </Link>
          <Button3D variant="neutral" size="sm" onClick={() => setCheckOpen(true)}>
            <Search className="h-3.5 w-3.5" />
            <span>{t.checkKeyBtn}</span>
          </Button3D>
          <Button3D variant="primary" size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            <span>{t.createKeyBtn}</span>
          </Button3D>
        </div>
      </div>

      <div className="relay-surface rounded-control px-4 py-3 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-ink">Require API key</div>
          <div className="text-[11px] text-ash mt-0.5">
            Requests without a valid key will be rejected
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={requireApiKey}
          aria-label="Require API key"
          disabled={savingReqKey}
          onClick={toggleRequireApiKey}
          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
            requireApiKey ? "bg-slateaccent border-slateaccent" : "bg-canvas border-edge"
          }`}
        >
          <span
            className={`inline-block h-4 w-4 rounded-full bg-ink transition-transform ${
              requireApiKey ? "translate-x-5" : "translate-x-1"
            }`}
          />
        </button>
      </div>

      {filteredKeys.length === 0 ? (
        <div className="relay-surface rounded-2xl p-8 text-center space-y-3">
          <KeyRound className="h-7 w-7 text-ash mx-auto" />
          <div className="text-sm text-ink font-medium">
            {keys.length === 0 ? "Belum ada API key." : "Tidak ada API key yang cocok dengan filter."}
          </div>
          {keys.length === 0 ? (
            <Button3D variant="primary" size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              <span>{t.createKeyBtn}</span>
            </Button3D>
          ) : null}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredKeys.map((k) => {
            const remaining = Math.max(0, k.token_limit - k.tokens_used);
            const pct = k.token_limit > 0 ? Math.min(100, Math.round((k.tokens_used / k.token_limit) * 100)) : 100;
            const isExhausted = k.tokens_used >= k.token_limit;
            const isExpired = Boolean(k.expires_at && Date.now() > Date.parse(k.expires_at));
            const allowedList = k.allowed_models || [];

            return (
              <div key={k.id} className="relay-surface rounded-2xl p-5 space-y-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-ink">{k.name}</span>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                          isExpired || isExhausted
                            ? "bg-coral/15 text-coral"
                            : k.enabled === 1
                            ? "bg-mint/15 text-mint"
                            : "bg-muted text-ash"
                        }`}
                      >
                        {isExpired ? "Expired" : isExhausted ? t.exhausted : k.enabled === 1 ? t.active : t.disabled}
                      </span>
                      {k.expires_at ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-muted border border-edge px-2 py-0.5 text-[10px] font-mono text-ash">
                          <Clock className="h-3 w-3" />
                          {new Date(k.expires_at).toLocaleDateString()}
                        </span>
                      ) : null}
                      {k.rpm_limit && k.rpm_limit > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-muted border border-edge px-2 py-0.5 text-[10px] font-mono text-ash">
                          <Gauge className="h-3 w-3" />
                          {k.rpm_limit} RPM
                        </span>
                      ) : null}
                      {allowedList.length > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-slateaccent/15 text-slateaccent px-2 py-0.5 text-[10px] font-mono">
                          <ShieldCheck className="h-3 w-3" />
                          {allowedList.length} model
                        </span>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-1.5 mt-1 min-w-0">
                      <span className="font-mono text-xs text-ash truncate">
                        {revealedIds[k.id] ? k.key_value : maskKeyVal(k.key_value)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setRevealedIds((prev) => ({ ...prev, [k.id]: !prev[k.id] }))}
                        className="text-ash hover:text-ink p-0.5 shrink-0"
                        aria-label="Toggle key visibility"
                      >
                        {revealedIds[k.id] ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    <Button3D variant="neutral" size="sm" onClick={() => copyVal(k.id, k.key_value)}>
                      {copiedId === k.id ? <Check className="h-3.5 w-3.5 text-mint" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copiedId === k.id ? t.copied : t.copy}</span>
                    </Button3D>
                    <Button3D variant="mint" size="sm" onClick={() => handleQuickTopUp(k.id, 1000)}>
                      +1K
                    </Button3D>
                    <Button3D variant="neutral" size="sm" onClick={() => openEditModal(k)}>
                      {t.topUpBtn}
                    </Button3D>
                    <Button3D variant="neutral" size="sm" onClick={() => handleToggle(k)}>
                      {k.enabled === 1 ? t.disabled : t.active}
                    </Button3D>
                    <Button3D variant="danger" size="sm" onClick={() => setDeleteTarget(k)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button3D>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-ash">
                    <span>
                      {t.used}: <strong className="text-ink font-mono">{k.tokens_used.toLocaleString()}</strong> /{" "}
                      <span className="font-mono">{k.token_limit.toLocaleString()}</span>
                    </span>
                    <span>
                      {t.remaining}: <strong className="text-mint font-mono">{remaining.toLocaleString()}</strong>
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-canvas border border-edge overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        isExhausted ? "bg-coral" : "bg-gradient-to-r from-slateaccent to-mint"
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={createOpen}
        title={t.createKeyTitle}
        subtitle="Pilih preset cepat atau atur kuota token, masa aktif, RPM, dan whitelist model."
        onClose={() => setCreateOpen(false)}
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="flex items-center gap-2 flex-wrap">
            {KEY_PRESETS.map((pr) => (
              <button
                key={pr.label}
                type="button"
                onClick={() => {
                  setLimit(pr.limit);
                  setExpiresDays(pr.days);
                  setRpmLimit(pr.rpm);
                }}
                className="rounded-lg bg-muted border border-edge hover:border-slateaccent/60 px-2.5 py-1 text-[11px] font-mono text-ink transition-colors"
              >
                {pr.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t.keyNamePlaceholder}
              className="relay-input w-full rounded-xl px-3.5 py-2.5 text-sm"
              required
            />
            <input
              type="number"
              min={1}
              value={limit}
              onChange={(e) => setLimit(e.target.value)}
              placeholder="Kuota Token (1000)"
              className="relay-input w-full rounded-xl px-3.5 py-2.5 text-sm font-mono"
              required
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="number"
              min={1}
              value={expiresDays}
              onChange={(e) => setExpiresDays(e.target.value)}
              placeholder="Masa Aktif (hari, opsional)"
              className="relay-input w-full rounded-xl px-3.5 py-2 text-xs font-mono"
            />
            <input
              type="number"
              min={0}
              value={rpmLimit}
              onChange={(e) => setRpmLimit(e.target.value)}
              placeholder="Rate Limit RPM (0 = bebas)"
              className="relay-input w-full rounded-xl px-3.5 py-2 text-xs font-mono"
            />
          </div>
          <input
            type="text"
            value={allowedModels}
            onChange={(e) => setAllowedModels(e.target.value)}
            placeholder="Model Whitelist (pisah koma, kosong = semua model)"
            className="relay-input w-full rounded-xl px-3.5 py-2 text-xs font-mono"
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button3D type="button" variant="neutral" size="sm" onClick={() => setCreateOpen(false)}>
              Batal
            </Button3D>
            <Button3D type="submit" variant="primary" size="sm" disabled={creating}>
              <Plus className="h-3.5 w-3.5" />
              <span>{t.createKeyBtn}</span>
            </Button3D>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(editItem)}
        title={`Edit & Top Up — ${editItem?.name || ""}`}
        onClose={() => setEditItem(null)}
      >
        <form onSubmit={handleSaveEdit} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-ash mb-1">Nama Key</label>
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="relay-input w-full rounded-xl px-3 py-2 text-xs"
                required
              />
            </div>
            <div>
              <label className="block text-[11px] text-ash mb-1">Limit Token</label>
              <input
                type="number"
                min={0}
                value={editLimit}
                onChange={(e) => setEditLimit(e.target.value)}
                className="relay-input w-full rounded-xl px-3 py-2 text-xs font-mono"
                required
              />
            </div>
            <div>
              <label className="block text-[11px] text-ash mb-1">Perpanjang / Set Exp (hari, 0=hapus)</label>
              <input
                type="number"
                min={0}
                value={editExpiresDays}
                onChange={(e) => setEditExpiresDays(e.target.value)}
                placeholder="Biarkan kosong jika tidak berubah"
                className="relay-input w-full rounded-xl px-3 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] text-ash mb-1">RPM Limit (0 = bebas)</label>
              <input
                type="number"
                min={0}
                value={editRpm}
                onChange={(e) => setEditRpm(e.target.value)}
                className="relay-input w-full rounded-xl px-3 py-2 text-xs font-mono"
              />
            </div>
          </div>
          <div>
            <label className="block text-[11px] text-ash mb-1">Model Whitelist (pisah koma, kosong = semua)</label>
            <input
              type="text"
              value={editAllowed}
              onChange={(e) => setEditAllowed(e.target.value)}
              className="relay-input w-full rounded-xl px-3 py-2 text-xs font-mono"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button3D type="button" variant="neutral" size="sm" onClick={() => setEditItem(null)}>
              Batal
            </Button3D>
            <Button3D type="submit" variant="primary" size="sm">
              {t.saveSettingsBtn}
            </Button3D>
          </div>
        </form>
      </Modal>

      <Modal open={checkOpen} title={t.checkKeyTitle} onClose={() => setCheckOpen(false)}>
        <form onSubmit={handleCheckKey} className="space-y-4">
          <div className="flex gap-2.5">
            <input
              type="text"
              value={checkInput}
              onChange={(e) => setCheckInput(e.target.value)}
              placeholder={t.checkKeyPlaceholder}
              className="relay-input flex-1 rounded-xl px-3.5 py-2.5 text-sm font-mono"
            />
            <Button3D type="submit" variant="mint">
              {t.checkKeyBtn}
            </Button3D>
          </div>
          {checkResult ? (
            <pre className="rounded-xl bg-canvas border border-edge p-3.5 text-[11px] font-mono text-ink/90 overflow-x-auto max-h-64">
              {JSON.stringify(checkResult, null, 2)}
            </pre>
          ) : null}
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus API Key?"
        message={`API key "${deleteTarget?.name || ""}" akan dihapus permanen dan langsung tidak bisa dipakai lagi oleh pembeli.`}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
