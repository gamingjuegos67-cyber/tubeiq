// Qué IA usa TubeIQ. Se guarda en este PC, así vale igual desde el teléfono.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export type AiProvider = "gemini" | "claude";

const FILE = join(process.cwd(), "data", "ai-provider.json");

export function getProvider(): AiProvider {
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
