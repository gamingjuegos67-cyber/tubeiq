import { NextResponse } from "next/server";
import { getChannelVideos } from "@/lib/channel-videos";
import { analyzePatterns } from "@/lib/patterns";

// Vídeos del canal con puntuación de atípico + patrones por tipo de vídeo.
export async function GET() {
  try {
    const videos = await getChannelVideos();
    if (!videos) {
      return NextResponse.json(
        { error: "Configura YOUTUBE_API_KEY y YOUTUBE_CHANNEL_ID en .env.local" },
        { status: 400 }
      );
    }
    return NextResponse.json({
      videos,
      patterns: {
        long: analyzePatterns(videos, "long"),
        short: analyzePatterns(videos, "short"),
        live: analyzePatterns(videos, "live"),
      },
    });
  } catch (err) {
    console.error("Error en /api/channel/analysis:", err);
    return NextResponse.json({ error: "No se pudo analizar el canal" }, { status: 502 });
  }
}
