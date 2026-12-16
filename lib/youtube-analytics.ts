import { getAccessToken } from "./google-auth";

// YouTube Analytics API v2: series diarias reales del canal del usuario
// que ha iniciado sesión (ids=channel==MINE).

const API = "https://youtubeanalytics.googleapis.com/v2/reports";

export interface DailySeries {
  viewsSeries: { date: string; value: number }[];
  /** Suscriptores netos (ganados - perdidos) por día */
  subsSeries: { date: string; value: number }[];
}

function isoDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

interface ReportResponse {
  columnHeaders: { name: string }[];
  rows?: (string | number)[][];
}

async function report(accessToken: string, params: Record<string, string>): Promise<ReportResponse> {
  const url = new URL(API);
  url.searchParams.set("ids", "channel==MINE");
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`YouTube Analytics devolvió ${res.status}: ${await res.text()}`);
  }
  return res.json() as Promise<ReportResponse>;
}

export interface SearchTerm {
  term: string;
  views: number;
  /** minutos vistos desde esa búsqueda */
  minutes: number;
}

/**
 * Búsquedas de YouTube que trajeron vistas a tu canal (o a un vídeo
 * concreto) en los últimos `days` días.
 */
export async function getSearchTerms(
  refreshToken: string,
  opts: { videoId?: string; days?: number; limit?: number } = {}
): Promise<SearchTerm[]> {
  const days = opts.days ?? 28;
  const accessToken = await getAccessToken(refreshToken);
  const end = new Date();
  const start = new Date(end.getTime() - days * 86400000);
  const filters = ["insightTrafficSourceType==YT_SEARCH"];
  if (opts.videoId) filters.push(`video==${opts.videoId}`);

  const json = await report(accessToken, {
    startDate: isoDay(start),
    endDate: isoDay(end),
    metrics: "views,estimatedMinutesWatched",
    dimensions: "insightTrafficSourceDetail",
    filters: filters.join(";"),
    sort: "-views",
    // El informe de detalle de tráfico admite como máximo 25 filas
    maxResults: String(Math.min(opts.limit ?? 25, 25)),
  });
  const col = (name: string) => json.columnHeaders.findIndex((h) => h.name === name);
  const iTerm = col("insightTrafficSourceDetail");
  const iViews = col("views");
  const iMin = col("estimatedMinutesWatched");
  return (json.rows ?? []).map((r) => ({
    term: String(r[iTerm]),
    views: Number(r[iViews]),
    minutes: Number(r[iMin]),
  }));
}

export async function getDailySeries(refreshToken: string, days = 30): Promise<DailySeries> {
  const accessToken = await getAccessToken(refreshToken);

  // Analytics publica los datos con 2-3 días de retraso: pedimos un margen
  // extra y nos quedamos con los últimos `days` días que tengan datos.
  const end = new Date();
  const start = new Date(end.getTime() - (days + 5) * 86400000);
  const json = await report(accessToken, {
    startDate: isoDay(start),
    endDate: isoDay(end),
    metrics: "views,subscribersGained,subscribersLost",
    dimensions: "day",
    sort: "day",
  });

  const col = (name: string) => json.columnHeaders.findIndex((h) => h.name === name);
  const iDay = col("day");
  const iViews = col("views");
  const iGained = col("subscribersGained");
  const iLost = col("subscribersLost");

  const rows = (json.rows ?? []).slice(-days);
  return {
    viewsSeries: rows.map((r) => ({ date: String(r[iDay]), value: Number(r[iViews]) })),
    subsSeries: rows.map((r) => ({
      date: String(r[iDay]),
      value: Number(r[iGained]) - Number(r[iLost]),
    })),
  };
}

export interface VideoAnalytics {
  views: number;
  minutesWatched: number;
  /** segundos */
  averageViewDuration: number;
  /** 0-100 */
  averageViewPercentage: number;
  subscribersGained: number;
  likes: number;
  shares: number;
  comments: number;
}

export interface RetentionPoint {
  /** posición en el vídeo, 0-1 */
  ratio: number;
  /** fracción de espectadores que siguen viendo (puede pasar de 1 por repeticiones) */
  watch: number;
  /** vs. vídeos de YouTube de duración parecida: 0-1, 0.5 = en la media */
  relative: number;
}

export interface TrafficSource {
  source: string;
  label: string;
  views: number;
  minutes: number;
}

const TRAFFIC_LABELS: Record<string, string> = {
  YT_SEARCH: "Búsqueda de YouTube",
  RELATED_VIDEO: "Vídeos sugeridos",
  SUBSCRIBER: "Suscripciones e inicio",
  YT_OTHER_PAGE: "Otras páginas de YouTube",
  BROWSE: "Navegación (inicio)",
  YT_CHANNEL: "Tu canal",
  EXT_URL: "Externas (webs y apps)",
  NO_LINK_OTHER: "Directo o desconocido",
  NO_LINK_EMBEDDED: "Reproductor insertado",
  NOTIFICATION: "Notificaciones",
  PLAYLIST: "Listas de reproducción",
  YT_PLAYLIST_PAGE: "Página de la lista",
  SHORTS: "Feed de Shorts",
  END_SCREEN: "Pantallas finales",
  ANNOTATION: "Tarjetas y anotaciones",
  CAMPAIGN_CARD: "Tarjetas de campaña",
  HASHTAGS: "Hashtags",
  LIVE_REDIRECT: "Redirección de directo",
  PRODUCT_PAGE: "Página de producto",
  SOUND_PAGE: "Página de sonido",
  VIDEO_REMIXES: "Remixes",
  ADVERTISING: "Publicidad",
  PROMOTED: "Promocionado",
  IMMERSIVE_LIVE: "Directo inmersivo",
  SHORTS_CONTENT_LINKS: "Enlaces en Shorts",
};

function rangeParams(since: string, days?: number): { startDate: string; endDate: string } {
  const end = new Date();
  const start = days ? new Date(end.getTime() - days * 86400000) : new Date(since);
  return { startDate: isoDay(start), endDate: isoDay(end) };
}

function rows(json: ReportResponse): Record<string, string | number>[] {
  return (json.rows ?? []).map((r) =>
    Object.fromEntries(json.columnHeaders.map((h, i) => [h.name, r[i]]))
  );
}

/** Totales de un vídeo desde que se publicó. */
export async function getVideoAnalytics(
  accessToken: string,
  videoId: string,
  publishedAt: string
): Promise<VideoAnalytics> {
  const json = await report(accessToken, {
    ...rangeParams(publishedAt),
    metrics:
      "views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,subscribersGained,likes,shares,comments",
    filters: `video==${videoId}`,
  });
  const r = rows(json)[0] ?? {};
  const n = (k: string) => Number(r[k] ?? 0);
  return {
    views: n("views"),
    minutesWatched: n("estimatedMinutesWatched"),
    averageViewDuration: n("averageViewDuration"),
    averageViewPercentage: n("averageViewPercentage"),
    subscribersGained: n("subscribersGained"),
    likes: n("likes"),
    shares: n("shares"),
    comments: n("comments"),
  };
}

/** Curva de retención: 100 puntos a lo largo del vídeo. */
export async function getRetention(
  accessToken: string,
  videoId: string,
  publishedAt: string
): Promise<RetentionPoint[]> {
  const json = await report(accessToken, {
    ...rangeParams(publishedAt),
    metrics: "audienceWatchRatio,relativeRetentionPerformance",
    dimensions: "elapsedVideoTimeRatio",
    filters: `video==${videoId}`,
    sort: "elapsedVideoTimeRatio",
  });
  return rows(json).map((r) => ({
    ratio: Number(r.elapsedVideoTimeRatio),
    watch: Number(r.audienceWatchRatio),
    relative: Number(r.relativeRetentionPerformance),
  }));
}

/** Fuentes de tráfico del canal (o de un vídeo), ordenadas por vistas. */
export async function getTrafficSources(
  accessToken: string,
  opts: { videoId?: string; publishedAt?: string; days?: number }
): Promise<TrafficSource[]> {
  const json = await report(accessToken, {
    ...rangeParams(opts.publishedAt ?? "2005-04-23", opts.days),
    metrics: "views,estimatedMinutesWatched",
    dimensions: "insightTrafficSourceType",
    sort: "-views",
    ...(opts.videoId ? { filters: `video==${opts.videoId}` } : {}),
  });
  return rows(json).map((r) => ({
    source: String(r.insightTrafficSourceType),
    label: TRAFFIC_LABELS[String(r.insightTrafficSourceType)] ?? String(r.insightTrafficSourceType),
    views: Number(r.views),
    minutes: Number(r.estimatedMinutesWatched),
  }));
}

export interface EarlyStats {
  views: number;
  /** 0-100 */
  averageViewPercentage: number;
  /** segundos */
  averageViewDuration: number;
  subscribersGained: number;
}

/**
 * Métricas de un vídeo en sus primeros `days` días (día de publicación
 * incluido). Sirve para comparar un vídeo nuevo con cómo arrancaron los
 * anteriores, en igualdad de condiciones.
 */
export async function getEarlyStats(
  accessToken: string,
  videoId: string,
  publishedAt: string,
  days = 3
): Promise<EarlyStats> {
  const start = new Date(publishedAt);
  const end = new Date(Math.min(Date.now(), start.getTime() + (days - 1) * 86400000));
  const json = await report(accessToken, {
    startDate: isoDay(start),
    endDate: isoDay(end),
    metrics: "views,averageViewPercentage,averageViewDuration,subscribersGained",
    filters: `video==${videoId}`,
  });
  const r = rows(json)[0] ?? {};
  const n = (k: string) => Number(r[k] ?? 0);
  return {
    views: n("views"),
    averageViewPercentage: n("averageViewPercentage"),
    averageViewDuration: n("averageViewDuration"),
    subscribersGained: n("subscribersGained"),
  };
}
