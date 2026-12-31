import { NextResponse, type NextRequest } from "next/server";
import { AiError, aiConfigured } from "@/lib/ai";
import { getChannelContext } from "@/lib/ai-context";
import { coach, descriptionFor, titleSuggestions, videoIdeas } from "@/lib/ai-tasks";
import { REFRESH_COOKIE } from "@/lib/google-auth";

// Asistente de IA. POST { task: "ideas" | "titles" | "description" | "coach", ...datos }
export const maxDuration = 120;

interface Body {
  task?: string;
  topic?: string;
  current?: string;
  notes?: string;
  format?: "largo" | "short";
  title?: string;
  keyword?: string;
  links?: string;
}

const clip = (s: string | undefined, n: number) => s?.trim().slice(0, n) || undefined;

export async function GET() {
  return NextResponse.json({ configured: aiConfigured() });
}

export async function POST(request: NextRequest) {
  if (!aiConfigured()) {
    return NextResponse.json(
      { error: "Elige Claude en el menú o añade GEMINI_API_KEY en .env.local y reinicia la app." },
      { status: 400 }
    );
  }
  const body = (await request.json().catch(() => ({}))) as Body;

  try {
    const ctx = await getChannelContext(request.cookies.get(REFRESH_COOKIE)?.value);
    if (!ctx) {
      return NextResponse.json(
        { error: "Configura YOUTUBE_API_KEY y YOUTUBE_CHANNEL_ID para que la IA conozca tu canal." },
        { status: 400 }
      );
    }
    const meta = { hasAnalytics: ctx.hasAnalytics, videoCount: ctx.videoCount };

    switch (body.task) {
      case "ideas":
        return NextResponse.json({ ...(await videoIdeas(ctx, clip(body.topic, 120))), ...meta });
      case "titles": {
        const topic = clip(body.topic, 200);
        if (!topic) return NextResponse.json({ error: "Escribe de qué trata el vídeo" }, { status: 400 });
        return NextResponse.json({
          ...(await titleSuggestions(ctx, {
            topic,
            current: clip(body.current, 100),
            notes: clip(body.notes, 1500),
            format: body.format === "short" ? "short" : "largo",
          })),
          ...meta,
        });
      }
      case "description": {
        const title = clip(body.title, 100);
        if (!title) return NextResponse.json({ error: "Escribe el título del vídeo" }, { status: 400 });
        return NextResponse.json({
          ...(await descriptionFor(ctx, {
            title,
            keyword: clip(body.keyword, 120),
            notes: clip(body.notes, 2000),
            links: clip(body.links, 1000),
          })),
          ...meta,
        });
      }
      case "coach":
        return NextResponse.json({ ...(await coach(ctx)), ...meta });
      default:
        return NextResponse.json({ error: "Tarea desconocida" }, { status: 400 });
    }
  } catch (err) {
    if (err instanceof AiError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("Error en /api/ai:", err);
    return NextResponse.json({ error: "No se pudo completar la petición a la IA" }, { status: 502 });
  }
}
