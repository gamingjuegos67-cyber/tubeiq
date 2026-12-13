import { NextResponse, type NextRequest } from "next/server";
import { InvalidGrantError, REFRESH_COOKIE, getAccessToken } from "@/lib/google-auth";
import { getTrafficSources } from "@/lib/youtube-analytics";

// Fuentes de tráfico de todo el canal (?days=7|28|90|365).
export async function GET(request: NextRequest) {
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  if (!refreshToken) return NextResponse.json({ connected: false, sources: [] });

  const raw = Number(request.nextUrl.searchParams.get("days"));
  const days = [7, 28, 90, 365].includes(raw) ? raw : 28;
  try {
    const token = await getAccessToken(refreshToken);
    const sources = await getTrafficSources(token, { days });
    return NextResponse.json({ connected: true, days, sources });
  } catch (err) {
    if (err instanceof InvalidGrantError) {
      const res = NextResponse.json({ connected: false, expired: true, sources: [] });
      res.cookies.delete(REFRESH_COOKIE);
      return res;
    }
    console.error("Error en /api/channel/traffic:", err);
    return NextResponse.json(
      { connected: true, error: "YouTube Analytics no respondió", sources: [] },
      { status: 502 }
    );
  }
}
