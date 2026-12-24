import { apiKey, yt } from "./youtube";

// Todos los vídeos del canal (YOUTUBE_CHANNEL_ID) con su puntuación de
// atípico. Cuesta ~2 unidades de cuota por cada 50 vídeos y se guarda en
// memoria 30 minutos para no repetir la descarga en cada página.

export type VideoKind = "long" | "short" | "live";

export interface ChannelVideo {
  id: string;
  title: string;
  thumbnail: string;
  publishedAt: string;
  views: number;
  likes: number;
  comments: number;
  durationSec: number;
  kind: VideoKind;
  /** Vistas habituales: mediana de vídeos del mismo tipo y época */
  baseline: number;
  /** vistas / baseline; null si el vídeo tiene menos de 7 días */
  outlier: number | null;
}

interface YtVideo {
  id: string;
  snippet: {
    title: string;
    publishedAt: string;
    thumbnails?: { medium?: { url: string } };
  };
  statistics: { viewCount?: string; likeCount?: string; commentCount?: string };
  contentDetails: { duration: string };
  liveStreamingDetails?: { actualStartTime?: string };
}

const CACHE_MS = 30 * 60 * 1000;
const MAX_VIDEOS = 5000;
const RECENT_DAYS = 7;
/** Vecinos (por fecha) que forman las "vistas habituales" de cada vídeo */
const NEIGHBOURS = 30;

let cache: { channelId: string; at: number; videos: ChannelVideo[] } | null = null;

/** "PT1H2M3S" → 3723 */
export function parseDuration(iso: string): number {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso);
  if (!m) return 0;
  const [, d, h, min, s] = m.map((x) => Number(x ?? 0));
  return d * 86400 + h * 3600 + min * 60 + s;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Atípico = vistas / mediana de los NEIGHBOURS vídeos del mismo tipo
 * publicados más cerca en el tiempo. Así un vídeo de hace 3 años no se
 * compara con uno de la semana pasada.
 */
function scoreOutliers(videos: Omit<ChannelVideo, "baseline" | "outlier">[]): ChannelVideo[] {
  const now = Date.now();
  const byKind = new Map<VideoKind, typeof videos>();
  for (const v of videos) {
    const list = byKind.get(v.kind) ?? [];
    list.push(v);
    byKind.set(v.kind, list);
  }

  const scored = new Map<string, ChannelVideo>();
  for (const list of byKind.values()) {
    // Solo vídeos con más de una semana forman la referencia
    const mature = list
      .filter((v) => now - Date.parse(v.publishedAt) >= RECENT_DAYS * 86400000)
      .sort((a, b) => Date.parse(a.publishedAt) - Date.parse(b.publishedAt));

    const times = mature.map((v) => Date.parse(v.publishedAt));

    for (const v of list) {
      const t = Date.parse(v.publishedAt);
      // Expande a izquierda y derecha desde la posición de t en la lista
      // ordenada, tomando siempre el vecino más cercano en el tiempo.
      let right = times.findIndex((x) => x >= t);
      if (right === -1) right = times.length;
      let left = right - 1;
      const views: number[] = [];
      while (views.length < NEIGHBOURS && (left >= 0 || right < times.length)) {
        const takeLeft =
          right >= times.length || (left >= 0 && t - times[left] <= times[right] - t);
        const o = takeLeft ? mature[left--] : mature[right++];
        if (o.id !== v.id) views.push(o.views);
      }
      const baseline = median(views);
      const recent = now - t < RECENT_DAYS * 86400000;
      scored.set(v.id, {
        ...v,
        baseline,
        outlier: recent || baseline <= 0 ? null : v.views / baseline,
      });
    }
  }
  return videos.map((v) => scored.get(v.id)!);
}

async function fetchAll(channelId: string): Promise<ChannelVideo[]> {
  const ch = await yt<{ items: { contentDetails: { relatedPlaylists: { uploads: string } } }[] }>(
    "channels",
    { part: "contentDetails", id: channelId }
  );
  const uploads = ch.items[0]?.contentDetails.relatedPlaylists.uploads;
  if (!uploads) return [];

  let ids: string[] = [];
  let pageToken: string | undefined;
  do {
    const page = await yt<{
      items: { contentDetails: { videoId: string } }[];
      nextPageToken?: string;
    }>("playlistItems", {
      part: "contentDetails",
      playlistId: uploads,
      maxResults: "50",
      ...(pageToken ? { pageToken } : {}),
    });
    ids.push(...page.items.map((i) => i.contentDetails.videoId));
    pageToken = page.nextPageToken;
  } while (pageToken && ids.length < MAX_VIDEOS);
  // YouTube puede repetir un vídeo entre páginas si publicas mientras se leen
  ids = [...new Set(ids)];

  const raw: YtVideo[] = [];
  for (let i = 0; i < ids.length; i += 50) {
    const batch = await yt<{ items: YtVideo[] }>("videos", {
      part: "snippet,statistics,contentDetails,liveStreamingDetails",
      id: ids.slice(i, i + 50).join(","),
    });
    raw.push(...batch.items);
  }

  return scoreOutliers(
    raw.map((v) => {
      const durationSec = parseDuration(v.contentDetails.duration);
      const kind: VideoKind = v.liveStreamingDetails
        ? "live"
        : durationSec > 0 && durationSec <= 180
          ? "short"
          : "long";
      return {
        id: v.id,
        title: v.snippet.title,
        thumbnail: v.snippet.thumbnails?.medium?.url ?? "",
        publishedAt: v.snippet.publishedAt,
        views: Number(v.statistics.viewCount ?? 0),
        likes: Number(v.statistics.likeCount ?? 0),
        comments: Number(v.statistics.commentCount ?? 0),
        durationSec,
        kind,
      };
    })
  );
}

/** null si falta YOUTUBE_API_KEY o YOUTUBE_CHANNEL_ID. */
export async function getChannelVideos(): Promise<ChannelVideo[] | null> {
  const channelId = process.env.YOUTUBE_CHANNEL_ID;
  if (!apiKey() || !channelId) return null;
  if (cache && cache.channelId === channelId && Date.now() - cache.at < CACHE_MS) {
    return cache.videos;
  }
  const videos = await fetchAll(channelId);
  cache = { channelId, at: Date.now(), videos };
  return videos;
}
