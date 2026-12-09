// Worker de Cloudflare para la web de la estación.
//   /      -> lectura actual (gauges)
//   /hoy   -> todas las lecturas de hoy cada 5 min (gráficas del día)
// Variables en Cloudflare: WU_API_KEY (secreto) y STATION_ID (opcional).
export default {
  async fetch(req, env) {
    const h = { "Access-Control-Allow-Origin": "*", "Content-Type": "application/json", "Cache-Control": "no-store" };
    if (req.method === "OPTIONS") return new Response(null, { headers: h });
    const hoy = new URL(req.url).pathname.replace(/\/+$/, "") === "/hoy";
    const ep = hoy ? "observations/all/1day" : "observations/current";
    const st = env.STATION_ID || "IALMUDVA4";
    const url = `https://api.weather.com/v2/pws/${ep}?stationId=${st}&format=json&units=m&numericPrecision=decimal&apiKey=${env.WU_API_KEY}`;
    // Caché corta en Cloudflare para no gastar el límite de peticiones de la API
    const r = await fetch(url, { cf: { cacheTtl: hoy ? 120 : 30, cacheEverything: true } });
    const body = r.status === 204 ? '{"observations":[]}' : await r.text();
    return new Response(body, { status: r.ok ? 200 : r.status, headers: h });
  },
};
