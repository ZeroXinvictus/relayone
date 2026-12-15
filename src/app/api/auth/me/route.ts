import { NextResponse } from "next/server";
import { isAdminAuthenticated, isUsingDefaultPassword } from "@/lib/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const authed = isAdminAuthenticated();
  if (!authed) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }
  return NextResponse.json({
    authenticated: true,
    default_password: isUsingDefaultPassword()
  });
}
