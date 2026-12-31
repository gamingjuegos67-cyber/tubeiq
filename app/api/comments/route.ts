import { NextResponse, type NextRequest } from "next/server";
import { AiError, aiConfigured } from "@/lib/ai";
import { draftReplies, getPendingComments, ignoreComment, sendReply, SendError } from "@/lib/comments";
import { REFRESH_COOKIE } from "@/lib/google-auth";
import { apiKey } from "@/lib/youtube";

// Comentarios: GET ?video= → sin responder. POST { action: "draft" | "send" | "ignore" }.
export const maxDuration = 120;

const ID = /^[\w-]{6,60}$/;

export async function GET(request: NextRequest) {
  if (!apiKey()) return NextResponse.json({ error: "Configura YOUTUBE_API_KEY" }, { status: 400 });
  const video = request.nextUrl.searchParams.get("video") ?? undefined;
  if (video && !ID.test(video)) return NextResponse.json({ error: "Vídeo no válido" }, { status: 400 });
  try {
    const comments = await getPendingComments({ videoId: video });
    return NextResponse.json({ comments, canSend: Boolean(request.cookies.get(REFRESH_COOKIE)?.value) });
  } catch (err) {
    const msg = String((err as Error).message);
    if (msg.includes("commentsDisabled")) return NextResponse.json({ comments: [], canSend: false });
    console.error("Error en /api/comments:", err);
    return NextResponse.json({ error: "No se pudieron leer los comentarios" }, { status: 502 });
  }
}

interface Body {
  action?: string;
  comments?: { id: string; videoId: string; videoTitle: string; text: string; author: string }[];
  voice?: string;
  id?: string;
  text?: string;
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as Body;

  if (body.action === "draft") {
    if (!aiConfigured()) return NextResponse.json({ error: "Elige Claude en el menú o añade GEMINI_API_KEY en .env.local" }, { status: 400 });
    const list = (Array.isArray(body.comments) ? body.comments : [])
      .filter((c) => c && ID.test(c.id) && typeof c.text === "string")
      .slice(0, 15)
      .map((c) => ({
        id: c.id,
        videoId: String(c.videoId ?? ""),
        videoTitle: String(c.videoTitle ?? "").slice(0, 150),
        text: c.text.slice(0, 2000),
        author: String(c.author ?? "").slice(0, 80),
      }));
    if (!list.length) return NextResponse.json({ error: "No hay comentarios" }, { status: 400 });
    try {
      return NextResponse.json({ drafts: await draftReplies(list, typeof body.voice === "string" ? body.voice.slice(0, 2000) : undefined) });
    } catch (err) {
      if (err instanceof AiError) return NextResponse.json({ error: err.message }, { status: err.status });
      console.error("Error al sugerir respuestas:", err);
      return NextResponse.json({ error: "No se pudieron sugerir respuestas" }, { status: 502 });
    }
  }

  if (body.action === "ignore") {
    if (!body.id || !ID.test(body.id)) return NextResponse.json({ error: "Falta id" }, { status: 400 });
    await ignoreComment(body.id);
    return NextResponse.json({ ok: true });
  }

  if (body.action === "send") {
    const rt = request.cookies.get(REFRESH_COOKIE)?.value;
    if (!rt) return NextResponse.json({ error: "Conecta tu cuenta de Google para responder.", reconnect: true }, { status: 401 });
    if (!body.id || !ID.test(body.id) || typeof body.text !== "string") {
      return NextResponse.json({ error: "Faltan el comentario o el texto" }, { status: 400 });
    }
    try {
      return NextResponse.json(await sendReply(rt, body.id, body.text));
    } catch (err) {
      if (err instanceof SendError) return NextResponse.json({ error: err.message, reconnect: err.reconnect }, { status: err.status });
      console.error("Error al enviar respuesta:", err);
      return NextResponse.json({ error: "No se pudo enviar" }, { status: 502 });
    }
  }

  return NextResponse.json({ error: "Acción desconocida" }, { status: 400 });
}
