"use client";

import Icon from "@/components/Icon";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { whenLabel } from "@/components/PlanButtons";
import { formatNumber, formatX } from "@/lib/format";
import type { PlanItem, PlanStatus, Slot } from "@/lib/planner";

// Calendario de contenido: lo publicado (de YouTube), lo programado y las
// ideas guardadas. Vista de mes o tablero por estado. Arrastra para mover.

interface Published {
  id: string;
  title: string;
  thumbnail: string;
  publishedAt: string;
  kind: "long" | "short" | "live";
  views: number;
  outlier: number | null;
}

const STATUS: Record<PlanStatus, { label: string; cls: string }> = {
  idea: { label: "Idea", cls: "text-ink-400" },
  guion: { label: "Guion", cls: "text-sky-300" },
  grabado: { label: "Grabado", cls: "text-amber-300" },
  programado: { label: "Programado", cls: "text-brand-300" },
};
const DAYS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];
const DAY_NAMES = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
const hhmm = (iso: string) => new Date(iso).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
const toLocalInput = (iso: string) => {
  const d = new Date(iso);
  const off = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - off).toISOString().slice(0, 16);
};

async function api(method: string, body?: unknown, query = "") {
  const r = await fetch(`/api/planner${query}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error ?? "Error");
  return j;
}

export default function CalendarPage() {
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [view, setView] = useState<"calendar" | "board">("calendar");
  const [filter, setFilter] = useState<"todo" | "largo" | "short">("todo");
  const [items, setItems] = useState<PlanItem[]>([]);
  const [published, setPublished] = useState<Published[]>([]);
  const [slots, setSlots] = useState<{ largo: Slot; short: Slot } | null>(null);
  const [editing, setEditing] = useState<PlanItem | "new" | null>(null);
  const [today] = useState(() => new Date());

  // 6 semanas desde el lunes anterior al día 1
  const days = useMemo(() => {
    const start = new Date(month);
    start.setDate(1 - ((start.getDay() + 6) % 7));
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [month]);

  const reload = useCallback(async () => {
    const from = days[0].toISOString();
    const to = new Date(days[41].getTime() + 86400000).toISOString();
    const j = await api("GET", undefined, `?from=${from}&to=${to}`);
    setItems(j.items);
    setPublished(j.published);
    setSlots(j.slots);
  }, [days]);

  useEffect(() => {
    let alive = true;
    const from = days[0].toISOString();
    const to = new Date(days[41].getTime() + 86400000).toISOString();
    api("GET", undefined, `?from=${from}&to=${to}`).then((j) => {
      if (!alive) return;
      setItems(j.items);
      setPublished(j.published);
      setSlots(j.slots);
    });
    return () => {
      alive = false;
    };
  }, [days]);

  const show = (format: "largo" | "short" | "long" | "live") =>
    filter === "todo" || (filter === "short" ? format === "short" : format !== "short");

  async function moveToDay(id: string, day: Date) {
    const it = items.find((i) => i.id === id);
    if (!it) return;
    const d = new Date(day);
    const base = it.date ? new Date(it.date) : null;
    const slot = slots?.[it.format];
    d.setHours(base?.getHours() ?? slot?.hour ?? 18, base?.getMinutes() ?? 0, 0, 0);
    await api("PATCH", { id, date: d.toISOString(), status: it.status === "idea" ? "programado" : it.status });
    reload();
  }

  async function setStatus(id: string, status: PlanStatus) {
    await api("PATCH", { id, status });
    reload();
  }

  const saved = items.filter((i) => !i.date);

  return (
    <div className="mx-auto max-w-[1400px] space-y-5">
      <header className="flex flex-wrap items-center gap-3">
        {view === "calendar" && (
          <>
            <button onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} className="rounded px-2 py-1 text-ink-300 hover:bg-ink-800" aria-label="Mes anterior">
              ‹
            </button>
            <button onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} className="rounded px-2 py-1 text-ink-300 hover:bg-ink-800" aria-label="Mes siguiente">
              ›
            </button>
            <h1 className="text-2xl font-semibold tracking-tight text-white">
              {month.toLocaleDateString("es-ES", { month: "long", year: "numeric" }).replace(/^./, (c) => c.toUpperCase())}
            </h1>
            <button onClick={() => setMonth(new Date(today.getFullYear(), today.getMonth(), 1))} className="rounded px-3 py-1 text-sm text-ink-300 hover:bg-ink-800">
              Hoy
            </button>
          </>
        )}
        {view === "board" && <h1 className="text-2xl font-semibold tracking-tight text-white">Tablero de producción</h1>}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <select value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} className="rounded-lg border border-ink-700 bg-ink-900 px-2 py-1.5 text-sm text-ink-200">
            <option value="todo">Todo</option>
            <option value="largo">Vídeos largos</option>
            <option value="short">Shorts</option>
          </select>
          {(["calendar", "board"] as const).map((v) => (
            <button key={v} onClick={() => setView(v)} className={`rounded-lg px-3 py-1.5 text-sm ${view === v ? "bg-ink-700 text-white" : "text-ink-400 hover:text-ink-200"}`}>
              {v === "calendar" ? <><Icon name="calendar" /> Calendario</> : <><Icon name="board" /> Tablero</>}
            </button>
          ))}
          <button onClick={() => setEditing("new")} className="rounded-lg bg-brand-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-500">
            + Nuevo vídeo
          </button>
        </div>
      </header>

      {slots && (
        <p className="text-xs text-ink-500">
          Tu mejor horario: vídeos largos los {slots.largo.days.map((d) => DAY_NAMES[d]).join(", ")} a las {slots.largo.hour}:00 · Shorts los{" "}
          {slots.short.days.map((d) => DAY_NAMES[d]).join(", ")} a las {slots.short.hour}:00 (según {slots.largo.basis}). «Programar» usa el
          próximo hueco libre en esos días. Arrastra una tarjeta para moverla.
        </p>
      )}

      <div className="grid grid-cols-1 gap-5 2xl:grid-cols-[1fr_280px]">
        {view === "calendar" ? (
          <div className="overflow-x-auto rounded-xl border border-ink-800">
            <div className="grid min-w-[900px] grid-cols-7">
              {DAYS.map((d) => (
                <div key={d} className="border-b border-ink-800 bg-ink-900/80 py-2 text-center text-xs text-ink-400">
                  {d}
                </div>
              ))}
              {days.map((day) => {
                const pubs = published.filter((p) => sameDay(new Date(p.publishedAt), day) && show(p.kind));
                const plans = items.filter((i) => i.date && sameDay(new Date(i.date), day) && show(i.format));
                const all = plans.length + pubs.length;
                const inMonth = day.getMonth() === month.getMonth();
                return (
                  <div
                    key={day.toISOString()}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      const id = e.dataTransfer.getData("text/plain");
                      if (id) moveToDay(id, day);
                    }}
                    className={`min-h-[130px] border-b border-r border-ink-800 p-1.5 ${inMonth ? "bg-ink-950" : "bg-ink-950/40"}`}
                  >
                    <p className={`mb-1 text-xs ${sameDay(day, today) ? "inline-block rounded-full bg-brand-600 px-1.5 text-white" : inMonth ? "text-ink-400" : "text-ink-600"}`}>
                      {day.getDate() === 1 ? day.toLocaleDateString("es-ES", { day: "numeric", month: "short" }) : day.getDate()}
                    </p>
                    <div className="space-y-1">
                      {plans.map((i) => (
                        <PlanCard key={i.id} item={i} onClick={() => setEditing(i)} />
                      ))}
                      {pubs.slice(0, Math.max(0, 3 - plans.length)).map((p) => (
                        <PubCard key={p.id} p={p} />
                      ))}
                      {all > 3 && <p className="px-1 text-[11px] text-ink-500">+{all - Math.max(3, plans.length)} más</p>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            {(Object.keys(STATUS) as PlanStatus[]).map((st) => (
              <div
                key={st}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  const id = e.dataTransfer.getData("text/plain");
                  if (id) setStatus(id, st);
                }}
                className="min-h-[300px] card p-3"
              >
                <h2 className={`mb-2 text-sm font-semibold ${STATUS[st].cls}`}>
                  {STATUS[st].label} · {items.filter((i) => i.status === st && show(i.format)).length}
                </h2>
                <div className="space-y-2">
                  {items
                    .filter((i) => i.status === st && show(i.format))
                    .sort((a, b) => (a.date ?? "9").localeCompare(b.date ?? "9"))
                    .map((i) => (
                      <PlanCard key={i.id} item={i} onClick={() => setEditing(i)} big />
                    ))}
                </div>
              </div>
            ))}
          </div>
        )}

        <aside className="card p-4">
          <h2 className="text-sm font-semibold text-white"><Icon name="bulb" /> Ideas guardadas ({saved.length})</h2>
          <p className="mb-3 text-xs text-ink-500">Arrástralas a un día o pulsa «Programar».</p>
          {saved.length === 0 && (
            <p className="text-xs text-ink-500">
              Guarda ideas desde <Link href="/research" className="text-brand-300 underline">Investigar</Link> o{" "}
              <Link href="/pack" className="text-brand-300 underline">Crear vídeo</Link>.
            </p>
          )}
          <div className="space-y-2">
            {saved.map((i) => (
              <div key={i.id} draggable onDragStart={(e) => e.dataTransfer.setData("text/plain", i.id)} className="cursor-grab rounded-lg border border-ink-800 bg-ink-950 p-2">
                <button onClick={() => setEditing(i)} className="text-left text-sm text-ink-200 hover:text-white">
                  {i.title}
                </button>
                <p className="text-[11px] text-ink-500">{i.format === "short" ? "Short" : "Vídeo largo"}{i.source ? ` · ${i.source.label}` : ""}</p>
                <button
                  onClick={async () => {
                    await api("POST", { action: "schedule", id: i.id });
                    reload();
                  }}
                  className="mt-1 text-xs text-emerald-300 hover:text-emerald-200"
                >
                  <Icon name="calendar" /> Programar en mi mejor horario
                </button>
              </div>
            ))}
          </div>
        </aside>
      </div>

      {editing && (
        <EditPanel
          item={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
    </div>
  );
}

function PlanCard({ item: i, onClick, big }: { item: PlanItem; onClick: () => void; big?: boolean }) {
  return (
    <div
      draggable
      onDragStart={(e) => e.dataTransfer.setData("text/plain", i.id)}
      onClick={onClick}
      className="cursor-pointer rounded-md border border-brand-500/40 bg-brand-500/10 p-1.5 hover:border-brand-400"
    >
      <p className={`text-[11px] ${STATUS[i.status].cls}`}>
        • {STATUS[i.status].label}
        {i.format === "short" && " · Short"}
      </p>
      <p className={`${big ? "text-sm" : "line-clamp-2 text-xs"} text-ink-100`}>{i.title}</p>
      {i.date && <p className="text-[11px] text-ink-500">{big ? whenLabel(i.date) : hhmm(i.date)}</p>}
    </div>
  );
}

function PubCard({ p }: { p: Published }) {
  return (
    <a href={`/video/${p.id}`} className="block rounded-md bg-ink-900 p-1.5 hover:bg-ink-800">
      <div className="flex items-start gap-1.5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={p.thumbnail} alt="" className={`${p.kind === "short" ? "h-8 w-5" : "h-6 w-10"} shrink-0 rounded object-cover`} />
        <span className="text-[11px] text-emerald-400">• Publicado</span>
      </div>
      <p className="mt-0.5 line-clamp-1 text-xs text-ink-300">{p.title}</p>
      <p className="text-[11px] text-ink-500">
        {hhmm(p.publishedAt)} · {formatNumber(p.views)}
        {p.outlier != null && ` · ${formatX(p.outlier)}`}
      </p>
    </a>
  );
}

function EditPanel({ item, onClose, onSaved }: { item: PlanItem | null; onClose: () => void; onSaved: () => void }) {
  const [title, setTitle] = useState(item?.title ?? "");
  const [idea, setIdea] = useState(item?.idea ?? "");
  const [format, setFormat] = useState(item?.format ?? "largo");
  const [status, setStatus] = useState<PlanStatus>(item?.status ?? "idea");
  const [date, setDate] = useState(item?.date ? toLocalInput(item.date) : "");
  const [notes, setNotes] = useState(item?.notes ?? "");
  const [error, setError] = useState("");

  async function save(schedule = false) {
    setError("");
    try {
      const iso = date ? new Date(date).toISOString() : null;
      if (item) {
        await api("PATCH", { id: item.id, title, idea, format, status: iso && status === "idea" ? "programado" : status, date: iso, notes });
        if (schedule) await api("POST", { action: "schedule", id: item.id });
      } else {
        await api("POST", { action: "add", schedule, item: { title, idea, format, notes, date: iso, status: iso ? "programado" : status } });
      }
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const input = "w-full rounded-lg border border-ink-700 bg-ink-950 px-3 py-2 text-sm text-white";
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 sm:p-10" onClick={onClose}>
      <div className="w-full max-w-xl space-y-3 rounded-xl border border-ink-700 bg-ink-900 p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-between">
          <h2 className="text-lg font-semibold text-white">{item ? "Editar vídeo" : "Nuevo vídeo"}</h2>
          <button onClick={onClose} className="text-xl text-ink-400 hover:text-white" aria-label="Cerrar">×</button>
        </div>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Título" className={input} />
        <textarea value={idea} onChange={(e) => setIdea(e.target.value)} rows={3} placeholder="Idea / de qué trata" className={input} />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <select value={format} onChange={(e) => setFormat(e.target.value as "largo" | "short")} className={input}>
            <option value="largo">Vídeo largo</option>
            <option value="short">Short</option>
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value as PlanStatus)} className={input}>
            {(Object.keys(STATUS) as PlanStatus[]).map((s) => (
              <option key={s} value={s}>{STATUS[s].label}</option>
            ))}
          </select>
          <input type="datetime-local" value={date} onChange={(e) => setDate(e.target.value)} className={input} />
        </div>
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={4} placeholder="Notas, guion o pack (opcional)" className={input} />
        {item?.source && (
          <p className="text-xs text-ink-500">
            {item.source.url ? <a href={item.source.url} target="_blank" rel="noreferrer" className="underline">{item.source.label}</a> : item.source.label}
          </p>
        )}
        {error && <p className="text-sm text-rose-400">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <button onClick={() => save(false)} disabled={!title.trim()} className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-500 disabled:opacity-50">
            Guardar
          </button>
          {!date && (
            <button onClick={() => save(true)} disabled={!title.trim()} className="rounded-lg border border-emerald-600 px-4 py-2 text-sm text-emerald-300 hover:bg-emerald-500/10 disabled:opacity-50">
              <Icon name="calendar" /> Programar en mi mejor horario
            </button>
          )}
          {title.trim() && (
            <Link
              href={`/pack?${new URLSearchParams({ idea: idea.trim() || title, format })}`}
              className="rounded-lg border border-ink-700 px-4 py-2 text-sm text-ink-200 hover:bg-ink-800"
            >
              <Icon name="video" /> Crear pack
            </Link>
          )}
          {item && (
            <button
              onClick={async () => {
                await api("DELETE", undefined, `?id=${item.id}`);
                onSaved();
              }}
              className="ml-auto rounded-lg px-3 py-2 text-sm text-rose-400 hover:bg-rose-500/10"
            >
              Eliminar
            </button>
          )}
        </div>
        <p className="text-xs text-ink-600">
          TubeIQ planifica; para publicar a esa hora sube el vídeo en YouTube Studio y elige «Programar» con la misma fecha.
        </p>
      </div>
    </div>
  );
}
