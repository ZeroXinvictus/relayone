import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/config";
import { clearConsoleLogs, getConsoleLogs } from "@/lib/events";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({ logs: getConsoleLogs() });
}

export async function DELETE() {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  clearConsoleLogs();
  return NextResponse.json({ ok: true });
}
