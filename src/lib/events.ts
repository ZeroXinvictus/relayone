import { EventEmitter } from "events";

export type GatewayLiveEvent = {
  type: "gateway_request";
  id: number;
  format: "openai" | "anthropic";
  model: string;
  providerId: string | null;
  providerName: string;
  apiKeyName: string;
  totalTokens: number;
  savedTokens: number;
  cached: boolean;
  latencyMs: number;
  statusCode: number;
  timestamp: string;
};

export type ConsoleLogEntry = {
  id: number;
  ts: string;
  level: "info" | "warn" | "error";
  message: string;
};

const MAX_CONSOLE_LOGS = 200;

const globalBus = globalThis as typeof globalThis & {
  __relayOneEventBus?: EventEmitter;
  __relayOneConsoleLogs?: ConsoleLogEntry[];
  __relayOneConsoleSeq?: number;
};

function getBus(): EventEmitter {
  if (!globalBus.__relayOneEventBus) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(100);
    globalBus.__relayOneEventBus = emitter;
  }
  return globalBus.__relayOneEventBus;
}

function getConsoleBuffer(): ConsoleLogEntry[] {
  if (!globalBus.__relayOneConsoleLogs) {
    globalBus.__relayOneConsoleSeq = 1;
    globalBus.__relayOneConsoleLogs = [
      {
        id: 1,
        ts: new Date().toISOString(),
        level: "info",
        message: "[RelayOne] Gateway live event stream initialized"
      }
    ];
  }
  return globalBus.__relayOneConsoleLogs;
}

export function pushConsoleLog(level: "info" | "warn" | "error", message: string): ConsoleLogEntry {
  const buf = getConsoleBuffer();
  const nextId = (globalBus.__relayOneConsoleSeq || buf.length) + 1;
  globalBus.__relayOneConsoleSeq = nextId;
  const entry: ConsoleLogEntry = {
    id: nextId,
    ts: new Date().toISOString(),
    level,
    message
  };
  buf.push(entry);
  if (buf.length > MAX_CONSOLE_LOGS) {
    buf.splice(0, buf.length - MAX_CONSOLE_LOGS);
  }
  getBus().emit("console_log", entry);
  return entry;
}

export function getConsoleLogs(): ConsoleLogEntry[] {
  return [...getConsoleBuffer()];
}

export function clearConsoleLogs(): void {
  globalBus.__relayOneConsoleLogs = [];
  getBus().emit("console_cleared", { ts: new Date().toISOString() });
}

export function emitGatewayEvent(evt: GatewayLiveEvent): void {
  getBus().emit("gateway_event", evt);
  const level = evt.statusCode >= 500 ? "error" : evt.statusCode >= 400 ? "warn" : "info";
  const cacheTag = evt.cached ? " CACHE" : "";
  const savedTag = evt.savedTokens > 0 ? ` (-${evt.savedTokens} saved)` : "";
  pushConsoleLog(
    level,
    `[${evt.statusCode}] ${evt.format.toUpperCase()} ${evt.model} -> ${evt.providerName} · ${evt.totalTokens} tok${savedTag}${cacheTag} · ${evt.latencyMs}ms`
  );
}

export function subscribeGatewayEvents(handler: (evt: GatewayLiveEvent) => void): () => void {
  const bus = getBus();
  bus.on("gateway_event", handler);
  return () => {
    bus.off("gateway_event", handler);
  };
}

export function subscribeConsoleLogs(
  onLog: (entry: ConsoleLogEntry) => void,
  onClear: () => void
): () => void {
  const bus = getBus();
  bus.on("console_log", onLog);
  bus.on("console_cleared", onClear);
  return () => {
    bus.off("console_log", onLog);
    bus.off("console_cleared", onClear);
  };
}
