import { after, NextResponse, type NextRequest } from "next/server";
import { AiError, aiConfigured } from "@/lib/ai";
import { getChannelContext } from "@/lib/ai-context";
import { createCourse, deleteCourse, getCourse, listCourses, updateCourse, type CourseGoal, type CourseLevel } from "@/lib/course";
import { deletePacks, enqueue, getAllPacks, getLessonPack, getProgress, lessonAt, lessonKeys, runQueue, stop, updateLesson } from "@/lib/course-packs";
import { REFRESH_COOKIE } from "@/lib/google-auth";
import { addItem } from "@/lib/planner";

// Cursos: GET → lista (o ?id= uno; con &view=progress, &view=packs o &lesson=0-1, sus lecciones).
// POST { action: "create" | "plan" | "lessons" | "stop", … }. DELETE ?id=
// PATCH { id, title, subtitle } o { id, lesson, recorded | titleIdx | hookIdx | last }.
export const maxDuration = 300;

const clip = (s: unknown, n: number) => (typeof s === "string" ? s.trim().slice(0, n) || undefined : undefined);

export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id");
  if (id) {
    const c = await getCourse(id);
    if (!c) return NextResponse.json({ error: "No existe ese curso" }, { status: 404 });
    const view = request.nextUrl.searchParams.get("view");
    const lesson = request.nextUrl.searchParams.get("lesson");
    if (view === "progress") {
      const progress = await getProgress(c.id);
      // si hay lecciones esperando y nadie las está creando, se sigue aquí
      if (progress.job?.running) after(() => runQueue(c.id, request.cookies.get(REFRESH_COOKIE)?.value));
      return NextResponse.json(progress);
    }
    if (view === "packs") return NextResponse.json({ packs: await getAllPacks(c.id) });
    if (lesson) {
      const pack = lessonAt(c, lesson) ? await getLessonPack(c.id, lesson) : null;
      return pack ? NextResponse.json(pack) : NextResponse.json({ error: "Esa lección aún no está creada" }, { status: 404 });
    }
    return NextResponse.json(c);
  }
  return NextResponse.json({ courses: await listCourses() });
}

interface Body {
  action?: string;
  topic?: string;
  audience?: string;
  level?: string;
  minutes?: number;
  goal?: string;
  notes?: string;
  voice?: string;
  id?: string;
  lessons?: { module: number; lesson: number }[];
  schedule?: boolean;
  keys?: string[];
  rewrite?: boolean;
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as Body;

  if (body.action === "plan") {
    const c = body.id ? await getCourse(body.id) : null;
    if (!c) return NextResponse.json({ error: "No existe ese curso" }, { status: 404 });
    const picks = Array.isArray(body.lessons) && body.lessons.length
      ? body.lessons
      : c.modules.flatMap((m, i) => m.lessons.map((_, j) => ({ module: i, lesson: j })));
    const added = [];
    // de una en una, para que cada lección ocupe el siguiente hueco libre
    for (const p of picks.slice(0, 60)) {
      const m = c.modules[p.module];
      const l = m?.lessons[p.lesson];
      if (!l) continue;
      const n = c.modules.slice(0, p.module).reduce((k, x) => k + x.lessons.length, 0) + p.lesson + 1;
      added.push(
        await addItem(
          {
            title: l.title,
            idea: `${l.objective} (Curso «${c.title}», lección ${n}: ${m.title})`,
            format: "largo",
            keyword: l.searchTerm || undefined,
            notes: [
              `Gancho: ${l.hook}`,
              "Puntos:",
              ...l.keyPoints.map((k) => `- ${k}`),
              `Ejercicio: ${l.exercise}`,
            ].join("\n"),
            source: { type: "course", label: c.title, url: `/course?id=${c.id}` },
          },
          { schedule: body.schedule !== false }
        )
      );
    }
    return NextResponse.json({ added: added.length, first: added[0]?.date ?? null, last: added.at(-1)?.date ?? null });
  }

  if (body.action === "lessons" || body.action === "stop") {
    const c = body.id ? await getCourse(body.id) : null;
    if (!c) return NextResponse.json({ error: "No existe ese curso" }, { status: 404 });
    if (body.action === "stop") {
      await stop(c.id);
      return NextResponse.json(await getProgress(c.id));
    }
    if (!aiConfigured()) return NextResponse.json({ error: "Elige Claude en el menú o añade GEMINI_API_KEY en .env.local y reinicia la app." }, { status: 400 });
    // sin `keys`: todas las que faltan, en orden
    const { created } = await getProgress(c.id);
    const picked = Array.isArray(body.keys)
      ? body.keys.filter((k) => typeof k === "string" && lessonAt(c, k))
      : lessonKeys(c).filter((k) => !created[k]);
    await enqueue(c.id, picked.map((key) => ({ key, rewrite: body.rewrite === true })), {
      first: Array.isArray(body.keys),
      voice: clip(body.voice, 2000),
    });
    after(() => runQueue(c.id, request.cookies.get(REFRESH_COOKIE)?.value));
    return NextResponse.json(await getProgress(c.id));
  }

  if (body.action !== "create") return NextResponse.json({ error: "Acción desconocida" }, { status: 400 });
  if (!aiConfigured()) return NextResponse.json({ error: "Elige Claude en el menú o añade GEMINI_API_KEY en .env.local y reinicia la app." }, { status: 400 });
  const topic = clip(body.topic, 200);
  if (!topic) return NextResponse.json({ error: "Escribe el tema del curso" }, { status: 400 });
  const level: CourseLevel = body.level === "intermedio" || body.level === "avanzado" ? body.level : "principiante";
  const goal: CourseGoal = body.goal === "iman" || body.goal === "pago" ? body.goal : "gratis";
  const minutes = Math.round(Math.min(600, Math.max(30, Number(body.minutes) || 90)));

  try {
    const ctx = await getChannelContext(request.cookies.get(REFRESH_COOKIE)?.value);
    if (!ctx) {
      return NextResponse.json({ error: "Configura YOUTUBE_API_KEY y YOUTUBE_CHANNEL_ID para que la IA conozca tu canal." }, { status: 400 });
    }
    const course = await createCourse(ctx, {
      topic,
      audience: clip(body.audience, 300),
      level,
      minutes,
      goal,
      notes: clip(body.notes, 3000),
      voice: clip(body.voice, 2000),
    });
    return NextResponse.json(course);
  } catch (err) {
    if (err instanceof AiError) return NextResponse.json({ error: err.message }, { status: err.status });
    console.error("Error al crear el curso:", err);
    return NextResponse.json({ error: "No se pudo crear el curso. Inténtalo de nuevo." }, { status: 502 });
  }
}

export async function PATCH(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as {
    id?: string;
    title?: string;
    subtitle?: string;
    lesson?: string;
    recorded?: boolean;
    titleIdx?: number;
    hookIdx?: number;
    last?: boolean;
  };
  if (!body.id) return NextResponse.json({ error: "Falta id" }, { status: 400 });
  if (typeof body.lesson === "string") {
    const course = await getCourse(body.id);
    if (!course || !lessonAt(course, body.lesson)) return NextResponse.json({ error: "No existe esa lección" }, { status: 404 });
    await updateLesson(course.id, body.lesson, {
      recorded: typeof body.recorded === "boolean" ? body.recorded : undefined,
      titleIdx: Number.isInteger(body.titleIdx) ? body.titleIdx : undefined,
      hookIdx: Number.isInteger(body.hookIdx) ? body.hookIdx : undefined,
      last: body.last === true,
    });
    return NextResponse.json(await getProgress(course.id));
  }
  const c = await updateCourse(body.id, { title: clip(body.title, 120), subtitle: clip(body.subtitle, 300) });
  return c ? NextResponse.json(c) : NextResponse.json({ error: "No existe ese curso" }, { status: 404 });
}

export async function DELETE(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Falta id" }, { status: 400 });
  if (await getCourse(id)) {
    await deleteCourse(id);
    await deletePacks(id);
  }
  return NextResponse.json({ ok: true });
}
