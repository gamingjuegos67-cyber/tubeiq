import { createHash, createHmac, timingSafeEqual } from "node:crypto";

// Contraseña de TubeIQ. En la web (Vercel) es obligatoria; en tu PC solo se
// pide si defines APP_PASSWORD. La cookie va firmada con la contraseña: al
// cambiarla se cierran todas las sesiones.

export const SESSION_COOKIE = "tubeiq_session";
export const SESSION_SECONDS = 60 * 60 * 24 * 90;
const MIN_LENGTH = 10;

const password = () => process.env.APP_PASSWORD?.trim() ?? "";
const digest = (s: string) => createHash("sha256").update(s).digest();
const sign = (exp: string) => createHmac("sha256", digest(`tubeiq-session:${password()}`)).update(exp).digest("base64url");
const same = (a: string, b: string) => timingSafeEqual(digest(a), digest(b));

export const passwordRequired = () => Boolean(process.env.VERCEL) || Boolean(password());

/** Sin una contraseña válida en la web, no entra nadie. */
export function passwordProblem(): string | null {
  if (!password()) return "Falta la variable APP_PASSWORD en Vercel. Añádela y vuelve a desplegar.";
  if (password().length < MIN_LENGTH) return `La contraseña (APP_PASSWORD) debe tener al menos ${MIN_LENGTH} caracteres.`;
  return null;
}

export const checkPassword = (attempt: string) => !passwordProblem() && same(attempt.trim(), password());

export function createSession(): string {
  const exp = String(Date.now() + SESSION_SECONDS * 1000);
  return `${exp}.${sign(exp)}`;
}

export function validSession(value: string | undefined): boolean {
  if (passwordProblem() || !value) return false;
  const [exp, mac] = value.split(".");
  return Boolean(exp && mac) && same(mac, sign(exp)) && Number(exp) > Date.now();
}
