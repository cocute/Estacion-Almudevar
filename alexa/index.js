// Skill de Alexa "Estación de Almudévar": lee la temperatura, el viento y la lluvia
// de la estación IALMUDVA4 a través del Worker de Cloudflare.
// Pega este archivo en lambda/index.js de una skill "Alexa-hosted (Node.js)".
const Alexa = require('ask-sdk-core');
const https = require('https');

const LIVE_URL = 'https://estacion.cocute.workers.dev';
const DATOS_URL = 'https://cocute.github.io/Estacion-Almudevar/datos.json';

function getJSON(url) {
  return new Promise((ok, ko) => {
    https.get(url, { timeout: 6000 }, r => {
      let b = ''; r.on('data', d => b += d);
      r.on('end', () => { try { ok(JSON.parse(b)); } catch (e) { ko(e); } });
    }).on('error', ko).on('timeout', function () { this.destroy(new Error('timeout')); });
  });
}

// Números con coma decimal para que Alexa los lea bien en español ("4,7" -> "cuatro coma siete")
const n = (v, d = 1) => v == null || isNaN(v) ? null : (+(+v).toFixed(d)).toString().replace('.', ',');
const DIR = ['norte', 'nornoreste', 'noreste', 'estenoreste', 'este', 'estesureste', 'sureste', 'sursureste',
  'sur', 'sursuroeste', 'suroeste', 'oestesuroeste', 'oeste', 'oestenoroeste', 'noroeste', 'nornoroeste'];

function textoTemperatura(o) {
  const m = o.metric || {};
  if (m.temp == null) return 'No tengo el dato de temperatura. ';
  let t = `En Almudévar hay ${n(m.temp)} grados`;
  const sens = m.temp >= 27 ? m.heatIndex : m.temp <= 10 ? m.windChill : null;
  if (sens != null && Math.abs(sens - m.temp) >= 1) t += `, con una sensación de ${n(sens)}`;
  if (o.humidity != null) t += `, y la humedad es del ${n(o.humidity, 0)} por ciento`;
  return t + '. ';
}

function textoViento(o) {
  const m = o.metric || {}, v = m.windSpeed;
  if (v == null) return 'No tengo el dato del viento. ';
  if (v < 5) return `El viento está en calma${m.windGust >= 10 ? `, con alguna racha de ${n(m.windGust, 0)} kilómetros por hora` : ''}. `;
  const g = o.winddir, dir = g == null ? '' : ` del ${DIR[Math.round(g / 22.5) % 16]}`;
  const nombre = g >= 281.25 && g < 348.75 ? ', es cierzo' : g >= 101.25 && g < 168.75 ? ', es bochorno' : '';
  return `Sopla viento${dir} a ${n(v, 0)} kilómetros por hora${nombre}, con rachas de ${n(m.windGust, 0)}. `;
}

function textoLluvia(o, mes) {
  const m = o.metric || {}, hoy = m.precipTotal || 0;
  let t = hoy > 0 ? `Hoy han caído ${n(hoy)} litros por metro cuadrado` : 'Hoy no ha llovido';
  if (m.precipRate > 0) t += `, y ahora mismo está lloviendo a ${n(m.precipRate)} litros por hora`;
  t += '. ';
  if (mes != null) t += `En lo que va de mes llevamos ${n(mes + hoy)} litros. `;
  return t;
}

// Lluvia del mes antes de hoy, del histórico de la web (si no se puede leer, se omite)
async function lluviaMes() {
  try {
    const j = await getJSON(DATOS_URL);
    const hoy = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
    return Object.values(j.dias || {}).filter(x => x.d.slice(0, 7) === hoy.slice(0, 7) && x.d < hoy)
      .reduce((s, x) => s + (x.rain || 0), 0);
  } catch (e) { return null; }
}

async function lectura() {
  const j = await getJSON(LIVE_URL);
  const o = j.observations && j.observations[0];
  if (!o) throw new Error('sin datos');
  return o;
}

const ERROR = 'Lo siento, ahora no puedo conectar con la estación. Prueba dentro de un rato.';

function handler(intents, construir) {
  return {
    canHandle(h) {
      const t = Alexa.getRequestType(h.requestEnvelope);
      return intents.includes(t) || (t === 'IntentRequest' && intents.includes(Alexa.getIntentName(h.requestEnvelope)));
    },
    async handle(h) {
      let habla;
      try { habla = await construir(await lectura()); } catch (e) { habla = ERROR; }
      return h.responseBuilder.speak(habla).withShouldEndSession(true).getResponse();
    }
  };
}

const Todo = handler(['LaunchRequest', 'EstadoIntent'], async o => textoTemperatura(o) + textoViento(o) + textoLluvia(o, await lluviaMes()));
const Temperatura = handler(['TemperaturaIntent'], async o => textoTemperatura(o));
const Viento = handler(['VientoIntent'], async o => textoViento(o));
const Lluvia = handler(['LluviaIntent'], async o => textoLluvia(o, await lluviaMes()));

const Ayuda = {
  canHandle: h => Alexa.getRequestType(h.requestEnvelope) === 'IntentRequest' && Alexa.getIntentName(h.requestEnvelope) === 'AMAZON.HelpIntent',
  handle: h => h.responseBuilder.speak('Puedes preguntarme por la temperatura, el viento o la lluvia de la estación. ¿Qué quieres saber?').reprompt('¿Temperatura, viento o lluvia?').getResponse()
};
const Salir = {
  canHandle: h => Alexa.getRequestType(h.requestEnvelope) === 'SessionEndedRequest' || (Alexa.getRequestType(h.requestEnvelope) === 'IntentRequest' &&
    ['AMAZON.StopIntent', 'AMAZON.CancelIntent', 'AMAZON.NavigateHomeIntent'].includes(Alexa.getIntentName(h.requestEnvelope))),
  handle: h => h.responseBuilder.speak('Hasta luego.').withShouldEndSession(true).getResponse()
};
const Otro = {
  canHandle: () => true,
  handle: h => h.responseBuilder.speak('No te he entendido. Pregúntame por la temperatura, el viento o la lluvia.').reprompt('¿Temperatura, viento o lluvia?').getResponse()
};
const Fallo = { canHandle: () => true, handle: h => h.responseBuilder.speak(ERROR).getResponse() };

exports.handler = Alexa.SkillBuilders.custom()
  .addRequestHandlers(Todo, Temperatura, Viento, Lluvia, Ayuda, Salir, Otro)
  .addErrorHandlers(Fallo)
  .lambda();
// Para pruebas
exports._textos = { textoTemperatura, textoViento, textoLluvia };
