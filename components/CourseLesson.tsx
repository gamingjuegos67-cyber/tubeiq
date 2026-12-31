"use client";

import { useEffect, useState } from "react";
import Icon from "@/components/Icon";
import PackResult, { Card, Progress } from "@/components/PackResult";
import type { Course, Lesson } from "@/lib/course";
import type { CourseProgress, LessonKey, LessonPack } from "@/lib/course-packs";

// Una lección del curso a pantalla completa: su pack y, al final, el botón
// para pasar a la siguiente sin volver al temario.

export type LessonState = "pendiente" | "en cola" | "creando" | "creada" | "grabada";

export function lessonState(p: CourseProgress | null, key: LessonKey): LessonState {
  if (p?.job?.current === key) return "creando";
  if (p?.job?.queue.includes(key)) return "en cola";
  if (p?.recorded.includes(key)) return "grabada";
  return p?.created[key] ? "creada" : "pendiente";
}

const STATE: Record<LessonState, string> = {
  pendiente: "bg-ink-800 text-ink-400",
  "en cola": "bg-ink-800 text-ink-200",
  creando: "bg-amber-500/15 text-amber-300",
  creada: "bg-brand-500/15 text-brand-300",
  grabada: "bg-emerald-500/15 text-emerald-300",
};

export function StateBadge({ state }: { state: LessonState }) {
  return (
    <span className={`shrink-0 rounded px-2 py-0.5 text-xs ${STATE[state]}`}>
      {state === "grabada" && "✓ "}
      {state === "creando" ? "creando…" : state}
    </span>
  );
}

const primary = "rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-500 disabled:opacity-50";
const secondary = "rounded-lg border border-ink-700 px-4 py-2.5 text-sm text-ink-200 hover:border-brand-500 disabled:opacity-50";

export default function CourseLesson({
  course,
  lessonKey: key,
  num,
  lesson,
  moduleTitle,
  progress,
  error,
  next,
  onCreate,
  onOpen,
  onBack,
  onPatch,
}: {
  course: Course;
  lessonKey: LessonKey;
  num: string;
  lesson: Lesson;
  moduleTitle: string;
  progress: CourseProgress | null;
  error: string;
  next: { key: LessonKey; num: string; title: string } | null;
  onCreate: (key: LessonKey, rewrite?: boolean) => void;
  onOpen: (key: LessonKey, create?: boolean) => void;
  onBack: () => void;
  onPatch: (key: LessonKey, patch: { recorded?: boolean; titleIdx?: number; hookIdx?: number }) => void;
}) {
  const [pack, setPack] = useState<LessonPack | null>(null);
  const [loadError, setLoadError] = useState("");
  const state = lessonState(progress, key);
  const working = state === "creando" || state === "en cola";
  const recorded = Boolean(progress?.recorded.includes(key));
  const createdAt = progress?.created[key];
  const nextState = next ? lessonState(progress, next.key) : null;
  const nextPending = nextState === "pendiente";

  // se carga al abrir y otra vez cuando termina de crearse o reescribirse
  useEffect(() => {
    if (!createdAt) return;
    let live = true;
    fetch(`/api/course?id=${encodeURIComponent(course.id)}&lesson=${key}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
      .then((p: LessonPack) => {
        if (!live) return;
        setPack(p);
        setLoadError("");
      })
      .catch(() => live && setLoadError("No se pudo cargar la lección. Recarga la página."));
    return () => {
      live = false;
    };
  }, [course.id, key, createdAt]);

  return (
    <div className="space-y-6">
      <header>
        <button onClick={onBack} className="text-sm text-ink-400 hover:text-white">
          ← Volver al temario de «{course.title}»
        </button>
        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-ink-400">
          <span>Lección {num} · {moduleTitle} · {lesson.minutes} min</span>
          <StateBadge state={state} />
        </div>
        <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] text-white md:text-4xl">{lesson.title}</h1>
        <p className="mt-2 max-w-3xl text-sm text-ink-400">{lesson.objective}</p>
        {pack?.basedOn && pack.basedOn.length > 0 && (
          <p className="mt-2 text-xs text-ink-500">
            Continúa {pack.basedOn.length === 1 ? "la lección" : "las lecciones"}{" "}
            {pack.basedOn.map((k) => k.split("-").map((n) => Number(n) + 1).join(".")).join(", ")}: no repite lo ya explicado.
          </p>
        )}
      </header>

      {!pack && (
        <Card>
          {lesson.hook && <p className="text-sm text-ink-200">«{lesson.hook}»</p>}
          <ul className="mt-3 space-y-1 text-sm text-ink-300">
            {lesson.keyPoints.map((k) => <li key={k}>• {k}</li>)}
          </ul>
          {lesson.exercise && <p className="mt-3 text-sm text-emerald-200"><Icon name="pencil" /> Ejercicio: {lesson.exercise}</p>}
          {state === "pendiente" && (
            <button onClick={() => onCreate(key)} className={`mt-5 ${primary}`}>
              Crear completo
            </button>
          )}
        </Card>
      )}

      {error && <p role="alert" className="rounded-lg bg-rose-500/10 px-4 py-3 text-sm text-rose-300">{error}</p>}
      {loadError && <p role="alert" className="rounded-lg bg-rose-500/10 px-4 py-3 text-sm text-rose-300">{loadError}</p>}
      {working && (
        <Progress
          text={
            state === "en cola"
              ? "En cola: empieza cuando termine la lección que se está creando."
              : pack
                ? "Reescribiendo el guion y el SEO…"
                : "Creando títulos, miniatura, guion y SEO… (1-2 min). Puedes salir: se guarda solo."
          }
        />
      )}

      {pack && (
        <PackResult
          pack={pack.packaging}
          idea={pack.idea}
          format="largo"
          keyword={pack.keyword}
          titleIdx={pack.titleIdx}
          onTitle={(titleIdx) => {
            setPack({ ...pack, titleIdx });
            onPatch(key, { titleIdx });
          }}
          hookIdx={pack.hookIdx}
          onHook={(hookIdx) => {
            setPack({ ...pack, hookIdx });
            onPatch(key, { hookIdx });
          }}
          scriptRes={pack.script}
          seoRes={pack.seo}
          writing={false}
          disabled={working}
          onRewrite={() => onCreate(key, true)}
          source={{ type: "course", label: course.title, url: `/course?id=${course.id}` }}
        />
      )}

      {/* Final: marcar como grabada y pasar a la siguiente */}
      <section className="card flex flex-col gap-4 p-6 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0">
          <p className="text-xs text-ink-500">{next ? `Siguiente lección · ${next.num}` : "Última lección"}</p>
          <p className="mt-1 font-medium text-white">
            {next ? next.title : `Solo queda el proyecto final: ${course.finalProject.title}`}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {createdAt && (
            <button onClick={() => onPatch(key, { recorded: !recorded })} aria-pressed={recorded} className={secondary}>
              {recorded ? "✓ Grabada" : "Marcar como grabada"}
            </button>
          )}
          {next ? (
            <button
              onClick={() => onOpen(next.key, nextPending)}
              className={primary}
            >
              {nextPending ? "Crear siguiente lección →" : "Ir a la siguiente lección →"}
            </button>
          ) : (
            <button onClick={onBack} className={primary}>Volver al temario</button>
          )}
        </div>
      </section>
    </div>
  );
}
