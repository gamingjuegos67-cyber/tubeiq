"use client";

import DownloadThumbnail from "@/components/DownloadThumbnail";
import { useEffect, useState } from "react";
import { formatDate, formatNumber } from "@/lib/format";
import type { Current, Finding, Review } from "@/lib/review";
import type { ReachStatus } from "@/lib/youtube-reporting";

// Revisión de 48-72 h: cada vídeo nuevo frente a cómo arrancaron tus
// vídeos anteriores, con título, miniatura, descripción y etiquetas
// propuestos. Nada cambia en YouTube hasta que pulsas «Aplicar».

interface ListResponse {
  connected: boolean;
  expired?: boolean;
  error?: string;
  reviews: Review[];
  due?: number;
  reach?: ReachStatus;
}

const pct = (n: number) => `${(n * 100).toFixed(1).replace(".", ",")} %`;

const LEVEL: Record<Finding["level"], string> = {
  alerta: "border-rose-500/40 bg-rose-500/10 text-rose-200",
  bien: "border-emerald-500/40 bg-emerald-500/10 text-emerald-200",
  info: "border-ink-700 bg-ink-800/40 text-ink-300",
};
const AREA: Record<Finding["area"], string> = {
  empaque: "Miniatura y título",
  gancho: "Gancho y retención",
  seo: "Búsqueda",
  rendimiento: "Vistas",
};

function Metric({ label, value, base }: { label: string; value: string; base?: string }) {
  return (
    <div className="rounded-lg bg-ink-900 px-3 py-2">
      <div className="text-xs text-ink-500">{label}</div>
      <div className="text-lg font-semibold text-white">{value}</div>
      {base && <div className="text-xs text-ink-500">tu normal: {base}</div>}
    </div>
  );
}

function ReviewCard({ review, onRerun }: { review: Review; onRerun: (id: string) => void }) {
  const s = review.suggestion;
  const [title, setTitle] = useState(s?.titles[0]?.title ?? review.current.title);
  const [description, setDescription] = useState(s?.description ?? review.current.description);
  const [tagsText, setTagsText] = useState((s?.tags ?? review.current.tags).join(", "));
  const [use, setUse] = useState({ title: Boolean(s?.changePackaging), description: Boolean(s), tags: Boolean(s) });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; reconnect?: boolean } | null>(null);
  const [undo, setUndo] = useState<Current | null>(null);
  const m = review.metrics;
  const b = review.benchmark;

  async function put(patch: Partial<Current>) {
    const r = await fetch("/api/video", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: review.videoId, ...patch }),
    });
    const j = await r.json();
    if (!r.ok) throw Object.assign(new Error(j.error ?? "No se pudo guardar"), { reconnect: j.reconnect });
    return j as { before: Current; after: Current };
  }

  async function apply() {
    const patch: Partial<Current> = {};
    if (use.title) patch.title = title;
    if (use.description) patch.description = description;
    if (use.tags) patch.tags = tagsText.split(",").map((t) => t.trim()).filter(Boolean);
    const fields = Object.keys(patch);
    if (!fields.length) return setMsg({ ok: false, text: "Marca al menos un cambio." });
    setBusy(true);
    setMsg(null);
    try {
      const j = await put(patch);
      setUndo(j.before);
      await fetch("/api/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: review.videoId, fields, before: j.before }),
      });
      setMsg({ ok: true, text: "Cambios aplicados en YouTube." });
    } catch (e) {
      const err = e as Error & { reconnect?: boolean };
      setMsg({ ok: false, text: err.message, reconnect: err.reconnect });
    } finally {
      setBusy(false);
    }
  }

  async function revert() {
    if (!undo) return;
    setBusy(true);
    try {
      await put(undo);
      setUndo(null);
      setMsg({ ok: true, text: "Cambios deshechos: el vídeo vuelve a estar como antes." });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function uploadThumb(file: File) {
    if (!confirm("YouTube no guarda la miniatura anterior. ¿Subir esta imagen como miniatura nueva?")) return;
    setBusy(true);
    setMsg(null);
    try {
      const form = new FormData();
      form.set("id", review.videoId);
      form.set("file", file);
      const r = await fetch("/api/video/thumbnail", { method: "POST", body: form });
      const j = await r.json();
      if (!r.ok) setMsg({ ok: false, text: j.error ?? "No se pudo subir", reconnect: j.reconnect });
      else setMsg({ ok: true, text: "Miniatura nueva subida a YouTube." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="rounded-2xl border border-ink-800 bg-ink-900/60 p-5">
      <header className="flex gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {review.thumbnail && <img src={review.thumbnail} alt="" className="h-20 w-36 rounded-lg object-cover" />}
        <div className="min-w-0 flex-1">
          <a href={`https://youtu.be/${review.videoId}`} target="_blank" rel="noreferrer" className="font-semibold text-white hover:underline">
            {review.current.title}
          </a>
          <div className="mt-1 text-xs text-ink-500">
            {review.kind === "short" ? "Short" : "Vídeo largo"} · publicado el {formatDate(review.publishedAt)} · revisado a las{" "}
            {Math.round(m.hoursLive)} h
          </div>
          <div className="mt-2">
            <DownloadThumbnail id={review.videoId} title={review.current.title} />
          </div>
        </div>
        <button onClick={() => onRerun(review.videoId)} className="self-start text-xs text-brand-300 hover:underline">
          Repetir revisión
        </button>
      </header>

      <div className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-4">
        <Metric label={`Vistas (${b.days} días)`} value={formatNumber(m.views)} base={b.views ? formatNumber(b.views) : undefined} />
        <Metric
          label="% visto de media"
          value={m.early?.views ? `${m.early.averageViewPercentage.toFixed(0)} %` : "—"}
          base={b.averageViewPercentage ? `${b.averageViewPercentage.toFixed(0)} %` : undefined}
        />
        <Metric label="Siguen a los 30 s" value={m.retention30s != null ? `${(m.retention30s * 100).toFixed(0)} %` : "—"} />
        <Metric label="CTR miniatura" value={m.reach?.ctr != null ? pct(m.reach.ctr) : "—"} base={b.ctr ? pct(b.ctr) : undefined} />
      </div>

      <ul className="mt-4 space-y-2">
        {review.findings.map((f, i) => (
          <li key={i} className={`rounded-lg border px-3 py-2 text-sm ${LEVEL[f.level]}`}>
            <span className="font-medium">{AREA[f.area]}:</span> {f.text}
          </li>
        ))}
      </ul>

      {review.aiError && <p className="mt-4 text-sm text-amber-300">{review.aiError}</p>}

      {s && (
        <div className="mt-5 space-y-4 border-t border-ink-800 pt-4">
          <p className="text-sm text-ink-200">{s.verdict}</p>

          <section>
            <label className="flex items-center gap-2 text-sm font-medium text-white">
              <input type="checkbox" checked={use.title} onChange={(e) => setUse({ ...use, title: e.target.checked })} />
              Cambiar el título {!s.changePackaging && <span className="text-xs text-emerald-300">(va bien: mejor no tocarlo)</span>}
            </label>
            <div className="mt-2 space-y-1">
              {s.titles.map((t) => (
                <button key={t.title} onClick={() => setTitle(t.title)} className={`block w-full rounded-lg px-3 py-2 text-left text-sm ${title === t.title ? "bg-brand-600/30 text-white" : "bg-ink-900 text-ink-300 hover:bg-ink-800"}`}>
                  {t.title}
                  <span className="block text-xs text-ink-500">{t.why}</span>
                </button>
              ))}
            </div>
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} className="mt-2 w-full rounded-lg bg-ink-950 px-3 py-2 text-sm text-white" />
          </section>

          <section className="rounded-lg bg-ink-900 p-3 text-sm">
            <div className="font-medium text-white">Miniatura propuesta</div>
            <div className="mt-1 text-ink-300">
              Texto: <strong>{s.thumbnail.text}</strong>. {s.thumbnail.visual}
            </div>
            <label className="mt-2 inline-block cursor-pointer text-xs text-brand-300 hover:underline">
              Subir la miniatura nueva (JPG o PNG, hasta 2 MB)
              <input type="file" accept="image/jpeg,image/png" className="hidden" disabled={busy} onChange={(e) => e.target.files?.[0] && uploadThumb(e.target.files[0])} />
            </label>
          </section>

          <section>
            <label className="flex items-center gap-2 text-sm font-medium text-white">
              <input type="checkbox" checked={use.description} onChange={(e) => setUse({ ...use, description: e.target.checked })} />
              Cambiar la descripción
            </label>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={8} className="mt-2 w-full rounded-lg bg-ink-950 px-3 py-2 text-sm text-white" />
          </section>

          <section>
            <label className="flex items-center gap-2 text-sm font-medium text-white">
              <input type="checkbox" checked={use.tags} onChange={(e) => setUse({ ...use, tags: e.target.checked })} />
              Cambiar las etiquetas
            </label>
            <input value={tagsText} onChange={(e) => setTagsText(e.target.value)} className="mt-2 w-full rounded-lg bg-ink-950 px-3 py-2 text-sm text-white" />
          </section>

          <p className="text-xs text-ink-400">Para el próximo vídeo: {s.nextVideoLesson}</p>

          <div className="flex flex-wrap items-center gap-3">
            <button onClick={apply} disabled={busy} className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-500 disabled:opacity-50">
              {busy ? "Guardando…" : "Aplicar en YouTube"}
            </button>
            {undo && (
              <button onClick={revert} disabled={busy} className="text-sm text-ink-300 hover:underline">
                Deshacer
              </button>
            )}
            {msg && (
              <span className={`text-sm ${msg.ok ? "text-emerald-300" : "text-rose-300"}`}>
                {msg.text}{" "}
                {msg.reconnect && (
                  <a href="/api/auth/google?next=/review" className="underline">
                    Volver a conectar
                  </a>
                )}
              </span>
            )}
          </div>
          {review.applied?.length ? (
            <p className="text-xs text-ink-500">
              Ya aplicaste cambios a este vídeo el {review.applied.map((a) => formatDate(a.at)).join(", ")}.
            </p>
          ) : null}
        </div>
      )}
    </article>
  );
}

function fetchList(force?: string): Promise<ListResponse> {
  return fetch(`/api/review${force ? `?force=${encodeURIComponent(force)}` : ""}`)
    .then((r) => r.json() as Promise<ListResponse>)
    .catch(() => ({ connected: true, error: "No se pudo conectar con el servidor", reviews: [] }));
}

export default function ReviewPage() {
  const [data, setData] = useState<ListResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchList()
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  function rerun(id: string) {
    setLoading(true);
    fetchList(id)
      .then(setData)
      .finally(() => setLoading(false));
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header>
        <h1 className="text-4xl font-semibold tracking-[-0.035em] text-white">Revisión de 48-72 h</h1>
        <p className="mt-1 text-sm text-ink-400">
          Cada vídeo nuevo frente a cómo arrancaron tus últimos vídeos del mismo tipo. Nada cambia en YouTube hasta que
          pulsas «Aplicar».
        </p>
      </header>

      {loading && <p className="text-sm text-ink-400">Revisando tus vídeos nuevos… (con la IA puede tardar un minuto)</p>}

      {data && !data.connected && (
        <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-200">
          {data.expired ? "La conexión con Google caducó. " : "Hace falta tu cuenta de Google para leer la analítica. "}
          <a href="/api/auth/google?next=/review" className="underline">
            Conectar con Google
          </a>
        </p>
      )}

      {data?.error && <p className="text-sm text-rose-300">{data.error}</p>}

      {data?.reach?.waiting && !data.reach.error && (
        <p className="rounded-lg border border-ink-700 p-3 text-xs text-ink-400">
          El CTR de las miniaturas llegará en uno o dos días: YouTube prepara el primer informe de impresiones después de
          activarlo.
        </p>
      )}

      {data?.connected && !loading && data.reviews.length === 0 && (
        <p className="text-sm text-ink-400">Ningún vídeo está ahora en su ventana de 48-72 horas.</p>
      )}

      <div className="space-y-6">
        {data?.reviews.map((r) => (
          <ReviewCard key={`${r.videoId}-${r.reviewedAt}`} review={r} onRerun={rerun} />
        ))}
      </div>
    </div>
  );
}
