"use client";

import type { ReactNode } from "react";
import CopyButton from "@/components/CopyButton";
import PlanButtons from "@/components/PlanButtons";
import ThumbnailMaker from "@/components/ThumbnailMaker";
import { formatX } from "@/lib/format";
import type { Beat, PackHook, PackTitle, QueryCheck, ShortCut, ThumbConcept } from "@/lib/pack";
import type { PlanItem } from "@/lib/planner";

// Pack completo de un vídeo en pantalla. Lo usan Crear vídeo y las
// lecciones de Crear curso.

type Format = "largo" | "short";

export interface PackagingRes {
  titles: PackTitle[];
  thumbnails: ThumbConcept[];
  hooks: PackHook[];
  queries: string[];
  searches: string[];
}
export interface ScriptRes {
  beats: Beat[];
  runtime: number;
  wordCount: number;
  targetSeconds?: number;
  chapters: { start: number; title: string }[];
  shorts: ShortCut[];
}
export interface SeoRes {
  aboveFold: string;
  body: string;
  tags: string[];
  hashtags: string[];
  pinnedComment: string;
  queryTest: QueryCheck[];
}

export const mmss = (s: number) =>
  `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.round(s % 60)).padStart(2, "0")}`;

function fullDescription(seo: SeoRes, chapters: { start: number; title: string }[]) {
  const ch = chapters.length ? `\n\nCapítulos:\n${chapters.map((c) => `${mmss(c.start)} ${c.title}`).join("\n")}` : "";
  return `${seo.aboveFold}\n\n${seo.body}${ch}\n\n${seo.hashtags.join(" ")}`.trim();
}

export default function PackResult({
  pack,
  idea,
  format,
  keyword,
  titleIdx,
  onTitle,
  hookIdx,
  onHook,
  scriptRes,
  seoRes,
  writing,
  disabled,
  onRewrite,
  source,
}: {
  pack: PackagingRes;
  idea: string;
  format: Format;
  keyword?: string;
  titleIdx: number;
  onTitle: (i: number) => void;
  hookIdx: number;
  onHook: (i: number) => void;
  scriptRes: ScriptRes | null;
  seoRes: SeoRes | null;
  /** escribiendo el guion y el SEO */
  writing: boolean;
  disabled: boolean;
  onRewrite: () => void;
  source: PlanItem["source"];
}) {
  const title = pack.titles[titleIdx];
  const hook = pack.hooks[hookIdx];
  const markdown = title && hook ? buildMarkdown({ idea, format, title, hook, pack, scriptRes, seoRes }) : "";

  return (
    <>
        <Card>
          <SectionTitle n={1} title="Título + miniatura" hint="Se revisan juntos: la miniatura dice lo que el título no dice. Elige uno." />
          <div className="space-y-2">
            {pack.titles.map((t, i) => (
              <label
                key={t.title}
                className={`flex cursor-pointer gap-3 rounded-lg border p-3 ${
                  i === titleIdx ? "border-brand-500 bg-brand-500/10" : "border-ink-800 hover:border-ink-700"
                }`}
              >
                <input type="radio" checked={i === titleIdx} onChange={() => onTitle(i)} className="mt-1" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-medium text-white">{t.title}</p>
                    <span className={`shrink-0 text-sm font-bold ${t.score >= 80 ? "text-emerald-400" : t.score >= 60 ? "text-amber-400" : "text-rose-400"}`}>
                      {t.score}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-ink-300">
                    Miniatura: <span className="rounded bg-amber-400/15 px-1.5 py-0.5 font-bold uppercase text-amber-200">{t.thumb}</span>
                    <span className="ml-3 text-xs text-ink-500">
                      {t.lint.chars} car. · encaje con tu canal {formatX(t.fit)}
                    </span>
                  </p>
                  {t.lint.issues.length > 0 && (
                    <ul className="mt-1 text-xs text-rose-300/90">
                      {t.lint.issues.map((x) => (
                        <li key={x.message}>✗ {x.message}</li>
                      ))}
                    </ul>
                  )}
                  <p className="mt-1 text-xs text-ink-500">{t.why}</p>
                </div>
                <CopyButton text={t.title} />
              </label>
            ))}
          </div>
          <h3 className="mt-6 text-sm font-semibold text-ink-300">Conceptos de miniatura</h3>
          <div className="mt-2 grid grid-cols-1 gap-3 md:grid-cols-3">
            {pack.thumbnails.map((c) => (
              <div key={c.text + c.framing} className="rounded-lg border border-ink-800 p-3 text-sm">
                <p className="text-lg font-black uppercase text-amber-200">{c.text}</p>
                <p className="mt-2 text-ink-300"><b className="text-ink-400">Cara:</b> {c.expression}</p>
                <p className="text-ink-300"><b className="text-ink-400">Encuadre:</b> {c.framing}</p>
                <p className="text-ink-300"><b className="text-ink-400">Fondo:</b> {c.background}</p>
                <p className="mt-2 text-xs text-ink-500">{c.why}</p>
              </div>
            ))}
          </div>
          {title && (
            <>
              <h3 className="mt-6 text-sm font-semibold text-ink-300">Tu miniatura</h3>
              <p className="mb-2 text-xs text-ink-500">Con el texto del título elegido. Sube tu foto y descárgala.</p>
              <ThumbnailMaker
                key={title.title}
                initialText={title.thumb}
                fileName={title.title.slice(0, 40).replace(/[^\p{L}\p{N}]+/gu, "-").toLowerCase()}
              />
            </>
          )}
        </Card>

        <Card>
          <SectionTitle n={2} title="Gancho (primeros 15 s)" hint="5 ganchos con fórmulas distintas, puntuados en concreción, te habla a ti, qué se juega, curiosidad y brevedad. Se quedan los 2 mejores." />
          <div className="space-y-2">
            {pack.hooks.map((h, i) => (
              <label
                key={h.hook}
                className={`flex cursor-pointer gap-3 rounded-lg border p-3 ${
                  i === hookIdx ? "border-brand-500 bg-brand-500/10" : "border-ink-800 hover:border-ink-700"
                } ${h.keep ? "" : "opacity-70"}`}
              >
                <input type="radio" checked={i === hookIdx} onChange={() => onHook(i)} className="mt-1" />
                <div className="min-w-0 flex-1">
                  <p className="text-white">«{h.hook}»</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                    <span className={`rounded px-2 py-0.5 font-bold ${h.band === "FUERTE" ? "bg-emerald-500/15 text-emerald-300" : h.band === "VALE" ? "bg-amber-500/15 text-amber-300" : "bg-rose-500/15 text-rose-300"}`}>
                      {h.verdict} · {h.band}
                    </span>
                    <span className="text-ink-400">{h.formula}</span>
                    {h.keep && <span className="text-brand-300">★ de los 2 mejores</span>}
                  </div>
                  <p className="mt-1 text-xs text-ink-500">Para subirlo: {h.fix}</p>
                </div>
                <CopyButton text={h.hook} />
              </label>
            ))}
          </div>
          <button
            onClick={onRewrite}
            disabled={disabled}
            className="mt-4 rounded-lg border border-brand-500 px-4 py-2 text-sm text-brand-200 hover:bg-brand-500/10 disabled:opacity-50"
          >
            {writing ? "Reescribiendo…" : "Reescribir guion y SEO con este título y gancho"}
          </button>
        </Card>

        {writing && <Progress text="Paso 2 de 2: guion, capítulos, Shorts y SEO… (hasta 1 min)" />}

        {scriptRes && (
          <Card>
            <SectionTitle
              n={3}
              title="Guion"
              hint={`${scriptRes.wordCount} palabras · unos ${mmss(scriptRes.runtime)}${scriptRes.targetSeconds ? ` de los ${mmss(scriptRes.targetSeconds)} que pediste` : ""} a 150 palabras por minuto. Lo que va entre [DATO: …] lo pones tú: la IA no inventa cifras.`}
            />
            <div className="space-y-3">
              {scriptRes.beats.map((b, i) => (
                <div key={i} className="grid gap-3 rounded-lg border border-ink-800 p-3 md:grid-cols-[90px_1fr_220px]">
                  <div className="text-xs">
                    <p className="font-mono text-ink-400">{mmss(b.start)}</p>
                    <p className="mt-1 font-semibold uppercase text-brand-300">{b.section}</p>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-ink-200">{b.label}</p>
                    <p className="mt-1 whitespace-pre-line text-sm text-ink-300">{b.say}</p>
                  </div>
                  <p className="text-xs text-ink-400">
                    <span className="font-semibold text-ink-500">[EN PANTALLA]</span> {b.onScreen}
                  </p>
                </div>
              ))}
            </div>
            <div className="mt-2 flex justify-end">
              <CopyButton label="Copiar guion" text={scriptRes.beats.map((b) => `[${mmss(b.start)}] ${b.label}\n${b.say}\n[EN PANTALLA] ${b.onScreen}`).join("\n\n")} />
            </div>

            {scriptRes.chapters.length > 0 && (
              <>
                <h3 className="mt-6 text-sm font-semibold text-ink-300">Capítulos</h3>
                <pre className="mt-2 rounded-lg bg-ink-950 p-3 text-sm text-ink-300">
                  {scriptRes.chapters.map((c) => `${mmss(c.start)} ${c.title}`).join("\n")}
                </pre>
                <p className="mt-1 text-xs text-ink-500">Tiempos estimados: ajústalos tras editar.</p>
              </>
            )}

            {scriptRes.shorts.length > 0 && (
              <>
                <h3 className="mt-6 text-sm font-semibold text-ink-300">3 Shorts que salen de este vídeo</h3>
                <div className="mt-2 grid grid-cols-1 gap-3 md:grid-cols-3">
                  {scriptRes.shorts.map((s) => (
                    <div key={s.title} className="rounded-lg border border-ink-800 p-3 text-sm">
                      <p className="font-medium text-white">{s.title}</p>
                      <p className="mt-2 text-ink-300">«{s.firstLine}»</p>
                      <p className="mt-2 text-xs text-ink-500">De: {s.fromBeat} · {s.why}</p>
                    </div>
                  ))}
                </div>
              </>
            )}
          </Card>
        )}

        {seoRes && (
          <Card>
            <SectionTitle n={4} title="SEO" hint="Las 2 primeras líneas son lo único que se ve sin desplegar." />
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-ink-300">Descripción</h3>
              <CopyButton text={fullDescription(seoRes, scriptRes?.chapters ?? [])} />
            </div>
            <pre className="mt-2 whitespace-pre-wrap rounded-lg bg-ink-950 p-3 text-sm text-ink-300">
              {fullDescription(seoRes, scriptRes?.chapters ?? [])}
            </pre>

            <div className="mt-4 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-ink-300">Etiquetas ({seoRes.tags.length})</h3>
              <CopyButton text={seoRes.tags.join(", ")} />
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {seoRes.tags.map((t) => (
                <span key={t} className="rounded bg-ink-800 px-2 py-0.5 text-xs text-ink-300">{t}</span>
              ))}
            </div>

            <div className="mt-4 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-ink-300">Comentario fijado</h3>
              <CopyButton text={seoRes.pinnedComment} />
            </div>
            <p className="mt-1 text-sm text-ink-300">{seoRes.pinnedComment}</p>

            <h3 className="mt-4 text-sm font-semibold text-ink-300">Prueba de búsquedas</h3>
            <p className="text-xs text-ink-500">Cada búsqueda que quieres ganar debería estar en el título y en las 2 primeras líneas.</p>
            <table className="mt-2 w-full text-sm">
              <tbody>
                {seoRes.queryTest.map((q) => (
                  <tr key={q.query} className="border-t border-ink-800">
                    <td className="py-1.5 text-ink-300">{q.query}</td>
                    <td className={q.inTitle ? "text-emerald-400" : "text-rose-400"}>{q.inTitle ? "✓" : "✗"} título</td>
                    <td className={q.inTop ? "text-emerald-400" : "text-rose-400"}>{q.inTop ? "✓" : "✗"} 2 primeras líneas</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}

        {scriptRes && seoRes && markdown && (
          <Card>
            <SectionTitle n={5} title="Pack listo" hint="Cópialo o descárgalo. ¿Lo grabas o cambias algo? Elige otro título o gancho arriba y reescribe." />
            <div className="mb-4">
              <PlanButtons
                payload={{
                  item: {
                    title: title!.title,
                    thumb: title!.thumb,
                    idea,
                    format,
                    keyword,
                    notes: markdown,
                    status: "guion",
                    source,
                  },
                }}
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <CopyButton label="Copiar pack completo" text={markdown} />
              <button
                onClick={() => {
                  const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
                  const a = document.createElement("a");
                  a.href = URL.createObjectURL(blob);
                  a.download = `pack-${title!.title.slice(0, 40).replace(/[^\p{L}\p{N}]+/gu, "-").toLowerCase()}.md`;
                  a.click();
                  URL.revokeObjectURL(a.href);
                }}
                className="rounded px-2 py-1 text-xs text-ink-400 hover:bg-ink-800 hover:text-ink-200"
              >
                Descargar .md
              </button>
            </div>
          </Card>
        )}
    </>
  );
}

export function Card({ children }: { children: ReactNode }) {
  return <section className="card p-6">{children}</section>;
}

function SectionTitle({ n, title, hint }: { n: number; title: string; hint: string }) {
  return (
    <div className="mb-4">
      <h2 className="text-lg font-semibold text-white">
        <span className="mr-2 text-brand-400">{n}.</span>
        {title}
      </h2>
      <p className="text-xs text-ink-500">{hint}</p>
    </div>
  );
}

export function Progress({ text }: { text: string }) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-ink-800 bg-ink-900/60 px-4 py-3 text-sm text-ink-300">
      <span className="h-3 w-3 animate-pulse rounded-full bg-brand-500" />
      {text}
    </div>
  );
}

export function buildMarkdown(p: {
  idea: string;
  format: Format;
  title: PackTitle;
  hook: PackHook;
  pack: PackagingRes;
  scriptRes: ScriptRes | null;
  seoRes: SeoRes | null;
}) {
  const { title, hook, pack, scriptRes, seoRes } = p;
  const lines = [
    `# ${title.title}`,
    "",
    `Idea: ${p.idea}`,
    `Formato: ${p.format === "short" ? "Short" : "vídeo largo"}`,
    "",
    "## Título y miniatura",
    `- Título: ${title.title} (${title.lint.chars} caracteres, nota ${title.score})`,
    `- Texto de miniatura: ${title.thumb}`,
    "",
    "Alternativas:",
    ...pack.titles.filter((t) => t !== title).slice(0, 4).map((t) => `- ${t.title} | miniatura: ${t.thumb}`),
    "",
    "Conceptos de miniatura:",
    ...pack.thumbnails.map((c) => `- «${c.text}» · cara: ${c.expression} · encuadre: ${c.framing} · fondo: ${c.background}`),
    "",
    "## Gancho",
    `> ${hook.hook}`,
    "",
    `(${hook.verdict} · ${hook.band} · ${hook.formula})`,
  ];
  if (scriptRes) {
    lines.push("", `## Guion (~${mmss(scriptRes.runtime)}, ${scriptRes.wordCount} palabras)`);
    for (const b of scriptRes.beats) {
      lines.push("", `### [${mmss(b.start)}] ${b.label}`, b.say, `[EN PANTALLA] ${b.onScreen}`);
    }
    if (scriptRes.shorts.length) {
      lines.push("", "## Shorts");
      for (const s of scriptRes.shorts) lines.push(`- ${s.title}: «${s.firstLine}» (de: ${s.fromBeat})`);
    }
  }
  if (seoRes) {
    lines.push(
      "",
      "## Descripción",
      fullDescription(seoRes, scriptRes?.chapters ?? []),
      "",
      "## Etiquetas",
      seoRes.tags.join(", "),
      "",
      "## Comentario fijado",
      seoRes.pinnedComment,
      "",
      "## Prueba de búsquedas",
      ...seoRes.queryTest.map((q) => `- ${q.query}: título ${q.inTitle ? "✓" : "✗"} · 2 primeras líneas ${q.inTop ? "✓" : "✗"}`)
    );
  }
  return lines.join("\n");
}
