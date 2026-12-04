// Previsioni di MET Norway (api.met.no, Istituto meteorologico norvegese): gratuite anche per uso
// commerciale, licenza CC BY 4.0, con attribuzione nei crediti. Condizioni d'uso: identificarsi con
// uno User-Agent, coordinate con al massimo 4 decimali, niente richieste ripetute (qui c'è una cache).
import { Capacitor, CapacitorHttp } from '@capacitor/core';

const API = 'https://api.met.no/weatherapi/locationforecast/2.0/';
/** Sul telefono la richiesta parte dal codice nativo e può dire chi è; nel browser lo User-Agent non si
 *  può impostare e MET Norway identifica il sito dall'origine della pagina. */
const UA = `Vastity/${__APP_VERSION__} https://danielemancini.eu/vastity/`;

export interface MetForecast {
  /** [lon, lat, quota in metri sul modello del terreno di MET Norway] */
  coordinates: [number, number, number?];
  timeseries: { time: string; data: { instant: { details: Record<string, number> }; next_1_hours?: { details?: Record<string, number> }; next_6_hours?: { details?: Record<string, number> } } }[];
}

const cache = new Map<string, Promise<MetForecast>>();

/** Previsione completa per un punto (lat/lon arrotondati da chi chiama, per privacy e per la cache). */
export function metForecast(lat: number, lon: number): Promise<MetForecast> {
  const url = `${API}complete?lat=${+lat.toFixed(4)}&lon=${+lon.toFixed(4)}`;
  let p = cache.get(url);
  if (!p) {
    p = get(url).then((j) => ({ coordinates: j.geometry.coordinates, timeseries: j.properties.timeseries }));
    p.catch(() => cache.delete(url));
    cache.set(url, p);
  }
  return p;
}

async function get(url: string): Promise<any> {
  if (Capacitor.isNativePlatform()) {
    const r = await CapacitorHttp.get({ url, headers: { 'User-Agent': UA, Accept: 'application/json' }, responseType: 'json' });
    if (r.status !== 200) throw new Error(String(r.status));
    return typeof r.data === 'string' ? JSON.parse(r.data) : r.data;
  }
  const r = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}
