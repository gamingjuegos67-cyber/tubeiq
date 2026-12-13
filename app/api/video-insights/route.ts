import { NextResponse, type NextRequest } from "next/server";
import { parseDuration } from "@/lib/channel-videos";
import { InvalidGrantError, REFRESH_COOKIE, getAccessToken } from "@/lib/google-auth";
import { apiKey, yt } from "@/lib/youtube";
import {
  getRetention,
  getSearchTerms,
  getTrafficSources,
  getVideoAnalytics,
} from "@/lib/youtube-analytics";

// Detalle de un vídeo propio: datos públicos + YouTube Analytics
// (métricas, curva de retención, fuentes de tráfico y búsquedas).
export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id");
  if (!id || !/^[\w-]{6,20}$/.test(id)) {
    return NextResponse.json({ error: "Falta un id de vídeo válido" }, { status: 400 });
  }
  if (!apiKey()) {
    return NextResponse.json({ error: "Configura YOUTUBE_API_KEY" }, { status: 400 });
  }

  let video;
  try {
    const data = await yt<{
      items: {
        id: string;
        snippet: {
          title: string;
          publishedAt: string;
          channelId: string;
          thumbnails?: { medium?: { url: string } };
        };
        statistics: { viewCount?: string; likeCount?: string; commentCount?: string };
        contentDetails: { duration: string };
      }[];
    }>("videos", { part: "snippet,statistics,contentDetails", id });
    const v = data.items[0];
    if (!v) return NextResponse.json({ error: "Vídeo no encontrado" }, { status: 404 });
    video = {
      id: v.id,
      title: v.snippet.title,
      publishedAt: v.snippet.publishedAt,
      thumbnail: v.snippet.thumbnails?.medium?.url ?? "",
      durationSec: parseDuration(v.contentDetails.duration),
      views: Number(v.statistics.viewCount ?? 0),
      likes: Number(v.statistics.likeCount ?? 0),
      comments: Number(v.statistics.commentCount ?? 0),
      ownChannel: v.snippet.channelId === process.env.YOUTUBE_CHANNEL_ID,
    };
  } catch (err) {
    console.error("Error en /api/video-insights (Data API):", err);
    return NextResponse.json({ error: "No se pudo cargar el vídeo" }, { status: 502 });
  }

  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  if (!refreshToken || !video.ownChannel) {
    return NextResponse.json({ video, connected: Boolean(refreshToken), analytics: null });
  }

  try {
    const token = await getAccessToken(refreshToken);
    // allSettled: si una consulta falla, las demás se muestran igual
    const [stats, retention, traffic, terms] = await Promise.allSettled([
      getVideoAnalytics(token, id, video.publishedAt),
      getRetention(token, id, video.publishedAt),
      getTrafficSources(token, { videoId: id, publishedAt: video.publishedAt }),
      getSearchTerms(refreshToken, { videoId: id, days: 365 }),
    ]);
    for (const r of [stats, retention, traffic, terms]) {
      if (r.status === "rejected") console.error("YouTube Analytics (vídeo):", r.reason);
    }
    const value = <T,>(r: PromiseSettledResult<T>) => (r.status === "fulfilled" ? r.value : null);
    return NextResponse.json({
      video,
      connected: true,
      analytics: {
        stats: value(stats),
        retention: value(retention),
        traffic: value(traffic),
        searchTerms: value(terms),
      },
    });
  } catch (err) {
    if (err instanceof InvalidGrantError) {
      const res = NextResponse.json({ video, connected: false, expired: true, analytics: null });
      res.cookies.delete(REFRESH_COOKIE);
      return res;
    }
    console.error("Error en /api/video-insights (Analytics):", err);
    return NextResponse.json({ video, connected: true, analytics: null, error: "YouTube Analytics no respondió" });
  }
}
