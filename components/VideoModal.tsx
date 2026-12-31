"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import CopyButton from "@/components/CopyButton";
import DownloadThumbnail from "@/components/DownloadThumbnail";
import PlanButtons from "@/components/PlanButtons";
import { formatDate, formatNumber, formatX } from "@/lib/format";
import type { NicheResult, NicheVideo } from "@/lib/niche";
import type { TitleLint } from "@/lib/title-lint";

// Detalle de un vídeo ajeno con acciones rápidas: remix del título y la
// miniatura para tu canal, títulos parecidos que posicionan, seguir el
// canal y crear el pack completo.

interface RemixRes {
  pattern: string;
  titles: { title: string; thumb: string; lint: TitleLint; fit: number }[];
  thumbnail: { text: string; expression: string; framing: string; background: string; why: string };
  idea: string;
}

const dur = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`);

export default function VideoModal({ video: v, onClose }: { video: NicheVideo; onClose: () => void }) {
  const [remix, setRemix] = useState<RemixRes | null>(null);
  const [similar, setSimilar] = useState<NicheResult | null>(null);
  const [follow, setFollow] = useState<"" | "busy" | "done">("");
  const [busy, setBusy] = useState<"" | "remix" | "similar">("");
  const [error, setError] = useState("");
  const isShort = v.durationSec <= 180;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function run<T>(kind: "remix" | "similar", fn: () => Promise<T>) {
    setBusy(kind);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  const doRemix = () =>
    run("remix", async () => {
      const res = await fetch("/api/pack", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stage: "remix", title: v.title, channel: v.channelTitle, views: v.views, outlier: v.outlier }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "La IA no respondió");
      setRemix(json);
    });

  const doSimilar = () =>
    run("similar", async () => {
      const q = v.title.replace(/[|#(\[].*$/, "").replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 80);
      const res = await fetch(`/api/niche?mode=ranking&q=${encodeURIComponent(q)}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "No se pudo buscar");
      setSimilar(json);
    });

  async function doFollow() {
    setFollow("busy");
    setError("");
    try {
      const res = await fetch("/api/tracked-competitors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: v.channelId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "No se pudo seguir el canal");
      setFollow("done");
    } catch (e) {
      setError((e as Error).message);
      setFollow("");
    }
  }

  const packHref = (idea: string) => `/pack?${new URLSearchParams({ idea, format: isShort ? "short" : "largo" })}`;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 sm:p-10" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Detalles del vídeo"
        className="w-full max-w-3xl rounded-xl border border-ink-700 bg-ink-900 p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <h2 className="text-lg font-semibold text-white">Detalles del vídeo</h2>
          <button onClick={onClose} className="rounded px-2 text-xl leading-none text-ink-400 hover:text-white" aria-label="Cerrar">
            ×
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-[260px_1fr]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={v.thumbnail} alt="" className="w-full rounded-lg object-cover" />
          <div className="min-w-0">
            <p className="font-medium text-white">{v.title}</p>
            <p className="mt-1 text-sm text-ink-400">
              {v.channelTitle} · {formatDate(v.publishedAt)} · {dur(v.durationSec)}
            </p>
            <div className="mt-4 grid grid-cols-3 gap-3">
              <Stat label="Puntuación atípica" value={v.outlier === null ? "—" : formatX(v.outlier)} strong={(v.outlier ?? 0) >= 2} />
              <Stat label="Vistas" value={formatNumber(v.views)} />
              <Stat label="Vistas por hora" value={formatNumber(v.vph)} />
              <Stat label="Interacción" value={`${String(v.engagement).replace(".", ",")} %`} />
              <Stat label="Subs del canal" value={formatNumber(v.channelSubs)} />
              <Stat label="Media del canal" value={formatNumber(v.channelAvgViews)} />
            </div>
          </div>
        </div>

        <h3 className="mt-6 text-sm font-semibold text-ink-300">Acciones rápidas</h3>
        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
          <Action href={`https://www.youtube.com/watch?v=${v.id}`} label="Abrir en YouTube" />
          <DownloadThumbnail
            id={v.id}
            title={v.title}
            className="rounded-lg border border-ink-700 px-3 py-2 text-left text-sm text-ink-200 hover:border-brand-500 hover:bg-brand-500/10 disabled:opacity-50"
          />
          <Action onClick={doRemix} disabled={busy !== ""} label={busy === "remix" ? "Haciendo remix…" : "Remix de título y miniatura"} />
          <Action onClick={doSimilar} disabled={busy !== ""} label={busy === "similar" ? "Buscando…" : "Títulos similares que posicionan"} />
          <Action
            onClick={doFollow}
            disabled={follow !== ""}
            label={follow === "done" ? "✓ Siguiendo el canal" : follow === "busy" ? "Añadiendo…" : "Seguir canal (sin límite)"}
          />
          <Action href={packHref(v.title)} internal label="Crear pack con esta idea" />
        </div>
        <div className="mt-3">
          <PlanButtons
            payload={{
              fromVideo: {
                title: v.title,
                channel: v.channelTitle,
                views: v.views,
                outlier: v.outlier,
                url: `https://www.youtube.com/watch?v=${v.id}`,
                format: isShort ? "short" : "largo",
              },
            }}
          />
        </div>
        <p className="mt-2 text-xs text-ink-600">
          El remix usa la IA elegida en el menú. «Títulos similares» es una búsqueda de YouTube (~100 unidades de cuota).
        </p>

        {error && <p className="mt-3 text-sm text-rose-400">{error}</p>}

        {remix && (
          <section className="mt-5 rounded-lg border border-ink-800 p-4">
            <p className="text-sm text-ink-300">
              <b className="text-brand-300">Por qué funciona:</b> {remix.pattern}
            </p>
            <ul className="mt-3 space-y-2">
              {remix.titles.map((t) => (
                <li key={t.title} className="flex items-start justify-between gap-2 text-sm">
                  <span>
                    <span className="text-white">{t.title}</span>{" "}
                    <span className="rounded bg-amber-400/15 px-1.5 text-xs font-bold uppercase text-amber-200">{t.thumb}</span>{" "}
                    <span className="text-xs text-ink-500">nota {t.lint.score}</span>
                  </span>
                  <CopyButton text={t.title} />
                </li>
              ))}
            </ul>
            <p className="mt-3 text-sm text-ink-300">
              <b className="text-ink-400">Miniatura:</b> «{remix.thumbnail.text}» · {remix.thumbnail.expression} · {remix.thumbnail.framing} · {remix.thumbnail.background}
            </p>
            <Link href={packHref(remix.idea)} className="mt-3 inline-block rounded-lg bg-brand-600 px-3 py-2 text-sm font-medium text-white hover:bg-brand-500">
              Crear pack con: {remix.idea.slice(0, 70)}
              {remix.idea.length > 70 ? "…" : ""} →
            </Link>
          </section>
        )}

        {similar && (
          <section className="mt-5 rounded-lg border border-ink-800 p-4">
            <p className="mb-2 text-sm text-ink-400">
              Quién posiciona para «{similar.query}»
              {similar.summary && ` · competencia ${similar.summary.competition}/100`}
            </p>
            <ol className="space-y-1.5 text-sm">
              {similar.videos.slice(0, 10).map((s, i) => (
                <li key={s.id} className="flex justify-between gap-3">
                  <a href={`https://www.youtube.com/watch?v=${s.id}`} target="_blank" rel="noreferrer" className="truncate text-ink-200 hover:text-white">
                    {i + 1}. {s.title}
                  </a>
                  <span className="shrink-0 text-xs text-ink-500">
                    {formatNumber(s.views)} · {s.outlier === null ? "—" : formatX(s.outlier)}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="rounded-lg bg-ink-950 px-3 py-2">
      <p className="text-[11px] text-ink-500">{label}</p>
      <p className={`text-base font-semibold ${strong ? "text-emerald-400" : "text-white"}`}>{value}</p>
    </div>
  );
}

function Action(p: { label: string; href?: string; internal?: boolean; onClick?: () => void; disabled?: boolean }) {
  const cls = "rounded-lg border border-ink-700 px-3 py-2 text-left text-sm text-ink-200 hover:border-brand-500 hover:bg-brand-500/10 disabled:opacity-50";
  if (p.href && p.internal) return <Link href={p.href} className={cls}>{p.label}</Link>;
  if (p.href) return <a href={p.href} target="_blank" rel="noreferrer" className={cls}>{p.label} ↗</a>;
  return <button onClick={p.onClick} disabled={p.disabled} className={cls}>{p.label}</button>;
}
