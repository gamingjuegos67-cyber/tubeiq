import { NextResponse, type NextRequest } from "next/server";
import { REFRESH_COOKIE, oauthConfigured } from "@/lib/google-auth";
import { getDashboard } from "@/lib/youtube";

export async function GET(request: NextRequest) {
  try {
    const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
    const result = await getDashboard(refreshToken);
    const res = NextResponse.json({ ...result, oauthConfigured: oauthConfigured() });
    // Si Google ya no acepta el token, se borra para ofrecer reconectar.
    if (result.analytics === "expired") res.cookies.delete(REFRESH_COOKIE);
    return res;
  } catch (err) {
    console.error("Error en /api/dashboard:", err);
    return NextResponse.json(
      { error: "No se pudo cargar el dashboard" },
      { status: 502 }
    );
  }
}
