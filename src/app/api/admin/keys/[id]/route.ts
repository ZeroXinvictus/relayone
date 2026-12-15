import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/config";
import { getDb, type ApiKeyRow } from "@/lib/db";
import { sanitizeText } from "@/lib/security";

export const runtime = "nodejs";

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

export async function PATCH(req: Request, context: { params: { id: string } }) {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const id = context.params.id;
  const db = getDb();
  const existing = db.prepare("SELECT * FROM api_keys WHERE id = ?").get(id) as ApiKeyRow | undefined;
  if (!existing) {
    return NextResponse.json({ error: "API key not found" }, { status: 404 });
  }

  let body: {
    name?: string;
    token_limit?: number;
    add_tokens?: number;
    reset_usage?: boolean;
    enabled?: boolean;
    expires_at?: string | null;
    expires_days?: number | string | null;
    rpm_limit?: number | string;
    allowed_models?: string | string[];
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const nextName = body.name !== undefined ? sanitizeText(body.name, 80) : existing.name;
  if (!nextName) {
    return NextResponse.json({ error: "Name cannot be empty" }, { status: 400 });
  }

  let nextLimit = existing.token_limit;
  if (body.token_limit !== undefined) {
    const parsed = Math.floor(Number(body.token_limit));
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1000000000) {
      return NextResponse.json({ error: "Invalid token_limit" }, { status: 400 });
    }
    nextLimit = parsed;
  }
  if (body.add_tokens !== undefined) {
    const delta = Math.floor(Number(body.add_tokens));
    if (!Number.isFinite(delta) || delta < 1 || delta > 1000000000) {
      return NextResponse.json({ error: "Invalid add_tokens amount" }, { status: 400 });
    }
    nextLimit = existing.token_limit + delta;
  }

  let nextExpiresAt: string | null = existing.expires_at ?? null;
  if (body.expires_at !== undefined) {
    nextExpiresAt =
      body.expires_at && Number.isFinite(Date.parse(body.expires_at))
        ? new Date(body.expires_at).toISOString()
        : null;
  } else if (body.expires_days !== undefined) {
    if (body.expires_days === null || String(body.expires_days).trim() === "" || Number(body.expires_days) <= 0) {
      nextExpiresAt = null;
    } else {
      const days = Number(body.expires_days);
      if (Number.isFinite(days) && days > 0 && days <= 3650) {
        nextExpiresAt = new Date(Date.now() + days * 86400 * 1000).toISOString();
      }
    }
  }

  let nextRpm = existing.rpm_limit || 0;
  if (body.rpm_limit !== undefined) {
    const r = Math.floor(Number(body.rpm_limit));
    nextRpm = Number.isFinite(r) && r > 0 && r <= 100000 ? r : 0;
  }

  const nextAllowedJson =
    body.allowed_models !== undefined
      ? JSON.stringify(parseAllowedModels(body.allowed_models))
      : existing.allowed_models_json || "[]";

  const nextUsed = body.reset_usage ? 0 : existing.tokens_used;
  const nextEnabled = body.enabled !== undefined ? (body.enabled ? 1 : 0) : existing.enabled;
  const now = new Date().toISOString();

  db.prepare(
    `UPDATE api_keys
     SET name = ?, token_limit = ?, tokens_used = ?, enabled = ?, expires_at = ?, rpm_limit = ?, allowed_models_json = ?, updated_at = ?
     WHERE id = ?`
  ).run(nextName, nextLimit, nextUsed, nextEnabled, nextExpiresAt, nextRpm, nextAllowedJson, now, id);

  const updated = db.prepare("SELECT * FROM api_keys WHERE id = ?").get(id) as ApiKeyRow;
  let allowedModels: string[] = [];
  try {
    const p = JSON.parse(updated.allowed_models_json || "[]");
    if (Array.isArray(p)) allowedModels = p;
  } catch {
    allowedModels = [];
  }
  return NextResponse.json({
    key: { ...updated, allowed_models: allowedModels }
  });
}

export async function DELETE(_req: Request, context: { params: { id: string } }) {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const db = getDb();
  const result = db.prepare("DELETE FROM api_keys WHERE id = ?").run(context.params.id);
  if (result.changes === 0) {
    return NextResponse.json({ error: "API key not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
