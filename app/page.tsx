"use client";

import { useEffect, useState } from "react";
import BarChart from "@/components/BarChart";
import StatCard from "@/components/StatCard";
import VideoTable from "@/components/VideoTable";
import { formatNumber } from "@/lib/format";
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
  if (!data) return <p className="text-slate-500">Cargando dashboard…</p>;

  const totalViews30d = data.viewsSeries.reduce((s, d) => s + d.value, 0);
  const totalSubs30d = data.subsSeries.reduce((s, d) => s + d.value, 0);
  const isReal = analytics === "real";
  const msg = authMsg ? AUTH_MESSAGES[authMsg] : null;

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <header>
        <h1 className="text-2xl font-bold text-white">Dashboard del canal</h1>
        <p className="mt-1 text-sm text-slate-400">
          {data.channel.title}
          {source === "mock" && (
            <span className="ml-2 rounded bg-amber-500/15 px-2 py-0.5 text-xs text-amber-400">
              datos de ejemplo — configura YOUTUBE_API_KEY y YOUTUBE_CHANNEL_ID
            </span>
          )}
        </p>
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

      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Suscriptores"
          value={formatNumber(data.channel.subscribers)}
          icon="👥"
        />
        <StatCard
          label="Vistas totales"
          value={formatNumber(data.channel.totalViews)}
          icon="👁️"
        />
        <StatCard
          label="Vídeos"
          value={formatNumber(data.channel.videoCount)}
          icon="🎬"
        />
        <StatCard
          label={isReal ? "Vistas (30 días)" : "Vistas (30 días, estimadas)"}
          value={formatNumber(totalViews30d)}
          hint={`${totalSubs30d >= 0 ? "+" : "−"}${formatNumber(Math.abs(totalSubs30d))} suscriptores`}
          icon="📈"
        />
      </section>

      <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-6">
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-slate-400">
          Vistas diarias — últimos 30 días
          {source === "api" && !isReal && (
            <span className="ml-2 normal-case tracking-normal text-amber-400">(estimación)</span>
          )}
        </h2>
        <BarChart data={data.viewsSeries} />
        {isReal && data.viewsSeries.length > 0 && (
          <p className="mt-3 text-xs text-slate-500">
            Del {data.viewsSeries[0].date} al{" "}
            {data.viewsSeries[data.viewsSeries.length - 1].date}. YouTube Analytics publica
            los datos con 2-3 días de retraso.
          </p>
        )}
      </section>

      <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-6">
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-slate-400">
          Vídeos con mejor rendimiento
        </h2>
        <VideoTable videos={data.topVideos} />
      </section>
    </div>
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
        <span>✅ Vistas diarias reales de YouTube Analytics.</span>
        <button
          onClick={onDisconnect}
          className="rounded px-3 py-1 text-xs text-slate-300 hover:bg-slate-800"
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
          className="rounded-lg bg-violet-600 px-4 py-1.5 font-medium text-white hover:bg-violet-500"
        >
          Conectar YouTube Analytics
        </a>
      )}
    </div>
  );
}
