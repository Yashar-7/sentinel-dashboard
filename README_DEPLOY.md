# Cómo subir Sentinel a Vercel

La carpeta que se sube es solo `dashboard/`. Ahí está la pantalla: el ojo, `index.html`, `app.js`, `manifest.json`, los íconos y este archivo.

No subas la carpeta de arriba. Ahí están `main.py`, `.env` y WhatsApp. Eso no va a GitHub ni a Vercel.

Esta pantalla funciona sola en el celular, sin la PC. El ojo, la voz, el micrófono y la cámara salen del navegador. No pide WhatsApp, llamadas ni notificaciones.

En el celular: Chrome → link → **ACTIVAR SENTINEL** → Permitir micrófono y cámara. Después se habla: «Sentinel», «Abrí la cámara», «Apagá la cámara», «Leeme un salmo», «Dormite». Un WhatsApp se abre con wa.me para que la persona toque enviar.

## 1. Subir la carpeta a GitHub

1. Entrá a [github.com](https://github.com) e iniciá sesión.
2. Tocá **New repository**.
3. Poné un nombre, por ejemplo `sentinel-pantalla`. Dejalo privado si querés. Tocá **Create repository**.
4. En la compu, abrí la carpeta `dashboard` (la que tiene `index.html`).
5. Subí el contenido de esa carpeta al repositorio. Si GitHub te muestra **uploading an existing file**, arrastrá los archivos de `dashboard`. Tiene que verse `index.html` en la raíz del repo, no una carpeta `dashboard` adentro de otra.

## 2. Conectar ese repo en Vercel

1. Entrá a [vercel.com](https://vercel.com) e iniciá sesión con GitHub.
2. Tocá **Add New…** y después **Project**.
3. Elegí el repositorio `sentinel-pantalla` y tocá **Import**.
4. En **Framework Preset** dejá **Other**.
5. **Root Directory** dejalo en `.` porque el repo ya es la carpeta `dashboard`.
6. En **Environment Variables** agregá `GEMINI_API_KEY` con el mismo valor que en el `.env` de la PC. No la escribas en el código ni en GitHub.
7. Tocá **Deploy**.

## 3. El link

Cuando termina, Vercel muestra un link como `https://sentinel-pantalla.vercel.app`. Ese es el link. Se copia con el botón **Visit** o copiando la dirección del navegador.

## 4. En el celular de tu suegra

1. Abrí ese link con Chrome.
2. Tocá el menú de Chrome (los tres puntos).
3. Tocá **Agregar a pantalla principal** (o **Instalar aplicación**).
4. Confirmá. Queda un ícono que dice **Sentinel**.
5. La próxima vez se abre tocando ese ícono. No hace falta Play Store.

En iPhone: abrí el link con Safari, tocá Compartir y después **Agregar a inicio**.
