import { NextResponse } from "next/server";
import {
  changeAdminPassword,
  createSessionToken,
  isAdminAuthenticated,
  SESSION_COOKIE_NAME
} from "@/lib/config";

export const runtime = "nodejs";

export async function POST(req: Request) {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { oldPassword?: string; newPassword?: string };
  try {
    body = (await req.json()) as { oldPassword?: string; newPassword?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const oldPassword = typeof body.oldPassword === "string" ? body.oldPassword : "";
  const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";

  const result = changeAdminPassword(oldPassword, newPassword);
  if (!result.ok) {
    return NextResponse.json({ error: result.error || "Password update failed" }, { status: 400 });
  }

  const freshToken = createSessionToken();
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE_NAME, freshToken, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production" && req.headers.get("x-forwarded-proto") === "https",
    path: "/",
    maxAge: 7 * 24 * 60 * 60
  });
  return res;
}
