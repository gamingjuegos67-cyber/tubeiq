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

export interface Draft {
  id: string;
  action: "responder" | "ignorar";
  reason: string;
  reply: string;
  link: RelatedVideo | null;
  /** texto final que se enviará (respuesta + enlace) */
  text: string;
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

/** Tus vídeos que más palabras comparten con el comentario (sin el propio). */
function related(text: string, videoTitle: string, videos: ChannelVideo[], exclude: string): RelatedVideo[] {
  const want = new Set([...titleWords(text), ...titleWords(videoTitle).slice(0, 3)]);
  if (!want.size) return [];
  return videos
    .filter((v) => v.id !== exclude)
    .map((v) => {
      const overlap = titleWords(v.title).filter((w) => want.has(w)).length;
      return { v, score: overlap + (overlap ? Math.min(1, (v.outlier ?? 0) / 5) : 0) };
    })
    .filter((x) => x.score >= 1)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map(({ v }) => ({ id: v.id, title: v.title }));
}

const SYSTEM = `Eres el creador de un canal de YouTube en español respondiendo a tus comentarios.
Reglas:
- Tono cercano y natural, tuteo, como lo diría el propio creador. Máximo 3 frases. Sin «¡Hola!» repetitivo, sin firmar, sin hashtags.
- Si es una pregunta, respóndela de verdad con lo que sabes del vídeo. Si no sabes la respuesta con seguridad, no la inventes: di que lo revisas o pide un detalle.
- No afirmes nada que no puedas comprobar: no ves el vídeo ni lo que vio la persona (no confirmes «¡esa es!», resultados o datos que no estén en el comentario o el título).
- Si action es "responder", reply nunca puede quedar vacío.
- Si la solución está en OTRO vídeo del canal, elige su id SOLO de la lista de vídeos candidatos y menciónalo en la respuesta («lo explico paso a paso en este vídeo»). Nunca inventes enlaces ni ids. Si ningún candidato encaja, deja linkVideoId vacío.
- No pongas enlaces en el texto de la respuesta: el enlace se añade aparte.
- action "ignorar" para spam, insultos, autopromoción o comentarios que no necesitan respuesta (un emoji suelto). Un simple «gracias» sí se responde con una frase breve.`;

export async function draftReplies(
  comments: { id: string; videoId: string; videoTitle: string; text: string; author: string }[],
  voice?: string
): Promise<Draft[]> {
  const videos = (await getChannelVideos().catch(() => null)) ?? [];
  const byId = new Map(videos.map((v) => [v.id, v.title]));
  const cands = new Map(comments.map((c) => [c.id, related(c.text, c.videoTitle, videos, c.videoId)]));

  const prompt =
    (voice?.trim() ? `VOZ DEL CREADOR:\n${voice.trim()}\n\n` : "") +
    `Escribe la respuesta a cada comentario.\n\n` +
    comments
      .map((c) => {
        const list = cands.get(c.id) ?? [];
        return `### Comentario ${c.id}
Vídeo donde se comentó: "${c.videoTitle || byId.get(c.videoId) || "(sin título)"}"
Autor: ${c.author}
Comentario: """${c.text.slice(0, 1500)}"""
Vídeos candidatos del canal para enlazar:
${list.length ? list.map((v) => `- ${v.id}: ${v.title}`).join("\n") : "- (ninguno)"}`;
      })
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
            reply: str("texto de la respuesta, sin enlaces"),
            linkVideoId: str("id de un vídeo candidato o vacío"),
          },
          ["id", "action", "reason", "reply", "linkVideoId"]
        ),
      },
    },
    ["replies"]
  );
  const { data } = await generateJSON<{
    replies: { id: string; action: "responder" | "ignorar"; reason: string; reply: string; linkVideoId: string }[];
  }>({ system: SYSTEM, prompt, schema, quality: "best" });

  return comments.map((c) => {
    const r = data.replies.find((x) => x.id === c.id);
    if (!r) return { id: c.id, action: "responder", reason: "La IA no lo respondió", reply: "", link: null, text: "" };
    // el enlace solo vale si es uno de los candidatos que le dimos
    const link = (cands.get(c.id) ?? []).find((v) => v.id === r.linkVideoId.trim()) ?? null;
    const reply = r.reply.replace(/https?:\/\/\S+/g, "").trim();
    return { id: c.id, action: r.action, reason: r.reason, reply, link, text: composeReply(reply, link) };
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
