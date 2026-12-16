import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/config";
import { getConsoleLogs, subscribeConsoleLogs, subscribeGatewayEvents } from "@/lib/events";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const encoder = new TextEncoder();
  let cleanup: (() => void) | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (event: string, data: unknown) => {
        try {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {
          if (cleanup) cleanup();
        }
      };

      send("connected", { ok: true, ts: new Date().toISOString() });
      send("console_snapshot", { logs: getConsoleLogs() });

      const unsubGateway = subscribeGatewayEvents((evt) => {
        send("gateway_request", evt);
      });

      const unsubConsole = subscribeConsoleLogs(
        (entry) => {
          send("console_log", entry);
        },
        () => {
          send("console_cleared", { ok: true });
        }
      );

      const heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(`: ping ${Date.now()}\n\n`));
        } catch {
          if (cleanup) cleanup();
        }
      }, 15000);

      cleanup = () => {
        clearInterval(heartbeat);
        unsubGateway();
        unsubConsole();
        cleanup = null;
      };

      req.signal.addEventListener("abort", () => {
        if (cleanup) cleanup();
        try {
          controller.close();
        } catch {
          return;
        }
      });
    },
    cancel() {
      if (cleanup) cleanup();
    }
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no"
    }
  });
}
