// Qué IA usa TubeIQ. Se guarda en este PC, así vale igual desde el teléfono.
// En la web (Vercel) no está Claude Code: allí siempre es Gemini.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export type AiProvider = "gemini" | "claude";

const FILE = join(process.cwd(), "data", "ai-provider.json");

export const claudeAvailable = () => !process.env.VERCEL;

/** Nombres cortos de Claude Code: siempre apuntan a la versión más reciente. */
export const CLAUDE_MODELS = ["haiku", "sonnet", "opus"] as const;
export type ClaudeModel = (typeof CLAUDE_MODELS)[number];

interface Choice {
  provider?: string;
  claudeModel?: string;
}

function read(): Choice {
  try {
    return JSON.parse(readFileSync(FILE, "utf8")) as Choice;
  } catch {
    return {};
  }
}

function save(change: Choice) {
  mkdirSync(join(process.cwd(), "data"), { recursive: true });
  writeFileSync(FILE, JSON.stringify({ ...read(), ...change }));
}

export function getProvider(): AiProvider {
  return claudeAvailable() && read().provider === "claude" ? "claude" : "gemini";
}

export const setProvider = (provider: AiProvider) => save({ provider });

export const isClaudeModel = (m: unknown): m is ClaudeModel => CLAUDE_MODELS.includes(m as ClaudeModel);

/** Lo elegido en el menú; si no se ha elegido, CLAUDE_MODEL o Sonnet. */
export function getClaudeModel(): string {
  const chosen = read().claudeModel;
  return isClaudeModel(chosen) ? chosen : process.env.CLAUDE_MODEL || "sonnet";
}

export const setClaudeModel = (claudeModel: ClaudeModel) => save({ claudeModel });
