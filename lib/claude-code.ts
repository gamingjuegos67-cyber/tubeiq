// Claude como modelo, sin clave de API: ejecuta el programa oficial Claude Code
// instalado en este PC con la sesión que el usuario ya tiene iniciada.
// Pensado solo para uso personal en local; no toca ni guarda credenciales.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { getClaudeModel } from "./ai-provider";
import { AiError, type AiImage, type Schema } from "./ai-types";

const TIMEOUT_MS = 180_000;
const MAX_PARALLEL = 4;

function command(): string {
  const custom = process.env.CLAUDE_PATH?.trim();
  if (custom) return custom;
  const exe = process.platform === "win32" ? "claude.exe" : "claude";
  // lugar habitual del instalador; si no está, se busca en el PATH
  const local = join(homedir(), ".local", "bin", exe);
  return existsSync(local) ? local : "claude";
}

/** Sin claves de API ni ajustes heredados: siempre se usa la sesión de claude.ai. */
function cleanEnv(): NodeJS.ProcessEnv {
  const keep = new Set(["CLAUDE_CONFIG_DIR", "CLAUDE_CODE_OAUTH_TOKEN", "CLAUDE_CODE_GIT_BASH_PATH"]);
  return Object.fromEntries(
    Object.entries(process.env).filter(([k]) => keep.has(k) || !/^(ANTHROPIC|CLAUDE)/i.test(k))
  ) as NodeJS.ProcessEnv;
}

function run(args: string[], input: string, timeout: number): Promise<string> {
  return new Promise((resolve, reject) => {
    // sin shell, y el texto va por la entrada estándar: nada de lo que se envía se interpreta como comando
    const child = spawn(command(), args, { cwd: tmpdir(), env: cleanEnv(), windowsHide: true });
    let out = "";
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill();
    }, timeout);
    child.stdout.setEncoding("utf8").on("data", (d: string) => (out += d));
    child.stderr.resume();
    child.stdin.on("error", () => {}); // si el proceso ya terminó, lo cuenta "close"
    child.on("error", (err: NodeJS.ErrnoException) => {
      clearTimeout(timer);
      reject(
        new AiError(
          err.code === "ENOENT"
            ? "No encuentro Claude Code en este PC. Instálalo e inicia sesión, o elige Gemini en el menú."
            : "No se pudo abrir Claude Code. Inténtalo de nuevo.",
          400
        )
      );
    });
    child.on("close", () => {
      clearTimeout(timer);
      if (timedOut) reject(new AiError("Claude tardó demasiado en responder. Inténtalo de nuevo.", 504));
      else resolve(out);
    });
    child.stdin.end(input);
  });
}

// Un curso o un guion lanza varias peticiones a la vez: se limitan para no cargar el PC.
let active = 0;
const queue: (() => void)[] = [];
async function limited<T>(job: () => Promise<T>): Promise<T> {
  if (active >= MAX_PARALLEL) await new Promise<void>((r) => queue.push(r));
  else active++;
  try {
    return await job();
  } finally {
    const next = queue.shift();
    if (next) next(); // cede su hueco al siguiente
    else active--;
  }
}

/** Del formato de Gemini (tipos en mayúsculas) a JSON Schema estándar. */
function toJsonSchema(s: Schema): Record<string, unknown> {
  const base = { type: s.type.toLowerCase(), ...(s.description ? { description: s.description } : {}) };
  if (s.type === "ARRAY") return { ...base, items: toJsonSchema(s.items) };
  if (s.type === "OBJECT") {
    return {
      ...base,
      properties: Object.fromEntries(Object.entries(s.properties).map(([k, v]) => [k, toJsonSchema(v)])),
      required: s.required ?? [],
      additionalProperties: false,
    };
  }
  return s.type === "STRING" && s.enum ? { ...base, enum: s.enum } : base;
}

interface ClaudeResult {
  is_error?: boolean;
  api_error_status?: number | null;
  result?: string;
  structured_output?: unknown;
  modelUsage?: Record<string, unknown>;
}

export async function callClaude<T>(
  system: string,
  prompt: string,
  schema: Schema,
  image?: AiImage
): Promise<{ data: T; model: string }> {
  const model = getClaudeModel();
  const out = await limited(() =>
    run(
      [
        "-p",
        // solo escribe texto: sin herramientas, plugins, hooks, MCP ni archivos
        "--safe-mode",
        "--restricted",
        "--strict-mcp-config",
        "--disable-slash-commands",
        "--tools",
        "",
        "--no-session-persistence",
        "--model",
        model,
        "--effort",
        "low",
        "--system-prompt",
        system,
        // con imagen hay que usar el formato por líneas; el resultado es la última
        ...(image
          ? ["--input-format", "stream-json", "--output-format", "stream-json", "--verbose"]
          : ["--output-format", "json"]),
        "--json-schema",
        JSON.stringify(toJsonSchema(schema)),
      ],
      image
        ? JSON.stringify({
            type: "user",
            message: {
              role: "user",
              content: [
                { type: "image", source: { type: "base64", media_type: image.mime, data: image.data } },
                { type: "text", text: prompt },
              ],
            },
          }) + "\n"
        : prompt,
      TIMEOUT_MS
    )
  );

  let json: ClaudeResult;
  try {
    json = JSON.parse(image ? out.trim().split("\n").at(-1)! : out) as ClaudeResult;
  } catch {
    throw new AiError("Claude Code no devolvió una respuesta válida. Inténtalo de nuevo.");
  }
  if (json.is_error) {
    const text = json.result ?? "";
    if (json.api_error_status === 401 || /log ?in|authenticat/i.test(text)) {
      throw new AiError("Tu sesión de Claude ha caducado. Abre una terminal, escribe «claude» e inicia sesión.", 401);
    }
    if (json.api_error_status === 429 || /limit/i.test(text)) {
      throw new AiError("Has llegado al límite de uso de tu plan de Claude. Espera a que se renueve o elige Gemini en el menú.", 429);
    }
    if ((json.api_error_status ?? 0) >= 500) {
      throw new AiError("Claude está saturado ahora mismo. Inténtalo de nuevo en un minuto.", 503);
    }
    console.error("Claude Code:", text.slice(0, 300));
    throw new AiError("Claude devolvió un error. Inténtalo de nuevo.");
  }
  if (!json.structured_output) throw new AiError("Claude devolvió una respuesta incompleta. Inténtalo de nuevo.");
  return { data: json.structured_output as T, model: Object.keys(json.modelUsage ?? {})[0] ?? `claude (${model})` };
}

/** ¿Está Claude Code instalado y con la sesión de claude.ai iniciada? */
export async function claudeStatus(): Promise<{ ready: boolean; reason?: string }> {
  try {
    const s = JSON.parse(await run(["auth", "status"], "", 20_000)) as { loggedIn?: boolean; authMethod?: string };
    if (s.loggedIn && s.authMethod !== "api_key") return { ready: true };
    return { ready: false, reason: "Abre una terminal, escribe «claude» e inicia sesión con tu cuenta de Claude." };
  } catch (err) {
    return { ready: false, reason: err instanceof AiError ? err.message : "No se pudo comprobar Claude Code." };
  }
}
