"use client";

import { FormEvent, useState } from "react";
import StatCard from "@/components/StatCard";
import VideoTable from "@/components/VideoTable";
import { formatNumber } from "@/lib/format";
import type { ChannelInfo, DataSource } from "@/lib/types";

export default function CompetitorsPage() {
  const [query, setQuery] = useState("");
  const [channel, setChannel] = useState<ChannelInfo | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [source, setSource] = useState<DataSource>("mock");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function search(e: FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    setLoading(true);
    setError(null);
    setNotFound(false);
    try {
      const res = await fetch(`/api/competitors?q=${encodeURIComponent(q)}`);
      if (!res.ok) throw new Error(String(res.status));
      const json = await res.json();
      setChannel(json.channel);
      setSource(json.source);
      setNotFound(json.channel === null);
    } catch {
      setError("No se pudo obtener el canal. Inténtalo de nuevo.");
    } finally {
      setLoading(false);
    }
  }

  const tagFrequency = channel
    ? Object.entries(
        channel.recentVideos
          .flatMap((v) => v.tags ?? [])
          .reduce<Record<string, number>>((acc, tag) => {
            const t = tag.toLowerCase();
            acc[t] = (acc[t] ?? 0) + 1;
            return acc;
          }, {})
      )
        .sort((a, b) => b[1] - a[1])
        .slice(0, 15)
    : [];

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <header>
        <h1 className="text-2xl font-bold text-white">Análisis de competidores</h1>
        <p className="mt-1 text-sm text-slate-400">
          Busca un canal y analiza sus estadísticas, vídeos recientes y las
          etiquetas que más usa.
        </p>
      </header>

      <form onSubmit={search} className="flex gap-3">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Nombre del canal competidor…"
          className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm text-slate-200 placeholder:text-slate-600 focus:border-violet-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading || !query.trim()}
          className="rounded-lg bg-violet-600 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-violet-500 disabled:opacity-50"
        >
          {loading ? "Analizando…" : "Analizar"}
        </button>
      </form>

      {error && <p className="text-rose-400">{error}</p>}
      {notFound && <p className="text-slate-400">No se encontró ningún canal con ese nombre.</p>}

      {channel && !notFound && (
        <div className="space-y-6">
          {source === "mock" && (
            <p className="rounded bg-amber-500/15 px-3 py-2 text-xs text-amber-400">
              Mostrando datos de ejemplo. Configura YOUTUBE_API_KEY en .env.local
              para analizar canales reales.
            </p>
          )}

          <section className="flex items-center gap-4 rounded-xl border border-slate-800 bg-slate-900/60 p-6">
            {channel.thumbnail ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={channel.thumbnail}
                alt=""
                className="h-16 w-16 rounded-full object-cover"
              />
            ) : (
              <span className="grid h-16 w-16 place-items-center rounded-full bg-violet-600/30 text-2xl" aria-hidden>
                📺
              </span>
            )}
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-white">{channel.title}</h2>
              <p className="truncate text-sm text-slate-400">{channel.description}</p>
            </div>
          </section>

          <section className="grid grid-cols-3 gap-4">
            <StatCard label="Suscriptores" value={formatNumber(channel.subscribers)} icon="👥" />
            <StatCard label="Vistas totales" value={formatNumber(channel.totalViews)} icon="👁️" />
            <StatCard label="Vídeos" value={formatNumber(channel.videoCount)} icon="🎬" />
          </section>

          {tagFrequency.length > 0 && (
            <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-6">
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-400">
                Etiquetas más usadas en sus vídeos recientes
              </h2>
              <div className="flex flex-wrap gap-2">
                {tagFrequency.map(([tag, count]) => (
                  <span
                    key={tag}
                    className="rounded-full border border-violet-500/30 bg-violet-600/15 px-3 py-1 text-xs text-violet-300"
                  >
                    {tag} {count > 1 && <span className="text-violet-500">×{count}</span>}
                  </span>
                ))}
              </div>
            </section>
          )}

          <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-6">
            <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-slate-400">
              Vídeos recientes
            </h2>
            <VideoTable videos={channel.recentVideos} />
          </section>
        </div>
      )}
    </div>
  );
}
