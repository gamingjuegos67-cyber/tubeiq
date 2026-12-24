"use client";

import { useState } from "react";

export default function CopyButton({
  text,
  label = "Copiar",
  className = "text-xs text-ink-400 hover:bg-ink-800 hover:text-ink-200",
}: {
  text: string;
  label?: string;
  className?: string;
}) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
      className={`shrink-0 rounded-lg px-2 py-1 ${className}`}
    >
      {done ? "¡Copiado!" : label}
    </button>
  );
}
