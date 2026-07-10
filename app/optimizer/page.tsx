"use client";

import { useMemo, useState } from "react";
import ScoreRing from "@/components/ScoreRing";
import { scoreVideo } from "@/lib/seo";

export default function OptimizerPage() {
  const [keyword, setKeyword] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [tagsText, setTagsText] = useState("");

  const tags = useMemo(
    () =>
      tagsText
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
    [tagsText]
  );

  const result = useMemo(
    () => scoreVideo({ keyword, title, description, tags }),
    [keyword, title, description, tags]
  );

  const hasInput = Boolean(keyword.trim() || title.trim());

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <header>
        <h1 className="text-2xl font-bold text-white">Optimizador de vídeos</h1>
        <p className="mt-1 text-sm text-slate-400">
          Pega el título, la descripción y las etiquetas de tu vídeo y obtén una
          puntuación SEO con mejoras concretas. Se recalcula mientras escribes.
        </p>
      </header>

      <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
        <section className="space-y-5">
          <Field label="Palabra clave objetivo">
            <input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Ej.: editar vídeos en el móvil"
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm text-slate-200 placeholder:text-slate-600 focus:border-violet-500 focus:outline-none"
            />
          </Field>
          <Field label={`Título (${title.length}/100)`}>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={100}
              placeholder="Título del vídeo"
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm text-slate-200 placeholder:text-slate-600 focus:border-violet-500 focus:outline-none"
            />
          </Field>
          <Field label={`Descripción (${description.length} caracteres)`}>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={7}
              placeholder="Descripción del vídeo…"
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm text-slate-200 placeholder:text-slate-600 focus:border-violet-500 focus:outline-none"
            />
          </Field>
          <Field label={`Etiquetas separadas por comas (${tags.length})`}>
            <textarea
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              rows={3}
              placeholder="edición de vídeo, tutorial, capcut, cómo editar vídeos gratis…"
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm text-slate-200 placeholder:text-slate-600 focus:border-violet-500 focus:outline-none"
            />
          </Field>
        </section>

        <aside className="space-y-6">
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-6 text-center">
            <ScoreRing score={hasInput ? result.score : 0} label="Puntuación SEO" />
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-400">
              Comprobaciones
            </h2>
            <ul className="space-y-3">
              {result.checks.map((c) => (
                <li key={c.id} className="text-sm">
                  <div className="flex items-start gap-2">
                    <span aria-hidden>{c.passed ? "✅" : "❌"}</span>
                    <div>
                      <span className={c.passed ? "text-slate-300" : "text-slate-200"}>
                        {c.label}
                      </span>
                      {!c.passed && (
                        <p className="mt-0.5 text-xs text-slate-500">{c.advice}</p>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-slate-300">{label}</span>
      {children}
    </label>
  );
}
