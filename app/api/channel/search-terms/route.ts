import { NextResponse, type NextRequest } from "next/server";
import { InvalidGrantError, REFRESH_COOKIE } from "@/lib/google-auth";
import { getSearchTerms } from "@/lib/youtube-analytics";

// Búsquedas de YouTube que traen vistas al canal (?video=ID para un vídeo,
// ?days=7|28|90|365 para el periodo). Necesita la sesión de Google.
export async function GET(request: NextRequest) {
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  if (!refreshToken) {
    return NextResponse.json({ connected: false, terms: [] });
  }
  const params = request.nextUrl.searchParams;
  const days = [7, 28, 90, 365].includes(Number(params.get("days")))
    ? Number(params.get("days"))
    : 28;
  try {
    const terms = await getSearchTerms(refreshToken, {
      videoId: params.get("video") ?? undefined,
      days,
    });
    return NextResponse.json({ connected: true, days, terms });
  } catch (err) {
    if (err instanceof InvalidGrantError) {
      const res = NextResponse.json({ connected: false, expired: true, terms: [] });
      res.cookies.delete(REFRESH_COOKIE);
      return res;
    }
    console.error("Error en /api/channel/search-terms:", err);
    return NextResponse.json(
      { connected: true, error: "YouTube Analytics no respondió", terms: [] },
      { status: 502 }
    );
  }
}
