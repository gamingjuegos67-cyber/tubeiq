<p align="center">
  <img src="docs/banner.svg" alt="TubeIQ — Herramientas SEO para YouTube" width="100%" />
</p>

# TubeIQ 📺

Herramientas SEO para creadores de YouTube, al estilo vidIQ: investiga
keywords, optimiza tus vídeos, analiza a la competencia y sigue las
estadísticas de tu canal.

<p align="center">
  <img src="docs/screenshot-dashboard.png" alt="Dashboard de TubeIQ con estadísticas reales de un canal" width="90%" />
</p>

## Funcionalidades

- **🔍 Investigación de keywords** — busca un tema y obtén variantes con
  volumen estimado, competencia y puntuación de oportunidad.
- **🚀 Optimizador de vídeos** — pega título, descripción y etiquetas y
  recibe una puntuación SEO en vivo con 13 comprobaciones y consejos.
- **🎯 Análisis de competidores** — estadísticas de cualquier canal, sus
  vídeos recientes y las etiquetas que más usa.
- **📊 Dashboard de canal** — suscriptores, vistas, gráfica de los últimos
  30 días y vídeos con mejor rendimiento.

## Instalación paso a paso

### 1. Requisitos previos

| Herramienta | Versión mínima | Comprobar con |
|---|---|---|
| [Node.js](https://nodejs.org/) | 18.18 (recomendado 20+) | `node --version` |
| npm (viene con Node) | 9+ | `npm --version` |
| [Git](https://git-scm.com/) | cualquiera reciente | `git --version` |

### 2. Clonar el repositorio

```bash
git clone https://github.com/gamingjuegos67-cyber/tubeiq.git
cd tubeiq
```

### 3. Instalar dependencias

```bash
npm install
```

### 4. Arrancar en modo desarrollo

```bash
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000) en tu navegador.

> **💡 Sin configurar nada, la app ya funciona** con datos de ejemplo
> (deterministas: la misma búsqueda siempre da los mismos resultados).
> Verás un aviso ámbar en cada página indicándolo.

### 5. (Opcional) Conectar datos reales de YouTube

1. Entra en [Google Cloud Console](https://console.cloud.google.com/) y crea
   un proyecto (gratis).
2. En **APIs y servicios → Biblioteca**, busca **YouTube Data API v3** y
   pulsa **Habilitar**.
3. En **APIs y servicios → Credenciales**, pulsa
   **Crear credenciales → Clave de API** y copia la clave.
4. Copia el archivo de ejemplo y edítalo:

   ```bash
   # Windows (PowerShell)
   Copy-Item .env.example .env.local

   # macOS / Linux
   cp .env.example .env.local
   ```

5. Abre `.env.local` y rellena tus valores:

   ```bash
   YOUTUBE_API_KEY=tu_clave_aqui
   YOUTUBE_CHANNEL_ID=UCxxxxxxxxxxxxxxxxxxxxxx   # opcional, para el dashboard
   ```

   > Para encontrar tu Channel ID: YouTube Studio → Configuración → Canal →
   > Configuración avanzada, o en [esta página](https://www.youtube.com/account_advanced).

6. Reinicia el servidor (`Ctrl+C` y de nuevo `npm run dev`). Los avisos de
   "datos de ejemplo" desaparecerán.

> ⚠️ **Nunca pongas tu clave en `.env.example` ni la subas a git.**
> `.env.local` ya está incluido en `.gitignore`.

### 6. (Opcional) Compilar para producción

```bash
npm run build
npm start
```

## Cuota de la API

La cuota gratuita de la YouTube Data API es de **10.000 unidades/día**:

| Acción | Coste aproximado |
|---|---|
| Búsqueda de keywords | ~800 unidades (8 variantes × 100) |
| Análisis de un competidor | ~103 unidades |
| Cargar el dashboard | ~3 unidades |

## Limitaciones conocidas

- La YouTube Data API **no expone volúmenes de búsqueda reales**; TubeIQ los
  estima a partir de las vistas del top 10 de resultados (vidIQ también usa
  heurísticas propias).
- Las series diarias del dashboard requieren la YouTube Analytics API con
  OAuth; con solo la API key se muestran series aproximadas.

## Stack

- [Next.js 16](https://nextjs.org) (App Router) + TypeScript
- [Tailwind CSS 4](https://tailwindcss.com)
- YouTube Data API v3 (opcional)

## Estructura

```
app/
  page.tsx              # Dashboard del canal
  keywords/page.tsx     # Investigación de keywords
  optimizer/page.tsx    # Optimizador SEO de vídeos
  competitors/page.tsx  # Análisis de competidores
  api/                  # Rutas de API (keywords, competitors, dashboard)
components/             # Sidebar, gráficas, tablas, anillo de puntuación
lib/
  youtube.ts            # Capa de datos: API real o mock según .env
  mock.ts               # Datos simulados deterministas
  seo.ts                # Lógica de puntuación SEO (13 comprobaciones)
docs/                   # Banner y capturas para este README
```
