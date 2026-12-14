// OAuth 2.0 de Google para leer YouTube Analytics del canal del usuario
// y editar los datos de sus vídeos cuando él lo pide.
// El refresh token se guarda en una cookie httpOnly del navegador local;
// no se escribe en disco ni sale de tu máquina salvo hacia Google.

export const REFRESH_COOKIE = "tubeiq_google_rt";
export const STATE_COOKIE = "tubeiq_oauth_state";
export const NEXT_COOKIE = "tubeiq_oauth_next";

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
// Analytics (lectura) + YouTube (para aplicar títulos, descripciones y
// etiquetas a tus vídeos desde el optimizador).
const SCOPE = [
  "https://www.googleapis.com/auth/yt-analytics.readonly",
  "https://www.googleapis.com/auth/youtube.force-ssl",
].join(" ");

export function oauthConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export function redirectUri(origin: string): string {
  return `${origin}/api/auth/google/callback`;
}

export function buildAuthUrl(origin: string, state: string): string {
  const url = new URL(AUTH_URL);
  url.searchParams.set("client_id", process.env.GOOGLE_CLIENT_ID!);
  url.searchParams.set("redirect_uri", redirectUri(origin));
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", SCOPE);
  // offline + consent: garantiza que Google devuelva un refresh token
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("state", state);
  return url.toString();
}

interface TokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
}

/** Error de Google que indica que el refresh token ya no sirve. */
export class InvalidGrantError extends Error {}

async function tokenRequest(body: Record<string, string>): Promise<TokenResponse> {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      ...body,
    }),
    cache: "no-store",
  });
  if (!res.ok) {
    const text = await res.text();
    if (text.includes("invalid_grant")) throw new InvalidGrantError(text);
    throw new Error(`Google OAuth devolvió ${res.status}: ${text}`);
  }
  return res.json() as Promise<TokenResponse>;
}

export function exchangeCode(code: string, origin: string): Promise<TokenResponse> {
  return tokenRequest({
    code,
    grant_type: "authorization_code",
    redirect_uri: redirectUri(origin),
  });
}

export async function getAccessToken(refreshToken: string): Promise<string> {
  const data = await tokenRequest({
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  });
  return data.access_token;
}
