"use client";

import { use, useState, type ReactNode } from "react";
import CopyButton from "@/components/CopyButton";
import PlanButtons from "@/components/PlanButtons";
import ThumbnailMaker from "@/components/ThumbnailMaker";
import { formatX } from "@/lib/format";
import type { Beat, PackHook, PackIdea, PackTitle, QueryCheck, ShortCut, ThumbConcept } from "@/lib/pack";

// "Crear vídeo": das una idea (o pides que te sugiera ideas que valga la
// pena grabar) y devuelve el pack completo: títulos con miniatura,
// ganchos puntuados, guion por bloques, capítulos, Shorts y SEO.

type Format = "largo" | "short";

interface PackagingRes {
  titles: PackTitle[];
  thumbnails: ThumbConcept[];
  hooks: PackHook[];
  queries: string[];
  searches: string[];
}
interface ScriptRes {
  beats: Beat[];
  runtime: number;
  wordCount: number;
  targetSeconds?: number;
  chapters: { start: number; title: string }[];
  shorts: ShortCut[];
}
interface SeoRes {
  aboveFold: string;
  body: string;
  tags: string[];
  hashtags: string[];
  pinnedComment: string;
  queryTest: QueryCheck[];
}

const VOICE_KEY = "tubeiq:voice";

async function post<T>(body: Record<string, unknown>): Promise<T> {
  const res = await fetch("/api/pack", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error ?? "La IA no respondió");
  return json;
}

const mmss = (s: number) =>
  `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.round(s % 60)).padStart(2, "0")}`;

function fullDescription(seo: SeoRes, chapters: { start: number; title: string }[]) {
  const ch = chapters.length ? `\n\nCapítulos:\n${chapters.map((c) => `${mmss(c.start)} ${c.title}`).join("\n")}` : "";
  return `${seo.aboveFold}\n\n${seo.body}${ch}\n\n${seo.hashtags.join(" ")}`.trim();
}

export default function PackPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = use(searchParams);
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

  const [mode, setMode] = useState<"idea" | "suggest">(first(sp.idea) ? "idea" : "suggest");
  const [topic, setTopic] = useState("");
  const [ideas, setIdeas] = useState<PackIdea[] | null>(null);

  const [idea, setIdea] = useState(first(sp.idea));
  const [format, setFormat] = useState<Format>(first(sp.format) === "short" ? "short" : "largo");
  const [keyword, setKeyword] = useState(first(sp.keyword));
  const [minutes, setMinutes] = useState(8);
  const [notes, setNotes] = useState("");
  const [links, setLinks] = useState("");
  const [voice, setVoice] = useState<string | null>(null);

  const [pack, setPack] = useState<PackagingRes | null>(null);
  const [titleIdx, setTitleIdx] = useState(0);
  const [hookIdx, setHookIdx] = useState(0);
  const [scriptRes, setScriptRes] = useState<ScriptRes | null>(null);
  const [seoRes, setSeoRes] = useState<SeoRes | null>(null);
  const [busy, setBusy] = useState<"" | "suggest" | "packaging" | "rest" | "script">("");
  const [error, setError] = useState("");

  const voiceText = () => voice ?? (typeof window !== "undefined" ? localStorage.getItem(VOICE_KEY) ?? "" : "");
  const common = () => ({ idea, format, keyword, notes, voice: voiceText() });

  async function runSuggest() {
    setBusy("suggest");
    setError("");
    try {
      const res = await post<{ ideas: PackIdea[] }>({ stage: "suggest", topic, voice: voiceText() });
      setIdeas(res.ideas);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  async function runScriptAndSeo(p: PackagingRes, tIdx: number, hIdx: number, withSeo: boolean) {
    const title = p.titles[tIdx]?.title ?? idea;
    const hook = p.hooks[hIdx]?.hook ?? "";
    const scriptP = post<ScriptRes>({ stage: "script", ...common(), title, hook, minutes }).then((r) => {
      setScriptRes(r);
      return r;
    });
    const seoP = withSeo
      ? post<SeoRes>({ stage: "seo", ...common(), title, queries: p.queries, chapters: [], links }).then(setSeoRes)
      : Promise.resolve();
    await Promise.all([scriptP, seoP]);
  }

  async function runPack(override?: { idea: string; format: Format; keyword: string }) {
    const base = override ?? { idea, format, keyword };
    if (!base.idea.trim()) {
      setError("Escribe la idea del vídeo");
      return;
    }
    if (override) {
      setIdea(override.idea);
      setFormat(override.format);
      setKeyword(override.keyword);
      setMode("idea");
    }
    setError("");
    setPack(null);
    setScriptRes(null);
    setSeoRes(null);
    setBusy("packaging");
    try {
      const p = await post<PackagingRes>({ stage: "packaging", ...common(), ...base });
      setPack(p);
      setTitleIdx(0);
      setHookIdx(0);
      setBusy("rest");
      await runScriptAndSeo(p, 0, 0, true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  async function regenerate() {
    if (!pack) return;
    setBusy("script");
    setError("");
    try {
      await runScriptAndSeo(pack, titleIdx, hookIdx, true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  const title = pack?.titles[titleIdx];
  const hook = pack?.hooks[hookIdx];
  const markdown =
    pack && title && hook ? buildMarkdown({ idea, format, title, hook, pack, scriptRes, seoRes }) : "";

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-white">Crear vídeo</h1>
        <p className="mt-1 text-sm text-slate-400">
          Dale una idea o pide que te sugiera las que valga la pena grabar. Te entrega el pack
          completo: título y miniatura revisados juntos, ganchos puntuados, guion por bloques,
          capítulos, Shorts y SEO. Todo basado en los datos de tu canal.
        </p>
      </header>

      <div className="flex gap-2">
        {(
          [
            ["suggest", "Sugiéreme ideas", "Que valgan la pena grabar"],
            ["idea", "Tengo una idea", "Te hago el pack"],
          ] as const
        ).map(([id, label, hint]) => (
          <button
            key={id}
            onClick={() => setMode(id)}
            className={`rounded-lg px-4 py-2 text-left text-sm ${
              mode === id ? "bg-violet-600 text-white" : "bg-slate-900 text-slate-400 hover:text-slate-200"
            }`}
          >
            <span className="block font-medium">{label}</span>
            <span className="block text-xs opacity-70">{hint}</span>
          </button>
        ))}
      </div>

      {mode === "suggest" && (
        <Card>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runSuggest();
            }}
            className="flex flex-col gap-3 sm:flex-row"
          >
            <input
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Tema (opcional). Vacío = ideas a partir de tu canal"
              className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500"
            />
            <button
              disabled={busy !== ""}
              className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-500 disabled:opacity-50"
            >
              {busy === "suggest" ? "Buscando ideas… (hasta 1 min)" : "Sugerir ideas"}
            </button>
          </form>
          <p className="mt-2 text-xs text-slate-500">
            Cada idea se valida con el autocompletado de YouTube (¿la busca la gente?), tus patrones
            de título y, si das un tema, los vídeos del nicho que están superando a su canal.
          </p>

          {ideas && (
            <div className="mt-5 space-y-3">
              {ideas.map((i) => (
                <IdeaCard key={i.title} idea={i} disabled={busy !== ""} onPack={() => runPack({ idea: i.title + " — " + i.angle, format: i.format, keyword: i.keyword })} />
              ))}
            </div>
          )}
        </Card>
      )}

      {mode === "idea" && (
        <Card>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runPack();
            }}
            className="space-y-3"
          >
            <textarea
              value={idea}
              onChange={(e) => setIdea(e.target.value)}
              rows={2}
              placeholder="La idea del vídeo, como la contarías a un amigo"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500"
            />
            <div className="grid gap-3 sm:grid-cols-3">
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as Format)}
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              >
                <option value="largo">Vídeo largo</option>
                <option value="short">Short</option>
              </select>
              <input
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="Búsqueda principal (opcional)"
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500"
              />
              {format === "largo" && (
                <label className="flex items-center gap-2 text-sm text-slate-400">
                  Duración
                  <input
                    type="number"
                    min={3}
                    max={30}
                    value={minutes}
                    onChange={(e) => setMinutes(Number(e.target.value) || 8)}
                    className="w-16 rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-sm text-white"
                  />
                  min
                </label>
              )}
            </div>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              placeholder="Notas: lo que vas a enseñar, tus datos reales, ejemplos (opcional)"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500"
            />
            <input
              value={links}
              onChange={(e) => setLinks(e.target.value)}
              placeholder="Enlaces para la descripción (opcional)"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500"
            />
            <button
              disabled={busy !== ""}
              className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-500 disabled:opacity-50"
            >
              Crear pack completo
            </button>
          </form>
        </Card>
      )}

      <details
        className="rounded-xl border border-slate-800 bg-slate-900/40 px-6 py-4"
        onToggle={(e) => {
          if ((e.target as HTMLDetailsElement).open && voice === null) {
            setVoice(localStorage.getItem(VOICE_KEY) ?? "");
          }
        }}
      >
        <summary className="cursor-pointer text-sm font-medium text-slate-300">
          Tu voz (opcional): cómo hablas, para que el guion suene a ti
        </summary>
        <textarea
          value={voice ?? ""}
          onChange={(e) => {
            setVoice(e.target.value);
            localStorage.setItem(VOICE_KEY, e.target.value);
          }}
          rows={5}
          placeholder={"Ej.: Tuteo, frases cortas, digo «vale» y «mira». Nunca digo «hola a todos» ni «no olvides suscribirte». Pego 2-3 párrafos de un guion mío que funcionó."}
          className="mt-3 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500"
        />
        <p className="mt-1 text-xs text-slate-500">Se guarda solo en este navegador.</p>
      </details>

      {error && <p className="rounded-lg bg-rose-500/10 px-4 py-3 text-sm text-rose-300">{error}</p>}

      {busy === "packaging" && <Progress text="Paso 1 de 2: títulos, miniaturas y ganchos… (hasta 1 min)" />}

      {pack && (
        <>
          <Card>
            <SectionTitle n={1} title="Título + miniatura" hint="Se revisan juntos: la miniatura dice lo que el título no dice. Elige uno." />
            <div className="space-y-2">
              {pack.titles.map((t, i) => (
                <label
                  key={t.title}
                  className={`flex cursor-pointer gap-3 rounded-lg border p-3 ${
                    i === titleIdx ? "border-violet-500 bg-violet-500/10" : "border-slate-800 hover:border-slate-700"
                  }`}
                >
                  <input type="radio" checked={i === titleIdx} onChange={() => setTitleIdx(i)} className="mt-1" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-medium text-white">{t.title}</p>
                      <span className={`shrink-0 text-sm font-bold ${t.score >= 80 ? "text-emerald-400" : t.score >= 60 ? "text-amber-400" : "text-rose-400"}`}>
                        {t.score}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-slate-300">
                      Miniatura: <span className="rounded bg-amber-400/15 px-1.5 py-0.5 font-bold uppercase text-amber-200">{t.thumb}</span>
                      <span className="ml-3 text-xs text-slate-500">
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
                    <p className="mt-1 text-xs text-slate-500">{t.why}</p>
                  </div>
                  <CopyButton text={t.title} />
                </label>
              ))}
            </div>
            <h3 className="mt-6 text-sm font-semibold text-slate-300">Conceptos de miniatura</h3>
            <div className="mt-2 grid gap-3 md:grid-cols-3">
              {pack.thumbnails.map((c) => (
                <div key={c.text + c.framing} className="rounded-lg border border-slate-800 p-3 text-sm">
                  <p className="text-lg font-black uppercase text-amber-200">{c.text}</p>
                  <p className="mt-2 text-slate-300"><b className="text-slate-400">Cara:</b> {c.expression}</p>
                  <p className="text-slate-300"><b className="text-slate-400">Encuadre:</b> {c.framing}</p>
                  <p className="text-slate-300"><b className="text-slate-400">Fondo:</b> {c.background}</p>
                  <p className="mt-2 text-xs text-slate-500">{c.why}</p>
                </div>
              ))}
            </div>
            {title && (
              <>
                <h3 className="mt-6 text-sm font-semibold text-slate-300">Tu miniatura</h3>
                <p className="mb-2 text-xs text-slate-500">Con el texto del título elegido. Sube tu foto y descárgala.</p>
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
                    i === hookIdx ? "border-violet-500 bg-violet-500/10" : "border-slate-800 hover:border-slate-700"
                  } ${h.keep ? "" : "opacity-70"}`}
                >
                  <input type="radio" checked={i === hookIdx} onChange={() => setHookIdx(i)} className="mt-1" />
                  <div className="min-w-0 flex-1">
                    <p className="text-white">«{h.hook}»</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                      <span className={`rounded px-2 py-0.5 font-bold ${h.band === "FUERTE" ? "bg-emerald-500/15 text-emerald-300" : h.band === "VALE" ? "bg-amber-500/15 text-amber-300" : "bg-rose-500/15 text-rose-300"}`}>
                        {h.verdict} · {h.band}
                      </span>
                      <span className="text-slate-400">{h.formula}</span>
                      {h.keep && <span className="text-violet-300">★ de los 2 mejores</span>}
                    </div>
                    <p className="mt-1 text-xs text-slate-500">Para subirlo: {h.fix}</p>
                  </div>
                  <CopyButton text={h.hook} />
                </label>
              ))}
            </div>
            <button
              onClick={regenerate}
              disabled={busy !== ""}
              className="mt-4 rounded-lg border border-violet-500 px-4 py-2 text-sm text-violet-200 hover:bg-violet-500/10 disabled:opacity-50"
            >
              {busy === "script" ? "Reescribiendo…" : "Reescribir guion y SEO con este título y gancho"}
            </button>
          </Card>

          {(busy === "rest" || busy === "script") && <Progress text="Paso 2 de 2: guion, capítulos, Shorts y SEO… (hasta 1 min)" />}

          {scriptRes && (
            <Card>
              <SectionTitle
                n={3}
                title="Guion"
                hint={`${scriptRes.wordCount} palabras · unos ${mmss(scriptRes.runtime)}${scriptRes.targetSeconds ? ` de los ${mmss(scriptRes.targetSeconds)} que pediste` : ""} a 150 palabras por minuto. Lo que va entre [DATO: …] lo pones tú: la IA no inventa cifras.`}
              />
              <div className="space-y-3">
                {scriptRes.beats.map((b, i) => (
                  <div key={i} className="grid gap-3 rounded-lg border border-slate-800 p-3 md:grid-cols-[90px_1fr_220px]">
                    <div className="text-xs">
                      <p className="font-mono text-slate-400">{mmss(b.start)}</p>
                      <p className="mt-1 font-semibold uppercase text-violet-300">{b.section}</p>
                    </div>
                    <div>
                      <p className="text-sm font-medium text-slate-200">{b.label}</p>
                      <p className="mt-1 whitespace-pre-line text-sm text-slate-300">{b.say}</p>
                    </div>
                    <p className="text-xs text-slate-400">
                      <span className="font-semibold text-slate-500">[EN PANTALLA]</span> {b.onScreen}
                    </p>
                  </div>
                ))}
              </div>
              <div className="mt-2 flex justify-end">
                <CopyButton label="Copiar guion" text={scriptRes.beats.map((b) => `[${mmss(b.start)}] ${b.label}\n${b.say}\n[EN PANTALLA] ${b.onScreen}`).join("\n\n")} />
              </div>

              {scriptRes.chapters.length > 0 && (
                <>
                  <h3 className="mt-6 text-sm font-semibold text-slate-300">Capítulos</h3>
                  <pre className="mt-2 rounded-lg bg-slate-950 p-3 text-sm text-slate-300">
                    {scriptRes.chapters.map((c) => `${mmss(c.start)} ${c.title}`).join("\n")}
                  </pre>
                  <p className="mt-1 text-xs text-slate-500">Tiempos estimados: ajústalos tras editar.</p>
                </>
              )}

              {scriptRes.shorts.length > 0 && (
                <>
                  <h3 className="mt-6 text-sm font-semibold text-slate-300">3 Shorts que salen de este vídeo</h3>
                  <div className="mt-2 grid gap-3 md:grid-cols-3">
                    {scriptRes.shorts.map((s) => (
                      <div key={s.title} className="rounded-lg border border-slate-800 p-3 text-sm">
                        <p className="font-medium text-white">{s.title}</p>
                        <p className="mt-2 text-slate-300">«{s.firstLine}»</p>
                        <p className="mt-2 text-xs text-slate-500">De: {s.fromBeat} · {s.why}</p>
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
                <h3 className="text-sm font-semibold text-slate-300">Descripción</h3>
                <CopyButton text={fullDescription(seoRes, scriptRes?.chapters ?? [])} />
              </div>
              <pre className="mt-2 whitespace-pre-wrap rounded-lg bg-slate-950 p-3 text-sm text-slate-300">
                {fullDescription(seoRes, scriptRes?.chapters ?? [])}
              </pre>

              <div className="mt-4 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-300">Etiquetas ({seoRes.tags.length})</h3>
                <CopyButton text={seoRes.tags.join(", ")} />
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {seoRes.tags.map((t) => (
                  <span key={t} className="rounded bg-slate-800 px-2 py-0.5 text-xs text-slate-300">{t}</span>
                ))}
              </div>

              <div className="mt-4 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-300">Comentario fijado</h3>
                <CopyButton text={seoRes.pinnedComment} />
              </div>
              <p className="mt-1 text-sm text-slate-300">{seoRes.pinnedComment}</p>

              <h3 className="mt-4 text-sm font-semibold text-slate-300">Prueba de búsquedas</h3>
              <p className="text-xs text-slate-500">Cada búsqueda que quieres ganar debería estar en el título y en las 2 primeras líneas.</p>
              <table className="mt-2 w-full text-sm">
                <tbody>
                  {seoRes.queryTest.map((q) => (
                    <tr key={q.query} className="border-t border-slate-800">
                      <td className="py-1.5 text-slate-300">{q.query}</td>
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
                      keyword: keyword || undefined,
                      notes: markdown,
                      status: "guion",
                      source: { type: "pack", label: "Pack completo creado en TubeIQ" },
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
                  className="rounded px-2 py-1 text-xs text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                >
                  Descargar .md
                </button>
              </div>
            </Card>
          )}
        </>
      )}

      <p className="text-xs text-slate-600">
        La IA puede equivocarse: revisa el pack antes de grabar. Método de título, gancho y guion
        adaptado de youtube-agent-skill (licencia MIT).
      </p>
    </div>
  );
}

function IdeaCard({ idea: i, onPack, disabled }: { idea: PackIdea; onPack: () => void; disabled: boolean }) {
  const badge =
    i.verdict === "GRÁBALO"
      ? "bg-emerald-500/15 text-emerald-300"
      : i.verdict === "CON CAMBIOS"
        ? "bg-amber-500/15 text-amber-300"
        : "bg-rose-500/15 text-rose-300";
  return (
    <div className="rounded-lg border border-slate-800 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded px-2 py-0.5 text-xs font-bold ${badge}`}>{i.verdict} · {i.score}</span>
            <span className="text-xs text-slate-500">{i.format === "short" ? "Short" : "Vídeo largo"} · esfuerzo {i.effort}</span>
          </div>
          <p className="mt-2 font-medium text-white">{i.title}</p>
          <p className="mt-1 text-sm text-slate-300">{i.angle}</p>
          <p className="mt-1 text-xs text-slate-500">Prueba: {i.evidence}</p>
          <p className="mt-2 text-xs text-slate-400">
            Búsqueda «{i.keyword}» · demanda {i.demand}/100 · IA {i.worth}/100 · encaje {formatX(i.fit)}
          </p>
          {i.searches.length > 0 && (
            <p className="mt-1 text-xs text-slate-500">La gente busca: {i.searches.join(" · ")}</p>
          )}
          <div className="mt-2">
            <PlanButtons
              compact
              payload={{
                item: {
                  title: i.title,
                  idea: `${i.angle}\nPrueba: ${i.evidence}`,
                  format: i.format,
                  keyword: i.keyword,
                  source: { type: "idea", label: `Idea sugerida (nota ${i.score})` },
                },
              }}
            />
          </div>
        </div>
        <button
          onClick={onPack}
          disabled={disabled}
          className="shrink-0 rounded-lg bg-violet-600 px-3 py-2 text-sm font-medium text-white hover:bg-violet-500 disabled:opacity-50"
        >
          Crear pack →
        </button>
      </div>
    </div>
  );
}

function Card({ children }: { children: ReactNode }) {
  return <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-6">{children}</section>;
}

function SectionTitle({ n, title, hint }: { n: number; title: string; hint: string }) {
  return (
    <div className="mb-4">
      <h2 className="text-lg font-semibold text-white">
        <span className="mr-2 text-violet-400">{n}.</span>
        {title}
      </h2>
      <p className="text-xs text-slate-500">{hint}</p>
    </div>
  );
}

function Progress({ text }: { text: string }) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-slate-800 bg-slate-900/60 px-4 py-3 text-sm text-slate-300">
      <span className="h-3 w-3 animate-pulse rounded-full bg-violet-500" />
      {text}
    </div>
  );
}

function buildMarkdown(p: {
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
