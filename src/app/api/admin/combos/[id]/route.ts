import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/config";
import { getDb, type ComboRow, type ComboTarget, type ThinkingLevel } from "@/lib/db";
import { sanitizeText } from "@/lib/security";

export const runtime = "nodejs";

export async function PATCH(req: Request, context: { params: { id: string } }) {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const db = getDb();
  const existing = db
    .prepare("SELECT * FROM combos WHERE id = ?")
    .get(context.params.id) as ComboRow | undefined;
  if (!existing) {
    return NextResponse.json({ error: "Combo not found" }, { status: 404 });
  }

  let body: {
    name?: string;
    strategy?: string;
    targets?: ComboTarget[];
    enabled?: boolean;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const nextName = body.name !== undefined ? sanitizeText(body.name, 80) || existing.name : existing.name;
  const nextStrategy =
    body.strategy === "round_robin" || body.strategy === "fastest" || body.strategy === "fallback"
      ? body.strategy
      : existing.strategy || "fallback";
  const nextEnabled = body.enabled !== undefined ? (body.enabled ? 1 : 0) : existing.enabled;

  let nextTargetsJson = existing.targets_json;
  if (Array.isArray(body.targets)) {
    const allowedThinking = new Set<ThinkingLevel>(["default", "off", "minimal", "low", "medium", "high", "max"]);
    const cleaned = body.targets
      .filter((t) => t && typeof t.providerId === "string" && typeof t.model === "string")
      .map((t) => ({
        providerId: t.providerId.trim(),
        model: t.model.trim(),
        thinking:
          typeof t.thinking === "string" && allowedThinking.has(t.thinking as ThinkingLevel)
            ? (t.thinking as ThinkingLevel)
            : "default"
      }))
      .filter((t) => t.providerId && t.model);
    if (cleaned.length > 0) {
      nextTargetsJson = JSON.stringify(cleaned);
    }
  }

  db.prepare(
    "UPDATE combos SET name = ?, strategy = ?, targets_json = ?, enabled = ? WHERE id = ?"
  ).run(nextName, nextStrategy, nextTargetsJson, nextEnabled, existing.id);

  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: Request, context: { params: { id: string } }) {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const db = getDb();
  db.prepare("DELETE FROM combos WHERE id = ?").run(context.params.id);
  return NextResponse.json({ ok: true });
}
