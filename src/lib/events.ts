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

const globalBus = globalThis as typeof globalThis & {
  __relayOneEventBus?: EventEmitter;
};

function getBus(): EventEmitter {
  if (!globalBus.__relayOneEventBus) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(100);
    globalBus.__relayOneEventBus = emitter;
  }
  return globalBus.__relayOneEventBus;
}

export function emitGatewayEvent(evt: GatewayLiveEvent): void {
  getBus().emit("gateway_event", evt);
}

export function subscribeGatewayEvents(handler: (evt: GatewayLiveEvent) => void): () => void {
  const bus = getBus();
  bus.on("gateway_event", handler);
  return () => {
    bus.off("gateway_event", handler);
  };
}
