export type TunnelInfo = {
  running: boolean;
  installed: boolean;
  url: string | null;
  pid: number | null;
  port: number;
  error: string | null;
  startedAt: string | null;
};

export type CooldownItem = {
  id: string;
  providerId: string;
  providerName: string;
  keyIndex: number;
  status: number;
  reason: string;
  until: number;
  remainingSec: number;
};

export type PricingItem = {
  model: string;
  input_per_1m: number;
  output_per_1m: number;
  updated_at: string;
};

export type WebhookConfig = {
  enabled: boolean;
  discordUrl: string;
  telegramBotToken: string;
  telegramChatId: string;
  notifyLowQuota: boolean;
  notifyProviderDown: boolean;
};

export type TokenSaverConfig = {
  compressToolOutputs: boolean;
  efficiencyMode: "off" | "terse" | "yagni";
};

export type DebugLoggingConfig = {
  enabled: boolean;
};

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

export type OverviewData = {
  totals: {
    total_requests: number;
    total_tokens: number;
    cache_hits: number;
    avg_latency: number;
    total_saved_tokens?: number;
    active_keys: number;
    active_providers: number;
    cache_entries: number;
    total_estimated_cost_usd?: number;
  };
  model_usage: Array<{
    model: string;
    requests: number;
    tokens: number;
    prompt_tokens: number;
    completion_tokens: number;
    cache_hits: number;
    estimated_cost_usd?: number;
  }>;
  recent_logs: Array<{
    id: number;
    api_key_name: string | null;
    provider_id: string | null;
    model: string;
    total_tokens: number;
    saved_tokens?: number;
    cached: number;
    latency_ms: number;
    status_code: number;
    client_ip: string;
    created_at: string;
  }>;
  cooldowns?: CooldownItem[];
  pricing?: PricingItem[];
  settings: {
    prompt_injection: { enabled: boolean; content: string };
    token_cache: { enabled: boolean; ttlMinutes: number };
    webhook_notifications?: WebhookConfig;
    token_saver?: TokenSaverConfig;
    debug_logging?: DebugLoggingConfig;
  };
  tunnel: TunnelInfo;
};

export type ApiKeyItem = {
  id: string;
  name: string;
  key_value: string;
  token_limit: number;
  tokens_used: number;
  enabled: number;
  expires_at?: string | null;
  rpm_limit?: number;
  allowed_models?: string[];
  created_at: string;
  updated_at: string;
};

export type ProviderItem = {
  id: string;
  name: string;
  type: "openai" | "anthropic" | "custom";
  base_url: string;
  key_count: number;
  masked_keys: string[];
  models: string[];
  enabled: boolean;
  last_status: string;
  last_checked_at: string | null;
};

export type ThinkingLevel = "default" | "off" | "minimal" | "low" | "medium" | "high" | "max";

export type ComboItem = {
  id: string;
  name: string;
  targets: Array<{ providerId: string; model: string; thinking?: ThinkingLevel }>;
  enabled: boolean;
  created_at: string;
};

export type BlacklistItem = {
  ip: string;
  reason: string;
  created_at: string;
};
