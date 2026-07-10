import { NextResponse } from "next/server";
import { getDashboard } from "@/lib/youtube";

export async function GET() {
  try {
    const data = await getDashboard();
    return NextResponse.json(data);
  } catch (err) {
    console.error("Error en /api/dashboard:", err);
    return NextResponse.json(
      { error: "No se pudo cargar el dashboard" },
      { status: 502 }
    );
  }
}
