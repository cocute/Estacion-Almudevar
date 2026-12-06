# Estación meteorológica IALMUDVA4

Cada día un script (GitHub Actions) descarga los datos de ayer de Weather Underground, los añade a `datos.json` y publica la página `index.html` en GitHub Pages.

## Puesta en marcha
1. Crea un repositorio **público** en GitHub (por ejemplo `estacion-meteo`) y sube todo el contenido de esta carpeta, incluida la carpeta oculta `.github`.
2. En el repositorio: **Settings → Secrets and variables → Actions → New repository secret**. Nombre `WU_API_KEY`, valor tu API key de Weather Underground.
3. **Settings → Pages → Source: GitHub Actions**.
4. **Actions → Actualizar datos y publicar → Run workflow**, con `dias` = 365 (o más, hasta 1500) para cargar el histórico. Tarda unos 13 minutos por cada 365 días.
5. Tu página queda en `https://TUUSUARIO.github.io/NOMBRE-DEL-REPO/`.

Después se actualiza sola cada día. Si cambias de estación, crea la variable `STATION_ID` en **Settings → Secrets and variables → Actions → Variables**.
