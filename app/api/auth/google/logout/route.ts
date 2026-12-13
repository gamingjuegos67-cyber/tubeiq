import { NextResponse } from "next/server";
import { REFRESH_COOKIE } from "@/lib/google-auth";

// Olvida la conexión con YouTube Analytics (borra el refresh token).
export async function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(REFRESH_COOKIE);
  return res;
}
