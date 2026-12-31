import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { generateJSON, aiConfigured, type Schema } from "./ai";
import { getChannelContext } from "./ai-context";
import { SYSTEM, obj, str, withContext } from "./ai-tasks";
import { getChannelVideos, type ChannelVideo, type VideoKind } from "./channel-videos";
import { getAccessToken } from "./google-auth";
import { yt } from "./youtube";
import {
  getEarlyStats,
  getRetention,
  getSearchTerms,
  getTrafficSources,
  type EarlyStats,
  type RetentionPoint,
  type SearchTerm,
  type TrafficSource,
} from "./youtube-analytics";
import { getVideoReach, syncReach, type ReachStatus, type VideoReach } from "./youtube-reporting";

// Revisión de 48-72 h: cada vídeo nuevo se compara con cómo arrancaron tus
// últimos vídeos del mismo tipo (vistas, % visto, retención a los 30 s y CTR
// de la miniatura) y la IA propone título, miniatura, descripción y
// etiquetas. Nada se cambia en YouTube hasta que pulsas «Aplicar».
// Las revisiones se guardan en data/reviews.json.

const FILE = path.join(process.cwd(), "data", "reviews.json");
const MIN_HOURS = 48;
/** margen por si un día no abres TubeIQ: hasta 4 días sigue entrando */
const MAX_HOURS = 96;
const NEIGHBOURS = 10;
const MATURE_DAYS = 7;

export interface Current {
  title: string;
  description: string;
  tags: string[];
}

export interface ReviewMetrics {
  hoursLive: number;
  /** vistas públicas ahora mismo */
  views: number;
  /** YouTube Analytics desde la publicación (llega con 1-2 días de retraso) */
  early: EarlyStats | null;
  /** fracción de espectadores que siguen a los 30 s (solo vídeos largos) */
  retention30s: number | null;
  reach: VideoReach | null;
  traffic: TrafficSource[];
  searchTerms: SearchTerm[];
}

export interface Benchmark {
  /** cuántos vídeos anteriores forman la referencia */
  videos: number;
  /** días que se comparan (los mismos que lleva publicado el vídeo nuevo) */
  days: number;
  views: number | null;
  averageViewPercentage: number | null;
  ctr: number | null;
}

export interface Finding {
  area: "empaque" | "gancho" | "seo" | "rendimiento";
  level: "alerta" | "bien" | "info";
  text: string;
}

export interface Suggestion {
  verdict: string;
  changePackaging: boolean;
  titles: { title: string; why: string }[];
  thumbnail: { text: string; visual: string };
  description: string;
  tags: string[];
  nextVideoLesson: string;
}

export interface Review {
  videoId: string;
  title: string;
  thumbnail: string;
  kind: VideoKind;
  publishedAt: string;
  reviewedAt: string;
  current: Current;
  metrics: ReviewMetrics;
  benchmark: Benchmark;
  findings: Finding[];
  suggestion: Suggestion | null;
  aiError?: string;
  /** cambios aplicados desde la revisión, con los valores previos para deshacer */
  applied?: { at: string; fields: string[]; before: Current }[];
}

interface Store {
  reviews: Record<string, Review>;
  /** videoId → días → métricas de arranque (no cambian, se guardan) */
  baselines: Record<string, Record<string, EarlyStats>>;
}

async function load(): Promise<Store> {
  try {
    const s = JSON.parse(await readFile(FILE, "utf8")) as Store;
    return { reviews: s.reviews ?? {}, baselines: s.baselines ?? {} };
  } catch {
    return { reviews: {}, baselines: {} };
  }
}

async function save(s: Store) {
  await mkdir(path.dirname(FILE), { recursive: true });
  await writeFile(FILE, JSON.stringify(s, null, 2), "utf8");
}

const hoursSince = (iso: string) => (Date.now() - Date.parse(iso)) / 3600000;

function median(values: number[]): number | null {
  const v = values.filter((x) => Number.isFinite(x) && x > 0).sort((a, b) => a - b);
  if (!v.length) return null;
  const mid = v.length >> 1;
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
}

const pct = (n: number) => `${(n * 100).toFixed(1).replace(".", ",")} %`;
const fmt = (n: number) => new Intl.NumberFormat("es-ES").format(Math.round(n));

/** Vídeos que hoy están en su ventana de 48-72 h (con margen hasta 96 h). */
export function dueVideos(videos: ChannelVideo[]): ChannelVideo[] {
  return videos.filter((v) => {
    const h = hoursSince(v.publishedAt);
    return h >= MIN_HOURS && h <= MAX_HOURS;
  });
}

async function currentSnippet(id: string): Promise<Current> {
  const data = await yt<{ items: { snippet: { title: string; description: string; tags?: string[] } }[] }>(
    "videos",
    { part: "snippet", id }
  );
  const s = data.items[0]?.snippet;
  if (!s) throw new Error("Vídeo no encontrado");
  return { title: s.title, description: s.description, tags: s.tags ?? [] };
}

async function benchmarkFor(
  token: string,
  store: Store,
  video: ChannelVideo,
  all: ChannelVideo[],
  days: number
): Promise<Benchmark> {
  const neighbours = all
    .filter(
      (v) =>
        v.kind === video.kind &&
        v.id !== video.id &&
        Date.now() - Date.parse(v.publishedAt) >= MATURE_DAYS * 86400000
    )
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
    .slice(0, NEIGHBOURS);

  const stats: EarlyStats[] = [];
  const ctrs: number[] = [];
  for (const n of neighbours) {
    const key = String(days);
    let s: EarlyStats | undefined = store.baselines[n.id]?.[key];
    if (!s) {
      s = await getEarlyStats(token, n.id, n.publishedAt, days).catch(() => undefined);
      if (s) {
        store.baselines[n.id] ??= {};
        store.baselines[n.id][key] = s;
      }
    }
    if (s) stats.push(s);
    const r = await getVideoReach(n.id, n.publishedAt, days);
    if (r?.ctr) ctrs.push(r.ctr);
  }
  return {
    videos: neighbours.length,
    days,
    views: median(stats.map((s) => s.views)),
    averageViewPercentage: median(stats.map((s) => s.averageViewPercentage)),
    ctr: median(ctrs),
  };
}

function diagnose(kind: VideoKind, m: ReviewMetrics, b: Benchmark, reach: ReachStatus): Finding[] {
  const f: Finding[] = [];

  if (b.views) {
    const ratio = m.views / b.views;
    if (ratio >= 1.3) {
      f.push({ area: "rendimiento", level: "bien", text: `Lleva ${fmt(m.views)} vistas, ${ratio.toFixed(1).replace(".", ",")}× lo que suelen hacer tus vídeos en ${b.days} días (${fmt(b.views)}). No conviene tocar el título ni la miniatura.` });
    } else if (ratio < 0.7) {
      f.push({ area: "rendimiento", level: "alerta", text: `Lleva ${fmt(m.views)} vistas frente a las ${fmt(b.views)} que suelen hacer tus vídeos en ${b.days} días.` });
    } else {
      f.push({ area: "rendimiento", level: "info", text: `Lleva ${fmt(m.views)} vistas, en tu rango normal (${fmt(b.views)} en ${b.days} días).` });
    }
  }

  if (m.reach?.ctr != null) {
    const base = b.ctr;
    if (base && m.reach.ctr < base * 0.8) {
      f.push({ area: "empaque", level: "alerta", text: `CTR de la miniatura ${pct(m.reach.ctr)} con ${fmt(m.reach.impressions)} impresiones; tu normal es ${pct(base)}. El título y la miniatura no están convenciendo.` });
    } else if (base && m.reach.ctr >= base * 1.1) {
      f.push({ area: "empaque", level: "bien", text: `CTR de la miniatura ${pct(m.reach.ctr)}, por encima de tu normal (${pct(base)}).` });
    } else {
      f.push({ area: "empaque", level: "info", text: `CTR de la miniatura ${pct(m.reach.ctr)} con ${fmt(m.reach.impressions)} impresiones${base ? ` (tu normal: ${pct(base)})` : ""}.` });
    }
  } else {
    f.push({
      area: "empaque",
      level: "info",
      text: reach.error
        ? `No se pudo leer el CTR: ${reach.error}`
        : reach.waiting
          ? "El CTR aún no está: YouTube tarda uno o dos días en dejar el primer informe de impresiones."
          : "YouTube todavía no ha publicado el CTR de este vídeo (llega con uno o dos días de retraso).",
    });
  }

  if (m.early && m.early.views > 0) {
    const avp = m.early.averageViewPercentage;
    if (b.averageViewPercentage && avp < b.averageViewPercentage * 0.85) {
      f.push({ area: "gancho", level: "alerta", text: `La gente ve de media el ${avp.toFixed(0)} % del vídeo; en tus vídeos anteriores, el ${b.averageViewPercentage.toFixed(0)} %.` });
    } else if (b.averageViewPercentage && avp >= b.averageViewPercentage * 1.1) {
      f.push({ area: "gancho", level: "bien", text: `Se ve de media el ${avp.toFixed(0)} % del vídeo, mejor que tu normal (${b.averageViewPercentage.toFixed(0)} %).` });
    }
  } else {
    f.push({ area: "gancho", level: "info", text: "YouTube Analytics aún no tiene datos de retención de este vídeo." });
  }

  if (kind === "long" && m.retention30s != null && m.retention30s < 0.6) {
    f.push({ area: "gancho", level: "alerta", text: `A los 30 segundos solo sigue el ${(m.retention30s * 100).toFixed(0)} % de la gente: el gancho no retiene.` });
  }

  const total = m.traffic.reduce((n, t) => n + t.views, 0);
  const search = m.traffic.find((t) => t.source === "YT_SEARCH")?.views ?? 0;
  if (kind === "long" && total >= 20) {
    const share = search / total;
    if (share < 0.1) {
      f.push({ area: "seo", level: "info", text: `Solo el ${(share * 100).toFixed(0)} % de las vistas llega desde la búsqueda: el título y la descripción pueden apuntar mejor a lo que la gente busca.` });
    } else {
      f.push({ area: "seo", level: "bien", text: `El ${(share * 100).toFixed(0)} % de las vistas llega desde la búsqueda de YouTube.` });
    }
  }
  return f;
}

async function suggest(
  refreshToken: string,
  video: ChannelVideo,
  current: Current,
  m: ReviewMetrics,
  findings: Finding[]
): Promise<Suggestion> {
  const ctx = await getChannelContext(refreshToken);
  const lines = [
    `Vídeo: "${current.title}" (${video.kind === "short" ? "Short" : "vídeo largo"}, publicado hace ${Math.round(m.hoursLive)} horas).`,
    `Etiquetas actuales: ${current.tags.join(", ") || "(ninguna)"}`,
    `Descripción actual:\n"""\n${current.description.slice(0, 2500)}\n"""`,
    "Diagnóstico con datos reales:",
    ...findings.map((f) => `- [${f.area} · ${f.level}] ${f.text}`),
  ];
  if (m.searchTerms.length) {
    lines.push(`Búsquedas que ya traen vistas a este vídeo: ${m.searchTerms.map((t) => `"${t.term}" (${t.views})`).join(", ")}`);
  }
  if (m.traffic.length) {
    lines.push(`Fuentes de tráfico: ${m.traffic.map((t) => `${t.label} ${t.views}`).join(", ")}`);
  }
  const task = `${lines.join("\n")}

Revisa este vídeo a las 48-72 horas de publicarlo y propone mejoras concretas:
1. verdict: 1-2 frases con lo que está pasando y qué tocar primero.
2. changePackaging: false si el vídeo va por encima de lo normal (en ese caso no se toca lo que funciona); true si conviene cambiar título y miniatura.
3. titles: 3 títulos alternativos (máximo 70 caracteres, que cumplan lo que promete el vídeo, siguiendo los patrones que funcionan en el canal y usando las búsquedas reales si las hay), cada uno con el porqué.
4. thumbnail: concepto de miniatura que acompañe al primer título sin repetirlo: texto de 2 a 4 palabras y descripción visual (expresión, objeto, contraste, fondo limpio).
5. description: descripción optimizada. Las 2 primeras líneas con la búsqueda principal y la promesa. Conserva TAL CUAL todos los enlaces que hay en la descripción actual (son enlaces de afiliado) y los capítulos con tiempos si existen. No inventes enlaces. Máximo 1500 caracteres.
6. tags: 12-15 etiquetas, de la más específica a la más general, sin #.
7. nextVideoLesson: lo que este vídeo enseña para el siguiente (sobre todo del gancho, que ya no se puede cambiar en un vídeo publicado).`;

  const schema: Schema = obj(
    {
      verdict: str(),
      changePackaging: { type: "BOOLEAN" },
      titles: { type: "ARRAY", items: obj({ title: str(), why: str() }, ["title", "why"]) },
      thumbnail: obj({ text: str(), visual: str() }, ["text", "visual"]),
      description: str(),
      tags: { type: "ARRAY", items: str() },
      nextVideoLesson: str(),
    },
    ["verdict", "changePackaging", "titles", "thumbnail", "description", "tags", "nextVideoLesson"]
  );
  const prompt = ctx ? withContext(ctx, task) : task;
  const { data } = await generateJSON<Suggestion>({ system: SYSTEM, prompt, schema, quality: "best" });
  return data;
}

async function reviewOne(
  refreshToken: string,
  token: string,
  store: Store,
  video: ChannelVideo,
  all: ChannelVideo[],
  reach: ReachStatus
): Promise<Review> {
  const hoursLive = hoursSince(video.publishedAt);
  const days = Math.min(4, Math.max(2, Math.ceil(hoursLive / 24)));
  const [current, early, retention, traffic, terms, videoReach] = await Promise.all([
    currentSnippet(video.id),
    getEarlyStats(token, video.id, video.publishedAt, days).catch(() => null),
    video.kind === "long" ? getRetention(token, video.id, video.publishedAt).catch((): RetentionPoint[] => []) : Promise.resolve<RetentionPoint[]>([]),
    getTrafficSources(token, { videoId: video.id, publishedAt: video.publishedAt }).catch((): TrafficSource[] => []),
    getSearchTerms(refreshToken, { videoId: video.id, days: 7, limit: 10 }).catch((): SearchTerm[] => []),
    getVideoReach(video.id, video.publishedAt, days),
  ]);

  let retention30s: number | null = null;
  if (retention.length && video.durationSec > 60) {
    const target = 30 / video.durationSec;
    const near = retention.reduce((a, b) => (Math.abs(b.ratio - target) < Math.abs(a.ratio - target) ? b : a));
    retention30s = near.watch;
  }

  const metrics: ReviewMetrics = {
    hoursLive,
    views: video.views,
    early,
    retention30s,
    reach: videoReach,
    traffic: traffic.slice(0, 6),
    searchTerms: terms.slice(0, 8),
  };
  const benchmark = await benchmarkFor(token, store, video, all, days);
  const findings = diagnose(video.kind, metrics, benchmark, reach);

  let suggestion: Suggestion | null = null;
  let aiError: string | undefined;
  if (aiConfigured()) {
    try {
      suggestion = await suggest(refreshToken, video, current, metrics, findings);
    } catch (err) {
      aiError = (err as Error).message;
    }
  } else {
    aiError = "Elige Claude en el menú o añade GEMINI_API_KEY en .env.local para recibir títulos, miniatura y descripción sugeridos.";
  }

  return {
    videoId: video.id,
    title: video.title,
    thumbnail: video.thumbnail,
    kind: video.kind,
    publishedAt: video.publishedAt,
    reviewedAt: new Date().toISOString(),
    current,
    metrics,
    benchmark,
    findings,
    suggestion,
    aiError,
    applied: store.reviews[video.id]?.applied,
  };
}

export interface ReviewList {
  reviews: Review[];
  due: number;
  reach: ReachStatus;
}

/**
 * Revisa los vídeos que están en su ventana de 48-72 h y aún no tienen
 * revisión (o el que se pida con `force`). Devuelve las últimas revisiones.
 */
export async function runReviews(refreshToken: string, opts: { force?: string } = {}): Promise<ReviewList> {
  const all = (await getChannelVideos()) ?? [];
  const token = await getAccessToken(refreshToken);
  const store = await load();
  const reach = await syncReach(token);

  const due = dueVideos(all);
  const todo = due.filter((v) => !store.reviews[v.id] || v.id === opts.force);
  if (opts.force && !todo.some((v) => v.id === opts.force)) {
    const v = all.find((x) => x.id === opts.force);
    if (v) todo.push(v);
  }

  for (const v of todo) {
    store.reviews[v.id] = await reviewOne(refreshToken, token, store, v, all, reach);
    await save(store);
  }
  await save(store);

  const reviews = Object.values(store.reviews)
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
    .slice(0, 20);
  return { reviews, due: due.length, reach };
}

/** Registra un cambio aplicado desde la revisión (para el historial y deshacer). */
export async function recordApplied(videoId: string, fields: string[], before: Current) {
  const store = await load();
  const r = store.reviews[videoId];
  if (!r) return;
  r.applied = [...(r.applied ?? []), { at: new Date().toISOString(), fields, before }];
  await save(store);
}
