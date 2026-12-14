import { NextResponse, type NextRequest } from "next/server";
import { getChannelVideos } from "@/lib/channel-videos";
import { REFRESH_COOKIE } from "@/lib/google-auth";
import { keywordIdeas } from "@/lib/keyword-ideas";
import { normalizeText } from "@/lib/title-features";
import { getSearchTerms } from "@/lib/youtube-analytics";

// Ideas de keywords del autocompletado de YouTube (?q=semilla). Gratis.
// Si hay datos del canal, marca las que ya te traen vistas y las que
// todavía no cubre ningún vídeo tuyo.
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get("q")?.trim();
  if (!q) return NextResponse.json({ error: "Escribe un tema" }, { status: 400 });

  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  const [videos, terms] = await Promise.all([
    getChannelVideos().catch(() => null),
    refreshToken
      ? getSearchTerms(refreshToken, { days: 365 }).catch(() => null)
      : Promise.resolve(null),
  ]);

  try {
    const ideas = await keywordIdeas(q, {
      ownTitles: videos?.map((v) => v.title),
      searchTerms: terms
        ? new Map(terms.map((t) => [normalizeText(t.term), t.views]))
        : undefined,
    });
    return NextResponse.json({ ideas, withChannel: Boolean(videos), withTerms: Boolean(terms) });
  } catch (err) {
    console.error("Error en /api/keyword-ideas:", err);
    return NextResponse.json({ error: "No se pudieron obtener ideas" }, { status: 502 });
  }
}
