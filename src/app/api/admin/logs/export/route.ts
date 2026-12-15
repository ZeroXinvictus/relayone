import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/config";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function escapeCsvCell(val: unknown): string {
  const s = val === null || val === undefined ? "" : String(val);
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  if (safe.includes(",") || safe.includes('"') || safe.includes("\n")) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export async function GET(req: Request) {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(req.url);
  const daysParam = Number(url.searchParams.get("days") || "0");
  const db = getDb();

  let rows: Array<Record<string, unknown>>;
  if (Number.isFinite(daysParam) && daysParam > 0) {
    const cutoff = new Date(Date.now() - daysParam * 86400 * 1000).toISOString();
    rows = db
      .prepare(
        `SELECT u.id, u.created_at, k.name as api_key_name, u.provider_id, u.model,
                u.prompt_tokens, u.completion_tokens, u.total_tokens, u.cached,
                u.latency_ms, u.status_code, u.client_ip
         FROM usage_logs u
         LEFT JOIN api_keys k ON k.id = u.api_key_id
         WHERE u.created_at >= ?
         ORDER BY u.id DESC
         LIMIT 50000`
      )
      .all(cutoff) as Array<Record<string, unknown>>;
  } else {
    rows = db
      .prepare(
        `SELECT u.id, u.created_at, k.name as api_key_name, u.provider_id, u.model,
                u.prompt_tokens, u.completion_tokens, u.total_tokens, u.cached,
                u.latency_ms, u.status_code, u.client_ip
         FROM usage_logs u
         LEFT JOIN api_keys k ON k.id = u.api_key_id
         ORDER BY u.id DESC
         LIMIT 50000`
      )
      .all() as Array<Record<string, unknown>>;
  }

  const headers = [
    "id",
    "created_at",
    "api_key_name",
    "provider_id",
    "model",
    "prompt_tokens",
    "completion_tokens",
    "total_tokens",
    "cached",
    "latency_ms",
    "status_code",
    "client_ip"
  ];
  const lines = [headers.join(",")];
  for (const r of rows) {
    lines.push(headers.map((h) => escapeCsvCell(r[h])).join(","));
  }

  const csv = lines.join("\n");
  return new Response(csv, {
    status: 200,
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="relayone-usage-logs-${new Date().toISOString().slice(0, 10)}.csv"`
    }
  });
}
