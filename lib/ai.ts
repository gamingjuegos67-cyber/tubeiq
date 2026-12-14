// Cliente de IA. Ahora usa Gemini (Google AI Studio, plan gratuito) con
// respuestas en JSON validadas por un esquema. Para usar otro proveedor
// basta con añadir otra implementación de generateJSON.

const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models";

/** "best" = más calidad (más lento), "fast" = respuesta en pocos segundos */
export type AiQuality = "best" | "fast";

const MODELS: Record<AiQuality, string> = {
  best: process.env.GEMINI_MODEL || "gemini-flash-latest",
  fast: process.env.GEMINI_FAST_MODEL || "gemini-flash-lite-latest",
};

export class AiError extends Error {
  constructor(
    message: string,
    public status = 502
  ) {
    super(message);
  }
}

export function aiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

/** Esquema en el formato de Gemini (subconjunto de OpenAPI). */
export type Schema =
  | { type: "STRING"; enum?: string[]; description?: string }
  | { type: "INTEGER" | "NUMBER" | "BOOLEAN"; description?: string }
  | { type: "ARRAY"; items: Schema; description?: string }
  | {
      type: "OBJECT";
      properties: Record<string, Schema>;
      required?: string[];
      propertyOrdering?: string[];
      description?: string;
    };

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
  schema: Schema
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
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: schema,
        temperature: 0.9,
      },
    }),
    cache: "no-store",
    // sin límite, una petición colgada dejaría la pantalla esperando para siempre
    signal: AbortSignal.timeout(100_000),
  }).catch((err: Error) => {
    if (err.name === "TimeoutError") {
      throw new AiError("Gemini tardó demasiado en responder. Inténtalo de nuevo.", 503);
    }
    throw err;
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
    throw new AiError(`Gemini devolvió ${res.status}`, res.status >= 500 ? 503 : 502);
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

/**
 * Genera una respuesta JSON con el esquema dado. Si el modelo elegido está
 * saturado (503) o sin cupo (429), lo reintenta con el otro.
 */
export async function generateJSON<T>(opts: {
  system: string;
  prompt: string;
  schema: Schema;
  quality?: AiQuality;
}): Promise<{ data: T; model: string }> {
  if (!aiConfigured()) {
    throw new AiError("Añade GEMINI_API_KEY en .env.local y reinicia la app.", 400);
  }
  const quality = opts.quality ?? "best";
  try {
    const model = MODELS[quality];
    return { data: await callGemini<T>(model, opts.system, opts.prompt, opts.schema), model };
  } catch (err) {
    // saturado o sin cupo: se prueba con el otro modelo
    const retry = err instanceof AiError && (err.status === 429 || err.status === 503);
    if (!retry) throw err;
    const model = MODELS[quality === "best" ? "fast" : "best"];
    return { data: await callGemini<T>(model, opts.system, opts.prompt, opts.schema), model };
  }
}
