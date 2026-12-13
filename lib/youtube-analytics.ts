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
