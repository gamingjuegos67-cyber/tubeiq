import { parseDuration } from "./channel-videos";
import { yt } from "./youtube";

// Investigación de nicho con la búsqueda de YouTube. Cada búsqueda cuesta
// 100 unidades de cuota (de 10.000 al día), así que los resultados se
// guardan en memoria 6 horas.

export type NicheMode = "ranking" | "outliers" | "shorts";

export interface NicheVideo {
  id: string;
  title: string;
  thumbnail: string;
  channelId: string;
  channelTitle: string;
  publishedAt: string;
  views: number;
  durationSec: number;
  channelSubs: number;
  /** vistas ÷ suscriptores del canal */
  viewsPerSub: number;
  /** vistas ÷ media de vistas por vídeo del canal */
  outlier: number | null;
  vph: number;
  likes: number;
  comments: number;
  /** (me gusta + comentarios) ÷ vistas, en % */
  engagement: number;
  /** media de vistas por vídeo del canal */
  channelAvgViews: number;
}

export interface NicheResult {
  query: string;
  mode: NicheMode;
  videos: NicheVideo[];
  /** solo en modo ranking */
  summary?: {
    medianViews: number;
    medianSubs: number;
    smallChannels: number;
    recent: number;
    /** 0-100: lo difícil que es posicionar en esta búsqueda */
    competition: number;
    verdict: string;
  };
  cachedAt: string;
}

const CACHE_MS = 6 * 60 * 60 * 1000;
const cache = new Map<string, NicheResult>();

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export async function researchNiche(query: string, mode: NicheMode): Promise<NicheResult> {
  const key = `${mode}:${query.toLowerCase()}`;
  const hit = cache.get(key);
  if (hit && Date.now() - Date.parse(hit.cachedAt) < CACHE_MS) return hit;

  const params: Record<string, string> = {
    part: "snippet",
    q: query,
    type: "video",
    maxResults: mode === "ranking" ? "20" : "25",
    relevanceLanguage: "es",
  };
  if (mode === "outliers") {
    params.order = "viewCount";
    params.publishedAfter = new Date(Date.now() - 90 * 86400000).toISOString();
  }
  if (mode === "shorts") {
    params.order = "viewCount";
    params.videoDuration = "short";
    params.publishedAfter = new Date(Date.now() - 30 * 86400000).toISOString();
  }
  const search = await yt<{ items: { id: { videoId?: string } }[] }>("search", params);
  const ids = search.items.map((i) => i.id.videoId).filter(Boolean) as string[];
  if (ids.length === 0) {
    const empty: NicheResult = { query, mode, videos: [], cachedAt: new Date().toISOString() };
    cache.set(key, empty);
    return empty;
  }

  const videoData = await yt<{
    items: {
      id: string;
      snippet: {
        title: string;
        channelId: string;
        channelTitle: string;
        publishedAt: string;
        thumbnails?: { medium?: { url: string } };
        defaultAudioLanguage?: string;
        defaultLanguage?: string;
      };
      statistics: { viewCount?: string; likeCount?: string; commentCount?: string };
      contentDetails: { duration: string };
    }[];
  }>("videos", { part: "snippet,statistics,contentDetails", id: ids.join(",") });

  const channelIds = [...new Set(videoData.items.map((v) => v.snippet.channelId))];
  const channelData = await yt<{
    items: {
      id: string;
      statistics: { subscriberCount?: string; viewCount?: string; videoCount?: string };
    }[];
  }>("channels", { part: "statistics", id: channelIds.join(",") });
  const channels = new Map(channelData.items.map((c) => [c.id, c.statistics]));

  // conserva el orden de la búsqueda (= orden de posicionamiento)
  // la búsqueda mezcla idiomas: descarta títulos en otros alfabetos
  const otherScript = /[Ѐ-ӿ֐-ۿऀ-ॿ฀-๿぀-ヿ一-鿿가-힯]/;
  const byId = new Map(
    videoData.items.filter((v) => {
      if (otherScript.test(v.snippet.title)) return false;
      // si YouTube conoce el idioma del vídeo, solo español
      const lang = v.snippet.defaultAudioLanguage ?? v.snippet.defaultLanguage;
      return !lang || lang.toLowerCase().startsWith("es");
    }).map((v) => [v.id, v])
  );
  const videos: NicheVideo[] = ids
    .map((id) => byId.get(id))
    .filter((v): v is NonNullable<typeof v> => Boolean(v))
    .map((v) => {
      const st = channels.get(v.snippet.channelId);
      const subs = Number(st?.subscriberCount ?? 0);
      const avg = Number(st?.viewCount ?? 0) / Math.max(1, Number(st?.videoCount ?? 0));
      const views = Number(v.statistics.viewCount ?? 0);
      const likes = Number(v.statistics.likeCount ?? 0);
      const comments = Number(v.statistics.commentCount ?? 0);
      const hours = Math.max(1, (Date.now() - Date.parse(v.snippet.publishedAt)) / 3600000);
      return {
        id: v.id,
        title: v.snippet.title,
        thumbnail: v.snippet.thumbnails?.medium?.url ?? "",
        channelId: v.snippet.channelId,
        channelTitle: v.snippet.channelTitle,
        publishedAt: v.snippet.publishedAt,
        views,
        durationSec: parseDuration(v.contentDetails.duration),
        channelSubs: subs,
        viewsPerSub: round1(views / Math.max(1, subs)),
        outlier: avg > 0 ? round1(views / avg) : null,
        vph: round1(views / hours),
        likes,
        comments,
        engagement: views > 0 ? Math.round(((likes + comments) / views) * 1000) / 10 : 0,
        channelAvgViews: Math.round(avg),
      };
    });

  const result: NicheResult = { query, mode, videos, cachedAt: new Date().toISOString() };

  if (mode === "ranking") {
    const subs = videos.map((v) => v.channelSubs);
    const medianSubs = median(subs);
    const smallChannels = videos.filter((v) => v.channelSubs < 10000).length;
    const recent = videos.filter(
      (v) => Date.now() - Date.parse(v.publishedAt) < 180 * 86400000
    ).length;
    // Más difícil cuanto más grandes son los canales que posicionan y
    // menos canales pequeños aparecen entre los primeros resultados.
    const sizeScore = Math.min(100, (Math.log10(medianSubs + 1) / 6) * 100);
    const smallShare = smallChannels / Math.max(1, videos.length);
    const competition = Math.round(Math.max(0, Math.min(100, sizeScore * (1 - smallShare * 0.6))));
    const verdict =
      competition < 40
        ? "Competencia baja: canales pequeños posicionan aquí. Buena oportunidad."
        : competition < 65
          ? "Competencia media: necesitas un título y una miniatura mejores que los de arriba."
          : "Competencia alta: dominan canales grandes. Busca una variante más específica.";
    result.summary = {
      medianViews: median(videos.map((v) => v.views)),
      medianSubs,
      smallChannels,
      recent,
      competition,
      verdict,
    };
  }

  cache.set(key, result);
  return result;
}
