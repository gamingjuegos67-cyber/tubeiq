import { NextRequest, NextResponse } from "next/server";
import { getKeywords } from "@/lib/youtube";

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get("q")?.trim();
  if (!q) {
    return NextResponse.json(
      { error: "Falta el parámetro q" },
      { status: 400 }
    );
  }
  try {
    const data = await getKeywords(q);
    return NextResponse.json(data);
  } catch (err) {
    console.error("Error en /api/keywords:", err);
    return NextResponse.json(
      { error: "No se pudieron obtener las keywords" },
      { status: 502 }
    );
  }
}
