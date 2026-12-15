import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/config";
import { getDb, type BlacklistRow } from "@/lib/db";
import { normalizeIp, sanitizeText } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const db = getDb();
  const items = db.prepare("SELECT * FROM ip_blacklist ORDER BY created_at DESC").all() as BlacklistRow[];
  return NextResponse.json({ items });
}

export async function POST(req: Request) {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  let body: { ip?: string; reason?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const rawIp = typeof body.ip === "string" ? body.ip.trim() : "";
  if (!rawIp || !/^[0-9a-fA-F:.]{2,45}$/.test(rawIp)) {
    return NextResponse.json({ error: "Valid IPv4 or IPv6 address required" }, { status: 400 });
  }
  const ip = normalizeIp(rawIp);
  const reason = sanitizeText(body.reason, 160);
  const now = new Date().toISOString();

  getDb()
    .prepare(
      "INSERT INTO ip_blacklist (ip, reason, created_at) VALUES (?, ?, ?) ON CONFLICT(ip) DO UPDATE SET reason = excluded.reason"
    )
    .run(ip, reason, now);

  return NextResponse.json({ ok: true, ip }, { status: 201 });
}

export async function DELETE(req: Request) {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const url = new URL(req.url);
  const ip = url.searchParams.get("ip")?.trim() || "";
  if (!ip) {
    return NextResponse.json({ error: "Query parameter ?ip= is required" }, { status: 400 });
  }
  getDb().prepare("DELETE FROM ip_blacklist WHERE ip = ?").run(ip);
  return NextResponse.json({ ok: true });
}
