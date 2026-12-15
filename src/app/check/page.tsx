"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Clock, Gauge, KeyRound, Search, ShieldCheck } from "lucide-react";
import { Button3D } from "@/components/Button3D";

type CheckKeyResponse = {
  valid: boolean;
  name?: string;
  enabled?: boolean;
  token_limit?: number;
  tokens_used?: number;
  tokens_remaining?: number;
  exhausted?: boolean;
  expires_at?: string | null;
  is_expired?: boolean;
  rpm_limit?: number;
  allowed_models?: string[];
  model_usage?: Array<{
    model: string;
    requests: number;
    tokens: number;
    cache_hits: number;
  }>;
  error?: { code?: string; message?: string };
};

export default function PublicCheckKeyPage() {
  const [apiKey, setApiKey] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<CheckKeyResponse | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiKey.trim()) return;
    setLoading(true);
    try {
      const res = await fetch("/api/check-key", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ key: apiKey.trim() })
      });
      const data = (await res.json()) as CheckKeyResponse;
      setResult(data);
    } catch {
      setResult({ valid: false, error: { message: "Unable to reach gateway server." } });
    } finally {
      setLoading(false);
    }
  };

  const limit = result?.token_limit || 0;
  const used = result?.tokens_used || 0;
  const remaining = result?.tokens_remaining || 0;
  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 100;

  return (
    <main className="min-h-screen bg-canvas text-ink flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-xl space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img src="/logos/relayone.png" alt="RelayOne" className="h-8 w-8 rounded-lg border border-edge object-cover shrink-0" />
            <div>
              <div className="font-display text-sm font-semibold text-ink leading-none">RelayOne</div>
              <div className="text-[11px] text-ash mt-0.5">Quota Lookup</div>
            </div>
          </div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg bg-surface border border-edge px-3 py-1.5 text-xs text-ash hover:text-ink transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Console</span>
          </Link>
        </div>

        <form onSubmit={handleSubmit} className="relay-surface rounded-xl p-5 space-y-4">
          <div>
            <h1 className="font-display text-base font-semibold text-ink flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-ash" />
              API Key Quota
            </h1>
            <p className="text-xs text-ash mt-1">
              Masukkan API key (<span className="font-mono text-ink">r1_sk_...</span>) untuk memeriksa sisa token, masa aktif, dan riwayat model.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="r1_sk_..."
              className="relay-input flex-1 rounded-lg px-3.5 py-2 text-xs font-mono"
              required
            />
            <Button3D type="submit" variant="primary" size="md" disabled={loading}>
              <Search className="h-3.5 w-3.5" />
              <span>{loading ? "..." : "Check"}</span>
            </Button3D>
          </div>
        </form>

        {result ? (
          result.valid ? (
            <div className="relay-surface rounded-xl p-5 space-y-4">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div>
                  <div className="text-[11px] text-ash">Key Name</div>
                  <div className="font-display text-base font-semibold text-ink mt-0.5">{result.name}</div>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium ${
                    result.is_expired || result.exhausted || !result.enabled
                      ? "bg-coral/15 text-coral"
                      : "bg-mint/15 text-mint"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      result.is_expired || result.exhausted || !result.enabled ? "bg-coral" : "bg-mint"
                    }`}
                  />
                  {result.is_expired
                    ? "Expired"
                    : result.exhausted
                    ? "Exhausted"
                    : result.enabled
                    ? "Active"
                    : "Disabled"}
                </span>
              </div>

              <div className="space-y-2 tabular-nums">
                <div className="flex items-center justify-between text-xs text-ash">
                  <span>
                    Used: <strong className="font-mono text-ink">{used.toLocaleString()}</strong> /{" "}
                    <span className="font-mono">{limit.toLocaleString()}</span>
                  </span>
                  <span>
                    Remaining: <strong className="font-mono text-mint">{remaining.toLocaleString()}</strong>
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-canvas border border-edge overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      result.exhausted ? "bg-coral" : "bg-ink/85"
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-2 text-xs tabular-nums">
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-canvas border border-edge px-2.5 py-1 font-mono text-ash">
                  <Clock className="h-3.5 w-3.5 text-ash" />
                  {result.expires_at ? new Date(result.expires_at).toLocaleDateString() : "No expiry"}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-canvas border border-edge px-2.5 py-1 font-mono text-ash">
                  <Gauge className="h-3.5 w-3.5 text-mint" />
                  {result.rpm_limit && result.rpm_limit > 0 ? `${result.rpm_limit} RPM` : "Unlimited RPM"}
                </span>
                {result.allowed_models && result.allowed_models.length > 0 ? (
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-canvas border border-edge px-2.5 py-1 font-mono text-ink">
                    <ShieldCheck className="h-3.5 w-3.5 text-ash" />
                    {result.allowed_models.join(", ")}
                  </span>
                ) : null}
              </div>

              {result.model_usage && result.model_usage.length > 0 ? (
                <div className="pt-3 border-t border-edge space-y-2">
                  <div className="text-xs font-medium text-ink">Usage by Model</div>
                  <div className="space-y-1.5 tabular-nums">
                    {result.model_usage.map((m) => (
                      <div
                        key={m.model}
                        className="rounded-lg bg-canvas border border-edge px-3 py-2 flex items-center justify-between text-xs font-mono"
                      >
                        <span className="text-ink truncate max-w-[55%]">{m.model}</span>
                        <span className="text-ash">
                          {m.tokens.toLocaleString()} tok · {m.requests} req
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="rounded-xl bg-coral/10 border border-coral/30 p-3.5 text-xs text-coral">
              {result.error?.message || "Invalid or unknown API key."}
            </div>
          )
        ) : null}
      </div>
    </main>
  );
}
