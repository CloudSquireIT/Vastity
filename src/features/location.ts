// Posizione dell'osservatore: ricerca di luoghi e indirizzi, nome reale del punto GPS,
// fuso orario e quota del luogo, stima dell'inquinamento luminoso, luoghi preferiti.
//
// Fonti (nessuna chiave, nessun account):
//  - app iPhone/Android: il geocodificatore del sistema (Apple Maps / Google), tramite il plugin
//    nativo «Places»; se non risponde si usano le fonti web qui sotto;
//  - web: Photon (OpenStreetMap, indirizzi e luoghi) e, come riserva, la ricerca di Open-Meteo;
//  - quota e fuso orario: Open-Meteo (lo stesso servizio del meteo).
import { Capacitor, registerPlugin } from '@capacitor/core';
import { lang } from '../i18n';
import { Location, save, state } from '../state';

export interface PlaceResult {
  name: string;
  detail: string;
  lat: number;
  lon: number;
  tz?: string;
  /** Abitanti (se noti): servono a stimare l'inquinamento luminoso. */
  population?: number;
  /** Tipo di luogo (città, paese, via, …) se noto. */
  kind?: string;
}

interface PlacesPlugin {
  search(o: { query: string; lang: string }): Promise<{ results: PlaceResult[] }>;
  reverse(o: { lat: number; lon: number; lang: string }): Promise<PlaceResult>;
}
const Places = registerPlugin<PlacesPlugin>('Places');
const isNative = Capacitor.isNativePlatform();

const withTimeout = <T>(p: Promise<T>, ms: number) =>
  Promise.race([p, new Promise<never>((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

async function getJSON(url: string, signal?: AbortSignal) {
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

const photonLang = () => (lang === 'en' || lang === 'fr' || lang === 'it' || lang === 'de' ? lang : 'default');

function fromPhoton(f: any): PlaceResult | null {
  const p = f?.properties, c = f?.geometry?.coordinates;
  if (!p || !c) return null;
  const street = p.street ? `${p.street}${p.housenumber ? ' ' + p.housenumber : ''}` : '';
  const town = p.city || p.town || p.village || p.district || p.locality || '';
  const name = p.name || street || town || p.county || p.state || p.country || '';
  const parts = [p.name && street && street !== p.name ? street : '', town !== name ? town : '', p.state || p.county, p.country]
    .filter((x, i, a) => x && a.indexOf(x) === i);
  return { name, detail: parts.join(', '), lat: c[1], lon: c[0], kind: p.osm_value || p.type };
}

async function searchWeb(q: string, signal?: AbortSignal): Promise<PlaceResult[]> {
  try {
    const j = await getJSON(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=8&lang=${photonLang()}`, signal);
    const out = (j.features ?? []).map(fromPhoton).filter(Boolean) as PlaceResult[];
    if (out.length) return out;
  } catch (e) { if ((e as Error).name === 'AbortError') throw e; }
  const j = await getJSON(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=8&language=${lang}&format=json`, signal);
  return (j.results ?? []).map((r: any) => ({
    name: r.name, detail: [r.admin1, r.country].filter(Boolean).join(', '), lat: r.latitude, lon: r.longitude,
    tz: r.timezone, population: r.population, kind: r.feature_code,
  }));
}

/** Cerca luoghi e indirizzi ("Milano", "Via Roma 1, Torino", "Mauna Kea"). */
export async function searchPlaces(q: string, signal?: AbortSignal): Promise<PlaceResult[]> {
  const query = q.trim();
  if (query.length < 2) return [];
  if (isNative) {
    try {
      const r = await withTimeout(Places.search({ query, lang }), 6000);
      if (r.results?.length) return r.results;
    } catch { /* plugin assente o senza risultati: si prova sul web */ }
  }
  return searchWeb(query, signal);
}

/** Nome reale di un punto (città, quartiere) a partire dalle coordinate. */
export async function placeName(lat: number, lon: number): Promise<PlaceResult | null> {
  if (isNative) {
    try {
      const r = await withTimeout(Places.reverse({ lat, lon, lang }), 6000);
      if (r?.name) return r;
    } catch { /* */ }
  }
  try {
    const j = await getJSON(`https://photon.komoot.io/reverse?lat=${lat.toFixed(2)}&lon=${lon.toFixed(2)}&lang=${photonLang()}&limit=1`);
    const p = fromPhoton(j.features?.[0]);
    if (!p) return null;
    // per un punto GPS conta il luogo abitato, non la via: "Milano" invece di "Via Dante 7"
    const f = j.features[0].properties;
    const town = f.city || f.town || f.village || f.locality || f.district;
    if (town) return { ...p, name: town, detail: [f.state || f.county, f.country].filter(Boolean).join(', ') };
    return p;
  } catch { return null; }
}

/** Quota (m) e fuso orario di un punto, da Open-Meteo. */
export async function placeInfo(lat: number, lon: number): Promise<{ height?: number; tz?: string }> {
  try {
    const j = await getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}&current=is_day&forecast_days=1&timezone=auto`);
    return { height: typeof j.elevation === 'number' ? j.elevation : undefined, tz: j.timezone };
  } catch { return {}; }
}

/** Abitanti del centro abitato più vicino col nome dato (Open-Meteo), per stimare il Bortle. */
async function populationOf(name: string, lat: number, lon: number): Promise<{ pop: number; km: number } | null> {
  try {
    const j = await getJSON(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=10&format=json`);
    let best: { pop: number; km: number } | null = null;
    for (const r of j.results ?? []) {
      const km = distKm(lat, lon, r.latitude, r.longitude);
      if (km < 40 && r.population && (!best || km < best.km)) best = { pop: r.population, km };
    }
    return best;
  } catch { return null; }
}

export function distKm(a: number, b: number, c: number, d: number) {
  const R = 6371, D = Math.PI / 180;
  const x = Math.sin(((c - a) * D) / 2) ** 2 + Math.cos(a * D) * Math.cos(c * D) * Math.sin(((d - b) * D) / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(x)));
}

/** Stima della scala di Bortle dagli abitanti del centro più vicino e dalla distanza dal centro.
 *  È un'approssimazione: chi conosce il proprio cielo può sempre correggerla a mano. */
export function bortleFromPopulation(pop: number, km: number) {
  let b = pop >= 2e6 ? 9 : pop >= 5e5 ? 8 : pop >= 1e5 ? 7 : pop >= 3e4 ? 6 : pop >= 5e3 ? 5 : pop >= 1e3 ? 4 : 3;
  // lontano dal centro il cielo migliora: circa un grado ogni raggio "urbano"
  const r = Math.max(2, Math.sqrt(pop) / 120);
  b -= Math.floor(Math.max(0, km - r) / (r * 1.5));
  return Math.max(2, Math.min(9, b));
}

export async function estimateBortle(p: PlaceResult): Promise<number | null> {
  if (p.population) return bortleFromPopulation(p.population, 0);
  const info = await populationOf(p.name, p.lat, p.lon);
  return info ? bortleFromPopulation(info.pop, info.km) : null;
}

// ---------------------------------------------------------------------------
// Preferiti e ricerche recenti
// ---------------------------------------------------------------------------
export interface SavedPlace { name: string; detail?: string; lat: number; lon: number; height?: number; tz?: string }
const FAV_KEY = 'vastity.places.fav.v1', RECENT_KEY = 'vastity.places.recent.v1';
const read = (k: string): SavedPlace[] => { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch { return []; } };
const same = (a: SavedPlace, b: SavedPlace) => Math.abs(a.lat - b.lat) < 1e-3 && Math.abs(a.lon - b.lon) < 1e-3;

export const favourites = () => read(FAV_KEY);
export const recents = () => read(RECENT_KEY);
export function isFavourite(p: SavedPlace) { return favourites().some((f) => same(f, p)); }
export function toggleFavourite(p: SavedPlace) {
  const list = favourites();
  const i = list.findIndex((f) => same(f, p));
  if (i >= 0) list.splice(i, 1); else list.unshift({ name: p.name, detail: p.detail, lat: p.lat, lon: p.lon, height: p.height, tz: p.tz });
  save(FAV_KEY, list.slice(0, 12));
  return i < 0;
}
export function addRecent(p: SavedPlace) {
  const list = recents().filter((r) => !same(r, p));
  list.unshift({ name: p.name, detail: p.detail, lat: p.lat, lon: p.lon, height: p.height, tz: p.tz });
  save(RECENT_KEY, list.slice(0, 6));
}

/** Il fuso orario del luogo, se diverso da quello del telefono (altrimenti undefined). */
export function placeTimeZone(loc: Location = state.location): string | undefined {
  if (!loc.tz) return undefined;
  try {
    const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return loc.tz === here ? undefined : loc.tz;
  } catch { return undefined; }
}

/** Opzioni da aggiungere a toLocale*String perché l'ora sia quella del luogo scelto. */
export const tzOpt = (): { timeZone?: string } => { const z = placeTimeZone(); return z ? { timeZone: z } : {}; };
