import { NextResponse } from "next/server";
import { getDb, type ComboRow, type ProviderRow } from "@/lib/db";
import { extractClientIp } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const db = getDb();
  const clientIp = extractClientIp(req);
  const blocked = db.prepare("SELECT ip FROM ip_blacklist WHERE ip = ?").get(clientIp);
  if (blocked) {
    return NextResponse.json(
      { error: { code: "ip_blacklisted", message: "Access denied: IP address is blacklisted" } },
      { status: 403 }
    );
  }

  const providers = db.prepare("SELECT * FROM providers WHERE enabled = 1").all() as ProviderRow[];
  const combos = db.prepare("SELECT * FROM combos WHERE enabled = 1").all() as ComboRow[];

  const created = Math.floor(Date.now() / 1000);
  const data: Array<{ id: string; object: string; created: number; owned_by: string }> = [];

  for (const combo of combos) {
    data.push({
      id: combo.name,
      object: "model",
      created,
      owned_by: "combo"
    });
  }

  for (const provider of providers) {
    let models: string[] = [];
    try {
      models = JSON.parse(provider.models_json || "[]") as string[];
    } catch {
      models = [];
    }
    for (const model of models) {
      data.push({
        id: `${provider.name.toLowerCase()}/${model}`,
        object: "model",
        created,
        owned_by: provider.type
      });
    }
  }

  return NextResponse.json({ object: "list", data });
}
