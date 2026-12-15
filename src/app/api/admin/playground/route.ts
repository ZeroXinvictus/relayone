import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/config";
import { getDb, type ApiKeyRow } from "@/lib/db";
import { handleGatewayRequest } from "@/lib/gateway";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: {
    api_key_id?: string;
    model?: string;
    format?: "openai" | "anthropic";
    system?: string;
    messages?: Array<{ role: "user" | "assistant"; content: string }>;
    temperature?: number;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const db = getDb();
  const keyRow = body.api_key_id
    ? (db.prepare("SELECT * FROM api_keys WHERE id = ?").get(body.api_key_id) as ApiKeyRow | undefined)
    : (db.prepare("SELECT * FROM api_keys WHERE enabled = 1 ORDER BY created_at DESC LIMIT 1").get() as
        | ApiKeyRow
        | undefined);

  if (!keyRow) {
    return NextResponse.json({ error: "Create at least one API key first to test in Playground" }, { status: 400 });
  }

  const model = (body.model || "").trim();
  const msgs = Array.isArray(body.messages) ? body.messages : [];
  if (!model || msgs.length === 0) {
    return NextResponse.json({ error: "Model and messages are required" }, { status: 400 });
  }

  const format = body.format === "anthropic" ? "anthropic" : "openai";
  const startedAt = Date.now();

  const payload =
    format === "anthropic"
      ? {
          model,
          max_tokens: 1024,
          system: body.system || undefined,
          messages: msgs,
          stream: false
        }
      : {
          model,
          messages: [
            ...(body.system ? [{ role: "system", content: body.system }] : []),
            ...msgs
          ],
          temperature: typeof body.temperature === "number" ? body.temperature : undefined,
          stream: false
        };

  const proxyHeaders: Record<string, string> = {
    "content-type": "application/json",
    ...(format === "anthropic"
      ? { "x-api-key": keyRow.key_value, "anthropic-version": "2023-06-01" }
      : { authorization: `Bearer ${keyRow.key_value}` })
  };

  const syntheticReq = new Request("http://127.0.0.1/v1/playground", {
    method: "POST",
    headers: proxyHeaders,
    body: JSON.stringify(payload)
  });

  const gwRes = await handleGatewayRequest(syntheticReq, format);
  const latencyMs = Date.now() - startedAt;
  const cacheStatus = gwRes.headers.get("x-relayone-cache") || "MISS";
  const providerUsed = gwRes.headers.get("x-relayone-provider") || (cacheStatus === "HIT" ? "cache" : "unknown");
  const json = (await gwRes.json()) as Record<string, unknown>;

  if (!gwRes.ok) {
    const errObj = (json.error || {}) as { code?: string; message?: string };
    return NextResponse.json(
      {
        ok: false,
        status: gwRes.status,
        latency_ms: latencyMs,
        error: errObj.message || `Gateway returned HTTP ${gwRes.status}`,
        code: errObj.code || "gateway_error"
      },
      { status: gwRes.status }
    );
  }

  let reply = "";
  let totalTokens = 0;
  if (format === "anthropic") {
    const contentArr = Array.isArray(json.content) ? json.content : [];
    const first = contentArr[0] as { text?: string } | undefined;
    reply = first?.text || "";
    const u = (json.usage || {}) as { input_tokens?: number; output_tokens?: number };
    totalTokens = (u.input_tokens || 0) + (u.output_tokens || 0);
  } else {
    const choices = Array.isArray(json.choices) ? json.choices : [];
    const first = choices[0] as { message?: { content?: string } } | undefined;
    reply = first?.message?.content || "";
    const u = (json.usage || {}) as { total_tokens?: number };
    totalTokens = u.total_tokens || 0;
  }

  return NextResponse.json({
    ok: true,
    status: gwRes.status,
    reply,
    provider: providerUsed,
    cache: cacheStatus,
    latency_ms: latencyMs,
    tokens: totalTokens
  });
}
