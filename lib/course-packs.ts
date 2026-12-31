import { AiError, generateJSON, type Schema } from "./ai";
import { getChannelContext, type ChannelContext } from "./ai-context";
import { obj, str, SYSTEM } from "./ai-tasks";
import { getCourse, type Course } from "./course";
import { packaging, script, seo, type PackInput } from "./pack";
import { acquireLock, readData, removeData, updateData } from "./store";

// Pack completo (título, miniatura, guion y SEO) de cada lección de un curso.
// Se crean en segundo plano, de una en una: se puede salir de la página y
// seguir después. La cola también se guarda: si TubeIQ se cierra a mitad,
// continúa al volver a abrir el curso.

/** Lección como "módulo-lección", empezando en 0 (la 1.2 es "0-1"). */
export type LessonKey = string;

/** Lo que hay que recordar de una lección al escribir las siguientes. */
export interface LessonMemory {
  explained: string[];
  examples: string[];
  /** cómo queda el proyecto o la práctica del alumno al terminar */
  project: string;
}

export interface LessonPack {
  updatedAt: string;
  idea: string;
  keyword?: string;
  titleIdx: number;
  hookIdx: number;
  packaging: Awaited<ReturnType<typeof packaging>>;
  script: Awaited<ReturnType<typeof script>>;
  seo: Awaited<ReturnType<typeof seo>>;
  /** se resume la primera vez que hace falta para una lección posterior */
  memory?: LessonMemory;
  /** lecciones anteriores que se tuvieron en cuenta al escribirla */
  basedOn?: LessonKey[];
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

const UUID = /^[0-9a-f-]{36}$/i;
function named(kind: "course-packs" | "course-jobs", id: string) {
  if (!UUID.test(id)) throw new Error("Identificador de curso no válido");
  return `${kind}/${id}`;
}

const emptyPacks = (): PackStore => ({ packs: {}, recorded: [], last: null });
const load = async (id: string) => (await readData<PackStore>(named("course-packs", id))) ?? emptyPacks();
const change = (id: string, fn: (s: PackStore) => void) => updateData(named("course-packs", id), emptyPacks, fn);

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
  /** veces que se quedó a medias (corte o tiempo agotado) */
  tries?: number;
}
interface Job {
  queue: Item[];
  current: Item | null;
  done: number;
  total: number;
  error: string | null;
  voice?: string;
}

const emptyJob = (): Job => ({ queue: [], current: null, done: 0, total: 0, error: null });
const changeJob = <R>(id: string, fn: (j: Job) => R) => updateData(named("course-jobs", id), emptyJob, fn);
const active = (j: Job) => j.current !== null || j.queue.length > 0;

export async function getProgress(id: string): Promise<CourseProgress> {
  const [s, j] = await Promise.all([load(id), readData<Job>(named("course-jobs", id))]);
  return {
    created: Object.fromEntries(Object.entries(s.packs).map(([k, p]) => [k, p.updatedAt])),
    recorded: s.recorded,
    last: s.last,
    job: j
      ? { running: active(j), current: j.current?.key ?? null, queue: j.queue.map((q) => q.key), done: j.done, total: j.total, error: j.error }
      : null,
  };
}

/** Añade lecciones a la cola. `first`: van antes que las que ya esperaban. */
export async function enqueue(id: string, items: Item[], opts: { first?: boolean; voice?: string }) {
  await changeJob(id, (job) => {
    if (!active(job)) Object.assign(job, emptyJob());
    job.voice = opts.voice;
    const fresh = items.filter((i) => i.key !== job.current?.key);
    const keys = new Set(fresh.map((i) => i.key));
    const before = job.queue.length;
    const rest = job.queue.filter((q) => !keys.has(q.key));
    job.queue = opts.first ? [...fresh, ...rest] : [...rest, ...fresh];
    job.total += job.queue.length - before;
  });
}

function clearQueue(job: Job) {
  job.total -= job.queue.length;
  job.queue = [];
}

/** Deja de crear al terminar la lección en curso. */
export const stop = (id: string) => changeJob(id, clearQueue);

export async function deletePacks(id: string) {
  await stop(id);
  await Promise.all([removeData(named("course-packs", id)), removeData(named("course-jobs", id))]);
}

const LOCK_SECONDS = 120;
/** En Vercel cada ejecución dura 300 s como mucho: no se empieza otra lección tarde. */
const BUDGET_MS = process.env.VERCEL ? 120_000 : Infinity;
const numOf = (key: LessonKey) => key.split("-").map((n) => Number(n) + 1).join(".");

/**
 * Crea las lecciones de la cola, de una en una. Se llama al añadir lecciones y
 * cada vez que la página pregunta por el avance; el bloqueo evita que dos
 * ejecuciones (o el PC y la web a la vez) hagan la misma.
 */
export async function runQueue(id: string, refreshToken?: string) {
  const started = Date.now();
  const lock = await acquireLock(`course:${id}`, LOCK_SECONDS);
  if (!lock) return;
  const beat = setInterval(() => void lock.extend().catch(() => {}), (LOCK_SECONDS * 1000) / 4);
  try {
    do {
      const next = await changeJob(id, (job) => {
        if (job.current) {
          // nadie la está creando (el bloqueo es nuestro): se quedó a medias
          const tries = (job.current.tries ?? 0) + 1;
          if (tries >= 2) {
            job.error = `La lección ${numOf(job.current.key)} se quedó a medias dos veces. Inténtalo de nuevo.`;
            clearQueue(job);
          } else job.queue.unshift({ ...job.current, tries });
        }
        job.current = job.queue.shift() ?? null;
        return { item: job.current, voice: job.voice };
      });
      const { item } = next;
      if (!item) break;
      let error: string | null = null;
      try {
        const course = await getCourse(id);
        if (!course) throw new AiError("El curso ya no existe.", 404);
        const ctx = await getChannelContext(refreshToken);
        if (!ctx) throw new AiError("Configura YOUTUBE_API_KEY y YOUTUBE_CHANNEL_ID para que la IA conozca tu canal.", 400);
        const pack = await createLesson(ctx, course, item, next.voice);
        // si se borró mientras tanto, no se vuelve a guardar
        if (!(await getCourse(id))) return void (await deletePacks(id));
        await change(id, (s) => void (s.packs[pack.key] = pack.data));
      } catch (err) {
        if (!(err instanceof AiError)) console.error("Error al crear la lección:", err);
        error = `La lección ${numOf(item.key)} no se pudo crear. ${err instanceof AiError ? err.message : "Inténtalo de nuevo."}`;
      }
      await changeJob(id, (job) => {
        job.current = null;
        if (error) {
          job.error = error;
          clearQueue(job); // sin cupo o sin conexión fallarían todas: se para y se continúa después
        } else job.done++;
      });
    } while (Date.now() - started < BUDGET_MS);
  } finally {
    clearInterval(beat);
    await lock.release().catch(() => {});
  }
}

async function summarize(pack: LessonPack): Promise<LessonMemory> {
  const title = pack.packaging.titles[pack.titleIdx]?.title ?? pack.idea;
  const prompt = `Resume este guion de una lección para que las lecciones siguientes del curso continúen desde aquí sin repetirse.
Lección: ${title}

${pack.script.beats.map((b) => `[${b.label}] ${b.say}\n(En pantalla: ${b.onScreen})`).join("\n\n")}

Devuelve, solo con lo que está en el guion:
- explained: 3-6 conceptos o pasos ya explicados (frases cortas).
- examples: ejemplos, comparaciones, nombres, herramientas y datos usados (máximo 6; vacío si no hay).
- project: qué tiene hecho o configurado el alumno al terminar, en una frase.`;
  const list: Schema = { type: "ARRAY", items: str() };
  const schema = obj({ explained: list, examples: list, project: str() }, ["explained", "examples", "project"]);
  const { data } = await generateJSON<LessonMemory>({ system: SYSTEM, prompt, schema, quality: "fast", timeoutMs: 45_000 });
  return data;
}

/** Lo ya contado en las lecciones anteriores que están creadas. */
async function previousLessons(c: Course, key: LessonKey) {
  const { packs } = await load(c.id);
  const keys = lessonKeys(c);
  const before = keys.slice(0, keys.indexOf(key)).filter((k) => packs[k]);
  await Promise.all(
    before
      .filter((k) => !packs[k].memory)
      .map(async (k) => {
        const memory = await summarize(packs[k]).catch(() => null);
        if (!memory) return; // sin resumen se usan los títulos de sus bloques
        const { updatedAt } = packs[k];
        packs[k].memory = memory;
        await change(c.id, (s) => {
          // si se reescribió mientras tanto, este resumen ya no vale
          if (s.packs[k]?.updatedAt === updatedAt) s.packs[k].memory = memory;
        });
      })
  );
  if (!before.length) return { keys: before, titles: "", text: "" };
  const titleOf = (k: LessonKey) => packs[k].packaging.titles[packs[k].titleIdx]?.title ?? "";
  const lines = before.map((k) => {
    const mem = packs[k].memory;
    const num = lessonAt(c, k)?.num;
    return mem
      ? `Lección ${num} «${titleOf(k)}». Explicado: ${mem.explained.join("; ")}.${mem.examples.length ? ` Ejemplos usados: ${mem.examples.join("; ")}.` : ""} El alumno termina con: ${mem.project}`
      : `Lección ${num} «${titleOf(k)}». Bloques: ${packs[k].script.beats.map((b) => b.label).join("; ")}.`;
  });
  const last = before[before.length - 1];
  return {
    keys: before,
    titles: `Títulos ya usados en el curso (haz otros distintos): ${before.map((k) => `«${titleOf(k)}»`).join(", ")}`,
    text: `LO QUE YA SE CONTÓ EN EL CURSO (el creador ya lo grabó o lo tiene escrito):
${lines.join("\n")}
Final de la lección ${lessonAt(c, last)?.num}: "${packs[last].script.beats.at(-1)?.say.slice(-400) ?? ""}"
Cómo usarlo:
- Continúa desde ahí: mismo proyecto, mismos nombres y mismos términos. No contradigas lo anterior.
- No vuelvas a explicar lo ya explicado; si hace falta, recuérdalo en una sola frase para quien llega directo a este vídeo.
- Usa ejemplos nuevos, salvo el proyecto que se va construyendo.
- En el giro o al empezar el cuerpo, enlaza en una frase con lo que se hizo antes.`,
  };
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
  const previous = await previousLessons(c, item.key);
  const pk = old?.packaging ?? (await packaging(ctx, { ...input, notes: [input.notes, previous.titles].filter(Boolean).join("\n") }));
  const titleIdx = old?.titleIdx ?? 0;
  const hookIdx = old?.hookIdx ?? 0;
  const title = pk.titles[titleIdx]?.title ?? l.title;
  const hook = pk.hooks[hookIdx]?.hook ?? l.hook;
  if (!pk.titles.length || !hook) throw new AiError("La IA no devolvió títulos o ganchos. Inténtalo de nuevo.");
  const [sc, se] = await Promise.all([
    script(ctx, { ...input, notes: [input.notes, previous.text].filter(Boolean).join("\n\n"), title, hook, minutes: l.minutes }),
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
    basedOn: previous.keys,
  };
  return { key: item.key, data };
}
