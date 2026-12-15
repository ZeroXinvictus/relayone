import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/config";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";

export async function POST(req: Request) {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { days?: number };
  try {
    body = (await req.json()) as { days?: number };
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const days = Math.floor(Number(body.days ?? 30));
  if (!Number.isFinite(days) || days < 0 || days > 3650) {
    return NextResponse.json({ error: "Days must be between 0 and 3650" }, { status: 400 });
  }

  const db = getDb();
  let deleted = 0;
  if (days === 0) {
    deleted = db.prepare("DELETE FROM usage_logs").run().changes;
  } else {
    const cutoff = new Date(Date.now() - days * 86400 * 1000).toISOString();
    deleted = db.prepare("DELETE FROM usage_logs WHERE created_at < ?").run(cutoff).changes;
  }
  db.pragma("optimize");

  return NextResponse.json({ ok: true, deleted, days });
}
