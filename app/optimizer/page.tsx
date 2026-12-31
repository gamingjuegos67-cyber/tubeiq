"use client";

import DownloadThumbnail from "@/components/DownloadThumbnail";
import Icon from "@/components/Icon";
import { useEffect, useMemo, useState } from "react";
import OptimizerSuggestions from "@/components/OptimizerSuggestions";
import ScoreRing from "@/components/ScoreRing";
import { formatNumber, formatX } from "@/lib/format";
import { scoreVideo } from "@/lib/seo";
import { TITLE_FEATURES } from "@/lib/title-features";
import type { ChannelVideo, VideoKind } from "@/lib/channel-videos";
import type { PatternsResult } from "@/lib/patterns";
import type { SearchTerm } from "@/lib/youtube-analytics";

interface Saved {
  title: string;
  description: string;
  tags: string[];
}

/** Tema del vídeo a partir del título, para buscar palabras clave. */
function seedFromTitle(title: string): string {
  return title
    .split(/[:|·\-–—(\[]/)[0]
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 4)
    .join(" ");
}

interface LoadedVideo {
  id: string;
  title: string;
  thumbnail: string;
  views: number;
  kind?: VideoKind;
  outlier?: number | null;
}

export default function OptimizerPage() {
  const [keyword, setKeyword] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [tagsText, setTagsText] = useState("");

  const [channelVideos, setChannelVideos] = useState<ChannelVideo[] | null>(null);
  const [patterns, setPatterns] = useState<Record<VideoKind, PatternsResult> | null>(null);
  const [loaded, setLoaded] = useState<LoadedVideo | null>(null);
  const [terms, setTerms] = useState<SearchTerm[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Lo que hay ahora mismo en YouTube, para saber qué ha cambiado y deshacer
  const [saved, setSaved] = useState<Saved | null>(null);
  const [undo, setUndo] = useState<Saved | null>(null);
  const [applying, setApplying] = useState(false);
  const [applyMsg, setApplyMsg] = useState<{ ok: boolean; text: string; reconnect?: boolean } | null>(null);

  async function apply(patch: Partial<Saved>, label: string) {
    if (!loaded) return;
    setApplying(true);
    setApplyMsg(null);
    try {
      const r = await fetch("/api/video", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: loaded.id, ...patch }),
      });
      const j = await r.json();
      if (!r.ok) {
        setApplyMsg({ ok: false, text: j.error ?? "No se pudo guardar", reconnect: j.reconnect });
        return;
      }
      setUndo(j.before);
      setSaved(j.after);
      setTitle(j.after.title);
      setDescription(j.after.description);
      setTagsText(j.after.tags.join(", "));
      setLoaded({ ...loaded, title: j.after.title });
      setApplyMsg({ ok: true, text: `${label} aplicado en YouTube.` });
    } catch {
      setApplyMsg({ ok: false, text: "No se pudo conectar con el servidor" });
    } finally {
      setApplying(false);
    }
  }

  function loadVideo(id: string, fromList?: ChannelVideo) {
    fetch(`/api/video?id=${encodeURIComponent(id)}`)
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.error ?? "No se pudo cargar el vídeo");
        return json;
      })
      .then((v) => {
        setLoadError(null);
        setTitle(v.title);
        setDescription(v.description);
        setTagsText(v.tags.join(", "));
        setSaved({ title: v.title, description: v.description, tags: v.tags });
        setUndo(null);
        setApplyMsg(null);
        setKeyword("");
        setTerms(null);
        setLoaded({
          id: v.id,
          title: v.title,
          thumbnail: v.thumbnail,
          views: v.views,
          kind: fromList?.kind,
          outlier: fromList?.outlier,
        });
        // Búsquedas reales que llevan a este vídeo (si hay sesión de Google)
        return fetch(`/api/channel/search-terms?video=${encodeURIComponent(id)}&days=365`)
          .then((r) => r.json())
          .then((json) => {
            if (!json.connected) return;
            setTerms(json.terms);
            if (json.terms[0]) setKeyword(json.terms[0].term);
          });
      })
      .catch((e: Error) => setLoadError(e.message));
  }

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("video");
    fetch("/api/channel/analysis")
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json) {
          setChannelVideos(json.videos);
          setPatterns(json.patterns);
        }
        if (id) loadVideo(id, json?.videos.find((v: ChannelVideo) => v.id === id));
      })
      .catch(() => {
        if (id) loadVideo(id);
      });
  }, []);

  const tags = useMemo(
    () =>
      tagsText
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
    [tagsText]
  );

  const result = useMemo(
    () => scoreVideo({ keyword, title, description, tags }),
    [keyword, title, description, tags]
  );

  const hasInput = Boolean(keyword.trim() || title.trim());
  const dirty =
    saved !== null &&
    (title !== saved.title || description !== saved.description || tags.join("|") !== saved.tags.join("|"));
  const changedFields = saved
    ? [
        title !== saved.title && "título",
        description !== saved.description && "descripción",
        tags.join("|") !== saved.tags.join("|") && "etiquetas",
      ].filter(Boolean)
    : [];
  const reconnectHref = loaded
    ? `/api/auth/google?next=${encodeURIComponent(`/optimizer?video=${loaded.id}`)}`
    : "/api/auth/google";
  const kind: VideoKind = loaded?.kind ?? "long";
  const channelPatterns = patterns?.[kind];

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <header>
        <h1 className="text-4xl font-semibold tracking-[-0.035em] text-white">Optimizador de vídeos</h1>
        <p className="mt-1 text-sm text-ink-400">
          Carga uno de tus vídeos publicados o pega el título, la descripción y las etiquetas.
          La puntuación se recalcula mientras escribes.
        </p>
      </header>

      <VideoPicker videos={channelVideos} onPick={(v) => loadVideo(v.id, v)} />
      {loadError && <p className="text-sm text-rose-400">{loadError}</p>}

      {loaded && (
        <div className="flex flex-wrap items-center gap-4 card p-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={loaded.thumbnail} alt="" className="h-14 w-24 rounded object-cover" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm text-ink-200">{loaded.title}</p>
            <p className="mt-0.5 text-xs text-ink-500">
              {formatNumber(loaded.views)} vistas
              {loaded.outlier != null && <> · {formatX(loaded.outlier)} tus vistas habituales</>}
            </p>
          </div>
          <DownloadThumbnail id={loaded.id} title={loaded.title} />
          <a
            href={`https://studio.youtube.com/video/${loaded.id}/edit`}
            target="_blank"
            rel="noreferrer"
            className="shrink-0 rounded-lg border border-ink-700 px-3 py-1.5 text-xs text-ink-300 hover:bg-ink-800"
          >
            Editar en YouTube Studio ↗
          </a>
        </div>
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_320px]">
        <section className="space-y-5">
          <Field label="Palabra clave objetivo">
            <input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Ej.: editar vídeos en el móvil"
              className="w-full rounded-lg border border-ink-700 bg-ink-900 px-4 py-2.5 text-sm text-ink-200 placeholder:text-ink-600 focus:border-brand-500 focus:outline-none"
            />
          </Field>
          {terms && terms.length > 0 && (
            <div>
              <p className="mb-1.5 text-xs text-ink-500">
                Búsquedas reales que llevaron a este vídeo (último año). Pulsa una para usarla:
              </p>
              <div className="flex flex-wrap gap-2">
                {terms.slice(0, 10).map((t) => (
                  <button
                    key={t.term}
                    onClick={() => setKeyword(t.term)}
                    className={`rounded-full px-2.5 py-1 text-xs ${
                      keyword === t.term
                        ? "bg-brand-600 text-white"
                        : "bg-ink-800 text-ink-300 hover:bg-ink-700"
                    }`}
                  >
                    {t.term} · {formatNumber(t.views)}
                  </button>
                ))}
              </div>
            </div>
          )}
          {terms && terms.length === 0 && loaded && (
            <p className="text-xs text-ink-500">
              Este vídeo no ha recibido vistas desde el buscador de YouTube en el último año.
            </p>
          )}
          <Field label={`Título (${title.length}/100)`}>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={100}
              placeholder="Título del vídeo"
              className="w-full rounded-lg border border-ink-700 bg-ink-900 px-4 py-2.5 text-sm text-ink-200 placeholder:text-ink-600 focus:border-brand-500 focus:outline-none"
            />
          </Field>
          <Field label={`Descripción (${description.length} caracteres)`}>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={7}
              placeholder="Descripción del vídeo…"
              className="w-full rounded-lg border border-ink-700 bg-ink-900 px-4 py-2.5 text-sm text-ink-200 placeholder:text-ink-600 focus:border-brand-500 focus:outline-none"
            />
          </Field>
          <Field label={`Etiquetas separadas por comas (${tags.length})`}>
            <textarea
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              rows={3}
              placeholder="edición de vídeo, tutorial, capcut, cómo editar vídeos gratis…"
              className="w-full rounded-lg border border-ink-700 bg-ink-900 px-4 py-2.5 text-sm text-ink-200 placeholder:text-ink-600 focus:border-brand-500 focus:outline-none"
            />
          </Field>

          {loaded && (dirty || undo || applyMsg) && (
            <div className="sticky bottom-4 z-10 space-y-2 rounded-xl border border-ink-700 bg-ink-900/95 p-4 shadow-xl backdrop-blur">
              {dirty && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-ink-300">
                    Cambios sin aplicar: <b className="text-white">{changedFields.join(", ")}</b>
                  </p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        setTitle(saved!.title);
                        setDescription(saved!.description);
                        setTagsText(saved!.tags.join(", "));
                      }}
                      disabled={applying}
                      className="rounded-lg px-3 py-1.5 text-sm text-ink-400 hover:text-ink-200"
                    >
                      Descartar
                    </button>
                    <button
                      onClick={() => apply({ title, description, tags }, "Cambio")}
                      disabled={applying}
                      className="rounded-lg bg-emerald-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
                    >
                      {applying ? "Guardando…" : "Aplicar al vídeo en YouTube"}
                    </button>
                  </div>
                </div>
              )}
              {applyMsg && (
                <p className={`text-sm ${applyMsg.ok ? "text-emerald-400" : "text-rose-400"}`}>
                  {applyMsg.text}{" "}
                  {applyMsg.reconnect && (
                    <a href={reconnectHref} className="font-medium text-brand-300 underline">
                      Conectar Google con permiso de edición
                    </a>
                  )}
                  {applyMsg.ok && undo && (
                    <button
                      onClick={() => apply(undo, "Deshacer")}
                      disabled={applying}
                      className="ml-2 font-medium text-brand-300 underline disabled:opacity-50"
                    >
                      Deshacer
                    </button>
                  )}
                </p>
              )}
            </div>
          )}

          {(loaded || title.trim()) && (
            <OptimizerSuggestions
              key={`${loaded?.id ?? "manual"}:${terms?.[0]?.term ?? ""}`}
              seed={terms?.[0]?.term ?? seedFromTitle(loaded?.title ?? title)}
              keyword={keyword}
              title={title}
              tags={tags}
              format={kind === "short" ? "short" : "largo"}
              canApply={Boolean(loaded)}
              applying={applying}
              onKeyword={setKeyword}
              onAddTags={(add) => {
                const have = new Set(tags.map((t) => t.toLowerCase()));
                setTagsText([...tags, ...add.filter((t) => !have.has(t.toLowerCase()))].join(", "));
              }}
              onUseTitle={setTitle}
              onApplyTitle={(t) => apply({ title: t }, "Título")}
            />
          )}
        </section>

        <aside className="space-y-6">
          <div className="card p-6 text-center">
            <ScoreRing score={hasInput ? result.score : 0} label="Puntuación SEO" />
          </div>
          {channelPatterns?.enough && title.trim() && (
            <ChannelFit title={title} patterns={channelPatterns} />
          )}
          <div className="card p-5">
            <h2 className="mb-3 text-base font-semibold text-ink-100">
              Comprobaciones
            </h2>
            <ul className="space-y-3">
              {result.checks.map((c) => (
                <li key={c.id} className="text-sm">
                  <div className="flex items-start gap-2">
                    <span aria-hidden>{c.passed ? <Icon name="check" className="text-emerald-400" /> : <Icon name="close" className="text-rose-400" />}</span>
                    <div>
                      <span className={c.passed ? "text-ink-300" : "text-ink-200"}>
                        {c.label}
                      </span>
                      {!c.passed && (
                        <p className="mt-0.5 text-xs text-ink-500">{c.advice}</p>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}

/** Compara el título con lo que funciona y lo que no en tu propio canal. */
function ChannelFit({ title, patterns }: { title: string; patterns: PatternsResult }) {
  const relevant = patterns.features.filter((f) => f.lift >= 1.05 || f.lift <= 0.95);
  if (relevant.length === 0) return null;
  return (
    <div className="rounded-xl border border-brand-500/30 bg-brand-500/5 p-5">
      <h2 className="mb-3 text-base font-semibold text-ink-100">
        Según tu canal
      </h2>
      <ul className="space-y-2.5">
        {relevant.map((f) => {
          const has = TITLE_FEATURES.find((t) => t.id === f.id)?.test(title) ?? false;
          const good = f.lift >= 1.05;
          const ok = good === has;
          return (
            <li key={f.id} className="flex items-start gap-2 text-sm">
              <span aria-hidden>{ok ? <Icon name="check" className="text-emerald-400" /> : <Icon name="alert" className="text-amber-400" />}</span>
              <span className={ok ? "text-ink-300" : "text-ink-200"}>
                {good ? f.label : `Evitar: ${f.label.toLowerCase()}`}
                <span className={`ml-1 text-xs ${good ? "text-emerald-400" : "text-rose-400"}`}>
                  {formatX(f.lift)}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-xs text-ink-500">
        Multiplicador sobre tus vistas habituales, medido en {patterns.analyzed} vídeos.
      </p>
    </div>
  );
}

function VideoPicker({
  videos,
  onPick,
}: {
  videos: ChannelVideo[] | null;
  onPick: (v: ChannelVideo) => void;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);

  const matches = useMemo(() => {
    if (!videos) return [];
    const q = query.trim().toLowerCase();
    return videos
      .filter((v) => !q || v.title.toLowerCase().includes(q))
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
      .slice(0, 8);
  }, [videos, query]);

  return (
    <div className="relative">
      <input
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        disabled={!videos}
        placeholder={
          videos
            ? `Busca entre tus ${formatNumber(videos.length)} vídeos para cargarlo…`
            : "Cargando tus vídeos…"
        }
        className="w-full rounded-lg border border-ink-700 bg-ink-900 px-4 py-2.5 text-sm text-ink-200 placeholder:text-ink-500 focus:border-brand-500 focus:outline-none disabled:opacity-60"
      />
      {open && matches.length > 0 && (
        <ul className="absolute z-20 mt-1 w-full overflow-hidden rounded-lg border border-ink-700 bg-ink-900 shadow-xl">
          {matches.map((v) => (
            <li key={v.id}>
              <button
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onPick(v);
                  setOpen(false);
                  setQuery("");
                }}
                className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-ink-800"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={v.thumbnail} alt="" className="h-8 w-14 shrink-0 rounded object-cover" />
                <span className="min-w-0 flex-1 truncate text-sm text-ink-200">{v.title}</span>
                <span className="shrink-0 text-xs text-ink-500">
                  {v.outlier != null ? formatX(v.outlier) : "nuevo"}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-ink-300">{label}</span>
      {children}
    </label>
  );
}
