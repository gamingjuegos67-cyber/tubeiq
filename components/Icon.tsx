// Iconos de línea propios (24×24, mismo grosor en toda la app).

const PATHS = {
  home: ["M4 11.5 12 5l8 6.5", "M6 10v9h12v-9", "M10 19v-5h4v5"],
  chart: ["M4 19.5h16", "M7 16v-5", "M12 16V6", "M17 16v-8"],
  trend: ["M4 17l5.5-6 4 3.5L20 7", "M15 7h5v5"],
  drop: ["M4 7l5.5 6 4-3.5L20 17", "M15 17h5v-5"],
  target: ["M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16Z", "M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z"],
  pulse: ["M3 12.5h4l2.5-6.5 4.5 12 2.5-5.5H21"],
  bulb: ["M9 17h6", "M10 20h4", "M9 17c0-2.2-3-3.3-3-7a6 6 0 0 1 12 0c0 3.7-3 4.8-3 7"],
  search: ["M11 4.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13Z", "M16 16l4 4"],
  video: ["M4.5 6.5h15v11h-15z", "M10.5 9.7v4.6l4-2.3z"],
  course: ["M3 9.5 12 5l9 4.5-9 4.5z", "M7 11.7V16c1.4 1.3 3 2 5 2s3.6-.7 5-2v-4.3", "M21 9.5V15"],
  sliders: ["M4 8h8", "M16 8h4", "M14 5.8v4.4", "M4 16h4", "M12 16h8", "M10 13.8v4.4"],
  calendar: ["M4.5 6.5h15v13h-15z", "M4.5 10.5h15", "M8.5 4v4", "M15.5 4v4"],
  board: ["M4.5 5h4v14h-4z", "M10 5h4v9h-4z", "M15.5 5h4v11.5h-4z"],
  clock: ["M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16Z", "M12 8v4.3l3 1.7"],
  chat: ["M4.5 5.5h15v10.5H12l-4 3.5V16H4.5z", "M8.5 9.5h7", "M8.5 12.5h4.5"],
  spark: ["M12 4c.8 4.7 3.3 7.2 8 8-4.7.8-7.2 3.3-8 8-.8-4.7-3.3-7.2-8-8 4.7-.8 7.2-3.3 8-8Z"],
  users: ["M9 5.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z", "M3.5 18.5c.4-3 2.5-4.5 5.5-4.5s5.1 1.5 5.500 4.500", "M15.500 6a2.800 2.800 0 0 1 0 5.200", "M17 14.300c2 .500 3.200 1.900 3.500 4.200"],
  eye: ["M3 12c2.200-4 5.200-6 9-6s6.800 2 9 6c-2.200 4-5.200 6-9 6s-6.800-2-9-6Z", "M12 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5Z"],
  repeat: ["M5 11V9.500a2 2 0 0 1 2-2h11", "M15.500 4.500l3 3-3 3", "M19 13v1.500a2 2 0 0 1-2 2H6", "M8.500 19.500l-3-3 3-3"],
  pencil: ["M5 19l.8-3.700L16 5.100l2.900 2.900L8.700 18.200z", "M14 7.100l2.900 2.900"],
  key: ["M8 11.500a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z", "M11 12.700 19 4.700", "M15.500 8.200l2.700 2.700"],
  alert: ["M12 5l8 14H4z", "M12 10.500v3.500", "M12 16.500v.1"],
  check: ["M5 12.500l4.500 4.500L19 7.500"],
  close: ["M6.500 6.500l11 11", "M17.500 6.500l-11 11"],
  menu: ["M4 8h16", "M4 16h16"],
  link: ["M10 14l4-4", "M11 7.500l1.500-1.500a3.900 3.900 0 0 1 5.500 5.500L16.500 13", "M13 16.500 11.500 18A3.900 3.900 0 0 1 6 12.500L7.500 11"],
  download: ["M12 4.500v10", "M8 11l4 4 4-4", "M5 19h14"],
  flag: ["M6 20V5", "M6 5.500h12l-2.500 4 2.500 4H6"],
  play: ["M8 5.500v13l10.500-6.500z"],
} satisfies Record<string, string[]>;

export type IconName = keyof typeof PATHS;

export default function Icon({ name, className = "" }: { name: IconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={`inline-block h-[1.2em] w-[1.2em] shrink-0 align-[-0.22em] ${className}`}
    >
      {PATHS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
