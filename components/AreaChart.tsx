"use client";

import { useState } from "react";

const W = 1000;
const H = 200;

/** Curva de área a todo el ancho, pensada para ir sobre un bloque de color. */
export default function AreaChart({ data }: { data: { date: string; value: number }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  if (data.length < 2) return null;
  const max = Math.max(...data.map((d) => d.value), 1);
  const x = (i: number) => (i / (data.length - 1)) * W;
  const y = (v: number) => H - 8 - (v / max) * (H - 24);
  const line = data.map((d, i) => `${x(i).toFixed(1)},${y(d.value).toFixed(1)}`).join(" ");
  const h = hover === null ? null : data[hover];
  const left = hover === null ? 0 : (hover / (data.length - 1)) * 100;

  return (
    <div
      className="relative h-full w-full"
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        const i = Math.round(((e.clientX - r.left) / r.width) * (data.length - 1));
        setHover(Math.min(data.length - 1, Math.max(0, i)));
      }}
      onPointerLeave={() => setHover(null)}
    >
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-full w-full" role="img" aria-label="Vistas por día">
        <polygon points={`0,${H} ${line} ${W},${H}`} fill="white" fillOpacity="0.14" />
        <polyline points={line} fill="none" stroke="white" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      {h && (
        <>
          <span className="pointer-events-none absolute inset-y-0 w-px bg-white/50" style={{ left: `${left}%` }} />
          <span
            className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-brand-600 bg-white"
            style={{ left: `${left}%`, top: `${(y(h.value) / H) * 100}%` }}
          />
          <span
            className="pointer-events-none absolute -top-9 whitespace-nowrap rounded-lg bg-ink-950 px-2.5 py-1.5 text-xs text-white"
            style={{ left: `${left}%`, transform: `translateX(-${left}%)` }}
          >
            {new Date(`${h.date}T12:00:00`).toLocaleDateString("es-ES", { day: "numeric", month: "short" })} ·{" "}
            <b>{h.value.toLocaleString("es-ES")}</b> vistas
          </span>
        </>
      )}
    </div>
  );
}
