import { NextResponse, type NextRequest } from "next/server";
import { researchNiche, type NicheMode } from "@/lib/niche";
import { apiKey } from "@/lib/youtube";

// ?q=keyword&mode=ranking  → quién posiciona y cuánta competencia hay
// ?q=keyword&mode=outliers → vídeos de los últimos 90 días con más vistas
// Cada consulta nueva cuesta ~102 unidades de cuota (se cachea 6 h).
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const q = params.get("q")?.trim();
  const m = params.get("mode");
  const mode: NicheMode = m === "outliers" || m === "shorts" ? m : "ranking";
  if (!q) return NextResponse.json({ error: "Falta la keyword" }, { status: 400 });
  if (!apiKey()) {
    return NextResponse.json({ error: "Configura YOUTUBE_API_KEY en .env.local" }, { status: 400 });
  }
  try {
    return NextResponse.json(await researchNiche(q, mode));
  } catch (err) {
    console.error("Error en /api/niche:", err);
    const quota = String(err).includes("quotaExceeded");
    return NextResponse.json(
      {
        error: quota
          ? "Se agotó la cuota diaria de la API de YouTube. Se renueva a medianoche (hora del Pacífico)."
          : "No se pudo buscar en YouTube",
      },
      { status: quota ? 429 : 502 }
    );
  }
}
