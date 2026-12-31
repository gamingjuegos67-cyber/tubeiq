import { NextResponse, type NextRequest } from "next/server";
import { AiError, aiConfigured } from "@/lib/ai";
import { getChannelContext } from "@/lib/ai-context";
import { REFRESH_COOKIE } from "@/lib/google-auth";
import { recommendChannels, savedRecommendations, type Region } from "@/lib/recommend";

// Canales recomendados. GET ?region=us|es → lo guardado. POST { region, topic } → busca de nuevo.
export const maxDuration = 300;

const region = (r: unknown): Region => (r === "es" ? "es" : "us");

export async function GET(request: NextRequest) {
  return NextResponse.json({ result: await savedRecommendations(region(request.nextUrl.searchParams.get("region"))) });
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as { region?: string; topic?: string };
  if (!aiConfigured()) {
    return NextResponse.json({ error: "Elige Claude en el menú o añade GEMINI_API_KEY en .env.local y reinicia la app." }, { status: 400 });
  }
  try {
    const ctx = await getChannelContext(request.cookies.get(REFRESH_COOKIE)?.value);
    if (!ctx) {
      return NextResponse.json({ error: "Configura YOUTUBE_API_KEY y YOUTUBE_CHANNEL_ID para que la IA conozca tu canal." }, { status: 400 });
    }
    const topic = typeof body.topic === "string" ? body.topic.trim().slice(0, 120) : "";
    return NextResponse.json({ result: await recommendChannels(ctx, region(body.region), topic) });
  } catch (err) {
    if (err instanceof AiError) return NextResponse.json({ error: err.message }, { status: err.status });
    console.error("Error al recomendar competidores:", err);
    return NextResponse.json({ error: "No se pudieron buscar canales. Inténtalo de nuevo." }, { status: 502 });
  }
}
