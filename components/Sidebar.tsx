"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV = [
  { href: "/", label: "Dashboard", icon: "📊" },
  { href: "/channel", label: "Análisis", icon: "🧠" },
  { href: "/research", label: "Investigar", icon: "💡" },
  { href: "/pack", label: "Crear vídeo", icon: "🎬" },
  { href: "/course", label: "Crear curso", icon: "🎓" },
  { href: "/calendar", label: "Calendario", icon: "📅" },
  { href: "/scheduled", label: "Programadas", icon: "⏱️" },
  { href: "/keywords", label: "Keywords", icon: "🔍" },
  { href: "/optimizer", label: "Optimizador", icon: "🚀" },
  { href: "/review", label: "Revisión 48-72 h", icon: "🩺" },
  { href: "/assistant", label: "Asistente IA", icon: "✨" },
  { href: "/comments", label: "Comentarios", icon: "💬" },
  { href: "/competitors", label: "Competidores", icon: "🎯" },
];

export default function Sidebar() {
  const pathname = usePathname();
  return (
    <aside className="w-56 shrink-0 border-r border-slate-800 bg-slate-950 flex flex-col">
      <div className="px-5 py-6">
        <Link href="/" className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-violet-600 font-bold text-white">
            T
          </span>
          <span className="text-lg font-bold tracking-tight text-white">
            Tube<span className="text-violet-400">IQ</span>
          </span>
        </Link>
      </div>
      <nav className="flex flex-col gap-1 px-3">
        {NAV.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                active
                  ? "bg-violet-600/20 text-violet-300"
                  : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-200"
              }`}
            >
              <span aria-hidden>{item.icon}</span>
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto px-5 py-4 text-xs text-slate-600">
        Herramientas SEO para YouTube
      </div>
    </aside>
  );
}
