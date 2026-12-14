<p align="center">
  <img src="docs/banner.svg" alt="TubeIQ — Herramientas SEO para YouTube" width="100%" />
</p>

# TubeIQ 📺

Herramientas SEO y de análisis para creadores de YouTube, al estilo vidIQ,
pero basadas en **los datos reales de tu propio canal**: qué títulos te
funcionan, qué vídeos superan tu media, qué búsquedas te traen vistas, dónde
abandona la gente cada vídeo y qué publicar después, con un asistente de IA
gratuito.

<p align="center">
  <img src="docs/screenshot-dashboard.png" alt="Dashboard de TubeIQ con estadísticas reales de un canal" width="90%" />
</p>

## Funcionalidades

### 📊 Dashboard
Suscriptores, vistas, **vistas diarias reales** de los últimos 30 días (con
YouTube Analytics) y tus vídeos con mejor rendimiento.

### 🧠 Análisis del canal
- **Patrones de contenido**: compara tus mejores y peores vídeos y te dice qué
  rasgos de título suben tus vistas (mayúsculas, números, preguntas,
  longitud…), las palabras que mejor y peor funcionan, la mejor duración,
  día y hora de publicación, y los títulos repetidos.
- **Atípicos**: cada vídeo puntuado como *vistas ÷ mediana de tus 30 vídeos
  más cercanos del mismo tipo* (largo, Short o directo), para comparar vídeos
  antiguos y recientes en igualdad.
- **Búsquedas reales**: las búsquedas de YouTube que te traen vistas (7, 28,
  90 o 365 días).
- **Tráfico**: de dónde vienen las vistas del canal (búsqueda, sugeridos,
  Shorts, externas…).

### 🎬 Página de cada vídeo
Curva de **retención** con lecturas automáticas (cuánta gente sigue a los
30 s, la mayor caída, el momento que más se repite, comparación con vídeos
similares de YouTube), duración media vista, horas, suscriptores ganados,
fuentes de tráfico y búsquedas que llevan a ese vídeo.

### 💡 Investigar nicho
- **Lo que la gente busca**: unas 150 búsquedas reales del autocompletado de
  YouTube a partir de un tema, sin gastar cuota, con filtros de preguntas,
  búsquedas que aún no cubre ningún vídeo tuyo y búsquedas que ya te traen
  vistas.
- **Competencia por búsqueda**: quién ocupa el top 20, nota de 0 a 100 y qué
  canales pequeños consiguen posicionar.
- **Vídeos que están explotando** en un tema (últimos 90 días), ordenados por
  cuánto superan lo normal en su canal.

### 🔍 Keywords y 🚀 Optimizador
Puntuación SEO en vivo con 13 comprobaciones. El optimizador carga
cualquiera de tus vídeos publicados, propone como keyword la búsqueda que
más vistas le trae y te dice qué encaja con los patrones de tu canal.

### ✨ Asistente IA (Gemini, plan gratuito)
La IA recibe un resumen real de tu canal (atípicos, patrones, búsquedas,
tráfico) y responde citando tus datos:
- **Coach**: diagnóstico y 5 acciones ordenadas por impacto, con el dato que
  justifica cada una, y tus 3 próximos vídeos.
- **Ideas de vídeo**: 10 ideas con título, formato, búsqueda objetivo y
  frase de gancho.
- **Títulos**: 10 opciones puntuadas según los rasgos que funcionan en tu
  canal.
- **Descripción**: texto optimizado, etiquetas, hashtags y comentario fijado.

### 🎯 Competidores
Sigue **todos los canales que quieras**, con una foto diaria de sus
estadísticas para ver su crecimiento a 7 y 30 días, comparado con el tuyo, y
sus vídeos recientes que están funcionando (atípico y vistas por hora).

## Instalación paso a paso

### 1. Requisitos previos

| Herramienta | Versión mínima | Comprobar con |
|---|---|---|
| [Node.js](https://nodejs.org/) | 20.9 | `node --version` |
| npm (viene con Node) | 9+ | `npm --version` |
| [Git](https://git-scm.com/) | cualquiera reciente | `git --version` |

### 2. Clonar e instalar

```bash
git clone https://github.com/gamingjuegos67-cyber/tubeiq.git
cd tubeiq
npm install
```

### 3. Arrancar en modo desarrollo

```bash
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000) en tu navegador. Si el
puerto 3000 está ocupado, Next.js usará el 3001: fíjate en la dirección que
muestra la terminal.

> **💡 Sin configurar nada, la app ya funciona** con datos de ejemplo.
> Verás un aviso ámbar en las páginas que los usan.

### 4. Crear el archivo de configuración

```bash
# Windows (PowerShell)
Copy-Item .env.example .env.local

# macOS / Linux
cp .env.example .env.local
```

Cada vez que cambies `.env.local`, reinicia el servidor (`Ctrl+C` y de
nuevo `npm run dev`).

> ⚠️ **Nunca pongas tus claves en `.env.example` ni las subas a git.**
> `.env.local` ya está incluido en `.gitignore`.

### 5. Conectar tu canal (YouTube Data API)

Necesario para todo lo que usa datos reales.

1. Entra en [Google Cloud Console](https://console.cloud.google.com/) y crea
   un proyecto (gratis).
2. En **APIs y servicios → Biblioteca**, habilita **YouTube Data API v3**.
3. En **APIs y servicios → Credenciales**, pulsa
   **Crear credenciales → Clave de API**. Te recomendamos restringirla a la
   YouTube Data API v3.
4. Rellena en `.env.local`:

   ```bash
   YOUTUBE_API_KEY=tu_clave_aqui
   YOUTUBE_CHANNEL_ID=UCxxxxxxxxxxxxxxxxxxxxxx
   ```

   > Tu Channel ID está en YouTube Studio → Configuración → Canal →
   > Configuración avanzada, o en [esta página](https://www.youtube.com/account_advanced).

### 6. (Recomendado) Conectar YouTube Analytics

Activa las vistas diarias reales, las búsquedas que te traen vistas, la
retención, el tráfico y los datos privados que usa el asistente IA.

1. En el mismo proyecto de Google Cloud, habilita **YouTube Analytics API**.
2. En **Google Auth Platform** (pantalla de consentimiento de OAuth):
   - Tipo de usuario: **Externo**.
   - En **Público → Usuarios de prueba**, añade la cuenta de Google de tu
     canal.
3. En **Clientes → Crear cliente**, elige **Aplicación web** y añade en
   **URI de redireccionamiento autorizados** (no en "Orígenes JavaScript"):

   ```
   http://localhost:3000/api/auth/google/callback
   http://localhost:3001/api/auth/google/callback
   ```

4. Copia el ID de cliente y el secreto en `.env.local`:

   ```bash
   GOOGLE_CLIENT_ID=xxxxxxxx.apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=GOCSPX-xxxxxxxx
   ```

5. Reinicia la app y pulsa **Conectar YouTube Analytics** en el Dashboard.

> Mientras la app de Google esté en modo **Prueba**, Google caduca la
> conexión a los 7 días: TubeIQ te avisará y solo tendrás que volver a pulsar
> Conectar. La sesión se guarda en una cookie de tu navegador, no en un
> servidor.

### 7. (Opcional) Activar el asistente IA con Gemini

1. Crea una clave gratis en
   [Google AI Studio](https://aistudio.google.com/apikey).
2. Añádela a `.env.local`:

   ```bash
   GEMINI_API_KEY=tu_clave_aqui
   ```

Por defecto usa `gemini-flash-latest` para coach, ideas y títulos (de 30 a
60 s por respuesta) y `gemini-flash-lite-latest` para descripciones (unos
segundos). Si el modelo principal está saturado o agotas su cupo, TubeIQ usa
el rápido automáticamente. Puedes cambiarlos con `GEMINI_MODEL` y
`GEMINI_FAST_MODEL`.

> En el plan gratuito, Google puede usar lo que se envía (títulos y
> estadísticas de tu canal) para mejorar sus productos.

### 8. (Opcional) Compilar para producción

```bash
npm run build
npm start
```

## Cuota de la YouTube Data API

La cuota gratuita es de **10.000 unidades al día** y se renueva a
medianoche (hora del Pacífico). TubeIQ guarda en memoria los resultados para
no repetir consultas.

| Acción | Coste aproximado | Caché |
|---|---|---|
| Cargar el dashboard o la página de un vídeo | 1–3 unidades | 5 min |
| Análisis del canal (todos tus vídeos) | ~2 unidades por cada 50 vídeos | 30 min |
| Ideas de búsquedas (autocompletado) | **0** | 6 h |
| Competencia de una búsqueda o vídeos que explotan | ~102 unidades | 6 h |
| Página de competidores | ~3 unidades por canal | 30 min |
| Seguir un competidor por @handle o enlace | 1 unidad | — |
| Seguir un competidor por nombre (búsqueda) | ~100 unidades | — |
| Búsqueda en Keywords | ~800 unidades (8 variantes × 100) | 5 min |

YouTube Analytics y Gemini tienen sus propias cuotas, aparte de esta.

## Datos locales

- **`.env.local`**: tus claves. Nunca se sube a git.
- **`data/competitors.json`**: los competidores que sigues y su historial
  diario. Se guarda en tu PC y está en `.gitignore`. La foto de cada día se
  toma cuando abres la página de Competidores, así que el crecimiento
  aparece a partir del segundo día que la abras.

## Limitaciones conocidas

- La YouTube Data API **no da volúmenes de búsqueda reales**. La
  popularidad del autocompletado es relativa y la puntuación de Keywords es
  una estimación.
- La búsqueda de YouTube no permite filtrar por idioma de forma estricta:
  en "Vídeos que están explotando" pueden salir vídeos en inglés.
- El autocompletado es un servicio no oficial de Google y puede cambiar o
  limitar peticiones.
- Las horas de publicación del análisis se calculan con la zona horaria del
  ordenador donde corre TubeIQ.

## Stack

- [Next.js 16](https://nextjs.org) (App Router) + TypeScript + React 19
- [Tailwind CSS 4](https://tailwindcss.com)
- YouTube Data API v3 y YouTube Analytics API v2 (OAuth)
- Gemini API (Google AI Studio)

## Estructura

```
app/
  page.tsx                 # Dashboard
  channel/page.tsx         # Análisis: patrones, atípicos, búsquedas, tráfico
  video/[id]/page.tsx      # Retención, tráfico y búsquedas de un vídeo
  research/page.tsx        # Investigar nicho
  keywords/page.tsx        # Investigación de keywords
  optimizer/page.tsx       # Optimizador SEO de vídeos
  assistant/page.tsx       # Asistente IA
  competitors/page.tsx     # Competidores con historial
  api/                     # Rutas de API (auth de Google, canal, vídeo, IA…)
components/                # Sidebar, gráficas (retención, tráfico, sparkline)
lib/
  youtube.ts               # YouTube Data API (o datos de ejemplo)
  youtube-analytics.ts     # YouTube Analytics: series, retención, tráfico
  google-auth.ts           # OAuth de Google
  channel-videos.ts        # Todos tus vídeos con puntuación de atípico
  patterns.ts              # Patrones de contenido
  keyword-ideas.ts         # Autocompletado de YouTube
  niche.ts                 # Competencia y vídeos atípicos de un tema
  competitors.ts           # Competidores e historial diario
  ai.ts                    # Cliente de Gemini
  ai-context.ts            # Resumen del canal para la IA
  ai-tasks.ts              # Coach, ideas, títulos y descripción
  seo.ts                   # Puntuación SEO (13 comprobaciones)
docs/                      # Banner y capturas para este README
```
