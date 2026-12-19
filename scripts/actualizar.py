import json, os, sys, time, urllib.request, urllib.error
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

KEY = os.environ.get("WU_API_KEY", "").strip()
ST = (os.environ.get("STATION_ID") or "IALMUDVA4").strip()
DIAS = int(os.environ.get("DIAS") or 7)
B = "https://api.weather.com/v2/pws/"

if not KEY:
    print("::warning::Falta el secreto WU_API_KEY; no se descarga nada.")
    sys.exit(0)

def api(path, q=""):
    url = f"{B}{path}?stationId={ST}&format=json&units=m&numericPrecision=decimal&apiKey={KEY}&{q}"
    for _ in range(3):
        try:
            with urllib.request.urlopen(url, timeout=30) as r:
                body = r.read()
                return json.loads(body) if body else None
        except urllib.error.HTTPError as e:
            if e.code == 429:
                print("Límite de peticiones, esperando 60 s"); time.sleep(60); continue
            if e.code in (401, 403):
                sys.exit("API key no válida para esta estación")
            if e.code == 204:
                return None
            print("HTTP", e.code); time.sleep(5)
        except Exception as e:
            print("Error", e); time.sleep(5)
    return None

def norm(d, o):
    m = o.get("metric") or {}
    return {"d": d.isoformat(), "tmax": m.get("tempHigh"), "tmin": m.get("tempLow"), "tavg": m.get("tempAvg"),
            "hmax": o.get("humidityHigh"), "hmin": o.get("humidityLow"), "havg": o.get("humidityAvg"),
            "wavg": m.get("windspeedAvg"), "wmax": m.get("windspeedHigh"), "gust": m.get("windgustHigh"),
            "pmax": m.get("pressureMax"), "pmin": m.get("pressureMin"), "rain": m.get("precipTotal"),
            "sol": o.get("solarRadiationHigh"), "uv": o.get("uvHigh"), "dew": m.get("dewptAvg")}

try:
    datos = json.load(open("datos.json", encoding="utf-8"))
except Exception:
    datos = {}
datos["estacion"] = ST
dias = datos.setdefault("dias", {})
hoy = datetime.now(ZoneInfo("Europe/Madrid")).date()

nuevos = 0
for i in range(DIAS, 0, -1):
    d = hoy - timedelta(days=i)
    k = d.strftime("%Y%m%d")
    if k in dias and i > 2:   # siempre se vuelven a pedir los 2 últimos días por si llegaron datos tarde
        continue
    j = api("history/daily", "date=" + k)
    obs = (j or {}).get("observations") or []
    if obs:
        dias[k] = norm(d, obs[0]); nuevos += 1
    print(k, "ok" if obs else "sin datos")
    time.sleep(2.1)
    if nuevos and nuevos % 50 == 0:
        json.dump(datos, open("datos.json", "w", encoding="utf-8"), separators=(",", ":"))

j = api("observations/current")
o = ((j or {}).get("observations") or [None])[0]
if o:
    m = o.get("metric") or {}
    datos["obs"] = o   # lectura completa, para mostrarla en la web si el directo está bloqueado
    datos["ultima"] = {"hora": o.get("obsTimeLocal"), "temp": m.get("temp"), "hum": o.get("humidity"),
                       "viento": m.get("windSpeed"), "pres": m.get("pressure"), "lluvia": m.get("precipTotal")}
datos["actualizado"] = datetime.now(ZoneInfo("Europe/Madrid")).isoformat(timespec="minutes")
datos["dias"] = dict(sorted(dias.items()))
json.dump(datos, open("datos.json", "w", encoding="utf-8"), separators=(",", ":"))
print("Días guardados:", len(dias))
