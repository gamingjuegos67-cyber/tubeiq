"use client";

import Link from "next/link";
import { useState } from "react";
import type { PlanItem } from "@/lib/planner";

// Botones "Guardar idea" y "Programar" que se usan en toda la app. Programar
// coloca el vídeo en el próximo hueco libre de tu mejor día y hora.

export type PlanPayload =
  | { fromVideo: { title: string; channel: string; views?: number; outlier?: number | null; url?: string; format: "largo" | "short" } }
  | { item: Partial<PlanItem> & { title: string } };

export const whenLabel = (iso: string) =>
  new Date(iso).toLocaleString("es-ES", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default function PlanButtons({ payload, compact = false }: { payload: PlanPayload; compact?: boolean }) {
  const [busy, setBusy] = useState<"" | "save" | "schedule">("");
  const [done, setDone] = useState<PlanItem | null>(null);
  const [error, setError] = useState("");

  async function go(schedule: boolean) {
    setBusy(schedule ? "schedule" : "save");
    setError("");
    try {
      const r = await fetch("/api/planner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "add", schedule, ...payload }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "No se pudo guardar");
      setDone(j.item);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  const btn = compact
    ? "rounded px-2 py-1 text-xs hover:bg-slate-800 disabled:opacity-50"
    : "rounded-lg border border-slate-700 px-3 py-2 text-left text-sm hover:border-violet-500 hover:bg-violet-500/10 disabled:opacity-50";

  if (done) {
    return (
      <span className={`text-emerald-400 ${compact ? "text-xs" : "text-sm"}`}>
        {done.date ? `✓ Programado: ${whenLabel(done.date)}` : "✓ Idea guardada"}
        {"fromVideo" in payload && <> como «{done.title}»</>}{" "}
        <Link href="/calendar" className="text-violet-300 underline">
          Ver calendario
        </Link>
      </span>
    );
  }
  return (
    <span className={`inline-flex flex-wrap items-center gap-2 ${compact ? "" : "w-full"}`}>
      <button onClick={() => go(false)} disabled={busy !== ""} className={`${btn} text-slate-200`}>
        {busy === "save" ? "Guardando…" : "💡 Guardar idea"}
      </button>
      <button onClick={() => go(true)} disabled={busy !== ""} className={`${btn} text-emerald-300`}>
        {busy === "schedule" ? "Programando…" : "📅 Programar en mi mejor horario"}
      </button>
      {"fromVideo" in payload && !compact && (
        <span className="w-full text-xs text-slate-500">Se guarda con un título original para tu canal, nunca con el del otro vídeo.</span>
      )}
      {error && <span className="text-xs text-rose-400">{error}</span>}
    </span>
  );
}
