# Subir TubeIQ a Vercel

La web funciona con el PC apagado y desde cualquier sitio. El PC y la web
pueden compartir los mismos datos.

| | En tu PC | En Vercel |
|---|---|---|
| Modelo de IA | Gemini o Claude | Gemini |
| Datos | Archivos en `data/` o base en línea | Base en línea (Upstash Redis) |
| Contraseña | Opcional | Obligatoria |

## 1. Crear el proyecto

1. Entra en [vercel.com](https://vercel.com) con tu cuenta de GitHub.
2. **Add New → Project**, elige el repositorio `tubeiq` y pulsa **Import**.
3. Antes de desplegar, abre **Environment Variables** y añade estas. Copia los
   valores de tu `.env.local`; nunca los pongas en GitHub ni en un chat.

| Variable | Valor |
|---|---|
| `APP_PASSWORD` | La contraseña para entrar, de 10 caracteres o más. Que no la uses en otro sitio |
| `YOUTUBE_API_KEY` | La de tu `.env.local` |
| `YOUTUBE_CHANNEL_ID` | El de tu `.env.local` |
| `GEMINI_API_KEY` | La de tu `.env.local` |
| `GOOGLE_CLIENT_ID` | El de tu `.env.local` |
| `GOOGLE_CLIENT_SECRET` | El de tu `.env.local` |
| `APP_TIMEZONE` | Tu zona horaria. Si no la pones, `America/Bogota` |

4. Pulsa **Deploy**.

## 2. Conectar la base de datos

1. En el proyecto, abre **Storage** y añade **Upstash for Redis** con el plan
   gratuito.
2. Conéctala a este proyecto. Vercel añade solo `KV_REST_API_URL` y
   `KV_REST_API_TOKEN`.
3. En **Deployments**, vuelve a desplegar la última versión (**Redeploy**) para
   que las tenga en cuenta.

## 3. Pasar tus datos y compartirlos con el PC

1. Copia `KV_REST_API_URL` y `KV_REST_API_TOKEN` a tu `.env.local`.
2. Cierra TubeIQ en el PC y ejecuta en la carpeta del proyecto:

   ```bash
   npm run subir-datos
   ```

   No sustituye nada que ya esté en línea. Para sustituirlo, usa
   `npm run subir-datos -- --reemplazar`.
3. Abre TubeIQ de nuevo. Desde ahora el PC y la web usan los mismos datos. Los
   archivos de `data/` se quedan como copia de ese día.

Para volver a guardar solo en el PC, borra esas dos líneas de `.env.local`.

## 4. Conectar Google

En [Google Cloud → Credenciales](https://console.cloud.google.com/apis/credentials),
abre tu cliente OAuth y añade a **URI de redireccionamiento autorizados**:

```
https://TU-PROYECTO.vercel.app/api/auth/google/callback
```

Después entra en la web y conecta tu cuenta. Se hace una vez en cada
dispositivo. Mientras tu app de Google esté en «Prueba», hay que repetirlo cada
7 días.

## 5. Actualizar

Cada `git push` a `main` actualiza la web sola. Si algo sale mal, en
**Deployments** puedes volver a una versión anterior.

## Ten en cuenta

- El plan gratuito de Vercel es para uso personal. Si tu canal genera ingresos,
  revisa [sus condiciones](https://vercel.com/docs/plans/hobby).
- «Crear todo el curso» avanza en la web mientras tengas el curso abierto. Si
  sales, termina la lección en marcha y a veces la siguiente, y continúa al
  volver.
- Si cambias `APP_PASSWORD`, vuelve a desplegar. Se cierran todas las sesiones.
