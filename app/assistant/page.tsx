"use client";

import Icon from "@/components/Icon";
import { FormEvent, useState, type ReactNode } from "react";
import CopyButton from "@/components/CopyButton";
import { formatX } from "@/lib/format";
import type { CoachResult, DescriptionResult, TitleSuggestion, VideoIdea } from "@/lib/ai-tasks";

type Tab = "coach" | "ideas" | "titles" | "description";

const TABS: { id: Tab; label: string; hint: string }[] = [
  { id: "coach", label: "Coach", hint: "Qué hacer esta semana" },
  { id: "ideas", label: "Ideas de vídeo", hint: "Temas con datos" },
  { id: "titles", label: "Títulos", hint: "10 opciones puntuadas" },
  { id: "description", label: "Descripción", hint: "Texto, etiquetas y comentario" },
];

interface Meta {
  model?: string;
  hasAnalytics?: boolean;
  videoCount?: number;
}

async function askAi<T>(body: Record<string, unknown>): Promise<T & Meta> {
  const res = await fetch("/api/ai", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error ?? "La IA no respondió");
  return json;
}

export default function AssistantPage() {
  const [tab, setTab] = useState<Tab>("coach");
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header>
        <h1 className="text-4xl font-semibold tracking-[-0.035em] text-white">Asistente IA</h1>
        <p className="mt-1 text-sm text-ink-400">
          Sugerencias escritas por IA a partir de los datos reales de tu canal: tus
          vídeos atípicos, los patrones de título que te funcionan y las búsquedas que te traen
          vistas.
        </p>
      </header>

      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`rounded-lg px-4 py-2 text-left text-sm ${
              tab === t.id ? "bg-brand-600 text-white" : "bg-ink-900 text-ink-400 hover:text-ink-200"
            }`}
          >
            <span className="block font-medium">{t.label}</span>
            <span className="block text-xs opacity-70">{t.hint}</span>
          </button>
        ))}
      </div>

      {/* Se mantienen montadas para no perder lo generado al cambiar de pestaña */}
      <div hidden={tab !== "coach"}>
        <CoachTab />
      </div>
      <div hidden={tab !== "ideas"}>
        <IdeasTab />
      </div>
      <div hidden={tab !== "titles"}>
        <TitlesTab />
      </div>
      <div hidden={tab !== "description"}>
        <DescriptionTab />
      </div>

      <p className="text-xs text-ink-600">
        La IA puede equivocarse: revisa cada sugerencia antes de publicar. Con Gemini
        gratis, Google puede usar lo que se envía (títulos y estadísticas de tu canal) para mejorar
        sus productos. Con Claude se aplican los ajustes de privacidad de tu cuenta de Claude.
      </p>
    </div>
  );
}

function useAi<T>() {
  const [data, setData] = useState<(T & Meta) | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(body: Record<string, unknown>) {
    setLoading(true);
    setError(null);
    try {
      setData(await askAi<T>(body));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  return { data, loading, error, run };
}

function Panel({ children }: { children: ReactNode }) {
  return <section className="card p-6">{children}</section>;
}

function Status({ loading, error, meta }: { loading: boolean; error: string | null; meta?: Meta | null }) {
  if (loading)
    return (
      <p className="animate-pulse text-sm text-brand-300">
        Pensando con los datos de tu canal… (puede tardar hasta 30 s)
      </p>
    );
  if (error) return <p className="text-sm text-rose-400">{error}</p>;
  if (meta?.model)
    return (
      <p className="text-xs text-ink-600">
        Generado con {meta.model} a partir de {meta.videoCount} vídeos
        {meta.hasAnalytics ? " y tus datos de YouTube Analytics" : " (sin Analytics: conecta tu cuenta para más precisión)"}.
      </p>
    );
  return null;
}

const input =
  "w-full rounded-lg border border-ink-700 bg-ink-900 px-4 py-2.5 text-sm text-ink-200 placeholder:text-ink-600 focus:border-brand-500 focus:outline-none";
const primary =
  "rounded-lg bg-brand-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-brand-500 disabled:opacity-50";

// ── Coach ──────────────────────────────────────────────────────────────

const PRIORITY: Record<string, string> = {
  alta: "bg-rose-500/15 text-rose-300",
  media: "bg-amber-500/15 text-amber-300",
  baja: "bg-ink-700/50 text-ink-300",
};

function CoachTab() {
  const { data, loading, error, run } = useAi<CoachResult>();
  return (
    <Panel>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-400">
          Un diagnóstico de tu canal con las 5 acciones que más impacto tendrían ahora.
        </p>
        <button onClick={() => run({ task: "coach" })} disabled={loading} className={primary}>
          {data ? "Volver a analizar" : "Analizar mi canal"}
        </button>
      </div>
      <Status loading={loading} error={error} meta={data} />
      {data && !loading && (
        <div className="mt-4 space-y-6">
          <p className="text-base leading-relaxed text-ink-200">{data.summary}</p>
          <div>
            <h3 className="mb-2 text-sm font-semibold text-ink-300">Lo que ya haces bien</h3>
            <ul className="space-y-1.5">
              {data.strengths.map((s) => (
                <li key={s} className="text-sm text-ink-300">
                  <span className="text-emerald-400">✓</span> {s}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="mb-2 text-sm font-semibold text-ink-300">Qué hacer</h3>
            <ol className="space-y-3">
              {data.actions.map((a, i) => (
                <li key={i} className="rounded-lg bg-ink-950/60 p-4">
                  <div className="flex items-center gap-2">
                    <span className={`rounded px-2 py-0.5 text-xs font-medium ${PRIORITY[a.priority] ?? PRIORITY.baja}`}>
                      {a.priority}
                    </span>
                    <span className="font-medium text-white">{a.title}</span>
                  </div>
                  <p className="mt-2 text-sm text-ink-300">{a.detail}</p>
                  <p className="mt-1.5 text-xs text-ink-500"><Icon name="chart" /> {a.evidence}</p>
                </li>
              ))}
            </ol>
          </div>
          <div>
            <h3 className="mb-2 text-sm font-semibold text-ink-300">Próximos 3 vídeos</h3>
            <ul className="space-y-2">
              {data.nextVideos.map((v) => (
                <li key={v.title} className="flex items-start justify-between gap-3 rounded-lg bg-ink-950/60 p-3">
                  <div>
                    <p className="text-sm font-medium text-ink-200">{v.title}</p>
                    <p className="mt-0.5 text-xs text-ink-500">{v.why}</p>
                  </div>
                  <CopyButton text={v.title} />
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </Panel>
  );
}

// ── Ideas ──────────────────────────────────────────────────────────────

function IdeasTab() {
  const [topic, setTopic] = useState("");
  const { data, loading, error, run } = useAi<{ ideas: VideoIdea[] }>();
  function submit(e: FormEvent) {
    e.preventDefault();
    run({ task: "ideas", topic });
  }
  return (
    <Panel>
      <form onSubmit={submit} className="mb-4 flex gap-3">
        <input
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="Tema (opcional): claude code, samsung, ia gratis… Vacío = según tu canal"
          className={input}
        />
        <button type="submit" disabled={loading} className={primary}>
          Generar ideas
        </button>
      </form>
      <Status loading={loading} error={error} meta={data} />
      {data && !loading && (
        <ul className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          {data.ideas.map((idea) => (
            <li key={idea.title} className="flex flex-col rounded-lg bg-ink-950/60 p-4">
              <div className="flex items-start justify-between gap-2">
                <p className="font-medium text-white">{idea.title}</p>
                <CopyButton text={idea.title} />
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                <span className="rounded bg-brand-600/20 px-2 py-0.5 text-brand-300">
                  {idea.format === "short" ? "Short" : "Vídeo largo"}
                </span>
                <span className="rounded bg-ink-800 px-2 py-0.5 text-ink-300"><Icon name="search" /> {idea.keyword}</span>
              </div>
              <p className="mt-3 text-sm text-ink-300">
                <span className="text-ink-500">Gancho:</span> “{idea.hook}”
              </p>
              <p className="mt-2 text-xs text-ink-500">{idea.why}</p>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

// ── Títulos ────────────────────────────────────────────────────────────

function TitlesTab() {
  const [topic, setTopic] = useState("");
  const [current, setCurrent] = useState("");
  const [notes, setNotes] = useState("");
  const [format, setFormat] = useState<"largo" | "short">("largo");
  const { data, loading, error, run } = useAi<{ titles: TitleSuggestion[]; searches: string[] }>();

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!topic.trim()) return;
    run({ task: "titles", topic, current, notes, format });
  }

  return (
    <Panel>
      <form onSubmit={submit} className="mb-4 space-y-3">
        <div className="flex gap-3">
          <input
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="¿De qué trata el vídeo? Ej.: cómo usar claude code gratis"
            className={input}
          />
          <select
            value={format}
            onChange={(e) => setFormat(e.target.value as "largo" | "short")}
            className="rounded-lg border border-ink-700 bg-ink-900 px-3 text-sm text-ink-200"
          >
            <option value="largo">Vídeo largo</option>
            <option value="short">Short</option>
          </select>
        </div>
        <input
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
          placeholder="Título actual (opcional, para mejorarlo)"
          className={input}
        />
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={2}
          placeholder="Notas (opcional): qué enseñas, el resultado, a quién va dirigido…"
          className={input}
        />
        <button type="submit" disabled={loading || !topic.trim()} className={primary}>
          Generar títulos
        </button>
      </form>
      <Status loading={loading} error={error} meta={data} />
      {data && !loading && (
        <>
          {data.searches.length > 0 && (
            <p className="mt-3 text-xs text-ink-500">
              Cómo lo busca la gente: {data.searches.slice(0, 6).join(" · ")}
            </p>
          )}
          <ul className="mt-4 space-y-2">
            {data.titles.map((t) => (
              <li key={t.title} className="flex items-start gap-3 rounded-lg bg-ink-950/60 p-3">
                <span
                  title="Encaje con los rasgos de título que funcionan en tu canal"
                  className={`w-12 shrink-0 pt-0.5 text-sm font-bold ${
                    t.fit >= 1.2 ? "text-emerald-400" : t.fit >= 0.95 ? "text-ink-300" : "text-rose-400"
                  }`}
                >
                  {formatX(t.fit)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-ink-100">{t.title}</p>
                  <p className="mt-0.5 text-xs text-ink-500">
                    {t.why} · {t.length} caracteres
                  </p>
                </div>
                <CopyButton text={t.title} />
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-ink-600">
            La cifra de la izquierda multiplica el efecto de cada rasgo del título (mayúsculas,
            pregunta, número, longitud…) en tus vídeos largos. Por encima de 1× encaja con lo que
            te funciona.
          </p>
        </>
      )}
    </Panel>
  );
}

// ── Descripción ────────────────────────────────────────────────────────

function DescriptionTab() {
  const [title, setTitle] = useState("");
  const [keyword, setKeyword] = useState("");
  const [notes, setNotes] = useState("");
  const [links, setLinks] = useState("");
  const { data, loading, error, run } = useAi<DescriptionResult>();

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    run({ task: "description", title, keyword, notes, links });
  }

  return (
    <Panel>
      <form onSubmit={submit} className="mb-4 space-y-3">
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Título del vídeo" className={input} />
        <input
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          placeholder="Búsqueda principal (opcional)"
          className={input}
        />
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
          placeholder="De qué trata el vídeo, puntos clave… (cuanto más concretes, mejor)"
          className={input}
        />
        <input
          value={links}
          onChange={(e) => setLinks(e.target.value)}
          placeholder="Enlaces a incluir (opcional): tu web, afiliados…"
          className={input}
        />
        <button type="submit" disabled={loading || !title.trim()} className={primary}>
          Escribir descripción
        </button>
      </form>
      <Status loading={loading} error={error} meta={data} />
      {data && !loading && (
        <div className="mt-4 space-y-5">
          <Block title="Descripción" copy={data.description}>
            <pre className="whitespace-pre-wrap font-sans text-sm text-ink-200">{data.description}</pre>
          </Block>
          <Block title="Etiquetas" copy={data.tags.join(", ")}>
            <div className="flex flex-wrap gap-2">
              {data.tags.map((t) => (
                <span key={t} className="rounded-full bg-brand-600/15 px-3 py-1 text-xs text-brand-300">
                  {t}
                </span>
              ))}
            </div>
          </Block>
          <Block title="Hashtags" copy={data.hashtags.join(" ")}>
            <p className="text-sm text-sky-300">{data.hashtags.join(" ")}</p>
          </Block>
          <Block title="Comentario fijado" copy={data.pinnedComment}>
            <p className="text-sm text-ink-200">{data.pinnedComment}</p>
          </Block>
        </div>
      )}
    </Panel>
  );
}

function Block({ title, copy, children }: { title: string; copy: string; children: ReactNode }) {
  return (
    <div className="rounded-lg bg-ink-950/60 p-4">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-ink-300">{title}</h3>
        <CopyButton text={copy} />
      </div>
      {children}
    </div>
  );
}
