"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import PlanButtons from "@/components/PlanButtons";
import VideoModal from "@/components/VideoModal";
import { formatNumber, formatX } from "@/lib/format";
import type { ForYouResult, RisingChannel } from "@/lib/foryou";
import type { NicheVideo } from "@/lib/niche";

// Pestaña "Para ti" de Investigar: ideas a partir de tu canal sin
// escribir nada. Cada vídeo abre el detalle con acciones rápidas.

async function load(seed?: string): Promise<ForYouResult> {
  const res = await fetch(`/api/for-you${seed ? `?seed=${encodeURIComponent(seed)}` : ""}`);
  const json = await res.json();
  if (!res.ok) throw new Error(json.error ?? "No se pudo cargar");
  return json;
}

export default function ForYou() {
  const [data, setData] = useState<ForYouResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<NicheVideo | null>(null);

  useEffect(() => {
    load()
      .then(setData)
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  async function pickSeed(seed: string) {
    setLoading(true);
    setError("");
    try {
      setData(await load(seed));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      {data && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500">Temas de tu canal:</span>
          {data.seeds.map((s) => (
            <button
              key={s}
              onClick={() => pickSeed(s)}
              disabled={loading}
              className={`rounded-full px-3 py-1 text-sm ${
                s === data.seed ? "bg-violet-600 text-white" : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      )}

      {loading && <p className="text-sm text-slate-400">Preparando ideas a partir de tu canal…</p>}
      {error && <p className="text-sm text-rose-400">{error}</p>}

      {data && !loading && (
        <>
          <Section
            title="Palabras clave para ti"
            hint={`Lo que la gente busca sobre «${data.seed}» y todavía no cubre ningún vídeo tuyo.`}
          >
            {data.keywords.length === 0 ? (
              <Empty />
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {data.keywords.map((k) => (
                  <div key={k.keyword} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-slate-950 px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-slate-200">{k.keyword}</p>
                      <div className="mt-1 h-1.5 rounded bg-slate-800">
                        <div className="h-1.5 rounded bg-violet-500" style={{ width: `${k.popularity}%` }} />
                      </div>
                    </div>
                    <span className="w-8 text-right text-xs text-slate-400">{k.popularity}</span>
                    <Link
                      href={`/pack?${new URLSearchParams({ idea: k.keyword, keyword: k.keyword })}`}
                      className="shrink-0 rounded px-2 py-1 text-xs text-violet-300 hover:bg-violet-500/10"
                    >
                      Pack →
                    </Link>
                    <div className="w-full">
                      <PlanButtons
                        compact
                        payload={{
                          item: {
                            title: k.keyword,
                            idea: `Vídeo sobre «${k.keyword}»: la gente lo busca (popularidad ${k.popularity}/100) y aún no tienes vídeo.`,
                            keyword: k.keyword,
                            source: { type: "keyword", label: `Búsqueda sin cubrir: «${k.keyword}»` },
                          },
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Section>

          <Section title="Vídeos atípicos para ti" hint="Vídeos largos de los últimos 90 días que superan la media de su canal. Pulsa uno para ver el detalle.">
            <VideoGrid videos={data.outliers} onOpen={setOpen} />
          </Section>

          <Section title="Shorts atípicos para ti" hint="Shorts del último mes con más vistas que lo normal en su canal.">
            <VideoGrid videos={data.shorts} onOpen={setOpen} />
          </Section>

          {data.withAnalytics && (
            <Section title="Tus principales términos de búsqueda" hint="Búsquedas de YouTube que te trajeron vistas en los últimos 90 días.">
              <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
                {data.searchTerms.map((t) => (
                  <div key={t.term} className="flex justify-between border-b border-slate-800/60 py-1.5 text-sm">
                    <span className="truncate text-slate-200">{t.term}</span>
                    <span className="shrink-0 text-slate-400">{formatNumber(t.views)} vistas</span>
                  </div>
                ))}
              </div>
            </Section>
          )}

          <Section title="Canales en auge para ti" hint="Canales de menos de 500 K suscriptores con vídeos que multiplican su media. Síguelos sin límite.">
            {data.channels.length === 0 ? <Empty /> : (
              <div className="space-y-2">
                {data.channels.map((c) => (
                  <ChannelRow key={c.channelId} c={c} />
                ))}
              </div>
            )}
          </Section>
        </>
      )}

      {open && <VideoModal video={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function VideoGrid({ videos, onOpen }: { videos: NicheVideo[]; onOpen: (v: NicheVideo) => void }) {
  if (videos.length === 0) return <Empty />;
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {videos.map((v) => (
        <button key={v.id} onClick={() => onOpen(v)} className="group text-left">
          <div className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={v.thumbnail} alt="" className="aspect-video w-full rounded-lg object-cover group-hover:opacity-90" />
            {v.outlier !== null && (
              <span className={`absolute left-2 top-2 rounded px-1.5 py-0.5 text-xs font-bold ${v.outlier >= 2 ? "bg-emerald-500 text-black" : "bg-black/70 text-white"}`}>
                {formatX(v.outlier)}
              </span>
            )}
          </div>
          <p className="mt-2 line-clamp-2 text-sm text-slate-200 group-hover:text-white">{v.title}</p>
          <p className="text-xs text-slate-500">
            {v.channelTitle} · {formatNumber(v.views)} vistas
          </p>
        </button>
      ))}
    </div>
  );
}

function ChannelRow({ c }: { c: RisingChannel }) {
  const [state, setState] = useState<"" | "busy" | "done" | "error">("");
  async function follow() {
    setState("busy");
    const res = await fetch("/api/tracked-competitors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: c.channelId }),
    }).catch(() => null);
    setState(res?.ok ? "done" : "error");
  }
  return (
    <div className="flex items-center gap-4 rounded-lg bg-slate-950 px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="font-medium text-white">{c.channelTitle}</p>
        <p className="truncate text-xs text-slate-500">
          {formatNumber(c.subs)} subs · media {formatNumber(c.avgViews)} vistas · mejor: «{c.best.title}» {formatX(c.best.outlier)}
        </p>
      </div>
      <button
        onClick={follow}
        disabled={state === "busy" || state === "done"}
        className="shrink-0 rounded-lg border border-slate-700 px-3 py-1.5 text-sm text-slate-200 hover:border-violet-500 disabled:opacity-60"
      >
        {state === "done" ? "✓ Siguiendo" : state === "busy" ? "…" : state === "error" ? "Reintentar" : "Seguir"}
      </button>
    </div>
  );
}

function Section({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-6">
      <h2 className="text-lg font-semibold text-white">{title}</h2>
      <p className="mb-4 text-xs text-slate-500">{hint}</p>
      {children}
    </section>
  );
}

function Empty() {
  return <p className="text-sm text-slate-500">Nada por aquí para este tema. Prueba con otro de arriba.</p>;
}
