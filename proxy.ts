import { NextResponse, type NextRequest } from "next/server";
import { passwordRequired, SESSION_COOKIE, validSession } from "@/lib/session";

// Pide la contraseña antes de cualquier página o dato.
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (!passwordRequired() || pathname === "/login" || pathname === "/api/login") return NextResponse.next();
  if (validSession(request.cookies.get(SESSION_COOKIE)?.value)) return NextResponse.next();
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Tu sesión ha terminado. Recarga la página y entra con tu contraseña." }, { status: 401 });
  }
  const login = new URL("/login", request.url);
  if (pathname !== "/") login.searchParams.set("next", pathname + search);
  return NextResponse.redirect(login);
}

// Solo quedan fuera los archivos de la propia app: estilos, código e iconos.
export const config = {
  matcher: ["/((?!_next/static/|_next/image|favicon\\.ico$|icon-512\\.png$|apple-icon\\.png$|manifest\\.webmanifest$).*)"],
};
