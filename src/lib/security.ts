import crypto from "crypto";
import type { NextRequest } from "next/server";

type RateRecord = {
  attempts: number;
  resetAt: number;
};

const globalStore = globalThis as typeof globalThis & {
  __relayOneLoginRate?: Map<string, RateRecord>;
  __relayOneKeyRpm?: Map<string, number[]>;
};

function getRateMap(): Map<string, RateRecord> {
  if (!globalStore.__relayOneLoginRate) {
    globalStore.__relayOneLoginRate = new Map<string, RateRecord>();
  }
  return globalStore.__relayOneLoginRate;
}

export function normalizeIp(raw: string | null | undefined): string {
  if (!raw) return "127.0.0.1";
  const first = raw.split(",")[0]?.trim() || "127.0.0.1";
  const cleaned = first.replace(/^::ffff:/i, "");
  if (cleaned === "::1") return "127.0.0.1";
  if (/^[0-9a-fA-F:.]{2,45}$/.test(cleaned)) {
    return cleaned;
  }
  return "127.0.0.1";
}

export function extractClientIp(req: NextRequest | Request): string {
  const cfIp = req.headers.get("cf-connecting-ip");
  if (cfIp) return normalizeIp(cfIp);
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return normalizeIp(forwarded);
  const realIp = req.headers.get("x-real-ip");
  if (realIp) return normalizeIp(realIp);
  return "127.0.0.1";
}

export function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    const dummy = Buffer.alloc(bufA.length);
    crypto.timingSafeEqual(bufA, dummy);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export function checkLoginRateLimit(ip: string): { allowed: boolean; retryAfterSec: number } {
  const map = getRateMap();
  const now = Date.now();
  const existing = map.get(ip);
  if (!existing || now > existing.resetAt) {
    return { allowed: true, retryAfterSec: 0 };
  }
  if (existing.attempts >= 8) {
    return { allowed: false, retryAfterSec: Math.ceil((existing.resetAt - now) / 1000) };
  }
  return { allowed: true, retryAfterSec: 0 };
}

export function recordLoginFailure(ip: string): void {
  const map = getRateMap();
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const existing = map.get(ip);
  if (!existing || now > existing.resetAt) {
    map.set(ip, { attempts: 1, resetAt: now + windowMs });
    return;
  }
  existing.attempts += 1;
  map.set(ip, existing);
}

export function clearLoginFailures(ip: string): void {
  getRateMap().delete(ip);
}

export function validateUpstreamUrl(rawUrl: string): { ok: boolean; normalized?: string; error?: string } {
  const trimmed = rawUrl.trim().replace(/\/+$/, "");
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: "Invalid base URL format" };
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { ok: false, error: "Only HTTP and HTTPS protocols are permitted" };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: "Embedded URL credentials are not permitted" };
  }
  const host = parsed.hostname.toLowerCase();
  const blockedHosts = new Set([
    "169.254.169.254",
    "169.254.170.2",
    "metadata.google.internal",
    "metadata.goog",
    "0.0.0.0"
  ]);
  if (blockedHosts.has(host) || host.startsWith("169.254.") || host.startsWith("fe80:") || host.startsWith("fc") || host.startsWith("fd")) {
    return { ok: false, error: "Blocked cloud metadata or link-local host" };
  }
  return { ok: true, normalized: parsed.toString().replace(/\/+$/, "") };
}

export function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLen);
}

export function generateApiKey(): string {
  return `r1_sk_${crypto.randomBytes(24).toString("hex")}`;
}

export function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString("hex")}`;
}

export function checkKeyRpmLimit(
  keyId: string,
  rpmLimit: number
): { allowed: boolean; retryAfterSec: number; currentCount: number } {
  if (!Number.isFinite(rpmLimit) || rpmLimit <= 0) {
    return { allowed: true, retryAfterSec: 0, currentCount: 0 };
  }
  if (!globalStore.__relayOneKeyRpm) {
    globalStore.__relayOneKeyRpm = new Map<string, number[]>();
  }
  const now = Date.now();
  const cutoff = now - 60000;
  const list = (globalStore.__relayOneKeyRpm.get(keyId) || []).filter((ts) => ts > cutoff);
  if (list.length >= rpmLimit) {
    const oldest = list[0] || now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + 60000 - now) / 1000));
    globalStore.__relayOneKeyRpm.set(keyId, list);
    return { allowed: false, retryAfterSec, currentCount: list.length };
  }
  list.push(now);
  globalStore.__relayOneKeyRpm.set(keyId, list);
  return { allowed: true, retryAfterSec: 0, currentCount: list.length };
}
