export type Block =
  | { type: "p"; text: string }
  | { type: "h2"; text: string }
  | { type: "h3"; text: string }
  | { type: "ul"; items: string[] }
  | { type: "ol"; items: string[] }
  | { type: "tip"; title: string; text: string }
  | { type: "code"; text: string }
  | { type: "video"; id: string; title: string; vertical?: boolean };

export type Post = {
  slug: string;
  title: string;
  description: string;
  date: string; // ISO yyyy-mm-dd
  readingMinutes: number;
  tags: string[];
  videoId: string;
  body: Block[];
  faq?: { q: string; a: string }[];
};

export const POSTS: Post[] = [
  {
    slug: "ia-sin-internet-pendrive-8gb",
    title: "IA sin internet en cualquier PC con un pendrive de 8 GB (gratis y privada)",
    description:
      "Lleva una inteligencia artificial en tu llavero: con llamafile y el modelo Qwen3-4B puedes chatear con una IA sin wifi, sin suscripción y sin instalar nada. Guía paso a paso.",
    date: "2026-12-02",
    readingMinutes: 6,
    tags: ["IA local", "IA gratis", "llamafile", "Qwen3", "Privacidad"],
    videoId: "MKirp4x8ASc",
    body: [
      {
        type: "p",
        text: "¿Te imaginas desconectar el wifi y que tu inteligencia artificial siga respondiendo? No es magia ni un truco de edición: hoy es posible llevar una IA completa dentro de un pendrive de 8 GB y usarla en casi cualquier computadora, sin internet, sin cuentas y sin pagar ni un solo mes de suscripción.",
      },
      {
        type: "p",
        text: "En el video de hoy te lo muestro en vivo, y en este artículo te dejo el resumen paso a paso para que lo tengas a mano mientras lo montas.",
      },
      { type: "video", id: "MKirp4x8ASc", title: "IA sin internet en cualquier PC con un pendrive de 8 GB" },
      { type: "h2", text: "¿Por qué querrías una IA sin internet?" },
      {
        type: "ul",
        items: [
          "Privacidad total: tus preguntas y documentos no salen de tu computadora. Nada se envía a servidores externos.",
          "Funciona en cualquier lugar: en el avión, en una zona sin cobertura o en una PC del trabajo sin acceso a ChatGPT.",
          "Gratis para siempre: no hay planes, límites de mensajes ni tarjetas de crédito.",
          "Portátil: la conectas en otra PC y en segundos tienes tu asistente listo.",
        ],
      },
      { type: "h2", text: "Lo que necesitas" },
      {
        type: "ul",
        items: [
          "Un pendrive de 8 GB o más (mejor si es USB 3.0, carga el modelo mucho más rápido).",
          "llamafile: un proyecto de código abierto que empaqueta el motor de IA en un solo archivo ejecutable que corre en Windows, macOS y Linux.",
          "Un modelo ligero como Qwen3-4B en formato GGUF cuantizado (unos 2,5 GB). Es pequeño pero sorprendentemente bueno para redactar, resumir y explicar.",
          "Una PC con al menos 8 GB de RAM. No necesitas tarjeta gráfica.",
        ],
      },
      { type: "h2", text: "Paso a paso" },
      { type: "h3", text: "1. Prepara el pendrive" },
      {
        type: "p",
        text: "Crea una carpeta llamada IA en tu pendrive. Si piensas usar modelos de más de 4 GB en el futuro, formatéalo en exFAT: el formato FAT32 no admite archivos mayores de 4 GB y la copia fallaría sin una explicación clara.",
      },
      { type: "h3", text: "2. Descarga llamafile y el modelo" },
      {
        type: "p",
        text: "Desde la página oficial del proyecto llamafile en GitHub descarga el ejecutable, y desde Hugging Face descarga Qwen3-4B en formato GGUF (busca una versión Q4_K_M, que equilibra calidad y tamaño). Copia ambos archivos a la carpeta IA del pendrive. Esta es la única vez que necesitas internet.",
      },
      { type: "h3", text: "3. Ejecútalo en Windows" },
      {
        type: "p",
        text: "Cambia el nombre del ejecutable para que termine en .exe (por ejemplo, llamafile.exe). Luego abre una terminal dentro de la carpeta del pendrive y arranca el modelo así:",
      },
      { type: "code", text: "llamafile.exe -m Qwen3-4B-Q4_K_M.gguf" },
      { type: "h3", text: "4. Ejecútalo en macOS o Linux" },
      { type: "p", text: "Dale permiso de ejecución una sola vez y lánzalo con el mismo comando:" },
      { type: "code", text: "chmod +x llamafile\n./llamafile -m Qwen3-4B-Q4_K_M.gguf" },
      { type: "h3", text: "5. Chatea con tu IA" },
      {
        type: "p",
        text: "En unos segundos se abrirá en tu navegador una interfaz de chat en http://localhost:8080. Ahora haz la prueba de fuego: desactiva el wifi y pregúntale algo. Seguirá respondiendo, porque todo corre en tu propia máquina.",
      },
      {
        type: "tip",
        title: "Truco para que vaya más rápido",
        text: "Si la PC tiene poca RAM, cierra el navegador con muchas pestañas y otros programas pesados antes de arrancar. Y si el pendrive es lento, copia la carpeta al escritorio: la primera carga será mucho más ágil.",
      },
      { type: "h2", text: "¿Qué puedes hacer con ella?" },
      {
        type: "ul",
        items: [
          "Redactar correos, publicaciones y descripciones para tus videos.",
          "Resumir textos largos o explicarte un tema paso a paso.",
          "Pedir ideas de contenido, títulos y guiones sin depender de una conexión.",
          "Practicar idiomas o repasar para un examen en cualquier lugar.",
        ],
      },
      {
        type: "p",
        text: "Eso sí: un modelo de 4B no reemplaza del todo a ChatGPT o Claude en tareas muy complejas, y no conoce noticias recientes porque no navega por internet. Para el día a día, en cambio, es una alternativa gratis y privada que te va a sorprender.",
      },
      { type: "h2", text: "La prueba en 2 minutos" },
      {
        type: "p",
        text: "Si quieres ver el momento exacto en que apago el internet y la IA sigue respondiendo, aquí tienes el short:",
      },
      { type: "video", id: "kx-kwfstlds", title: "Apagué el internet y esta IA siguió respondiendo", vertical: true },
      { type: "h2", text: "Conclusión" },
      {
        type: "p",
        text: "Con un pendrive de 8 GB, llamafile y Qwen3-4B tienes una inteligencia artificial portátil, privada y gratis que funciona sin internet. Mira el video completo, cuéntame en los comentarios en qué PC la probaste y suscríbete para no perderte la próxima automatización con IA.",
      },
    ],
    faq: [
      {
        q: "¿Funciona en una PC sin tarjeta gráfica?",
        a: "Sí. llamafile usa el procesador cuando no hay GPU. Con 8 GB de RAM, un modelo de 4B responde a una velocidad cómoda para chatear.",
      },
      {
        q: "¿Es realmente gratis?",
        a: "Sí. llamafile es de código abierto y Qwen3-4B se distribuye con licencia abierta. Solo necesitas internet para la descarga inicial.",
      },
      {
        q: "¿Mis datos se envían a algún servidor?",
        a: "No. El modelo se ejecuta por completo en tu computadora; puedes comprobarlo desconectando el wifi.",
      },
      {
        q: "¿Puedo usar un modelo más grande?",
        a: "Sí, si tu PC tiene más RAM. Formatea el pendrive en exFAT para poder copiar archivos de más de 4 GB.",
      },
    ],
  },
];

export function getPost(slug: string) {
  return POSTS.find((p) => p.slug === slug);
}

export function formatPostDate(iso: string) {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("es-ES", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}
