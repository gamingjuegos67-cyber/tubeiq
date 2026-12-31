// Cliente de IA con respuestas en JSON validadas por un esquema. Usa Gemini
// (Google AI Studio, plan gratuito) o Claude (Claude Code en este PC, sin API),
// según lo elegido en el menú.
import { getProvider } from "./ai-provider";
import { AiError, type AiImage, type Schema } from "./ai-types";
import { callClaude } from "./claude-code";

export { AiError, type AiImage, type Schema };

const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models";

/** "best" = más calidad (más lento), "fast" = respuesta en pocos segundos */
export type AiQuality = "best" | "fast";

const MODELS: Record<AiQuality, string> = {
  best: process.env.GEMINI_MODEL || "gemini-flash-latest",
  fast: process.env.GEMINI_FAST_MODEL || "gemini-flash-lite-latest",
};

export function aiConfigured(): boolean {
  return getProvider() === "claude" || Boolean(process.env.GEMINI_API_KEY?.trim());
}

interface GeminiResponse {
  candidates?: {
    content?: { parts?: { text?: string; thought?: boolean }[] };
    finishReason?: string;
  }[];
  promptFeedback?: { blockReason?: string };
}

async function callGemini<T>(
  model: string,
  system: string,
  prompt: string,
  schema: Schema,
  timeoutMs = 100_000,
  image?: AiImage
): Promise<T> {
  const res = await fetch(`${GEMINI_URL}/${model}:generateContent`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      // la clave va en cabecera, nunca en la URL
      "x-goog-api-key": process.env.GEMINI_API_KEY!.trim(),
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [...(image ? [{ inlineData: { mimeType: image.mime, data: image.data } }] : []), { text: prompt }] }],
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: schema,
        temperature: 0.9,
      },
    }),
    cache: "no-store",
    // sin límite, una petición colgada dejaría la pantalla esperando para siempre
    signal: AbortSignal.timeout(timeoutMs),
  }).catch((err: Error) => {
    if (err.name === "TimeoutError") {
      // 504: no se reintenta, ya se esperó bastante
      throw new AiError("Gemini tardó demasiado en responder. Inténtalo de nuevo.", 504);
    }
    // fallo de red (conexión cortada, reposo del equipo…): se trata como saturado y se reintenta
    throw new AiError("No se pudo conectar con Gemini. Revisa tu conexión e inténtalo de nuevo.", 503);
  });

  if (!res.ok) {
    const detail = await res.text();
    if (res.status === 429) {
      throw new AiError(
        "Has llegado al límite gratuito de Gemini por ahora. Espera un minuto (o hasta mañana si es el límite diario).",
        429
      );
    }
    if (res.status === 400 && detail.includes("API_KEY_INVALID")) {
      throw new AiError("La clave GEMINI_API_KEY no es válida. Revísala en .env.local.", 400);
    }
    if (res.status >= 500) throw new AiError(BUSY, 503);
    throw new AiError(`Gemini devolvió un error (${res.status}). Inténtalo de nuevo.`, 502);
  }

  const json = (await res.json()) as GeminiResponse;
  if (json.promptFeedback?.blockReason) {
    throw new AiError("Gemini bloqueó la petición por sus filtros de seguridad.");
  }
  const text = (json.candidates?.[0]?.content?.parts ?? [])
    .filter((p) => !p.thought)
    .map((p) => p.text ?? "")
    .join("");
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new AiError("Gemini devolvió una respuesta incompleta. Inténtalo de nuevo.");
  }
}

const BUSY = "Gemini está saturado ahora mismo (los servidores de Google tienen mucha demanda). Inténtalo de nuevo en un minuto.";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Espera máxima del primer modelo antes de pasar al otro. */
const FIRST_TIMEOUT_MS = 60_000;
/** Un modelo que se cuelga se deja descansar 5 minutos, para no esperar en cada petición. */
const REST_MS = 5 * 60_000;
const restUntil: Record<AiQuality, number> = { best: 0, fast: 0 };

/**
 * Genera una respuesta JSON con el esquema dado. Si Google está saturado
 * (503) espera unos segundos y reintenta; luego prueba con el otro modelo.
 * Sin cupo (429) pasa directamente al otro modelo.
 */
export async function generateJSON<T>(opts: {
  system: string;
  prompt: string;
  schema: Schema;
  quality?: AiQuality;
  /** espera máxima del primer modelo; si no responde, se pasa al otro */
  timeoutMs?: number;
  image?: AiImage;
}): Promise<{ data: T; model: string }> {
  // sin pasar a Gemini si falla: se respeta el modelo elegido
  if (getProvider() === "claude") return callClaude<T>(opts.system, opts.prompt, opts.schema, opts.image);
  if (!aiConfigured()) {
    throw new AiError("Elige Claude en el menú o añade GEMINI_API_KEY en .env.local y reinicia la app.", 400);
  }
  const flip = (q: AiQuality): AiQuality => (q === "best" ? "fast" : "best");
  const wanted = opts.quality ?? "best";
  const swap = restUntil[wanted] > Date.now() && restUntil[flip(wanted)] <= Date.now();
  const quality = swap ? flip(wanted) : wanted;
  const other = flip(quality);
  // intentos: [modelo, espera antes de intentarlo]
  const plan: [AiQuality, number][] = [
    [quality, 0],
    [quality, 2500],
    [other, 0],
    [other, 5000],
  ];
  let last: unknown;
  for (const [q, wait] of plan) {
    // sin cupo o colgado en un modelo no sirve esperar: se salta al otro
    if (last instanceof AiError && (last.status === 429 || last.status === 504) && q === quality) continue;
    if (wait && last instanceof AiError && last.status === 503) await sleep(wait);
    else if (wait) continue;
    const model = MODELS[q];
    try {
      const timeout = q === quality ? (opts.timeoutMs ?? FIRST_TIMEOUT_MS) : undefined;
      return { data: await callGemini<T>(model, opts.system, opts.prompt, opts.schema, timeout, opts.image), model };
    } catch (err) {
      last = err;
      // un tiempo agotado no se repite con el mismo modelo: se prueba el otro
      const timedOut = err instanceof AiError && err.status === 504 && q === quality;
      if (err instanceof AiError && err.status === 504) restUntil[q] = Date.now() + REST_MS;
      const retry = timedOut || (err instanceof AiError && (err.status === 429 || err.status === 503));
      if (!retry) throw err;
    }
  }
  throw last;
}
