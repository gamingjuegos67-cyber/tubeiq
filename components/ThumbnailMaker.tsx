"use client";

import { useEffect, useRef, useState } from "react";

// Boceto de miniatura 1280×720 descargable: tu foto + el texto de miniatura
// del pack. Todo se dibuja en el navegador; la foto no sale de tu equipo.

const BACKGROUNDS = [
  { id: "violeta", a: "#2e1065", b: "#7c3aed" },
  { id: "noche", a: "#020617", b: "#1e3a8a" },
  { id: "fuego", a: "#450a0a", b: "#ea580c" },
  { id: "verde", a: "#052e16", b: "#16a34a" },
  { id: "amarillo", a: "#713f12", b: "#facc15" },
];
const TEXT_COLORS = ["#facc15", "#ffffff", "#22d3ee", "#f43f5e"];

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const out: string[] = [];
  let line = "";
  for (const w of text.split(/\s+/)) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      out.push(line);
      line = w;
    } else line = test;
  }
  if (line) out.push(line);
  return out;
}

export default function ThumbnailMaker({ initialText, fileName }: { initialText: string; fileName: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [text, setText] = useState(initialText.toUpperCase());
  const [bg, setBg] = useState(BACKGROUNDS[0]);
  const [color, setColor] = useState(TEXT_COLORS[0]);
  const [photo, setPhoto] = useState<HTMLImageElement | null>(null);
  const [photoLeft, setPhotoLeft] = useState(false);

  useEffect(() => {
    const c = canvas.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    const W = 1280;
    const H = 720;
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, bg.a);
    g.addColorStop(1, bg.b);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // foto: ocupa ~45 % del ancho, recortada para llenar el alto
    const photoW = photo ? W * 0.45 : 0;
    if (photo) {
      const scale = Math.max(photoW / photo.width, H / photo.height);
      const sw = photoW / scale;
      const sh = H / scale;
      const sx = (photo.width - sw) / 2;
      const sy = (photo.height - sh) / 2;
      ctx.drawImage(photo, sx, sy, sw, sh, photoLeft ? 0 : W - photoW, 0, photoW, H);
    }

    // texto: grande, con contorno negro, en la zona libre
    const areaX = photo && photoLeft ? photoW : 0;
    const areaW = W - photoW;
    const pad = 60;
    let size = 170;
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    let lines: string[] = [];
    for (; size >= 60; size -= 10) {
      ctx.font = `900 ${size}px Impact, "Arial Black", sans-serif`;
      lines = wrap(ctx, text.trim() || " ", areaW - pad * 2);
      if (lines.length * size * 1.05 <= H - pad * 2 && lines.every((l) => ctx.measureText(l).width <= areaW - pad * 2)) break;
    }
    const cx = areaX + areaW / 2;
    const top = H / 2 - ((lines.length - 1) * size * 1.05) / 2;
    lines.forEach((l, i) => {
      const y = top + i * size * 1.05;
      ctx.lineJoin = "round";
      ctx.lineWidth = size * 0.14;
      ctx.strokeStyle = "#000";
      ctx.strokeText(l, cx, y);
      ctx.fillStyle = color;
      ctx.fillText(l, cx, y);
    });
  }, [text, bg, color, photo, photoLeft]);

  function onFile(f: File | undefined) {
    if (!f) return;
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.onload = () => setPhoto(img);
    img.src = url;
  }

  function download() {
    const c = canvas.current;
    if (!c) return;
    const a = document.createElement("a");
    a.href = c.toDataURL("image/png");
    a.download = `miniatura-${fileName}.png`;
    a.click();
  }

  return (
    <div className="grid gap-4 md:grid-cols-[1fr_260px]">
      <canvas ref={canvas} width={1280} height={720} className="w-full rounded-lg border border-slate-800" />
      <div className="space-y-3 text-sm">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Texto (máx. 3 palabras)"
          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
        />
        <label className="block cursor-pointer rounded-lg border border-dashed border-slate-600 px-3 py-2 text-center text-slate-300 hover:border-violet-500">
          {photo ? "Cambiar foto" : "📷 Sube tu foto (cara con expresión)"}
          <input type="file" accept="image/*" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
        </label>
        {photo && (
          <label className="flex items-center gap-2 text-slate-400">
            <input type="checkbox" checked={photoLeft} onChange={(e) => setPhotoLeft(e.target.checked)} /> Foto a la izquierda
          </label>
        )}
        <div>
          <p className="mb-1 text-xs text-slate-500">Fondo</p>
          <div className="flex gap-2">
            {BACKGROUNDS.map((b) => (
              <button
                key={b.id}
                onClick={() => setBg(b)}
                title={b.id}
                className={`h-7 w-7 rounded-full ${bg.id === b.id ? "ring-2 ring-white" : ""}`}
                style={{ background: `linear-gradient(135deg, ${b.a}, ${b.b})` }}
              />
            ))}
          </div>
        </div>
        <div>
          <p className="mb-1 text-xs text-slate-500">Color del texto</p>
          <div className="flex gap-2">
            {TEXT_COLORS.map((c) => (
              <button key={c} onClick={() => setColor(c)} className={`h-7 w-7 rounded-full border border-black ${color === c ? "ring-2 ring-white" : ""}`} style={{ background: c }} aria-label={c} />
            ))}
          </div>
        </div>
        <button onClick={download} className="w-full rounded-lg bg-violet-600 px-3 py-2 font-medium text-white hover:bg-violet-500">
          ⬇ Descargar miniatura (PNG 1280×720)
        </button>
        <p className="text-xs text-slate-500">Es un boceto con tu foto y tu texto: pulso final en tu editor si quieres.</p>
      </div>
    </div>
  );
}
