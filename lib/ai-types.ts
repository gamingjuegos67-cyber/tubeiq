export class AiError extends Error {
  constructor(
    message: string,
    public status = 502
  ) {
    super(message);
  }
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

/** Imagen que acompaña al texto (por ejemplo, una miniatura), en base64. */
export interface AiImage {
  mime: "image/jpeg" | "image/png" | "image/webp";
  data: string;
}
