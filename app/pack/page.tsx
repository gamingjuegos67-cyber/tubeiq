"use client";

import { use, useState } from "react";
import PackResult, { Card, Progress, type PackagingRes, type ScriptRes, type SeoRes } from "@/components/PackResult";
import PlanButtons from "@/components/PlanButtons";
import { formatX } from "@/lib/format";
import type { PackIdea } from "@/lib/pack";

// "Crear vídeo": das una idea (o pides que te sugiera ideas que valga la
// pena grabar) y devuelve el pack completo: títulos con miniatura,
// ganchos puntuados, guion por bloques, capítulos, Shorts y SEO.

type Format = "largo" | "short";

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

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header>
        <h1 className="text-4xl font-semibold tracking-[-0.035em] text-white">Crear vídeo</h1>
        <p className="mt-1 text-sm text-ink-400">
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
              mode === id ? "bg-brand-600 text-white" : "bg-ink-900 text-ink-400 hover:text-ink-200"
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
              className="flex-1 rounded-lg border border-ink-700 bg-ink-950 px-3 py-2 text-sm text-white placeholder:text-ink-500"
            />
            <button
              disabled={busy !== ""}
              className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-500 disabled:opacity-50"
            >
              {busy === "suggest" ? "Buscando ideas… (hasta 1 min)" : "Sugerir ideas"}
            </button>
          </form>
          <p className="mt-2 text-xs text-ink-500">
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
              className="w-full rounded-lg border border-ink-700 bg-ink-950 px-3 py-2 text-sm text-white placeholder:text-ink-500"
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as Format)}
                className="rounded-lg border border-ink-700 bg-ink-950 px-3 py-2 text-sm text-white"
              >
                <option value="largo">Vídeo largo</option>
                <option value="short">Short</option>
              </select>
              <input
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="Búsqueda principal (opcional)"
                className="rounded-lg border border-ink-700 bg-ink-950 px-3 py-2 text-sm text-white placeholder:text-ink-500"
              />
              {format === "largo" && (
                <label className="flex items-center gap-2 text-sm text-ink-400">
                  Duración
                  <input
                    type="number"
                    min={3}
                    max={30}
                    value={minutes}
                    onChange={(e) => setMinutes(Number(e.target.value) || 8)}
                    className="w-16 rounded-lg border border-ink-700 bg-ink-950 px-2 py-2 text-sm text-white"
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
              className="w-full rounded-lg border border-ink-700 bg-ink-950 px-3 py-2 text-sm text-white placeholder:text-ink-500"
            />
            <input
              value={links}
              onChange={(e) => setLinks(e.target.value)}
              placeholder="Enlaces para la descripción (opcional)"
              className="w-full rounded-lg border border-ink-700 bg-ink-950 px-3 py-2 text-sm text-white placeholder:text-ink-500"
            />
            <button
              disabled={busy !== ""}
              className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-500 disabled:opacity-50"
            >
              Crear pack completo
            </button>
          </form>
        </Card>
      )}

      <details
        className="card px-6 py-4"
        onToggle={(e) => {
          if ((e.target as HTMLDetailsElement).open && voice === null) {
            setVoice(localStorage.getItem(VOICE_KEY) ?? "");
          }
        }}
      >
        <summary className="cursor-pointer text-sm font-medium text-ink-300">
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
          className="mt-3 w-full rounded-lg border border-ink-700 bg-ink-950 px-3 py-2 text-sm text-white placeholder:text-ink-500"
        />
        <p className="mt-1 text-xs text-ink-500">Se guarda solo en este navegador.</p>
      </details>

      {error && <p className="rounded-lg bg-rose-500/10 px-4 py-3 text-sm text-rose-300">{error}</p>}

      {busy === "packaging" && <Progress text="Paso 1 de 2: títulos, miniaturas y ganchos… (hasta 1 min)" />}

      {pack && (
        <PackResult
          pack={pack}
          idea={idea}
          format={format}
          keyword={keyword || undefined}
          titleIdx={titleIdx}
          onTitle={setTitleIdx}
          hookIdx={hookIdx}
          onHook={setHookIdx}
          scriptRes={scriptRes}
          seoRes={seoRes}
          writing={busy === "rest" || busy === "script"}
          disabled={busy !== ""}
          onRewrite={regenerate}
          source={{ type: "pack", label: "Pack completo creado en TubeIQ" }}
        />
      )}

      <p className="text-xs text-ink-600">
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
    <div className="rounded-lg border border-ink-800 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded px-2 py-0.5 text-xs font-bold ${badge}`}>{i.verdict} · {i.score}</span>
            <span className="text-xs text-ink-500">{i.format === "short" ? "Short" : "Vídeo largo"} · esfuerzo {i.effort}</span>
          </div>
          <p className="mt-2 font-medium text-white">{i.title}</p>
          <p className="mt-1 text-sm text-ink-300">{i.angle}</p>
          <p className="mt-1 text-xs text-ink-500">Prueba: {i.evidence}</p>
          <p className="mt-2 text-xs text-ink-400">
            Búsqueda «{i.keyword}» · demanda {i.demand}/100 · IA {i.worth}/100 · encaje {formatX(i.fit)}
          </p>
          {i.searches.length > 0 && (
            <p className="mt-1 text-xs text-ink-500">La gente busca: {i.searches.join(" · ")}</p>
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
          className="shrink-0 rounded-lg bg-brand-600 px-3 py-2 text-sm font-medium text-white hover:bg-brand-500 disabled:opacity-50"
        >
          Crear pack →
        </button>
      </div>
    </div>
  );
}
