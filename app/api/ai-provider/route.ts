import { NextResponse, type NextRequest } from "next/server";
import { claudeAvailable, getProvider, setProvider } from "@/lib/ai-provider";
import { claudeStatus } from "@/lib/claude-code";
import { passwordRequired } from "@/lib/session";

// GET: IA elegida. POST { provider: "gemini" | "claude" }: la cambia.
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ provider: getProvider(), claudeAvailable: claudeAvailable(), canLogout: passwordRequired() });
}

export async function POST(request: NextRequest) {
  const { provider } = (await request.json().catch(() => ({}))) as { provider?: string };
  if (provider !== "gemini" && provider !== "claude") {
    return NextResponse.json({ error: "Modelo desconocido" }, { status: 400 });
  }
  if (!claudeAvailable()) {
    return provider === "gemini"
      ? NextResponse.json({ provider })
      : NextResponse.json({ error: "Claude solo funciona en TubeIQ de tu PC." }, { status: 400 });
  }
  if (provider === "claude") {
    const status = await claudeStatus();
    if (!status.ready) return NextResponse.json({ error: status.reason }, { status: 400 });
  }
  setProvider(provider);
  return NextResponse.json({ provider });
}
