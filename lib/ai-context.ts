import { getChannelVideos, type ChannelVideo } from "./channel-videos";
import { getAccessToken } from "./google-auth";
import { analyzePatterns, type PatternsResult } from "./patterns";
import { TITLE_FEATURES } from "./title-features";
import { getSearchTerms, getTrafficSources } from "./youtube-analytics";

// Resumen compacto de los datos reales del canal para dárselo a la IA:
// qué títulos funcionan, qué rasgos suben las vistas, qué búsquedas traen
// gente y de dónde viene el tráfico. Así las sugerencias se basan en tu
// canal y no en consejos genéricos.

export interface ChannelContext {
  text: string;
  /** lift de cada rasgo de título en tus vídeos largos (para puntuar títulos) */
  lifts: Record<string, number>;
  hasAnalytics: boolean;
  videoCount: number;
}

const CACHE_MS = 30 * 60 * 1000;
let cache: { at: number; key: string; ctx: ChannelContext } | null = null;

const fmt = (n: number) => new Intl.NumberFormat("es-ES").format(Math.round(n));
const x = (n: number) => `${n.toFixed(1).replace(".", ",")}×`;

function patternLines(p: PatternsResult, label: string): string[] {
  if (!p.enough) return [];
  const lines = [`Patrones en ${label} (${p.analyzed} vídeos analizados):`];
  const strong = p.features.filter((f) => f.lift >= 1.15 || f.lift <= 0.87);
  for (const f of strong) {
    lines.push(`- "${f.label}": ${x(f.lift)} vistas relativas (${f.lift >= 1 ? "AYUDA" : "PERJUDICA"})`);
  }
  if (p.bestWords.length) {
    lines.push(`- Palabras en títulos que mejor funcionan: ${p.bestWords.slice(0, 8).map((w) => w.word).join(", ")}`);
  }
  if (p.worstWords.length) {
    lines.push(`- Palabras que peor funcionan: ${p.worstWords.slice(0, 5).map((w) => w.word).join(", ")}`);
  }
  const best = (b: PatternsResult["weekday"]) =>
    [...b].filter((d) => d.count >= 3).sort((a, c) => c.median - a.median)[0];
  const day = best(p.weekday);
  const hour = best(p.hour);
  if (day) lines.push(`- Mejor día para publicar: ${day.label}`);
  if (hour) lines.push(`- Mejor franja horaria: ${hour.label}`);
  if (p.duration.length) {
    const d = best(p.duration);
    if (d) lines.push(`- Duración que mejor funciona: ${d.label}`);
  }
  return lines;
}

function topLines(videos: ChannelVideo[], label: string, n: number): string[] {
  const top = videos
    .filter((v) => v.outlier !== null)
    .sort((a, b) => (b.outlier ?? 0) - (a.outlier ?? 0))
    .slice(0, n);
  if (!top.length) return [];
  return [
    `${label} que más superaron su media (título — vistas — veces su media):`,
    ...top.map((v) => `- "${v.title}" — ${fmt(v.views)} — ${x(v.outlier ?? 0)}`),
  ];
}

export async function getChannelContext(refreshToken?: string): Promise<ChannelContext | null> {
  const key = refreshToken ? "auth" : "public";
  if (cache && cache.key === key && Date.now() - cache.at < CACHE_MS) return cache.ctx;

  const videos = await getChannelVideos();
  if (!videos || videos.length === 0) return null;

  let terms: { term: string; views: number }[] = [];
  let traffic: { label: string; views: number }[] = [];
  if (refreshToken) {
    try {
      const token = await getAccessToken(refreshToken);
      [terms, traffic] = await Promise.all([
        getSearchTerms(refreshToken, { days: 365 }).catch(() => []),
        getTrafficSources(token, { days: 90 }).catch(() => []),
      ]);
    } catch {
      // sin Analytics: la IA trabaja solo con los datos públicos
    }
  }

  const long = videos.filter((v) => v.kind === "long");
  const shorts = videos.filter((v) => v.kind === "short");
  const longP = analyzePatterns(videos, "long");
  const shortP = analyzePatterns(videos, "short");

  const recent = [...videos]
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
    .slice(0, 12);

  const lines: string[] = [
    `El canal tiene ${videos.length} vídeos: ${long.length} largos, ${shorts.length} Shorts.`,
    "",
    ...topLines(long, "Vídeos largos", 12),
    "",
    ...topLines(shorts, "Shorts", 8),
    "",
    ...patternLines(longP, "vídeos largos"),
    "",
    ...patternLines(shortP, "Shorts"),
    "",
    "Últimos vídeos publicados:",
    ...recent.map(
      (v) =>
        `- "${v.title}" (${v.kind === "short" ? "Short" : v.kind === "live" ? "directo" : "largo"}, ${fmt(v.views)} vistas${v.outlier ? `, ${x(v.outlier)} su media` : ", reciente"})`
    ),
  ];

  if (terms.length) {
    lines.push("", "Búsquedas de YouTube que más vistas traen al canal (último año):");
    lines.push(...terms.slice(0, 20).map((t) => `- "${t.term}" — ${fmt(t.views)} vistas`));
  }
  if (traffic.length) {
    const total = traffic.reduce((s, t) => s + t.views, 0) || 1;
    lines.push(
      "",
      "De dónde vienen las vistas (últimos 90 días): " +
        traffic
          .slice(0, 6)
          .map((t) => `${t.label} ${Math.round((t.views / total) * 100)} %`)
          .join(", ")
    );
  }

  const lifts: Record<string, number> = {};
  for (const f of longP.features) lifts[f.id] = f.lift;
  for (const f of TITLE_FEATURES) lifts[f.id] ??= 1;

  const ctx: ChannelContext = {
    text: lines.join("\n").replace(/\n{3,}/g, "\n\n"),
    lifts,
    hasAnalytics: terms.length > 0 || traffic.length > 0,
    videoCount: videos.length,
  };
  cache = { at: Date.now(), key, ctx };
  return ctx;
}

/**
 * Puntúa un título según los rasgos que funcionan en tu canal: producto de
 * los "lift" de los rasgos que tiene. 1 = neutro, >1 = encaja con lo que
 * te funciona.
 */
export function titleFit(title: string, lifts: Record<string, number>): number {
  let score = 1;
  for (const f of TITLE_FEATURES) {
    if (f.test(title)) score *= lifts[f.id] ?? 1;
  }
  return Math.round(score * 100) / 100;
}
