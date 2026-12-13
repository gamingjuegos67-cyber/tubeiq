import { NextResponse, type NextRequest } from "next/server";
import { STATE_COOKIE, buildAuthUrl, oauthConfigured } from "@/lib/google-auth";

// Inicia el inicio de sesión con Google para YouTube Analytics.
export async function GET(request: NextRequest) {
  if (!oauthConfigured()) {
    return NextResponse.redirect(new URL("/?auth=no-config", request.url));
  }
  const state = crypto.randomUUID();
  const response = NextResponse.redirect(buildAuthUrl(request.nextUrl.origin, state));
  response.cookies.set(STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
  return response;
}
