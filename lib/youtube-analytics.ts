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

export async function getDailySeries(refreshToken: string, days = 30): Promise<DailySeries> {
  const accessToken = await getAccessToken(refreshToken);

  // Analytics publica los datos con 2-3 días de retraso: pedimos un margen
  // extra y nos quedamos con los últimos `days` días que tengan datos.
  const end = new Date();
  const start = new Date(end.getTime() - (days + 5) * 86400000);
  const url = new URL(API);
  url.searchParams.set("ids", "channel==MINE");
  url.searchParams.set("startDate", isoDay(start));
  url.searchParams.set("endDate", isoDay(end));
  url.searchParams.set("metrics", "views,subscribersGained,subscribersLost");
  url.searchParams.set("dimensions", "day");
  url.searchParams.set("sort", "day");

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`YouTube Analytics devolvió ${res.status}: ${await res.text()}`);
  }
  const json = (await res.json()) as {
    columnHeaders: { name: string }[];
    rows?: (string | number)[][];
  };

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
