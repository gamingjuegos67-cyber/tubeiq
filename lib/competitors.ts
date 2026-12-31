import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseDuration } from "./channel-videos";
import { yt } from "./youtube";

// Competidores sin límite, con una foto diaria de sus estadísticas guardada
// en data/competitors.json (en tu PC, fuera de git). La foto se toma al
// abrir la página de competidores, como mucho una vez al día por canal.

export interface TrackedChannel {
  id: string;
  title: string;
  thumbnail: string;
  handle?: string;
  addedAt: string;
}

export interface Snapshot {
  date: string; // YYYY-MM-DD
  subscribers: number;
  views: number;
  videoCount: number;
}

interface Store {
  channels: TrackedChannel[];
  snapshots: Record<string, Snapshot[]>;
}

export interface CompetitorRow extends TrackedChannel {
  own: boolean;
  latest: Snapshot | null;
  history: Snapshot[];
  /** crecimiento frente a la foto de hace ~7 / ~30 días (null = sin historial) */
  growth7: { views: number; subscribers: number; days: number } | null;
  growth30: { views: number; subscribers: number; days: number } | null;
}

export interface CompetitorVideo {
  id: string;
  channelId: string;
  channelTitle: string;
  title: string;
  thumbnail: string;
  publishedAt: string;
  views: number;
  durationSec: number;
  tags: string[];
  /** vistas / mediana de sus últimos vídeos del mismo tipo */
  outlier: number | null;
  /** vistas por hora desde que se publicó */
  vph: number;
}

const FILE = path.join(process.cwd(), "data", "competitors.json");
const RECENT_PER_CHANNEL = 30;
const VIDEO_CACHE_MS = 30 * 60 * 1000;

async function load(): Promise<Store> {
  try {
    return JSON.parse(await readFile(FILE, "utf8")) as Store;
  } catch {
    return { channels: [], snapshots: {} };
  }
}

async function save(store: Store): Promise<void> {
  await mkdir(path.dirname(FILE), { recursive: true });
  await writeFile(FILE, JSON.stringify(store, null, 2), "utf8");
}

const today = () => new Date().toISOString().slice(0, 10);

export interface YtChannel {
  id: string;
  snippet: { title: string; description?: string; country?: string; customUrl?: string; thumbnails?: { default?: { url: string } } };
  statistics: { subscriberCount?: string; viewCount?: string; videoCount?: string };
  contentDetails: { relatedPlaylists: { uploads: string } };
}

export async function fetchChannels(ids: string[]): Promise<YtChannel[]> {
  const out: YtChannel[] = [];
  for (let i = 0; i < ids.length; i += 50) {
    const data = await yt<{ items?: YtChannel[] }>("channels", {
      part: "snippet,statistics,contentDetails",
      id: ids.slice(i, i + 50).join(","),
    });
    out.push(...(data.items ?? []));
  }
  return out;
}

export interface ChannelCandidate {
  id: string;
  title: string;
  thumbnail: string;
  handle?: string;
  subscribers: number;
  videoCount: number;
}

/**
 * Un ID (UC…), un @handle o una URL de canal identifican un canal exacto
 * (1 unidad de cuota). Un nombre no: devuelve null y hay que buscar.
 */
async function resolveExactId(input: string): Promise<string | null> {
  const q = input.trim();
  const idMatch = /(UC[\w-]{22})/.exec(q);
  if (idMatch) return idMatch[1];
  const handleMatch = /(?:^|youtube\.com\/)@([\w.-]+)/.exec(q);
  if (handleMatch) {
    const data = await yt<{ items?: { id: string }[] }>("channels", {
      part: "id",
      forHandle: `@${handleMatch[1]}`,
    });
    return data.items?.[0]?.id ?? null;
  }
  return null;
}

/** Busca canales por nombre (100 unidades de cuota) para elegir el correcto. */
export async function searchChannels(q: string): Promise<ChannelCandidate[]> {
  const search = await yt<{ items: { id: { channelId?: string } }[] }>("search", {
    part: "snippet",
    q,
    type: "channel",
    maxResults: "6",
  });
  const ids = search.items.map((i) => i.id.channelId).filter(Boolean) as string[];
  if (ids.length === 0) return [];
  const channels = await fetchChannels(ids);
  return ids
    .map((id) => channels.find((c) => c.id === id))
    .filter((c): c is YtChannel => Boolean(c))
    .map((c) => ({
      id: c.id,
      title: c.snippet.title,
      thumbnail: c.snippet.thumbnails?.default?.url ?? "",
      handle: c.snippet.customUrl,
      subscribers: Number(c.statistics.subscriberCount ?? 0),
      videoCount: Number(c.statistics.videoCount ?? 0),
    }));
}

/**
 * Añade un canal exacto (ID, @handle o URL). Para un nombre devuelve
 * { candidates } y no añade nada.
 */
export async function addCompetitor(
  input: string
): Promise<{ channel: TrackedChannel | null; candidates?: ChannelCandidate[] }> {
  const id = await resolveExactId(input);
  if (!id) {
    if (/^@|youtube\.com\//.test(input.trim())) return { channel: null };
    return { channel: null, candidates: await searchChannels(input.trim()) };
  }
  return { channel: await addById(id) };
}

async function addById(id: string): Promise<TrackedChannel | null> {
  const store = await load();
  const existing = store.channels.find((c) => c.id === id);
  if (existing) return existing;
  const [ch] = await fetchChannels([id]);
  if (!ch) return null;
  const tracked: TrackedChannel = {
    id,
    title: ch.snippet.title,
    thumbnail: ch.snippet.thumbnails?.default?.url ?? "",
    handle: ch.snippet.customUrl,
    addedAt: new Date().toISOString(),
  };
  store.channels.push(tracked);
  await save(store);
  videoCache = null;
  return tracked;
}

export async function removeCompetitor(id: string): Promise<void> {
  const store = await load();
  store.channels = store.channels.filter((c) => c.id !== id);
  await save(store); // el historial se conserva por si lo vuelves a añadir
  videoCache = null;
}

function growthSince(history: Snapshot[], days: number): CompetitorRow["growth7"] {
  if (history.length < 2) return null;
  const last = history[history.length - 1];
  const target = Date.parse(last.date) - days * 86400000;
  // la foto más antigua que esté dentro del periodo (o la más cercana a él)
  const base =
    [...history].reverse().find((s) => Date.parse(s.date) <= target) ??
    history[0];
  const span = Math.round((Date.parse(last.date) - Date.parse(base.date)) / 86400000);
  if (span < 1) return null;
  return {
    views: last.views - base.views,
    subscribers: last.subscribers - base.subscribers,
    days: span,
  };
}

/**
 * Lista de canales seguidos (más el tuyo) con la foto de hoy tomada si
 * aún no existe.
 */
export async function getCompetitors(): Promise<CompetitorRow[]> {
  const store = await load();
  const ownId = process.env.YOUTUBE_CHANNEL_ID;
  const ids = [...new Set([...(ownId ? [ownId] : []), ...store.channels.map((c) => c.id)])];
  if (ids.length === 0) return [];

  const channels = await fetchChannels(ids);
  const date = today();
  let changed = false;
  for (const ch of channels) {
    const list = (store.snapshots[ch.id] ??= []);
    const snap: Snapshot = {
      date,
      subscribers: Number(ch.statistics.subscriberCount ?? 0),
      views: Number(ch.statistics.viewCount ?? 0),
      videoCount: Number(ch.statistics.videoCount ?? 0),
    };
    if (list.at(-1)?.date === date) list[list.length - 1] = snap;
    else list.push(snap);
    changed = true;
    // refresca título y foto por si el canal los cambió
    const tracked = store.channels.find((c) => c.id === ch.id);
    if (tracked) {
      tracked.title = ch.snippet.title;
      tracked.thumbnail = ch.snippet.thumbnails?.default?.url ?? tracked.thumbnail;
    }
  }
  if (changed) await save(store);

  return channels.map((ch) => {
    const history = store.snapshots[ch.id] ?? [];
    const tracked = store.channels.find((c) => c.id === ch.id);
    return {
      id: ch.id,
      title: ch.snippet.title,
      thumbnail: ch.snippet.thumbnails?.default?.url ?? "",
      handle: ch.snippet.customUrl,
      addedAt: tracked?.addedAt ?? history[0]?.date ?? date,
      own: ch.id === ownId,
      latest: history.at(-1) ?? null,
      history,
      growth7: growthSince(history, 7),
      growth30: growthSince(history, 30),
    };
  });
}

let videoCache: { at: number; key: string; videos: CompetitorVideo[] } | null = null;

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Últimos vídeos de un canal (2 unidades de cuota), con atípico y vistas por hora. */
export async function getRecentVideos(ch: YtChannel): Promise<CompetitorVideo[]> {
  const uploads = await yt<{ items?: { contentDetails: { videoId: string } }[] }>(
    "playlistItems",
    {
      part: "contentDetails",
      playlistId: ch.contentDetails.relatedPlaylists.uploads,
      maxResults: String(RECENT_PER_CHANNEL),
    }
  );
  const ids = (uploads.items ?? []).map((i) => i.contentDetails.videoId);
  if (ids.length === 0) return [];
  const data = await yt<{
    items: {
      id: string;
      snippet: {
        title: string;
        publishedAt: string;
        tags?: string[];
        thumbnails?: { medium?: { url: string } };
      };
      statistics: { viewCount?: string };
      contentDetails: { duration: string };
    }[];
  }>("videos", { part: "snippet,statistics,contentDetails", id: ids.join(",") });

  const videos = data.items.map((v) => {
    const hours = Math.max(1, (Date.now() - Date.parse(v.snippet.publishedAt)) / 3600000);
    const views = Number(v.statistics.viewCount ?? 0);
    return {
      id: v.id,
      channelId: ch.id,
      channelTitle: ch.snippet.title,
      title: v.snippet.title,
      thumbnail: v.snippet.thumbnails?.medium?.url ?? "",
      publishedAt: v.snippet.publishedAt,
      views,
      durationSec: parseDuration(v.contentDetails.duration),
      tags: v.snippet.tags ?? [],
      outlier: null as number | null,
      vph: Math.round((views / hours) * 10) / 10,
    };
  });
  // atípico frente a los otros vídeos recientes del mismo tipo del canal
  for (const isShort of [true, false]) {
    const group = videos.filter((v) => (v.durationSec <= 180) === isShort);
    for (const v of group) {
      const others = group.filter((o) => o.id !== v.id).map((o) => o.views);
      const base = median(others);
      v.outlier = others.length >= 3 && base > 0 ? Math.round((v.views / base) * 10) / 10 : null;
    }
  }
  return videos;
}

/** Últimos vídeos de cada canal seguido. */
export async function getCompetitorVideos(rows: CompetitorRow[]): Promise<CompetitorVideo[]> {
  const key = rows.map((r) => r.id).sort().join(",");
  if (videoCache && videoCache.key === key && Date.now() - videoCache.at < VIDEO_CACHE_MS) {
    return videoCache.videos;
  }
  const channels = await fetchChannels(rows.map((r) => r.id));
  const videos = (await Promise.all(channels.map(getRecentVideos))).flat();
  videoCache = { at: Date.now(), key, videos };
  return videos;
}

export async function trackedIds(): Promise<string[]> {
  return (await load()).channels.map((c) => c.id);
}
