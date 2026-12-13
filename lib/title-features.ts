// Rasgos de un título que se comparan entre tus mejores y peores vídeos.
// Sin dependencias de servidor: lo usan tanto la API como el optimizador.

export interface TitleFeature {
  id: string;
  label: string;
  /** Consejo en positivo, para cuando el rasgo funciona en tu canal */
  advice: string;
  test: (title: string) => boolean;
}

export const TITLE_FEATURES: TitleFeature[] = [
  {
    id: "caps",
    label: "Usa una palabra en MAYÚSCULAS",
    advice: "Escribe una palabra clave en MAYÚSCULAS.",
    test: (t) => /(^|[^\p{L}])\p{Lu}{3,}(?=$|[^\p{L}])/u.test(t),
  },
  {
    id: "brackets",
    label: "Lleva paréntesis o corchetes",
    advice: "Añade un matiz entre paréntesis, p. ej. (paso a paso).",
    test: (t) => /[()[\]]/.test(t),
  },
  {
    id: "question",
    label: "Es una pregunta",
    advice: "Plantea el título como pregunta.",
    test: (t) => /[¿?]/.test(t),
  },
  {
    id: "number",
    label: "Incluye un número",
    advice: "Incluye un número (año, cantidad, pasos…).",
    test: (t) => /\d/.test(t),
  },
  {
    id: "emoji",
    label: "Incluye un emoji",
    advice: "Añade un emoji.",
    test: (t) => /\p{Extended_Pictographic}/u.test(t),
  },
  {
    id: "separator",
    label: "Tiene dos partes (con «:» o «|»)",
    advice: "Divide el título en dos partes con «:».",
    test: (t) => /[:|]/.test(t),
  },
  {
    id: "free",
    label: "Dice «gratis»",
    advice: "Destaca que es gratis.",
    test: (t) => /\bgratis\b|\bfree\b/i.test(t),
  },
  {
    id: "short-title",
    label: "Título corto (menos de 45 caracteres)",
    advice: "Acorta el título a menos de 45 caracteres.",
    test: (t) => t.length < 45,
  },
  {
    id: "long-title",
    label: "Título largo (más de 70 caracteres)",
    advice: "Usa un título más largo y descriptivo (70+ caracteres).",
    test: (t) => t.length > 70,
  },
];

const COMBINING_MARKS = new RegExp("[\\u0300-\\u036f]", "g");

export function normalizeText(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(COMBINING_MARKS, "");
}

const STOPWORDS = new Set(
  (
    "para como este esta esto estos estas que con sin por los las una uno unos unas del " +
    "the and for with your you this that from how what are was mas muy pero sus tus " +
    "todo toda todos todas cuando donde porque sobre entre hasta desde nunca nadie " +
    "solo hace hacer tiene tienes puedes puede shorts short"
  ).split(" ")
);

/** Palabras significativas de un título (normalizadas, sin repetir). */
export function titleWords(title: string): string[] {
  const words = normalizeText(title)
    .replace(/#\S+/g, " ")
    .split(/[^\p{L}\p{N}.]+/u)
    .map((w) => w.replace(/^\.+|\.+$/g, ""))
    .filter((w) => w.length >= 4 && !STOPWORDS.has(w) && !/^\d+$/.test(w));
  return [...new Set(words)];
}
