import type { NormalizedRequest } from "./translator";

export type OutputEfficiencyMode = "off" | "terse" | "yagni";

export type TokenSaverSetting = {
  compressToolOutputs: boolean;
  efficiencyMode: OutputEfficiencyMode;
};

export type DebugLoggingSetting = {
  enabled: boolean;
};

const ANSI_PATTERN = new RegExp("\\u001b\\[[0-9;]*[A-Za-z]", "g");

const EFFICIENCY_PROMPTS: Record<Exclude<OutputEfficiencyMode, "off">, string> = {
  terse:
    "Reply tersely and directly. Omit pleasantries, filler, and repetition while preserving all technical accuracy and code.",
  yagni:
    "Write minimal, idiomatic, YAGNI-first code. Prefer standard library and simplest working implementation without unnecessary abstractions or boilerplate."
};

function compressTextBlock(input: string): string {
  let out = input.replace(ANSI_PATTERN, "");
  out = out.replace(/\r\n/g, "\n");

  const lines = out.split("\n");
  const deduped: string[] = [];
  let prevLine = "";
  let repeatCount = 0;

  const flushRepeats = () => {
    if (repeatCount > 1) {
      deduped.push(`[... ${repeatCount} identical lines omitted]`);
    }
    repeatCount = 0;
  };

  for (const rawLine of lines) {
    const trimmedRight = rawLine.replace(/[ \t]+$/g, "");
    if (trimmedRight === prevLine && trimmedRight.length > 0) {
      repeatCount++;
      continue;
    }
    flushRepeats();
    if (trimmedRight === "" && deduped.length > 0 && deduped[deduped.length - 1] === "") {
      continue;
    }
    deduped.push(trimmedRight);
    prevLine = trimmedRight;
  }
  flushRepeats();

  out = deduped.join("\n").trim();

  if (out.length > 6000) {
    const head = out.slice(0, 3200);
    const tail = out.slice(-1800);
    const omitted = out.length - head.length - tail.length;
    out = `${head}\n[... ${omitted} chars compressed by RelayOne Token Saver ...]\n${tail}`;
  }

  return out;
}

export function applyTokenSaver(
  req: NormalizedRequest,
  setting: TokenSaverSetting
): { request: NormalizedRequest; savedTokens: number } {
  let savedChars = 0;
  let nextMessages = req.messages;

  if (setting.compressToolOutputs) {
    nextMessages = req.messages.map((msg) => {
      const roleStr = String(msg.role);
      const lineCount = msg.content.includes("\n") ? msg.content.split("\n").length : 1;
      const isToolLike =
        roleStr === "tool" ||
        (roleStr === "user" &&
          msg.content.length > 500 &&
          (msg.content.includes("diff --git") || ANSI_PATTERN.test(msg.content) || lineCount > 15));
      ANSI_PATTERN.lastIndex = 0;
      if (!isToolLike || msg.content.length < 240) {
        return msg;
      }
      const compressed = compressTextBlock(msg.content);
      if (compressed.length < msg.content.length) {
        savedChars += msg.content.length - compressed.length;
        return { ...msg, content: compressed };
      }
      return msg;
    });
  }

  let nextSystem = req.systemPrompt;
  if (setting.efficiencyMode !== "off") {
    const instruction = EFFICIENCY_PROMPTS[setting.efficiencyMode];
    nextSystem = nextSystem ? `${instruction}\n\n${nextSystem}` : instruction;
  }

  return {
    request: {
      ...req,
      systemPrompt: nextSystem,
      messages: nextMessages
    },
    savedTokens: Math.max(0, Math.floor(savedChars / 4))
  };
}

export function sanitizeDebugPayload(payload: unknown, maxBytes = 8192): string {
  try {
    const raw = typeof payload === "string" ? payload : JSON.stringify(payload);
    const redacted = raw.replace(/(sk-[A-Za-z0-9_-]{8,}|r1_sk_[A-Za-z0-9_-]{8,})/g, "[REDACTED_KEY]");
    if (redacted.length <= maxBytes) return redacted;
    return `${redacted.slice(0, maxBytes)}...[truncated]`;
  } catch {
    return "{}";
  }
}
