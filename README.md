# Estación meteorológica IALMUDVA4

**📱 [Descargar la app Android (estacion.apk)](https://github.com/cocute/Estacion-Almudevar/releases/latest/download/estacion.apk)** · 🌐 [Ver la web](https://cocute.github.io/Estacion-Almudevar/)

Cada día un script (GitHub Actions) descarga los datos de ayer de Weather Underground, los añade a `datos.json` y publica la página `index.html` en GitHub Pages.

## Puesta en marcha
1. Crea un repositorio **público** en GitHub (por ejemplo `estacion-meteo`) y sube todo el contenido de esta carpeta, incluida la carpeta oculta `.github`.
2. En el repositorio: **Settings → Secrets and variables → Actions → New repository secret**. Nombre `WU_API_KEY`, valor tu API key de Weather Underground.
3. **Settings → Pages → Source: GitHub Actions**.
4. **Actions → Actualizar datos y publicar → Run workflow**, con `dias` = 365 (o más, hasta 1500) para cargar el histórico. Tarda unos 13 minutos por cada 365 días.
5. Tu página queda en `https://TUUSUARIO.github.io/NOMBRE-DEL-REPO/`.

Después se actualiza sola cada día. Si cambias de estación, crea la variable `STATION_ID` en **Settings → Secrets and variables → Actions → Variables**.

## Modo directo (Worker de Cloudflare)
Los gauges y las gráficas de hoy usan el Worker `estacion.cocute.workers.dev`. Su código está en `worker/worker.js`:
- `/` devuelve la lectura actual (gauges).
- `/hoy` devuelve las lecturas de hoy cada 5 minutos (gráficas del día).
- `/alexa` responde a la skill de Alexa (modelo de voz en `alexa/modelo-es-ES.json`).

Para actualizarlo: en Cloudflare abre el Worker, pulsa **Edit code**, pega el contenido de `worker/worker.js` y pulsa **Deploy**. Necesita el secreto `WU_API_KEY` y, si quieres, las variables `STATION_ID` y `ALEXA_SKILL_ID` (el ID de tu skill, para que solo ella pueda usar `/alexa`).

## Alexa
Skill propia en modo desarrollo (consola de Alexa Skills Kit, Spanish ES), nombre de invocación **meteo javier**, endpoint HTTPS `https://estacion.cocute.workers.dev/alexa`.
- Con **Alexa+** hay que nombrar la skill: «Alexa, abre la skill meteo javier» o «Alexa, usa la skill meteo javier».
- Con la Alexa clásica basta «Alexa, abre meteo javier» o «Alexa, pregunta a meteo javier si hay cierzo».
- Prueba del Worker sin Alexa: abrir `https://estacion.cocute.workers.dev/alexa?prueba` en el navegador.
