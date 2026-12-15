import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/config";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";

export async function PATCH(req: Request, context: { params: { id: string } }) {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  let body: { enabled?: boolean };
  try {
    body = (await req.json()) as { enabled?: boolean };
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const db = getDb();
  db.prepare("UPDATE combos SET enabled = ? WHERE id = ?").run(body.enabled ? 1 : 0, context.params.id);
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
