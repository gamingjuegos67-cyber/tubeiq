import { generateJSON, type Schema } from "./ai";
import { titleFit, type ChannelContext } from "./ai-context";
import { obj, str, SYSTEM, withContext } from "./ai-tasks";
import { formulasForPrompt, scoreHook, type HookScore } from "./hooks";
import { keywordIdeas, suggest } from "./keyword-ideas";
import { researchNiche } from "./niche";
import { lintTitle, STOP, words, type TitleLint } from "./title-lint";

// Pack completo de un vídeo, por etapas:
//   1. suggest   → ideas que valga la pena grabar, validadas con datos
//   2. packaging → títulos + texto de miniatura revisados juntos, ganchos puntuados
//   3. script    → guion por bloques, duración, capítulos y Shorts
//   4. seo       → descripción, etiquetas, hashtags, comentario fijado y prueba de búsquedas
// Inspirado en el método de youtube-agent-skill (MIT): el título y la
// miniatura son una unidad, el gancho son los primeros 15 s y nunca se
// inventan cifras.

export type Format = "largo" | "short";

const RULES = `
- Nunca inventes cifras, resultados ni testimonios. Donde haga falta un dato que el creador debe aportar escribe [DATO: qué dato].
- Un número, un nombre o una fecha concreta valen más que cualquier adjetivo.
- Todo debe ser ORIGINAL de este creador: nunca copies ni parafrasees de cerca títulos, guiones o miniaturas de otros canales. Los vídeos ajenos solo sirven para entender qué patrón funciona.`;

/** Parecido entre dos títulos (0-1) por palabras significativas. */
export function similarity(a: string, b: string): number {
  const sig = (t: string) => new Set(words(t).filter((w) => w.length > 2 && !STOP.has(w)));
  const A = sig(a);
  const B = sig(b);
  if (!A.size || !B.size) return 0;
  const inter = [...A].filter((w) => B.has(w)).length;
  return inter / Math.min(A.size, B.size);
}

/** Por encima de esto un título se considera copia del original. */
export const COPY_THRESHOLD = 0.7;

function voiceBlock(voice?: string) {
  return voice?.trim()
    ? `\n\nVOZ DEL CREADOR (escribe como habla él, respeta sus expresiones y lo que nunca diría):\n${voice.trim()}`
    : "";
}

const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));

// ── 1. Sugerir ideas que valga la pena grabar ───────────────────────────

export interface PackIdea {
  title: string;
  format: Format;
  keyword: string;
  angle: string;
  evidence: string;
  effort: "baja" | "media" | "alta";
  /** opinión de la IA, 0-100 */
  worth: number;
  /** 0-100 según el autocompletado de YouTube */
  demand: number;
  /** búsquedas reales relacionadas con la keyword */
  searches: string[];
  fit: number;
  /** nota final 0-100 */
  score: number;
  verdict: "GRÁBALO" | "CON CAMBIOS" | "DESCARTA";
}

export async function suggestIdeas(ctx: ChannelContext, input: { topic?: string; voice?: string }) {
  const topic = input.topic?.trim();
  let research = "";
  if (topic) {
    const [ideas, niche] = await Promise.all([
      keywordIdeas(topic, {}).catch(() => []),
      researchNiche(topic, "outliers").catch(() => null),
    ]);
    if (ideas.length) {
      research += `\n\nBúsquedas reales del autocompletado sobre "${topic}" (popularidad 0-100; "sin vídeo" = el canal aún no lo cubre):\n${ideas
        .slice(0, 40)
        .map((i) => `- ${i.keyword} (${i.popularity}${i.covered ? "" : ", sin vídeo"})`)
        .join("\n")}`;
    }
    const outliers = niche?.videos.filter((v) => (v.outlier ?? 0) >= 2).slice(0, 10) ?? [];
    if (outliers.length) {
      research += `\n\nVídeos del nicho que están superando a su canal (últimos 90 días):\n${outliers
        .map((v) => `- "${v.title}" — ${v.channelTitle} — ${v.outlier}× su media`)
        .join("\n")}`;
    }
  }

  const task = `Propón 6 ideas de vídeo${topic ? ` sobre "${topic}"` : ""} que de verdad valga la pena grabar para este canal.
Una idea vale la pena si cumple al menos dos: la gente la busca (autocompletado o búsquedas del canal), algo parecido ya superó su media en este canal o en el nicho, o el canal aún no la ha cubierto.
Descarta ideas genéricas que cualquiera podría hacer: cada una necesita un ángulo propio.
Para cada idea: título provisional, formato, la búsqueda principal (tal como la escribe la gente), el ángulo diferente, la prueba (cita el dato concreto del contexto), el esfuerzo de producción y tu nota de 0 a 100 de cuánto merece la pena grabarla.${RULES}${research}${voiceBlock(input.voice)}`;

  const schema: Schema = obj(
    {
      ideas: {
        type: "ARRAY",
        items: obj(
          {
            title: str(),
            format: { type: "STRING", enum: ["largo", "short"] },
            keyword: str("búsqueda principal, en minúsculas, como la escribe la gente"),
            angle: str("qué la hace distinta de lo que ya existe"),
            evidence: str("el dato concreto del contexto que la respalda"),
            effort: { type: "STRING", enum: ["baja", "media", "alta"] },
            worth: { type: "INTEGER", description: "0-100" },
          },
          ["title", "format", "keyword", "angle", "evidence", "effort", "worth"]
        ),
      },
    },
    ["ideas"]
  );
  const { data, model } = await generateJSON<{ ideas: Omit<PackIdea, "demand" | "searches" | "fit" | "score" | "verdict">[] }>({
    system: SYSTEM,
    prompt: withContext(ctx, task),
    schema,
  });

  // Validación con datos: ¿la búsqueda principal existe en el autocompletado?
  const ideas: PackIdea[] = await Promise.all(
    data.ideas.slice(0, 8).map(async (i) => {
      const keyword = i.keyword.trim().toLowerCase();
      const searches = await suggest(keyword).catch(() => [] as string[]);
      const exact = searches.some((s) => s.toLowerCase() === keyword);
      const demand = clamp(searches.length * 9 + (exact ? 10 : 0), 0, 100);
      const fit = titleFit(i.title, ctx.lifts);
      const worth = clamp(Math.round(i.worth), 0, 100);
      const score = Math.round(0.45 * worth + 0.35 * demand + 0.2 * clamp(fit * 50, 0, 100));
      const verdict: PackIdea["verdict"] =
        score >= 65 && demand >= 30 ? "GRÁBALO" : score >= 50 ? "CON CAMBIOS" : "DESCARTA";
      return { ...i, keyword, worth, searches: searches.slice(0, 6), demand, fit, score, verdict };
    })
  );
  ideas.sort((a, b) => b.score - a.score);
  return { ideas, model };
}

// ── 2. Empaquetado: título + miniatura + ganchos ────────────────────────

export interface PackInput {
  idea: string;
  format: Format;
  keyword?: string;
  notes?: string;
  voice?: string;
}

export interface PackTitle {
  title: string;
  thumb: string;
  why: string;
  lint: TitleLint;
  fit: number;
  score: number;
}

export interface ThumbConcept {
  text: string;
  expression: string;
  framing: string;
  background: string;
  why: string;
}

export interface PackHook extends HookScore {
  keep: boolean;
}

export async function packaging(ctx: ChannelContext, input: PackInput) {
  const searches = input.keyword ? await suggest(input.keyword).catch(() => [] as string[]) : [];
  const task = `Empaqueta este vídeo ${input.format === "short" ? "Short (vertical, menos de 60 s)" : "largo"}.
Idea: ${input.idea}
${input.keyword ? `Búsqueda principal: "${input.keyword}"\n` : ""}${searches.length ? `Así lo busca la gente (autocompletado): ${searches.join(" | ")}\n` : ""}${input.notes ? `Notas del creador: ${input.notes}\n` : ""}
TÍTULO Y MINIATURA son una sola unidad:
- 10 títulos con enfoques distintos (problema-solución, resultado concreto, comparación, error, lista, historia). Ideal ≤60 caracteres; lo importante en los primeros 40. Máximo 2 palabras en MAYÚSCULAS. La búsqueda principal, de forma natural y cerca del principio, en la mayoría.
- Para cada título, el texto de su miniatura: máximo 3 palabras y que NO repita ninguna palabra del título (añade lo que el título no dice: la emoción, el resultado, la tensión).
- 3 conceptos de miniatura: texto (≤3 palabras), expresión de la cara, encuadre, fondo y por qué funciona.
GANCHO (los primeros 15 segundos, lo que se dice en voz alta):
- 5 ganchos, cada uno con una fórmula distinta de esta lista, de 9 a 28 palabras, que hablen de «tú», digan qué se juega el espectador y abran una pregunta sin responderla:
${formulasForPrompt()}
BÚSQUEDAS: las 3 búsquedas concretas que este vídeo debería ganar en YouTube.${RULES}${voiceBlock(input.voice)}`;

  const schema: Schema = obj(
    {
      titles: { type: "ARRAY", items: obj({ title: str(), thumb: str("texto de miniatura, ≤3 palabras"), why: str() }, ["title", "thumb", "why"]) },
      thumbnails: {
        type: "ARRAY",
        items: obj(
          { text: str(), expression: str(), framing: str(), background: str(), why: str() },
          ["text", "expression", "framing", "background", "why"]
        ),
      },
      hooks: { type: "ARRAY", items: obj({ hook: str(), formula: str() }, ["hook", "formula"]) },
      queries: { type: "ARRAY", items: str() },
    },
    ["titles", "thumbnails", "hooks", "queries"]
  );
  const { data, model } = await generateJSON<{
    titles: { title: string; thumb: string; why: string }[];
    thumbnails: ThumbConcept[];
    hooks: { hook: string; formula: string }[];
    queries: string[];
  }>({ system: SYSTEM, prompt: withContext(ctx, task), schema });

  const titles: PackTitle[] = data.titles
    .filter((t) => t.title.trim() && t.title.trim().length <= 100)
    .map((t) => {
      const lint = lintTitle(t.title, t.thumb);
      const fit = titleFit(t.title, ctx.lifts);
      return { title: lint.title, thumb: t.thumb.trim(), why: t.why, lint, fit, score: Math.min(100, Math.round(lint.score * clamp(fit, 0.7, 1.4))) };
    })
    .sort((a, b) => b.score - a.score);

  const hooks: PackHook[] = data.hooks
    .filter((h) => h.hook.trim())
    .map((h) => ({ ...scoreHook(h.hook), keep: false }))
    .sort((a, b) => b.verdict - a.verdict);
  hooks.slice(0, 2).forEach((h) => (h.keep = true));

  return { titles, thumbnails: data.thumbnails.slice(0, 3), hooks, queries: data.queries.slice(0, 3), searches, model };
}

// ── 3. Guion ────────────────────────────────────────────────────────────

const WPM = 150;
const SECTIONS = ["gancho", "giro", "cuerpo", "entrega", "cierre"] as const;

export interface Beat {
  section: (typeof SECTIONS)[number];
  label: string;
  say: string;
  onScreen: string;
  start: number;
  seconds: number;
}

export interface ShortCut {
  title: string;
  firstLine: string;
  fromBeat: string;
  why: string;
}

export const mmss = (s: number) =>
  `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.round(s % 60)).padStart(2, "0")}`;

interface WordPlan {
  gancho: number;
  giro: number;
  body: number;
  bodyBlocks: number;
  entrega: number;
  cierre: number;
}

/** Reparte las palabras del guion entre los bloques. */
function wordBudget(short: boolean, target: number): WordPlan {
  if (short) return { gancho: 20, giro: 15, body: 40, bodyBlocks: 1, entrega: 25, cierre: 12 };
  const gancho = 40;
  const giro = Math.round(clamp(target * 0.06, 50, 120));
  const entrega = Math.round(clamp(target * 0.12, 80, 400));
  const cierre = 35;
  const rest = Math.max(200, target - gancho - giro - entrega - cierre);
  // un bloque de cuerpo cada ~1,5 min (225 palabras), entre 3 y 12
  const bodyBlocks = Math.round(clamp(rest / 225, 3, 12));
  return { gancho, giro, body: Math.round(rest / bodyBlocks), bodyBlocks, entrega, cierre };
}

/** Reescribe más largos los bloques que se quedaron cortos (en el sitio). */
async function lengthen(
  ctx: ChannelContext,
  input: PackInput & { title: string },
  beats: Omit<Beat, "start" | "seconds">[],
  plan: WordPlan,
  missing: number
) {
  const goal = (b: { section: string }) =>
    b.section === "cuerpo" ? plan.body : b.section === "entrega" ? plan.entrega : b.section === "giro" ? plan.giro : 0;
  const short = beats
    .map((b, i) => ({ i, b, have: words(b.say).length, want: goal(b) }))
    .filter((x) => x.want && x.have < x.want * 0.9);
  if (!short.length) return;
  // reparte lo que falta entre los bloques cortos, sin pasarse del doble
  const extra = Math.ceil(missing / short.length);
  const task = `Este guion para el vídeo "${input.title}" se ha quedado corto. Reescribe SOLO los bloques indicados para que sean más largos: más detalle, los pasos completos, ejemplos concretos, errores típicos y cómo evitarlos, y transiciones naturales. Mantén el tono, lo que ya dicen y el orden. Nada de relleno ni repeticiones.
${input.notes ? `Notas del creador: ${input.notes}
` : ""}
Guion completo (para contexto):
${beats.map((b, i) => `[${i}] ${b.section} — ${b.label}: ${b.say}`).join("\n")}

Bloques a alargar:
${short.map((x) => `- índice ${x.i} («${x.b.label}»): tiene ${x.have} palabras, escribe unas ${Math.max(x.want, x.have + extra)}`).join("\n")}
Devuelve cada bloque con su índice, el nuevo "say" y el "onScreen" actualizado.${RULES}${voiceBlock(input.voice)}`;
  const schema: Schema = obj(
    {
      beats: {
        type: "ARRAY",
        items: obj({ index: { type: "INTEGER" }, say: str(), onScreen: str() }, ["index", "say", "onScreen"]),
      },
    },
    ["beats"]
  );
  try {
    const { data } = await generateJSON<{ beats: { index: number; say: string; onScreen: string }[] }>({
      system: SYSTEM,
      prompt: withContext(ctx, task),
      schema,
    });
    for (const r of data.beats) {
      const b = beats[r.index];
      // solo se acepta si de verdad es más largo
      if (b && short.some((x) => x.i === r.index) && words(r.say).length > words(b.say).length) {
        b.say = r.say;
        if (r.onScreen.trim()) b.onScreen = r.onScreen;
      }
    }
  } catch {
    // si falla la segunda pasada, se queda el guion que ya hay
  }
}

export async function script(
  ctx: ChannelContext,
  input: PackInput & { title: string; hook: string; minutes?: number }
) {
  const short = input.format === "short";
  const minutes = short ? 0.75 : clamp(input.minutes ?? 8, 3, 30);
  const targetWords = Math.round(minutes * WPM);
  const plan = wordBudget(short, targetWords);
  const task = `Escribe el guion completo de este vídeo ${short ? "Short (vertical, 30-55 s)" : "largo"} para decirlo a cámara.
Título: "${input.title}"
Idea: ${input.idea}
Gancho elegido (empieza exactamente con él): "${input.hook}"
${input.notes ? `Notas del creador: ${input.notes}\n` : ""}Duración: ${short ? "30-55 segundos" : `${minutes} minutos`}. Extensión OBLIGATORIA: unas ${targetWords} palabras habladas en total (${WPM} palabras por minuto). Un guion más corto no sirve: escribe todo lo que se dice, palabra por palabra, no un resumen.
Estructura por bloques, en este orden, con estas palabras aproximadas en "say":
1. gancho (~${plan.gancho} palabras): empieza con el gancho elegido, palabra por palabra.
2. giro (~${plan.giro} palabras): por qué quedarse; nada de «hola, bienvenidos» ni pedir la suscripción.
3. cuerpo: ${plan.bodyBlocks} bloques de ~${plan.body} palabras cada uno, cada uno con una idea, los pasos o el razonamiento completos, un ejemplo concreto y una mini-recompensa que empuje al siguiente.
4. entrega (~${plan.entrega} palabras): cumple la promesa del título de forma explícita.
5. cierre (~${plan.cierre} palabras): una sola petición (un vídeo siguiente o un comentario), sin despedidas largas.
En cada bloque: label (título corto del bloque, sirve como capítulo), say (lo que se dice, natural, frases cortas) y onScreen (qué se ve: B-roll, pantalla, texto en pantalla).
${short ? "" : "Además, 3 Shorts que salgan de este guion: cada uno con un título, una primera frase NUEVA que funcione sin contexto, el bloque del que sale y por qué."}${RULES}${voiceBlock(input.voice)}`;

  const schema: Schema = obj(
    {
      beats: {
        type: "ARRAY",
        items: obj(
          { section: { type: "STRING", enum: [...SECTIONS] }, label: str(), say: str(), onScreen: str() },
          ["section", "label", "say", "onScreen"]
        ),
      },
      shorts: {
        type: "ARRAY",
        items: obj({ title: str(), firstLine: str(), fromBeat: str(), why: str() }, ["title", "firstLine", "fromBeat", "why"]),
      },
    },
    ["beats", "shorts"]
  );
  const { data, model } = await generateJSON<{ beats: Omit<Beat, "start" | "seconds">[]; shorts: ShortCut[] }>({
    system: SYSTEM,
    prompt: withContext(ctx, task),
    schema,
  });

  // Los modelos se quedan cortos con los guiones largos: si falta más de un
  // 8 %, se alargan los bloques que se quedaron por debajo de su objetivo.
  if (!short) {
    for (let pass = 0; pass < 2; pass++) {
      const total = data.beats.reduce((n, b) => n + words(b.say).length, 0);
      if (total >= targetWords * 0.92) break;
      await lengthen(ctx, input, data.beats, plan, targetWords - total);
    }
  }

  let t = 0;
  const beats: Beat[] = data.beats.map((b) => {
    const seconds = Math.max(3, Math.round((words(b.say).length / WPM) * 60));
    const beat = { ...b, start: t, seconds };
    t += seconds;
    return beat;
  });
  const runtime = t;
  const wordCount = beats.reduce((n, b) => n + words(b.say).length, 0);

  // Capítulos: el primero en 00:00, cada uno de al menos 10 s y como mínimo 3.
  let chapters: { start: number; title: string }[] = [];
  if (!short) {
    for (const b of beats) {
      if (chapters.length === 0) {
        chapters.push({ start: 0, title: b.section === "gancho" ? "Introducción" : b.label });
        continue;
      }
      if (b.section === "giro") continue;
      const last = chapters[chapters.length - 1];
      if (b.start - last.start < 10) continue;
      chapters.push({ start: b.start, title: b.label });
    }
    if (chapters.length < 3) chapters = [];
  }

  return { beats, runtime, wordCount, targetSeconds: Math.round(minutes * 60), chapters, shorts: short ? [] : data.shorts.slice(0, 3), model };
}

// ── 4. SEO ──────────────────────────────────────────────────────────────

export interface QueryCheck {
  query: string;
  inTitle: boolean;
  inTop: boolean;
}

function covers(text: string, query: string): boolean {
  const have = new Set(words(text));
  const need = words(query).filter((w) => w.length > 2 && !STOP.has(w));
  if (!need.length) return false;
  return need.filter((w) => have.has(w)).length / need.length >= 0.75;
}

export async function seo(
  ctx: ChannelContext,
  input: PackInput & { title: string; queries: string[]; chapters: { start: number; title: string }[]; links?: string }
) {
  const task = `Escribe el SEO del vídeo "${input.title}".
Idea: ${input.idea}
${input.keyword ? `Búsqueda principal: "${input.keyword}"\n` : ""}Búsquedas que debe ganar: ${input.queries.map((q) => `"${q}"`).join(", ")}
${input.notes ? `Notas del creador: ${input.notes}\n` : ""}${input.links ? `Enlaces que hay que incluir tal cual: ${input.links}\n` : ""}
- aboveFold: las 2 primeras líneas de la descripción (lo que se ve sin desplegar). Deben contener las búsquedas de forma natural y gramatical y una promesa clara.
- body: 1-2 párrafos que amplíen con sinónimos y búsquedas relacionadas${input.links ? " y el bloque de enlaces" : ""}. No pongas capítulos ni marcas de tiempo (los añado yo). No inventes enlaces.
- tags: 12-15 etiquetas de la más específica a la más general, sin #.
- hashtags: 3, empiezan por #.
- pinnedComment: un comentario fijado que provoque respuestas con una pregunta concreta.${RULES}${voiceBlock(input.voice)}`;

  const schema: Schema = obj(
    {
      aboveFold: str(),
      body: str(),
      tags: { type: "ARRAY", items: str() },
      hashtags: { type: "ARRAY", items: str() },
      pinnedComment: str(),
    },
    ["aboveFold", "body", "tags", "hashtags", "pinnedComment"]
  );
  const { data, model } = await generateJSON<{
    aboveFold: string;
    body: string;
    tags: string[];
    hashtags: string[];
    pinnedComment: string;
  }>({ system: SYSTEM, prompt: withContext(ctx, task), schema, quality: "fast" });

  // Etiquetas: sin duplicados, máximo 15 y 500 caracteres en total.
  const tags: string[] = [];
  let chars = 0;
  for (const raw of data.tags) {
    const tag = raw.replace(/^#/, "").trim();
    if (!tag || tags.some((x) => x.toLowerCase() === tag.toLowerCase())) continue;
    if (tags.length >= 15 || chars + tag.length + 1 > 500) break;
    tags.push(tag);
    chars += tag.length + 1;
  }
  const hashtags = data.hashtags
    .map((h) => "#" + h.replace(/^#/, "").replace(/\s+/g, ""))
    .filter((h) => h.length > 1)
    .slice(0, 3);

  const chapterBlock = input.chapters.length
    ? `\n\nCapítulos:\n${input.chapters.map((c) => `${mmss(c.start)} ${c.title}`).join("\n")}`
    : "";
  const description = `${data.aboveFold.trim()}\n\n${data.body.trim()}${chapterBlock}\n\n${hashtags.join(" ")}`.trim();

  const queryTest: QueryCheck[] = input.queries.map((q) => ({
    query: q,
    inTitle: covers(input.title, q),
    inTop: covers(data.aboveFold, q),
  }));

  return { description, aboveFold: data.aboveFold.trim(), body: data.body.trim(), tags, hashtags, pinnedComment: data.pinnedComment, queryTest, model };
}

// ── Remix de un vídeo ajeno que está funcionando ────────────────────────

export async function remix(
  ctx: ChannelContext,
  input: { title: string; channel: string; views?: number; outlier?: number | null; voice?: string }
) {
  const task = `Este vídeo de otro canal está funcionando: "${input.title}" de ${input.channel}${
    input.outlier ? ` (${input.outlier}× la media de su canal)` : ""
  }${input.views ? `, ${input.views} vistas` : ""}.
Adáptalo a ESTE canal sin copiarlo: identifica qué patrón lo hace funcionar (tema, promesa, tensión, formato) y aplícalo a lo que hace este canal.
- pattern: el patrón en una frase.
- titles: 5 títulos para este canal (ideal ≤60 caracteres, lo importante en los primeros 40), cada uno con su texto de miniatura (≤3 palabras, sin repetir palabras del título).
- thumbnail: un concepto de miniatura (texto, expresión, encuadre, fondo, por qué).
- idea: la idea del vídeo en una frase, lista para crear el pack.${RULES}${voiceBlock(input.voice)}`;

  const schema: Schema = obj(
    {
      pattern: str(),
      titles: { type: "ARRAY", items: obj({ title: str(), thumb: str() }, ["title", "thumb"]) },
      thumbnail: obj(
        { text: str(), expression: str(), framing: str(), background: str(), why: str() },
        ["text", "expression", "framing", "background", "why"]
      ),
      idea: str(),
    },
    ["pattern", "titles", "thumbnail", "idea"]
  );
  const { data, model } = await generateJSON<{
    pattern: string;
    titles: { title: string; thumb: string }[];
    thumbnail: ThumbConcept;
    idea: string;
  }>({ system: SYSTEM, prompt: withContext(ctx, task), schema, quality: "fast" });

  // fuera los que se parecen demasiado al vídeo original: inspiración, no copia
  const titles = data.titles
    .filter((t) => similarity(t.title, input.title) < COPY_THRESHOLD)
    .map((t) => ({ ...t, lint: lintTitle(t.title, t.thumb), fit: titleFit(t.title, ctx.lifts) }))
    .sort((a, b) => b.lint.score - a.lint.score);
  return { ...data, titles, model };
}
