import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/config";
import { restoreBackupSnapshot } from "@/lib/backup";

export const runtime = "nodejs";

export async function POST(req: Request) {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON backup file" }, { status: 400 });
  }
  const result = restoreBackupSnapshot(body);
  if (!result.ok) {
    return NextResponse.json({ error: result.error || "Restore failed" }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
