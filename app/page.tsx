"use client";

import Icon from "@/components/Icon";
import Link from "next/link";
import { useEffect, useState } from "react";
import AreaChart from "@/components/AreaChart";
import { formatDate, formatNumber } from "@/lib/format";
import type { AnalyticsStatus, DashboardData, DataSource } from "@/lib/types";

const AUTH_MESSAGES: Record<string, { text: string; ok: boolean }> = {
  ok: { text: "YouTube Analytics conectado.", ok: true },
  denied: { text: "Cancelaste el inicio de sesión con Google.", ok: false },
  error: { text: "No se pudo conectar con Google. Inténtalo de nuevo.", ok: false },
  "no-config": {
    text: "Falta configurar GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET en .env.local.",
    ok: false,
  },
};

/** Cifra completa con separador de miles, también en las de 4 dígitos. */
const full = (n: number) => n.toLocaleString("es-ES", { useGrouping: "always" });

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [source, setSource] = useState<DataSource>("mock");
  const [analytics, setAnalytics] = useState<AnalyticsStatus>("mock");
  const [oauthConfigured, setOauthConfigured] = useState(false);
  const [authMsg, setAuthMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    // Resultado del inicio de sesión con Google (?auth=...), se limpia de la URL
    const auth = new URLSearchParams(window.location.search).get("auth");
    if (auth) window.history.replaceState(null, "", window.location.pathname);

    fetch("/api/dashboard")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((json) => {
        if (auth) setAuthMsg(auth);
        setData(json.data);
        setSource(json.source);
        setAnalytics(json.analytics);
        setOauthConfigured(json.oauthConfigured);
      })
      .catch(() => setError("No se pudo cargar el dashboard."));
  }, [reload]);

  async function disconnect() {
    await fetch("/api/auth/google/logout", { method: "POST" });
    setAuthMsg(null);
    setReload((n) => n + 1);
  }

  if (error) return <p className="text-rose-400">{error}</p>;
  if (!data) return <p className="text-ink-500">Cargando dashboard…</p>;

  const totalViews30d = data.viewsSeries.reduce((s, d) => s + d.value, 0);
  const totalSubs30d = data.subsSeries.reduce((s, d) => s + d.value, 0);
  const isReal = analytics === "real";
  const [best, ...rest] = data.topVideos;
  const msg = authMsg ? AUTH_MESSAGES[authMsg] : null;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          {data.channel.thumbnail && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={data.channel.thumbnail} alt="" referrerPolicy="no-referrer" className="h-11 w-11 rounded-full bg-ink-800" />
          )}
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-white">{data.channel.title}</h1>
            <p className="text-sm text-ink-400">
              Resumen de tu canal
              {source === "mock" && (
                <span className="ml-2 rounded bg-amber-500/15 px-2 py-0.5 text-xs text-amber-400">
                  datos de ejemplo — configura YOUTUBE_API_KEY y YOUTUBE_CHANNEL_ID
                </span>
              )}
            </p>
          </div>
        </div>
        <Link href="/pack" className="rounded-xl bg-white px-[18px] py-2.5 text-sm font-semibold text-ink-950 hover:bg-ink-200">
          Crear vídeo
        </Link>
      </header>

      {msg && !(authMsg === "ok" && !isReal) && (
        <p
          className={`rounded-lg px-4 py-2 text-sm ${
            msg.ok ? "bg-emerald-500/10 text-emerald-400" : "bg-rose-500/10 text-rose-400"
          }`}
        >
          {msg.text}
        </p>
      )}

      {source === "api" && (
        <AnalyticsBanner
          status={analytics}
          oauthConfigured={oauthConfigured}
          onDisconnect={disconnect}
        />
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <section className="flex min-h-[340px] flex-col overflow-hidden rounded-3xl bg-brand-600 text-white sm:min-h-[400px]">
          <div className="px-6 pt-6 sm:px-8 sm:pt-7">
            <h2 className="text-[15px] font-medium tracking-normal">
              Vistas en los últimos 30 días{!isReal && " (estimadas)"}
            </h2>
            <p className="mt-1 text-[clamp(3.75rem,11vw,7rem)] font-semibold leading-none tracking-[-0.05em] tabular-nums">
              {full(totalViews30d)}
            </p>
            <p className="mt-2 text-[15px]">
              {totalSubs30d >= 0 ? "+" : "−"}
              {full(Math.abs(totalSubs30d))} suscriptores en el mismo periodo
            </p>
            {isReal && data.viewsSeries.length > 0 && (
              <p className="mt-1 text-xs">YouTube publica estos datos con 2-3 días de retraso.</p>
            )}
          </div>
          <div className="mt-auto h-[170px] pt-4">
            <AreaChart data={data.viewsSeries} />
          </div>
        </section>

        <dl className="card grid grid-cols-1 divide-y divide-ink-800 px-7 sm:grid-cols-3 sm:divide-y-0 lg:grid-cols-1 lg:divide-y">
          {[
            ["Suscriptores", full(data.channel.subscribers)],
            ["Vistas totales", formatNumber(data.channel.totalViews)],
            ["Vídeos publicados", full(data.channel.videoCount)],
          ].map(([label, value]) => (
            <div key={label} className="flex flex-col justify-center py-5">
              <dt className="text-sm text-ink-400">{label}</dt>
              <dd className="mt-1 text-[2.75rem] font-semibold leading-none tracking-[-0.04em] text-white">{value}</dd>
            </div>
          ))}
        </dl>
      </div>

      {best && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[400px_minmax(0,1fr)]">
          <Link href={`/video/${best.id}`} className="card group p-4 pb-5 hover:border-ink-700">
            <Thumb src={best.thumbnail} className="aspect-video w-full rounded-xl text-4xl" />
            <h2 className="mt-3.5 text-xl font-semibold leading-snug text-white">{best.title}</h2>
            <p className="mt-2 text-sm text-ink-400">
              {formatNumber(best.views)} vistas · {formatNumber(best.likes)} me gusta · {formatNumber(best.comments)} comentarios
            </p>
          </Link>
          <section className="card px-4 py-5 sm:px-7 sm:py-6">
            <h2 className="mb-3 text-lg font-semibold text-white">Tus vídeos recientes con más vistas</h2>
            <ul className="-mx-2">
              {rest.map((v) => (
                <li key={v.id}>
                  <Link href={`/video/${v.id}`} className="flex items-center gap-4 rounded-xl p-2 hover:bg-ink-800/60">
                    <Thumb src={v.thumbnail} className="h-12 w-[86px] shrink-0 rounded-lg" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-medium text-ink-200">{v.title}</span>
                      <span className="text-xs text-ink-500">{formatDate(v.publishedAt)}</span>
                    </span>
                    <span className="text-xl font-semibold tabular-nums tracking-tight text-white">
                      {formatNumber(v.views)}
                      <span className="sr-only"> vistas</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}

function Thumb({ src, className }: { src: string; className: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" className={`object-cover ${className}`} />
  ) : (
    <span className={`grid place-items-center bg-ink-800 text-ink-600 ${className}`} aria-hidden>
      <Icon name="play" />
    </span>
  );
}

function AnalyticsBanner({
  status,
  oauthConfigured,
  onDisconnect,
}: {
  status: AnalyticsStatus;
  oauthConfigured: boolean;
  onDisconnect: () => void;
}) {
  if (status === "real") {
    return (
      <div className="flex items-center justify-between rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
        <span><Icon name="check" /> Vistas diarias reales de YouTube Analytics.</span>
        <button
          onClick={onDisconnect}
          className="rounded px-3 py-1 text-xs text-ink-300 hover:bg-ink-800"
        >
          Desconectar
        </button>
      </div>
    );
  }

  const reason =
    status === "expired"
      ? "La sesión con Google caducó. Vuelve a conectar para ver tus vistas reales."
      : status === "error"
        ? "YouTube Analytics no respondió; se muestra una estimación."
        : "La gráfica es una estimación. Conecta YouTube Analytics para ver tus vistas diarias reales.";

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-300">
      <span>{oauthConfigured ? reason : `${reason} (falta GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET en .env.local)`}</span>
      {oauthConfigured && (
        <a
          href="/api/auth/google"
          className="rounded-lg bg-brand-600 px-4 py-1.5 font-medium text-white hover:bg-brand-500"
        >
          Conectar YouTube Analytics
        </a>
      )}
    </div>
  );
}
