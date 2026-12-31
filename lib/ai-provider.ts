// Qué IA usa TubeIQ. Se guarda en este PC, así vale igual desde el teléfono.
// En la web (Vercel) no está Claude Code: allí siempre es Gemini.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export type AiProvider = "gemini" | "claude";

const FILE = join(process.cwd(), "data", "ai-provider.json");

export const claudeAvailable = () => !process.env.VERCEL;

export function getProvider(): AiProvider {
  if (!claudeAvailable()) return "gemini";
  try {
    return JSON.parse(readFileSync(FILE, "utf8")).provider === "claude" ? "claude" : "gemini";
  } catch {
    return "gemini";
  }
}

export function setProvider(provider: AiProvider) {
  mkdirSync(join(process.cwd(), "data"), { recursive: true });
  writeFileSync(FILE, JSON.stringify({ provider }));
}
