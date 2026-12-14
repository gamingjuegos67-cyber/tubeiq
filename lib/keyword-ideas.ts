import { normalizeText } from "./title-features";

// Ideas de keywords a partir del autocompletado de YouTube: lo que la gente
// empieza a escribir en el buscador. No gasta cuota de la API. Es un
// servicio no oficial de Google: puede cambiar o limitar peticiones.

const SUGGEST_URL = "https://suggestqueries.google.com/complete/search";
const CACHE_MS = 6 * 60 * 60 * 1000;
const CONCURRENCY = 8;

const cache = new Map<string, { at: number; list: string[] }>();

export async function suggest(q: string, lang = "es"): Promise<string[]> {
  const key = `${lang}:${q}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.list;

  const url = new URL(SUGGEST_URL);
  url.searchParams.set("client", "firefox");
  url.searchParams.set("ds", "yt");
  url.searchParams.set("hl", lang);
  url.searchParams.set("q", q);
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Autocompletado devolvió ${res.status}`);
  const json = (await res.json()) as [string, string[]];
  const list = Array.isArray(json[1]) ? json[1] : [];
  cache.set(key, { at: Date.now(), list });
  return list;
}

export interface KeywordIdea {
  keyword: string;
  /** 0-100: cuántas veces y cuán arriba aparece en el autocompletado */
  popularity: number;
  question: boolean;
  /** vistas que ya te trae esta búsqueda (último año), si hay sesión de Google */
  yourViews: number | null;
  /** tienes al menos un vídeo cuyo título contiene todas sus palabras */
  covered: boolean;
}

const PREFIXES = ["como", "que es", "por que", "cual es el mejor", "mejor", "mejores"];
const SUFFIXES = ["gratis", "tutorial", "para principiantes", "2026", "en español", "vs", "paso a paso", "para"];
const LETTERS = "abcdefghijklmnopqrstuvwxyz".split("");
const QUESTION = /^(como|que|por que|porque|cual|cuales|cuando|donde|cuanto|quien|se puede|es)\b/;

async function pool<T, R>(items: T[], fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, items.length) }, async () => {
      while (i < items.length) {
        const idx = i++;
        out[idx] = await fn(items[idx]);
      }
    })
  );
  return out;
}

const significant = (s: string) =>
  normalizeText(s)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 3);

/**
 * Expande una semilla con ~40 consultas al autocompletado (semilla sola,
 * + cada letra, prefijos de pregunta y sufijos típicos) y puntúa cada idea.
 */
export async function keywordIdeas(
  seed: string,
  opts: { searchTerms?: Map<string, number>; ownTitles?: string[]; lang?: string } = {}
): Promise<KeywordIdea[]> {
  const s = seed.trim().toLowerCase();
  const queries: { q: string; weight: number }[] = [
    { q: s, weight: 3 },
    ...PREFIXES.map((p) => ({ q: `${p} ${s}`, weight: 1.5 })),
    ...SUFFIXES.map((x) => ({ q: `${s} ${x}`, weight: 1.5 })),
    ...LETTERS.map((l) => ({ q: `${s} ${l}`, weight: 1 })),
  ];

  const results = await pool(queries, async ({ q, weight }) => {
    try {
      return { weight, list: await suggest(q, opts.lang) };
    } catch {
      return { weight, list: [] as string[] };
    }
  });

  const score = new Map<string, number>();
  for (const { weight, list } of results) {
    list.forEach((kw, pos) => {
      const k = kw.trim().toLowerCase();
      score.set(k, (score.get(k) ?? 0) + weight * (1 - pos / (list.length + 1)));
    });
  }
  const max = Math.max(1, ...score.values());
  const ownWords = (opts.ownTitles ?? []).map((t) => new Set(significant(t)));

  return [...score.entries()]
    .map(([keyword, raw]) => {
      const words = significant(keyword);
      const norm = normalizeText(keyword);
      return {
        keyword,
        popularity: Math.max(1, Math.round((Math.sqrt(raw) / Math.sqrt(max)) * 100)),
        question: QUESTION.test(norm),
        yourViews: opts.searchTerms ? (opts.searchTerms.get(norm) ?? 0) : null,
        covered: words.length > 0 && ownWords.some((set) => words.every((w) => set.has(w))),
      };
    })
    .sort((a, b) => b.popularity - a.popularity)
    .slice(0, 150);
}
