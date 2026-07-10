import { NextRequest, NextResponse } from "next/server";
import { getChannel } from "@/lib/youtube";

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get("q")?.trim();
  if (!q) {
    return NextResponse.json(
      { error: "Falta el parámetro q" },
      { status: 400 }
    );
  }
  try {
    const data = await getChannel(q);
    return NextResponse.json(data);
  } catch (err) {
    console.error("Error en /api/competitors:", err);
    return NextResponse.json(
      { error: "No se pudo obtener el canal" },
      { status: 502 }
    );
  }
}
