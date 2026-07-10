# TubeIQ 📺

Herramientas SEO para creadores de YouTube, al estilo vidIQ: investiga
keywords, optimiza tus vídeos, analiza a la competencia y sigue las
estadísticas de tu canal.

## Funcionalidades

- **🔍 Investigación de keywords** — busca un tema y obtén variantes con
  volumen estimado, competencia y puntuación de oportunidad.
- **🚀 Optimizador de vídeos** — pega título, descripción y etiquetas y
  recibe una puntuación SEO en vivo con 13 comprobaciones y consejos.
- **🎯 Análisis de competidores** — estadísticas de cualquier canal, sus
  vídeos recientes y las etiquetas que más usa.
- **📊 Dashboard de canal** — suscriptores, vistas, gráfica de los últimos
  30 días y vídeos con mejor rendimiento.

## Empezar

```bash
npm install
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000).

**Sin configurar nada, la app funciona con datos de ejemplo** (deterministas,
la misma búsqueda siempre da los mismos resultados), ideal para desarrollo.

## Conectar datos reales de YouTube

1. Entra en [Google Cloud Console](https://console.cloud.google.com/) y crea
   un proyecto (gratis).
2. En **APIs y servicios → Biblioteca**, busca **YouTube Data API v3** y
   actívala.
3. En **APIs y servicios → Credenciales**, crea una **clave de API**.
4. Copia `.env.example` a `.env.local` y pega tu clave:

```bash
YOUTUBE_API_KEY=tu_clave_aqui
YOUTUBE_CHANNEL_ID=UCxxxxxxxxxxxxxxxxxxxxxx   # opcional, para el dashboard
```

5. Reinicia el servidor (`npm run dev`). Las páginas dejarán de mostrar el
   aviso de "datos de ejemplo".

> La cuota gratuita es de 10.000 unidades/día. Cada búsqueda de keywords
> consume ~800 unidades (8 variantes × búsqueda de 100 unidades).

### Limitaciones conocidas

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
```
