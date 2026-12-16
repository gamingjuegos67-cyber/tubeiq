import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

// YouTube Reporting API: la única API oficial que da impresiones y CTR de la
// miniatura (informe "channel_reach_basic_a1"). No responde al momento como
// YouTube Analytics: hay que crear una vez un "trabajo" y YouTube deja cada
// día un CSV con los datos de un día. El primer CSV tarda uno o dos días en
// aparecer. Usa el mismo permiso yt-analytics.readonly que ya pide TubeIQ.
//
// Los CSV descargados se resumen en data/reach.json para no volver a bajarlos.

const API = "https://youtubereporting.googleapis.com/v1";
const REPORT_TYPE = "channel_reach_basic_a1";
const FILE = path.join(process.cwd(), "data", "reach.json");

export interface ReachDay {
  impressions: number;
  /** clics / impresiones, 0-1 */
  ctr: number;
}

interface ReachStore {
  jobId?: string;
  jobCreatedAt?: string;
  /** ids de informes (CSV) ya descargados */
  done: string[];
  /** videoId → fecha (YYYY-MM-DD) → impresiones y CTR de ese día */
  videos: Record<string, Record<string, ReachDay>>;
}

export interface VideoReach {
  impressions: number;
  /** CTR ponderado por impresiones, 0-1; null sin impresiones */
  ctr: number | null;
  days: number;
}

export interface ReachStatus {
  /** el trabajo existe pero YouTube aún no ha dejado ningún CSV */
  waiting: boolean;
  jobCreatedAt?: string;
  error?: string;
}

async function load(): Promise<ReachStore> {
  try {
    const s = JSON.parse(await readFile(FILE, "utf8")) as ReachStore;
    return { done: s.done ?? [], videos: s.videos ?? {}, jobId: s.jobId, jobCreatedAt: s.jobCreatedAt };
  } catch {
    return { done: [], videos: {} };
  }
}

async function save(s: ReachStore) {
  await mkdir(path.dirname(FILE), { recursive: true });
  await writeFile(FILE, JSON.stringify(s), "utf8");
}

async function api<T>(token: string, url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    cache: "no-store",
  });
  if (!res.ok) {
    const text = await res.text();
    if (res.status === 403 && /has not been used|disabled|SERVICE_DISABLED/i.test(text)) {
      throw new Error("Habilita «YouTube Reporting API» en tu proyecto de Google Cloud.");
    }
    throw new Error(`YouTube Reporting devolvió ${res.status}: ${text.slice(0, 300)}`);
  }
  return res.json() as Promise<T>;
}

/** Busca el trabajo de alcance del canal y lo crea si no existe. */
async function ensureJob(token: string, store: ReachStore): Promise<string> {
  if (store.jobId) return store.jobId;
  const list = await api<{ jobs?: { id: string; reportTypeId: string; createTime: string }[] }>(
    token,
    `${API}/jobs`
  );
  const existing = list.jobs?.find((j) => j.reportTypeId === REPORT_TYPE);
  if (existing) {
    store.jobId = existing.id;
    store.jobCreatedAt = existing.createTime;
    return existing.id;
  }
  const job = await api<{ id: string; createTime: string }>(token, `${API}/jobs`, {
    method: "POST",
    body: JSON.stringify({ reportTypeId: REPORT_TYPE, name: "TubeIQ - alcance de miniaturas" }),
  });
  store.jobId = job.id;
  store.jobCreatedAt = job.createTime;
  return job.id;
}

/** CSV sencillo de YouTube (sin comillas ni comas dentro de los campos). */
function parseCsv(text: string): Record<string, string>[] {
  const lines = text.trim().split(/\r?\n/);
  const head = (lines.shift() ?? "").split(",");
  return lines.map((l) => {
    const cells = l.split(",");
    return Object.fromEntries(head.map((h, i) => [h, cells[i] ?? ""]));
  });
}

function addRows(store: ReachStore, rows: Record<string, string>[]) {
  // El informe puede traer varias filas por vídeo y día (otras dimensiones):
  // se suman las impresiones y el CTR se pondera por impresiones.
  const acc = new Map<string, { impr: number; clicks: number }>();
  for (const r of rows) {
    const id = r.video_id;
    const date = r.date;
    if (!id || !date) continue;
    const impr = Number(r.video_thumbnail_impressions ?? 0);
    let ctr = Number(r.video_thumbnail_impressions_ctr ?? 0);
    if (ctr > 1) ctr /= 100; // por si llega en porcentaje
    const key = `${id}|${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}`;
    const a = acc.get(key) ?? { impr: 0, clicks: 0 };
    a.impr += impr;
    a.clicks += impr * ctr;
    acc.set(key, a);
  }
  for (const [key, a] of acc) {
    const [id, day] = key.split("|");
    store.videos[id] ??= {};
    store.videos[id][day] = { impressions: a.impr, ctr: a.impr ? a.clicks / a.impr : 0 };
  }
}

/**
 * Descarga los CSV nuevos (si los hay) y guarda el resumen. Se puede llamar
 * en cada revisión: solo baja lo que falta.
 */
export async function syncReach(accessToken: string): Promise<ReachStatus> {
  const store = await load();
  try {
    const jobId = await ensureJob(accessToken, store);
    let pageToken: string | undefined;
    const pending: { id: string; downloadUrl: string }[] = [];
    do {
      const url = new URL(`${API}/jobs/${jobId}/reports`);
      if (pageToken) url.searchParams.set("pageToken", pageToken);
      const page = await api<{ reports?: { id: string; downloadUrl: string }[]; nextPageToken?: string }>(
        accessToken,
        url.toString()
      );
      for (const r of page.reports ?? []) if (!store.done.includes(r.id)) pending.push(r);
      pageToken = page.nextPageToken;
    } while (pageToken);

    for (const r of pending) {
      const res = await fetch(r.downloadUrl, {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: "no-store",
      });
      if (!res.ok) continue; // se reintenta en la próxima revisión
      addRows(store, parseCsv(await res.text()));
      store.done.push(r.id);
    }
    await save(store);
    return { waiting: store.done.length === 0, jobCreatedAt: store.jobCreatedAt };
  } catch (err) {
    await save(store).catch(() => {});
    return { waiting: store.done.length === 0, jobCreatedAt: store.jobCreatedAt, error: (err as Error).message };
  }
}

/** Impresiones y CTR de un vídeo en sus primeros `days` días publicados. */
export async function getVideoReach(videoId: string, publishedAt: string, days = 3): Promise<VideoReach | null> {
  const store = await load();
  const byDay = store.videos[videoId];
  if (!byDay) return null;
  const start = publishedAt.slice(0, 10);
  const end = new Date(Date.parse(publishedAt) + days * 86400000).toISOString().slice(0, 10);
  let impressions = 0;
  let clicks = 0;
  let n = 0;
  for (const [day, d] of Object.entries(byDay)) {
    if (day < start || day > end) continue;
    impressions += d.impressions;
    clicks += d.impressions * d.ctr;
    n++;
  }
  if (!n) return null;
  return { impressions, ctr: impressions ? clicks / impressions : null, days: n };
}
