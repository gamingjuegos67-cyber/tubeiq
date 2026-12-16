import { getAccessToken } from "./google-auth";

// Cambia el título, la descripción o las etiquetas de un vídeo propio.
// La API exige reenviar el snippet completo (con categoryId), así que se
// lee primero y solo se reemplazan los campos pedidos.

const API = "https://www.googleapis.com/youtube/v3/videos";

export class WriteError extends Error {
  constructor(
    message: string,
    public status = 502,
    public needsReconnect = false
  ) {
    super(message);
  }
}

export interface VideoPatch {
  title?: string;
  description?: string;
  tags?: string[];
}

interface Snippet {
  title: string;
  description: string;
  tags?: string[];
  categoryId: string;
  channelId: string;
  defaultLanguage?: string;
  defaultAudioLanguage?: string;
  [key: string]: unknown;
}

function clean(patch: VideoPatch): VideoPatch {
  const out: VideoPatch = {};
  if (patch.title !== undefined) {
    const t = patch.title.replace(/[<>]/g, "").trim();
    if (!t) throw new WriteError("El título no puede estar vacío", 400);
    if ([...t].length > 100) throw new WriteError("El título pasa de 100 caracteres", 400);
    out.title = t;
  }
  if (patch.description !== undefined) {
    const d = patch.description.replace(/[<>]/g, "");
    if (new TextEncoder().encode(d).length > 5000) throw new WriteError("La descripción pasa de 5000 bytes", 400);
    out.description = d;
  }
  if (patch.tags !== undefined) {
    const tags = [...new Set(patch.tags.map((t) => t.replace(/[<>,]/g, "").trim()).filter(Boolean))];
    // YouTube cuenta las etiquetas con espacios como si llevaran comillas
    const size = tags.reduce((n, t) => n + t.length + (t.includes(" ") ? 2 : 0), 0) + Math.max(0, tags.length - 1);
    if (size > 500) throw new WriteError(`Las etiquetas suman ${size} caracteres: el máximo es 500`, 400);
    out.tags = tags;
  }
  return out;
}

async function call(token: string, url: string, init?: RequestInit) {
  const res = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    cache: "no-store",
  });
  if (!res.ok) {
    const text = await res.text();
    if (res.status === 401 || (res.status === 403 && /insufficient|scope/i.test(text))) {
      throw new WriteError(
        "Falta el permiso para editar tus vídeos. Vuelve a conectar tu cuenta de Google.",
        403,
        true
      );
    }
    if (res.status === 403) throw new WriteError("YouTube no deja editar este vídeo con tu cuenta (¿es de otro canal?).", 403);
    if (res.status === 404) throw new WriteError("Vídeo no encontrado", 404);
    throw new WriteError(`YouTube devolvió ${res.status} al guardar`, 502);
  }
  return res.json();
}

/** Aplica los cambios y devuelve los valores anteriores (para deshacer). */
export async function updateVideo(
  refreshToken: string,
  id: string,
  patch: VideoPatch
): Promise<{ before: Required<VideoPatch>; after: Required<VideoPatch> }> {
  const changes = clean(patch);
  if (!Object.keys(changes).length) throw new WriteError("No hay nada que cambiar", 400);

  const token = await getAccessToken(refreshToken);
  const current = (await call(token, `${API}?part=snippet&id=${encodeURIComponent(id)}`)) as {
    items: { snippet: Snippet }[];
  };
  const snippet = current.items[0]?.snippet;
  if (!snippet) throw new WriteError("Vídeo no encontrado", 404);
  if (process.env.YOUTUBE_CHANNEL_ID && snippet.channelId !== process.env.YOUTUBE_CHANNEL_ID) {
    throw new WriteError("Ese vídeo no es de tu canal", 403);
  }

  const before = { title: snippet.title, description: snippet.description, tags: snippet.tags ?? [] };
  const next: Snippet = {
    title: changes.title ?? snippet.title,
    description: changes.description ?? snippet.description,
    tags: changes.tags ?? snippet.tags ?? [],
    categoryId: snippet.categoryId,
    channelId: snippet.channelId,
  };
  if (snippet.defaultLanguage) next.defaultLanguage = snippet.defaultLanguage;
  if (snippet.defaultAudioLanguage) next.defaultAudioLanguage = snippet.defaultAudioLanguage;

  const saved = (await call(token, `${API}?part=snippet`, {
    method: "PUT",
    body: JSON.stringify({ id, snippet: next }),
  })) as { snippet: Snippet };

  return {
    before,
    after: { title: saved.snippet.title, description: saved.snippet.description, tags: saved.snippet.tags ?? [] },
  };
}

const THUMB_API = "https://www.googleapis.com/upload/youtube/v3/thumbnails/set";
const THUMB_TYPES = ["image/jpeg", "image/png"];
/** YouTube acepta miniaturas de hasta 2 MB */
const THUMB_MAX = 2 * 1024 * 1024;

/**
 * Sube una miniatura nueva a un vídeo propio. YouTube no guarda la anterior,
 * así que la página avisa antes de pulsar. Requiere el canal verificado.
 */
export async function setThumbnail(refreshToken: string, id: string, bytes: ArrayBuffer, mime: string) {
  if (!THUMB_TYPES.includes(mime)) throw new WriteError("La miniatura debe ser JPG o PNG", 400);
  if (bytes.byteLength > THUMB_MAX) throw new WriteError("La miniatura pasa de 2 MB", 400);

  const token = await getAccessToken(refreshToken);
  // Comprueba que el vídeo es del canal configurado antes de tocarlo
  const current = (await call(token, `${API}?part=snippet&id=${encodeURIComponent(id)}`)) as {
    items: { snippet: Snippet }[];
  };
  const snippet = current.items[0]?.snippet;
  if (!snippet) throw new WriteError("Vídeo no encontrado", 404);
  if (process.env.YOUTUBE_CHANNEL_ID && snippet.channelId !== process.env.YOUTUBE_CHANNEL_ID) {
    throw new WriteError("Ese vídeo no es de tu canal", 403);
  }

  const res = await fetch(`${THUMB_API}?videoId=${encodeURIComponent(id)}&uploadType=media`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": mime },
    body: bytes,
    cache: "no-store",
  });
  if (!res.ok) {
    const text = await res.text();
    if (res.status === 401 || (res.status === 403 && /insufficient|scope/i.test(text))) {
      throw new WriteError("Falta el permiso para editar tus vídeos. Vuelve a conectar tu cuenta de Google.", 403, true);
    }
    if (res.status === 403) {
      throw new WriteError("YouTube no deja subir miniaturas personalizadas: activa las funciones intermedias de tu canal en YouTube Studio (Configuración → Canal → Elegibilidad de funciones).", 403);
    }
    if (res.status === 429) throw new WriteError("Has subido demasiadas miniaturas hoy. Prueba mañana.", 429);
    throw new WriteError(`YouTube devolvió ${res.status} al subir la miniatura`, 502);
  }
  const json = (await res.json()) as { items?: { maxres?: { url: string }; high?: { url: string } }[] };
  return { url: json.items?.[0]?.maxres?.url ?? json.items?.[0]?.high?.url ?? null };
}
