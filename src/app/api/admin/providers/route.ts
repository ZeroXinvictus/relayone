import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/config";
import { getDb, type ProviderRow } from "@/lib/db";
import { generateId, sanitizeText, validateUpstreamUrl } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function maskKey(k: string): string {
  if (k.length <= 8) return "••••••••";
  return `${k.slice(0, 5)}••••${k.slice(-4)}`;
}

function serializeProvider(row: ProviderRow) {
  let keys: string[] = [];
  let models: string[] = [];
  try {
    keys = JSON.parse(row.api_keys_json || "[]") as string[];
  } catch {
    keys = [];
  }
  try {
    models = JSON.parse(row.models_json || "[]") as string[];
  } catch {
    models = [];
  }
  return {
    id: row.id,
    name: row.name,
    prefix: row.prefix || "",
    type: row.type,
    api_type: row.api_type || "chat_completions",
    base_url: row.base_url,
    key_count: keys.length,
    masked_keys: keys.map(maskKey),
    models,
    enabled: row.enabled === 1,
    last_status: row.last_status,
    last_checked_at: row.last_checked_at,
    created_at: row.created_at
  };
}

export async function GET() {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const db = getDb();
  const rows = db.prepare("SELECT * FROM providers ORDER BY created_at ASC").all() as ProviderRow[];
  return NextResponse.json({ providers: rows.map(serializeProvider) });
}

export async function POST(req: Request) {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: {
    name?: string;
    prefix?: string;
    type?: string;
    api_type?: string;
    base_url?: string;
    api_keys?: string[] | string;
    models?: string[] | string;
    enabled?: boolean;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const name = sanitizeText(body.name, 80);
  const prefix = sanitizeText(body.prefix, 32).toLowerCase().replace(/[^a-z0-9._-]/g, "");
  const type = body.type === "openai" || body.type === "anthropic" || body.type === "custom" ? body.type : "custom";
  const apiType = body.api_type === "responses" ? "responses" : "chat_completions";
  const defaultUrl =
    type === "openai"
      ? "https://api.openai.com/v1"
      : type === "anthropic"
      ? "https://api.anthropic.com"
      : "";
  const urlCheck = validateUpstreamUrl(body.base_url || defaultUrl);

  if (!name) {
    return NextResponse.json({ error: "Provider name is required" }, { status: 400 });
  }
  if (!urlCheck.ok || !urlCheck.normalized) {
    return NextResponse.json({ error: urlCheck.error || "Invalid base URL" }, { status: 400 });
  }

  const rawKeys = Array.isArray(body.api_keys)
    ? body.api_keys
    : typeof body.api_keys === "string"
    ? body.api_keys.split(/\r?\n/)
    : [];
  const apiKeys = rawKeys.map((k) => k.trim()).filter(Boolean).slice(0, 100);

  const rawModels = Array.isArray(body.models)
    ? body.models
    : typeof body.models === "string"
    ? body.models.split(/[,\r\n]+/)
    : [];
  const models = rawModels.map((m) => m.trim()).filter(Boolean).slice(0, 200);

  const db = getDb();
  const id = generateId("prv");
  const now = new Date().toISOString();
  const enabled = body.enabled === false ? 0 : 1;

  db.prepare(
    `INSERT INTO providers (id, name, prefix, type, api_type, base_url, api_keys_json, models_json, enabled, last_status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'unchecked', ?)`
  ).run(id, name, prefix, type, apiType, urlCheck.normalized, JSON.stringify(apiKeys), JSON.stringify(models), enabled, now);

  const created = db.prepare("SELECT * FROM providers WHERE id = ?").get(id) as ProviderRow;
  return NextResponse.json({ provider: serializeProvider(created) }, { status: 201 });
}
