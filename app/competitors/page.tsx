"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import RecommendedChannels from "@/components/RecommendedChannels";
import Sparkline from "@/components/Sparkline";
import VideoAnalysis, { type VideoRef } from "@/components/VideoAnalysis";
import { formatDate, formatNumber, formatX } from "@/lib/format";
import type { ChannelCandidate, CompetitorRow, CompetitorVideo } from "@/lib/competitors";

type Period = 7 | 30 | 90;
type Format = "all" | "long" | "short";
type SortBy = "outlier" | "vph" | "views";

export default function CompetitorsPage() {
  const [channels, setChannels] = useState<CompetitorRow[] | null>(null);
  const [videos, setVideos] = useState<CompetitorVideo[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [selected, setSelected] = useState<VideoRef | null>(null);
  const closeVideo = useCallback(() => setSelected(null), []);

  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<ChannelCandidate[] | null>(null);

  useEffect(() => {
    fetch("/api/tracked-competitors")
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.error ?? "No se pudieron cargar los competidores");
        return json;
      })
      .then((json) => {
        setChannels(json.channels);
        setVideos(json.videos);
        setError(null);
      })
      .catch((e: Error) => setError(e.message));
  }, [reload]);

  async function add(e: FormEvent | null, value = query) {
    e?.preventDefault();
    if (!value.trim()) return;
    setAdding(true);
    setAddError(null);
    try {
      const res = await fetch("/api/tracked-competitors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: value }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "No se pudo añadir");
      if (json.candidates) {
        if (json.candidates.length === 0) throw new Error("No se encontró ningún canal con ese nombre");
        setCandidates(json.candidates);
        return;
      }
      setCandidates(null);
      setQuery("");
      setReload((n) => n + 1);
    } catch (err) {
      setAddError((err as Error).message);
    } finally {
      setAdding(false);
    }
  }

  async function remove(id: string) {
    await fetch(`/api/tracked-competitors?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    setReload((n) => n + 1);
  }

  const since = channels
    ?.flatMap((c) => c.history.map((h) => h.date))
    .sort()[0];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header>
        <h1 className="text-4xl font-semibold tracking-[-0.035em] text-white">Competidores</h1>
        <p className="mt-1 text-sm text-ink-400">
          Sigue a todos los canales que quieras y compara su crecimiento con el tuyo. Pulsa
          cualquiera de sus vídeos para ver por qué funcionó y cómo adaptarlo a tu canal.
        </p>
      </header>

      <form onSubmit={add} className="flex gap-3">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="@handle, enlace del canal o nombre…"
          className="flex-1 rounded-lg border border-ink-700 bg-ink-900 px-4 py-2.5 text-sm text-ink-200 placeholder:text-ink-600 focus:border-brand-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={adding || !query.trim()}
          className="rounded-lg bg-brand-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-brand-500 disabled:opacity-50"
        >
          {adding ? "Añadiendo…" : "Seguir canal"}
        </button>
      </form>
      {addError && <p className="text-sm text-rose-400">{addError}</p>}

      {candidates && (
        <section className="rounded-xl border border-brand-500/30 bg-brand-500/5 p-4">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-sm text-ink-300">¿Cuál de estos canales es?</p>
            <button
              onClick={() => setCandidates(null)}
              className="text-xs text-ink-500 hover:text-ink-300"
            >
              Cancelar
            </button>
          </div>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {candidates.map((c) => (
              <li key={c.id}>
                <button
                  onClick={() => add(null, c.id)}
                  disabled={adding}
                  className="flex w-full items-center gap-3 rounded-lg bg-ink-900/80 p-2.5 text-left hover:bg-ink-800 disabled:opacity-50"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={c.thumbnail} alt="" className="h-9 w-9 shrink-0 rounded-full" />
                  <span className="min-w-0">
                    <span className="block truncate text-sm text-ink-200">{c.title}</span>
                    <span className="block truncate text-xs text-ink-500">
                      {c.handle} · {formatNumber(c.subscribers)} suscriptores ·{" "}
                      {formatNumber(c.videoCount)} vídeos
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {selected && <VideoAnalysis key={selected.id} video={selected} onClose={closeVideo} />}

      {error ? (
        <p className="text-rose-400">{error}</p>
      ) : !channels ? (
        <p className="text-ink-500">Cargando competidores…</p>
      ) : (
        <>
          <section className="card p-6">
            <h2 className="mb-4 text-base font-semibold text-ink-100">
              Comparativa de canales
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-ink-800 text-left text-xs text-ink-500">
                    <th className="py-2 pr-4 font-medium">Canal</th>
                    <th className="py-2 pr-4 font-medium">Suscriptores</th>
                    <th className="py-2 pr-4 font-medium">Vistas</th>
                    <th className="py-2 pr-4 font-medium">Vídeos</th>
                    <th className="py-2 pr-4 font-medium">Vistas · 7 días</th>
                    <th className="py-2 pr-4 font-medium">Subs · 30 días</th>
                    <th className="py-2 pr-4 font-medium">Evolución</th>
                    <th className="py-2 font-medium" />
                  </tr>
                </thead>
                <tbody>
                  {[...channels]
                    .sort((a, b) => (b.latest?.subscribers ?? 0) - (a.latest?.subscribers ?? 0))
                    .map((c) => (
                      <tr
                        key={c.id}
                        className={`border-b border-ink-800/60 last:border-0 ${c.own ? "bg-brand-500/5" : ""}`}
                      >
                        <td className="py-2.5 pr-4">
                          <a
                            href={`https://www.youtube.com/channel/${c.id}`}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center gap-2.5 hover:text-white"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={c.thumbnail} alt="" className="h-8 w-8 shrink-0 rounded-full" />
                            <span className="truncate text-ink-200">
                              {c.title}
                              {c.own && <span className="ml-1.5 text-xs text-brand-400">(tú)</span>}
                            </span>
                          </a>
                        </td>
                        <td className="py-2.5 pr-4 text-ink-300">{formatNumber(c.latest?.subscribers ?? 0)}</td>
                        <td className="py-2.5 pr-4 text-ink-300">{formatNumber(c.latest?.views ?? 0)}</td>
                        <td className="py-2.5 pr-4 text-ink-400">{formatNumber(c.latest?.videoCount ?? 0)}</td>
                        <td className="py-2.5 pr-4">
                          <Growth g={c.growth7} field="views" />
                        </td>
                        <td className="py-2.5 pr-4">
                          <Growth g={c.growth30} field="subscribers" />
                        </td>
                        <td className="py-2.5 pr-4">
                          <Sparkline values={c.history.map((h) => h.views)} />
                        </td>
                        <td className="py-2.5 text-right">
                          {!c.own && (
                            <button
                              onClick={() => remove(c.id)}
                              title="Dejar de seguir"
                              aria-label={`Dejar de seguir ${c.title}`}
                              className="rounded px-2 py-1 text-xs text-ink-500 hover:bg-rose-500/10 hover:text-rose-400"
                            >
                              ✕
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs text-ink-600">
              {since && <>Historial desde el {formatDate(since)}. </>}
              TubeIQ guarda una foto de cada canal el día que abres esta página; el crecimiento
              aparece a partir del segundo día. YouTube redondea los suscriptores de canales
              grandes.
            </p>
          </section>

          {channels.length <= 1 ? (
            <p className="text-sm text-ink-400">
              Añade tu primer competidor arriba para ver sus vídeos que están funcionando.
            </p>
          ) : (
            <>
              <CompetitorVideos videos={videos} channels={channels} onVideo={setSelected} />
              <TopTags videos={videos.filter((v) => !channels.find((c) => c.id === v.channelId)?.own)} />
            </>
          )}
        </>
      )}

      <RecommendedChannels onFollowed={() => setReload((n) => n + 1)} onVideo={setSelected} />
    </div>
  );
}

function Growth({
  g,
  field,
}: {
  g: CompetitorRow["growth7"];
  field: "views" | "subscribers";
}) {
  if (!g) return <span className="text-xs text-ink-600">desde mañana</span>;
  const n = g[field];
  return (
    <span className={n > 0 ? "text-emerald-400" : n < 0 ? "text-rose-400" : "text-ink-400"}>
      {n > 0 ? "+" : n < 0 ? "−" : ""}
      {formatNumber(Math.abs(n))}
      {(field === "views" ? g.days < 7 : g.days < 30) && (
        <span className="ml-1 text-xs text-ink-500">({g.days} d)</span>
      )}
    </span>
  );
}

function CompetitorVideos({
  videos,
  channels,
  onVideo,
}: {
  videos: CompetitorVideo[];
  channels: CompetitorRow[];
  onVideo: (v: VideoRef) => void;
}) {
  const [period, setPeriod] = useState<Period>(30);
  const [format, setFormat] = useState<Format>("long");
  const [sortBy, setSortBy] = useState<SortBy>("outlier");
  const [includeOwn, setIncludeOwn] = useState(false);
  // Momento de referencia fijo para que el filtro por fecha sea estable
  const [now] = useState(() => Date.now());

  const list = useMemo(() => {
    const ownIds = new Set(channels.filter((c) => c.own).map((c) => c.id));
    const cutoff = now - period * 86400000;
    return videos
      .filter((v) => includeOwn || !ownIds.has(v.channelId))
      .filter((v) => Date.parse(v.publishedAt) >= cutoff)
      .filter((v) => format === "all" || (format === "short") === (v.durationSec <= 180))
      .sort((a, b) =>
        sortBy === "outlier"
          ? (b.outlier ?? 0) - (a.outlier ?? 0)
          : sortBy === "vph"
            ? b.vph - a.vph
            : b.views - a.views
      )
      .slice(0, 25);
  }, [videos, channels, period, format, sortBy, includeOwn, now]);

  const select = "rounded-lg border border-ink-700 bg-ink-900 px-2.5 py-1.5 text-xs text-ink-200";

  return (
    <section className="card p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-ink-100">
          Vídeos de tus competidores que están funcionando
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <select value={format} onChange={(e) => setFormat(e.target.value as Format)} className={select}>
            <option value="long">Vídeos largos</option>
            <option value="short">Shorts</option>
            <option value="all">Todo</option>
          </select>
          <select value={period} onChange={(e) => setPeriod(Number(e.target.value) as Period)} className={select}>
            <option value={7}>Últimos 7 días</option>
            <option value={30}>Últimos 30 días</option>
            <option value={90}>Últimos 90 días</option>
          </select>
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value as SortBy)} className={select}>
            <option value="outlier">Por atípico</option>
            <option value="vph">Por vistas/hora</option>
            <option value="views">Por vistas</option>
          </select>
          <label className="flex items-center gap-1.5 text-xs text-ink-400">
            <input type="checkbox" checked={includeOwn} onChange={(e) => setIncludeOwn(e.target.checked)} />
            Incluir mi canal
          </label>
        </div>
      </div>
      {list.length === 0 ? (
        <p className="text-sm text-ink-500">No hay vídeos en este periodo.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-ink-800 text-left text-xs text-ink-500">
                <th className="py-2 pr-4 font-medium">Vídeo</th>
                <th className="py-2 pr-4 font-medium">Atípico</th>
                <th className="py-2 pr-4 font-medium">Vistas</th>
                <th className="py-2 pr-4 font-medium">Vistas/hora</th>
                <th className="py-2 font-medium">Publicado</th>
              </tr>
            </thead>
            <tbody>
              {list.map((v) => (
                <tr key={v.id} className="border-b border-ink-800/60 last:border-0">
                  <td className="max-w-md py-2.5 pr-4">
                    <button
                      onClick={() => onVideo(v)}
                      title="Ver por qué funcionó y cómo adaptarlo"
                      className="flex w-full items-center gap-3 text-left hover:text-white"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={v.thumbnail} alt="" className="h-9 w-16 shrink-0 rounded object-cover" />
                      <span className="min-w-0">
                        <span className="block truncate text-ink-200">{v.title}</span>
                        <span className="block truncate text-xs text-ink-500">{v.channelTitle}</span>
                      </span>
                    </button>
                  </td>
                  <td
                    className={`py-2.5 pr-4 font-semibold ${
                      v.outlier === null
                        ? "text-ink-500"
                        : v.outlier >= 2
                          ? "text-emerald-400"
                          : v.outlier >= 1
                            ? "text-ink-200"
                            : "text-rose-400"
                    }`}
                  >
                    {v.outlier === null ? "—" : formatX(v.outlier)}
                  </td>
                  <td className="py-2.5 pr-4 text-ink-300">{formatNumber(v.views)}</td>
                  <td className="py-2.5 pr-4 text-ink-400">{formatNumber(Math.round(v.vph))}</td>
                  <td className="py-2.5 text-ink-400">{formatDate(v.publishedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-3 text-xs text-ink-600">
        Pulsa un vídeo para analizarlo. Atípico = vistas ÷ mediana de los últimos 30 vídeos del mismo tipo de ese canal.
      </p>
    </section>
  );
}

function TopTags({ videos }: { videos: CompetitorVideo[] }) {
  const tags = useMemo(() => {
    const count = new Map<string, number>();
    for (const v of videos) {
      for (const t of new Set(v.tags.map((x) => x.toLowerCase().trim()))) {
        count.set(t, (count.get(t) ?? 0) + 1);
      }
    }
    return [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25);
  }, [videos]);
  if (tags.length === 0) return null;
  return (
    <section className="card p-6">
      <h2 className="mb-3 text-base font-semibold text-ink-100">
        Etiquetas más usadas por tus competidores
      </h2>
      <div className="flex flex-wrap gap-2">
        {tags.map(([tag, n]) => (
          <span
            key={tag}
            className="rounded-full border border-brand-500/30 bg-brand-600/15 px-3 py-1 text-xs text-brand-300"
          >
            {tag} {n > 1 && <span className="text-brand-500">×{n}</span>}
          </span>
        ))}
      </div>
    </section>
  );
}
