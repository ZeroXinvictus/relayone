import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/config";
import { sanitizeText, validateUpstreamUrl } from "@/lib/security";

export const runtime = "nodejs";

export async function POST(req: Request) {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: {
    type?: string;
    api_type?: string;
    base_url?: string;
    api_key?: string;
    model_id?: string;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const type = body.type === "anthropic" ? "anthropic" : "openai";
  const urlCheck = validateUpstreamUrl(body.base_url || "");
  if (!urlCheck.ok || !urlCheck.normalized) {
    return NextResponse.json({ ok: false, error: urlCheck.error || "Invalid base URL" }, { status: 400 });
  }

  const base = urlCheck.normalized.replace(/\/+$/, "");
  const apiKey = sanitizeText(body.api_key, 400);
  const modelId = sanitizeText(body.model_id, 120);
  const started = Date.now();

  const headers: Record<string, string> = { "content-type": "application/json" };
  if (type === "anthropic") {
    if (apiKey) headers["x-api-key"] = apiKey;
    headers["anthropic-version"] = "2023-06-01";
  } else if (apiKey) {
    headers["authorization"] = `Bearer ${apiKey}`;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);

    if (modelId) {
      const endpoint =
        type === "anthropic"
          ? base.endsWith("/v1")
            ? `${base}/messages`
            : `${base}/v1/messages`
          : body.api_type === "responses"
          ? `${base}/responses`
          : `${base}/chat/completions`;

      const payload =
        type === "anthropic"
          ? { model: modelId, max_tokens: 4, messages: [{ role: "user", content: "hi" }] }
          : body.api_type === "responses"
          ? { model: modelId, input: "hi", max_output_tokens: 4 }
          : { model: modelId, max_tokens: 4, messages: [{ role: "user", content: "hi" }] };

      const res = await fetch(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
        signal: controller.signal
      });
      clearTimeout(timer);
      const latency = Date.now() - started;
      if (res.ok) {
        return NextResponse.json({ ok: true, status: "online", latency_ms: latency, detail: `Validated ${modelId} (HTTP ${res.status})` });
      }
      return NextResponse.json({ ok: false, status: "offline", latency_ms: latency, detail: `HTTP ${res.status}` });
    }

    const modelsEndpoint =
      type === "anthropic"
        ? base.endsWith("/v1")
          ? `${base}/models`
          : `${base}/v1/models`
        : `${base}/models`;

    const res = await fetch(modelsEndpoint, {
      method: "GET",
      headers,
      signal: controller.signal
    });
    clearTimeout(timer);
    const latency = Date.now() - started;
    if (res.ok) {
      let models: string[] = [];
      try {
        const json = (await res.json()) as { data?: Array<{ id?: string }> };
        if (Array.isArray(json.data)) {
          models = json.data.map((m) => String(m.id || "").trim()).filter(Boolean).slice(0, 120);
        }
      } catch {
        models = [];
      }
      return NextResponse.json({
        ok: true,
        status: "online",
        latency_ms: latency,
        models,
        detail: models.length > 0 ? `Connected · ${models.length} models` : `Connected (HTTP ${res.status})`
      });
    }
    return NextResponse.json({ ok: false, status: "offline", latency_ms: latency, detail: `HTTP ${res.status}` });
  } catch (err) {
    const latency = Date.now() - started;
    const msg = err instanceof Error ? err.message : "Connection failed";
    return NextResponse.json({ ok: false, status: "offline", latency_ms: latency, detail: msg });
  }
}
