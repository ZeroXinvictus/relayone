import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/config";
import { getTunnelStatus, startCloudflaredTunnel, stopCloudflaredTunnel } from "@/lib/tunnel";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({ tunnel: getTunnelStatus() });
}

export async function POST(req: Request) {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  let body: { action?: string; port?: number };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    body = {};
  }

  if (body.action === "stop") {
    return NextResponse.json({ tunnel: stopCloudflaredTunnel() });
  }
  if (body.action === "start") {
    const status = await startCloudflaredTunnel(body.port);
    return NextResponse.json({ tunnel: status });
  }
  return NextResponse.json({ error: "Invalid action. Use 'start' or 'stop'." }, { status: 400 });
}
