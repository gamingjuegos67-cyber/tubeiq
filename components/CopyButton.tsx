"use client";

import { useState } from "react";

/** El portapapeles moderno solo existe en https y localhost; desde el teléfono
 *  por la red local (http) se copia con el método clásico. */
function copy(text: string) {
  if (navigator.clipboard) {
    navigator.clipboard.writeText(text);
    return;
  }
  const area = document.createElement("textarea");
  area.value = text;
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.append(area);
  area.select();
  document.execCommand("copy");
  area.remove();
}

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
        copy(text);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
      className={`shrink-0 rounded-lg px-2 py-1 ${className}`}
    >
      {done ? "¡Copiado!" : label}
    </button>
  );
}
