import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/config";
import { getDb, type ProviderRow } from "@/lib/db";
import { validateUpstreamUrl } from "@/lib/security";

export const runtime = "nodejs";

export async function POST(_req: Request, context: { params: { id: string } }) {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = getDb();
  const provider = db
    .prepare("SELECT * FROM providers WHERE id = ?")
    .get(context.params.id) as ProviderRow | undefined;
  if (!provider) {
    return NextResponse.json({ error: "Provider not found" }, { status: 404 });
  }

  const urlCheck = validateUpstreamUrl(provider.base_url);
  if (!urlCheck.ok || !urlCheck.normalized) {
    return NextResponse.json({ error: urlCheck.error || "Invalid base URL" }, { status: 400 });
  }

  const keys = (JSON.parse(provider.api_keys_json || "[]") as string[]).filter(Boolean);
  if (keys.length === 0) {
    const now = new Date().toISOString();
    db.prepare("UPDATE providers SET last_status = 'offline', last_checked_at = ? WHERE id = ?").run(
      now,
      provider.id
    );
    return NextResponse.json({ status: "offline", detail: "No API keys configured", latency_ms: 0 });
  }

  const startedAt = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);

  try {
    const checkUrl =
      provider.type === "anthropic"
        ? urlCheck.normalized.endsWith("/v1")
          ? `${urlCheck.normalized}/models`
          : `${urlCheck.normalized}/v1/models`
        : `${urlCheck.normalized}/models`;
    const headers: Record<string, string> =
      provider.type === "anthropic"
        ? { "x-api-key": keys[0], "anthropic-version": "2023-06-01" }
        : { authorization: `Bearer ${keys[0]}` };

    const res = await fetch(checkUrl, {
      method: "GET",
      headers,
      redirect: "error",
      signal: controller.signal
    });
    const latencyMs = Date.now() - startedAt;
    const online = res.status >= 200 && res.status < 300;
    const status = online ? "online" : "offline";
    const now = new Date().toISOString();

    db.prepare("UPDATE providers SET last_status = ?, last_checked_at = ? WHERE id = ?").run(
      status,
      now,
      provider.id
    );

    return NextResponse.json({
      status,
      http_status: res.status,
      latency_ms: latencyMs,
      detail: online ? "Provider reachable and key accepted" : `Upstream returned HTTP ${res.status}`
    });
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    const now = new Date().toISOString();
    db.prepare("UPDATE providers SET last_status = 'offline', last_checked_at = ? WHERE id = ?").run(
      now,
      provider.id
    );
    return NextResponse.json({
      status: "offline",
      latency_ms: latencyMs,
      detail: err instanceof Error ? err.message : "Connection failed"
    });
  } finally {
    clearTimeout(timer);
  }
}
