import { NextResponse, type NextRequest } from "next/server";
import { InvalidGrantError, REFRESH_COOKIE } from "@/lib/google-auth";
import { recordApplied, runReviews, type Current } from "@/lib/review";
import { apiKey } from "@/lib/youtube";

// Revisión de 48-72 h. GET revisa los vídeos que entran en su ventana y
// devuelve las últimas revisiones (?force=VIDEO_ID repite la de un vídeo).
// POST registra un cambio aplicado desde la revisión, para el historial.
export async function GET(request: NextRequest) {
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  if (!apiKey() || !process.env.YOUTUBE_CHANNEL_ID) {
    return NextResponse.json({ error: "Configura YOUTUBE_API_KEY y YOUTUBE_CHANNEL_ID" }, { status: 400 });
  }
  if (!refreshToken) return NextResponse.json({ connected: false, reviews: [] });

  const force = request.nextUrl.searchParams.get("force") ?? undefined;
  if (force && !/^[\w-]{6,20}$/.test(force)) {
    return NextResponse.json({ error: "Id de vídeo no válido" }, { status: 400 });
  }
  try {
    return NextResponse.json({ connected: true, ...(await runReviews(refreshToken, { force })) });
  } catch (err) {
    if (err instanceof InvalidGrantError) {
      const res = NextResponse.json({ connected: false, expired: true, reviews: [] });
      res.cookies.delete(REFRESH_COOKIE);
      return res;
    }
    console.error("Error en /api/review:", err);
    return NextResponse.json({ connected: true, error: "No se pudo hacer la revisión", reviews: [] }, { status: 502 });
  }
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as {
    id?: string;
    fields?: string[];
    before?: Current;
  };
  if (!body.id || !/^[\w-]{6,20}$/.test(body.id) || !Array.isArray(body.fields) || !body.before) {
    return NextResponse.json({ error: "Datos incompletos" }, { status: 400 });
  }
  await recordApplied(body.id, body.fields.filter((f) => typeof f === "string"), body.before);
  return NextResponse.json({ ok: true });
}
