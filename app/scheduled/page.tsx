"use client";

import { useEffect, useRef, useState } from "react";
import PlanButtons from "@/components/PlanButtons";
import type { Freq, ReportId, ReportResult } from "@/lib/reports";

// Programadas: informes que se actualizan solos (diaria o semanal) cada vez
// que abres esta página y les toca. Cada resultado se puede guardar como
// idea o programar en tu mejor horario.

interface Report {
  id: ReportId;
  title: string;
  description: string;
  ai: boolean;
  freq: Freq;
  result?: ReportResult;
  error?: string;
  due: boolean;
}

async function post(body: Record<string, unknown>) {
  const r = await fetch("/api/reports", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error ?? "Error");
  return j;
}

export default function ScheduledPage() {
  const [reports, setReports] = useState<Report[] | null>(null);
  const [running, setRunning] = useState<Set<ReportId>>(new Set());
  const [open, setOpen] = useState<ReportId | null>(null);
  const started = useRef(false);

  async function run(id: ReportId) {
    setRunning((s) => new Set(s).add(id));
    try {
      const { task } = await post({ id, run: true });
      setReports((rs) => rs?.map((r) => (r.id === id ? { ...r, ...task, due: false } : r)) ?? rs);
      setOpen(id);
    } catch {
      // el error queda guardado en el informe
    } finally {
      setRunning((s) => {
        const n = new Set(s);
        n.delete(id);
        return n;
      });
    }
  }

  useEffect(() => {
    fetch("/api/reports")
      .then((r) => r.json())
      .then(async (j: { reports: Report[] }) => {
        setReports(j.reports);
        if (started.current) return;
        started.current = true;
        // los que tocan se generan uno detrás de otro para no saturar la cuota
        for (const r of j.reports.filter((x) => x.due)) await run(r.id);
      });
  }, []);

  async function changeFreq(id: ReportId, freq: Freq) {
    await post({ id, freq });
    setReports((rs) => rs?.map((r) => (r.id === id ? { ...r, freq } : r)) ?? rs);
    const r = reports?.find((x) => x.id === id);
    if (freq !== "off" && !r?.result) run(id);
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-white">Programadas</h1>
        <p className="mt-1 text-sm text-slate-400">
          Informes sobre tu canal, tu nicho y tus competidores que se actualizan solos. Elige la
          frecuencia: cada vez que abras esta página se generan los que toquen. De cada resultado
          puedes guardar la idea o programarla en tu mejor horario.
        </p>
      </header>

      {!reports && <p className="text-sm text-slate-400">Cargando…</p>}

      <div className="space-y-3">
        {reports?.map((r) => (
          <section key={r.id} className="rounded-xl border border-slate-800 bg-slate-900/60">
            <div className="flex flex-wrap items-center gap-3 p-4">
              <button onClick={() => setOpen(open === r.id ? null : r.id)} className="min-w-0 flex-1 text-left">
                <h2 className="font-semibold text-white">
                  {r.title} {r.ai && <span className="ml-1 rounded bg-violet-500/20 px-1.5 text-[11px] text-violet-300">IA</span>}
                </h2>
                <p className="text-xs text-slate-400">{r.description}</p>
                <p className="mt-1 text-[11px] text-slate-500">
                  {running.has(r.id)
                    ? "Generando…"
                    : r.result
                      ? `Actualizado ${new Date(r.result.ranAt).toLocaleString("es-ES", { dateStyle: "medium", timeStyle: "short" })} · ${r.result.items.length} resultados`
                      : "Aún sin generar"}
                  {r.error && <span className="ml-2 text-rose-400">{r.error}</span>}
                </p>
              </button>
              <select
                value={r.freq}
                onChange={(e) => changeFreq(r.id, e.target.value as Freq)}
                className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-sm text-slate-200"
              >
                <option value="off">Desactivado</option>
                <option value="diaria">Cada día</option>
                <option value="semanal">Cada semana</option>
              </select>
              <button
                onClick={() => run(r.id)}
                disabled={running.has(r.id)}
                className="rounded-lg bg-violet-600 px-3 py-1.5 text-sm text-white hover:bg-violet-500 disabled:opacity-50"
              >
                {running.has(r.id) ? "…" : "Generar ahora"}
              </button>
            </div>

            {open === r.id && r.result && (
              <div className="space-y-2 border-t border-slate-800 p-4">
                {r.result.summary && <p className="text-sm text-slate-300">{r.result.summary}</p>}
                {r.result.items.length === 0 && <p className="text-sm text-slate-500">Sin resultados esta vez.</p>}
                {r.result.items.map((it, i) => (
                  <div key={i} className="rounded-lg bg-slate-950 p-3">
                    {it.url ? (
                      <a href={it.url} target="_blank" rel="noreferrer" className="text-sm text-slate-100 hover:text-white">
                        {it.title} ↗
                      </a>
                    ) : (
                      <p className="text-sm text-slate-100">{it.title}</p>
                    )}
                    <p className="text-xs text-slate-500">{it.detail}</p>
                    {(it.video || it.idea) && (
                      <div className="mt-1">
                        <PlanButtons
                          compact
                          payload={
                            it.video
                              ? { fromVideo: it.video }
                              : {
                                  item: {
                                    ...it.idea!,
                                    source: { type: "report", label: `Informe: ${r.title}` },
                                  },
                                }
                          }
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
