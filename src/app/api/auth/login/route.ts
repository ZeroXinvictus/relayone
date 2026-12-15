import { NextResponse } from "next/server";
import { createSessionToken, SESSION_COOKIE_NAME, verifyAdminPassword } from "@/lib/config";
import {
  checkLoginRateLimit,
  clearLoginFailures,
  extractClientIp,
  recordLoginFailure
} from "@/lib/security";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const ip = extractClientIp(req);
  const limit = checkLoginRateLimit(ip);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Too many login attempts. Try again in ${limit.retryAfterSec}s.` },
      { status: 429 }
    );
  }

  let body: { password?: string };
  try {
    body = (await req.json()) as { password?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const password = typeof body.password === "string" ? body.password : "";

  if (!verifyAdminPassword(password)) {
    recordLoginFailure(ip);
    return NextResponse.json({ error: "Invalid password" }, { status: 401 });
  }

  clearLoginFailures(ip);
  const token = createSessionToken();
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production" && req.headers.get("x-forwarded-proto") === "https",
    path: "/",
    maxAge: 7 * 24 * 60 * 60
  });
  return res;
}
