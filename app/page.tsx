"use client";

import { useEffect, useState } from "react";
import BarChart from "@/components/BarChart";
import StatCard from "@/components/StatCard";
import VideoTable from "@/components/VideoTable";
import { formatNumber } from "@/lib/format";
import type { DashboardData, DataSource } from "@/lib/types";

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [source, setSource] = useState<DataSource>("mock");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/dashboard")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((json) => {
        setData(json.data);
        setSource(json.source);
      })
      .catch(() => setError("No se pudo cargar el dashboard."));
  }, []);

  if (error) return <p className="text-rose-400">{error}</p>;
  if (!data) return <p className="text-slate-500">Cargando dashboard…</p>;

  const totalViews30d = data.viewsSeries.reduce((s, d) => s + d.value, 0);
  const totalSubs30d = data.subsSeries.reduce((s, d) => s + d.value, 0);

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
          label="Vistas (30 días)"
          value={formatNumber(totalViews30d)}
          hint={`+${formatNumber(totalSubs30d)} suscriptores`}
          icon="📈"
        />
      </section>

      <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-6">
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-slate-400">
          Vistas diarias — últimos 30 días
        </h2>
        <BarChart data={data.viewsSeries} />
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
