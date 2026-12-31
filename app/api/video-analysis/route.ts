import { NextResponse, type NextRequest } from "next/server";
import { AiError, aiConfigured } from "@/lib/ai";
import { getChannelContext } from "@/lib/ai-context";
import { REFRESH_COOKIE } from "@/lib/google-auth";
import { analyzeVideo, savedAnalysis } from "@/lib/video-analysis";

// Por qué funcionó un vídeo ajeno y cómo adaptarlo. POST { id, refresh? }
// Devuelve el análisis guardado salvo que se pida repetirlo.
export const maxDuration = 300;

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as { id?: string; refresh?: boolean };
  if (typeof body.id !== "string" || !/^[\w-]{11}$/.test(body.id)) {
    return NextResponse.json({ error: "Vídeo no válido" }, { status: 400 });
  }
  try {
    const saved = body.refresh ? null : await savedAnalysis(body.id);
    if (saved) return NextResponse.json(saved);
    if (!aiConfigured()) {
      return NextResponse.json({ error: "Elige Claude en el menú o añade GEMINI_API_KEY en .env.local y reinicia la app." }, { status: 400 });
    }
    const ctx = await getChannelContext(request.cookies.get(REFRESH_COOKIE)?.value);
    if (!ctx) {
      return NextResponse.json({ error: "Configura YOUTUBE_API_KEY y YOUTUBE_CHANNEL_ID para que la IA conozca tu canal." }, { status: 400 });
    }
    return NextResponse.json(await analyzeVideo(ctx, body.id));
  } catch (err) {
    if (err instanceof AiError) return NextResponse.json({ error: err.message }, { status: err.status });
    console.error("Error en /api/video-analysis:", err);
    return NextResponse.json({ error: "No se pudo analizar el vídeo. Inténtalo de nuevo." }, { status: 502 });
  }
}
