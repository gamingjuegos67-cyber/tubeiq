"use client";

import Icon from "@/components/Icon";
import { useEffect, useMemo, useState } from "react";
import { formatDate } from "@/lib/format";
import type { Draft, PendingComment, RelatedVideo } from "@/lib/comments";

// Comentarios: los que aún no has respondido, con respuestas sugeridas por
// la IA. Si la solución está en otro vídeo tuyo, la respuesta lleva el
// enlace. Nada se envía hasta que pulsas «Enviar».

interface Row extends PendingComment {
  draft?: Draft;
  /** respuesta que se enviará (sin el enlace) */
  reply: string;
  link: RelatedVideo | null;
  /** opción elegida de las sugeridas */
  choice: number;
  status: "" | "drafting" | "sending" | "sent" | "error";
  error?: string;
  selected: boolean;
}

const VOICE_KEY = "tubeiq:voice";
const BATCH = 15;

function compose(reply: string, link: RelatedVideo | null) {
  return link ? `${reply}\n👉 ${link.title}: https://youtu.be/${link.id}` : reply;
}

export default function CommentsPage() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [canSend, setCanSend] = useState(false);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<"todos" | "preguntas">("preguntas");
  const [video, setVideo] = useState("");
  const [drafting, setDrafting] = useState(false);
  const [reconnect, setReconnect] = useState(false);
  const [sendingAll, setSendingAll] = useState(false);

  useEffect(() => {
    fetch("/api/comments")
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error ?? "No se pudieron leer los comentarios");
        setCanSend(j.canSend);
        setRows(j.comments.map((c: PendingComment) => ({ ...c, reply: "", link: null, choice: 0, status: "", selected: false })));
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  const videos = useMemo(() => {
    const m = new Map<string, { title: string; n: number }>();
    for (const r of rows ?? []) m.set(r.videoId, { title: r.videoTitle || r.videoId, n: (m.get(r.videoId)?.n ?? 0) + 1 });
    return [...m.entries()].sort((a, b) => b[1].n - a[1].n);
  }, [rows]);

  const visible = (rows ?? []).filter(
    (r) => r.status !== "sent" && (filter === "todos" || r.question) && (!video || r.videoId === video)
  );
  const sent = (rows ?? []).filter((r) => r.status === "sent").length;
  const selected = visible.filter((r) => r.selected && r.reply.trim());

  const patch = (id: string, p: Partial<Row>) => setRows((rs) => rs?.map((r) => (r.id === id ? { ...r, ...p } : r)) ?? rs);

  async function draft(list: Row[]) {
    if (!list.length) return;
    setDrafting(true);
    setError("");
    list.forEach((r) => patch(r.id, { status: "drafting" }));
    try {
      const res = await fetch("/api/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "draft",
          voice: localStorage.getItem(VOICE_KEY) ?? "",
          comments: list.map(({ id, videoId, videoTitle, text, author }) => ({ id, videoId, videoTitle, text, author })),
        }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error ?? "La IA no respondió");
      for (const d of j.drafts as Draft[]) {
        const o = d.options[d.best] ?? d.options[0];
        patch(d.id, {
          draft: d,
          choice: d.best,
          reply: o?.reply ?? "",
          link: o?.link ?? null,
          status: "",
          selected: d.action === "responder" && Boolean(o?.reply),
        });
      }
    } catch (e) {
      setError((e as Error).message);
      list.forEach((r) => patch(r.id, { status: "" }));
    } finally {
      setDrafting(false);
    }
  }

  async function send(r: Row): Promise<boolean> {
    patch(r.id, { status: "sending", error: undefined });
    const res = await fetch("/api/comments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "send", id: r.id, text: compose(r.reply.trim(), r.link) }),
    }).catch(() => null);
    const j = res ? await res.json() : { error: "Sin conexión con el servidor" };
    if (!res?.ok) {
      if (j.reconnect) setReconnect(true);
      patch(r.id, { status: "error", error: j.error ?? "No se pudo enviar" });
      return false;
    }
    patch(r.id, { status: "sent", selected: false });
    return true;
  }

  async function sendSelected() {
    if (!window.confirm(`¿Publicar ${selected.length} respuestas en YouTube como tu canal?`)) return;
    setSendingAll(true);
    for (const r of selected) {
      const ok = await send(r);
      if (!ok && reconnect) break;
    }
    setSendingAll(false);
  }

  async function ignore(r: Row) {
    await fetch("/api/comments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "ignore", id: r.id }),
    });
    setRows((rs) => rs?.filter((x) => x.id !== r.id) ?? rs);
  }

  const undrafted = visible.filter((r) => !r.draft).slice(0, BATCH);

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <header>
        <h1 className="text-4xl font-semibold tracking-[-0.035em] text-white">Comentarios</h1>
        <p className="mt-1 text-sm text-ink-400">
          Los comentarios de tus vídeos que aún no has respondido. La IA sugiere la respuesta y, si la
          solución está en otro vídeo tuyo, añade el enlace. Revisa, edita y envía: nada se publica
          sin que pulses «Enviar».
        </p>
      </header>

      {!canSend && rows && (
        <p className="rounded-lg bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          Para enviar respuestas conecta tu cuenta de Google.{" "}
          <a href={`/api/auth/google?next=${encodeURIComponent("/comments")}`} className="font-medium underline">Conectar</a>
        </p>
      )}
      {reconnect && (
        <p className="rounded-lg bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          Falta el permiso para responder en YouTube.{" "}
          <a href={`/api/auth/google?next=${encodeURIComponent("/comments")}`} className="font-medium underline">Conectar Google con permiso de edición</a>
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {(["preguntas", "todos"] as const).map((f) => (
          <button key={f} onClick={() => setFilter(f)} className={`rounded-lg px-3 py-1.5 text-sm ${filter === f ? "bg-brand-600 text-white" : "bg-ink-900 text-ink-400 hover:text-ink-200"}`}>
            {f === "preguntas" ? `Preguntas (${(rows ?? []).filter((r) => r.question && r.status !== "sent").length})` : `Todos (${(rows ?? []).filter((r) => r.status !== "sent").length})`}
          </button>
        ))}
        <select value={video} onChange={(e) => setVideo(e.target.value)} className="max-w-xs rounded-lg border border-ink-700 bg-ink-900 px-2 py-1.5 text-sm text-ink-200">
          <option value="">Todos los vídeos</option>
          {videos.map(([id, v]) => (
            <option key={id} value={id}>
              {v.title.slice(0, 60)} ({v.n})
            </option>
          ))}
        </select>
        {sent > 0 && <span className="text-sm text-emerald-400">✓ {sent} enviadas</span>}
        <div className="ml-auto flex gap-2">
          <button
            onClick={() => draft(undrafted)}
            disabled={drafting || undrafted.length === 0}
            className="rounded-lg bg-brand-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-500 disabled:opacity-50"
          >
            {drafting ? "Escribiendo…" : <><Icon name="spark" /> Sugerir respuestas ({undrafted.length})</>}
          </button>
          <button
            onClick={sendSelected}
            disabled={!canSend || sendingAll || selected.length === 0}
            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            {sendingAll ? "Enviando…" : `Enviar seleccionadas (${selected.length})`}
          </button>
        </div>
      </div>

      {error && <p className="text-sm text-rose-400">{error}</p>}
      {!rows && !error && <p className="text-sm text-ink-400">Leyendo tus comentarios…</p>}
      {rows && visible.length === 0 && <p className="text-sm text-ink-500">No hay comentarios pendientes con este filtro.</p>}

      <div className="space-y-3">
        {visible.map((r) => (
          <div key={r.id} className="card p-4">
            <div className="flex items-start gap-3">
              <input
                type="checkbox"
                checked={r.selected}
                disabled={!r.reply.trim()}
                onChange={(e) => patch(r.id, { selected: e.target.checked })}
                className="mt-1"
                aria-label="Seleccionar para enviar"
              />
              <div className="min-w-0 flex-1">
                <p className="text-xs text-ink-500">
                  <b className="text-ink-300">{r.author}</b> · {formatDate(r.publishedAt)}
                  {r.likes > 0 && ` · 👍 ${r.likes}`} · en{" "}
                  <a href={`https://www.youtube.com/watch?v=${r.videoId}&lc=${r.id}`} target="_blank" rel="noreferrer" className="text-ink-400 underline">
                    {(r.videoTitle || "tu vídeo").slice(0, 70)}
                  </a>
                </p>
                <p className="mt-1 whitespace-pre-line wrap-anywhere text-sm text-ink-100">{r.text}</p>

                {r.draft?.action === "ignorar" && (
                  <p className="mt-2 text-xs text-amber-300">La IA sugiere no responder: {r.draft.reason}</p>
                )}

                {(r.draft || r.reply) && r.status !== "drafting" && (
                  <div className="mt-3 space-y-2">
                    {r.draft && r.draft.options.length > 1 && (
                      <div className="flex flex-wrap gap-2">
                        {r.draft.options.map((o, i) => (
                          <button
                            key={i}
                            onClick={() => patch(r.id, { choice: i, reply: o.reply, link: o.link, selected: Boolean(o.reply) })}
                            className={`rounded-lg border px-2.5 py-1 text-xs ${
                              r.choice === i ? "border-brand-500 bg-brand-500/15 text-brand-200" : "border-ink-700 text-ink-400 hover:text-ink-200"
                            }`}
                          >
                            {o.link ? <><Icon name="link" /> Con enlace a tu vídeo</> : <><Icon name="chat" /> Sin enlace</>}
                            {r.draft?.best === i && <span className="ml-1 text-amber-300">★ mejor</span>}
                          </button>
                        ))}
                      </div>
                    )}
                    {r.draft && r.draft.options.length === 1 && r.draft.action === "responder" && (
                      <p className="text-xs text-ink-500">Ningún vídeo tuyo trata este tema, así que va sin enlace.</p>
                    )}
                    <textarea
                      value={r.reply}
                      onChange={(e) => patch(r.id, { reply: e.target.value, selected: Boolean(e.target.value.trim()) && r.selected })}
                      rows={3}
                      placeholder="Escribe tu respuesta"
                      className="w-full rounded-lg border border-ink-700 bg-ink-950 px-3 py-2 text-sm text-white"
                    />
                    {r.link && (
                      <p className="flex items-center gap-2 text-xs text-sky-300">
                        <Icon name="link" /> Enlace a tu vídeo: «{r.link.title}»
                        <button onClick={() => patch(r.id, { link: null })} className="text-ink-500 hover:text-rose-400">quitar</button>
                      </p>
                    )}
                  </div>
                )}
                {r.status === "drafting" && <p className="mt-2 text-xs text-ink-400">Escribiendo respuesta…</p>}
                {r.error && <p className="mt-2 text-xs text-rose-400">{r.error}</p>}

                <div className="mt-3 flex flex-wrap gap-2">
                  {!r.draft && r.status !== "drafting" && (
                    <button onClick={() => draft([r])} disabled={drafting} className="rounded px-2.5 py-1 text-xs text-brand-300 hover:bg-brand-500/10 disabled:opacity-50">
                      <Icon name="spark" /> Sugerir respuesta
                    </button>
                  )}
                  {r.draft && (
                    <button onClick={() => draft([r])} disabled={drafting} className="rounded px-2.5 py-1 text-xs text-ink-400 hover:bg-ink-800 disabled:opacity-50">
                      ↻ Otra respuesta
                    </button>
                  )}
                  {!r.draft && !r.reply && (
                    <button onClick={() => patch(r.id, { reply: " " })} className="rounded px-2.5 py-1 text-xs text-ink-400 hover:bg-ink-800">
                      <Icon name="pencil" /> Escribir yo
                    </button>
                  )}
                  <button
                    onClick={() => send(r)}
                    disabled={!canSend || !r.reply.trim() || r.status === "sending"}
                    className="rounded bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-40"
                  >
                    {r.status === "sending" ? "Enviando…" : "Enviar"}
                  </button>
                  <button onClick={() => ignore(r)} className="ml-auto rounded px-2.5 py-1 text-xs text-ink-500 hover:bg-ink-800 hover:text-ink-300">
                    Ignorar
                  </button>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
