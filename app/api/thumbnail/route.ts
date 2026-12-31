import { NextResponse, type NextRequest } from "next/server";

// Descarga la miniatura de un vídeo en la mejor calidad que tenga YouTube.
// Pasa por aquí porque el navegador no deja descargar directo de otra web.
const SIZES = ["maxresdefault", "sddefault", "hqdefault"];

export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id") ?? "";
  if (!/^[\w-]{11}$/.test(id)) return NextResponse.json({ error: "Vídeo no válido" }, { status: 400 });
  for (const size of SIZES) {
    const res = await fetch(`https://i.ytimg.com/vi/${id}/${size}.jpg`, { signal: AbortSignal.timeout(10_000), cache: "no-store" }).catch(() => null);
    // si ese tamaño no existe, YouTube responde 404
    if (!res?.ok) continue;
    return new NextResponse(await res.arrayBuffer(), {
      headers: {
        "Content-Type": "image/jpeg",
        "Content-Disposition": `attachment; filename="miniatura-${id}.jpg"`,
        "Cache-Control": "private, max-age=3600",
      },
    });
  }
  return NextResponse.json({ error: "No se encontró la miniatura de ese vídeo" }, { status: 404 });
}
