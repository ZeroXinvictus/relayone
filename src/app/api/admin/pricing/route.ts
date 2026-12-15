import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/config";
import { getDb, type ModelPricingRow } from "@/lib/db";
import { sanitizeText } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const db = getDb();
  const rows = db.prepare("SELECT * FROM model_pricing ORDER BY model ASC").all() as ModelPricingRow[];
  return NextResponse.json({ pricing: rows });
}

export async function POST(req: Request) {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  let body: { model?: string; input_per_1m?: number; output_per_1m?: number };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const model = sanitizeText(body.model, 120);
  const inputPer1m = Number(body.input_per_1m ?? 0);
  const outputPer1m = Number(body.output_per_1m ?? 0);
  if (!model) {
    return NextResponse.json({ error: "Model ID is required" }, { status: 400 });
  }
  if (!Number.isFinite(inputPer1m) || inputPer1m < 0 || !Number.isFinite(outputPer1m) || outputPer1m < 0) {
    return NextResponse.json({ error: "Pricing must be non-negative numbers" }, { status: 400 });
  }

  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO model_pricing (model, input_per_1m, output_per_1m, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(model) DO UPDATE SET input_per_1m = excluded.input_per_1m, output_per_1m = excluded.output_per_1m, updated_at = excluded.updated_at`
  ).run(model, inputPer1m, outputPer1m, now);

  return NextResponse.json({ ok: true, model, input_per_1m: inputPer1m, output_per_1m: outputPer1m });
}

export async function DELETE(req: Request) {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const url = new URL(req.url);
  const model = sanitizeText(url.searchParams.get("model"), 120);
  if (!model) {
    return NextResponse.json({ error: "Model query param is required" }, { status: 400 });
  }
  getDb().prepare("DELETE FROM model_pricing WHERE model = ?").run(model);
  return NextResponse.json({ ok: true });
}
