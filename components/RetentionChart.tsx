"use client";

import { useState } from "react";
import type { RetentionPoint } from "@/lib/youtube-analytics";

export function formatTime(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

const W = 720;
const H = 220;
const PAD = { left: 40, right: 12, top: 12, bottom: 24 };

/** Curva de retención: % de espectadores que siguen viendo en cada momento. */
export default function RetentionChart({
  points,
  durationSec,
}: {
  points: RetentionPoint[];
  durationSec: number;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const maxY = Math.max(1, ...points.map((p) => p.watch));
  const x = (ratio: number) => PAD.left + ratio * (W - PAD.left - PAD.right);
  const y = (watch: number) => PAD.top + (1 - watch / maxY) * (H - PAD.top - PAD.bottom);
  const line = points.map((p) => `${x(p.ratio).toFixed(1)},${y(p.watch).toFixed(1)}`).join(" ");
  const area = `${x(points[0].ratio)},${y(0)} ${line} ${x(points[points.length - 1].ratio)},${y(0)}`;
  const ticks = [0, 0.25, 0.5, 0.75, 1].filter((t) => t <= maxY);
  const hp = hover !== null ? points[hover] : null;

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        role="img"
        aria-label="Curva de retención de la audiencia"
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const ratio = ((e.clientX - rect.left) / rect.width) * W;
          const r = (ratio - PAD.left) / (W - PAD.left - PAD.right);
          let best = 0;
          points.forEach((p, i) => {
            if (Math.abs(p.ratio - r) < Math.abs(points[best].ratio - r)) best = i;
          });
          setHover(best);
        }}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--color-ink-800)" />
            <text x={PAD.left - 6} y={y(t) + 4} textAnchor="end" fontSize="10" fill="var(--color-ink-500)">
              {Math.round(t * 100)}%
            </text>
          </g>
        ))}
        {[0, 0.25, 0.5, 0.75, 1].map((r) => (
          <text key={r} x={x(r)} y={H - 6} textAnchor="middle" fontSize="10" fill="var(--color-ink-500)">
            {formatTime(r * durationSec)}
          </text>
        ))}
        <polygon points={area} fill="var(--color-brand-500)" opacity="0.15" />
        <polyline points={line} fill="none" stroke="var(--color-brand-500)" strokeWidth="2" />
        {hp && (
          <>
            <line x1={x(hp.ratio)} x2={x(hp.ratio)} y1={PAD.top} y2={H - PAD.bottom} stroke="var(--color-ink-400)" strokeDasharray="3 3" />
            <circle cx={x(hp.ratio)} cy={y(hp.watch)} r="4" fill="var(--color-brand-300)" />
          </>
        )}
      </svg>
      {hp && (
        <div className="pointer-events-none absolute right-2 top-2 rounded bg-ink-800 px-2 py-1 text-xs text-ink-200">
          {formatTime(hp.ratio * durationSec)} · {Math.round(hp.watch * 100)} % siguen viendo ·{" "}
          {hp.relative >= 0.55 ? "por encima" : hp.relative <= 0.45 ? "por debajo" : "en la media"} de
          vídeos similares
        </div>
      )}
    </div>
  );
}
