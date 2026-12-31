import { NextResponse, type NextRequest } from "next/server";
import { checkPassword, createSession, passwordProblem, SESSION_COOKIE, SESSION_SECONDS } from "@/lib/session";
import { countHit } from "@/lib/store";

// Entrar (POST { password }) y salir (DELETE).
const WINDOW = 15 * 60;
const PER_ADDRESS = 10;
const TOTAL = 60;

export async function POST(request: NextRequest) {
  const problem = passwordProblem();
  if (problem) return NextResponse.json({ error: problem }, { status: 503 });
  const body = (await request.json().catch(() => ({}))) as { password?: unknown };
  const attempt = typeof body.password === "string" ? body.password.slice(0, 200) : "";
  try {
    // límite de intentos por dirección y en total, para que no se pueda adivinar probando
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
    const [mine, all] = await Promise.all([countHit(`login:${ip}`, WINDOW), countHit("login", WINDOW)]);
    if (mine > PER_ADDRESS || all > TOTAL) {
      return NextResponse.json({ error: "Demasiados intentos. Espera 15 minutos." }, { status: 429 });
    }
  } catch (err) {
    console.error("Error al entrar:", err);
    return NextResponse.json({ error: "No se pudo conectar con la base de datos. Revisa que Upstash esté conectada en Vercel." }, { status: 503 });
  }
  if (!checkPassword(attempt)) return NextResponse.json({ error: "Contraseña incorrecta." }, { status: 401 });
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, createSession(), {
    httpOnly: true,
    sameSite: "lax",
    secure: request.nextUrl.protocol === "https:",
    path: "/",
    maxAge: SESSION_SECONDS,
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
