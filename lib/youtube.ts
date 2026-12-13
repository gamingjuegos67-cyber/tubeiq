import { InvalidGrantError } from "./google-auth";
import { mockChannel, mockDashboard, mockKeywords, mockVideos } from "./mock";
import { getDailySeries } from "./youtube-analytics";
import type {
  AnalyticsStatus,
  ChannelInfo,
  DashboardData,
  DataSource,
  KeywordResult,
  VideoInfo,
} from "./types";

// Capa de datos: si hay YOUTUBE_API_KEY en el entorno usa la YouTube Data
// API v3; si no, devuelve datos simulados para poder desarrollar sin clave.

const API = "https://www.googleapis.com/youtube/v3";

export function apiKey(): string | undefined {
  return process.env.YOUTUBE_API_KEY || undefined;
}

export async function yt<T>(path: string, params: Record<string, string>): Promise<T> {
  const url = new URL(`${API}/${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  url.searchParams.set("key", apiKey()!);
  const res = await fetch(url, { next: { revalidate: 300 } });
  if (!res.ok) {
    throw new Error(`YouTube API ${path} devolvió ${res.status}: ${await res.text()}`);
  }
  return res.json() as Promise<T>;
}

interface YtSearchItem {
  id: { videoId?: string; channelId?: string };
  snippet: {
    title: string;
    description: string;
    channelTitle: string;
    publishedAt: string;
    thumbnails?: { medium?: { url: string } };
  };
}

interface YtVideoItem {
  id: string;
  snippet: {
    title: string;
    publishedAt: string;
    tags?: string[];
    thumbnails?: { medium?: { url: string } };
  };
  statistics: { viewCount?: string; likeCount?: string; commentCount?: string };
}

interface YtChannelItem {
  id: string;
  snippet: {
    title: string;
    description: string;
    thumbnails?: { medium?: { url: string } };
  };
  statistics: {
    subscriberCount?: string;
    viewCount?: string;
    videoCount?: string;
  };
  contentDetails: { relatedPlaylists: { uploads: string } };
}

function toVideoInfo(v: YtVideoItem): VideoInfo {
  return {
    id: v.id,
    title: v.snippet.title,
    thumbnail: v.snippet.thumbnails?.medium?.url ?? "",
    views: Number(v.statistics.viewCount ?? 0),
    likes: Number(v.statistics.likeCount ?? 0),
    comments: Number(v.statistics.commentCount ?? 0),
    publishedAt: v.snippet.publishedAt,
    tags: v.snippet.tags,
  };
}

async function fetchVideosStats(ids: string[]): Promise<VideoInfo[]> {
  if (ids.length === 0) return [];
  const data = await yt<{ items: YtVideoItem[] }>("videos", {
    part: "snippet,statistics",
    id: ids.join(","),
  });
  return data.items.map(toVideoInfo);
}

/**
 * Estima volumen y competencia de una keyword a partir de los resultados
 * de búsqueda (la API pública no expone volúmenes reales; vidIQ también
 * los estima con heurísticas propias).
 */
async function analyzeKeyword(keyword: string): Promise<KeywordResult> {
  const search = await yt<{ items: YtSearchItem[]; pageInfo: { totalResults: number } }>(
    "search",
    { part: "snippet", q: keyword, type: "video", maxResults: "10" }
  );
  const ids = search.items.map((i) => i.id.videoId).filter(Boolean) as string[];
  const videos = await fetchVideosStats(ids);

  const avgViews =
    videos.length > 0
      ? videos.reduce((s, v) => s + v.views, 0) / videos.length
      : 0;
  // Volumen: escala logarítmica sobre la media de vistas del top 10
  const searchVolume = Math.min(100, Math.round(Math.log10(avgViews + 1) * 16));
  // Competencia: cuántos resultados recientes hay y cuán grandes son
  const totalResults = search.pageInfo.totalResults ?? 0;
  const competition = Math.min(
    100,
    Math.round(Math.log10(totalResults + 1) * 14 + Math.log10(avgViews + 1) * 4)
  );
  const overall = Math.round(
    Math.max(5, Math.min(98, searchVolume * 0.7 + (100 - competition) * 0.3))
  );
  return { keyword, searchVolume, competition, overall, trend: [] };
}

const KEYWORD_VARIANTS = [
  "{q}",
  "como {q}",
  "{q} tutorial",
  "{q} para principiantes",
  "mejores {q}",
  "{q} 2026",
  "{q} en español",
  "{q} paso a paso",
];

export async function getKeywords(
  query: string
): Promise<{ source: DataSource; results: KeywordResult[] }> {
  if (!apiKey()) return { source: "mock", results: mockKeywords(query) };
  const q = query.trim().toLowerCase();
  const variants = KEYWORD_VARIANTS.map((t) => t.replace("{q}", q));
  const results = await Promise.all(variants.map(analyzeKeyword));
  return { source: "api", results: results.sort((a, b) => b.overall - a.overall) };
}

export async function getChannel(
  query: string
): Promise<{ source: DataSource; channel: ChannelInfo | null }> {
  if (!apiKey()) return { source: "mock", channel: mockChannel(query) };

  const search = await yt<{ items: YtSearchItem[] }>("search", {
    part: "snippet",
    q: query,
    type: "channel",
    maxResults: "1",
  });
  const channelId = search.items[0]?.id.channelId;
  if (!channelId) return { source: "api", channel: null };
  return { source: "api", channel: await fetchChannelById(channelId) };
}

async function fetchChannelById(channelId: string): Promise<ChannelInfo | null> {
  const data = await yt<{ items: YtChannelItem[] }>("channels", {
    part: "snippet,statistics,contentDetails",
    id: channelId,
  });
  const ch = data.items[0];
  if (!ch) return null;

  const uploads = await yt<{ items: { contentDetails: { videoId: string } }[] }>(
    "playlistItems",
    {
      part: "contentDetails",
      playlistId: ch.contentDetails.relatedPlaylists.uploads,
      maxResults: "10",
    }
  );
  const recentVideos = await fetchVideosStats(
    uploads.items.map((i) => i.contentDetails.videoId)
  );

  return {
    id: ch.id,
    title: ch.snippet.title,
    description: ch.snippet.description,
    thumbnail: ch.snippet.thumbnails?.medium?.url ?? "",
    subscribers: Number(ch.statistics.subscriberCount ?? 0),
    totalViews: Number(ch.statistics.viewCount ?? 0),
    videoCount: Number(ch.statistics.videoCount ?? 0),
    recentVideos,
  };
}

export async function getDashboard(refreshToken?: string): Promise<{
  source: DataSource;
  analytics: AnalyticsStatus;
  data: DashboardData;
}> {
  const channelId = process.env.YOUTUBE_CHANNEL_ID;
  if (!apiKey() || !channelId) {
    return { source: "mock", analytics: "mock", data: mockDashboard() };
  }

  const channel = await fetchChannelById(channelId);
  if (!channel) return { source: "mock", analytics: "mock", data: mockDashboard() };

  const topVideos = [...channel.recentVideos].sort((a, b) => b.views - a.views).slice(0, 5);

  // Con sesión de Google: series diarias reales de YouTube Analytics.
  let analytics: AnalyticsStatus = "estimated";
  if (refreshToken) {
    try {
      const series = await getDailySeries(refreshToken);
      return { source: "api", analytics: "real", data: { channel, topVideos, ...series } };
    } catch (err) {
      analytics = err instanceof InvalidGrantError ? "expired" : "error";
      console.error("YouTube Analytics no disponible, se usa la estimación:", err);
    }
  }

  // Sin sesión: series aproximadas a partir de los totales públicos.
  const mock = mockDashboard();
  const dailyAvg = channel.totalViews / Math.max(365, 1) / 10;
  const viewsSeries = mock.viewsSeries.map((d, i) => ({
    date: d.date,
    value: Math.max(1, Math.round(dailyAvg * (0.7 + (i % 7) * 0.08))),
  }));
  return {
    source: "api",
    analytics,
    data: {
      channel,
      viewsSeries,
      subsSeries: viewsSeries.map((d) => ({
        date: d.date,
        value: Math.max(0, Math.round(d.value * 0.005)),
      })),
      topVideos,
    },
  };
}

export function getVideosForTopic(topic: string): VideoInfo[] {
  return mockVideos(topic, 8);
}
