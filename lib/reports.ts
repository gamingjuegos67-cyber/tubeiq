import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { getChannelContext } from "./ai-context";
import { coach } from "./ai-tasks";
import { getCompetitorVideos, getCompetitors } from "./competitors";
import { forYou } from "./foryou";

// Informes programados ("Programadas"): se generan con la frecuencia que
// elijas cada vez que abres TubeIQ y les toca. Se guardan en data/reports.json.

export type ReportId = "pulso" | "radar" | "auge" | "competidores" | "vacios";
export type Freq = "off" | "diaria" | "semanal";

export const REPORTS: { id: ReportId; title: string; description: string; ai: boolean }[] = [
  { id: "pulso", title: "Pulso semanal del canal", description: "Qué avanzó, qué se estancó y las acciones a tomar, con los próximos vídeos.", ai: true },
  { id: "auge", title: "Alertas de vídeos en auge", description: "Vídeos y Shorts de tu nicho que superan la media de su canal ahora mismo.", ai: false },
  { id: "radar", title: "Radar de creadores en auge", description: "Canales pequeños de tu tema con vídeos que multiplican su media.", ai: false },
  { id: "competidores", title: "Seguimiento de competidores", description: "Lo que publicaron tus competidores esta semana y qué les está funcionando.", ai: false },
  { id: "vacios", title: "Informe de vacíos de contenido", description: "Preguntas y búsquedas de tu tema que todavía no has cubierto.", ai: false },
];

export interface ReportItem {
  title: string;
  detail: string;
  url?: string;
  /** vídeo de otro canal: solo se programa como versión original */
  video?: { title: string; channel: string; views: number; outlier: number | null; url: string; format: "largo" | "short" };
  /** idea propia lista para guardar o programar */
  idea?: { title: string; idea: string; format: "largo" | "short"; keyword?: string };
}

export interface ReportResult {
  summary?: string;
  items: ReportItem[];
  ranAt: string;
}

interface Task {
  freq: Freq;
  result?: ReportResult;
  error?: string;
}

type Store = Partial<Record<ReportId, Task>>;

const FILE = path.join(process.cwd(), "data", "reports.json");

export async function loadReports(): Promise<Store> {
  try {
    return JSON.parse(await readFile(FILE, "utf8")) as Store;
  } catch {
    return {};
  }
}

async function saveReports(s: Store) {
  await mkdir(path.dirname(FILE), { recursive: true });
  await writeFile(FILE, JSON.stringify(s, null, 2), "utf8");
}

export async function setFreq(id: ReportId, freq: Freq) {
  const s = await loadReports();
  s[id] = { ...(s[id] ?? {}), freq };
  await saveReports(s);
}

export function isDue(t: Task | undefined, now = Date.now()): boolean {
  if (!t || t.freq === "off") return false;
  if (!t.result) return true;
  const every = t.freq === "diaria" ? 86400000 : 7 * 86400000;
  return now - Date.parse(t.result.ranAt) >= every;
}

const yt = (id: string) => `https://www.youtube.com/watch?v=${id}`;
const x = (n: number | null) => (n === null ? "—" : `${n.toFixed(1).replace(".", ",")}×`);

async function build(id: ReportId, refreshToken?: string): Promise<Omit<ReportResult, "ranAt">> {
  switch (id) {
    case "pulso": {
      const ctx = await getChannelContext(refreshToken);
      if (!ctx) throw new Error("Configura tu canal (YOUTUBE_CHANNEL_ID)");
      const r = await coach(ctx);
      return {
        summary: r.summary,
        items: [
          ...r.actions.map((a) => ({ title: `[${a.priority}] ${a.title}`, detail: `${a.detail} — ${a.evidence}` })),
          ...r.nextVideos.map((v) => ({
            title: v.title,
            detail: v.why,
            idea: { title: v.title, idea: v.why, format: "largo" as const },
          })),
        ],
      };
    }
    case "auge":
    case "radar":
    case "vacios": {
      const f = await forYou({ refreshToken });
      if (!f) throw new Error("Configura tu canal (YOUTUBE_CHANNEL_ID)");
      if (id === "radar") {
        return {
          summary: `Tema: «${f.seed}». ${f.channels.length} canales en auge.`,
          items: f.channels.map((c) => ({
            title: c.channelTitle,
            detail: `${c.subs.toLocaleString("es-ES")} subs · su mejor vídeo reciente hace ${x(c.best.outlier)} su media: «${c.best.title}»`,
            url: `https://www.youtube.com/channel/${c.channelId}`,
          })),
        };
      }
      if (id === "vacios") {
        const ks = [...f.keywords].sort((a, b) => Number(b.question) - Number(a.question) || b.popularity - a.popularity);
        return {
          summary: `Búsquedas sobre «${f.seed}» sin vídeo tuyo. Las preguntas primero.`,
          items: ks.map((k) => ({
            title: k.keyword,
            detail: `${k.question ? "Pregunta · " : ""}popularidad ${k.popularity}/100`,
            idea: { title: k.keyword, idea: `Responder a «${k.keyword}», que la gente busca y aún no cubres.`, format: "largo" as const, keyword: k.keyword },
          })),
        };
      }
      const vids = [...f.outliers, ...f.shorts].filter((v) => (v.outlier ?? 0) >= 2).sort((a, b) => (b.outlier ?? 0) - (a.outlier ?? 0));
      return {
        summary: `Tema: «${f.seed}». ${vids.length} vídeos superan al menos 2× la media de su canal.`,
        items: vids.map((v) => ({
          title: v.title,
          detail: `${v.channelTitle} · ${v.views.toLocaleString("es-ES")} vistas · ${x(v.outlier)} su media`,
          url: yt(v.id),
          video: { title: v.title, channel: v.channelTitle, views: v.views, outlier: v.outlier, url: yt(v.id), format: v.durationSec <= 180 ? "short" : "largo" },
        })),
      };
    }
    case "competidores": {
      const rows = (await getCompetitors()).filter((r) => !r.own);
      if (!rows.length) return { summary: "Aún no sigues a ningún competidor. Añádelos en Competidores o desde Investigar.", items: [] };
      const week = Date.now() - 7 * 86400000;
      const vids = (await getCompetitorVideos(rows))
        .filter((v) => Date.parse(v.publishedAt) >= week && v.channelId !== process.env.YOUTUBE_CHANNEL_ID)
        .sort((a, b) => (b.outlier ?? 0) - (a.outlier ?? 0));
      return {
        summary: `${vids.length} vídeos nuevos de ${rows.length} competidores en los últimos 7 días.`,
        items: vids.map((v) => ({
          title: v.title,
          detail: `${v.channelTitle} · ${v.views.toLocaleString("es-ES")} vistas · ${x(v.outlier)} su mediana`,
          url: yt(v.id),
          video: { title: v.title, channel: v.channelTitle, views: v.views, outlier: v.outlier, url: yt(v.id), format: v.durationSec <= 180 ? "short" : "largo" },
        })),
      };
    }
  }
}

export async function runReport(id: ReportId, refreshToken?: string): Promise<Task> {
  const s = await loadReports();
  const task: Task = { freq: s[id]?.freq ?? "off", result: s[id]?.result };
  try {
    task.result = { ...(await build(id, refreshToken)), ranAt: new Date().toISOString() };
    task.error = undefined;
  } catch (e) {
    task.error = (e as Error).message || "No se pudo generar";
  }
  const fresh = await loadReports();
  fresh[id] = { ...task, freq: fresh[id]?.freq ?? task.freq };
  await saveReports(fresh);
  return fresh[id]!;
}
