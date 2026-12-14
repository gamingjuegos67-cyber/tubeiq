import { NextResponse, type NextRequest } from "next/server";
import { forYou } from "@/lib/foryou";
import { REFRESH_COOKIE } from "@/lib/google-auth";
import { apiKey } from "@/lib/youtube";

// Investigación "Para ti": ?seed=opcional. Sin semilla usa la primera
// que sale de tu canal.
export async function GET(request: NextRequest) {
  if (!apiKey()) {
    return NextResponse.json({ error: "Configura YOUTUBE_API_KEY en .env.local" }, { status: 400 });
  }
  try {
    const result = await forYou({
      seed: request.nextUrl.searchParams.get("seed")?.slice(0, 120) ?? undefined,
      refreshToken: request.cookies.get(REFRESH_COOKIE)?.value,
    });
    if (!result) {
      return NextResponse.json({ error: "Configura YOUTUBE_CHANNEL_ID para tener ideas a partir de tu canal" }, { status: 400 });
    }
    return NextResponse.json(result);
  } catch (err) {
    console.error("Error en /api/for-you:", err);
    return NextResponse.json({ error: "No se pudo preparar la investigación" }, { status: 502 });
  }
}
