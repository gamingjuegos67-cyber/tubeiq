"use client";

import { FormEvent, useMemo, useState } from "react";
import { formatDate, formatNumber, formatX } from "@/lib/format";
import type { KeywordIdea } from "@/lib/keyword-ideas";
import type { NicheMode, NicheResult, NicheVideo } from "@/lib/niche";
import ForYou from "@/components/ForYou";
import VideoModal from "@/components/VideoModal";

type Filter = "all" | "questions" | "gaps" | "yours";

export default function ResearchPage() {
  const [tab, setTab] = useState<"foryou" | "search">("foryou");
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header>
        <h1 className="text-4xl font-semibold tracking-[-0.035em] text-white">Investigar</h1>
        <p className="mt-1 text-sm text-ink-400">
          «Para ti» prepara ideas a partir de tu canal sin escribir nada. «Buscar tema» descubre
          lo que la gente busca de verdad en YouTube, qué búsquedas aún no cubres y quién
          posiciona en cada una.
        </p>
      </header>
      <div className="flex gap-2">
        {(
          [
            ["foryou", "Para ti"],
            ["search", "Buscar tema"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`rounded-lg px-4 py-2 text-sm font-medium ${
              tab === id ? "bg-brand-600 text-white" : "bg-ink-900 text-ink-400 hover:text-ink-200"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      <div hidden={tab !== "foryou"}>
        <ForYou />
      </div>
      <div hidden={tab !== "search"}>
        <SearchTab />
      </div>
    </div>
  );
}

function SearchTab() {
  const [open, setOpen] = useState<NicheVideo | null>(null);
  const [seed, setSeed] = useState("");
  const [ideas, setIdeas] = useState<KeywordIdea[] | null>(null);
  const [meta, setMeta] = useState({ withChannel: false, withTerms: false });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");

  const [niche, setNiche] = useState<NicheResult | null>(null);
  const [nicheLoading, setNicheLoading] = useState<string | null>(null);
  const [nicheError, setNicheError] = useState<string | null>(null);

  async function search(e: FormEvent) {
    e.preventDefault();
    const q = seed.trim();
    if (!q) return;
    setLoading(true);
    setError(null);
    setNiche(null);
    try {
      const res = await fetch(`/api/keyword-ideas?q=${encodeURIComponent(q)}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "No se pudieron obtener ideas");
      setIdeas(json.ideas);
      setMeta({ withChannel: json.withChannel, withTerms: json.withTerms });
      setFilter("all");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function analyze(keyword: string, mode: NicheMode) {
    setNicheLoading(`${mode}:${keyword}`);
    setNicheError(null);
    try {
      const res = await fetch(`/api/niche?q=${encodeURIComponent(keyword)}&mode=${mode}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "No se pudo analizar");
      setNiche(json);
      setTimeout(() => document.getElementById("niche")?.scrollIntoView({ behavior: "smooth" }), 50);
    } catch (err) {
      setNicheError((err as Error).message);
    } finally {
      setNicheLoading(null);
    }
  }

  const shown = useMemo(() => {
    if (!ideas) return [];
    return ideas
      .filter((i) =>
        filter === "questions"
          ? i.question
          : filter === "gaps"
            ? !i.covered
            : filter === "yours"
              ? (i.yourViews ?? 0) > 0
              : true
      )
      .slice(0, 60);
  }, [ideas, filter]);

  const counts = ideas && {
    all: ideas.length,
    questions: ideas.filter((i) => i.question).length,
    gaps: ideas.filter((i) => !i.covered).length,
    yours: ideas.filter((i) => (i.yourViews ?? 0) > 0).length,
  };

  return (
    <div className="space-y-6">
      <form onSubmit={search} className="flex gap-3">
        <input
          value={seed}
          onChange={(e) => setSeed(e.target.value)}
          placeholder="Ej.: claude code, humedad samsung, editar vídeo con ia…"
          className="flex-1 rounded-lg border border-ink-700 bg-ink-900 px-4 py-2.5 text-sm text-ink-200 placeholder:text-ink-600 focus:border-brand-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading || !seed.trim()}
          className="rounded-lg bg-brand-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-brand-500 disabled:opacity-50"
        >
          {loading ? "Buscando…" : "Buscar ideas"}
        </button>
      </form>
      {error && <p className="text-sm text-rose-400">{error}</p>}

      {ideas && counts && (
        <section className="card p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-ink-100">
              Lo que la gente busca
            </h2>
            <button
              onClick={() => analyze(seed.trim(), "outliers")}
              disabled={nicheLoading !== null}
              className="rounded-lg border border-brand-500/40 px-3 py-1.5 text-xs font-medium text-brand-300 hover:bg-brand-500/10 disabled:opacity-50"
            >
              {nicheLoading === `outliers:${seed.trim()}` ? "Buscando…" : "Vídeos que están explotando en este tema"}
            </button>
          </div>

          <div className="mb-4 flex flex-wrap gap-2">
            {(
              [
                ["all", "Todas"],
                ["questions", "Preguntas"],
                ["gaps", "Sin vídeo tuyo"],
                ...(meta.withTerms ? [["yours", "Ya te traen vistas"]] : []),
              ] as [Filter, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setFilter(key)}
                className={`rounded-full px-3 py-1 text-xs ${
                  filter === key
                    ? "bg-brand-600 text-white"
                    : "bg-ink-800 text-ink-400 hover:text-ink-200"
                }`}
              >
                {label} <span className="opacity-60">{counts[key]}</span>
              </button>
            ))}
          </div>

          {shown.length === 0 ? (
            <p className="text-sm text-ink-500">Nada en este filtro.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-ink-800 text-left text-xs text-ink-500">
                  <th className="py-2 pr-4 font-medium">Búsqueda</th>
                  <th className="py-2 pr-4 font-medium">Popularidad</th>
                  {meta.withTerms && <th className="py-2 pr-4 font-medium">Tus vistas</th>}
                  {meta.withChannel && <th className="py-2 pr-4 font-medium">Tu canal</th>}
                  <th className="py-2 font-medium" />
                </tr>
              </thead>
              <tbody>
                {shown.map((i) => (
                  <tr key={i.keyword} className="border-b border-ink-800/60 last:border-0">
                    <td className="py-2 pr-4 text-ink-200">
                      {i.keyword}
                      {i.question && <span className="ml-2 text-xs text-sky-400">pregunta</span>}
                    </td>
                    <td className="py-2 pr-4">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-20 overflow-hidden rounded-full bg-ink-800">
                          <div className="h-full rounded-full bg-brand-500" style={{ width: `${i.popularity}%` }} />
                        </div>
                        <span className="w-7 text-xs text-ink-500">{i.popularity}</span>
                      </div>
                    </td>
                    {meta.withTerms && (
                      <td className="py-2 pr-4 text-ink-400">
                        {i.yourViews ? formatNumber(i.yourViews) : <span className="text-ink-600">—</span>}
                      </td>
                    )}
                    {meta.withChannel && (
                      <td className="py-2 pr-4 text-xs">
                        {i.covered ? (
                          <span className="text-ink-500">ya tienes vídeo</span>
                        ) : (
                          <span className="text-emerald-400">oportunidad</span>
                        )}
                      </td>
                    )}
                    <td className="py-2 text-right whitespace-nowrap">
                      <button
                        onClick={() => analyze(i.keyword, "ranking")}
                        disabled={nicheLoading !== null}
                        className="rounded px-2 py-1 text-xs text-brand-300 hover:bg-brand-500/10 disabled:opacity-50"
                      >
                        {nicheLoading === `ranking:${i.keyword}` ? "Analizando…" : "Competencia →"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="mt-3 text-xs text-ink-600">
            Del autocompletado de YouTube (gratis, sin cuota). Popularidad = cuántas veces y cuán
            arriba aparece la búsqueda en las sugerencias: es relativa, no un volumen exacto.
            &quot;Competencia&quot; y &quot;Vídeos que están explotando&quot; usan la búsqueda de
            la API (~100 unidades de cuota cada una; se guardan 6 h).
          </p>
        </section>
      )}

      {nicheError && <p className="text-sm text-rose-400">{nicheError}</p>}
      {niche && <NicheView result={niche} onOpen={setOpen} />}
      {open && <VideoModal video={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function NicheView({ result, onOpen }: { result: NicheResult; onOpen: (v: NicheVideo) => void }) {
  const s = result.summary;
  const tone = !s ? "" : s.competition < 40 ? "text-emerald-400" : s.competition < 65 ? "text-amber-400" : "text-rose-400";
  const videos =
    result.mode === "outliers"
      ? [...result.videos].sort((a, b) => (b.outlier ?? 0) - (a.outlier ?? 0))
      : result.videos;

  return (
    <section id="niche" className="card p-6">
      <h2 className="mb-1 text-base font-semibold text-ink-100">
        {result.mode === "ranking" ? "Quién posiciona en" : "Vídeos que están explotando sobre"}{" "}
        <span className="normal-case text-white">“{result.query}”</span>
      </h2>
      <p className="mb-4 text-xs text-ink-500">
        {result.mode === "ranking"
          ? "Primeros resultados de la búsqueda de YouTube, en orden."
          : "Los vídeos con más vistas de los últimos 90 días, ordenados por cuánto superan lo normal en su canal."}
      </p>

      {s && (
        <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-4">
          <Stat label="Competencia" value={`${s.competition}/100`} className={tone} />
          <Stat label="Suscriptores (mediana)" value={formatNumber(s.medianSubs)} />
          <Stat label="Vistas (mediana)" value={formatNumber(s.medianViews)} />
          <Stat label="Canales < 10 K subs" value={`${s.smallChannels} de ${result.videos.length}`} />
          <p className={`sm:col-span-4 text-sm ${tone}`}>
            {s.verdict}{" "}
            <span className="text-ink-500">
              {s.recent} de los {result.videos.length} vídeos tienen menos de 6 meses.
            </span>
          </p>
        </div>
      )}

      {videos.length === 0 ? (
        <p className="text-sm text-ink-500">YouTube no devolvió vídeos para esta búsqueda.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-ink-800 text-left text-xs text-ink-500">
                {result.mode === "ranking" && <th className="py-2 pr-3 font-medium">#</th>}
                <th className="py-2 pr-4 font-medium">Vídeo</th>
                <th className="py-2 pr-4 font-medium">Vistas</th>
                <th className="py-2 pr-4 font-medium">Subs del canal</th>
                <th className="py-2 pr-4 font-medium" title="Vistas ÷ media de vistas por vídeo de su canal">
                  Atípico
                </th>
                <th className="py-2 font-medium">Publicado</th>
              </tr>
            </thead>
            <tbody>
              {videos.map((v, idx) => (
                <tr key={v.id} className="border-b border-ink-800/60 last:border-0">
                  {result.mode === "ranking" && <td className="py-2.5 pr-3 text-ink-500">{idx + 1}</td>}
                  <td className="max-w-md py-2.5 pr-4">
                    <button
                      type="button"
                      onClick={() => onOpen(v)}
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
                  <td className="py-2.5 pr-4 text-ink-300">{formatNumber(v.views)}</td>
                  <td className={`py-2.5 pr-4 ${v.channelSubs < 10000 ? "text-emerald-400" : "text-ink-400"}`}>
                    {formatNumber(v.channelSubs)}
                  </td>
                  <td
                    className={`py-2.5 pr-4 font-semibold ${
                      v.outlier === null
                        ? "text-ink-500"
                        : v.outlier >= 3
                          ? "text-emerald-400"
                          : v.outlier >= 1
                            ? "text-ink-200"
                            : "text-ink-500"
                    }`}
                  >
                    {v.outlier === null ? "—" : formatX(v.outlier)}
                  </td>
                  <td className="py-2.5 text-ink-400">{formatDate(v.publishedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-3 text-xs text-ink-600">
        En verde, canales con menos de 10 K suscriptores: si ellos posicionan, tú también puedes.
      </p>
    </section>
  );
}

function Stat({ label, value, className = "text-white" }: { label: string; value: string; className?: string }) {
  return (
    <div className="rounded-lg bg-ink-950/60 p-3">
      <p className="text-xs text-ink-500">{label}</p>
      <p className={`mt-1 text-lg font-bold ${className}`}>{value}</p>
    </div>
  );
}
