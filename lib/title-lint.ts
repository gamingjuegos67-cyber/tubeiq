// Revisor de la pareja título + miniatura, adaptado al español de title.py
// de youtube-agent-skill (MIT). El título y la miniatura son UNA unidad:
// si la miniatura repite el título, se desperdicia la mitad de lo que el
// espectador ve antes de hacer clic.

const DESKTOP = 60;
const MOBILE = 40;
const HARD = 100;

const VAGUE = new Set([
  "increible", "brutal", "loco", "locura", "enorme", "masivo", "definitivo", "definitiva",
  "mejor", "poderoso", "potente", "secreto", "revolucionario", "alucinante", "epico",
  "perfecto", "completo", "completa", "todo", "impresionante", "insano",
]);
export const STOP = new Set([
  "el", "la", "los", "las", "un", "una", "de", "del", "para", "a", "en", "y", "o", "con",
  "tu", "tus", "mi", "mis", "este", "esta", "esto", "como", "que", "por", "se", "lo", "al",
]);

const strip = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
export const words = (t: string) => strip(t).match(/[a-z0-9ñ']+/g) ?? [];

export interface LintIssue {
  kind: string;
  message: string;
}

export interface TitleLint {
  title: string;
  thumb?: string;
  chars: number;
  score: number;
  issues: LintIssue[];
  good: string[];
}

export function lintTitle(title: string, thumb?: string): TitleLint {
  const t = title.trim();
  const n = [...t].length;
  const issues: LintIssue[] = [];
  const good: string[] = [];

  if (n > HARD) issues.push({ kind: "longitud", message: `${n} caracteres: YouTube corta en ${HARD}` });
  else if (n > DESKTOP) issues.push({ kind: "longitud", message: `${n} caracteres: la búsqueda en ordenador corta cerca de ${DESKTOP}` });
  else good.push(`${n} caracteres, cabe entero en la búsqueda de ordenador`);

  if (n > MOBILE) {
    const head = t.slice(0, MOBILE).replace(/\s+\S*$/, "");
    issues.push({ kind: "móvil", message: `en el feed del móvil se ve «${head}…»: comprueba que se entiende el tema` });
  }

  const caps = t.split(/\s+/).filter((w) => w.length > 2 && /\p{L}/u.test(w) && w === w.toUpperCase());
  if (caps.length > 2) issues.push({ kind: "gritos", message: `${caps.length} palabras en mayúsculas: dos es el máximo antes de parecer spam` });
  else if (caps.length) good.push(`${caps.length} palabra en MAYÚSCULAS para destacar`);

  const vague = [...new Set(words(t).filter((w) => VAGUE.has(w)))];
  if (vague.length) issues.push({ kind: "vago", message: `${vague.join(", ")}: cámbialo por un número, un nombre o una fecha` });

  const nums = t.match(/\d[\d.,]*%?/g);
  const named = t.split(/\s+/).slice(1).some((w) => /^\p{Lu}\p{Ll}/u.test(w));
  if (nums) good.push(`lleva un dato concreto (${nums.slice(0, 3).join(", ")})`);
  else if (named) good.push("nombra algo concreto (una herramienta, una marca)");
  else issues.push({ kind: "sin dato", message: "sin número, fecha ni nombre: es el arreglo más fiable" });

  const front = words(t).slice(0, 3).filter((w) => !STOP.has(w));
  if (!front.length) issues.push({ kind: "arranque", message: "las tres primeras palabras son relleno: adelanta el tema" });

  if (thumb?.trim()) {
    const tw = new Set(words(t).filter((w) => !STOP.has(w)));
    const hw = words(thumb).filter((w) => !STOP.has(w));
    const shared = [...new Set(hw.filter((w) => tw.has(w)))];
    if (shared.length) {
      issues.push({ kind: "repetido", message: `la miniatura repite el título en «${shared.join(", ")}»: tiene que decir lo que el título no dice` });
    } else good.push("título y miniatura dicen cosas distintas");
    const tn = words(thumb).length;
    if (tn > 3) issues.push({ kind: "miniatura", message: `${tn} palabras en la miniatura: tres es el máximo para leerse en pequeño` });
  }

  const score = Math.max(0, Math.min(100, 100 - 14 * issues.length + 4 * good.length));
  return { title: t, thumb: thumb?.trim() || undefined, chars: n, score, issues, good };
}
