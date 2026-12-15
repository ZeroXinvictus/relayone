import crypto from "crypto";
import fs from "fs";
import path from "path";
import { cookies } from "next/headers";
import { timingSafeStringEqual } from "./security";

export const SESSION_COOKIE_NAME = "relayone_session";

export type RelayConfig = {
  passwordSalt: string;
  passwordHash: string;
  sessionSecret: string;
  defaultPort: number;
  defaultLang: "id" | "en";
  updatedAt: string;
};

export function getDataDir(): string {
  const custom = process.env.RELAYONE_DATA_DIR;
  const dir = custom ? path.resolve(custom) : path.join(process.cwd(), "data");
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  return dir;
}

export function getConfigPath(): string {
  return path.join(getDataDir(), "relayone.config.json");
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}

function writeConfigAtomically(cfg: RelayConfig): void {
  const cfgPath = getConfigPath();
  const tmpPath = `${cfgPath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(cfg, null, 2), { mode: 0o600 });
  fs.renameSync(tmpPath, cfgPath);
}

export function loadConfig(): RelayConfig {
  const cfgPath = getConfigPath();
  if (!fs.existsSync(cfgPath)) {
    const initialPassword = process.env.RELAYONE_DEFAULT_PASSWORD || "123456";
    const salt = crypto.randomBytes(16).toString("hex");
    const cfg: RelayConfig = {
      passwordSalt: salt,
      passwordHash: hashPassword(initialPassword, salt),
      sessionSecret: crypto.randomBytes(32).toString("hex"),
      defaultPort: 20128,
      defaultLang: "id",
      updatedAt: new Date().toISOString()
    };
    writeConfigAtomically(cfg);
    return cfg;
  }
  const raw = fs.readFileSync(cfgPath, "utf8");
  const parsed = JSON.parse(raw) as RelayConfig;
  if (!parsed.sessionSecret) {
    parsed.sessionSecret = crypto.randomBytes(32).toString("hex");
    writeConfigAtomically(parsed);
  }
  return parsed;
}

export function verifyAdminPassword(password: string): boolean {
  const cfg = loadConfig();
  const computed = hashPassword(password, cfg.passwordSalt);
  return timingSafeStringEqual(computed, cfg.passwordHash);
}

export function isUsingDefaultPassword(): boolean {
  return verifyAdminPassword("123456");
}

export function changeAdminPassword(oldPassword: string, newPassword: string): { ok: boolean; error?: string } {
  const cfg = loadConfig();
  const currentHash = hashPassword(oldPassword, cfg.passwordSalt);
  if (!timingSafeStringEqual(currentHash, cfg.passwordHash)) {
    return { ok: false, error: "Current password is incorrect" };
  }
  if (newPassword.length < 6 || newPassword.length > 128) {
    return { ok: false, error: "New password must be between 6 and 128 characters" };
  }
  const nextSalt = crypto.randomBytes(16).toString("hex");
  const updated: RelayConfig = {
    ...cfg,
    passwordSalt: nextSalt,
    passwordHash: hashPassword(newPassword, nextSalt),
    sessionSecret: crypto.randomBytes(32).toString("hex"),
    updatedAt: new Date().toISOString()
  };
  writeConfigAtomically(updated);
  return { ok: true };
}

export function resetAdminPasswordToDefault(): void {
  const cfg = loadConfig();
  const nextSalt = crypto.randomBytes(16).toString("hex");
  const updated: RelayConfig = {
    ...cfg,
    passwordSalt: nextSalt,
    passwordHash: hashPassword("123456", nextSalt),
    sessionSecret: crypto.randomBytes(32).toString("hex"),
    updatedAt: new Date().toISOString()
  };
  writeConfigAtomically(updated);
}

export function createSessionToken(): string {
  const cfg = loadConfig();
  const payload = Buffer.from(
    JSON.stringify({
      sub: "admin",
      iat: Date.now(),
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000
    })
  ).toString("base64url");
  const sig = crypto.createHmac("sha256", cfg.sessionSecret).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string | undefined): boolean {
  if (!token || !token.includes(".")) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const cfg = loadConfig();
  const expected = crypto.createHmac("sha256", cfg.sessionSecret).update(payload).digest("base64url");
  if (!timingSafeStringEqual(sig, expected)) return false;
  try {
    const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      sub: string;
      exp: number;
    };
    if (decoded.sub !== "admin") return false;
    return Date.now() < decoded.exp;
  } catch {
    return false;
  }
}

export function isAdminAuthenticated(): boolean {
  const cookieStore = cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}
