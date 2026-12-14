// Puntuador de ganchos (los primeros 15 segundos), adaptado al español de
// hookscore.py de youtube-agent-skill (MIT). Cinco propiedades de 0 a 100 y
// un veredicto que es 60 % la media y 40 % la más débil: un gancho con
// cuatro propiedades fuertes y una muerta pierde gente justo en esa.
// Es una heurística, no un predictor: una nota baja es motivo para revisar,
// una alta no es una promesa.

export interface HookFormula {
  id: string;
  name: string;
  shape: string;
  example: string;
  failsWhen: string;
  match: RegExp[];
}

/** Las 21 fórmulas de gancho, con patrones sobre texto sin tildes y en minúsculas. */
export const HOOK_FORMULAS: HookFormula[] = [
  {
    id: "estadistica",
    name: "La estadística",
    shape: "Un dato que el espectador no sabía, dicho en seco, y su consecuencia.",
    example: "El 97 % de los que abren un canal lo dejan antes del vídeo 30. Esto es lo que hace el otro 3 %.",
    failsWhen: "Muere si el número es vago o no se puede comprobar. Di la fuente.",
    match: [/\b\d+([.,]\d+)?\s?%/, /\b\d+ (de cada|de) \d+\b/, /\b\d{1,3}([.,]\d{3})+\b/],
  },
  {
    id: "resultado-ajeno",
    name: "El resultado de otro",
    shape: "El resultado de alguien con nombre y después el mecanismo.",
    example: "Este canal pasó de 400 a 200.000 suscriptores en siete meses con un solo formato. Lo he desmontado.",
    failsWhen: "No inventes la cifra. Si no puedes nombrar el canal, usa otra fórmula.",
    match: [/\beste (canal|chico|creador|tio)\b/, /\bpaso de .* a\b/, /\ben (una|un|dos|tres|\d+) (semana|mes|ano|dia)s?\b/],
  },
  {
    id: "error",
    name: "El error",
    shape: "Nombra el error que el espectador probablemente está cometiendo ahora mismo.",
    example: "Tus primeros 30 segundos son la razón de que nadie termine tus vídeos. No es el tema.",
    failsWhen: "Solo funciona si el error es común y se puede comprobar en un segundo.",
    match: [/\b(estas|sigues) (haciendo|cometiendo)\b/, /\bel (error|motivo) que (todos|casi todos|nadie)\b/, /\bdeja de\b/],
  },
  {
    id: "contrario",
    name: "Lo contrario",
    shape: "Di el consejo que todos aceptan y recházalo.",
    example: "Todos dicen que publiques a diario. Publiqué una vez por semana durante un año y tripliqué el canal.",
    failsWhen: "Necesita pruebas en los 15 segundos siguientes o suena a llevar la contraria por llevarla.",
    match: [/\btodos (dicen|piensan|te dicen)\b/, /\b(esta|es) (totalmente )?(mal|equivocado)\b/, /\bnadie (te dice|habla de|cuenta)\b/],
  },
  {
    id: "revelacion",
    name: "La revelación",
    shape: "Promete que vas a enseñar algo concreto y enséñalo.",
    example: "Te voy a enseñar en pantalla el prompt exacto que escribió este vídeo.",
    failsWhen: "Tienes que enseñarlo pronto. Una revelación en el 8:00 es un abandono en el 1:00.",
    match: [/\bte voy a (ensenar|mostrar)\b/, /\b(aqui|este) (esta|es) (el|la|exactamente)\b/, /\ben pantalla\b/],
  },
  {
    id: "superlativo",
    name: "El superlativo",
    shape: "Lo mejor, lo peor o lo más rápido de una categoría.",
    example: "Esta es la forma más rápida de convertir un vídeo largo en treinta Shorts.",
    failsWhen: "Los superlativos son baratos. Gánatelo diciendo a qué supera.",
    match: [/\b(el|la|lo) (mejor|peor|unico|unica)\b/, /\b(mas rapida?|mas facil)\b/, /\bnumero uno\b/],
  },
  {
    id: "reloj",
    name: "El reloj",
    shape: "Pon un límite de tiempo al resultado.",
    example: "En los próximos seis minutos vas a tener el título, la miniatura y el guion de tu próximo vídeo.",
    failsWhen: "El tiempo tiene que ser verdad. Si te pasas, no se creerán tu próximo gancho.",
    match: [/\ben (los proximos )?\d+ (segundos|minutos|horas)\b/, /\bal final de este video\b/, /\ben menos de \d+\b/],
  },
  {
    id: "lo-probe",
    name: "Lo probé",
    shape: "Un experimento en primera persona con un coste dicho.",
    example: "Dejé que una IA llevara mi canal durante 30 días. No toqué ni una subida.",
    failsWhen: "Necesita un coste real (tiempo, dinero, riesgo) o no hay nada en juego.",
    match: [/\b(probe|gaste|teste|deje que|le di)\b/, /\bdurante \d+ (dias|semanas|meses)\b/, /\bpara que tu no tengas que\b/],
  },
  {
    id: "pregunta",
    name: "La pregunta",
    shape: "Haz la pregunta exacta que el espectador escribió en el buscador.",
    example: "¿Por qué tus vídeos mueren en el segundo 30 si el tema está bien?",
    failsWhen: "Tiene que ser la pregunta del espectador, no la tuya. Sácala de tus comentarios.",
    match: [/^¿?(por que|como|que|cuando|deberias|se puede|puedo|es)\b/, /\?\s*$/],
  },
  {
    id: "antes-despues",
    name: "Antes y después",
    shape: "Dos estados y un corte entre ellos.",
    example: "Esta era mi miniatura. Esta es ahora. Mismo vídeo, cuatro veces más clics.",
    failsWhen: "Solo funciona con algo visual. No lo uses en un vídeo solo de cámara.",
    match: [/\bantes\b.*\b(despues|ahora)\b/, /\besta era\b.*\besta es\b/, /\bantes (tenia|era|hacia)\b/],
  },
  {
    id: "desmontaje",
    name: "El desmontaje",
    shape: "Desarma algo real en público.",
    example: "Saqué los nueve vídeos de IA más vistos del mes y desmonté lo que tienen en común sus títulos.",
    failsWhen: "Di qué sacaste y cuántos. Desmontar un solo ejemplo es una anécdota.",
    match: [/\b(desmonte|desmontar|analice|analizo|analizar)\b/, /\bsaque los\b/, /\bpor dentro\b/],
  },
  {
    id: "combo",
    name: "El combo",
    shape: "Dos herramientas con nombre combinadas en un resultado.",
    example: "Claude más tu exportación de YouTube Studio te da el calendario de la semana en un solo prompt.",
    failsWhen: "Las dos herramientas tienen que tener nombre y el resultado tiene que necesitar ambas.",
    match: [/\b\w+ (mas|\+|y) \w+ (te da|=)\b/, /\bcombina(r|ndo)?\b/, /\bjuntos?\b/],
  },
  {
    id: "aviso",
    name: "El aviso",
    shape: "Un coste que el espectador está a punto de pagar.",
    example: "No subas otro vídeo hasta que revises este ajuste.",
    failsWhen: "Si el coste es pequeño el gancho es mentira. Resérvalo.",
    match: [/\bno (subas|publiques|empieces|compres|hagas)\b/, /\bantes de que\b/, /\bcuidado\b/],
  },
  {
    id: "lista",
    name: "La lista",
    shape: "Un conjunto contado, con el número en la primera frase.",
    example: "Siete cosas que haría distinto si abriera un canal en 2026.",
    failsWhen: "El número tiene que ser exacto y cada punto distinto de los demás.",
    match: [/^\d+ \w+/, /\b(aqui tienes|estas son|estos son) \d+\b/, /^(tres|cinco|siete|diez) \w+/],
  },
  {
    id: "recibo",
    name: "El recibo",
    shape: "Enseña la prueba primero y explica después.",
    example: "Esta es la página de analíticas. Este vídeo hizo el 40 % del tiempo de visualización del canal.",
    failsWhen: "Necesita una captura real. Un recibo descrito no es un recibo.",
    match: [/\beste es (el|mi)\b/, /\besta es (la|mi)\b/, /\bcaptura\b/, /\bprueba\b/],
  },
  {
    id: "dentro",
    name: "Desde dentro",
    shape: "Información de dentro de un sistema.",
    example: "YouTube te dice qué vídeos rinden menos de lo normal. Casi nadie abre ese informe.",
    failsWhen: "No digas tener acceso que no tienes.",
    match: [/\b(nadie|casi nadie|la mayoria) (sabe|abre|usa|conoce)\b/, /\boculto\b/, /\bescondid[oa]\b/],
  },
  {
    id: "imposible",
    name: "Lo imposible",
    shape: "Di algo que suena falso y demuéstralo.",
    example: "Puedes escribir, titular y programar una semana de vídeos sin abrir un solo editor.",
    failsWhen: "La prueba tiene que empezar antes de 20 segundos o parece clickbait.",
    match: [/\bsin (abrir|pagar|saber|gastar|programar|tocar)\b/, /\bnunca\b/, /\bgratis\b/, /\bcero\b/],
  },
  {
    id: "comparacion",
    name: "La comparación",
    shape: "Dos opciones con nombre y una gana.",
    example: "Escribí el mismo vídeo de tres formas. Una retuvo al 62 % y las otras dos no.",
    failsWhen: "Di en voz alta la opción que pierde. Una comparación sin perdedor es un anuncio.",
    match: [/\bvs\.?\b/, /\bcontra\b/, /\bcual (gana|es mejor)\b/],
  },
  {
    id: "origen",
    name: "El origen",
    shape: "De dónde salió de verdad un resultado.",
    example: "Todos los vídeos de este canal empiezan en el mismo archivo de 12 líneas. Aquí lo tienes.",
    failsWhen: "Funciona una vez por canal: es una revelación sobre ti.",
    match: [/\btodo (empieza|empezo)\b/, /\bla (verdadera )?razon\b/, /\bde donde sale\b/],
  },
  {
    id: "fecha-limite",
    name: "La fecha límite",
    shape: "Algo cambia en una fecha.",
    example: "El formato antiguo de descripción deja de importar este mes. Esto es lo que lo sustituye.",
    failsWhen: "Solo con una fecha real y comprobable. Es la forma más rápida de perder la confianza.",
    match: [/\b(esta|la proxima) (semana)\b/, /\b(este|el proximo) (mes|ano)\b/, /\bva a cambiar\b/, /\bya no\b/],
  },
  {
    id: "directo",
    name: "A ti directamente",
    shape: "Nombra al espectador exacto en las seis primeras palabras.",
    example: "Si tienes menos de mil suscriptores, este es el único vídeo que necesitas esta semana.",
    failsWhen: "Concreto gana a amplio. 'Si haces vídeos' no le habla a nadie.",
    match: [/^si (tienes|eres|usas|quieres)\b/, /\bpara (todos|cualquiera|la gente) (los )?que\b/, /\bsi estas\b/],
  },
];

const strip = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

const words = (t: string) => strip(t).match(/[a-z0-9%$.,']+/g) ?? [];

const FILLER = new Set(["basicamente", "literalmente", "realmente", "muy", "pues", "bueno", "osea", "hola", "chicos", "bienvenidos", "hoy", "video", "suscribete", "canal", "tipo"]);
const VAGUE = new Set(["increible", "brutal", "loco", "locura", "enorme", "masivo", "definitivo", "secreto", "poderoso", "potente", "revolucionario", "alucinante", "epico", "perfecto", "impresionante", "mejor"]);
const CONCRETE = /\b(\d[\d.,]*\s?(%|k|m|x|€|\$)?|\$\d|\d+\s?(segundo|minuto|hora|dia|semana|mes|ano)s?)\b/gi;
const YOU = /\b(tu|tus|te|ti|tienes|puedes|estas|quieres|vas|sabes|haces|usted)\b/gi;
const STAKE = /\b(pierdes|perder|perdiendo|perdi|desperdicias|tirando|dejas|fracasa|fallar|cuesta|costo|riesgo|antes|nunca|muere|mueren|ruina|multa|caro)\b/gi;
const CURIOSITY = /\b(por que|como|que|cual|hasta|antes|pero|nadie|casi|excepto|razon|realmente|resulta)\b/gi;

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
const count = (re: RegExp, t: string) => (strip(t).match(re) ?? []).length;

function specificity(t: string) {
  const w = words(t);
  if (!w.length) return 0;
  const nums = count(CONCRETE, t);
  const vague = w.filter((x) => VAGUE.has(x)).length;
  const filler = w.filter((x) => FILLER.has(x)).length;
  const named = t.split(/\s+/).slice(1).filter((x) => /^\p{Lu}/u.test(x)).length;
  return clamp(34 + nums * 22 - vague * 16 - filler * 5 + Math.min(18, named * 6));
}
function address(t: string) {
  const first = YOU.test(strip(t.split(/\s+/).slice(0, 6).join(" "))) ? 30 : 0;
  YOU.lastIndex = 0;
  return clamp(26 + count(YOU, t) * 20 + first);
}
function stakes(t: string) {
  CONCRETE.lastIndex = 0;
  return clamp(22 + count(STAKE, t) * 26 + (CONCRETE.test(t) ? 14 : 0));
}
function curiosity(t: string) {
  const q = /\?\s*$/.test(t.trim()) ? 18 : 0;
  const closed = /\b(porque|asi que|lo que significa)\b/.test(strip(t)) ? -18 : 0;
  return clamp(24 + count(CURIOSITY, t) * 17 + q + closed);
}
function brevity(t: string) {
  const n = words(t).length;
  if (!n) return 0;
  if (n >= 9 && n <= 28) return 100; // en español hacen falta algo más de palabras
  if (n < 9) return Math.max(30, 100 - (9 - n) * 11);
  return Math.max(10, 100 - (n - 28) * 7);
}

export const HOOK_PROPS = {
  specificity: { label: "Concreción", fix: "cambia un adjetivo por un número, un nombre o una fecha" },
  address: { label: "Te habla a ti", fix: "di «tú» en las seis primeras palabras" },
  stakes: { label: "Qué se juega", fix: "di qué le cuesta seguir haciéndolo como ahora" },
  curiosity: { label: "Curiosidad", fix: "quita la mitad de la frase que se responde sola" },
  brevity: { label: "Brevedad", fix: "entre 9 y 28 palabras: léelo en voz alta y para donde te quedes sin aire" },
} as const;

export type HookProp = keyof typeof HOOK_PROPS;

export interface HookScore {
  hook: string;
  props: Record<HookProp, number>;
  verdict: number;
  band: "FUERTE" | "VALE" | "DÉBIL";
  formula: string;
  weakest: HookProp;
  fix: string;
}

export function scoreHook(hook: string): HookScore {
  const t = hook.trim();
  const props: Record<HookProp, number> = {
    specificity: specificity(t),
    address: address(t),
    stakes: stakes(t),
    curiosity: curiosity(t),
    brevity: brevity(t),
  };
  const vals = Object.values(props);
  const verdict = Math.round(0.6 * (vals.reduce((a, b) => a + b, 0) / vals.length) + 0.4 * Math.min(...vals));
  const norm = strip(t);
  let formula = "Sin fórmula (suele ser un resumen, no un gancho)";
  let hits = 0;
  for (const f of HOOK_FORMULAS) {
    const n = f.match.filter((re) => re.test(norm)).length;
    if (n > hits) {
      hits = n;
      formula = f.name;
    }
  }
  const weakest = (Object.keys(props) as HookProp[]).reduce((a, b) => (props[b] < props[a] ? b : a));
  return {
    hook: t,
    props,
    verdict,
    band: verdict >= 72 ? "FUERTE" : verdict >= 55 ? "VALE" : "DÉBIL",
    formula,
    weakest,
    fix: HOOK_PROPS[weakest].fix,
  };
}

/** Resumen de las fórmulas para dárselo a la IA. */
export function formulasForPrompt(): string {
  return HOOK_FORMULAS.map((f) => `- ${f.name}: ${f.shape} Ej.: "${f.example}" Falla si: ${f.failsWhen}`).join("\n");
}
