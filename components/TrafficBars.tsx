import { formatNumber } from "@/lib/format";
import type { TrafficSource } from "@/lib/youtube-analytics";

export default function TrafficBars({ sources }: { sources: TrafficSource[] }) {
  const total = sources.reduce((s, t) => s + t.views, 0) || 1;
  return (
    <ul className="space-y-2.5">
      {sources.slice(0, 8).map((t) => {
        const pct = (t.views / total) * 100;
        return (
          <li key={t.source} className="text-xs">
            <div className="mb-1 flex justify-between gap-3">
              <span className="text-ink-300">{t.label}</span>
              <span className="shrink-0 text-ink-400">
                {formatNumber(t.views)} · {pct.toFixed(0)} %
              </span>
            </div>
            <div className="h-2 rounded-full bg-ink-800">
              <div className="h-2 rounded-full bg-brand-500" style={{ width: `${pct}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
