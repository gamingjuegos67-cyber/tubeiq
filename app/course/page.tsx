"use client";

import Icon from "@/components/Icon";
import Link from "next/link";
import { use, useEffect, useState } from "react";
import CopyButton from "@/components/CopyButton";
import { whenLabel } from "@/components/PlanButtons";
import type { Course, CourseGoal, CourseLevel, Lesson } from "@/lib/course";

// Crear curso: pones el tema y te entrega un curso listo para YouTube, con
// la estructura de las academias profesionales: promesa, «Lo que
// aprenderás», para quién es, temario por módulos, práctica en cada módulo,
// proyecto final, cuestionario, descripción, tráiler y plan de publicación.

const VOICE_KEY = "tubeiq:voice";

const DURATIONS = [
  { v: 45, label: "Minicurso · ~45 min" },
  { v: 90, label: "Curso corto · ~1,5 h" },
  { v: 180, label: "Curso completo · ~3 h" },
  { v: 300, label: "Masterclass · ~5 h" },
];

const GOALS: { v: CourseGoal; label: string }[] = [
  { v: "gratis", label: "Curso gratis para crecer el canal" },
  { v: "iman", label: "Curso gratis que capta correos" },
  { v: "pago", label: "Minicurso que presenta un curso de pago" },
];

const KIND: Record<Lesson["kind"], string> = {
  concepto: "bg-sky-500/15 text-sky-300",
  demo: "bg-brand-500/15 text-brand-300",
  práctica: "bg-emerald-500/15 text-emerald-300",
  "caso real": "bg-amber-500/15 text-amber-300",
};

const hm = (min: number) => (min >= 60 ? `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}` : `${min} min`);

interface Saved {
  id: string;
  title: string;
  createdAt: string;
  lessonCount: number;
  totalMinutes: number;
}

const STEPS = [
  "Buscando lo que la gente busca sobre el tema…",
  "Diseñando el temario hacia atrás desde el resultado…",
  "Detallando cada lección: gancho, puntos y ejercicio…",
  "Escribiendo descripción, tráiler y cuestionario…",
];

export default function CoursePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = use(searchParams);
  const initialId = (Array.isArray(sp.id) ? sp.id[0] : sp.id) ?? "";

  const [topic, setTopic] = useState("");
  const [audience, setAudience] = useState("");
  const [level, setLevel] = useState<CourseLevel>("principiante");
  const [minutes, setMinutes] = useState(90);
  const [goal, setGoal] = useState<CourseGoal>("gratis");
  const [notes, setNotes] = useState("");

  const [course, setCourse] = useState<Course | null>(null);
  const [saved, setSaved] = useState<Saved[]>([]);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState("");
  const [planMsg, setPlanMsg] = useState("");

  useEffect(() => {
    fetch("/api/course")
      .then((r) => r.json())
      .then((j) => setSaved(j.courses ?? []))
      .catch(() => {});
    if (initialId) {
      fetch(`/api/course?id=${encodeURIComponent(initialId)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((c) => c && setCourse(c))
        .catch(() => {});
    }
  }, [initialId]);

  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => setStep((s) => Math.min(STEPS.length - 1, s + 1)), 12000);
    return () => clearInterval(t);
  }, [busy]);

  async function create() {
    if (!topic.trim()) return;
    setBusy(true);
    setStep(0);
    setError("");
    setPlanMsg("");
    try {
      const res = await fetch("/api/course", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create", topic, audience, level, minutes, goal, notes, voice: localStorage.getItem(VOICE_KEY) ?? "" }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error ?? "No se pudo crear el curso");
      setCourse(j);
      setSaved((s) => [{ id: j.id, title: j.title, createdAt: j.createdAt, lessonCount: j.lessonCount, totalMinutes: j.totalMinutes }, ...s]);
      window.history.replaceState(null, "", `/course?id=${j.id}`);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function open(id: string) {
    const res = await fetch(`/api/course?id=${encodeURIComponent(id)}`);
    if (!res.ok) return;
    setCourse(await res.json());
    setPlanMsg("");
    window.history.replaceState(null, "", `/course?id=${id}`);
  }

  async function remove(id: string) {
    if (!window.confirm("¿Borrar este curso guardado?")) return;
    await fetch(`/api/course?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    setSaved((s) => s.filter((x) => x.id !== id));
    if (course?.id === id) setCourse(null);
  }

  async function plan(lessons?: { module: number; lesson: number }[]) {
    if (!course) return;
    setPlanMsg("Programando…");
    const res = await fetch("/api/course", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "plan", id: course.id, lessons }),
    });
    const j = await res.json();
    if (!res.ok) return setPlanMsg(j.error ?? "No se pudo programar");
    setPlanMsg(
      j.added === 1
        ? `Programada para ${whenLabel(j.first)}.`
        : `${j.added} lecciones programadas en tus mejores horarios: de ${whenLabel(j.first)} a ${whenLabel(j.last)}.`
    );
  }

  async function pickTitle(title: string, subtitle: string) {
    if (!course) return;
    const res = await fetch("/api/course", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: course.id, title, subtitle }),
    });
    if (res.ok) {
      const old = { title: course.title, subtitle: course.subtitle };
      setCourse({ ...course, title, subtitle, altTitles: course.altTitles.map((t) => (t.title === title ? old : t)) });
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header>
        <h1 className="text-3xl font-semibold tracking-tight text-white">Crear curso</h1>
        <p className="mt-1 text-sm text-ink-400">
          Pon el tema y te entrega un curso listo para YouTube con estructura de academia profesional:
          promesa, lo que aprenderá el alumno, temario por módulos con práctica, proyecto final,
          cuestionario, descripción y tráiler. Cada lección funciona también como vídeo suelto.
        </p>
      </header>

      <section className="rounded-2xl border border-ink-800 bg-ink-900/60 p-5">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <input
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Tema del curso (ej.: vender en Hotmart como afiliado desde cero)"
            className="md:col-span-2 rounded-lg border border-ink-700 bg-ink-950 px-3 py-2.5 text-white"
          />
          <input
            value={audience}
            onChange={(e) => setAudience(e.target.value)}
            placeholder="Para quién es (opcional): ej. emprendedores sin experiencia"
            className="rounded-lg border border-ink-700 bg-ink-950 px-3 py-2 text-sm text-white"
          />
          <select value={level} onChange={(e) => setLevel(e.target.value as CourseLevel)} className="rounded-lg border border-ink-700 bg-ink-950 px-3 py-2 text-sm text-white">
            <option value="principiante">Nivel: principiante</option>
            <option value="intermedio">Nivel: intermedio</option>
            <option value="avanzado">Nivel: avanzado</option>
          </select>
          <select value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} className="rounded-lg border border-ink-700 bg-ink-950 px-3 py-2 text-sm text-white">
            {DURATIONS.map((d) => (
              <option key={d.v} value={d.v}>{d.label}</option>
            ))}
          </select>
          <select value={goal} onChange={(e) => setGoal(e.target.value as CourseGoal)} className="rounded-lg border border-ink-700 bg-ink-950 px-3 py-2 text-sm text-white">
            {GOALS.map((g) => (
              <option key={g.v} value={g.v}>{g.label}</option>
            ))}
          </select>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            placeholder="Notas (opcional): lo que sabes, tu método, herramientas que usas, resultados reales que puedes enseñar"
            className="md:col-span-2 rounded-lg border border-ink-700 bg-ink-950 px-3 py-2 text-sm text-white"
          />
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            onClick={create}
            disabled={busy || !topic.trim()}
            className="rounded-lg bg-brand-600 px-5 py-2.5 font-medium text-white hover:bg-brand-500 disabled:opacity-50"
          >
            {busy ? "Creando curso…" : <><Icon name="course" /> Crear curso</>}
          </button>
          {busy && <span className="text-sm text-ink-400">{STEPS[step]} (1-2 min)</span>}
        </div>
        {error && <p className="mt-3 text-sm text-rose-400">{error}</p>}

        {saved.length > 0 && (
          <div className="mt-5 border-t border-ink-800 pt-4">
            <p className="mb-2 text-xs font-medium text-ink-500">Mis cursos</p>
            <div className="flex flex-wrap gap-2">
              {saved.map((s) => (
                <span key={s.id} className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm ${course?.id === s.id ? "border-brand-500 text-brand-200" : "border-ink-700 text-ink-300"}`}>
                  <button onClick={() => open(s.id)} className="hover:text-white">
                    {s.title} <span className="text-xs text-ink-500">· {s.lessonCount} lecciones</span>
                  </button>
                  <button onClick={() => remove(s.id)} className="text-ink-600 hover:text-rose-400" aria-label="Borrar curso">✕</button>
                </span>
              ))}
            </div>
          </div>
        )}
      </section>

      {course && <CourseView course={course} plan={plan} planMsg={planMsg} pickTitle={pickTitle} />}
    </div>
  );
}

function CourseView({
  course: c,
  plan,
  planMsg,
  pickTitle,
}: {
  course: Course;
  plan: (lessons?: { module: number; lesson: number }[]) => void;
  planMsg: string;
  pickTitle: (title: string, subtitle: string) => void;
}) {
  const [openMod, setOpenMod] = useState<number | null>(0);
  const [showAnswers, setShowAnswers] = useState(false);
  const md = toMarkdown(c);
  // número de la primera lección de cada módulo (para «lección 7 del curso»)
  const offsets = c.modules.map((_, i) => c.modules.slice(0, i).reduce((k, m) => k + m.lessons.length, 0));

  return (
    <div className="space-y-6">
      {/* Cabecera del curso */}
      <section className="overflow-hidden rounded-2xl border border-ink-700 bg-ink-900 bg-[radial-gradient(90%_140%_at_100%_0%,rgb(79_131_255/0.18),transparent_60%)] p-6 md:p-8">
        <p className="text-xs font-medium text-brand-300">Curso · {c.level}</p>
        <h2 className="mt-2 text-3xl font-semibold leading-tight tracking-tight text-white md:text-4xl">{c.title}</h2>
        <p className="mt-3 max-w-3xl text-lg text-ink-300">{c.subtitle}</p>
        <div className="mt-5 flex flex-wrap gap-2 text-sm">
          {[
            `${c.lessonCount} lecciones`,
            `${c.modules.length} módulos`,
            `${hm(c.totalMinutes)}`,
            `${c.quiz.length ? "Cuestionario final" : "Sin cuestionario"}`,
            "Proyecto final",
          ].map((t) => (
            <span key={t} className="rounded-lg bg-white/5 px-3 py-1 text-ink-200 ring-1 ring-white/10">{t}</span>
          ))}
        </div>
        <div className="mt-6 flex flex-wrap gap-2">
          <button onClick={() => plan()} className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-500">
            <Icon name="calendar" /> Programar todas las lecciones
          </button>
          <CopyButton text={md} label="Copiar curso completo" />
          <button
            onClick={() => {
              const a = document.createElement("a");
              a.href = URL.createObjectURL(new Blob([md], { type: "text/markdown" }));
              a.download = `${c.title.replace(/[^\p{L}\p{N}]+/gu, "-").toLowerCase()}.md`;
              a.click();
            }}
            className="rounded-lg border border-ink-700 px-3 py-2 text-sm text-ink-300 hover:text-white"
          >
            <Icon name="download" /> Descargar (.md)
          </button>
        </div>
        {planMsg && (
          <p className="mt-3 text-sm text-emerald-300">
            {planMsg} {/^(Programada|\d+ lecciones)/.test(planMsg) && <Link href="/calendar" className="underline">Ver calendario</Link>}
          </p>
        )}
        {c.altTitles.length > 0 && (
          <div className="mt-5 border-t border-white/10 pt-4">
            <p className="text-xs text-ink-500">Otros títulos posibles:</p>
            <div className="mt-2 flex flex-col gap-1.5">
              {c.altTitles.map((t) => (
                <button key={t.title} onClick={() => pickTitle(t.title, t.subtitle)} className="text-left text-sm text-ink-400 hover:text-white">
                  ↺ <b className="text-ink-300">{t.title}</b> — {t.subtitle}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Lo que aprenderás */}
      <Card title="Lo que aprenderás" hint="Al terminar el curso podrás…">
        <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
          {c.outcomes.map((o) => (
            <li key={o} className="flex gap-2 text-sm text-ink-200">
              <span className="text-emerald-400">✓</span> {o}
            </li>
          ))}
        </ul>
      </Card>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Card title="Para quién es">
          <p className="text-sm text-ink-200">{c.whoFor}</p>
          <p className="mt-2 text-sm text-ink-500">No es para ti si: {c.notFor}</p>
          {c.prerequisites.length > 0 && (
            <>
              <p className="mt-3 text-xs font-medium text-ink-500">Antes de empezar</p>
              <ul className="mt-1 space-y-1 text-sm text-ink-300">
                {c.prerequisites.map((p) => <li key={p}>• {p}</li>)}
              </ul>
            </>
          )}
        </Card>
        <Card title="La transformación">
          <div className="space-y-3 text-sm">
            <div className="rounded-lg bg-rose-500/10 p-3 text-rose-200"><b>Antes:</b> {c.transformation.before}</div>
            <div className="text-center text-ink-500">↓</div>
            <div className="rounded-lg bg-emerald-500/10 p-3 text-emerald-200"><b>Después:</b> {c.transformation.after}</div>
          </div>
        </Card>
      </div>

      {/* Temario */}
      <Card title="Temario" hint={`${c.modules.length} módulos · ${c.lessonCount} lecciones · ${hm(c.totalMinutes)}. Cada módulo sigue concepto → demo → práctica y acaba con un punto de control.`}>
        <div className="space-y-3">
          {c.modules.map((m, i) => {
            const first = offsets[i];
            const open = openMod === i;
            return (
              <div key={i} className="rounded-xl border border-ink-800 bg-ink-950/50">
                <button onClick={() => setOpenMod(open ? null : i)} className="flex w-full items-center gap-4 p-4 text-left">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-600/20 font-bold text-brand-300">{i + 1}</span>
                  <span className="flex-1">
                    <span className="block font-semibold text-white">{m.title}</span>
                    <span className="block text-xs text-ink-400">
                      {m.lessons.length} lecciones · {hm(m.lessons.reduce((k, l) => k + l.minutes, 0))} · {m.goal}
                    </span>
                  </span>
                  <span className="text-ink-500">{open ? "▾" : "▸"}</span>
                </button>
                {open && (
                  <div className="space-y-2 border-t border-ink-800 p-4">
                    {m.lessons.map((l, j) => (
                      <LessonRow
                        key={j}
                        num={`${i + 1}.${j + 1}`}
                        lesson={l}
                        course={c}
                        onPlan={() => plan([{ module: i, lesson: j }])}
                        index={first + j + 1}
                      />
                    ))}
                    <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-200"><Icon name="target" /> Punto de control: {m.checkpoint}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Card title={`Proyecto final: ${c.finalProject.title}`}>
          <p className="text-sm text-ink-200">{c.finalProject.brief}</p>
          <p className="mt-2 text-sm text-ink-400"><b>Entrega:</b> {c.finalProject.deliverable}</p>
        </Card>
        <Card title="Para monetizar el curso">
          <ul className="space-y-2 text-sm text-ink-200">
            <li><b className="text-brand-300">Recurso gratis:</b> {c.monetization.leadMagnet}</li>
            <li><b className="text-brand-300">Bonus:</b> {c.monetization.bonus}</li>
            <li><b className="text-brand-300">Siguiente paso:</b> {c.monetization.nextStep}</li>
          </ul>
        </Card>
      </div>

      {/* Descripción */}
      <Card title="Descripción del curso" hint="Para la lista de YouTube marcada como Curso, la página del curso y redes.">
        <div className="space-y-4">
          <TextBlock label="Descripción de la lista de YouTube" text={c.description.playlist} />
          <TextBlock label="Sobre este curso" text={c.description.about} />
          <TextBlock label="Frase corta para redes" text={c.description.short} />
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Card title="Tráiler del curso">
          <p className="font-medium text-white">{c.trailer.title}</p>
          <p className="mt-2 whitespace-pre-line text-sm text-ink-300">{c.trailer.script}</p>
          <div className="mt-3 flex gap-2">
            <CopyButton text={`${c.trailer.title}\n\n${c.trailer.script}`} />
            <Link
              href={`/pack?idea=${encodeURIComponent(`Tráiler del curso «${c.title}»: ${c.subtitle}`)}`}
              className="rounded px-2.5 py-1 text-xs text-brand-300 hover:bg-brand-500/10"
            >
              Crear pack del tráiler →
            </Link>
          </div>
        </Card>
        <Card title="Palabras clave" hint="✓ = aparece en el autocompletado de YouTube (la gente lo busca).">
          <div className="flex flex-wrap gap-2">
            {c.keywords.map((k) => (
              <span key={k.term} className={`rounded-full px-3 py-1 text-sm ${k.validated ? "bg-emerald-500/15 text-emerald-300" : "bg-ink-800 text-ink-300"}`}>
                {k.validated && "✓ "}{k.term}
              </span>
            ))}
          </div>
          <p className="mt-4 text-xs font-medium text-ink-500">Cómo publicarlo en YouTube</p>
          <ul className="mt-2 space-y-1.5 text-sm text-ink-300">
            {c.publishing.map((p) => <li key={p}>• {p}</li>)}
          </ul>
        </Card>
      </div>

      {c.quiz.length > 0 && (
        <Card title="Cuestionario final" hint="Para la última lección, una publicación de comunidad o tu plataforma de cursos.">
          <button onClick={() => setShowAnswers((s) => !s)} className="mb-3 text-xs text-brand-300 hover:underline">
            {showAnswers ? "Ocultar respuestas" : "Ver respuestas"}
          </button>
          <ol className="space-y-4">
            {c.quiz.map((q, i) => (
              <li key={i} className="text-sm">
                <p className="font-medium text-white">{i + 1}. {q.question}</p>
                <ul className="mt-1 space-y-0.5">
                  {q.options.map((o, k) => (
                    <li key={k} className={showAnswers && k === q.answer ? "text-emerald-300" : "text-ink-400"}>
                      {String.fromCharCode(97 + k)}) {o} {showAnswers && k === q.answer && "✓"}
                    </li>
                  ))}
                </ul>
                {showAnswers && <p className="mt-1 text-xs text-ink-500">{q.why}</p>}
              </li>
            ))}
          </ol>
        </Card>
      )}
    </div>
  );
}

function LessonRow({ num, lesson: l, course, onPlan, index }: { num: string; lesson: Lesson; course: Course; onPlan: () => void; index: number }) {
  const [open, setOpen] = useState(false);
  const idea = `${l.title} — ${l.objective} (lección ${index} del curso «${course.title}»)`;
  return (
    <div className="rounded-lg border border-ink-800 bg-ink-900/60">
      <button onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left">
        <span className="w-9 shrink-0 font-mono text-xs text-ink-500">{num}</span>
        <span className="flex-1 text-sm text-ink-100">{l.title}</span>
        <span className={`hidden rounded px-2 py-0.5 text-xs sm:inline ${KIND[l.kind]}`}>{l.kind}</span>
        <span className="w-14 text-right text-xs text-ink-500">{l.minutes} min</span>
      </button>
      {open && (
        <div className="space-y-2 border-t border-ink-800 px-3 py-3 text-sm">
          <p className="text-ink-300"><b className="text-ink-400">Objetivo:</b> {l.objective}</p>
          {l.hook && <p className="text-ink-300"><b className="text-ink-400">Gancho:</b> «{l.hook}»</p>}
          {l.keyPoints.length > 0 && (
            <ul className="space-y-0.5 text-ink-300">
              {l.keyPoints.map((k) => <li key={k}>• {k}</li>)}
            </ul>
          )}
          {l.exercise && <p className="rounded bg-emerald-500/10 px-2 py-1.5 text-emerald-200"><Icon name="pencil" /> Ejercicio: {l.exercise}</p>}
          {l.searchTerm && <p className="text-xs text-ink-500">Responde a la búsqueda: «{l.searchTerm}»</p>}
          <div className="flex flex-wrap gap-2 pt-1">
            <Link
              href={`/pack?idea=${encodeURIComponent(idea)}${l.searchTerm ? `&keyword=${encodeURIComponent(l.searchTerm)}` : ""}`}
              className="rounded bg-brand-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-brand-500"
            >
              <Icon name="video" /> Crear el vídeo de esta lección
            </Link>
            <button onClick={onPlan} className="rounded px-2.5 py-1 text-xs text-ink-300 hover:bg-ink-800"><Icon name="calendar" /> Programar esta lección</button>
          </div>
        </div>
      )}
    </div>
  );
}

function Card({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-ink-800 bg-ink-900/60 p-5">
      <h3 className="text-lg font-semibold text-white">{title}</h3>
      {hint && <p className="mt-0.5 text-xs text-ink-500">{hint}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function TextBlock({ label, text }: { label: string; text: string }) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <p className="text-xs font-medium text-ink-500">{label}</p>
        <CopyButton text={text} />
      </div>
      <p className="whitespace-pre-line rounded-lg bg-ink-950 p-3 text-sm text-ink-200">{text}</p>
    </div>
  );
}

function toMarkdown(c: Course): string {
  const L: string[] = [];
  L.push(`# ${c.title}`, "", `_${c.subtitle}_`, "");
  L.push(`**${c.lessonCount} lecciones · ${c.modules.length} módulos · ${hm(c.totalMinutes)} · nivel ${c.level}**`, "");
  L.push("## Lo que aprenderás", "Al terminar el curso podrás:", ...c.outcomes.map((o) => `- ${o}`), "");
  L.push("## Para quién es", c.whoFor, "", `No es para ti si: ${c.notFor}`, "");
  if (c.prerequisites.length) L.push("**Antes de empezar:**", ...c.prerequisites.map((p) => `- ${p}`), "");
  L.push("## Temario");
  c.modules.forEach((m, i) => {
    L.push("", `### Módulo ${i + 1}: ${m.title}`, `_${m.goal}_`, "");
    m.lessons.forEach((l, j) => {
      L.push(`**${i + 1}.${j + 1} ${l.title}** (${l.minutes} min · ${l.kind})`, `- Objetivo: ${l.objective}`);
      if (l.hook) L.push(`- Gancho: «${l.hook}»`);
      l.keyPoints.forEach((k) => L.push(`  - ${k}`));
      if (l.exercise) L.push(`- Ejercicio: ${l.exercise}`);
      if (l.searchTerm) L.push(`- Búsqueda: ${l.searchTerm}`);
      L.push("");
    });
    L.push(`🎯 Punto de control: ${m.checkpoint}`);
  });
  L.push("", `## Proyecto final: ${c.finalProject.title}`, c.finalProject.brief, "", `Entrega: ${c.finalProject.deliverable}`, "");
  L.push("## Descripción de la lista de YouTube", c.description.playlist, "", "## Sobre este curso", c.description.about, "");
  L.push("## Tráiler", `**${c.trailer.title}**`, "", c.trailer.script, "");
  L.push("## Palabras clave", c.keywords.map((k) => k.term).join(", "), "");
  L.push("## Monetización", `- Recurso gratis: ${c.monetization.leadMagnet}`, `- Bonus: ${c.monetization.bonus}`, `- Siguiente paso: ${c.monetization.nextStep}`, "");
  L.push("## Cómo publicarlo", ...c.publishing.map((p) => `- ${p}`), "");
  if (c.quiz.length) {
    L.push("## Cuestionario");
    c.quiz.forEach((q, i) => {
      L.push("", `${i + 1}. ${q.question}`, ...q.options.map((o, k) => `   ${String.fromCharCode(97 + k)}) ${o}${k === q.answer ? " ✓" : ""}`));
    });
  }
  return L.join("\n");
}
