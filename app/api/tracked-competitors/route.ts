import { NextResponse, type NextRequest } from "next/server";
import { apiKey } from "@/lib/youtube";
import {
  addCompetitor,
  getCompetitorVideos,
  getCompetitors,
  removeCompetitor,
} from "@/lib/competitors";

function noKey() {
  return NextResponse.json({ error: "Configura YOUTUBE_API_KEY en .env.local" }, { status: 400 });
}

// Lista de competidores seguidos con historial y sus últimos vídeos.
export async function GET() {
  if (!apiKey()) return noKey();
  try {
    const channels = await getCompetitors();
    const videos = await getCompetitorVideos(channels);
    return NextResponse.json({ channels, videos });
  } catch (err) {
    console.error("Error en /api/tracked-competitors:", err);
    return NextResponse.json({ error: "No se pudieron cargar los competidores" }, { status: 502 });
  }
}

// Añade un competidor: { query: "@handle" | URL | ID }. Con un nombre
// devuelve { candidates } para que el usuario elija el canal correcto.
export async function POST(request: NextRequest) {
  if (!apiKey()) return noKey();
  const body = (await request.json().catch(() => ({}))) as { query?: string };
  const query = body.query?.trim();
  if (!query) return NextResponse.json({ error: "Escribe un canal" }, { status: 400 });
  try {
    const { channel, candidates } = await addCompetitor(query);
    if (candidates) return NextResponse.json({ candidates });
    if (!channel) {
      return NextResponse.json({ error: "No se encontró ese canal" }, { status: 404 });
    }
    return NextResponse.json({ channel });
  } catch (err) {
    console.error("Error al añadir competidor:", err);
    return NextResponse.json({ error: "No se pudo añadir el canal" }, { status: 502 });
  }
}

// Deja de seguir un competidor: ?id=UC…
export async function DELETE(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Falta id" }, { status: 400 });
  await removeCompetitor(id);
  return NextResponse.json({ ok: true });
}
