import { NextResponse, type NextRequest } from "next/server";
import { NEXT_COOKIE, REFRESH_COOKIE, STATE_COOKIE, exchangeCode } from "@/lib/google-auth";

// Google vuelve aquí tras el consentimiento con ?code=...&state=...
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  const state = params.get("state");
  const expected = request.cookies.get(STATE_COOKIE)?.value;

  const fail = (reason: string) => {
    const res = NextResponse.redirect(new URL(`/?auth=${reason}`, request.url));
    res.cookies.delete(STATE_COOKIE);
    return res;
  };

  if (params.get("error")) return fail("denied");
  if (!code || !state || !expected || state !== expected) return fail("error");

  try {
    const tokens = await exchangeCode(code, request.nextUrl.origin);
    if (!tokens.refresh_token) return fail("error");
    const next = request.cookies.get(NEXT_COOKIE)?.value;
    const target = next && next.startsWith("/") && !next.startsWith("//") ? next : "/?auth=ok";
    const res = NextResponse.redirect(new URL(target, request.url));
    res.cookies.delete(STATE_COOKIE);
    res.cookies.delete(NEXT_COOKIE);
    res.cookies.set(REFRESH_COOKIE, tokens.refresh_token, {
      httpOnly: true,
      secure: request.nextUrl.protocol === "https:",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 180,
    });
    return res;
  } catch (err) {
    console.error("Error en el callback de Google OAuth:", err);
    return fail("error");
  }
}
