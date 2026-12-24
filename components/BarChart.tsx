interface Props {
  data: { date: string; value: number }[];
  height?: number;
  color?: string;
}

export default function BarChart({ data, height = 160, color = "var(--color-brand-500)" }: Props) {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div className="flex items-end gap-1" style={{ height }} role="img" aria-label="Gráfica de barras">
      {data.map((d) => (
        <div
          key={d.date}
          className="group relative flex-1 rounded-t opacity-75 transition-opacity hover:opacity-100"
          style={{
            height: `${Math.max(2, (d.value / max) * 100)}%`,
            backgroundColor: color,
          }}
        >
          <span className="pointer-events-none absolute -top-9 left-1/2 z-10 hidden -translate-x-1/2 whitespace-nowrap rounded bg-ink-800 px-2 py-1 text-xs text-ink-200 group-hover:block">
            {d.date.slice(5)}: {d.value.toLocaleString("es-ES")}
          </span>
        </div>
      ))}
    </div>
  );
}
