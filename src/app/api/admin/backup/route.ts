import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/config";
import { createBackupSnapshot } from "@/lib/backup";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const snapshot = createBackupSnapshot();
  return new NextResponse(JSON.stringify(snapshot, null, 2), {
    status: 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="relayone-backup-${Date.now()}.json"`
    }
  });
}
