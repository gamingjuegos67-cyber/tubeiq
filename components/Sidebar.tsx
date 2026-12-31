"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import Icon, { type IconName } from "@/components/Icon";
import ModelSwitch from "@/components/ModelSwitch";

const NAV: { title?: string; items: { href: string; label: string; icon: IconName }[] }[] = [
  {
    items: [
      { href: "/", label: "Dashboard", icon: "home" },
      { href: "/assistant", label: "Asistente IA", icon: "spark" },
    ],
  },
  {
    title: "Tu canal",
    items: [
      { href: "/channel", label: "Análisis", icon: "chart" },
      { href: "/review", label: "Revisión 48-72 h", icon: "pulse" },
      { href: "/comments", label: "Comentarios", icon: "chat" },
    ],
  },
  {
    title: "Ideas",
    items: [
      { href: "/research", label: "Investigar", icon: "bulb" },
      { href: "/keywords", label: "Keywords", icon: "search" },
      { href: "/competitors", label: "Competidores", icon: "target" },
    ],
  },
  {
    title: "Crear",
    items: [
      { href: "/pack", label: "Crear vídeo", icon: "video" },
      { href: "/course", label: "Crear curso", icon: "course" },
      { href: "/optimizer", label: "Optimizador", icon: "sliders" },
    ],
  },
  {
    title: "Planificar",
    items: [
      { href: "/calendar", label: "Calendario", icon: "calendar" },
      { href: "/scheduled", label: "Programadas", icon: "clock" },
    ],
  },
];

function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5">
      <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-600 text-white">
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden>
          <path d="M7 4.800v14.400a1 1 0 0 0 1.500.860l12-7.200a1 1 0 0 0 0-1.720l-12-7.200A1 1 0 0 0 7 4.800Z" />
        </svg>
      </span>
      <span className="text-lg font-semibold tracking-tight text-white">TubeIQ</span>
    </Link>
  );
}

export default function Sidebar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  if (pathname === "/login") return null;

  return (
    <>
      {/* Barra superior en móvil y tablet */}
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-ink-800 bg-ink-950/90 px-4 py-3 backdrop-blur lg:hidden">
        <Logo />
        <button
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-controls="menu"
          aria-label={open ? "Cerrar menú" : "Abrir menú"}
          className="grid h-10 w-10 place-items-center rounded-lg text-xl text-ink-200 hover:bg-ink-800"
        >
          <Icon name={open ? "close" : "menu"} />
        </button>
      </div>

      <aside
        id="menu"
        className={`${
          open ? "fixed inset-x-0 bottom-0 top-[65px] z-30 flex" : "hidden"
        } flex-col overflow-y-auto bg-ink-950 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-60 lg:shrink-0`}
      >
        <div className="hidden px-5 pb-5 pt-6 lg:block">
          <Logo />
        </div>
        <nav aria-label="Principal" className="flex flex-col gap-5 px-3 py-4 lg:pt-0">
          {NAV.map((group, i) => (
            <div key={group.title ?? i}>
              {group.title && <p className="px-3 pb-1.5 text-xs text-ink-600">{group.title}</p>}
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const active = pathname === item.href;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={() => setOpen(false)}
                        aria-current={active ? "page" : undefined}
                        className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium lg:py-[7px] ${
                          active
                            ? "bg-ink-800 text-white"
                            : "text-ink-400 hover:bg-ink-900 hover:text-ink-100"
                        }`}
                      >
                        <Icon name={item.icon} className={`text-[15px] ${active ? "text-brand-400" : ""}`} />
                        {item.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
        <ModelSwitch />
      </aside>
    </>
  );
}
