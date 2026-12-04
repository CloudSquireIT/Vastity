// Previsioni meteo orarie da MET Norway (gratuite anche per uso commerciale), con cache locale.
import { state } from '../state';
import { metForecast } from './met';

export interface WeatherHour {
  t: number; // ms epoch
  cloud: number;
  low: number;
  mid: number;
  high: number;
  humidity: number;
  visibility: number; // metri
  precip: number; // probabilità %
  wind: number; // km/h
}

const KEY = 'vastity.weather.v2';

export async function getWeather(): Promise<WeatherHour[] | null> {
  const { lat, lon } = state.location;
  const k = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  try {
    const c = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (c && c.k === k && Date.now() - c.t < 3600e3) return c.hours;
  } catch { /* */ }
  try {
    // posizione arrotondata a circa 10 km: basta per le nuvole e non rivela dove sei
    const f = await metForecast(+lat.toFixed(1), +lon.toFixed(1));
    const hours: WeatherHour[] = f.timeseries.map(metHour);
    if (!hours.length) return null;
    try { localStorage.setItem(KEY, JSON.stringify({ k, t: Date.now(), hours })); } catch { /* */ }
    return hours;
  } catch {
    return null;
  }
}

/** Un passo della previsione MET Norway nel formato dell'app. La nebbia sostituisce la visibilità,
 *  che MET Norway non fornisce; la probabilità di pioggia è quella dell'ora (o delle 6 ore) seguenti. */
export function metHour(e: { time: string; data: any }): WeatherHour {
  const d = e.data.instant.details ?? {};
  const n = e.data.next_1_hours?.details ?? e.data.next_6_hours?.details ?? {};
  const fog = d.fog_area_fraction ?? 0;
  const precip = n.probability_of_precipitation ?? ((n.precipitation_amount ?? 0) > 0.2 ? 60 : 0);
  return {
    t: Date.parse(e.time),
    cloud: d.cloud_area_fraction ?? 0, low: d.cloud_area_fraction_low ?? 0, mid: d.cloud_area_fraction_medium ?? 0, high: d.cloud_area_fraction_high ?? 0,
    humidity: d.relative_humidity ?? 50,
    visibility: fog >= 50 ? 1000 : fog >= 15 ? 6000 : 20000,
    precip, wind: (d.wind_speed ?? 0) * 3.6,
  };
}

export function weatherAt(hours: WeatherHour[] | null, t: number): WeatherHour | null {
  if (!hours?.length) return null;
  let best: WeatherHour | null = null, bd = Infinity;
  for (const h of hours) {
    const d = Math.abs(h.t - t);
    if (d < bd) { bd = d; best = h; }
  }
  // dopo i primi 2-3 giorni MET Norway dà un passo ogni 6 ore
  return bd < 3.5 * 3600e3 ? best : null;
}

/** Copertura nuvolosa "efficace": le nubi basse contano più dei veli alti. */
export function effectiveCloud(h: WeatherHour) {
  return Math.min(100, Math.max(h.cloud * 0.9, h.low, h.mid * 0.9, h.high * 0.55));
}
