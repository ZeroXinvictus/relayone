import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/config";
import { getDb, type ComboRow, type ComboTarget, type ThinkingLevel } from "@/lib/db";
import { generateId, sanitizeText } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const db = getDb();
  const rows = db.prepare("SELECT * FROM combos ORDER BY created_at DESC").all() as ComboRow[];
  return NextResponse.json({
    combos: rows.map((r) => ({
      id: r.id,
      name: r.name,
      strategy: r.strategy || "fallback",
      targets: JSON.parse(r.targets_json || "[]") as ComboTarget[],
      enabled: r.enabled === 1,
      created_at: r.created_at
    }))
  });
}

export async function POST(req: Request) {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  let body: { name?: string; strategy?: string; targets?: ComboTarget[] };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const name = sanitizeText(body.name, 80);
  const strategy = body.strategy === "round_robin" || body.strategy === "fastest" ? body.strategy : "fallback";
  const allowedThinking = new Set<ThinkingLevel>(["default", "off", "minimal", "low", "medium", "high", "max"]);
  const targets = Array.isArray(body.targets)
    ? body.targets
        .filter((t) => t && typeof t.providerId === "string" && typeof t.model === "string")
        .map((t) => {
          const th = typeof t.thinking === "string" && allowedThinking.has(t.thinking as ThinkingLevel)
            ? (t.thinking as ThinkingLevel)
            : "default";
          return { providerId: t.providerId.trim(), model: t.model.trim(), thinking: th };
        })
        .filter((t) => t.providerId && t.model)
    : [];

  if (!name || targets.length === 0) {
    return NextResponse.json({ error: "Combo name and at least one target are required" }, { status: 400 });
  }

  const db = getDb();
  const id = generateId("cmb");
  const now = new Date().toISOString();
  try {
    db.prepare(
      `INSERT INTO combos (id, name, strategy, targets_json, enabled, created_at) VALUES (?, ?, ?, ?, 1, ?)`
    ).run(id, name, strategy, JSON.stringify(targets), now);
  } catch {
    return NextResponse.json({ error: "Combo name already exists" }, { status: 409 });
  }

  return NextResponse.json({ combo: { id, name, strategy, targets, enabled: true, created_at: now } }, { status: 201 });
}
