import { NextResponse, type NextRequest } from "next/server";
import { AiError, aiConfigured } from "@/lib/ai";
import { getChannelContext } from "@/lib/ai-context";
import { createCourse, deleteCourse, getCourse, listCourses, updateCourse, type CourseGoal, type CourseLevel } from "@/lib/course";
import { REFRESH_COOKIE } from "@/lib/google-auth";
import { addItem } from "@/lib/planner";

// Cursos: GET → lista (o ?id= uno). POST { action: "create" | "plan", … }. PATCH { id, title, subtitle }. DELETE ?id=
export const maxDuration = 300;

const clip = (s: unknown, n: number) => (typeof s === "string" ? s.trim().slice(0, n) || undefined : undefined);

export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id");
  if (id) {
    const c = await getCourse(id);
    return c ? NextResponse.json(c) : NextResponse.json({ error: "No existe ese curso" }, { status: 404 });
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
  const body = (await request.json().catch(() => ({}))) as { id?: string; title?: string; subtitle?: string };
  if (!body.id) return NextResponse.json({ error: "Falta id" }, { status: 400 });
  const c = await updateCourse(body.id, { title: clip(body.title, 120), subtitle: clip(body.subtitle, 300) });
  return c ? NextResponse.json(c) : NextResponse.json({ error: "No existe ese curso" }, { status: 404 });
}

export async function DELETE(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Falta id" }, { status: 400 });
  await deleteCourse(id);
  return NextResponse.json({ ok: true });
}
