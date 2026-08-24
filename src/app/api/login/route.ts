import { NextRequest, NextResponse } from "next/server";
import { AUTH_COOKIE, checkPasscode, expectedToken } from "@/lib/auth";

export async function POST(req: NextRequest) {
  const expected = await expectedToken();
  if (!expected) {
    return NextResponse.json(
      { error: "No APP_PASSCODE is configured on the server (set it in .env.local)." },
      { status: 500 }
    );
  }

  const body = await req.json().catch(() => null);
  const passcode = typeof body?.passcode === "string" ? body.passcode : "";

  if (!(await checkPasscode(passcode))) {
    return NextResponse.json({ error: "Incorrect passcode." }, { status: 401 });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(AUTH_COOKIE, expected, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return res;
}
