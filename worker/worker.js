// Worker de Cloudflare para la web de la estación.
//   GET  /       -> lectura actual (gauges)
//   GET  /hoy    -> todas las lecturas de hoy cada 5 min (gráficas del día)
//   POST /alexa  -> skill de Alexa (temperatura, viento y lluvia habladas)
// Variables en Cloudflare: WU_API_KEY (secreto), STATION_ID (opcional) y ALEXA_SKILL_ID (opcional, recomendado).
const DATOS_URL = "https://cocute.github.io/Estacion-Almudevar/datos.json";
const wu = (env, ep) => `https://api.weather.com/v2/pws/${ep}?stationId=${env.STATION_ID || "IALMUDVA4"}&format=json&units=m&numericPrecision=decimal&apiKey=${env.WU_API_KEY}`;

export default {
  async fetch(req, env) {
    const path = new URL(req.url).pathname.replace(/\/+$/, "");
    if (path === "/alexa") return alexa(req, env);
    const h = { "Access-Control-Allow-Origin": "*", "Content-Type": "application/json", "Cache-Control": "no-store" };
    if (req.method === "OPTIONS") return new Response(null, { headers: h });
    const hoy = path === "/hoy";
    // Caché corta en Cloudflare para no gastar el límite de peticiones de la API
    const r = await fetch(wu(env, hoy ? "observations/all/1day" : "observations/current"), { cf: { cacheTtl: hoy ? 120 : 30, cacheEverything: true } });
    const body = r.status === 204 ? '{"observations":[]}' : await r.text();
    return new Response(body, { status: r.ok ? 200 : r.status, headers: h });
  },
};

/* ---------------------------- Alexa ---------------------------- */

// Números con coma decimal para que Alexa los lea bien en español ("4,7" -> "cuatro coma siete")
const n = (v, d = 1) => (v == null || isNaN(v) ? null : (+(+v).toFixed(d)).toString().replace(".", ","));
const DIR = ["norte", "nornoreste", "noreste", "estenoreste", "este", "estesureste", "sureste", "sursureste",
  "sur", "sursuroeste", "suroeste", "oestesuroeste", "oeste", "oestenoroeste", "noroeste", "nornoroeste"];

function textoTemperatura(o) {
  const m = o.metric || {};
  if (m.temp == null) return "No tengo el dato de temperatura. ";
  let t = `En Almudévar hay ${n(m.temp)} grados`;
  const sens = m.temp >= 27 ? m.heatIndex : m.temp <= 10 ? m.windChill : null;
  if (sens != null && Math.abs(sens - m.temp) >= 1) t += `, con una sensación de ${n(sens)}`;
  if (o.humidity != null) t += `, y la humedad es del ${n(o.humidity, 0)} por ciento`;
  return t + ". ";
}

function textoViento(o) {
  const m = o.metric || {}, v = m.windSpeed;
  if (v == null) return "No tengo el dato del viento. ";
  if (v < 5) return `El viento está en calma${m.windGust >= 10 ? `, con alguna racha de ${n(m.windGust, 0)} kilómetros por hora` : ""}. `;
  const g = o.winddir, dir = g == null ? "" : ` del ${DIR[Math.round(g / 22.5) % 16]}`;
  const nombre = g >= 281.25 && g < 348.75 ? ", es cierzo" : g >= 101.25 && g < 168.75 ? ", es bochorno" : "";
  return `Sopla viento${dir} a ${n(v, 0)} kilómetros por hora${nombre}, con rachas de ${n(m.windGust, 0)}. `;
}

function textoLluvia(o, mes) {
  const m = o.metric || {}, hoy = m.precipTotal || 0;
  let t = hoy > 0 ? `Hoy han caído ${n(hoy)} litros por metro cuadrado` : "Hoy no ha llovido";
  if (m.precipRate > 0) t += `, y ahora mismo está lloviendo a ${n(m.precipRate)} litros por hora`;
  t += ". ";
  if (mes != null) t += `En lo que va de mes llevamos ${n(mes + hoy)} litros. `;
  return t;
}

// Lluvia del mes antes de hoy, del histórico de la web (si no se puede leer, se omite)
async function lluviaMes() {
  try {
    const j = await (await fetch(DATOS_URL, { cf: { cacheTtl: 600, cacheEverything: true } })).json();
    const hoy = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });
    return Object.values(j.dias || {}).filter((x) => x.d.slice(0, 7) === hoy.slice(0, 7) && x.d < hoy).reduce((s, x) => s + (x.rain || 0), 0);
  } catch (e) { return null; }
}

// Respuesta JSON (sin Response.json, que no existe en Workers con fecha de compatibilidad antigua)
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json;charset=UTF-8" } });
const decir = (texto, seguir) => json({
  version: "1.0",
  response: { outputSpeech: { type: "PlainText", text: texto }, ...(seguir ? { reprompt: { outputSpeech: { type: "PlainText", text: "¿Temperatura, viento o lluvia?" } } } : {}), shouldEndSession: !seguir },
});

async function alexa(req, env) {
  // Prueba desde el navegador: /alexa?prueba muestra lo que diría Alexa (o el error)
  if (req.method === "GET" && new URL(req.url).searchParams.has("prueba")) {
    try {
      const j = await (await fetch(wu(env, "observations/current"))).json();
      const o = j.observations[0];
      return new Response(textoTemperatura(o) + textoViento(o) + textoLluvia(o, await lluviaMes()), { headers: { "Content-Type": "text/plain;charset=UTF-8" } });
    } catch (e) { return new Response("ERROR: " + (e && e.stack || e), { status: 500, headers: { "Content-Type": "text/plain;charset=UTF-8" } }); }
  }
  if (req.method !== "POST") return new Response("Solo para Alexa", { status: 405 });
  let b;
  try { b = await req.json(); } catch (e) { return new Response("JSON no válido", { status: 400 }); }
  const r = b.request || {};
  // Solo peticiones recientes y, si está configurado, solo de tu skill
  if (!r.timestamp || Math.abs(Date.now() - Date.parse(r.timestamp)) > 150000) return new Response("Petición caducada", { status: 400 });
  const app = b.session?.application?.applicationId || b.context?.System?.application?.applicationId;
  if (env.ALEXA_SKILL_ID && app !== env.ALEXA_SKILL_ID) return new Response("Skill no autorizada", { status: 403 });

  if (r.type === "SessionEndedRequest") return json({ version: "1.0", response: {} });
  const intent = r.type === "LaunchRequest" ? "EstadoIntent" : r.intent?.name;
  if (intent === "AMAZON.HelpIntent") return decir("Puedes preguntarme por la temperatura, el viento o la lluvia de la estación. ¿Qué quieres saber?", true);
  if (["AMAZON.StopIntent", "AMAZON.CancelIntent", "AMAZON.NavigateHomeIntent"].includes(intent)) return decir("Hasta luego.");
  if (!["EstadoIntent", "TemperaturaIntent", "VientoIntent", "LluviaIntent"].includes(intent))
    return decir("No te he entendido. Pregúntame por la temperatura, el viento o la lluvia.", true);

  try {
    const j = await (await fetch(wu(env, "observations/current"), { cf: { cacheTtl: 30, cacheEverything: true } })).json();
    const o = j.observations && j.observations[0];
    if (!o) throw new Error("sin datos");
    const t = intent === "TemperaturaIntent" ? textoTemperatura(o)
      : intent === "VientoIntent" ? textoViento(o)
      : intent === "LluviaIntent" ? textoLluvia(o, await lluviaMes())
      : textoTemperatura(o) + textoViento(o) + textoLluvia(o, await lluviaMes());
    return decir(t.trim());
  } catch (e) {
    return decir("Lo siento, ahora no puedo conectar con la estación. Prueba dentro de un rato.");
  }
}
