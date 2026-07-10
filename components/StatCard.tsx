interface Props {
  label: string;
  value: string;
  hint?: string;
  icon?: string;
}

export default function StatCard({ label, value, hint, icon }: Props) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
      <div className="flex items-center justify-between">
        <span className="text-sm text-slate-400">{label}</span>
        {icon && <span aria-hidden>{icon}</span>}
      </div>
      <div className="mt-2 text-3xl font-bold text-white">{value}</div>
      {hint && <div className="mt-1 text-xs text-slate-500">{hint}</div>}
    </div>
  );
}
