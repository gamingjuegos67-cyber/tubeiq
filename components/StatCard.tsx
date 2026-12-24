import Icon, { type IconName } from "@/components/Icon";

interface Props {
  label: string;
  value: string;
  hint?: string;
  icon?: IconName;
}

export default function StatCard({ label, value, hint, icon }: Props) {
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between">
        <span className="text-sm text-ink-400">{label}</span>
        {icon && <Icon name={icon} className="text-lg text-ink-600" />}
      </div>
      <div className="mt-3 text-3xl font-semibold tabular-nums tracking-tight text-white">{value}</div>
      {hint && <div className="mt-1 text-xs text-ink-500">{hint}</div>}
    </div>
  );
}
