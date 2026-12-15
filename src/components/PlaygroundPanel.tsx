"use client";

import { useEffect, useState } from "react";
import { MessageSquare, Send, Trash2 } from "lucide-react";
import type { Dict } from "@/lib/i18n";
import { Button3D } from "./Button3D";
import type { ApiKeyItem, ComboItem, ProviderItem } from "./types";

type PlaygroundPanelProps = {
  keys: ApiKeyItem[];
  providers: ProviderItem[];
  combos: ComboItem[];
  t: Dict;
  onRefresh: () => void;
};

type ChatEntry = {
  role: "user" | "assistant";
  content: string;
  meta?: {
    provider: string;
    cache: string;
    latencyMs: number;
    tokens: number;
  };
  isError?: boolean;
};

export function PlaygroundPanel({ keys, providers, combos, t, onRefresh }: PlaygroundPanelProps) {
  const [selectedKeyId, setSelectedKeyId] = useState(keys[0]?.id || "");
  const [format, setFormat] = useState<"openai" | "anthropic">("openai");
  const [model, setModel] = useState("");
  const [systemPrompt, setSystemPrompt] = useState("");
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatEntry[]>([]);
  const [sending, setSending] = useState(false);

  const allModels: string[] = [];
  const seen = new Set<string>();
  for (const c of combos) {
    if (!seen.has(c.name)) {
      seen.add(c.name);
      allModels.push(c.name);
    }
  }
  for (const p of providers) {
    for (const m of p.models) {
      if (!seen.has(m)) {
        seen.add(m);
        allModels.push(m);
      }
    }
  }

  useEffect(() => {
    if (!selectedKeyId && keys.length > 0) {
      setSelectedKeyId(keys[0].id);
    }
  }, [keys, selectedKeyId]);

  useEffect(() => {
    if (!model && allModels.length > 0) {
      setModel(allModels[0]);
    }
  }, [allModels.length, model]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || !model.trim() || sending) return;

    const nextHistory = [...messages, { role: "user" as const, content: text }];
    setMessages(nextHistory);
    setInput("");
    setSending(true);

    try {
      const apiMessages = nextHistory
        .filter((m) => !m.isError)
        .map((m) => ({ role: m.role, content: m.content }));

      const res = await fetch("/api/admin/playground", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          api_key_id: selectedKeyId,
          model: model.trim(),
          format,
          system: systemPrompt.trim() || undefined,
          messages: apiMessages
        })
      });
      const data = (await res.json()) as {
        ok?: boolean;
        reply?: string;
        provider?: string;
        cache?: string;
        latency_ms?: number;
        tokens?: number;
        error?: string;
      };
      if (res.ok && data.ok) {
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: data.reply || "(empty response)",
            meta: {
              provider: data.provider || "unknown",
              cache: data.cache || "MISS",
              latencyMs: data.latency_ms || 0,
              tokens: data.tokens || 0
            }
          }
        ]);
        onRefresh();
      } else {
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: data.error || `Request failed (HTTP ${res.status})`,
            isError: true
          }
        ]);
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: err instanceof Error ? err.message : "Network error",
          isError: true
        }
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="relay-surface rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h2 className="font-display text-lg font-bold text-ink flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-slateaccent" />
              {t.playgroundTitle}
            </h2>
            <p className="text-xs text-ash mt-0.5">{t.playgroundSubtitle}</p>
          </div>
          <Button3D variant="neutral" size="sm" onClick={() => setMessages([])}>
            <Trash2 className="h-3.5 w-3.5" />
            <span>Reset Chat</span>
          </Button3D>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] text-ash mb-1">API Key</label>
            <select
              value={selectedKeyId}
              onChange={(e) => setSelectedKeyId(e.target.value)}
              className="relay-input w-full rounded-xl px-3 py-2 text-xs font-mono"
            >
              {keys.length === 0 ? <option value="">No API keys</option> : null}
              {keys.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-ash mb-1">Model / Combo</label>
            <input
              type="text"
              list="playground-models-list"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="gpt-4o or combo name"
              className="relay-input w-full rounded-xl px-3 py-2 text-xs font-mono"
            />
            <datalist id="playground-models-list">
              {allModels.map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="block text-[11px] text-ash mb-1">Endpoint Format</label>
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as "openai" | "anthropic")}
              className="relay-input w-full rounded-xl px-3 py-2 text-xs font-mono"
            >
              <option value="openai">OpenAI (/v1/chat/completions)</option>
              <option value="anthropic">Anthropic (/v1/messages)</option>
            </select>
          </div>
        </div>

        <input
          type="text"
          value={systemPrompt}
          onChange={(e) => setSystemPrompt(e.target.value)}
          placeholder="System prompt opsional (akan digabung dengan Global Prompt Injection jika aktif)"
          className="relay-input w-full rounded-xl px-3.5 py-2 text-xs"
        />
      </div>

      <div className="relay-surface rounded-2xl p-5 flex flex-col gap-4 min-h-[380px]">
        <div className="flex-1 space-y-3 overflow-y-auto max-h-[420px] pr-1">
          {messages.length === 0 ? (
            <div className="text-center py-14 text-xs text-ash">
              Kirim pesan untuk menguji routing provider, combo thinking, cache HIT/MISS, dan kuota API key secara langsung.
            </div>
          ) : (
            messages.map((m, idx) => (
              <div
                key={idx}
                className={`rounded-2xl p-3.5 text-sm leading-relaxed ${
                  m.role === "user"
                    ? "bg-muted border border-edge ml-auto max-w-[85%] text-ink"
                    : m.isError
                    ? "bg-coral/10 border border-coral/30 mr-auto max-w-[90%] text-coral"
                    : "bg-canvas border border-edge mr-auto max-w-[90%] text-ink"
                }`}
              >
                <div className="whitespace-pre-wrap break-words text-xs sm:text-sm">{m.content}</div>
                {m.meta ? (
                  <div className="mt-2.5 pt-2 border-t border-edge/70 flex items-center gap-2 flex-wrap text-[11px] font-mono text-ash">
                    <span className="rounded-md bg-muted px-2 py-0.5 text-ink">{m.meta.provider}</span>
                    <span
                      className={`rounded-md px-2 py-0.5 ${
                        m.meta.cache === "HIT" ? "bg-mint/15 text-mint" : "bg-muted text-ash"
                      }`}
                    >
                      cache:{m.meta.cache}
                    </span>
                    <span>{m.meta.latencyMs}ms</span>
                    <span>{m.meta.tokens} tok</span>
                  </div>
                ) : null}
              </div>
            ))
          )}
        </div>

        <form onSubmit={handleSend} className="flex items-center gap-2.5 pt-2 border-t border-edge">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ketik prompt uji coba..."
            className="relay-input flex-1 rounded-xl px-4 py-2.5 text-sm"
            disabled={sending}
          />
          <Button3D type="submit" variant="primary" disabled={sending || !input.trim()}>
            <Send className="h-4 w-4" />
            <span>{sending ? "..." : "Kirim"}</span>
          </Button3D>
        </form>
      </div>
    </div>
  );
}
