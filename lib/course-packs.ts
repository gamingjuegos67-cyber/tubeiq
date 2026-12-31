import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { AiError } from "./ai";
import { getChannelContext, type ChannelContext } from "./ai-context";
import { getCourse, type Course } from "./course";
import { packaging, script, seo, type PackInput } from "./pack";

// Pack completo (título, miniatura, guion y SEO) de cada lección de un curso.
// Se crean en segundo plano, de una en una: se puede salir de la página y
// seguir después. Cada curso guarda los suyos en data/course-packs/<id>.json.

/** Lección como "módulo-lección", empezando en 0 (la 1.2 es "0-1"). */
export type LessonKey = string;

export interface LessonPack {
  updatedAt: string;
  idea: string;
  keyword?: string;
  titleIdx: number;
  hookIdx: number;
  packaging: Awaited<ReturnType<typeof packaging>>;
  script: Awaited<ReturnType<typeof script>>;
  seo: Awaited<ReturnType<typeof seo>>;
}

interface PackStore {
  packs: Record<LessonKey, LessonPack>;
  recorded: LessonKey[];
  /** última lección abierta, para volver a ella */
  last: LessonKey | null;
}

export interface CourseProgress {
  created: Record<LessonKey, string>;
  recorded: LessonKey[];
  last: LessonKey | null;
  job: { running: boolean; current: LessonKey | null; queue: LessonKey[]; done: number; total: number; error: string | null } | null;
}

const DIR = path.join(process.cwd(), "data", "course-packs");
const UUID = /^[0-9a-f-]{36}$/i;

function fileFor(id: string) {
  if (!UUID.test(id)) throw new Error("Identificador de curso no válido");
  return path.join(DIR, `${id}.json`);
}

async function load(id: string): Promise<PackStore> {
  try {
    return JSON.parse(await readFile(fileFor(id), "utf8")) as PackStore;
  } catch (err) {
    // solo «no existe» es un curso nuevo; con otro error no se pisa lo guardado
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return { packs: {}, recorded: [], last: null };
    throw err;
  }
}

// Los cambios van en fila para que dos a la vez no se pisen.
let chain: Promise<unknown> = Promise.resolve();
function change(id: string, fn: (s: PackStore) => void): Promise<void> {
  const next = chain.then(async () => {
    const s = await load(id);
    fn(s);
    await mkdir(DIR, { recursive: true });
    const tmp = `${fileFor(id)}.tmp`;
    await writeFile(tmp, JSON.stringify(s), "utf8");
    await rename(tmp, fileFor(id));
  });
  chain = next.catch(() => {});
  return next;
}

export const lessonKeys = (c: Course): LessonKey[] => c.modules.flatMap((m, i) => m.lessons.map((_, j) => `${i}-${j}`));

export function lessonAt(c: Course, key: LessonKey) {
  const [m, l] = key.split("-").map(Number);
  const mod = c.modules[m];
  const lesson = mod?.lessons[l];
  return lesson ? { module: mod, lesson, num: `${m + 1}.${l + 1}` } : null;
}

export async function getLessonPack(id: string, key: LessonKey) {
  return (await load(id)).packs[key] ?? null;
}

export async function getAllPacks(id: string) {
  return (await load(id)).packs;
}

export async function updateLesson(
  id: string,
  key: LessonKey,
  patch: { recorded?: boolean; titleIdx?: number; hookIdx?: number; last?: boolean }
) {
  await change(id, (s) => {
    if (patch.last) s.last = key;
    if (patch.recorded !== undefined) {
      s.recorded = s.recorded.filter((k) => k !== key);
      if (patch.recorded) s.recorded.push(key);
    }
    const p = s.packs[key];
    if (p && patch.titleIdx !== undefined && p.packaging.titles[patch.titleIdx]) p.titleIdx = patch.titleIdx;
    if (p && patch.hookIdx !== undefined && p.packaging.hooks[patch.hookIdx]) p.hookIdx = patch.hookIdx;
  });
}

// ── Creación en segundo plano ───────────────────────────────────────────

interface Item {
  key: LessonKey;
  /** reescribir guion y SEO con el título y el gancho elegidos */
  rewrite?: boolean;
}
interface Job {
  queue: Item[];
  current: LessonKey | null;
  done: number;
  total: number;
  error: string | null;
  voice?: string;
}

// en globalThis para que la recarga del modo desarrollo no pierda la cola
const g = globalThis as typeof globalThis & { __tubeiqCourseJobs?: Map<string, Job> };
const jobs = (g.__tubeiqCourseJobs ??= new Map<string, Job>());

export async function getProgress(id: string): Promise<CourseProgress> {
  const s = await load(id);
  const j = jobs.get(id);
  return {
    created: Object.fromEntries(Object.entries(s.packs).map(([k, p]) => [k, p.updatedAt])),
    recorded: s.recorded,
    last: s.last,
    job: j
      ? { running: j.current !== null, current: j.current, queue: j.queue.map((q) => q.key), done: j.done, total: j.total, error: j.error }
      : null,
  };
}

/** Añade lecciones a la cola. `first`: van antes que las que ya esperaban. */
export function enqueue(course: Course, items: Item[], opts: { first?: boolean; voice?: string; refreshToken?: string }) {
  let job = jobs.get(course.id);
  const running = Boolean(job && job.current !== null);
  if (!job || !running) {
    job = { queue: [], current: null, done: 0, total: 0, error: null };
    jobs.set(course.id, job);
  }
  job.voice = opts.voice;
  const fresh = items.filter((i) => i.key !== job.current);
  const keys = new Set(fresh.map((i) => i.key));
  const before = job.queue.length;
  const rest = job.queue.filter((q) => !keys.has(q.key));
  job.queue = opts.first ? [...fresh, ...rest] : [...rest, ...fresh];
  job.total += job.queue.length - before;
  if (!running && job.queue.length) void work(course.id, job, opts.refreshToken);
}

/** Deja de crear al terminar la lección en curso. */
export function stop(id: string) {
  const job = jobs.get(id);
  if (!job) return;
  job.total -= job.queue.length;
  job.queue = [];
}

export async function deletePacks(id: string) {
  stop(id);
  await chain;
  await rm(fileFor(id), { force: true });
}

async function work(id: string, job: Job, refreshToken?: string) {
  let item = job.queue.shift();
  while (item) {
    job.current = item.key;
    try {
      const course = await getCourse(id);
      if (!course) throw new AiError("El curso ya no existe.", 404);
      const ctx = await getChannelContext(refreshToken);
      if (!ctx) throw new AiError("Configura YOUTUBE_API_KEY y YOUTUBE_CHANNEL_ID para que la IA conozca tu canal.", 400);
      const pack = await createLesson(ctx, course, item, job.voice);
      // si se borró mientras tanto, no se vuelve a guardar
      if (await getCourse(id)) await change(id, (s) => void (s.packs[pack.key] = pack.data));
      job.done++;
    } catch (err) {
      if (!(err instanceof AiError)) console.error("Error al crear la lección:", err);
      const num = item.key.split("-").map((n) => Number(n) + 1).join(".");
      job.error = `La lección ${num} no se pudo crear. ${err instanceof AiError ? err.message : "Inténtalo de nuevo."}`;
      stop(id); // sin cupo o sin conexión fallarían todas: se para y se continúa después
    }
    item = job.queue.shift();
  }
  job.current = null;
}

async function createLesson(ctx: ChannelContext, c: Course, item: Item, voice?: string) {
  const at = lessonAt(c, item.key);
  if (!at) throw new AiError("Esa lección no existe.", 404);
  const { lesson: l, module: m, num } = at;
  const keys = lessonKeys(c);
  const pos = keys.indexOf(item.key);
  const next = keys[pos + 1] ? lessonAt(c, keys[pos + 1])?.lesson.title : null;
  const idea = `${l.title} — ${l.objective} (lección ${pos + 1} de ${keys.length} del curso «${c.title}»)`;
  const input: PackInput = {
    idea,
    format: "largo",
    keyword: l.searchTerm || undefined,
    voice,
    notes: [
      `Curso «${c.title}», nivel ${c.level}. Módulo: ${m.title}. Lección ${num}, tipo ${l.kind}.`,
      "El vídeo debe entenderse solo, sin haber visto las demás lecciones, y enseñar únicamente esta idea.",
      l.hook && `Gancho propuesto en el temario: ${l.hook}`,
      l.keyPoints.length && `Puntos que se explican, en este orden: ${l.keyPoints.join(" · ")}`,
      l.exercise && `Ejercicio para el alumno antes del cierre: ${l.exercise}`,
      next ? `El cierre invita a la siguiente lección: «${next}».` : `Es la última lección: el cierre invita a hacer el proyecto final «${c.finalProject.title}».`,
      c.input.notes && `Notas del creador sobre el curso: ${c.input.notes}`,
    ]
      .filter(Boolean)
      .join("\n"),
  };

  const old = item.rewrite ? await getLessonPack(c.id, item.key) : null;
  const pk = old?.packaging ?? (await packaging(ctx, input));
  const titleIdx = old?.titleIdx ?? 0;
  const hookIdx = old?.hookIdx ?? 0;
  const title = pk.titles[titleIdx]?.title ?? l.title;
  const hook = pk.hooks[hookIdx]?.hook ?? l.hook;
  if (!pk.titles.length || !hook) throw new AiError("La IA no devolvió títulos o ganchos. Inténtalo de nuevo.");
  const [sc, se] = await Promise.all([
    script(ctx, { ...input, title, hook, minutes: l.minutes }),
    seo(ctx, { ...input, title, queries: pk.queries, chapters: [] }),
  ]);
  const data: LessonPack = {
    updatedAt: new Date().toISOString(),
    idea,
    keyword: input.keyword,
    titleIdx,
    hookIdx,
    packaging: pk,
    script: sc,
    seo: se,
  };
  return { key: item.key, data };
}
