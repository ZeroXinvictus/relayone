import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/config";
import { getDb, type ProviderRow } from "@/lib/db";
import { sanitizeText, validateUpstreamUrl } from "@/lib/security";

export const runtime = "nodejs";

export async function PATCH(req: Request, context: { params: { id: string } }) {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = getDb();
  const existing = db
    .prepare("SELECT * FROM providers WHERE id = ?")
    .get(context.params.id) as ProviderRow | undefined;
  if (!existing) {
    return NextResponse.json({ error: "Provider not found" }, { status: 404 });
  }

  let body: {
    name?: string;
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

  const nextName = body.name !== undefined ? sanitizeText(body.name, 80) : existing.name;
  let nextBaseUrl = existing.base_url;
  if (body.base_url !== undefined) {
    const check = validateUpstreamUrl(body.base_url);
    if (!check.ok || !check.normalized) {
      return NextResponse.json({ error: check.error || "Invalid base URL" }, { status: 400 });
    }
    nextBaseUrl = check.normalized;
  }

  let nextKeysJson = existing.api_keys_json;
  if (body.api_keys !== undefined) {
    const arr = Array.isArray(body.api_keys)
      ? body.api_keys
      : typeof body.api_keys === "string"
      ? body.api_keys.split(/\r?\n/)
      : [];
    const cleaned = arr.map((k) => k.trim()).filter(Boolean).slice(0, 100);
    if (cleaned.length > 0) {
      nextKeysJson = JSON.stringify(cleaned);
    }
  }

  let nextModelsJson = existing.models_json;
  if (body.models !== undefined) {
    const arr = Array.isArray(body.models)
      ? body.models
      : typeof body.models === "string"
      ? body.models.split(/[,\r\n]+/)
      : [];
    nextModelsJson = JSON.stringify(arr.map((m) => m.trim()).filter(Boolean).slice(0, 200));
  }

  const nextEnabled = body.enabled !== undefined ? (body.enabled ? 1 : 0) : existing.enabled;

  db.prepare(
    `UPDATE providers SET name = ?, base_url = ?, api_keys_json = ?, models_json = ?, enabled = ? WHERE id = ?`
  ).run(nextName, nextBaseUrl, nextKeysJson, nextModelsJson, nextEnabled, existing.id);

  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: Request, context: { params: { id: string } }) {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const db = getDb();
  const res = db.prepare("DELETE FROM providers WHERE id = ?").run(context.params.id);
  if (res.changes === 0) {
    return NextResponse.json({ error: "Provider not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
