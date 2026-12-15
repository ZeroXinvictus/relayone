import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/config";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: { id: string } }
) {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const logId = Number(context.params.id);
  if (!Number.isInteger(logId) || logId <= 0) {
    return NextResponse.json({ error: "Invalid log ID" }, { status: 400 });
  }

  const db = getDb();
  const row = db
    .prepare(
      `SELECT u.*, k.name as api_key_name, p.name as provider_name
       FROM usage_logs u
       LEFT JOIN api_keys k ON k.id = u.api_key_id
       LEFT JOIN providers p ON p.id = u.provider_id
       WHERE u.id = ?`
    )
    .get(logId) as Record<string, unknown> | undefined;

  if (!row) {
    return NextResponse.json({ error: "Log entry not found" }, { status: 404 });
  }

  return NextResponse.json({ log: row });
}
