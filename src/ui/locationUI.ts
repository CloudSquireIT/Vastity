// Impostazioni → Posizione: scelta tra «Segui il GPS» e un luogo fisso cercato per nome o indirizzo,
// preferiti e ricerche recenti, posizione precisa, coordinate (avanzate).
import { h, icon, toast } from './dom';
import { native } from '../core/native';
import { feel } from '../core/feel';
import { tx, num } from '../i18n';
import { Location, saveSettings, setLocation, state } from '../state';
import {
  PlaceResult, SavedPlace, addRecent, distKm, estimateBortle, favourites, isFavourite, placeInfo, placeName, tzAt,
  placeTimeZone, recents, searchPlaces, toggleFavourite,
} from '../features/location';

let refreshUI: (() => void) | null = null;
const rerender = () => refreshUI?.();

/** Aggiorna la scala di Bortle stimata dal luogo, se l'utente non l'ha scelta a mano. */
async function autoBortle(p: PlaceResult) {
  if (state.settings.bortleManual) return;
  const b = await estimateBortle(p).catch(() => null);
  if (b && b !== state.settings.bortle) { state.settings.bortle = b; saveSettings(); rerender(); }
}

/** Dà un nome reale al punto GPS ("Milano, Lombardia") e completa quota e stima del cielo. */
async function nameGpsPoint(lat: number, lon: number, needHeight: boolean) {
  const [p, info] = await Promise.all([placeName(lat, lon), needHeight ? placeInfo(lat, lon) : Promise.resolve({} as { height?: number })]);
  const cur = state.location;
  if (cur.source !== 'gps' || distKm(cur.lat, cur.lon, lat, lon) > 0.5) return; // nel frattempo è cambiata
  if (p || info.height != null) {
    setLocation({ ...cur, name: p?.name || cur.name, detail: p?.detail ?? cur.detail, height: info.height ?? cur.height });
    rerender();
  }
  if (p) autoBortle(p);
}

let locating: Promise<boolean> | null = null;
/** Legge il GPS. `verbose`: messaggi per l'utente; `ask`: può mostrare la richiesta di permesso. */
export function locate(verbose = false, ask = verbose): Promise<boolean> {
  if (locating) return locating;
  locating = (async () => {
    const prev = state.location;
    const p = await native.position({ precise: state.settings.preciseLocation !== false, ask });
    if (!p) {
      if (verbose) toast(tx('Non riesco a ottenere la posizione: controlla il permesso nelle impostazioni del telefono', 'Couldn\'t get your location: check the permission in your phone settings', 'Impossible d\'obtenir la position : vérifiez l\'autorisation dans les réglages du téléphone', 'No se pudo obtener tu ubicación: revisa el permiso en los ajustes del teléfono', 'Standort nicht verfügbar: Prüfe die Berechtigung in den Handy-Einstellungen'));
      return false;
    }
    const moved = prev.source !== 'gps' || distKm(prev.lat, prev.lon, p.lat, p.lon) > 0.5;
    const loc: Location = {
      lat: p.lat, lon: p.lon, height: p.alt || (moved ? 0 : prev.height), acc: Math.round(p.acc), at: Date.now(), source: 'gps',
      name: moved ? tx('La tua posizione', 'Your location', 'Votre position', 'Tu ubicación', 'Dein Standort') : prev.name, detail: moved ? undefined : prev.detail,
    };
    setLocation(loc);
    if (verbose) toast(tx('Posizione aggiornata', 'Location updated', 'Position mise à jour', 'Ubicación actualizada', 'Standort aktualisiert'));
    if (moved || !prev.detail) nameGpsPoint(p.lat, p.lon, !p.alt);
    rerender();
    return true;
  })().finally(() => { locating = null; });
  return locating;
}

/** Imposta un luogo scelto dalla ricerca o dai preferiti (posizione fissa: il GPS non la cambia). */
export async function useplace(p: PlaceResult | SavedPlace) {
  const loc: Location = { lat: p.lat, lon: p.lon, height: (p as SavedPlace).height ?? 0, name: p.name, detail: p.detail, tz: p.tz ?? tzAt(p.lat, p.lon), source: 'manual', at: Date.now() };
  setLocation(loc);
  addRecent(loc);
  toast(tx(`Posizione: ${p.name}`, `Location: ${p.name}`, `Position : ${p.name}`, `Ubicación: ${p.name}`, `Standort: ${p.name}`));
  rerender();
  // quota e fuso orario reali del luogo (per l'ora locale e il cielo all'orizzonte)
  const info = await placeInfo(p.lat, p.lon);
  const cur = state.location;
  if (cur.source === 'manual' && cur.lat === p.lat && cur.lon === p.lon) {
    setLocation({ ...cur, height: info.height ?? cur.height, tz: cur.tz ?? info.tz });
    rerender();
  }
  autoBortle(p as PlaceResult);
}

function fmtAge(t?: number) {
  if (!t) return '';
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? tx('adesso', 'just now', 'à l\'instant', 'ahora mismo', 'gerade eben') : m < 60 ? tx(`${m} min fa`, `${m} min ago`, `il y a ${m} min`, `hace ${m} min`, `vor ${m} Min.`) : m < 1440 ? tx(`${Math.round(m / 60)} h fa`, `${Math.round(m / 60)} h ago`, `il y a ${Math.round(m / 60)} h`, `hace ${Math.round(m / 60)} h`, `vor ${Math.round(m / 60)} Std.`) : tx(`${Math.round(m / 1440)} g fa`, `${Math.round(m / 1440)} d ago`, `il y a ${Math.round(m / 1440)} j`, `hace ${Math.round(m / 1440)} d`, `vor ${Math.round(m / 1440)} T.`);
}

export function locationSection(): HTMLElement {
  const box = h('div', { class: 'loc' });
  const input = h('input', { type: 'search', class: 'txt loc-q', placeholder: tx('Cerca una città, un indirizzo o un luogo', 'Search a city, an address or a place', 'Chercher une ville, une adresse ou un lieu', 'Busca una ciudad, una dirección o un lugar', 'Suche eine Stadt, eine Adresse oder einen Ort'), autocomplete: 'off', enterkeyhint: 'search' }) as HTMLInputElement;
  const list = h('div', { class: 'loc-list' });
  let ctl: AbortController | null = null, timer = 0, results: PlaceResult[] | null = null, busy = false, failed = false;

  const placeRow = (p: PlaceResult | SavedPlace, extra?: HTMLElement) => h('div', { class: 'row-wrap' },
    h('button', { class: 'row', onclick: () => { input.value = ''; results = null; useplace(p); } },
      h('div', { class: 'row-main' }, h('div', { class: 'row-t' }, p.name), p.detail ? h('div', { class: 'row-s' }, p.detail) : null)),
    extra ?? null);

  const renderList = () => {
    list.replaceChildren();
    if (input.value.trim().length >= 2) {
      if (busy && !results) list.append(h('p', { class: 'muted small pad' }, tx('Cerco…', 'Searching…', 'Recherche…', 'Buscando…', 'Suche läuft …')));
      else if (failed) list.append(h('p', { class: 'muted small pad' }, tx('Ricerca non disponibile: sei offline? Puoi sempre inserire le coordinate qui sotto.', 'Search unavailable: are you offline? You can still enter coordinates below.', 'Recherche indisponible : êtes-vous hors ligne ? Vous pouvez saisir les coordonnées ci-dessous.', 'Búsqueda no disponible: ¿estás sin conexión? Aún puedes introducir coordenadas abajo.', 'Suche nicht verfügbar: Bist du offline? Du kannst unten trotzdem Koordinaten eingeben.')));
      else if (results && !results.length) list.append(h('p', { class: 'muted small pad' }, tx('Nessun luogo trovato.', 'No place found.', 'Aucun lieu trouvé.', 'No se ha encontrado ningún lugar.', 'Kein Ort gefunden.')));
      else for (const r of results ?? []) list.append(placeRow(r));
      return;
    }
    const favs = favourites(), rec = recents().filter((r) => !favs.some((f) => Math.abs(f.lat - r.lat) < 1e-3 && Math.abs(f.lon - r.lon) < 1e-3));
    if (favs.length) {
      list.append(h('h4', { class: 'sec' }, tx('Preferiti', 'Favourites', 'Favoris', 'Favoritos', 'Favoriten')));
      for (const f of favs) list.append(placeRow(f, h('button', { class: 'ibtn small', 'aria-label': tx('Togli dai preferiti', 'Remove from favourites', 'Retirer des favoris', 'Quitar de favoritos', 'Aus Favoriten entfernen'), onclick: () => { toggleFavourite(f); renderList(); } }, icon('close'))));
    }
    if (rec.length) {
      list.append(h('h4', { class: 'sec' }, tx('Recenti', 'Recent', 'Récents', 'Recientes', 'Zuletzt')));
      for (const r of rec) list.append(placeRow(r));
    }
  };

  input.addEventListener('input', () => {
    clearTimeout(timer); ctl?.abort();
    results = null; failed = false; busy = input.value.trim().length >= 2;
    renderList();
    if (!busy) return;
    timer = window.setTimeout(async () => {
      ctl = new AbortController();
      const q = input.value;
      try { const r = await searchPlaces(q, ctl.signal); if (q === input.value) { results = r; busy = false; renderList(); } }
      catch (e) { if ((e as Error).name !== 'AbortError') { failed = true; busy = false; renderList(); } }
    }, 380);
  });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && results?.[0]) { input.blur(); const r = results[0]; input.value = ''; results = null; useplace(r); } });

  const render = () => {
    const loc = state.location, gps = loc.source === 'gps', tz = placeTimeZone(loc);
    const sub = [loc.detail, gps && loc.acc ? `±${num(loc.acc)} m` : '', gps && loc.at ? fmtAge(loc.at) : '', tz ? tx(`ora locale di ${tz.split('/').pop()!.replace(/_/g, ' ')}`, `${tz.split('/').pop()!.replace(/_/g, ' ')} time`, `heure de ${tz.split('/').pop()!.replace(/_/g, ' ')}`, `hora de ${tz.split('/').pop()!.replace(/_/g, ' ')}`, `Zeit ${tz.split('/').pop()!.replace(/_/g, ' ')}`) : '']
      .filter(Boolean).join(' · ');
    const fav = loc.source !== 'default' && isFavourite(loc);
    const now = h('div', { class: 'loc-now' },
      h('span', { class: 'loc-ico' }, icon(gps ? 'place' : 'target')),
      h('div', { class: 'loc-txt' }, h('div', { class: 'row-t' }, loc.name),
        h('div', { class: 'row-s' }, sub || `${num(loc.lat, 4)}°, ${num(loc.lon, 4)}°`)),
      loc.source !== 'default' ? h('button', { class: 'ibtn small' + (fav ? ' on' : ''), 'aria-pressed': String(fav), 'aria-label': fav ? tx('Togli dai preferiti', 'Remove from favourites', 'Retirer des favoris', 'Quitar de favoritos', 'Aus Favoriten entfernen') : tx('Aggiungi ai preferiti', 'Add to favourites', 'Ajouter aux favoris', 'Añadir a favoritos', 'Zu Favoriten hinzufügen'),
        onclick: () => { const added = toggleFavourite(loc); feel.toggle(added); toast(added ? tx('Aggiunto ai preferiti', 'Added to favourites', 'Ajouté aux favoris', 'Añadido a favoritos', 'Zu Favoriten hinzugefügt') : tx('Tolto dai preferiti', 'Removed from favourites', 'Retiré des favoris', 'Quitado de favoritos', 'Aus Favoriten entfernt')); render(); } }, icon(fav ? 'check' : 'plus')) : null);
    const modes = h('div', { class: 'chips' },
      h('button', { class: 'chip' + (gps ? ' on' : ''), 'aria-pressed': String(gps), onclick: () => locate(true, true) }, tx('Segui il GPS', 'Follow my GPS', 'Suivre le GPS', 'Seguir mi GPS', 'Meinem GPS folgen')),
      h('button', { class: 'chip' + (!gps ? ' on' : ''), 'aria-pressed': String(!gps), onclick: () => { if (gps) { setLocation({ ...loc, source: 'manual' }); render(); } input.focus(); } }, tx('Luogo fisso', 'Fixed place', 'Lieu fixe', 'Lugar fijo', 'Fester Ort')));
    const hint = h('p', { class: 'muted small' }, gps
      ? tx('La posizione si aggiorna da sola quando apri l\'app.', 'Your location updates by itself whenever you open the app.', 'La position se met à jour à chaque ouverture de l\'app.', 'Tu ubicación se actualiza sola cada vez que abres la app.', 'Dein Standort aktualisiert sich bei jedem Öffnen der App von selbst.')
      : tx('Il cielo resta quello di questo luogo finché non ne scegli un altro.', 'The sky stays the one of this place until you pick another.', 'Le ciel reste celui de ce lieu jusqu\'à ce que vous en choisissiez un autre.', 'El cielo sigue siendo el de este lugar hasta que elijas otro.', 'Der Himmel bleibt der dieses Ortes, bis du einen anderen wählst.'));
    box.replaceChildren(now, modes, hint, input, list);
    renderList();
  };
  refreshUI = () => { if (box.isConnected) render(); else refreshUI = null; };
  render();
  return box;
}

/** Coordinate a mano (sezione avanzata, chiusa di default). */
export function coordinatesSection(): HTMLElement {
  const loc = state.location;
  const lat = h('input', { type: 'number', step: '0.0001', min: '-90', max: '90', value: loc.lat.toFixed(4), class: 'num', inputmode: 'decimal' }) as HTMLInputElement;
  const lon = h('input', { type: 'number', step: '0.0001', min: '-180', max: '180', value: loc.lon.toFixed(4), class: 'num', inputmode: 'decimal' }) as HTMLInputElement;
  const name = h('input', { type: 'text', value: loc.name, class: 'txt' }) as HTMLInputElement;
  const apply = () => {
    const a = +lat.value, b = +lon.value;
    if (!isFinite(a) || !isFinite(b) || Math.abs(a) > 90 || Math.abs(b) > 180) { toast(tx('Coordinate non valide', 'Invalid coordinates', 'Coordonnées invalides', 'Coordenadas no válidas', 'Ungültige Koordinaten')); return; }
    useplace({ lat: a, lon: b, name: name.value.trim() || tx('Luogo personalizzato', 'Custom place', 'Lieu personnalisé', 'Lugar personalizado', 'Eigener Ort'), detail: `${num(a, 4)}°, ${num(b, 4)}°` });
  };
  return h('details', { class: 'adv' }, h('summary', {}, tx('Coordinate (avanzate)', 'Coordinates (advanced)', 'Coordonnées (avancé)', 'Coordenadas (avanzado)', 'Koordinaten (erweitert)')),
    h('div', { class: 'grid2' }, h('label', {}, tx('Latitudine', 'Latitude', 'Latitude', 'Latitud', 'Breitengrad'), lat), h('label', {}, tx('Longitudine', 'Longitude', 'Longitude', 'Longitud', 'Längengrad'), lon)),
    h('label', { class: 'full' }, tx('Nome del luogo', 'Place name', 'Nom du lieu', 'Nombre del lugar', 'Name des Ortes'), name),
    h('button', { class: 'btn ghost', onclick: apply }, tx('Usa queste coordinate', 'Use these coordinates', 'Utiliser ces coordonnées', 'Usar estas coordenadas', 'Diese Koordinaten verwenden')));
}
