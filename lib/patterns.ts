import type { ChannelVideo, VideoKind } from "./channel-videos";
import { TITLE_FEATURES, normalizeText, titleWords } from "./title-features";

// Patrones de contenido: qué rasgos aparecen más en tus vídeos que superan
// sus vistas habituales. Todo se mide con la puntuación de atípico, así que
// los vídeos antiguos y los recientes se comparan en igualdad.

export interface VideoRef {
  id: string;
  title: string;
  thumbnail: string;
  outlier: number;
}

export interface FeaturePattern {
  id: string;
  label: string;
  advice: string;
  /** mediana de atípico con el rasgo / sin el rasgo */
  lift: number;
  /** % de tu 25 % mejor que tiene el rasgo */
  pctTop: number;
  /** % de tu 25 % peor que tiene el rasgo */
  pctBottom: number;
  count: number;
  examples: VideoRef[];
}

export interface BucketPattern {
  label: string;
  count: number;
  /** mediana de atípico del grupo */
  median: number;
}

export interface WordPattern {
  word: string;
  count: number;
  median: number;
}

export interface DuplicateTitle {
  title: string;
  videos: { id: string; publishedAt: string; views: number; outlier: number | null }[];
}

export interface PatternsResult {
  kind: VideoKind;
  /** vídeos con puntuación de atípico usados en el análisis */
  analyzed: number;
  enough: boolean;
  features: FeaturePattern[];
  duration: BucketPattern[];
  weekday: BucketPattern[];
  hour: BucketPattern[];
  bestWords: WordPattern[];
  worstWords: WordPattern[];
  duplicates: DuplicateTitle[];
}

const MIN_VIDEOS = 12;
const MIN_GROUP = 4;

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

const round = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

function ref(v: ChannelVideo): VideoRef {
  return { id: v.id, title: v.title, thumbnail: v.thumbnail, outlier: round(v.outlier ?? 0) };
}

function buckets(
  videos: ChannelVideo[],
  order: string[],
  pick: (v: ChannelVideo) => string
): BucketPattern[] {
  const groups = new Map<string, number[]>();
  for (const v of videos) {
    const key = pick(v);
    groups.set(key, [...(groups.get(key) ?? []), v.outlier!]);
  }
  return order
    .filter((label) => (groups.get(label)?.length ?? 0) > 0)
    .map((label) => ({
      label,
      count: groups.get(label)!.length,
      median: round(median(groups.get(label)!)),
    }));
}

const WEEKDAYS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
const HOURS = ["00–06 h", "06–12 h", "12–15 h", "15–18 h", "18–21 h", "21–24 h"];
const DURATIONS = ["< 8 min", "8–15 min", "15–30 min", "> 30 min"];

function hourBucket(h: number): string {
  if (h < 6) return HOURS[0];
  if (h < 12) return HOURS[1];
  if (h < 15) return HOURS[2];
  if (h < 18) return HOURS[3];
  if (h < 21) return HOURS[4];
  return HOURS[5];
}

function durationBucket(sec: number): string {
  const min = sec / 60;
  if (min < 8) return DURATIONS[0];
  if (min < 15) return DURATIONS[1];
  if (min < 30) return DURATIONS[2];
  return DURATIONS[3];
}

export function analyzePatterns(all: ChannelVideo[], kind: VideoKind): PatternsResult {
  const ofKind = all.filter((v) => v.kind === kind);
  const eligible = ofKind
    .filter((v) => v.outlier !== null)
    .sort((a, b) => b.outlier! - a.outlier!);
  const n = eligible.length;

  const empty: PatternsResult = {
    kind,
    analyzed: n,
    enough: false,
    features: [],
    duration: [],
    weekday: [],
    hour: [],
    bestWords: [],
    worstWords: [],
    duplicates: [],
  };
  if (n < MIN_VIDEOS) return empty;

  const q = Math.max(1, Math.floor(n / 4));
  const top = eligible.slice(0, q);
  const bottom = eligible.slice(n - q);
  const pct = (list: ChannelVideo[], test: (t: string) => boolean) =>
    Math.round((list.filter((v) => test(v.title)).length / list.length) * 100);

  // Rasgos del título
  const features: FeaturePattern[] = [];
  for (const f of TITLE_FEATURES) {
    const withF = eligible.filter((v) => f.test(v.title));
    const withoutF = eligible.filter((v) => !f.test(v.title));
    if (withF.length < MIN_GROUP || withoutF.length < MIN_GROUP) continue;
    const base = median(withoutF.map((v) => v.outlier!));
    features.push({
      id: f.id,
      label: f.label,
      advice: f.advice,
      lift: round(base > 0 ? median(withF.map((v) => v.outlier!)) / base : 1),
      pctTop: pct(top, f.test),
      pctBottom: pct(bottom, f.test),
      count: withF.length,
      examples: withF.slice(0, 3).map(ref),
    });
  }
  features.sort((a, b) => b.lift - a.lift);

  // Cuándo publicas (hora local de este ordenador) y cuánto duran
  const weekday = buckets(eligible, WEEKDAYS, (v) => WEEKDAYS[(new Date(v.publishedAt).getDay() + 6) % 7]);
  const hour = buckets(eligible, HOURS, (v) => hourBucket(new Date(v.publishedAt).getHours()));
  const duration = kind === "long" ? buckets(eligible, DURATIONS, (v) => durationBucket(v.durationSec)) : [];

  // Palabras del título
  const byWord = new Map<string, number[]>();
  for (const v of eligible) {
    for (const w of titleWords(v.title)) byWord.set(w, [...(byWord.get(w) ?? []), v.outlier!]);
  }
  const minCount = Math.max(MIN_GROUP, Math.round(n * 0.01));
  const words = [...byWord.entries()]
    .filter(([, list]) => list.length >= minCount)
    .map(([word, list]) => ({ word, count: list.length, median: round(median(list)) }))
    .sort((a, b) => b.median - a.median);

  // Títulos repetidos (todos los vídeos del tipo, también los recientes)
  const byTitle = new Map<string, ChannelVideo[]>();
  for (const v of ofKind) {
    const key = normalizeText(v.title).replace(/\s+/g, " ").trim();
    byTitle.set(key, [...(byTitle.get(key) ?? []), v]);
  }
  const duplicates = [...byTitle.values()]
    .filter((list) => list.length >= 2)
    .map((list) => ({
      title: list[0].title,
      videos: list
        .sort((a, b) => Date.parse(a.publishedAt) - Date.parse(b.publishedAt))
        .map((v) => ({
          id: v.id,
          publishedAt: v.publishedAt,
          views: v.views,
          outlier: v.outlier === null ? null : round(v.outlier),
        })),
    }))
    .slice(0, 20);

  return {
    kind,
    analyzed: n,
    enough: true,
    features,
    duration,
    weekday,
    hour,
    bestWords: words.slice(0, 12),
    worstWords: words.slice(Math.max(12, words.length - 6)).reverse(),
    duplicates,
  };
}
