"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import TrafficBars from "@/components/TrafficBars";
import { formatDate, formatNumber, formatX } from "@/lib/format";
import type { ChannelVideo, VideoKind } from "@/lib/channel-videos";
import type { BucketPattern, FeaturePattern, PatternsResult } from "@/lib/patterns";
import type { SearchTerm, TrafficSource } from "@/lib/youtube-analytics";

type Tab = "patterns" | "outliers" | "search" | "traffic";

const KINDS: { id: VideoKind; label: string }[] = [
  { id: "long", label: "Vídeos largos" },
  { id: "short", label: "Shorts" },
  { id: "live", label: "Directos" },
];

const TABS: { id: Tab; label: string }[] = [
  { id: "patterns", label: "Patrones de contenido" },
  { id: "outliers", label: "Atípicos" },
  { id: "search", label: "Búsquedas reales" },
  { id: "traffic", label: "Tráfico" },
];

function xColor(n: number | null): string {
  if (n === null) return "text-slate-500";
  if (n >= 2) return "text-emerald-400";
  if (n >= 1) return "text-slate-200";
  return "text-rose-400";
}

export default function ChannelPage() {
  const [tab, setTab] = useState<Tab>("patterns");
  const [kind, setKind] = useState<VideoKind>("long");
  const [videos, setVideos] = useState<ChannelVideo[] | null>(null);
  const [patterns, setPatterns] = useState<Record<VideoKind, PatternsResult> | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/channel/analysis")
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.error ?? "No se pudo analizar el canal");
        return json;
      })
      .then((json) => {
        setVideos(json.videos);
        setPatterns(json.patterns);
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  const counts = useMemo(() => {
    const c: Record<VideoKind, number> = { long: 0, short: 0, live: 0 };
    for (const v of videos ?? []) c[v.kind]++;
    return c;
  }, [videos]);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-white">Análisis del canal</h1>
        <p className="mt-1 text-sm text-slate-400">
          Qué funciona en tu canal, según todos tus vídeos publicados.
        </p>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="flex gap-1 rounded-lg bg-slate-900 p-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`rounded-md px-3 py-1.5 text-sm ${
                tab === t.id ? "bg-violet-600 text-white" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>
        {(tab === "patterns" || tab === "outliers") && (
          <div className="flex gap-1">
            {KINDS.map((k) => (
              <button
                key={k.id}
                onClick={() => setKind(k.id)}
                className={`rounded-full border px-3 py-1 text-xs ${
                  kind === k.id
                    ? "border-violet-500 bg-violet-500/15 text-violet-300"
                    : "border-slate-700 text-slate-400 hover:text-slate-200"
                }`}
              >
                {k.label} {videos && <span className="text-slate-500">({counts[k.id]})</span>}
              </button>
            ))}
          </div>
        )}
      </div>

      {tab === "search" ? (
        <SearchTermsView />
      ) : tab === "traffic" ? (
        <TrafficView />
      ) : error ? (
        <p className="text-rose-400">{error}</p>
      ) : !videos || !patterns ? (
        <p className="text-slate-500">
          Analizando todos tus vídeos… la primera vez tarda unos 20-30 segundos.
        </p>
      ) : tab === "patterns" ? (
        <PatternsView p={patterns[kind]} />
      ) : (
        <OutliersView videos={videos.filter((v) => v.kind === kind)} />
      )}

      {(tab === "patterns" || tab === "outliers") && (
        <p className="text-xs text-slate-600">
          Atípico = vistas del vídeo ÷ vistas habituales (mediana de los 30 vídeos del mismo
          tipo publicados más cerca en el tiempo). Los vídeos de menos de 7 días no se puntúan.
          Shorts = vídeos de 3 minutos o menos.
        </p>
      )}
    </div>
  );
}

/* ───────────────────────── Patrones ───────────────────────── */

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-6">
      <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-slate-400">{title}</h2>
      {children}
    </section>
  );
}

function PatternsView({ p }: { p: PatternsResult }) {
  if (!p.enough) {
    return (
      <p className="text-slate-400">
        Hacen falta al menos 12 vídeos de este tipo con más de una semana para sacar patrones
        (hay {p.analyzed}).
      </p>
    );
  }
  const works = p.features.filter((f) => f.lift >= 1.05);
  const fails = p.features.filter((f) => f.lift <= 0.95).reverse();
  const best = (list: BucketPattern[]) =>
    list.length ? [...list].sort((a, b) => b.median - a.median)[0] : null;
  const bestHour = best(p.hour);
  const bestDay = best(p.weekday);
  const bestDuration = best(p.duration);

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-violet-500/30 bg-violet-500/10 p-6">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-violet-300">
          Qué hacer en tu próximo vídeo
        </h2>
        <ul className="space-y-2 text-sm text-slate-200">
          {works[0] && (
            <li>
              ✍️ {works[0].advice} Esos títulos consiguen{" "}
              <b className="text-emerald-400">{formatX(works[0].lift)}</b> tus vistas habituales.
            </li>
          )}
          {p.bestWords[0] && (
            <li>
              🔑 Habla de <b>«{p.bestWords.slice(0, 3).map((w) => w.word).join("», «")}»</b>: son
              las palabras de tus títulos con más tirón.
            </li>
          )}
          {bestDay && bestHour && (
            <li>
              🕒 Tus vídeos publicados en <b>{bestDay.label.toLowerCase()}</b> y entre las{" "}
              <b>{bestHour.label}</b> rinden mejor.
            </li>
          )}
          {bestDuration && (
            <li>
              ⏱️ Duración que mejor te funciona: <b>{bestDuration.label}</b>.
            </li>
          )}
          {fails[0] && (
            <li>
              ⚠️ Evita: <b>{fails[0].label.toLowerCase()}</b> ({formatX(fails[0].lift)} tus
              vistas habituales).
            </li>
          )}
        </ul>
        <p className="mt-3 text-xs text-slate-500">
          Basado en {p.analyzed} vídeos. Son correlaciones, no garantías.
        </p>
      </section>

      <Card title="Qué funciona en tus títulos">
        {works.length ? (
          <FeatureList features={works} positive />
        ) : (
          <p className="text-sm text-slate-500">Ningún rasgo destaca claramente.</p>
        )}
      </Card>

      {fails.length > 0 && (
        <Card title="Qué no funciona en tus títulos">
          <FeatureList features={fails} positive={false} />
        </Card>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <Card title="Día de publicación">
          <Bars data={p.weekday} />
        </Card>
        <Card title="Hora de publicación">
          <Bars data={p.hour} />
        </Card>
        {p.duration.length > 0 && (
          <Card title="Duración">
            <Bars data={p.duration} />
          </Card>
        )}
        <Card title="Palabras en tus títulos">
          <p className="mb-2 text-xs text-slate-500">Con más tirón</p>
          <Chips words={p.bestWords} good />
          {p.worstWords.length > 0 && (
            <>
              <p className="mb-2 mt-4 text-xs text-slate-500">Con menos tirón</p>
              <Chips words={p.worstWords} good={false} />
            </>
          )}
        </Card>
      </div>

      {p.duplicates.length > 0 && (
        <Card title="Títulos repetidos">
          <ul className="space-y-4">
            {p.duplicates.map((d) => (
              <li key={d.title} className="text-sm">
                <p className="text-slate-200">{d.title}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {d.videos
                    .map(
                      (v) =>
                        `${formatDate(v.publishedAt)}: ${formatNumber(v.views)} vistas${
                          v.outlier !== null ? ` (${formatX(v.outlier)})` : ""
                        }`
                    )
                    .join(" → ")}
                </p>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

function FeatureList({ features, positive }: { features: FeaturePattern[]; positive: boolean }) {
  return (
    <ol className="space-y-5">
      {features.map((f, i) => (
        <li key={f.id}>
          <p className="font-medium text-slate-100">
            {i + 1}. {f.label}
          </p>
          <p className="mt-0.5 text-xs text-slate-400">
            <b className={positive ? "text-emerald-400" : "text-rose-400"}>{formatX(f.lift)}</b>{" "}
            tus vistas habituales · en el {f.pctTop} % de tus mejores vídeos vs. el {f.pctBottom} %
            de los peores
            {f.count < 8 && <span className="text-amber-400"> · solo {f.count} vídeos, tómalo con cautela</span>}
          </p>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            {f.examples.map((v) => (
              <Link
                key={v.id}
                href={`/video/${v.id}`}
                className="flex items-center gap-2 rounded-lg bg-slate-800/50 p-2 hover:bg-slate-800"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={v.thumbnail} alt="" className="h-9 w-16 shrink-0 rounded object-cover" />
                <span className="min-w-0">
                  <span className={`block text-xs font-semibold ${xColor(v.outlier)}`}>
                    {formatX(v.outlier)}
                  </span>
                  <span className="block truncate text-xs text-slate-300">{v.title}</span>
                </span>
              </Link>
            ))}
          </div>
        </li>
      ))}
    </ol>
  );
}

function Bars({ data }: { data: BucketPattern[] }) {
  const max = Math.max(...data.map((d) => d.median), 0.01);
  return (
    <ul className="space-y-2">
      {data.map((d) => (
        <li key={d.label} className="grid grid-cols-[90px_1fr_80px] items-center gap-3 text-xs">
          <span className="text-slate-400">{d.label}</span>
          <span className="h-2.5 rounded-full bg-slate-800">
            <span
              className={`block h-2.5 rounded-full ${d.median >= 1 ? "bg-violet-500" : "bg-slate-600"}`}
              style={{ width: `${(d.median / max) * 100}%` }}
            />
          </span>
          <span className="text-right text-slate-300">
            {formatX(d.median)} <span className="text-slate-600">({d.count})</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function Chips({ words, good }: { words: PatternsResult["bestWords"]; good: boolean }) {
  return (
    <div className="flex flex-wrap gap-2">
      {words.map((w) => (
        <span
          key={w.word}
          title={`${w.count} vídeos`}
          className={`rounded-full px-2.5 py-1 text-xs ${
            good ? "bg-emerald-500/10 text-emerald-300" : "bg-rose-500/10 text-rose-300"
          }`}
        >
          {w.word} · {formatX(w.median)}
        </span>
      ))}
    </div>
  );
}

/* ───────────────────────── Atípicos ───────────────────────── */

type Sort = "top" | "bottom" | "recent";

function OutliersView({ videos }: { videos: ChannelVideo[] }) {
  const [sort, setSort] = useState<Sort>("top");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(50);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = videos.filter((v) => !q || v.title.toLowerCase().includes(q));
    const byDate = (a: ChannelVideo, b: ChannelVideo) =>
      Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
    if (sort === "recent") return [...filtered].sort(byDate);
    const scored = filtered.filter((v) => v.outlier !== null);
    return scored.sort((a, b) =>
      sort === "top" ? b.outlier! - a.outlier! : a.outlier! - b.outlier!
    );
  }, [videos, sort, query]);

  return (
    <Card title={`Atípicos (${list.length})`}>
      <div className="mb-4 flex flex-wrap gap-3">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar en tus vídeos…"
          className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-200 placeholder:text-slate-600 focus:border-violet-500 focus:outline-none"
        />
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value as Sort)}
          className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-200"
        >
          <option value="top">Más por encima de lo habitual</option>
          <option value="bottom">Más por debajo de lo habitual</option>
          <option value="recent">Más recientes</option>
        </select>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-800 text-left text-xs uppercase tracking-wide text-slate-500">
              <th className="py-2 pr-4 font-medium">Vídeo</th>
              <th className="py-2 pr-4 font-medium">Atípico</th>
              <th className="py-2 pr-4 font-medium">Vistas</th>
              <th className="py-2 pr-4 font-medium">Habituales</th>
              <th className="py-2 pr-4 font-medium">Publicado</th>
              <th className="py-2 font-medium" />
            </tr>
          </thead>
          <tbody>
            {list.slice(0, limit).map((v) => (
              <tr key={v.id} className="border-b border-slate-800/60 last:border-0">
                <td className="max-w-sm py-2.5 pr-4">
                  <Link
                    href={`/video/${v.id}`}
                    className="flex items-center gap-3 hover:text-white"
                    title="Ver retención y tráfico"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={v.thumbnail} alt="" className="h-9 w-16 shrink-0 rounded object-cover" />
                    <span className="truncate text-slate-200 hover:underline">{v.title}</span>
                  </Link>
                </td>
                <td className={`py-2.5 pr-4 font-semibold ${xColor(v.outlier)}`}>
                  {v.outlier === null ? "nuevo" : formatX(v.outlier)}
                </td>
                <td className="py-2.5 pr-4 text-slate-300">{formatNumber(v.views)}</td>
                <td className="py-2.5 pr-4 text-slate-500">{formatNumber(Math.round(v.baseline))}</td>
                <td className="py-2.5 pr-4 text-slate-400">{formatDate(v.publishedAt)}</td>
                <td className="py-2.5">
                  <Link
                    href={`/optimizer?video=${v.id}`}
                    className="whitespace-nowrap rounded px-2 py-1 text-xs text-violet-300 hover:bg-violet-500/15"
                  >
                    Optimizar →
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {list.length > limit && (
        <button
          onClick={() => setLimit((n) => n + 50)}
          className="mt-4 w-full rounded-lg border border-slate-700 py-2 text-sm text-slate-300 hover:bg-slate-800"
        >
          Ver 50 más
        </button>
      )}
    </Card>
  );
}

/* ───────────────────────── Búsquedas ───────────────────────── */

function SearchTermsView() {
  const [days, setDays] = useState(28);
  const [state, setState] = useState<{
    loading: boolean;
    connected?: boolean;
    expired?: boolean;
    error?: string;
    terms: SearchTerm[];
  }>({ loading: true, terms: [] });

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/channel/search-terms?days=${days}`)
      .then((r) => r.json())
      .then((json) => {
        if (!cancelled) setState({ loading: false, ...json });
      })
      .catch(() => {
        if (!cancelled) setState({ loading: false, error: "No se pudo cargar", terms: [] });
      });
    return () => {
      cancelled = true;
    };
  }, [days]);

  if (!state.loading && !state.connected) {
    return (
      <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-300">
        {state.expired ? "La sesión con Google caducó. " : ""}
        Las búsquedas reales salen de YouTube Analytics.{" "}
        <a href="/api/auth/google" className="font-medium text-violet-300 underline">
          Conecta tu cuenta de Google
        </a>{" "}
        para verlas.
      </div>
    );
  }

  const maxViews = Math.max(...state.terms.map((t) => t.views), 1);
  return (
    <Card title="Búsquedas de YouTube que te traen vistas">
      <div className="mb-4 flex items-center justify-between gap-3">
        <p className="text-xs text-slate-500">
          Lo que la gente escribió en el buscador de YouTube antes de ver tus vídeos. Úsalas en
          títulos, descripciones y etiquetas.
        </p>
        <select
          value={days}
          onChange={(e) => {
            setState((s) => ({ ...s, loading: true }));
            setDays(Number(e.target.value));
          }}
          className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-slate-200"
        >
          <option value={7}>7 días</option>
          <option value={28}>28 días</option>
          <option value={90}>90 días</option>
          <option value={365}>365 días</option>
        </select>
      </div>
      {state.loading ? (
        <p className="text-sm text-slate-500">Cargando…</p>
      ) : state.error ? (
        <p className="text-sm text-rose-400">{state.error}</p>
      ) : state.terms.length === 0 ? (
        <p className="text-sm text-slate-500">No hay búsquedas registradas en este periodo.</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-800 text-left text-xs uppercase tracking-wide text-slate-500">
              <th className="py-2 pr-4 font-medium">Búsqueda</th>
              <th className="w-1/3 py-2 pr-4 font-medium">Vistas</th>
              <th className="py-2 font-medium">Minutos vistos</th>
            </tr>
          </thead>
          <tbody>
            {state.terms.map((t) => (
              <tr key={t.term} className="border-b border-slate-800/60 last:border-0">
                <td className="py-2 pr-4 text-slate-200">{t.term}</td>
                <td className="py-2 pr-4">
                  <div className="flex items-center gap-2">
                    <span className="h-2 rounded-full bg-violet-500" style={{ width: `${(t.views / maxViews) * 75}%` }} />
                    <span className="shrink-0 whitespace-nowrap text-slate-300">{formatNumber(t.views)}</span>
                  </div>
                </td>
                <td className="py-2 text-slate-400">{formatNumber(t.minutes)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}

/* ───────────────────────── Tráfico ───────────────────────── */

function TrafficView() {
  const [days, setDays] = useState(28);
  const [state, setState] = useState<{
    loading: boolean;
    connected?: boolean;
    expired?: boolean;
    error?: string;
    sources: TrafficSource[];
  }>({ loading: true, sources: [] });

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/channel/traffic?days=${days}`)
      .then((r) => r.json())
      .then((json) => {
        if (!cancelled) setState({ loading: false, ...json });
      })
      .catch(() => {
        if (!cancelled) setState({ loading: false, error: "No se pudo cargar", sources: [] });
      });
    return () => {
      cancelled = true;
    };
  }, [days]);

  if (!state.loading && !state.connected) {
    return (
      <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-300">
        {state.expired ? "La sesión con Google caducó. " : ""}
        Las fuentes de tráfico salen de YouTube Analytics.{" "}
        <a href="/api/auth/google" className="font-medium text-violet-300 underline">
          Conecta tu cuenta de Google
        </a>{" "}
        para verlas.
      </div>
    );
  }

  const total = state.sources.reduce((s, t) => s + t.views, 0);
  const search = state.sources.find((t) => t.source === "YT_SEARCH");
  const suggested = state.sources.find((t) => t.source === "RELATED_VIDEO");
  const browse = state.sources.find((t) => t.source === "SUBSCRIBER" || t.source === "BROWSE");
  const share = (t?: TrafficSource) => (t && total ? Math.round((t.views / total) * 100) : 0);

  return (
    <Card title="De dónde vienen las vistas de tu canal">
      <div className="mb-4 flex items-center justify-between gap-3">
        <p className="text-xs text-slate-500">
          {total > 0 && (
            <>
              {formatNumber(total)} vistas · búsqueda {share(search)} % · sugeridos{" "}
              {share(suggested)} % · inicio/suscripciones {share(browse)} %
            </>
          )}
        </p>
        <select
          value={days}
          onChange={(e) => {
            setState((s) => ({ ...s, loading: true }));
            setDays(Number(e.target.value));
          }}
          className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-slate-200"
        >
          <option value={7}>7 días</option>
          <option value={28}>28 días</option>
          <option value={90}>90 días</option>
          <option value={365}>365 días</option>
        </select>
      </div>
      {state.loading ? (
        <p className="text-sm text-slate-500">Cargando…</p>
      ) : state.error ? (
        <p className="text-sm text-rose-400">{state.error}</p>
      ) : (
        <>
          <TrafficBars sources={state.sources} />
          {total > 0 && (
            <p className="mt-4 text-xs text-slate-500">
              {share(search) >= share(suggested)
                ? "Tu canal vive sobre todo de la búsqueda: cuida palabras clave, títulos y descripciones."
                : "Tu canal vive sobre todo de los vídeos sugeridos: cuida miniaturas, retención y temas parecidos a los que ya funcionan."}
            </p>
          )}
        </>
      )}
    </Card>
  );
}