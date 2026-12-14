import { NextResponse, type NextRequest } from "next/server";
import { REFRESH_COOKIE } from "@/lib/google-auth";
import { isDue, loadReports, REPORTS, runReport, setFreq, type Freq, type ReportId } from "@/lib/reports";

// Programadas: GET → informes, frecuencia y si les toca. POST { id, run } genera
// uno; POST { id, freq } cambia su frecuencia.
export const maxDuration = 120;

const IDS = REPORTS.map((r) => r.id);
const FREQS: Freq[] = ["off", "diaria", "semanal"];

export async function GET() {
  const store = await loadReports();
  return NextResponse.json({
    reports: REPORTS.map((r) => ({ ...r, ...(store[r.id] ?? { freq: "off" }), due: isDue(store[r.id]) })),
  });
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as { id?: string; run?: boolean; freq?: string };
  if (!body.id || !IDS.includes(body.id as ReportId)) {
    return NextResponse.json({ error: "Informe desconocido" }, { status: 400 });
  }
  const id = body.id as ReportId;
  if (body.freq) {
    if (!FREQS.includes(body.freq as Freq)) return NextResponse.json({ error: "Frecuencia no válida" }, { status: 400 });
    await setFreq(id, body.freq as Freq);
  }
  if (body.run) {
    const task = await runReport(id, request.cookies.get(REFRESH_COOKIE)?.value);
    return NextResponse.json({ task });
  }
  return NextResponse.json({ ok: true });
}
