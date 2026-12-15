import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/config";
import { getDb, type ApiKeyRow } from "@/lib/db";
import { generateApiKey, generateId, sanitizeText } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseAllowedModels(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((x) => sanitizeText(x, 120)).filter(Boolean);
  }
  if (typeof raw === "string") {
    return raw
      .split(/[\r\n,]+/)
      .map((x) => x.trim())
      .filter(Boolean);
  }
  return [];
}

function serializeKey(row: ApiKeyRow) {
  let allowedModels: string[] = [];
  try {
    const parsed = JSON.parse(row.allowed_models_json || "[]");
    if (Array.isArray(parsed)) allowedModels = parsed;
  } catch {
    allowedModels = [];
  }
  return {
    ...row,
    rpm_limit: row.rpm_limit || 0,
    expires_at: row.expires_at || null,
    allowed_models: allowedModels
  };
}

export async function GET() {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const db = getDb();
  const rows = db.prepare("SELECT * FROM api_keys ORDER BY created_at DESC").all() as ApiKeyRow[];
  return NextResponse.json({ keys: rows.map(serializeKey) });
}

export async function POST(req: Request) {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: {
    name?: string;
    token_limit?: number;
    expires_days?: number | string | null;
    expires_at?: string | null;
    rpm_limit?: number | string;
    allowed_models?: string | string[];
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const name = sanitizeText(body.name, 80);
  const tokenLimit = Math.floor(Number(body.token_limit));
  if (!name) {
    return NextResponse.json({ error: "API key name is required" }, { status: 400 });
  }
  if (!Number.isFinite(tokenLimit) || tokenLimit < 1 || tokenLimit > 1000000000) {
    return NextResponse.json({ error: "Token limit must be between 1 and 1,000,000,000" }, { status: 400 });
  }

  const rpmRaw = Math.floor(Number(body.rpm_limit ?? 0));
  const rpmLimit = Number.isFinite(rpmRaw) && rpmRaw > 0 && rpmRaw <= 100000 ? rpmRaw : 0;

  let expiresAt: string | null = null;
  if (body.expires_at && typeof body.expires_at === "string" && Number.isFinite(Date.parse(body.expires_at))) {
    expiresAt = new Date(body.expires_at).toISOString();
  } else if (body.expires_days !== undefined && body.expires_days !== null && String(body.expires_days).trim() !== "") {
    const days = Number(body.expires_days);
    if (Number.isFinite(days) && days > 0 && days <= 3650) {
      expiresAt = new Date(Date.now() + days * 86400 * 1000).toISOString();
    }
  }

  const allowedModels = parseAllowedModels(body.allowed_models);

  const db = getDb();
  const now = new Date().toISOString();
  const id = generateId("key");
  const keyValue = generateApiKey();

  db.prepare(
    `INSERT INTO api_keys (id, name, key_value, token_limit, tokens_used, enabled, expires_at, rpm_limit, allowed_models_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, 0, 1, ?, ?, ?, ?, ?)`
  ).run(id, name, keyValue, tokenLimit, expiresAt, rpmLimit, JSON.stringify(allowedModels), now, now);

  const created = db.prepare("SELECT * FROM api_keys WHERE id = ?").get(id) as ApiKeyRow;
  return NextResponse.json({ key: serializeKey(created) }, { status: 201 });
}
