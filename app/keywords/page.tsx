"use client";

import { FormEvent, useState } from "react";
import Sparkline from "@/components/Sparkline";
import { scoreBarColor, scoreColor } from "@/lib/format";
import type { DataSource, KeywordResult } from "@/lib/types";

export default function KeywordsPage() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<KeywordResult[] | null>(null);
  const [source, setSource] = useState<DataSource>("mock");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function search(e: FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/keywords?q=${encodeURIComponent(q)}`);
      if (!res.ok) throw new Error(String(res.status));
      const json = await res.json();
      setResults(json.results);
      setSource(json.source);
    } catch {
      setError("No se pudieron obtener las keywords. Inténtalo de nuevo.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <header>
        <h1 className="text-2xl font-bold text-white">Investigación de keywords</h1>
        <p className="mt-1 text-sm text-slate-400">
          Escribe un tema y descubre qué variantes tienen mejor relación
          volumen/competencia.
        </p>
      </header>

      <form onSubmit={search} className="flex gap-3">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Ej.: edición de vídeo, recetas veganas, ajedrez…"
          className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm text-slate-200 placeholder:text-slate-600 focus:border-violet-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading || !query.trim()}
          className="rounded-lg bg-violet-600 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-violet-500 disabled:opacity-50"
        >
          {loading ? "Buscando…" : "Buscar"}
        </button>
      </form>

      {error && <p className="text-rose-400">{error}</p>}

      {results && (
        <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-6">
          {source === "mock" && (
            <p className="mb-4 rounded bg-amber-500/15 px-3 py-2 text-xs text-amber-400">
              Mostrando datos de ejemplo. Configura YOUTUBE_API_KEY en .env.local
              para estimaciones basadas en datos reales.
            </p>
          )}
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="py-2 pr-4 font-medium">Keyword</th>
                <th className="py-2 pr-4 font-medium">Volumen</th>
                <th className="py-2 pr-4 font-medium">Competencia</th>
                <th className="py-2 pr-4 font-medium">Tendencia</th>
                <th className="py-2 font-medium">Puntuación</th>
              </tr>
            </thead>
            <tbody>
              {results.map((k) => (
                <tr key={k.keyword} className="border-b border-slate-800/60 last:border-0">
                  <td className="py-3 pr-4 font-medium text-slate-200">{k.keyword}</td>
                  <td className="py-3 pr-4">
                    <MetricBar value={k.searchVolume} />
                  </td>
                  <td className="py-3 pr-4">
                    <MetricBar value={k.competition} invert />
                  </td>
                  <td className="py-3 pr-4">
                    {k.trend.length > 0 ? (
                      <Sparkline values={k.trend} />
                    ) : (
                      <span className="text-xs text-slate-600">—</span>
                    )}
                  </td>
                  <td className={`py-3 text-lg font-bold ${scoreColor(k.overall)}`}>
                    {k.overall}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}

function MetricBar({ value, invert = false }: { value: number; invert?: boolean }) {
  // Para competencia (invert), un valor alto es malo
  const effective = invert ? 100 - value : value;
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-800">
        <div
          className={`h-full rounded-full ${scoreBarColor(effective)}`}
          style={{ width: `${value}%` }}
        />
      </div>
      <span className="w-8 text-xs text-slate-400">{value}</span>
    </div>
  );
}
