export interface OptimizeInput {
  keyword: string;
  title: string;
  description: string;
  tags: string[];
}

export interface Check {
  id: string;
  label: string;
  passed: boolean;
  points: number;
  maxPoints: number;
  advice: string;
}

export interface OptimizeResult {
  score: number;
  checks: Check[];
}

const POWER_WORDS = [
  "como",
  "guia",
  "mejor",
  "mejores",
  "gratis",
  "facil",
  "rapido",
  "secreto",
  "trucos",
  "errores",
  "definitiva",
  "completa",
  "paso a paso",
];

const COMBINING_MARKS = new RegExp("[\\u0300-\\u036f]", "g");

/** Minúsculas y sin acentos, para comparar textos de forma tolerante */
function normalize(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(COMBINING_MARKS, "");
}

export function scoreVideo(input: OptimizeInput): OptimizeResult {
  const keyword = normalize(input.keyword.trim());
  const title = input.title.trim();
  const nTitle = normalize(title);
  const description = input.description.trim();
  const nDescription = normalize(description);
  const tags = input.tags.map((t) => t.trim()).filter(Boolean);

  const checks: Check[] = [];
  const add = (
    id: string,
    label: string,
    passed: boolean,
    maxPoints: number,
    advice: string
  ) => {
    checks.push({
      id,
      label,
      passed,
      points: passed ? maxPoints : 0,
      maxPoints,
      advice,
    });
  };

  // Título
  add(
    "title-length",
    "El título tiene entre 20 y 70 caracteres",
    title.length >= 20 && title.length <= 70,
    10,
    "YouTube corta los títulos largos y los muy cortos no dan contexto. Apunta a 40-60 caracteres."
  );
  add(
    "title-keyword",
    "La palabra clave aparece en el título",
    keyword.length > 0 && nTitle.includes(keyword),
    15,
    "Incluye la palabra clave exacta en el título: es la señal SEO más fuerte."
  );
  add(
    "title-keyword-start",
    "La palabra clave está al principio del título",
    keyword.length > 0 &&
      nTitle.indexOf(keyword) >= 0 &&
      nTitle.indexOf(keyword) <= 20,
    5,
    "Colocar la palabra clave en los primeros 20 caracteres le da más peso."
  );
  add(
    "title-power",
    "El título usa números o palabras de impacto",
    /\d/.test(title) || POWER_WORDS.some((w) => nTitle.includes(w)),
    5,
    "Números ('7 trucos') o palabras como 'guía', 'fácil' o 'errores' mejoran el CTR."
  );

  // Descripción
  add(
    "desc-length",
    "La descripción tiene al menos 200 caracteres",
    description.length >= 200,
    10,
    "Una descripción rica ayuda a YouTube a entender el vídeo. Escribe 2-3 párrafos."
  );
  add(
    "desc-keyword-early",
    "La palabra clave aparece en los primeros 150 caracteres de la descripción",
    keyword.length > 0 && nDescription.slice(0, 150).includes(keyword),
    10,
    "Las primeras líneas se muestran en los resultados de búsqueda: incluye ahí la palabra clave."
  );
  add(
    "desc-keyword-density",
    "La palabra clave se repite 2-5 veces en la descripción",
    keyword.length > 0 &&
      (() => {
        const count = nDescription.split(keyword).length - 1;
        return count >= 2 && count <= 5;
      })(),
    5,
    "Repite la palabra clave de forma natural 2-5 veces. Ni una sola vez ni spam."
  );
  add(
    "desc-hashtags",
    "La descripción incluye hashtags (#)",
    /#\w/.test(description),
    5,
    "Añade 2-3 hashtags relevantes al final: aparecen sobre el título del vídeo."
  );

  // Etiquetas
  add(
    "tags-count",
    "Hay al menos 8 etiquetas",
    tags.length >= 8,
    10,
    "Usa entre 8 y 20 etiquetas que describan el tema desde distintos ángulos."
  );
  add(
    "tags-keyword",
    "La palabra clave es una de las etiquetas",
    keyword.length > 0 && tags.some((t) => normalize(t) === keyword),
    10,
    "La primera etiqueta debería ser tu palabra clave exacta."
  );
  add(
    "tags-long-tail",
    "Hay etiquetas de cola larga (3+ palabras)",
    tags.some((t) => t.split(/\s+/).length >= 3),
    5,
    "Etiquetas como 'cómo editar vídeos gratis' captan búsquedas específicas con poca competencia."
  );
  add(
    "tags-no-dupes",
    "No hay etiquetas duplicadas",
    new Set(tags.map(normalize)).size === tags.length,
    5,
    "Las etiquetas repetidas desperdician espacio y no aportan nada."
  );
  add(
    "tags-total-length",
    "Las etiquetas no superan los 500 caracteres en total",
    tags.join(",").length <= 500,
    5,
    "YouTube limita el campo de etiquetas a 500 caracteres."
  );

  const total = checks.reduce((s, c) => s + c.points, 0);
  const max = checks.reduce((s, c) => s + c.maxPoints, 0);
  return { score: Math.round((total / max) * 100), checks };
}
