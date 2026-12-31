"use client";

import { useEffect, useState } from "react";
import type { VideoRef } from "@/components/VideoAnalysis";
import { formatDate, formatNumber, formatX } from "@/lib/format";
import type { RecommendedChannel, Recommendations, Region } from "@/lib/recommend";

// Canales de tu nicho y de tu tamaño (o un paso por delante) para seguir.

const REGIONS: { id: Region; label: string }[] = [
  { id: "us", label: "Estados Unidos" },
  { id: "es", label: "En español" },
];

function level(ratio: number) {
  if (ratio < 0.7) return "Más pequeño que tú";
  if (ratio <= 2) return "A tu nivel";
  return `${String(ratio).replace(".", ",")}× tu tamaño`;
}

export default function RecommendedChannels({ onFollowed, onVideo }: { onFollowed: () => void; onVideo: (v: VideoRef) => void }) {
  const [region, setRegion] = useState<Region>("us");
  const [topic, setTopic] = useState("");
  const [result, setResult] = useState<Recommendations | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [following, setFollowing] = useState("");

  useEffect(() => {
    let live = true;
    fetch(`/api/recommended-competitors?region=${region}`)
      .then((r) => r.json())
      .then((j) => live && setResult(j.result ?? null))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [region]);

  async function search() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/recommended-competitors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ region, topic }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error ?? "No se pudieron buscar canales");
      setResult(j.result);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function follow(c: RecommendedChannel) {
    setFollowing(c.id);
    setError("");
    try {
      const res = await fetch("/api/tracked-competitors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: c.id }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error ?? "No se pudo seguir el canal");
      setResult((r) => r && { ...r, channels: r.channels.filter((x) => x.id !== c.id) });
      onFollowed();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setFollowing("");
    }
  }

  return (
    <section className="card p-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-xl">
          <h2 className="text-base font-semibold text-ink-100">Canales recomendados para ti</h2>
          <p className="mt-1 text-sm text-ink-400">
            Creadores de tu nicho con un tamaño parecido al tuyo o un paso por delante, activos en el último mes y medio.
          </p>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            search();
          }}
          className="flex flex-wrap gap-2"
        >
          <select
            value={region}
            onChange={(e) => {
              setRegion(e.target.value as Region);
              setResult(null);
              setError("");
            }}
            disabled={busy}
            aria-label="De dónde son los canales"
            className="rounded-lg border border-ink-700 bg-ink-950 px-3 py-2 text-sm text-ink-200"
          >
            {REGIONS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
          </select>
          <input
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Tema (opcional)"
            aria-label="Tema (opcional)"
            className="w-40 flex-1 rounded-lg border border-ink-700 bg-ink-950 px-3 py-2 text-sm text-white placeholder:text-ink-500"
          />
          <button disabled={busy} className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-500 disabled:opacity-50">
            {busy ? "Buscando… (30-60 s)" : result ? "Buscar otros" : "Buscar canales"}
          </button>
        </form>
      </div>

      {error && <p role="alert" className="mt-4 text-sm text-rose-400">{error}</p>}

      {result && result.channels.length === 0 && (
        <p className="mt-5 text-sm text-ink-400">No quedan canales por recomendar en esta búsqueda. Prueba con otro tema.</p>
      )}
      {result && result.channels.length > 0 && (
        <>
          <ul className={`mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2 ${busy ? "opacity-50" : ""}`}>
            {result.channels.map((c) => (
              <li key={c.id} className="flex flex-col rounded-xl border border-ink-800 p-4">
                <div className="flex items-start gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={c.thumbnail} alt="" referrerPolicy="no-referrer" className="h-11 w-11 shrink-0 rounded-full" />
                  <div className="min-w-0 flex-1">
                    <a href={`https://www.youtube.com/channel/${c.id}`} target="_blank" rel="noreferrer" className="block truncate font-medium text-white hover:underline">
                      {c.title}
                    </a>
                    <p className="text-xs text-ink-400">
                      {formatNumber(c.subscribers)} suscriptores · {c.country === "US" ? "EE. UU." : c.country ?? "país sin indicar"}
                    </p>
                  </div>
                  <button
                    onClick={() => follow(c)}
                    disabled={following !== ""}
                    aria-label={`Seguir a ${c.title}`}
                    className="shrink-0 rounded-lg border border-brand-500 px-3 py-1.5 text-sm text-brand-200 hover:bg-brand-500/10 disabled:opacity-50"
                  >
                    {following === c.id ? "Añadiendo…" : "Seguir"}
                  </button>
                </div>
                <p className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-400">
                  <span className="text-brand-300">{level(c.ratio)}</span>
                  <span>{formatNumber(c.medianViews)} vistas por vídeo</span>
                  <span>{c.uploadsPerMonth} vídeos al mes</span>
                  <span>encaje {c.fit}/100</span>
                  {!c.isPerson && <span>marca o medio</span>}
                </p>
                <p className="mt-3 text-sm text-ink-200">{c.why}</p>
                <p className="mt-1.5 text-sm text-ink-400"><b className="font-medium text-ink-300">Qué aprender:</b> {c.learn}</p>
                <p className="mt-4 text-xs text-ink-500">Sus mejores vídeos recientes. Pulsa uno para ver cómo adaptarlo:</p>
                <ul className="mt-1.5 space-y-1">
                  {c.best.map((v) => (
                    <li key={v.id}>
                      <button onClick={() => onVideo(v)} className="flex w-full items-center gap-3 rounded-lg p-1.5 text-left hover:bg-ink-800">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={v.thumbnail} alt="" className="h-9 w-16 shrink-0 rounded object-cover" />
                        <span className="min-w-0">
                          <span className="block truncate text-sm text-ink-200">{v.title}</span>
                          <span className="block text-xs text-ink-500">
                            {formatNumber(v.views)} vistas{v.outlier !== null && ` · ${formatX(v.outlier)} lo normal`}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs text-ink-500">
            Buscado el {formatDate(result.createdAt)} con: {result.queries.join(" · ")}.
          </p>
        </>
      )}
      <p className="mt-2 text-xs text-ink-600">Cada búsqueda gasta unas 550 unidades de tu cuota diaria de YouTube (de 10.000). El resultado se guarda.</p>
    </section>
  );
}
