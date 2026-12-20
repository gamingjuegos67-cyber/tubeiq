import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { generateJSON, type Schema } from "./ai";
import { obj, str } from "./ai-tasks";
import { getChannelVideos, type ChannelVideo } from "./channel-videos";
import { getAccessToken } from "./google-auth";
import { titleWords } from "./title-features";
import { yt } from "./youtube";

// Bandeja de comentarios: los comentarios de tus vídeos que aún no has
// respondido, respuestas sugeridas por la IA (con enlace a otro vídeo tuyo
// si ahí está la solución) y envío a YouTube cuando tú lo confirmas.

export interface PendingComment {
  /** id del comentario principal (es el parentId de la respuesta) */
  id: string;
  videoId: string;
  videoTitle: string;
  author: string;
  text: string;
  likes: number;
  publishedAt: string;
  replies: number;
  question: boolean;
}

export interface RelatedVideo {
  id: string;
  title: string;
}

export interface ReplyOption {
  /** texto de la respuesta, sin el enlace */
  reply: string;
  link: RelatedVideo | null;
}

export interface Draft {
  id: string;
  action: "responder" | "ignorar";
  reason: string;
  /** la primera sin enlace y, si hay un vídeo tuyo que ayuda, otra con enlace */
  options: ReplyOption[];
  /** índice de la opción recomendada */
  best: number;
}

const STATE = path.join(process.cwd(), "data", "comments.json");

interface State {
  sent: Record<string, { at: string; text: string }>;
  ignored: string[];
}

async function loadState(): Promise<State> {
  try {
    const s = JSON.parse(await readFile(STATE, "utf8")) as Partial<State>;
    return { sent: s.sent ?? {}, ignored: s.ignored ?? [] };
  } catch {
    return { sent: {}, ignored: [] };
  }
}

async function saveState(s: State) {
  await mkdir(path.dirname(STATE), { recursive: true });
  await writeFile(STATE, JSON.stringify(s, null, 2), "utf8");
}

export async function ignoreComment(id: string) {
  const s = await loadState();
  if (!s.ignored.includes(id)) s.ignored.push(id);
  await saveState(s);
}

interface Thread {
  id: string;
  snippet: {
    videoId: string;
    totalReplyCount: number;
    topLevelComment: {
      id: string;
      snippet: {
        authorDisplayName: string;
        authorChannelId?: { value: string };
        textOriginal: string;
        likeCount: number;
        publishedAt: string;
      };
    };
  };
  replies?: { comments: { snippet: { authorChannelId?: { value: string } } }[] };
}

const QUESTION = /\?|¿|\b(c[oó]mo|qu[eé]|cu[aá]l|d[oó]nde|cu[aá]ndo|por qu[eé]|se puede|funciona|sirve|ayuda|no me)\b/i;

/** Comentarios sin respuesta tuya, del más reciente al más antiguo. */
export async function getPendingComments(opts: { videoId?: string; pages?: number } = {}): Promise<PendingComment[]> {
  const own = process.env.YOUTUBE_CHANNEL_ID;
  if (!own) throw new Error("Configura YOUTUBE_CHANNEL_ID");
  const [state, videos] = await Promise.all([loadState(), getChannelVideos().catch(() => null)]);
  const titles = new Map((videos ?? []).map((v) => [v.id, v.title]));

  const threads: Thread[] = [];
  let pageToken = "";
  for (let p = 0; p < (opts.pages ?? 3); p++) {
    const params: Record<string, string> = {
      part: "snippet,replies",
      maxResults: "100",
      order: "time",
      textFormat: "plainText",
      ...(opts.videoId ? { videoId: opts.videoId } : { allThreadsRelatedToChannelId: own }),
    };
    if (pageToken) params.pageToken = pageToken;
    const res = await yt<{ items: Thread[]; nextPageToken?: string }>("commentThreads", params);
    threads.push(...res.items);
    if (!res.nextPageToken) break;
    pageToken = res.nextPageToken;
  }

  return threads
    .filter((t) => {
      const top = t.snippet.topLevelComment;
      if (top.snippet.authorChannelId?.value === own) return false;
      if (state.sent[top.id] || state.ignored.includes(top.id)) return false;
      const ownReply = t.replies?.comments.some((c) => c.snippet.authorChannelId?.value === own);
      return !ownReply;
    })
    .map((t) => {
      const s = t.snippet.topLevelComment.snippet;
      return {
        id: t.snippet.topLevelComment.id,
        videoId: t.snippet.videoId,
        videoTitle: titles.get(t.snippet.videoId) ?? "",
        author: s.authorDisplayName,
        text: s.textOriginal,
        likes: s.likeCount,
        publishedAt: s.publishedAt,
        replies: t.snippet.totalReplyCount,
        question: QUESTION.test(s.textOriginal),
      };
    });
}

/** Puntúa tus vídeos por palabras en común con el comentario (para ordenar el catálogo). */
function overlapScore(text: string, v: ChannelVideo): number {
  const want = new Set(titleWords(text));
  if (!want.size) return 0;
  return titleWords(v.title).filter((w) => want.has(w)).length;
}

const SYSTEM = `Eres el creador de un canal de YouTube en español respondiendo a tus comentarios.
Reglas:
- Tono cercano y natural, tuteo, como lo diría el propio creador. Máximo 3 frases. Sin «¡Hola!» repetitivo, sin firmar, sin hashtags.
- Si es una pregunta, respóndela de verdad con lo que sabes del vídeo. Si no sabes la respuesta con seguridad, no la inventes: di que lo revisas o pide un detalle.
- No afirmes nada que no puedas comprobar: no ves el vídeo ni lo que vio la persona (no confirmes «¡esa es!», resultados o datos que no estén en el comentario o el título). Tampoco digas que algo está «en la descripción», «en el comentario fijado» o «en el enlace» si no lo sabes.
- Escribe DOS respuestas para cada comentario:
  · plain: respuesta completa SIN mencionar otro vídeo.
  · linked: la MISMA respuesta que plain (puedes acortarla un poco) y al final una frase que invita a ver un vídeo del canal que trata ese tema más a fondo, diciendo de qué va (p. ej. «Si quieres ir más a fondo, aquí te enseño paso a paso a hacer tu primera venta»). Nunca sustituyas la respuesta por un simple «míralo aquí». Solo si en el CATÁLOGO hay un vídeo que de verdad trata lo que pregunta o comenta (por ejemplo, si pregunta cómo hacer su primera venta en Hotmart, un vídeo sobre vender en Hotmart). Pon su clave en linkKey. Nunca uses el vídeo donde se comentó ni inventes claves. Si ninguno encaja, linkKey y linked vacíos.
- best: "linked" si el vídeo enlazado ayuda de verdad a la persona; "plain" si no hace falta.
- No pongas enlaces ni URLs en el texto: el enlace se añade aparte.
- action "ignorar" para spam, insultos, autopromoción o comentarios que no necesitan respuesta (un emoji suelto). Un simple «gracias» sí se responde con una frase breve. Si action es "responder", plain nunca puede quedar vacío.`;

const CATALOG_MAX = 250;

export async function draftReplies(
  comments: { id: string; videoId: string; videoTitle: string; text: string; author: string }[],
  voice?: string
): Promise<Draft[]> {
  const videos = (await getChannelVideos().catch(() => null)) ?? [];
  const byId = new Map(videos.map((v) => [v.id, v.title]));

  // Catálogo de tus vídeos con claves cortas (v1, v2…) para que la IA no
  // invente ids. Primero los que comparten palabras con los comentarios,
  // luego el resto por vistas.
  const allText = comments.map((c) => c.text).join(" ");
  const catalog = [...videos]
    .sort((a, b) => overlapScore(allText, b) - overlapScore(allText, a) || b.views - a.views)
    .slice(0, CATALOG_MAX);
  const keyOf = new Map(catalog.map((v, i) => [`v${i + 1}`, v]));

  const prompt =
    (voice?.trim() ? `VOZ DEL CREADOR:\n${voice.trim()}\n\n` : "") +
    `CATÁLOGO DE VÍDEOS DEL CANAL (clave: título):\n` +
    catalog.map((v, i) => `v${i + 1}: ${v.title}${v.kind === "short" ? " [Short]" : ""}`).join("\n") +
    `\n\nEscribe las respuestas a cada comentario.\n\n` +
    comments
      .map(
        (c) => `### Comentario ${c.id}
Vídeo donde se comentó: "${c.videoTitle || byId.get(c.videoId) || "(sin título)"}"
Autor: ${c.author}
Comentario: """${c.text.slice(0, 1500)}"""`
      )
      .join("\n\n");

  const schema: Schema = obj(
    {
      replies: {
        type: "ARRAY",
        items: obj(
          {
            id: str("id del comentario"),
            action: { type: "STRING", enum: ["responder", "ignorar"] },
            reason: str("por qué, en pocas palabras"),
            plain: str("respuesta sin enlace"),
            linkKey: str("clave del catálogo (v12) o vacío"),
            linked: str("respuesta que invita a ver ese vídeo, o vacío"),
            best: { type: "STRING", enum: ["plain", "linked"] },
          },
          ["id", "action", "reason", "plain", "linkKey", "linked", "best"]
        ),
      },
    },
    ["replies"]
  );
  const { data } = await generateJSON<{
    replies: {
      id: string;
      action: "responder" | "ignorar";
      reason: string;
      plain: string;
      linkKey: string;
      linked: string;
      best: "plain" | "linked";
    }[];
  }>({ system: SYSTEM, prompt, schema, quality: "best", timeoutMs: 60_000 });

  const clean = (t: string) => t.replace(/https?:\/\/\S+/g, "").trim();
  return comments.map((c) => {
    const r = data.replies.find((x) => x.id === c.id);
    if (!r) return { id: c.id, action: "responder", reason: "La IA no lo respondió", options: [{ reply: "", link: null }], best: 0 };
    const options: ReplyOption[] = [{ reply: clean(r.plain), link: null }];
    // el enlace solo vale si es una clave del catálogo y no es el mismo vídeo
    const v = keyOf.get(r.linkKey.trim().toLowerCase());
    if (v && v.id !== c.videoId && clean(r.linked)) {
      options.push({ reply: clean(r.linked), link: { id: v.id, title: v.title } });
    }
    const best = r.best === "linked" && options.length > 1 ? 1 : 0;
    return { id: c.id, action: r.action, reason: r.reason, options, best };
  });
}

export function composeReply(reply: string, link: RelatedVideo | null): string {
  return link ? `${reply}\n👉 ${link.title}: https://youtu.be/${link.id}` : reply;
}

export class SendError extends Error {
  constructor(
    message: string,
    public status = 502,
    public reconnect = false
  ) {
    super(message);
  }
}

/** Publica la respuesta en YouTube como tu canal. */
export async function sendReply(refreshToken: string, parentId: string, text: string) {
  const body = text.trim();
  if (!body) throw new SendError("La respuesta está vacía", 400);
  if (body.length > 10000) throw new SendError("La respuesta es demasiado larga", 400);
  const token = await getAccessToken(refreshToken);
  const res = await fetch("https://www.googleapis.com/youtube/v3/comments?part=snippet", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ snippet: { parentId, textOriginal: body } }),
    cache: "no-store",
  });
  if (!res.ok) {
    const t = await res.text();
    if (res.status === 401 || (res.status === 403 && /insufficient|scope/i.test(t))) {
      throw new SendError("Falta el permiso para responder comentarios. Vuelve a conectar Google.", 403, true);
    }
    if (res.status === 403) throw new SendError("YouTube no permite responder a este comentario.", 403);
    if (res.status === 404) throw new SendError("El comentario ya no existe.", 404);
    throw new SendError(`YouTube devolvió ${res.status} al enviar`, 502);
  }
  const json = (await res.json()) as { id: string };
  const s = await loadState();
  s.sent[parentId] = { at: new Date().toISOString(), text: body };
  await saveState(s);
  return { id: json.id };
}
