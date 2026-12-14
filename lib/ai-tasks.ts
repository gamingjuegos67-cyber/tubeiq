import { generateJSON, type Schema } from "./ai";
import { titleFit, type ChannelContext } from "./ai-context";
import { keywordIdeas, suggest } from "./keyword-ideas";

// Las cuatro funciones del asistente. Cada una manda a la IA el resumen
// real del canal y pide una respuesta con un esquema fijo.

export const SYSTEM = `Eres un estratega de YouTube experto en crecimiento y SEO para canales en español.
Trabajas para el creador de este canal. Reglas:
- Responde siempre en español neutro, con un tono directo y práctico.
- Basa cada recomendación en los DATOS DEL CANAL que te doy: cita el dato concreto (un título que funcionó, un patrón, una búsqueda).
- No inventes cifras ni datos que no estén en el contexto.
- Los títulos de YouTube tienen un máximo de 100 caracteres. Sigue los patrones de título que funcionan en este canal aunque contradigan consejos genéricos.
- Nada de clickbait engañoso: el título debe cumplir lo que promete el vídeo.`;

export const str = (description?: string): Schema => ({ type: "STRING", ...(description ? { description } : {}) });
export const obj = (properties: Record<string, Schema>, order: string[]): Schema => ({
  type: "OBJECT",
  properties,
  required: order,
  propertyOrdering: order,
});

export function withContext(ctx: ChannelContext, task: string): string {
  return `DATOS DEL CANAL\n${ctx.text}\n\nTAREA\n${task}`;
}

// ── Ideas de vídeo ──────────────────────────────────────────────────────

export interface VideoIdea {
  title: string;
  format: "largo" | "short";
  keyword: string;
  hook: string;
  why: string;
}

export async function videoIdeas(ctx: ChannelContext, topic?: string) {
  let research = "";
  if (topic?.trim()) {
    const ideas = await keywordIdeas(topic, {}).catch(() => []);
    if (ideas.length) {
      research =
        `\n\nBúsquedas reales del autocompletado de YouTube sobre "${topic}" (popularidad relativa 0-100):\n` +
        ideas
          .slice(0, 40)
          .map((i) => `- ${i.keyword} (${i.popularity})`)
          .join("\n");
    }
  }
  const task = `Propón 10 ideas de vídeo para este canal${topic ? ` sobre "${topic}"` : ""}.
Prioriza temas parecidos a los que ya superaron su media, búsquedas que traen vistas y huecos que el canal aún no ha cubierto.
Para cada idea: un título listo para publicar, el formato (largo o short), la búsqueda principal a la que apunta, la frase de gancho para los primeros 5 segundos y por qué debería funcionar según los datos.${research}`;

  const schema: Schema = obj(
    {
      ideas: {
        type: "ARRAY",
        items: obj(
          {
            title: str(),
            format: { type: "STRING", enum: ["largo", "short"] },
            keyword: str("búsqueda principal"),
            hook: str("frase de los primeros 5 segundos"),
            why: str("por qué, citando un dato del canal"),
          },
          ["title", "format", "keyword", "hook", "why"]
        ),
      },
    },
    ["ideas"]
  );
  const { data, model } = await generateJSON<{ ideas: VideoIdea[] }>({
    system: SYSTEM,
    prompt: withContext(ctx, task),
    schema,
  });
  return { ideas: data.ideas, model };
}

// ── Títulos ─────────────────────────────────────────────────────────────

export interface TitleSuggestion {
  title: string;
  why: string;
  /** encaje con los rasgos que funcionan en tu canal (1 = neutro) */
  fit: number;
  length: number;
}

export async function titleSuggestions(
  ctx: ChannelContext,
  input: { topic: string; current?: string; notes?: string; format?: "largo" | "short" }
) {
  const searches = await suggest(input.topic).catch(() => [] as string[]);
  const task = `Escribe 10 títulos para un vídeo ${input.format === "short" ? "Short" : "largo"} sobre: "${input.topic}".
${input.current ? `Título actual (mejóralo): "${input.current}"\n` : ""}${input.notes ? `Notas del creador sobre el vídeo: ${input.notes}\n` : ""}${
    searches.length
      ? `Así lo busca la gente en YouTube (autocompletado): ${searches.join(" | ")}\nIncluye la búsqueda más relevante de forma natural, cerca del principio.\n`
      : ""
  }Varía el enfoque: problema-solución, curiosidad, lista, comparación, resultado concreto. Aplica los patrones que AYUDAN en este canal y evita los que PERJUDICAN.
Para cada título explica en una frase qué patrón del canal aprovecha.`;

  const schema: Schema = obj(
    { titles: { type: "ARRAY", items: obj({ title: str(), why: str() }, ["title", "why"]) } },
    ["titles"]
  );
  const { data, model } = await generateJSON<{ titles: { title: string; why: string }[] }>({
    system: SYSTEM,
    prompt: withContext(ctx, task),
    schema,
  });
  const titles: TitleSuggestion[] = data.titles
    .map((t) => ({ ...t, title: t.title.trim(), fit: titleFit(t.title, ctx.lifts), length: t.title.trim().length }))
    .filter((t) => t.title.length > 0 && t.length <= 100)
    .sort((a, b) => b.fit - a.fit);
  return { titles, searches, model };
}

// ── Descripción, etiquetas y comentario fijado ──────────────────────────

export interface DescriptionResult {
  description: string;
  tags: string[];
  hashtags: string[];
  pinnedComment: string;
}

export async function descriptionFor(
  ctx: ChannelContext,
  input: { title: string; keyword?: string; notes?: string; links?: string }
) {
  const task = `Escribe la descripción de YouTube para el vídeo "${input.title}".
${input.keyword ? `Búsqueda principal: "${input.keyword}".\n` : ""}${input.notes ? `De qué trata el vídeo (notas del creador): ${input.notes}\n` : ""}${input.links ? `Enlaces que hay que incluir tal cual: ${input.links}\n` : ""}Estructura:
1. Las 2 primeras líneas (lo que se ve sin desplegar) deben contener la búsqueda principal y una promesa clara. Integra la búsqueda con una redacción natural y gramatical (puedes reordenarla o añadir preposiciones: "tutorial de Claude Code en español", nunca "aprende claude code tutorial español").
2. Un párrafo que amplíe con sinónimos y búsquedas relacionadas, sin rellenar con palabras clave.
3. Si hay enlaces, un bloque con ellos.
4. Una llamada a suscribirse breve.
No inventes enlaces ni capítulos con tiempos. Máximo 1500 caracteres.
Además: 12-15 etiquetas (de la más específica a la más general, sin #), 3 hashtags y un comentario fijado que invite a comentar con una pregunta.`;

  const schema: Schema = obj(
    {
      description: str(),
      tags: { type: "ARRAY", items: str() },
      hashtags: { type: "ARRAY", items: str("empieza por #") },
      pinnedComment: str(),
    },
    ["description", "tags", "hashtags", "pinnedComment"]
  );
  const { data, model } = await generateJSON<DescriptionResult>({
    system: SYSTEM,
    prompt: withContext(ctx, task),
    schema,
    quality: "fast",
  });
  return { ...data, model };
}

// ── Coach ───────────────────────────────────────────────────────────────

export interface CoachAction {
  priority: "alta" | "media" | "baja";
  title: string;
  detail: string;
  evidence: string;
}

export interface CoachResult {
  summary: string;
  strengths: string[];
  actions: CoachAction[];
  nextVideos: { title: string; why: string }[];
}

export async function coach(ctx: ChannelContext) {
  const task = `Analiza el canal como un consultor y dime qué hacer esta semana para crecer.
- summary: diagnóstico en 2-3 frases.
- strengths: 3 cosas que el canal hace bien (con el dato).
- actions: 5 acciones concretas ordenadas por impacto, cada una con prioridad, qué hacer exactamente y el dato del canal que la justifica.
- nextVideos: los 3 próximos vídeos que publicarías, con título listo y por qué.`;

  const schema: Schema = obj(
    {
      summary: str(),
      strengths: { type: "ARRAY", items: str() },
      actions: {
        type: "ARRAY",
        items: obj(
          {
            priority: { type: "STRING", enum: ["alta", "media", "baja"] },
            title: str("la acción en pocas palabras"),
            detail: str("qué hacer exactamente"),
            evidence: str("dato del canal que lo justifica"),
          },
          ["priority", "title", "detail", "evidence"]
        ),
      },
      nextVideos: { type: "ARRAY", items: obj({ title: str(), why: str() }, ["title", "why"]) },
    },
    ["summary", "strengths", "actions", "nextVideos"]
  );
  const { data, model } = await generateJSON<CoachResult>({
    system: SYSTEM,
    prompt: withContext(ctx, task),
    schema,
  });
  return { ...data, model };
}
