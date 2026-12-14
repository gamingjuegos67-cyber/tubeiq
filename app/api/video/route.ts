import { NextResponse, type NextRequest } from "next/server";
import { REFRESH_COOKIE } from "@/lib/google-auth";
import { apiKey, yt } from "@/lib/youtube";
import { updateVideo, WriteError, type VideoPatch } from "@/lib/youtube-write";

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

// Aplica cambios al vídeo en YouTube: { id, title?, description?, tags? }.
// Devuelve los valores anteriores para poder deshacer.
export async function PUT(request: NextRequest) {
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  if (!refreshToken) {
    return NextResponse.json(
      { error: "Conecta tu cuenta de Google para aplicar cambios a tus vídeos.", reconnect: true },
      { status: 401 }
    );
  }
  const body = (await request.json().catch(() => ({}))) as VideoPatch & { id?: string };
  if (!body.id || !/^[\w-]{6,20}$/.test(body.id)) {
    return NextResponse.json({ error: "Falta un id de vídeo válido" }, { status: 400 });
  }
  const patch: VideoPatch = {};
  if (typeof body.title === "string") patch.title = body.title;
  if (typeof body.description === "string") patch.description = body.description;
  if (Array.isArray(body.tags)) patch.tags = body.tags.filter((t): t is string => typeof t === "string");
  try {
    return NextResponse.json(await updateVideo(refreshToken, body.id, patch));
  } catch (err) {
    if (err instanceof WriteError) {
      return NextResponse.json({ error: err.message, reconnect: err.needsReconnect }, { status: err.status });
    }
    console.error("Error al actualizar el vídeo:", err);
    return NextResponse.json({ error: "No se pudo guardar en YouTube" }, { status: 502 });
  }
}
