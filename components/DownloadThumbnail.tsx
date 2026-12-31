"use client";

import { useState } from "react";
import Icon from "@/components/Icon";

/** Descarga la miniatura de un vídeo de YouTube en la mejor calidad disponible. */
export default function DownloadThumbnail({ id, title, className }: { id: string; title: string; className?: string }) {
  const [state, setState] = useState<"" | "busy" | "error">("");

  async function download() {
    setState("busy");
    try {
      const res = await fetch(`/api/thumbnail?id=${id}`);
      if (!res.ok) throw new Error();
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      const name = title.slice(0, 60).replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").toLowerCase();
      a.href = url;
      a.download = `miniatura-${name || id}.jpg`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setState("");
    } catch {
      setState("error");
    }
  }

  return (
    <button
      onClick={download}
      disabled={state === "busy"}
      className={className ?? "rounded-lg border border-ink-700 px-3 py-1.5 text-xs text-ink-300 hover:bg-ink-800 disabled:opacity-50"}
    >
      <Icon name="download" /> {state === "busy" ? "Descargando…" : state === "error" ? "No se pudo. Reintentar" : "Descargar miniatura"}
    </button>
  );
}
