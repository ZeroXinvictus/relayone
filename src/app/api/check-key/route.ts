import { NextResponse } from "next/server";
import { getDb, type ApiKeyRow } from "@/lib/db";
import { extractClientIp } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function inspectKey(keyValue: string) {
  const db = getDb();
  const keyRow = db.prepare("SELECT * FROM api_keys WHERE key_value = ?").get(keyValue) as ApiKeyRow | undefined;
  if (!keyRow) {
    return NextResponse.json(
      { valid: false, error: { code: "invalid_api_key", message: "API key not found" } },
      { status: 404 }
    );
  }

  const remaining = Math.max(0, keyRow.token_limit - keyRow.tokens_used);
  const exhausted = keyRow.tokens_used >= keyRow.token_limit;

  const modelUsage = db
    .prepare(
      `SELECT model, COUNT(*) as requests, COALESCE(SUM(total_tokens), 0) as tokens, COALESCE(SUM(cached), 0) as cache_hits
       FROM usage_logs
       WHERE api_key_id = ?
       GROUP BY model
       ORDER BY tokens DESC`
    )
    .all(keyRow.id);

  const isExpired = Boolean(
    keyRow.expires_at && Number.isFinite(Date.parse(keyRow.expires_at)) && Date.now() > Date.parse(keyRow.expires_at)
  );
  let allowedModels: string[] = [];
  try {
    const p = JSON.parse(keyRow.allowed_models_json || "[]");
    if (Array.isArray(p)) allowedModels = p;
  } catch {
    allowedModels = [];
  }

  return NextResponse.json({
    valid: true,
    name: keyRow.name,
    enabled: keyRow.enabled === 1,
    token_limit: keyRow.token_limit,
    tokens_used: keyRow.tokens_used,
    tokens_remaining: remaining,
    exhausted,
    expires_at: keyRow.expires_at || null,
    is_expired: isExpired,
    rpm_limit: keyRow.rpm_limit || 0,
    allowed_models: allowedModels,
    updated_at: keyRow.updated_at,
    model_usage: modelUsage
  });
}

function checkBlocked(req: Request): NextResponse | null {
  const db = getDb();
  const ip = extractClientIp(req);
  const blocked = db.prepare("SELECT ip FROM ip_blacklist WHERE ip = ?").get(ip);
  if (blocked) {
    return NextResponse.json(
      { valid: false, error: { code: "ip_blacklisted", message: "IP address is blacklisted" } },
      { status: 403 }
    );
  }
  return null;
}

export async function GET(req: Request) {
  const blocked = checkBlocked(req);
  if (blocked) return blocked;
  const url = new URL(req.url);
  const auth = req.headers.get("authorization");
  const bearer = auth && auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  const key = bearer || req.headers.get("x-api-key")?.trim() || url.searchParams.get("key")?.trim() || "";
  if (!key) {
    return NextResponse.json(
      { valid: false, error: { code: "missing_api_key", message: "Provide API key via header or ?key=" } },
      { status: 400 }
    );
  }
  return inspectKey(key);
}

export async function POST(req: Request) {
  const blocked = checkBlocked(req);
  if (blocked) return blocked;
  const auth = req.headers.get("authorization");
  const bearer = auth && auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  let bodyKey = "";
  try {
    const body = (await req.json()) as { key?: string; apiKey?: string };
    bodyKey = (body.key || body.apiKey || "").trim();
  } catch {
    bodyKey = "";
  }
  const key = bearer || req.headers.get("x-api-key")?.trim() || bodyKey;
  if (!key) {
    return NextResponse.json(
      { valid: false, error: { code: "missing_api_key", message: "Provide API key in body or header" } },
      { status: 400 }
    );
  }
  return inspectKey(key);
}
