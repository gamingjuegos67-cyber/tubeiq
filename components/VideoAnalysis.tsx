"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import CopyButton from "@/components/CopyButton";
import DownloadThumbnail from "@/components/DownloadThumbnail";
import PlanButtons from "@/components/PlanButtons";
import ThumbnailMaker from "@/components/ThumbnailMaker";
import { formatDate, formatNumber, formatX } from "@/lib/format";
import type { VideoAnalysis as Analysis } from "@/lib/video-analysis";

// Al pulsar un vídeo de un competidor: por qué funcionó y cómo adaptarlo a
// tu canal, con títulos, miniaturas, ganchos y estructura.

export interface VideoRef {
  id: string;
  title: string;
  channelTitle: string;
  thumbnail: string;
}

const VERDICT: Record<Analysis["fit"]["verdict"], string> = {
  "GRÁBALO": "bg-emerald-500/15 text-emerald-300",
  "CON CAMBIOS": "bg-amber-500/15 text-amber-300",
  "MEJOR NO": "bg-rose-500/15 text-rose-300",
};

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

function toNotes(a: Analysis): string {
  return [
    `Inspirado en «${a.video.title}» (${a.video.channel}).`,
    "",
    `Por qué funcionó: ${a.summary}`,
    "",
    `Enfoque: ${a.adapt.angle}`,
    "",
    "Mantener:",
    ...a.adapt.keep.map((x) => `- ${x}`),
    "Cambiar:",
    ...a.adapt.change.map((x) => `- ${x}`),
    `Cuidado: ${a.adapt.avoid}`,
    "",
    "Títulos:",
    ...a.titles.map((t) => `- ${t.title} | miniatura: ${t.thumb}`),
    "",
    "Miniaturas:",
    ...a.thumbnails.map((t) => `- «${t.text}» · cara: ${t.expression} · encuadre: ${t.framing} · fondo: ${t.background} · colores: ${t.colors}`),
    "",
    "Ganchos:",
    ...a.hooks.map((h) => `- «${h.hook}»`),
    "",
    "Estructura:",
    ...a.structure.map((b, i) => `${i + 1}. ${b.label}: ${b.what}`),
    "",
    `Búsquedas: ${a.keywords.map((k) => k.term).join(", ")}`,
  ].join("\n");
}

export default function VideoAnalysis({ video, onClose }: { video: VideoRef; onClose: () => void }) {
  const [data, setData] = useState<Analysis | null>(null);
  const [error, setError] = useState("");
  // cada petición lleva su número; repetir = una petición nueva
  const [request, setRequest] = useState({ n: 0, refresh: false });
  const [loading, setLoading] = useState(true);
  const [titleIdx, setTitleIdx] = useState(0);
  const [thumbIdx, setThumbIdx] = useState(0);
  const close = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let live = true;
    fetch("/api/video-analysis", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: video.id, refresh: request.refresh }),
    })
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error ?? "No se pudo analizar el vídeo");
        if (!live) return;
        setData(j);
        setTitleIdx(0);
        setThumbIdx(0);
      })
      .catch((e: Error) => live && setError(e.message))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [video.id, request]);

  function again(refresh: boolean) {
    setLoading(true);
    setError("");
    setRequest((r) => ({ n: r.n + 1, refresh }));
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // foco en el diálogo y página de detrás quieta; al cerrar, todo como estaba
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    close.current?.focus();
    return () => {
      document.body.style.overflow = overflow;
      before?.focus();
    };
  }, []);

  const url = `https://www.youtube.com/watch?v=${video.id}`;
  const title = data?.titles[titleIdx];
  const thumb = data?.thumbnails[thumbIdx];
  const v = data?.video;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/70 p-3 sm:p-8" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="analisis-titulo"
        className="mx-auto w-full max-w-4xl rounded-2xl border border-ink-700 bg-ink-900 p-5 sm:p-7"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={video.thumbnail} alt="" className="hidden aspect-video w-48 shrink-0 rounded-lg object-cover sm:block" />
          <div className="min-w-0 flex-1">
            <h2 id="analisis-titulo" className="text-lg font-semibold text-white">{video.title}</h2>
            <p className="mt-1 text-sm text-ink-400">
              {video.channelTitle}
              {v && ` · ${formatDate(v.publishedAt)} · ${mmss(v.durationSec)} · ${formatNumber(v.views)} vistas`}
              {v?.outlier != null && <span className="text-emerald-400"> · {formatX(v.outlier)} lo normal de su canal</span>}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <DownloadThumbnail id={video.id} title={video.title} />
              <a href={url} target="_blank" rel="noreferrer" className="text-sm text-brand-300 hover:underline">
                Ver en YouTube ↗
              </a>
            </div>
          </div>
          <button ref={close} onClick={onClose} className="rounded px-2 text-2xl leading-none text-ink-400 hover:text-white" aria-label="Cerrar">
            ×
          </button>
        </div>

        {loading && (
          <p role="status" className="mt-6 flex items-center gap-3 rounded-lg bg-ink-950 px-4 py-3 text-sm text-ink-300">
            <span className="h-3 w-3 shrink-0 animate-pulse rounded-full bg-brand-500" />
            Mirando la miniatura, los comentarios y los números, y buscando cómo llevarlo a tu canal… (alrededor de 1 min)
          </p>
        )}
        {error && (
          <div role="alert" className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
            {error}
            <button onClick={() => again(request.refresh)} className="rounded border border-rose-400/40 px-3 py-1 hover:bg-rose-500/10">Reintentar</button>
          </div>
        )}

        {data && (
          <div className={`mt-7 space-y-8 ${loading ? "opacity-50" : ""}`}>
            <Section title="Por qué funcionó">
              <p className="text-ink-100">{data.summary}</p>
              <dl className="mt-4 space-y-3">
                {data.reasons.map((r) => (
                  <div key={r.factor + r.detail} className="grid gap-1 sm:grid-cols-[110px_1fr] sm:gap-4">
                    <dt className="text-sm font-medium capitalize text-brand-300">{r.factor}</dt>
                    <dd className="text-sm text-ink-200">
                      {r.detail}
                      <span className="mt-0.5 block text-xs text-ink-500">{r.evidence}</span>
                    </dd>
                  </div>
                ))}
              </dl>
              <div className="mt-5 grid grid-cols-1 gap-4 text-sm md:grid-cols-2">
                <div>
                  <h4 className="font-medium text-ink-100">Su miniatura</h4>
                  <p className="mt-1 text-ink-300">{data.thumbnailRead.what}</p>
                  <p className="mt-1 text-ink-400">{data.thumbnailRead.why}</p>
                </div>
                <div>
                  <h4 className="font-medium text-ink-100">Qué dice su público</h4>
                  <p className="mt-1 text-ink-300">{data.audience}</p>
                </div>
              </div>
            </Section>

            <Section title="Cómo aplicarlo en tu canal">
              <p className="text-sm text-ink-300">
                <span className={`mr-2 inline-block rounded px-2 py-0.5 text-xs font-bold ${VERDICT[data.fit.verdict]}`}>
                  {data.fit.verdict} · {data.fit.score}/100
                </span>
                {data.fit.why}
              </p>
              <p className="mt-4 text-ink-100">{data.adapt.angle}</p>
              <div className="mt-4 grid grid-cols-1 gap-5 text-sm md:grid-cols-2">
                <List title="Mantén" items={data.adapt.keep} mark="✓" tone="text-emerald-400" />
                <List title="Cambia" items={data.adapt.change} mark="→" tone="text-brand-300" />
              </div>
              <p className="mt-4 rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-200"><b>Cuidado:</b> {data.adapt.avoid}</p>
              <p className="mt-3 text-sm text-ink-400">
                Formato recomendado: {data.format === "short" ? "Short" : `vídeo largo de unos ${data.minutes} min`}.
              </p>
            </Section>

            <Section title="Títulos para tu canal" hint="Elige uno: se usa al guardar o programar.">
              <div className="space-y-2">
                {data.titles.map((t, i) => (
                  <label
                    key={t.title}
                    className={`flex cursor-pointer gap-3 rounded-lg border p-3 ${i === titleIdx ? "border-brand-500 bg-brand-500/10" : "border-ink-800 hover:border-ink-700"}`}
                  >
                    <input type="radio" name="titulo" checked={i === titleIdx} onChange={() => setTitleIdx(i)} className="mt-1" />
                    <span className="min-w-0 flex-1 text-sm">
                      <span className="block font-medium text-white">{t.title}</span>
                      <span className="mt-1 block text-xs text-ink-400">
                        Miniatura: <b className="text-amber-200">{t.thumb}</b> · {t.lint.chars} caracteres · encaje con tu canal {formatX(t.fit)}
                      </span>
                      <span className="mt-1 block text-xs text-ink-500">{t.why}</span>
                    </span>
                    <CopyButton text={t.title} />
                  </label>
                ))}
              </div>
            </Section>

            <Section title="Opciones de miniatura" hint="Elige una para probarla abajo con tu foto.">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {data.thumbnails.map((t, i) => (
                  <button
                    key={t.text + t.framing}
                    onClick={() => setThumbIdx(i)}
                    aria-pressed={i === thumbIdx}
                    className={`rounded-lg border p-4 text-left text-sm ${i === thumbIdx ? "border-brand-500 bg-brand-500/10" : "border-ink-800 hover:border-ink-700"}`}
                  >
                    <span className="block text-lg font-black uppercase text-amber-200">{t.text}</span>
                    <Detail label="Cara" text={t.expression} />
                    <Detail label="Encuadre" text={t.framing} />
                    <Detail label="Fondo" text={t.background} />
                    <Detail label="Colores" text={t.colors} />
                    <span className="mt-2 block text-xs text-ink-500">{t.why}</span>
                  </button>
                ))}
              </div>
              {thumb && (
                <div className="mt-4">
                  <ThumbnailMaker key={thumb.text + thumbIdx} initialText={thumb.text} fileName={`miniatura-${thumb.text.replace(/[^\p{L}\p{N}]+/gu, "-").toLowerCase()}`} />
                </div>
              )}
            </Section>

            <Section title="Ganchos para los primeros 15 segundos">
              <ul className="space-y-2">
                {data.hooks.map((h) => (
                  <li key={h.hook} className="flex items-start justify-between gap-3 text-sm">
                    <span className="text-ink-100">
                      «{h.hook}» <span className="text-xs text-ink-500">nota {h.verdict}</span>
                    </span>
                    <CopyButton text={h.hook} />
                  </li>
                ))}
              </ul>
            </Section>

            <Section title="Estructura del vídeo">
              <ol className="space-y-2 text-sm">
                {data.structure.map((b, i) => (
                  <li key={b.label + i} className="flex gap-3">
                    <span className="w-5 shrink-0 text-right text-ink-500">{i + 1}</span>
                    <span className="text-ink-300"><b className="font-medium text-ink-100">{b.label}.</b> {b.what}</span>
                  </li>
                ))}
              </ol>
              <p className="mt-4 text-sm text-ink-400">
                Búsquedas que debería ganar:{" "}
                {data.keywords.map((k, i) => (
                  <span key={k.term}>
                    {i > 0 && " · "}
                    <span className={k.validated ? "text-emerald-300" : "text-ink-200"}>{k.validated && "✓ "}{k.term}</span>
                  </span>
                ))}
              </p>
              <p className="mt-1 text-xs text-ink-500">✓ = aparece en el autocompletado de YouTube.</p>
            </Section>

            <div className="flex flex-wrap items-center gap-3 border-t border-ink-800 pt-5">
              <Link
                href={`/pack?${new URLSearchParams({
                  idea: `${data.idea} Enfoque: ${data.adapt.angle}`.slice(0, 490),
                  format: data.format,
                  keyword: data.keywords[0]?.term ?? "",
                })}`}
                className="rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-500"
              >
                Crear el vídeo completo →
              </Link>
              {title && (
                <PlanButtons
                  key={title.title}
                  payload={{
                    item: {
                      title: title.title,
                      thumb: title.thumb,
                      idea: data.idea,
                      format: data.format,
                      keyword: data.keywords[0]?.term,
                      notes: toNotes(data),
                      source: { type: "video", label: `Inspirado en «${data.video.title}» (${data.video.channel})`, url },
                    },
                  }}
                />
              )}
              <CopyButton label="Copiar análisis" text={toNotes(data)} />
              <button onClick={() => again(true)} disabled={loading} className="rounded px-2 py-1 text-xs text-ink-400 hover:bg-ink-800 disabled:opacity-50">
                ↻ Analizar de nuevo
              </button>
            </div>
            <p className="text-xs text-ink-500">
              La IA analiza el título, la miniatura, la descripción, los comentarios y los números. No ve el vídeo por dentro: échale un ojo antes de grabar el tuyo.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="text-xl font-semibold tracking-tight text-white">{title}</h3>
      {hint && <p className="mt-0.5 text-xs text-ink-500">{hint}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

function List({ title, items, mark, tone }: { title: string; items: string[]; mark: string; tone: string }) {
  return (
    <div>
      <h4 className="font-medium text-ink-100">{title}</h4>
      <ul className="mt-2 space-y-1.5 text-ink-300">
        {items.map((x) => (
          <li key={x} className="flex gap-2"><span className={tone} aria-hidden>{mark}</span><span>{x}</span></li>
        ))}
      </ul>
    </div>
  );
}

function Detail({ label, text }: { label: string; text: string }) {
  return <span className="mt-1.5 block text-ink-300"><span className="text-ink-500">{label}:</span> {text}</span>;
}
