import { NextResponse, type NextRequest } from "next/server";
import { apiKey, yt } from "@/lib/youtube";

// Título, descripción y etiquetas de un vídeo publicado (?id=VIDEO_ID),
// para cargarlo en el optimizador.
export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id");
  if (!id || !/^[\w-]{6,20}$/.test(id)) {
    return NextResponse.json({ error: "Falta un id de vídeo válido" }, { status: 400 });
  }
  if (!apiKey()) {
    return NextResponse.json({ error: "Configura YOUTUBE_API_KEY" }, { status: 400 });
  }
  try {
    const data = await yt<{
      items: {
        id: string;
        snippet: {
          title: string;
          description: string;
          tags?: string[];
          thumbnails?: { medium?: { url: string } };
        };
        statistics: { viewCount?: string };
      }[];
    }>("videos", { part: "snippet,statistics", id });
    const v = data.items[0];
    if (!v) return NextResponse.json({ error: "Vídeo no encontrado" }, { status: 404 });
    return NextResponse.json({
      id: v.id,
      title: v.snippet.title,
      description: v.snippet.description,
      tags: v.snippet.tags ?? [],
      thumbnail: v.snippet.thumbnails?.medium?.url ?? "",
      views: Number(v.statistics.viewCount ?? 0),
    });
  } catch (err) {
    console.error("Error en /api/video:", err);
    return NextResponse.json({ error: "No se pudo cargar el vídeo" }, { status: 502 });
  }
}
