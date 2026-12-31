"use client";

import Icon from "@/components/Icon";
import DownloadThumbnail from "@/components/DownloadThumbnail";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import RetentionChart, { formatTime } from "@/components/RetentionChart";
import StatCard from "@/components/StatCard";
import TrafficBars from "@/components/TrafficBars";
import { formatDate, formatNumber } from "@/lib/format";
import type {
  RetentionPoint,
  SearchTerm,
  TrafficSource,
  VideoAnalytics,
} from "@/lib/youtube-analytics";

interface Insights {
  video: {
    id: string;
    title: string;
    publishedAt: string;
    thumbnail: string;
    durationSec: number;
    views: number;
    likes: number;
    comments: number;
    ownChannel: boolean;
  };
  connected: boolean;
  expired?: boolean;
  error?: string;
  analytics: {
    stats: VideoAnalytics | null;
    retention: RetentionPoint[] | null;
    traffic: TrafficSource[] | null;
    searchTerms: SearchTerm[] | null;
  } | null;
}

export default function VideoPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<Insights | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/video-insights?id=${encodeURIComponent(id)}`)
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.error ?? "No se pudo cargar el vídeo");
        return json as Insights;
      })
      .then(setData)
      .catch((e: Error) => setError(e.message));
  }, [id]);

  if (error) return <p className="text-rose-400">{error}</p>;
  if (!data) return <p className="text-ink-500">Cargando vídeo…</p>;

  const { video, analytics } = data;
  const stats = analytics?.stats;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Link href="/channel" className="text-sm text-ink-400 hover:text-ink-200">
        ← Análisis del canal
      </Link>

      <header className="flex flex-wrap items-center gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={video.thumbnail} alt="" className="h-20 w-36 rounded-lg object-cover" />
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-semibold tracking-tight text-white">{video.title}</h1>
          <p className="mt-1 text-sm text-ink-400">
            {formatDate(video.publishedAt)} · {formatTime(video.durationSec)} ·{" "}
            {formatNumber(video.views)} vistas
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <DownloadThumbnail id={video.id} title={video.title} />
          <Link
            href={`/optimizer?video=${video.id}`}
            className="rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-500"
          >
            Optimizar
          </Link>
          <a
            href={`https://studio.youtube.com/video/${video.id}/analytics`}
            target="_blank"
            rel="noreferrer"
            className="rounded-lg border border-ink-700 px-3 py-1.5 text-xs text-ink-300 hover:bg-ink-800"
          >
            Studio ↗
          </a>
        </div>
      </header>

      {!video.ownChannel ? (
        <Notice>
          Este vídeo no es de tu canal: YouTube solo da retención y tráfico de tus propios vídeos.
        </Notice>
      ) : !data.connected ? (
        <Notice>
          {data.expired ? "La sesión con Google caducó. " : ""}La retención y el tráfico salen de
          YouTube Analytics.{" "}
          <a href="/api/auth/google" className="font-medium text-brand-300 underline">
            Conecta tu cuenta de Google
          </a>
          .
        </Notice>
      ) : !analytics ? (
        <Notice>{data.error ?? "YouTube Analytics no respondió."}</Notice>
      ) : null}

      {stats && (
        <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard
            label="Duración media vista"
            value={formatTime(stats.averageViewDuration)}
            hint={`${stats.averageViewPercentage.toFixed(1).replace(".", ",")} % del vídeo`}
            icon="clock"
          />
          <StatCard
            label="Horas de visualización"
            value={formatNumber(Math.round(stats.minutesWatched / 60))}
            icon="clock"
          />
          <StatCard
            label="Suscriptores ganados"
            value={formatNumber(stats.subscribersGained)}
            hint={
              stats.views
                ? `1 por cada ${formatNumber(Math.round(stats.views / Math.max(1, stats.subscribersGained)))} vistas`
                : undefined
            }
            icon="users"
          />
          <StatCard
            label="Compartido"
            value={formatNumber(stats.shares)}
            hint={`${formatNumber(stats.likes)} likes · ${formatNumber(stats.comments)} comentarios`}
            icon="repeat"
          />
        </section>
      )}

      {analytics?.retention && analytics.retention.length > 1 && (
        <section className="card p-6">
          <h2 className="mb-4 text-base font-semibold text-ink-100">
            Retención de la audiencia
          </h2>
          <RetentionChart points={analytics.retention} durationSec={video.durationSec} />
          <RetentionInsights points={analytics.retention} durationSec={video.durationSec} />
        </section>
      )}

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {analytics?.traffic && analytics.traffic.length > 0 && (
          <section className="card p-6">
            <h2 className="mb-4 text-base font-semibold text-ink-100">
              De dónde vienen las vistas
            </h2>
            <TrafficBars sources={analytics.traffic} />
          </section>
        )}
        {analytics?.searchTerms && (
          <section className="card p-6">
            <h2 className="mb-4 text-base font-semibold text-ink-100">
              Búsquedas que lo encuentran (último año)
            </h2>
            {analytics.searchTerms.length === 0 ? (
              <p className="text-sm text-ink-500">Ninguna búsqueda registrada.</p>
            ) : (
              <ul className="space-y-1.5 text-sm">
                {analytics.searchTerms.slice(0, 15).map((t) => (
                  <li key={t.term} className="flex justify-between gap-3">
                    <span className="truncate text-ink-200">{t.term}</span>
                    <span className="shrink-0 text-ink-400">{formatNumber(t.views)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-300">
      {children}
    </div>
  );
}

/** Lecturas automáticas de la curva: gancho, caídas y repeticiones. */
function RetentionInsights({ points, durationSec }: { points: RetentionPoint[]; durationSec: number }) {
  const at = (sec: number) => {
    const r = durationSec ? sec / durationSec : 0;
    return points.reduce((best, p) => (Math.abs(p.ratio - r) < Math.abs(best.ratio - r) ? p : best));
  };
  const pct = (n: number) => `${Math.round(n * 100)} %`;
  const hook = at(30);
  const mid = at(durationSec / 2);
  const end = points[points.length - 1];

  // Mayor caída y mayor subida entre puntos consecutivos (sin el primer 3 %)
  let drop = { i: -1, d: 0 };
  let spike = { i: -1, d: 0 };
  for (let i = 1; i < points.length; i++) {
    if (points[i].ratio < 0.03) continue;
    const d = points[i].watch - points[i - 1].watch;
    if (d < drop.d) drop = { i, d };
    if (d > spike.d) spike = { i, d };
  }
  const intro = points.filter((p) => p.ratio <= 0.1);
  const introRel = intro.reduce((s, p) => s + p.relative, 0) / Math.max(1, intro.length);
  const allRel = points.reduce((s, p) => s + p.relative, 0) / points.length;
  const vsSimilar = (r: number) =>
    r >= 0.55 ? "por encima de" : r <= 0.45 ? "por debajo de" : "en la media de";

  return (
    <ul className="mt-4 grid gap-2 text-sm text-ink-300 sm:grid-cols-2">
      {durationSec > 45 && (
        <li>
          <Icon name="play" /> A los 30 s sigue viendo el <b className="text-white">{pct(hook.watch)}</b> de la gente.
        </li>
      )}
      <li>
        <Icon name="chart" /> A mitad del vídeo: <b className="text-white">{pct(mid.watch)}</b>. Al final:{" "}
        <b className="text-white">{pct(end.watch)}</b>.
      </li>
      {drop.i > 0 && drop.d < -0.02 && (
        <li>
          <Icon name="drop" /> Mayor caída en <b className="text-rose-400">{formatTime(points[drop.i].ratio * durationSec)}</b>{" "}
          ({pct(-drop.d)} se van). Revisa qué pasa ahí.
        </li>
      )}
      {spike.i > 0 && spike.d > 0.02 && (
        <li>
          <Icon name="repeat" /> La gente rebobina o salta a{" "}
          <b className="text-emerald-400">{formatTime(points[spike.i].ratio * durationSec)}</b>: es el
          momento más interesante.
        </li>
      )}
      <li>
        <Icon name="trend" /> La intro (primer 10 %) está {vsSimilar(introRel)} vídeos similares de YouTube.
      </li>
      <li><Icon name="chart" /> En conjunto, la retención está {vsSimilar(allRel)} vídeos similares.</li>
    </ul>
  );
}
