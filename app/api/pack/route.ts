import { NextResponse, type NextRequest } from "next/server";
import { AiError, aiConfigured } from "@/lib/ai";
import { getChannelContext } from "@/lib/ai-context";
import { REFRESH_COOKIE } from "@/lib/google-auth";
import { packaging, remix, script, seo, suggestIdeas, type Format } from "@/lib/pack";

// Pack completo por etapas. POST { stage: "suggest" | "packaging" | "script" | "seo" | "remix", ...datos }
export const maxDuration = 300;

interface Body {
  stage?: string;
  topic?: string;
  idea?: string;
  format?: string;
  keyword?: string;
  notes?: string;
  voice?: string;
  title?: string;
  hook?: string;
  minutes?: number;
  queries?: string[];
  chapters?: { start: number; title: string }[];
  links?: string;
  channel?: string;
  views?: number;
  outlier?: number | null;
}

const clip = (s: unknown, n: number) => (typeof s === "string" ? s.trim().slice(0, n) || undefined : undefined);

export async function POST(request: NextRequest) {
  if (!aiConfigured()) {
    return NextResponse.json({ error: "Elige Claude en el menú o añade GEMINI_API_KEY en .env.local y reinicia la app." }, { status: 400 });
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
    const voice = clip(body.voice, 2000);
    const format: Format = body.format === "short" ? "short" : "largo";
    const idea = clip(body.idea, 500);
    const base = { idea: idea ?? "", format, keyword: clip(body.keyword, 120), notes: clip(body.notes, 2000), voice };

    switch (body.stage) {
      case "suggest":
        return NextResponse.json(await suggestIdeas(ctx, { topic: clip(body.topic, 120), voice }));
      case "packaging":
        if (!idea) return NextResponse.json({ error: "Escribe la idea del vídeo" }, { status: 400 });
        return NextResponse.json(await packaging(ctx, base));
      case "script": {
        const title = clip(body.title, 100);
        const hook = clip(body.hook, 400);
        if (!idea || !title || !hook) {
          return NextResponse.json({ error: "Faltan la idea, el título o el gancho" }, { status: 400 });
        }
        const minutes = typeof body.minutes === "number" ? body.minutes : undefined;
        return NextResponse.json(await script(ctx, { ...base, title, hook, minutes }));
      }
      case "seo": {
        const title = clip(body.title, 100);
        if (!idea || !title) return NextResponse.json({ error: "Faltan la idea o el título" }, { status: 400 });
        const queries = (Array.isArray(body.queries) ? body.queries : [])
          .map((q) => clip(q, 120))
          .filter((q): q is string => Boolean(q))
          .slice(0, 3);
        const chapters = (Array.isArray(body.chapters) ? body.chapters : [])
          .filter((c) => typeof c?.start === "number" && typeof c?.title === "string")
          .slice(0, 30)
          .map((c) => ({ start: c.start, title: c.title.slice(0, 80) }));
        return NextResponse.json(await seo(ctx, { ...base, title, queries, chapters, links: clip(body.links, 1000) }));
      }
      case "remix": {
        const title = clip(body.title, 150);
        if (!title) return NextResponse.json({ error: "Falta el título del vídeo" }, { status: 400 });
        return NextResponse.json(
          await remix(ctx, {
            title,
            channel: clip(body.channel, 100) ?? "otro canal",
            views: typeof body.views === "number" ? body.views : undefined,
            outlier: typeof body.outlier === "number" ? body.outlier : null,
            voice,
          })
        );
      }
      default:
        return NextResponse.json({ error: "Etapa desconocida" }, { status: 400 });
    }
  } catch (err) {
    if (err instanceof AiError) return NextResponse.json({ error: err.message }, { status: err.status });
    console.error("Error en /api/pack:", err);
    return NextResponse.json({ error: "No se pudo generar el pack" }, { status: 502 });
  }
}
