import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { generateJSON, type Schema } from "./ai";
import type { ChannelContext } from "./ai-context";
import { obj, str, SYSTEM, withContext } from "./ai-tasks";
import { suggest } from "./keyword-ideas";

// Creador de cursos para YouTube. Estructura inspirada en las academias
// profesionales (Claude Academy y similares): promesa en una frase, línea
// de datos (lecciones · duración · nivel), «Lo que aprenderás», «Para quién
// es», temario por módulos con lecciones de una sola idea, práctica en cada
// módulo, proyecto final y cuestionario. Se adapta a YouTube: cada lección
// funciona como vídeo suelto y la lista se puede marcar como Curso.

export type CourseLevel = "principiante" | "intermedio" | "avanzado";
export type CourseGoal = "gratis" | "iman" | "pago";

export interface CourseInput {
  topic: string;
  audience?: string;
  level: CourseLevel;
  /** duración total aproximada en minutos */
  minutes: number;
  goal: CourseGoal;
  notes?: string;
  voice?: string;
}

export interface Lesson {
  title: string;
  objective: string;
  minutes: number;
  kind: "concepto" | "demo" | "práctica" | "caso real";
  hook: string;
  keyPoints: string[];
  exercise: string;
  searchTerm: string;
}

export interface CourseModule {
  title: string;
  goal: string;
  lessons: Lesson[];
  checkpoint: string;
}

export interface QuizQuestion {
  question: string;
  options: string[];
  answer: number;
  why: string;
}

export interface Course {
  id: string;
  createdAt: string;
  input: CourseInput;
  title: string;
  subtitle: string;
  altTitles: { title: string; subtitle: string }[];
  level: CourseLevel;
  totalMinutes: number;
  lessonCount: number;
  whoFor: string;
  notFor: string;
  prerequisites: string[];
  outcomes: string[];
  transformation: { before: string; after: string };
  modules: CourseModule[];
  finalProject: { title: string; brief: string; deliverable: string };
  quiz: QuizQuestion[];
  description: { playlist: string; about: string; short: string };
  trailer: { title: string; script: string };
  keywords: { term: string; validated: boolean }[];
  monetization: { leadMagnet: string; bonus: string; nextStep: string };
  publishing: string[];
  model: string;
}

const STORE = path.join(process.cwd(), "data", "courses.json");

async function load(): Promise<Course[]> {
  try {
    return JSON.parse(await readFile(STORE, "utf8")) as Course[];
  } catch {
    return [];
  }
}

async function save(list: Course[]) {
  await mkdir(path.dirname(STORE), { recursive: true });
  await writeFile(STORE, JSON.stringify(list, null, 2), "utf8");
}

export async function listCourses() {
  return (await load()).map((c) => ({ id: c.id, title: c.title, createdAt: c.createdAt, lessonCount: c.lessonCount, totalMinutes: c.totalMinutes }));
}

export async function getCourse(id: string) {
  return (await load()).find((c) => c.id === id) ?? null;
}

export async function deleteCourse(id: string) {
  await save((await load()).filter((c) => c.id !== id));
}

const RULES = `
Reglas:
- Enfoque de academia profesional: cada lección enseña UNA sola idea y termina en algo que el alumno puede hacer.
- Diseña hacia atrás: primero lo que el alumno sabrá hacer al final, después los módulos que le llevan ahí.
- Estructura repetible en cada módulo: concepto → demostración → práctica, y un punto de control al final.
- Títulos de lección que funcionen solos en YouTube (con el término que la gente busca), nunca «Parte 3» ni «Clase 2».
- Lenguaje claro, en español neutro, tuteo. Nada de promesas de ingresos ni cifras inventadas: nunca escribas estadísticas ni porcentajes que no te haya dado el creador («el 90 % de…»); si hace falta un dato, usa [DATO: …].
- Contenido original: no copies temarios, títulos ni textos de otros cursos o canales.`;

const LEVELS: Record<CourseLevel, string> = {
  principiante: "principiante (no sabe nada del tema)",
  intermedio: "intermedio (ya conoce lo básico y quiere resultados)",
  avanzado: "avanzado (busca técnicas profesionales)",
};

const GOALS: Record<CourseGoal, string> = {
  gratis: "curso gratis en YouTube para crecer el canal",
  iman: "curso gratis en YouTube que lleva a un recurso descargable o a una lista de correo",
  pago: "minicurso gratis en YouTube que presenta un curso de pago más completo",
};

function shape(minutes: number) {
  // lecciones de 5-12 min, de 3 a 7 módulos
  const lessons = Math.round(Math.min(40, Math.max(5, minutes / 8)));
  const modules = Math.round(Math.min(7, Math.max(3, lessons / 4)));
  return { lessons, modules };
}

interface Outline {
  titles: { title: string; subtitle: string }[];
  whoFor: string;
  notFor: string;
  prerequisites: string[];
  outcomes: string[];
  before: string;
  after: string;
  modules: { title: string; goal: string; checkpoint: string; lessons: { title: string; objective: string; minutes: number }[] }[];
  finalProject: { title: string; brief: string; deliverable: string };
  keywords: string[];
}

/** Paso 1: el esquema del curso (corto, para que responda rápido). */
async function outline(ctx: ChannelContext, input: CourseInput, searches: string[]) {
  const { lessons, modules } = shape(input.minutes);
  const task = `Diseña un curso para YouTube sobre: "${input.topic}".
Nivel del alumno: ${LEVELS[input.level]}.
${input.audience ? `Para quién: ${input.audience}\n` : ""}Objetivo del curso: ${GOALS[input.goal]}.
Duración total: unos ${input.minutes} minutos, en ${modules} módulos y unas ${lessons} lecciones de 5 a 12 minutos.
${input.notes ? `Notas del creador (lo que sabe y quiere enseñar): ${input.notes}\n` : ""}
Búsquedas reales de YouTube sobre el tema (úsalas en los títulos de lección cuando encajen):
${searches.length ? searches.map((s) => `- ${s}`).join("\n") : "- (sin datos)"}

Devuelve:
- titles: 3 opciones de título del curso (máx. 60 caracteres, con el término principal) con su subtítulo de una frase que dice qué conseguirá el alumno.
- whoFor: para quién es (2 frases, concreto). notFor: para quién NO es (1 frase).
- prerequisites: lo que necesita antes de empezar (0-4 puntos cortos).
- outcomes: 5-7 frases que completan «Al terminar el curso podrás…», empezando directamente por el verbo (p. ej. «Crear tu cuenta…»), sin repetir esa frase; resultados comprobables.
- before / after: cómo está el alumno antes y después (una frase cada uno).
- modules: ${modules} módulos con título, goal (qué logra el alumno en ese módulo), checkpoint (la mini-tarea que demuestra que lo domina) y sus lecciones (title, objective de una frase, minutes).
- finalProject: proyecto final que junta todo (title, brief, deliverable: qué entrega o enseña al terminar).
- keywords: 6-10 términos de búsqueda para el curso.${RULES}${input.voice ? `\nVOZ DEL CREADOR:\n${input.voice}` : ""}`;

  const lessonSchema = obj({ title: str(), objective: str(), minutes: { type: "INTEGER" } }, ["title", "objective", "minutes"]);
  const schema: Schema = obj(
    {
      titles: { type: "ARRAY", items: obj({ title: str(), subtitle: str() }, ["title", "subtitle"]) },
      whoFor: str(),
      notFor: str(),
      prerequisites: { type: "ARRAY", items: str() },
      outcomes: { type: "ARRAY", items: str() },
      before: str(),
      after: str(),
      modules: {
        type: "ARRAY",
        items: obj(
          { title: str(), goal: str(), checkpoint: str(), lessons: { type: "ARRAY", items: lessonSchema } },
          ["title", "goal", "checkpoint", "lessons"]
        ),
      },
      finalProject: obj({ title: str(), brief: str(), deliverable: str() }, ["title", "brief", "deliverable"]),
      keywords: { type: "ARRAY", items: str() },
    },
    ["titles", "whoFor", "notFor", "prerequisites", "outcomes", "before", "after", "modules", "finalProject", "keywords"]
  );
  return generateJSON<Outline>({ system: SYSTEM, prompt: withContext(ctx, task), schema, timeoutMs: 50_000 });
}

/** Paso 2a: el detalle de las lecciones de un módulo. */
async function moduleDetail(input: CourseInput, o: Outline, m: number) {
  const mod = o.modules[m];
  const task = `Curso: "${o.titles[0]?.title}" — ${o.titles[0]?.subtitle}
Nivel: ${LEVELS[input.level]}.
Temario completo:
${o.modules.map((x, i) => `Módulo ${i + 1}: ${x.title}\n${x.lessons.map((l) => `  - ${l.title}`).join("\n")}`).join("\n")}

Detalla las lecciones del módulo ${m + 1} («${mod.title}», objetivo: ${mod.goal}):
${mod.lessons.map((l, i) => `${i + 1}. ${l.title} — ${l.objective}`).join("\n")}

Para cada lección, en el mismo orden:
- kind: concepto, demo, práctica o caso real (alterna para seguir el ritmo concepto → demo → práctica).
- hook: la primera frase del vídeo (gancho de los primeros 15 s, concreto, sin «hola, bienvenidos»).
- keyPoints: 3-4 puntos que se explican, en orden.
- exercise: la acción que hace el alumno al terminar (concreta y comprobable).
- searchTerm: la búsqueda de YouTube a la que responde esa lección.${RULES}${input.voice ? `\nVOZ DEL CREADOR:\n${input.voice}` : ""}`;
  const schema: Schema = obj(
    {
      lessons: {
        type: "ARRAY",
        items: obj(
          {
            kind: { type: "STRING", enum: ["concepto", "demo", "práctica", "caso real"] },
            hook: str(),
            keyPoints: { type: "ARRAY", items: str() },
            exercise: str(),
            searchTerm: str(),
          },
          ["kind", "hook", "keyPoints", "exercise", "searchTerm"]
        ),
      },
    },
    ["lessons"]
  );
  const { data } = await generateJSON<{ lessons: Pick<Lesson, "kind" | "hook" | "keyPoints" | "exercise" | "searchTerm">[] }>({
    system: SYSTEM,
    prompt: task,
    schema,
    quality: "fast",
    timeoutMs: 60_000,
  });
  return data.lessons;
}

/** Paso 2b: textos de venta, tráiler, cuestionario y plan de publicación. */
async function extras(input: CourseInput, o: Outline) {
  const lessonTotal = o.modules.reduce((n, m) => n + m.lessons.length, 0);
  const task = `Curso para YouTube: "${o.titles[0]?.title}" — ${o.titles[0]?.subtitle}
Nivel: ${LEVELS[input.level]}. Objetivo: ${GOALS[input.goal]}. ${lessonTotal} lecciones.
Para quién: ${o.whoFor}
Lo que aprenderá: ${o.outcomes.join("; ")}
Temario:
${o.modules.map((x, i) => `Módulo ${i + 1}: ${x.title} (${x.lessons.map((l) => l.title).join(" | ")})`).join("\n")}
Proyecto final: ${o.finalProject.title}

Escribe:
- description.playlist: descripción de la lista/curso de YouTube (máx. 1500 caracteres): promesa, para quién es, qué aprenderá en viñetas, cómo está organizado y la llamada a empezar por la lección 1. Las 2 primeras líneas tienen que enganchar y llevar el término principal.
- description.about: «Sobre este curso», 2 párrafos para una página del curso.
- description.short: 1 frase de 150 caracteres como máximo para redes.
- trailer: vídeo de presentación de 60-90 s (title y script con gancho, qué conseguirá, cómo está organizado y llamada a la lección 1).
- quiz: 5 preguntas de opción múltiple (4 opciones, answer = índice de la correcta, why = por qué).
- monetization: ${input.goal === "gratis" ? "leadMagnet (un recurso descargable útil), bonus (algo extra para quien termina) y nextStep (el siguiente curso o vídeo lógico)" : input.goal === "iman" ? "leadMagnet (el recurso descargable que capta correos), bonus (extra para quien termina) y nextStep (qué se ofrece después por correo)" : "leadMagnet (el recurso gratis del minicurso), bonus (extra para quien compra) y nextStep (cómo presentar el curso de pago sin sonar a venta agresiva)"}. Sin cifras de ingresos.
- publishing: 4-6 consejos concretos para publicar el curso en YouTube (orden, ritmo semanal, lista marcada como Curso, pantallas finales a la siguiente lección, comentario fijado con el temario).${RULES}${input.voice ? `\nVOZ DEL CREADOR:\n${input.voice}` : ""}`;
  const schema: Schema = obj(
    {
      description: obj({ playlist: str(), about: str(), short: str() }, ["playlist", "about", "short"]),
      trailer: obj({ title: str(), script: str() }, ["title", "script"]),
      quiz: {
        type: "ARRAY",
        items: obj(
          { question: str(), options: { type: "ARRAY", items: str() }, answer: { type: "INTEGER" }, why: str() },
          ["question", "options", "answer", "why"]
        ),
      },
      monetization: obj({ leadMagnet: str(), bonus: str(), nextStep: str() }, ["leadMagnet", "bonus", "nextStep"]),
      publishing: { type: "ARRAY", items: str() },
    },
    ["description", "trailer", "quiz", "monetization", "publishing"]
  );
  const { data } = await generateJSON<Pick<Course, "description" | "trailer" | "quiz" | "monetization" | "publishing">>({
    system: SYSTEM,
    prompt: task,
    schema,
    quality: "fast",
    timeoutMs: 60_000,
  });
  return data;
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();

export async function createCourse(ctx: ChannelContext, input: CourseInput): Promise<Course> {
  // búsquedas reales del autocompletado para anclar el temario (sin cuota)
  const seeds = [input.topic, `como ${input.topic}`, `${input.topic} desde cero`, `${input.topic} curso`];
  const searches = [...new Set((await Promise.all(seeds.map((q) => suggest(q).catch(() => [] as string[])))).flat())].slice(0, 30);

  const { data: o, model } = await outline(ctx, input, searches);
  if (!o.modules?.length) throw new Error("La IA no devolvió el temario");

  const [details, ex] = await Promise.all([
    Promise.all(o.modules.map((_, i) => moduleDetail(input, o, i).catch(() => null))),
    extras(input, o),
  ]);

  const modules: CourseModule[] = o.modules.map((m, i) => ({
    // la página ya numera los módulos y las lecciones
    title: m.title.replace(/^\s*(m[oó]dulo|module)\s*\d+\s*[:.\-–—]\s*/i, ""),
    goal: m.goal,
    checkpoint: m.checkpoint,
    lessons: m.lessons.map((l, j) => {
      const d = details[i]?.[j];
      return {
        title: l.title.replace(/^\s*(lecci[oó]n|clase)\s*[\d.]+\s*[:.\-–—]\s*/i, ""),
        objective: l.objective,
        minutes: Math.max(3, Math.min(25, Math.round(l.minutes || 8))),
        kind: d?.kind ?? "concepto",
        hook: d?.hook ?? "",
        keyPoints: d?.keyPoints ?? [],
        exercise: d?.exercise ?? "",
        searchTerm: d?.searchTerm ?? "",
      };
    }),
  }));

  // un término está «validado» si aparece en el autocompletado de YouTube
  const known = searches.map(norm);
  const keywords = [...new Set(o.keywords.map((k) => k.trim()).filter(Boolean))].map((term) => ({
    term,
    validated: known.some((s) => s.includes(norm(term)) || norm(term).includes(s)),
  }));

  const quiz = ex.quiz
    .filter((q) => q.options.length >= 2)
    .map((q) => ({ ...q, answer: Math.max(0, Math.min(q.options.length - 1, q.answer)) }));

  const course: Course = {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    input,
    title: o.titles[0]?.title ?? input.topic,
    subtitle: o.titles[0]?.subtitle ?? "",
    altTitles: o.titles.slice(1, 3),
    level: input.level,
    totalMinutes: modules.reduce((n, m) => n + m.lessons.reduce((k, l) => k + l.minutes, 0), 0),
    lessonCount: modules.reduce((n, m) => n + m.lessons.length, 0),
    whoFor: o.whoFor,
    notFor: o.notFor,
    prerequisites: o.prerequisites,
    // el encabezado ya dice «Al terminar el curso podrás…»
    outcomes: o.outcomes.map((x) => {
      const t = x.replace(/^\s*al (terminar|finalizar) (el|este) curso,?\s*(podr[aá]s|sabr[aá]s)\s*/i, "").trim();
      return t.charAt(0).toUpperCase() + t.slice(1);
    }),
    transformation: { before: o.before, after: o.after },
    modules,
    finalProject: o.finalProject,
    quiz,
    description: ex.description,
    trailer: ex.trailer,
    keywords,
    monetization: ex.monetization,
    publishing: ex.publishing,
    model,
  };
  const list = await load();
  list.unshift(course);
  await save(list.slice(0, 50));
  return course;
}

/** Cambia el título elegido (de las alternativas) y lo guarda. */
export async function updateCourse(id: string, patch: Partial<Pick<Course, "title" | "subtitle">>) {
  const list = await load();
  const c = list.find((x) => x.id === id);
  if (!c) return null;
  if (patch.title) c.title = patch.title;
  if (patch.subtitle) c.subtitle = patch.subtitle;
  await save(list);
  return c;
}
