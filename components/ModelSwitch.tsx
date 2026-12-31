"use client";

import { useEffect, useState } from "react";

type Provider = "gemini" | "claude";
const OPTIONS: { id: Provider; label: string }[] = [
  { id: "gemini", label: "Gemini" },
  { id: "claude", label: "Claude" },
];

const CLAUDE_MODELS = [
  { id: "haiku", label: "Haiku", hint: "El más rápido. Gasta poco de tu plan." },
  { id: "sonnet", label: "Sonnet", hint: "Equilibrado. El recomendado." },
  { id: "opus", label: "Opus", hint: "Más calidad y más lento. Gasta mucho de tu plan." },
];

/** Botón para elegir con qué IA trabaja toda la app. */
export default function ModelSwitch() {
  const [provider, setProvider] = useState<Provider | null>(null);
  const [saving, setSaving] = useState<Provider | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [claude, setClaude] = useState(true);
  const [claudeModel, setClaudeModel] = useState("");
  const [canLogout, setCanLogout] = useState(false);

  useEffect(() => {
    fetch("/api/ai-provider")
      .then((r) => r.json())
      .then((j) => {
        setProvider(j.provider ?? null);
        setClaudeModel(j.claudeModel ?? "");
        setClaude(j.claudeAvailable !== false);
        setCanLogout(Boolean(j.canLogout));
      })
      .catch(() => {});
  }, []);

  async function choose(next: Provider) {
    if (saving || next === provider) return;
    setSaving(next);
    setError(null);
    try {
      const res = await fetch("/api/ai-provider", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: next }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setProvider(json.provider);
    } catch (err) {
      setError((err as Error).message || "No se pudo cambiar el modelo.");
    } finally {
      setSaving(null);
    }
  }

  async function chooseClaude(next: string) {
    const before = claudeModel;
    setClaudeModel(next);
    setError(null);
    try {
      const res = await fetch("/api/ai-provider", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ claudeModel: next }),
      });
      if (!res.ok) throw new Error();
    } catch {
      setClaudeModel(before);
      setError("No se pudo cambiar el modelo.");
    }
  }

  async function logout() {
    await fetch("/api/login", { method: "DELETE" }).catch(() => {});
    window.location.reload(); // sin sesión, vuelve a pedir la contraseña
  }

  return (
    <div className="mt-auto px-3 pb-5 pt-2">
      <p id="modelo-ia" className="px-3 pb-1.5 text-xs text-ink-600">
        Modelo de IA
      </p>
      <div role="group" aria-labelledby="modelo-ia" className="grid grid-cols-2 gap-1 rounded-xl bg-ink-900 p-1">
        {OPTIONS.map((o) => (
          <button
            key={o.id}
            onClick={() => choose(o.id)}
            disabled={saving !== null || (o.id === "claude" && !claude)}
            aria-pressed={provider === o.id}
            className={`rounded-lg px-2 py-2 text-sm font-medium lg:py-1.5 ${
              provider === o.id ? "bg-brand-600 text-white" : "text-ink-400 hover:text-ink-100 disabled:opacity-40 disabled:hover:text-ink-400"
            }`}
          >
            {saving === o.id ? "Un momento…" : o.label}
          </button>
        ))}
      </div>
      {provider === "claude" && (
        <div role="group" aria-label="Modelo de Claude" className="mt-1 grid grid-cols-3 gap-1 rounded-xl bg-ink-900 p-1">
          {CLAUDE_MODELS.map((m) => (
            <button
              key={m.id}
              onClick={() => m.id !== claudeModel && chooseClaude(m.id)}
              aria-pressed={claudeModel === m.id}
              title={m.hint}
              className={`rounded-lg px-1 py-2 text-xs font-medium lg:py-1.5 ${
                claudeModel === m.id ? "bg-ink-700 text-white" : "text-ink-400 hover:text-ink-100"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      )}
      <p aria-live="polite" className={`px-3 pt-1.5 text-xs ${error ? "text-rose-400" : "text-ink-600"}`}>
        {error ?? (provider === "claude" ? (CLAUDE_MODELS.find((m) => m.id === claudeModel)?.hint ?? "Con tu cuenta de Claude, sin API") : provider ? (claude ? "Plan gratuito de Google" : "Claude solo funciona en tu PC") : "")}
      </p>
      {canLogout && (
        <button onClick={logout} className="mt-2 px-3 py-1 text-xs text-ink-400 hover:text-white">
          Cerrar sesión
        </button>
      )}
    </div>
  );
}
