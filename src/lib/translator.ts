import type { ThinkingLevel } from "./db";

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export type NormalizedRequest = {
  model: string;
  messages: ChatMessage[];
  systemPrompt: string;
  stream: boolean;
  temperature?: number;
  maxTokens?: number;
};

export type NormalizedResponse = {
  id: string;
  model: string;
  content: string;
  finishReason: string;
  promptTokens: number;
  completionTokens: number;
};

function flattenContent(raw: unknown): string {
  if (typeof raw === "string") return raw;
  if (Array.isArray(raw)) {
    return raw
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part === "object" && "text" in part && typeof (part as { text?: unknown }).text === "string") {
          return (part as { text: string }).text;
        }
        return "";
      })
      .filter(Boolean)
      .join("\n");
  }
  return "";
}

export function estimateTokens(text: string): number {
  const clean = text.trim();
  if (!clean) return 0;
  return Math.max(1, Math.ceil(clean.length / 4));
}

export function parseOpenAIRequest(body: Record<string, unknown>): NormalizedRequest {
  const model = typeof body.model === "string" ? body.model.trim() : "";
  const rawMessages = Array.isArray(body.messages) ? body.messages : [];
  const systemParts: string[] = [];
  const messages: ChatMessage[] = [];

  for (const item of rawMessages) {
    if (!item || typeof item !== "object") continue;
    const roleRaw = (item as { role?: unknown }).role;
    const text = flattenContent((item as { content?: unknown }).content);
    if (roleRaw === "system") {
      if (text) systemParts.push(text);
    } else if (roleRaw === "user" || roleRaw === "assistant") {
      messages.push({ role: roleRaw, content: text });
    }
  }

  return {
    model,
    messages,
    systemPrompt: systemParts.join("\n\n"),
    stream: Boolean(body.stream),
    temperature: typeof body.temperature === "number" ? body.temperature : undefined,
    maxTokens: typeof body.max_tokens === "number" ? body.max_tokens : undefined
  };
}

export function parseAnthropicRequest(body: Record<string, unknown>): NormalizedRequest {
  const model = typeof body.model === "string" ? body.model.trim() : "";
  const systemPrompt = flattenContent(body.system);
  const rawMessages = Array.isArray(body.messages) ? body.messages : [];
  const messages: ChatMessage[] = [];

  for (const item of rawMessages) {
    if (!item || typeof item !== "object") continue;
    const roleRaw = (item as { role?: unknown }).role;
    const text = flattenContent((item as { content?: unknown }).content);
    if (roleRaw === "user" || roleRaw === "assistant") {
      messages.push({ role: roleRaw, content: text });
    }
  }

  return {
    model,
    messages,
    systemPrompt,
    stream: Boolean(body.stream),
    temperature: typeof body.temperature === "number" ? body.temperature : undefined,
    maxTokens: typeof body.max_tokens === "number" ? body.max_tokens : 1024
  };
}

export function applyPromptInjection(req: NormalizedRequest, injectedPrompt: string): NormalizedRequest {
  const trimmed = injectedPrompt.trim();
  if (!trimmed) return req;
  const merged = req.systemPrompt ? `${trimmed}\n\n${req.systemPrompt}` : trimmed;
  return { ...req, systemPrompt: merged };
}

export function buildOpenAIUpstreamPayload(
  req: NormalizedRequest,
  targetModel: string,
  thinking?: ThinkingLevel
): Record<string, unknown> {
  const messages: ChatMessage[] = [];
  if (req.systemPrompt) {
    messages.push({ role: "system", content: req.systemPrompt });
  }
  for (const m of req.messages) {
    messages.push(m);
  }
  const payload: Record<string, unknown> = {
    model: targetModel,
    messages,
    stream: false
  };
  if (req.temperature !== undefined) payload.temperature = req.temperature;
  if (req.maxTokens !== undefined) payload.max_tokens = req.maxTokens;
  if (thinking && thinking !== "default") {
    if (thinking === "off") {
      payload.reasoning_effort = "none";
    } else if (thinking === "minimal") {
      payload.reasoning_effort = "low";
    } else if (thinking === "max") {
      payload.reasoning_effort = "high";
    } else {
      payload.reasoning_effort = thinking;
    }
  }
  return payload;
}

const ANTHROPIC_THINKING_BUDGET: Record<string, number> = {
  minimal: 1024,
  low: 2048,
  medium: 8192,
  high: 16384,
  max: 32768
};

export function buildAnthropicUpstreamPayload(
  req: NormalizedRequest,
  targetModel: string,
  thinking?: ThinkingLevel
): Record<string, unknown> {
  let maxTokens = req.maxTokens || 1024;
  const payload: Record<string, unknown> = {
    model: targetModel,
    max_tokens: maxTokens,
    messages: req.messages.map((m) => ({ role: m.role, content: m.content })),
    stream: false
  };
  if (thinking && thinking !== "default") {
    if (thinking === "off") {
      payload.thinking = { type: "disabled" };
    } else {
      const budget = ANTHROPIC_THINKING_BUDGET[thinking] || 8192;
      if (maxTokens <= budget) {
        maxTokens = budget + 1024;
        payload.max_tokens = maxTokens;
      }
      payload.thinking = { type: "enabled", budget_tokens: budget };
    }
  }
  if (req.systemPrompt) payload.system = req.systemPrompt;
  if (req.temperature !== undefined && (!thinking || thinking === "default" || thinking === "off")) {
    payload.temperature = req.temperature;
  }
  return payload;
}

export function normalizeOpenAIUpstreamResponse(
  data: Record<string, unknown>,
  fallbackModel: string,
  req: NormalizedRequest
): NormalizedResponse {
  const choices = Array.isArray(data.choices) ? data.choices : [];
  const first = (choices[0] || {}) as {
    message?: { content?: unknown };
    finish_reason?: string;
  };
  const content = flattenContent(first.message?.content);
  const usage = (data.usage || {}) as {
    prompt_tokens?: number;
    completion_tokens?: number;
  };
  const promptText = [req.systemPrompt, ...req.messages.map((m) => m.content)].join(" ");
  const promptTokens = typeof usage.prompt_tokens === "number" ? usage.prompt_tokens : estimateTokens(promptText);
  const completionTokens =
    typeof usage.completion_tokens === "number" ? usage.completion_tokens : estimateTokens(content);

  return {
    id: typeof data.id === "string" ? data.id : `chatcmpl_r1_${Date.now()}`,
    model: typeof data.model === "string" ? data.model : fallbackModel,
    content,
    finishReason: first.finish_reason || "stop",
    promptTokens,
    completionTokens
  };
}

export function normalizeAnthropicUpstreamResponse(
  data: Record<string, unknown>,
  fallbackModel: string,
  req: NormalizedRequest
): NormalizedResponse {
  const content = flattenContent(data.content);
  const usage = (data.usage || {}) as {
    input_tokens?: number;
    output_tokens?: number;
  };
  const promptText = [req.systemPrompt, ...req.messages.map((m) => m.content)].join(" ");
  const promptTokens = typeof usage.input_tokens === "number" ? usage.input_tokens : estimateTokens(promptText);
  const completionTokens =
    typeof usage.output_tokens === "number" ? usage.output_tokens : estimateTokens(content);

  return {
    id: typeof data.id === "string" ? data.id : `msg_r1_${Date.now()}`,
    model: typeof data.model === "string" ? data.model : fallbackModel,
    content,
    finishReason: typeof data.stop_reason === "string" ? data.stop_reason : "end_turn",
    promptTokens,
    completionTokens
  };
}

export function formatAsOpenAIJson(res: NormalizedResponse): Record<string, unknown> {
  return {
    id: res.id,
    object: "chat.completion",
    created: Math.floor(Date.now() / 1000),
    model: res.model,
    choices: [
      {
        index: 0,
        message: { role: "assistant", content: res.content },
        finish_reason: res.finishReason === "end_turn" ? "stop" : res.finishReason
      }
    ],
    usage: {
      prompt_tokens: res.promptTokens,
      completion_tokens: res.completionTokens,
      total_tokens: res.promptTokens + res.completionTokens
    }
  };
}

export function formatAsAnthropicJson(res: NormalizedResponse): Record<string, unknown> {
  return {
    id: res.id.startsWith("msg_") ? res.id : `msg_${res.id}`,
    type: "message",
    role: "assistant",
    model: res.model,
    content: [{ type: "text", text: res.content }],
    stop_reason: res.finishReason === "stop" ? "end_turn" : res.finishReason,
    stop_sequence: null,
    usage: {
      input_tokens: res.promptTokens,
      output_tokens: res.completionTokens
    }
  };
}

export function createOpenAISseStream(res: NormalizedResponse): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const created = Math.floor(Date.now() / 1000);
  return new ReadableStream({
    start(controller) {
      const chunk1 = {
        id: res.id,
        object: "chat.completion.chunk",
        created,
        model: res.model,
        choices: [{ index: 0, delta: { role: "assistant", content: res.content }, finish_reason: null }]
      };
      const chunk2 = {
        id: res.id,
        object: "chat.completion.chunk",
        created,
        model: res.model,
        choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
        usage: {
          prompt_tokens: res.promptTokens,
          completion_tokens: res.completionTokens,
          total_tokens: res.promptTokens + res.completionTokens
        }
      };
      controller.enqueue(encoder.encode(`data: ${JSON.stringify(chunk1)}\n\n`));
      controller.enqueue(encoder.encode(`data: ${JSON.stringify(chunk2)}\n\n`));
      controller.enqueue(encoder.encode("data: [DONE]\n\n"));
      controller.close();
    }
  });
}

export function createAnthropicSseStream(res: NormalizedResponse): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const msgId = res.id.startsWith("msg_") ? res.id : `msg_${res.id}`;
  return new ReadableStream({
    start(controller) {
      const events: Array<[string, Record<string, unknown>]> = [
        [
          "message_start",
          {
            type: "message_start",
            message: {
              id: msgId,
              type: "message",
              role: "assistant",
              model: res.model,
              content: [],
              stop_reason: null,
              stop_sequence: null,
              usage: { input_tokens: res.promptTokens, output_tokens: 0 }
            }
          }
        ],
        [
          "content_block_start",
          { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }
        ],
        [
          "content_block_delta",
          { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: res.content } }
        ],
        ["content_block_stop", { type: "content_block_stop", index: 0 }],
        [
          "message_delta",
          {
            type: "message_delta",
            delta: { stop_reason: "end_turn", stop_sequence: null },
            usage: { output_tokens: res.completionTokens }
          }
        ],
        ["message_stop", { type: "message_stop" }]
      ];
      for (const [evt, payload] of events) {
        controller.enqueue(encoder.encode(`event: ${evt}\ndata: ${JSON.stringify(payload)}\n\n`));
      }
      controller.close();
    }
  });
}
