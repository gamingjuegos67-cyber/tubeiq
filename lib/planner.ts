import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { getChannelVideos, type ChannelVideo } from "./channel-videos";

// Planificador de contenido: ideas guardadas, vídeos en preparación y
// vídeos programados. Se guarda en data/planner.json (local, fuera de git).

export type PlanStatus = "idea" | "guion" | "grabado" | "programado";
export type PlanFormat = "largo" | "short";

export interface PlanItem {
  id: string;
  title: string;
  idea: string;
  format: PlanFormat;
  status: PlanStatus;
  /** fecha y hora de publicación prevista (ISO); sin fecha = idea guardada */
  date: string | null;
  keyword?: string;
  thumb?: string;
  notes?: string;
  /** de dónde salió: inspiración, no algo que copiar */
  source?: { type: "video" | "keyword" | "idea" | "pack" | "report" | "course"; label: string; url?: string };
  createdAt: string;
}

export interface Slot {
  /** días de la semana (0 = domingo) que mejor te funcionan, en orden */
  days: number[];
  hour: number;
  minute: number;
  /** de dónde sale: "tus datos" o "por defecto" */
  basis: string;
}

const FILE = path.join(process.cwd(), "data", "planner.json");

async function load(): Promise<PlanItem[]> {
  try {
    return (JSON.parse(await readFile(FILE, "utf8")) as { items: PlanItem[] }).items ?? [];
  } catch {
    return [];
  }
}

async function save(items: PlanItem[]): Promise<void> {
  await mkdir(path.dirname(FILE), { recursive: true });
  await writeFile(FILE, JSON.stringify({ items }, null, 2), "utf8");
}

export const getPlan = load;

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Mejores días y hora para publicar según tus vídeos (hora local). */
export function bestSlot(videos: ChannelVideo[] | null, format: PlanFormat): Slot {
  const kind = format === "short" ? "short" : "long";
  const own = (videos ?? []).filter((v) => v.kind === kind && v.outlier !== null);
  if (own.length < 10) return { days: [2, 4, 6], hour: format === "short" ? 12 : 18, minute: 0, basis: "por defecto (aún hay pocos datos)" };

  const byDay = new Map<number, number[]>();
  const byHour = new Map<number, number[]>();
  for (const v of own) {
    const d = new Date(v.publishedAt);
    byDay.set(d.getDay(), [...(byDay.get(d.getDay()) ?? []), v.outlier!]);
    byHour.set(d.getHours(), [...(byHour.get(d.getHours()) ?? []), v.outlier!]);
  }
  // solo cuentan días/horas con suficientes vídeos (≥3 y ≥5 % del total)
  const min = Math.max(3, Math.round(own.length * 0.05));
  const rank = (m: Map<number, number[]>, minCount = min) =>
    [...m.entries()]
      .filter(([, xs]) => xs.length >= minCount)
      .map(([k, xs]) => ({ k, med: median(xs), n: xs.length }))
      .sort((a, b) => b.med - a.med);
  const days = rank(byDay).slice(0, 3).map((d) => d.k);
  // cada hora junto a sus vecinas (±1 h): menos ruido con pocos vídeos
  const smooth = new Map<number, number[]>();
  for (let h = 0; h < 24; h++) {
    smooth.set(h, [-1, 0, 1].flatMap((d) => byHour.get((h + d + 24) % 24) ?? []));
  }
  const hours = rank(smooth, Math.max(5, Math.round(own.length * 0.1)));
  // sin hora con datos suficientes: la hora a la que más publicas
  const hour =
    hours[0]?.k ?? [...byHour.entries()].sort((a, b) => b[1].length - a[1].length)[0]?.[0] ?? 18;
  return { days: days.length ? days : [2, 4, 6], hour, minute: 0, basis: `tus ${own.length} ${kind === "short" ? "Shorts" : "vídeos largos"}` };
}

/** Próximo hueco libre en uno de tus mejores días, desde mañana. */
export function nextFreeSlot(items: PlanItem[], videos: ChannelVideo[] | null, format: PlanFormat, after = new Date()): Date {
  const slot = bestSlot(videos, format);
  const taken = new Set(
    items.filter((i) => i.date && i.format === format).map((i) => new Date(i.date!).toDateString())
  );
  for (let d = 1; d <= 60; d++) {
    const day = new Date(after);
    day.setDate(day.getDate() + d);
    day.setHours(slot.hour, slot.minute, 0, 0);
    if (slot.days.includes(day.getDay()) && !taken.has(day.toDateString())) return day;
  }
  const fallback = new Date(after);
  fallback.setDate(fallback.getDate() + 1);
  fallback.setHours(slot.hour, 0, 0, 0);
  return fallback;
}

export async function addItem(
  input: Omit<PlanItem, "id" | "createdAt" | "status" | "date"> & { status?: PlanStatus; date?: string | null },
  opts: { schedule?: boolean } = {}
): Promise<PlanItem> {
  const items = await load();
  let date = input.date ?? null;
  if (opts.schedule && !date) {
    const videos = await getChannelVideos().catch(() => null);
    date = nextFreeSlot(items, videos, input.format).toISOString();
  }
  const item: PlanItem = {
    ...input,
    id: crypto.randomUUID(),
    status: input.status ?? (date ? "programado" : "idea"),
    date,
    createdAt: new Date().toISOString(),
  };
  items.push(item);
  await save(items);
  return item;
}

export async function updateItem(id: string, patch: Partial<Omit<PlanItem, "id" | "createdAt">>): Promise<PlanItem | null> {
  const items = await load();
  const item = items.find((i) => i.id === id);
  if (!item) return null;
  Object.assign(item, patch);
  await save(items);
  return item;
}

export async function scheduleItem(id: string): Promise<PlanItem | null> {
  const items = await load();
  const item = items.find((i) => i.id === id);
  if (!item) return null;
  const videos = await getChannelVideos().catch(() => null);
  item.date = nextFreeSlot(items.filter((i) => i.id !== id), videos, item.format).toISOString();
  if (item.status === "idea") item.status = "programado";
  await save(items);
  return item;
}

export async function removeItem(id: string): Promise<void> {
  await save((await load()).filter((i) => i.id !== id));
}
