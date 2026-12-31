import { NextResponse, type NextRequest } from "next/server";
import { NEXT_COOKIE, STATE_COOKIE, buildAuthUrl, oauthConfigured } from "@/lib/google-auth";

// Inicia el inicio de sesión con Google para YouTube Analytics.
export async function GET(request: NextRequest) {
  if (!oauthConfigured()) {
    return NextResponse.redirect(new URL("/?auth=no-config", request.url));
  }
  const state = crypto.randomUUID();
  const response = NextResponse.redirect(buildAuthUrl(request.nextUrl.origin, state));
  response.cookies.set(STATE_COOKIE, state, {
    httpOnly: true,
    secure: request.nextUrl.protocol === "https:",
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
  // ?next=/ruta: vuelve ahí al terminar (solo rutas internas)
  const next = request.nextUrl.searchParams.get("next");
  if (next && next.startsWith("/") && !next.startsWith("//")) {
    response.cookies.set(NEXT_COOKIE, next, { httpOnly: true, secure: request.nextUrl.protocol === "https:", sameSite: "lax", path: "/", maxAge: 600 });
  }
  return response;
}
