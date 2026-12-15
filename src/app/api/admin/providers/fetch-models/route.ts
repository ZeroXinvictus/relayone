import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/config";
import { getDb, type ProviderRow } from "@/lib/db";
import { validateUpstreamUrl } from "@/lib/security";

export const runtime = "nodejs";

function extractModelIds(payload: unknown): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const push = (val: unknown) => {
    if (typeof val !== "string") return;
    const raw = val.trim();
    const cleaned = raw.startsWith("models/") ? raw.slice(7) : raw;
    if (!cleaned || seen.has(cleaned)) return;
    seen.add(cleaned);
    out.push(cleaned);
  };

  if (Array.isArray(payload)) {
    for (const item of payload) {
      if (typeof item === "string") push(item);
      else if (item && typeof item === "object") {
        const obj = item as { id?: unknown; name?: unknown };
        push(obj.id ?? obj.name);
      }
    }
    return out;
  }

  if (payload && typeof payload === "object") {
    const obj = payload as { data?: unknown; models?: unknown };
    if (Array.isArray(obj.data)) {
      for (const item of obj.data) {
        if (typeof item === "string") push(item);
        else if (item && typeof item === "object") {
          const rec = item as { id?: unknown; name?: unknown };
          push(rec.id ?? rec.name);
        }
      }
    }
    if (Array.isArray(obj.models)) {
      for (const item of obj.models) {
        if (typeof item === "string") push(item);
        else if (item && typeof item === "object") {
          const rec = item as { id?: unknown; name?: unknown };
          push(rec.id ?? rec.name);
        }
      }
    }
  }
  return out;
}

export async function POST(req: Request) {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: {
    provider_id?: string;
    type?: "openai" | "anthropic" | "custom";
    base_url?: string;
    api_keys?: string | string[];
    save?: boolean;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const db = getDb();
  let providerType: "openai" | "anthropic" | "custom" = body.type || "custom";
  let rawBaseUrl = body.base_url || "";
  let firstKey = "";
  let targetProvider: ProviderRow | undefined;

  if (body.provider_id) {
    targetProvider = db
      .prepare("SELECT * FROM providers WHERE id = ?")
      .get(body.provider_id) as ProviderRow | undefined;
    if (!targetProvider) {
      return NextResponse.json({ error: "Provider not found" }, { status: 404 });
    }
    providerType = targetProvider.type;
    rawBaseUrl = targetProvider.base_url;
    const storedKeys = (JSON.parse(targetProvider.api_keys_json || "[]") as string[])
      .map((k) => k.trim())
      .filter(Boolean);
    firstKey = storedKeys[0] || "";
  } else {
    const parsedKeys = Array.isArray(body.api_keys)
      ? body.api_keys.map((k) => String(k).trim()).filter(Boolean)
      : typeof body.api_keys === "string"
      ? body.api_keys
          .split(/[\r\n,]+/)
          .map((k) => k.trim())
          .filter(Boolean)
      : [];
    firstKey = parsedKeys[0] || "";
  }

  const urlCheck = validateUpstreamUrl(rawBaseUrl);
  if (!urlCheck.ok || !urlCheck.normalized) {
    return NextResponse.json({ error: urlCheck.error || "Invalid base URL" }, { status: 400 });
  }

  const normalized = urlCheck.normalized;
  const modelsUrl =
    providerType === "anthropic"
      ? normalized.endsWith("/v1")
        ? `${normalized}/models`
        : `${normalized}/v1/models`
      : `${normalized}/models`;

  const headers: Record<string, string> = {};
  if (firstKey) {
    if (providerType === "anthropic") {
      headers["x-api-key"] = firstKey;
      headers["anthropic-version"] = "2023-06-01";
    } else {
      headers["authorization"] = `Bearer ${firstKey}`;
    }
  } else if (providerType === "anthropic") {
    headers["anthropic-version"] = "2023-06-01";
  }

  const startedAt = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);

  try {
    const res = await fetch(modelsUrl, {
      method: "GET",
      headers,
      redirect: "error",
      signal: controller.signal
    });
    const latencyMs = Date.now() - startedAt;

    if (!res.ok) {
      return NextResponse.json(
        {
          ok: false,
          http_status: res.status,
          latency_ms: latencyMs,
          error: `Upstream returned HTTP ${res.status}`
        },
        { status: 502 }
      );
    }

    const json = (await res.json()) as unknown;
    const models = extractModelIds(json);
    if (models.length === 0) {
      return NextResponse.json(
        {
          ok: false,
          http_status: res.status,
          latency_ms: latencyMs,
          error: "Upstream responded 200 but no models were found in response"
        },
        { status: 422 }
      );
    }

    if (targetProvider && body.save !== false) {
      const now = new Date().toISOString();
      db.prepare(
        "UPDATE providers SET models_json = ?, last_status = 'online', last_checked_at = ? WHERE id = ?"
      ).run(JSON.stringify(models), now, targetProvider.id);
    }

    return NextResponse.json({
      ok: true,
      models,
      count: models.length,
      latency_ms: latencyMs
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        latency_ms: Date.now() - startedAt,
        error: err instanceof Error ? err.message : "Failed to fetch models"
      },
      { status: 502 }
    );
  } finally {
    clearTimeout(timer);
  }
}
