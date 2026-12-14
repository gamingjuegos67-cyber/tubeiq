"use client";

import { useEffect, useState } from "react";
import { formatX } from "@/lib/format";
import type { KeywordIdea } from "@/lib/keyword-ideas";
import { lintTitle } from "@/lib/title-lint";

// Sugerencias del optimizador: palabras clave reales del autocompletado de
// YouTube y títulos escritos por la IA con los patrones de tu canal. Cada
// sugerencia se puede usar en el formulario o aplicar directamente al vídeo.

interface AiTitle {
  title: string;
  why: string;
  fit: number;
}

export default function OptimizerSuggestions(props: {
  seed: string;
  keyword: string;
  title: string;
  tags: string[];
  format: "largo" | "short";
  canApply: boolean;
  applying: boolean;
  onKeyword: (k: string) => void;
  onAddTags: (tags: string[]) => void;
  onUseTitle: (t: string) => void;
  onApplyTitle: (t: string) => void;
}) {
  const [ideas, setIdeas] = useState<KeywordIdea[] | null>(null);
  const [kwLoading, setKwLoading] = useState(Boolean(props.seed));
  const [kwSeed, setKwSeed] = useState(props.seed);
  const [titles, setTitles] = useState<AiTitle[] | null>(null);
  const [tLoading, setTLoading] = useState(false);
  const [error, setError] = useState("");

  // al cargar un vídeo, busca palabras clave a partir de su tema
  useEffect(() => {
    if (!props.seed) return;
    fetch(`/api/keyword-ideas?q=${encodeURIComponent(props.seed)}`)
      .then((r) => r.json())
      .then((j) => setIdeas(j.ideas ?? []))
      .catch(() => setIdeas([]))
      .finally(() => setKwLoading(false));
    // solo al montar: el padre cambia la key al cargar otro vídeo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function searchKeywords(seed: string) {
    if (!seed.trim()) return;
    setKwSeed(seed);
    setKwLoading(true);
    try {
      const r = await fetch(`/api/keyword-ideas?q=${encodeURIComponent(seed)}`);
      setIdeas((await r.json()).ideas ?? []);
    } catch {
      setIdeas([]);
    } finally {
      setKwLoading(false);
    }
  }

  async function suggestTitles() {
    setTLoading(true);
    setError("");
    try {
      const r = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          task: "titles",
          topic: props.keyword.trim() || props.title,
          current: props.title,
          format: props.format,
        }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "La IA no respondió");
      setTitles(j.titles);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setTLoading(false);
    }
  }

  const tagSet = new Set(props.tags.map((t) => t.toLowerCase()));
  const top = (ideas ?? []).slice().sort((a, b) => b.popularity - a.popularity).slice(0, 16);
  const missing = top.filter((i) => !tagSet.has(i.keyword)).slice(0, 8).map((i) => i.keyword);

  return (
    <section className="space-y-5 rounded-xl border border-violet-500/30 bg-violet-500/5 p-5">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-violet-300">Palabras clave sugeridas</h2>
          <button
            onClick={() => searchKeywords(props.keyword || props.seed)}
            disabled={kwLoading || !(props.keyword || props.seed)}
            className="text-xs text-violet-300 hover:text-violet-200 disabled:opacity-50"
          >
            Buscar con «{(props.keyword || props.seed).slice(0, 30)}»
          </button>
        </div>
        <p className="mb-2 text-xs text-slate-500">
          Búsquedas reales del autocompletado de YouTube{kwSeed ? ` sobre «${kwSeed}»` : ""}. Pulsa una para
          usarla como palabra clave; <b>+</b> la añade a las etiquetas.
        </p>
        {kwLoading ? (
          <p className="text-sm text-slate-400">Buscando…</p>
        ) : top.length === 0 ? (
          <p className="text-sm text-slate-500">Sin sugerencias para este tema.</p>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              {top.map((i) => (
                <span
                  key={i.keyword}
                  className={`inline-flex items-center overflow-hidden rounded-full text-xs ${
                    props.keyword === i.keyword ? "bg-violet-600 text-white" : "bg-slate-800 text-slate-300"
                  }`}
                >
                  <button onClick={() => props.onKeyword(i.keyword)} className="px-2.5 py-1 hover:bg-white/10" title="Usar como palabra clave">
                    {i.keyword} <span className="opacity-60">· {i.popularity}</span>
                  </button>
                  {!tagSet.has(i.keyword) && (
                    <button onClick={() => props.onAddTags([i.keyword])} className="border-l border-white/10 px-2 py-1 hover:bg-white/10" title="Añadir a etiquetas">
                      +
                    </button>
                  )}
                </span>
              ))}
            </div>
            {missing.length > 0 && (
              <button onClick={() => props.onAddTags(missing)} className="mt-3 text-xs text-violet-300 hover:text-violet-200">
                + Añadir las {missing.length} más buscadas a las etiquetas
              </button>
            )}
          </>
        )}
      </div>

      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-violet-300">Títulos sugeridos</h2>
          <button
            onClick={suggestTitles}
            disabled={tLoading || !(props.keyword || props.title)}
            className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-violet-500 disabled:opacity-50"
          >
            {tLoading ? "Escribiendo títulos… (hasta 1 min)" : titles ? "Otros 10 títulos" : "Sugerir 10 títulos con IA"}
          </button>
        </div>
        <p className="mb-2 text-xs text-slate-500">
          Basados en la palabra clave, el título actual y lo que funciona en tu canal. Ordenados por encaje.
        </p>
        {error && <p className="text-sm text-rose-400">{error}</p>}
        {titles && (
          <ul className="space-y-2">
            {titles.map((t) => {
              const lint = lintTitle(t.title);
              return (
                <li key={t.title} className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                  <p className="text-sm text-white">{t.title}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {lint.chars} car. · encaje con tu canal{" "}
                    <span className={t.fit >= 1.05 ? "text-emerald-400" : t.fit <= 0.95 ? "text-rose-400" : ""}>{formatX(t.fit)}</span>
                    {lint.issues.filter((i) => i.kind !== "móvil").map((i) => (
                      <span key={i.message} className="ml-2 text-amber-400/90">· {i.message}</span>
                    ))}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">{t.why}</p>
                  <div className="mt-2 flex gap-2">
                    <button
                      onClick={() => props.onUseTitle(t.title)}
                      className="rounded border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800"
                    >
                      Usar en el formulario
                    </button>
                    {props.canApply && (
                      <button
                        onClick={() => props.onApplyTitle(t.title)}
                        disabled={props.applying}
                        className="rounded bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
                      >
                        Aplicar al vídeo en YouTube
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
