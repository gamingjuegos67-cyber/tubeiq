import { getChannelVideos, type ChannelVideo } from "./channel-videos";
import { keywordIdeas, type KeywordIdea } from "./keyword-ideas";
import { researchNiche, type NicheVideo } from "./niche";
import { STOP, words } from "./title-lint";
import { normalizeText } from "./title-features";
import { getSearchTerms, type SearchTerm } from "./youtube-analytics";

// "Para ti": investigación hecha a partir de tu canal, sin escribir nada.
// Las semillas salen de las búsquedas que ya te traen vistas o, sin
// Analytics, de las palabras que se repiten en tus vídeos que mejor van.
// Coste: 2 búsquedas de YouTube (≈ 200 unidades), en caché 6 horas.

export interface RisingChannel {
  channelId: string;
  channelTitle: string;
  subs: number;
  avgViews: number;
  best: { id: string; title: string; outlier: number; views: number };
  hits: number;
}

export interface ForYouResult {
  seeds: string[];
  seed: string;
  keywords: KeywordIdea[];
  outliers: NicheVideo[];
  shorts: NicheVideo[];
  searchTerms: SearchTerm[];
  channels: RisingChannel[];
  withAnalytics: boolean;
}

const EXTRA_STOP = new Set(["video", "videos", "tutorial", "2024", "2025", "2026", "parte", "nuevo", "nueva", "shorts"]);

/** Frases de 1-2 palabras que más se repiten en tus mejores vídeos. */
function seedsFromTitles(videos: ChannelVideo[]): string[] {
  const top = [...videos]
    .filter((v) => v.outlier !== null)
    .sort((a, b) => (b.outlier ?? 0) - (a.outlier ?? 0))
    .slice(0, 40);
  const bi = new Map<string, number>();
  const uni = new Map<string, number>();
  for (const v of top) {
    const w = words(v.title).filter((x) => x.length > 2 && !STOP.has(x) && !EXTRA_STOP.has(x));
    new Set(w).forEach((x) => uni.set(x, (uni.get(x) ?? 0) + 1));
    for (let i = 0; i < w.length - 1; i++) {
      const k = `${w[i]} ${w[i + 1]}`;
      bi.set(k, (bi.get(k) ?? 0) + 1);
    }
  }
  const seeds = [...bi.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).map(([k]) => k);
  for (const [k] of [...uni.entries()].sort((a, b) => b[1] - a[1])) {
    if (seeds.length >= 6) break;
    if (!seeds.some((s) => s.includes(k))) seeds.push(k);
  }
  return seeds.slice(0, 6);
}

function risingChannels(videos: NicheVideo[]): RisingChannel[] {
  const map = new Map<string, RisingChannel>();
  for (const v of videos) {
    if ((v.outlier ?? 0) < 2 || v.channelSubs > 500_000) continue;
    const c = map.get(v.channelId);
    if (!c) {
      map.set(v.channelId, {
        channelId: v.channelId,
        channelTitle: v.channelTitle,
        subs: v.channelSubs,
        avgViews: v.channelAvgViews,
        best: { id: v.id, title: v.title, outlier: v.outlier ?? 0, views: v.views },
        hits: 1,
      });
    } else {
      c.hits++;
      if ((v.outlier ?? 0) > c.best.outlier) c.best = { id: v.id, title: v.title, outlier: v.outlier ?? 0, views: v.views };
    }
  }
  return [...map.values()].sort((a, b) => b.best.outlier - a.best.outlier).slice(0, 8);
}

export async function forYou(opts: { seed?: string; refreshToken?: string }): Promise<ForYouResult | null> {
  const videos = await getChannelVideos();
  if (!videos?.length) return null;

  const searchTerms = opts.refreshToken
    ? await getSearchTerms(opts.refreshToken, { days: 90 }).catch(() => [] as SearchTerm[])
    : [];

  const fromTerms = [...new Set(searchTerms.map((t) => t.term.trim().toLowerCase()))].slice(0, 4);
  const seeds = [...new Set([...fromTerms, ...seedsFromTitles(videos)])].slice(0, 8);
  const seed = opts.seed?.trim().toLowerCase() || seeds[0];
  if (!seed) return null;

  const termMap = new Map(searchTerms.map((t) => [normalizeText(t.term), t.views]));
  const [ideas, outl, shorts] = await Promise.all([
    keywordIdeas(seed, { ownTitles: videos.map((v) => v.title), searchTerms: termMap }).catch(() => []),
    researchNiche(seed, "outliers").catch(() => null),
    researchNiche(seed, "shorts").catch(() => null),
  ]);

  // fuera tus propios vídeos; primero los que superan la media de su canal
  const ownId = process.env.YOUTUBE_CHANNEL_ID;
  const pick = (list: NicheVideo[]) => {
    const others = list.filter((v) => v.channelId !== ownId).sort((a, b) => (b.outlier ?? 0) - (a.outlier ?? 0));
    const strong = others.filter((v) => (v.outlier ?? 0) >= 1);
    return (strong.length >= 4 ? strong : others).slice(0, 12);
  };
  const outliers = pick((outl?.videos ?? []).filter((v) => v.durationSec > 60));
  const shortList = pick((shorts?.videos ?? []).filter((v) => v.durationSec <= 180));

  return {
    seeds: seeds.includes(seed) ? seeds : [seed, ...seeds],
    seed,
    keywords: ideas
      .filter((i) => !i.covered && i.keyword !== seed)
      .sort((a, b) => b.popularity - a.popularity)
      .slice(0, 20),
    outliers,
    shorts: shortList,
    searchTerms: searchTerms.slice(0, 15),
    channels: risingChannels([...(outl?.videos ?? []), ...(shorts?.videos ?? [])].filter((v) => v.channelId !== ownId)),
    withAnalytics: searchTerms.length > 0,
  };
}
