"use client";

import { useState } from "react";

export default function CopyButton({ text, label = "Copiar" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
      className="shrink-0 rounded px-2 py-1 text-xs text-ink-400 hover:bg-ink-800 hover:text-ink-200"
    >
      {done ? "¡Copiado!" : label}
    </button>
  );
}
