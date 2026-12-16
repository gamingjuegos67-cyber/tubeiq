import { NextResponse, type NextRequest } from "next/server";
import { REFRESH_COOKIE } from "@/lib/google-auth";
import { setThumbnail, WriteError } from "@/lib/youtube-write";

// Sube una miniatura nueva a un vídeo propio: formulario con `id` y `file`.
export async function POST(request: NextRequest) {
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  if (!refreshToken) {
    return NextResponse.json(
      { error: "Conecta tu cuenta de Google para cambiar miniaturas.", reconnect: true },
      { status: 401 }
    );
  }
  const form = await request.formData().catch(() => null);
  const id = form?.get("id");
  const file = form?.get("file");
  if (typeof id !== "string" || !/^[\w-]{6,20}$/.test(id) || !(file instanceof File)) {
    return NextResponse.json({ error: "Falta el vídeo o la imagen" }, { status: 400 });
  }
  try {
    return NextResponse.json(await setThumbnail(refreshToken, id, await file.arrayBuffer(), file.type));
  } catch (err) {
    if (err instanceof WriteError) {
      return NextResponse.json({ error: err.message, reconnect: err.needsReconnect }, { status: err.status });
    }
    console.error("Error al subir la miniatura:", err);
    return NextResponse.json({ error: "No se pudo subir la miniatura" }, { status: 502 });
  }
}
