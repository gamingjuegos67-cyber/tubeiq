import { NextResponse, type NextRequest } from "next/server";
import { aiConfigured } from "@/lib/ai";
import { getChannelContext } from "@/lib/ai-context";
import { getChannelVideos } from "@/lib/channel-videos";
import { REFRESH_COOKIE } from "@/lib/google-auth";
import { remix } from "@/lib/pack";
import {
  addItem,
  bestSlot,
  getPlan,
  removeItem,
  scheduleItem,
  updateItem,
  type PlanFormat,
  type PlanItem,
  type PlanStatus,
} from "@/lib/planner";

// Planificador: GET ?from&to (ISO) → plan, vídeos publicados en el rango y
// mejores horarios. POST añade o programa. PATCH edita. DELETE ?id borra.
export const maxDuration = 60;

const STATUSES: PlanStatus[] = ["idea", "guion", "grabado", "programado"];
const s = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
const fmt = (v: unknown): PlanFormat => (v === "short" ? "short" : "largo");

export async function GET(request: NextRequest) {
  const p = request.nextUrl.searchParams;
  const from = Date.parse(p.get("from") ?? "") || Date.now() - 45 * 86400000;
  const to = Date.parse(p.get("to") ?? "") || Date.now() + 45 * 86400000;
  const [items, videos] = await Promise.all([getPlan(), getChannelVideos().catch(() => null)]);
  const published = (videos ?? [])
    .filter((v) => {
      const t = Date.parse(v.publishedAt);
      return t >= from && t <= to;
    })
    .map((v) => ({
      id: v.id,
      title: v.title,
      thumbnail: v.thumbnail,
      publishedAt: v.publishedAt,
      kind: v.kind,
      views: v.views,
      outlier: v.outlier,
    }));
  return NextResponse.json({
    items,
    published,
    slots: { largo: bestSlot(videos, "largo"), short: bestSlot(videos, "short") },
  });
}

interface FromVideo {
  title?: string;
  channel?: string;
  views?: number;
  outlier?: number | null;
  url?: string;
  format?: string;
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as {
    action?: string;
    id?: string;
    schedule?: boolean;
    item?: Partial<PlanItem>;
    fromVideo?: FromVideo;
  };

  if (body.action === "schedule" && body.id) {
    const item = await scheduleItem(body.id);
    return item ? NextResponse.json({ item }) : NextResponse.json({ error: "No existe" }, { status: 404 });
  }
  if (body.action !== "add") return NextResponse.json({ error: "Acción desconocida" }, { status: 400 });

  // Desde un vídeo de otro canal: nunca se guarda su título. La IA escribe
  // una versión original para tu canal a partir del patrón que funciona.
  if (body.fromVideo) {
    const v = body.fromVideo;
    const original = s(v.title, 150);
    if (!original) return NextResponse.json({ error: "Falta el título del vídeo" }, { status: 400 });
    let title = "";
    let idea = "";
    let thumb: string | undefined;
    if (aiConfigured()) {
      try {
        const ctx = await getChannelContext(request.cookies.get(REFRESH_COOKIE)?.value);
        if (ctx) {
          const r = await remix(ctx, {
            title: original,
            channel: s(v.channel, 100) || "otro canal",
            views: typeof v.views === "number" ? v.views : undefined,
            outlier: typeof v.outlier === "number" ? v.outlier : null,
          });
          if (r.titles[0]) {
            title = r.titles[0].title;
            thumb = r.titles[0].thumb;
          }
          idea = `${r.idea}\nPatrón que funciona: ${r.pattern}`;
        }
      } catch {
        // sin IA: se guarda como idea pendiente de reescribir
      }
    }
    if (!title) {
      title = "Mi versión (escribe tu propio título)";
      idea = `Tema inspirado en un vídeo que funciona. Hazlo a tu manera, sin copiar su título ni su miniatura.`;
    }
    const item = await addItem(
      {
        title,
        idea,
        thumb,
        format: fmt(v.format),
        source: { type: "video", label: `Inspirado en «${original}» (${s(v.channel, 100)})`, url: s(v.url, 200) || undefined },
      },
      { schedule: Boolean(body.schedule) }
    );
    return NextResponse.json({ item });
  }

  const it = body.item ?? {};
  const title = s(it.title, 150);
  if (!title) return NextResponse.json({ error: "Falta el título" }, { status: 400 });
  const item = await addItem(
    {
      title,
      idea: s(it.idea, 3000),
      format: fmt(it.format),
      keyword: s(it.keyword, 120) || undefined,
      thumb: s(it.thumb, 60) || undefined,
      notes: s(it.notes, 50000) || undefined,
      source: it.source && typeof it.source.label === "string"
        ? { type: it.source.type ?? "idea", label: it.source.label.slice(0, 300), url: it.source.url }
        : undefined,
      date: typeof it.date === "string" && !isNaN(Date.parse(it.date)) ? it.date : null,
    },
    { schedule: Boolean(body.schedule) }
  );
  return NextResponse.json({ item });
}

export async function PATCH(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as Partial<PlanItem> & { id?: string };
  if (!body.id) return NextResponse.json({ error: "Falta id" }, { status: 400 });
  const patch: Partial<PlanItem> = {};
  if (typeof body.title === "string") patch.title = body.title.trim().slice(0, 150);
  if (typeof body.idea === "string") patch.idea = body.idea.slice(0, 3000);
  if (typeof body.notes === "string") patch.notes = body.notes.slice(0, 50000);
  if (typeof body.thumb === "string") patch.thumb = body.thumb.slice(0, 60);
  if (body.format) patch.format = fmt(body.format);
  if (body.status && STATUSES.includes(body.status)) patch.status = body.status;
  if (body.date === null || (typeof body.date === "string" && !isNaN(Date.parse(body.date)))) patch.date = body.date;
  const item = await updateItem(body.id, patch);
  return item ? NextResponse.json({ item }) : NextResponse.json({ error: "No existe" }, { status: 404 });
}

export async function DELETE(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Falta id" }, { status: 400 });
  await removeItem(id);
  return NextResponse.json({ ok: true });
}
