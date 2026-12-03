// Riferimenti agli oggetti del cielo, ricerca e dati per la scheda informativa.
import {
  AU_IN_KM, C_KMS, LY_IN_KM, PC_IN_KM, MESSIER_EXTRA, MESSIER_TYPES, PC_IN_LY, constellationById, constellations, messier,
  messierName, radecToVec, starAppMag, starDistPc, starName, starPhysical, starRaDec, starSpectrum, starSubtitle, stars,
} from '../data/catalog';
import { BODIES, SkyFrame, V3, bodyById, v3 } from '../astro/astro';
import { lang, num, tx } from '../i18n';
import { DEEP_TYPE_NAME, deepById, deepForMessier, deepObjects } from '../data/deep';
import { GALACTIC_CENTER_PC } from '../render/background';
import { EXO_CLASS_DESC, EXO_CLASS_NAME, exoHosts, exoPosPc, exoplanets } from '../data/exoplanets';
import { state } from '../state';
import * as A from 'astronomy-engine';
import { CRAFT, allMoons, craftById, craftHelioKm, moonAliases, moonById, moonOffsetKm } from '../data/ephem';
import { allNames } from '../data/names';
import { terminatorHighlights } from './moonAtlas';
import { smallBodies, smallBodyById, smallHelioKm, smallName, smallState, jdToMs } from '../data/smallbodies';
/** Nomi italiani/francesi/spagnoli dei grandi asteroidi (in tedesco come in inglese). */
export const SMALL_LOCAL: Record<string, string> = lang === 'it' ? { Ceres: 'Cerere', Pallas: 'Pallade', Juno: 'Giunone', Vesta: 'Vesta', Hygiea: 'Igea', Eunomia: 'Eunomia', Iris: 'Iride', Hebe: 'Ebe', Flora: 'Flora', Metis: 'Meti', Psyche: 'Psiche', Europa: 'Europa' } : lang === 'fr' ? { Ceres: 'Cérès', Pallas: 'Pallas', Juno: 'Junon', Vesta: 'Vesta', Hygiea: 'Hygie', Iris: 'Iris', Hebe: 'Hébé', Flora: 'Flore', Metis: 'Métis', Psyche: 'Psyché' } : lang === 'es' ? { Pallas: 'Palas', Hygiea: 'Higía', Psyche: 'Psique', Europa: 'Europa' } : {};

export type ObjRef =
  | { kind: 'body'; id: string }
  | { kind: 'star'; index: number }
  | { kind: 'messier'; id: string }
  | { kind: 'constellation'; id: string }
  | { kind: 'iss' }
  | { kind: 'deep'; id: string }
  | { kind: 'exo'; index: number }
  | { kind: 'moon'; id: string }
  | { kind: 'craft'; id: string }
  | { kind: 'small'; id: string };

export const sameRef = (a: ObjRef | null, b: ObjRef | null) => !!a && !!b && JSON.stringify(a) === JSON.stringify(b);

export function refName(r: ObjRef): string {
  switch (r.kind) {
    case 'body': return bodyById(r.id)?.name ?? r.id;
    case 'star': return starName(r.index);
    case 'messier': { const m = messier.find((x) => x.id === r.id); return m ? messierName(m) : r.id; }
    case 'constellation': return constellationById(r.id)?.name ?? r.id;
    case 'iss': return tx('Stazione Spaziale', 'Space Station', 'Station spatiale', 'Estación Espacial', 'Raumstation');
    case 'deep': return deepById(r.id)?.name ?? r.id;
    case 'exo': return exoplanets[r.index]?.name ?? '';
    case 'moon': return moonById(r.id)?.name ?? r.id;
    case 'craft': return craftById(r.id)?.name ?? r.id;
    case 'small': { const b = smallBodyById(r.id); return b ? smallName(b, SMALL_LOCAL) : r.id; }
  }
}

/** Posizione in parsec (eliocentrica EQJ) per oggetti fuori dal Sistema Solare. */
export function refPosPc(r: ObjRef): V3 | null {
  if (r.kind === 'star') return [stars.pos[r.index * 3], stars.pos[r.index * 3 + 1], stars.pos[r.index * 3 + 2]];
  if (r.kind === 'messier') {
    const m = messier.find((x) => x.id === r.id)!;
    const ly = MESSIER_EXTRA[m.id]?.ly ?? 5000;
    return v3.scale(radecToVec(m.ra, m.dec), ly / PC_IN_LY);
  }
  if (r.kind === 'exo') return exoplanets[r.index] ? exoPosPc(r.index, state.time) : null;
  if (r.kind === 'moon' || r.kind === 'craft' || r.kind === 'small') { const k = refHelioKm(r, state.time); return k ? v3.scale(k, 1 / PC_IN_KM) : null; }
  if (r.kind === 'deep') {
    const o = deepById(r.id);
    if (!o) return null;
    if (o.id === 'milkyway') return [...GALACTIC_CENTER_PC] as V3;
    return v3.scale(radecToVec(o.ra, o.dec), o.ly / PC_IN_LY);
  }
  return null;
}

/** Posizione eliocentrica EQJ in km di lune e veicoli spaziali. */
export function refHelioKm(r: ObjRef, t: number): V3 | null {
  if (r.kind === 'craft') return craftHelioKm(r.id, t);
  if (r.kind === 'small') { const b = smallBodyById(r.id); return b ? smallHelioKm(b, t) : null; }
  if (r.kind === 'iss') return craftHelioKm('iss', t);
  if (r.kind === 'moon') {
    const m = moonById(r.id), b = m && bodyById(m.planet);
    if (!m || !b?.body) return null;
    const h = A.HelioVector(b.body, new Date(t));
    const o = moonOffsetKm(m, t);
    return [h.x * AU_IN_KM + o[0], h.y * AU_IN_KM + o[1], h.z * AU_IN_KM + o[2]];
  }
  return null;
}

/** Direzione EQJ dell'oggetto vista dall'osservatore attuale. */
export function refDirection(r: ObjRef, frame: SkyFrame, issDir?: V3 | null): V3 | null {
  if (r.kind === 'body') return frame.bodies.find((b) => b.id === r.id)?.dir ?? null;
  if (r.kind === 'iss') return issDir ?? null;
  if (r.kind === 'constellation') {
    const c = constellationById(r.id);
    if (!c) return null;
    return v3.norm(v3.sub(v3.scale(radecToVec(c.c[0], c.c[1]), 300), frame.observerPc));
  }
  if (r.kind === 'moon' || r.kind === 'craft' || r.kind === 'small') {
    const k = refHelioKm(r, state.time);
    return k ? v3.norm(v3.sub(k, v3.scale(frame.observerPc, PC_IN_KM))) : null;
  }
  const p = refPosPc(r);
  return p ? v3.norm(v3.sub(p, frame.observerPc)) : null;
}

export interface SearchItem {
  ref: ObjRef; name: string; sub: string; key: string; rank: number;
  /** Per ordinare: distanza dal Sole (anni luce), magnitudine apparente, raggio (anni luce). */
  dist?: number; mag?: number; size?: number;
}
const KM_LY = 1 / 9.4607e12;
/** Nomi dei corpi del Sistema solare in italiano, inglese, francese, spagnolo e tedesco: si trovano in qualunque lingua. */
const BODY_ALIAS: Record<string, string> = {
  sun: 'sole sun soleil sol sonne', mercury: 'mercurio mercury mercure merkur', venus: 'venere venus venus', earth: 'terra earth terre tierra erde',
  moon: 'luna moon lune mond', mars: 'marte mars', jupiter: 'giove jupiter jupiter', saturn: 'saturno saturn saturne',
  uranus: 'urano uranus', neptune: 'nettuno neptune neptuno neptun', pluto: 'plutone pluto pluton',
};
const BODY_MAG: Record<string, number> = { sun: -26.7, moon: -12.7, venus: -4.4, jupiter: -2.7, mars: -1.5, mercury: -0.4, saturn: 0.5, uranus: 5.7, neptune: 7.8, pluto: 14.4 };

let index: SearchItem[] | null = null;
/** Da chiamare quando arrivano nuovi dati (lune, veicoli): l'indice di ricerca e le categorie si ricostruiscono. */
export function resetSearchIndex() { index = null; cats = null; }
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export function searchIndex(): SearchItem[] {
  if (index) return index;
  const items: SearchItem[] = [];
  for (const b of BODIES) {
    const au = b.id === 'sun' ? 0 : b.id === 'moon' ? 1 : Math.pow((b.period ?? 365.25) / 365.25, 2 / 3);
    items.push({ ref: { kind: 'body', id: b.id }, name: b.name, sub: kindName(b.kind, false), key: norm(b.name + ' ' + b.id + ' ' + (BODY_ALIAS[b.id] ?? '')), rank: 0,
      dist: au * AU_IN_KM * KM_LY, mag: BODY_MAG[b.id], size: b.radiusKm * KM_LY });
  }
  for (const o of deepObjects()) items.push({ ref: { kind: 'deep', id: o.id }, name: o.name, sub: DEEP_TYPE_NAME(o.type, o.galaxy), key: norm(o.name + ' ' + o.id + ' ' + (o.messier ?? '') + ' ' + (messier.find((m) => m.id === o.messier)?.ngc ?? '') + ' ' + (messier.find((m) => m.id === o.messier)?.ngc ?? '').replace(' ', '') + ' ' + DEEP_TYPE_NAME(o.type, o.galaxy) + (o.id === 'milkyway' ? ' milky way voie lactee via lattea' : '')), rank: o.id === 'milkyway' ? 0.2 : 1.2,
    dist: o.id === 'milkyway' ? 26000 : o.ly, size: o.radiusLy, mag: messier.find((m) => m.id === o.messier)?.mag });
  items.push({ ref: { kind: 'iss' }, name: tx('Stazione Spaziale (ISS)', 'Space Station (ISS)', 'Station spatiale (ISS)', 'Estación Espacial (ISS)', 'Raumstation (ISS)'), sub: tx('Satellite', 'Satellite', 'Satellite', 'Satélite', 'Satellit'), key: 'iss stazione spaziale internazionale space station station spatiale', rank: 0 });
  for (const m of allMoons()) items.push({ ref: { kind: 'moon', id: m.id }, name: m.name, sub: `${tx('Luna di', 'Moon of', 'Lune de', 'Luna de', 'Mond von')} ${bodyById(m.planet)?.name ?? m.planet}`, key: norm(`${m.name} ${m.id} ${moonAliases(m.id)} ${bodyById(m.planet)?.name ?? ''} luna moon lune`), rank: 0.8, size: m.r * KM_LY });
  for (const c of CRAFT) if (c.id !== 'iss') items.push({ ref: { kind: 'craft', id: c.id }, name: c.name, sub: tx('Veicolo spaziale', 'Spacecraft', 'Engin spatial', 'Nave espacial', 'Raumsonde'), key: norm(`${c.name} ${c.id} satellite sonda probe sonde`), rank: 0.6 });
  for (const b of smallBodies()) {
    const name = smallName(b, SMALL_LOCAL);
    items.push({ ref: { kind: 'small', id: b.id }, name, sub: b.comet ? tx('Cometa', 'Comet', 'Comète', 'Cometa', 'Komet') : tx('Asteroide', 'Asteroid', 'Astéroïde', 'Asteroide', 'Asteroid'),
      key: norm(`${name} ${b.name} ${b.comet ? 'cometa comet comete' : 'asteroide asteroid'}`), rank: b.comet ? 0.7 : 0.9, mag: b.peakMag });
  }
  for (const c of constellations) items.push({ ref: { kind: 'constellation', id: c.id }, name: c.name, sub: `${tx('Costellazione', 'Constellation', 'Constellation', 'Constelación', 'Sternbild')} · ${c.la}`, key: norm(c.name + ' ' + c.la + ' ' + c.id + ' ' + (c.alt ?? '')), rank: 1 + c.rank * 0.1 });
  for (const m of messier) if (!deepForMessier(m.id)) items.push({ ref: { kind: 'messier', id: m.id }, name: messierName(m), sub: `${m.id} · ${MESSIER_TYPES[m.type] ?? tx('Oggetto', 'Object', 'Objet', 'Objeto', 'Objekt')}`, key: norm(messierName(m) + ' ' + m.id + ' ' + allNames(m.alt) + ' ' + (m.ngc ?? '') + ' ' + (m.ngc ?? '').replace(' ', '')), rank: (m.id[0] === 'C' ? 2.3 : 2) + Math.min(m.mag, 15) * 0.01,
    dist: MESSIER_EXTRA[m.id]?.ly, mag: m.mag < 50 ? m.mag : undefined });
  for (let i = 0; i < stars.count; i++) {
    const ni = stars.name[i];
    if (ni < 0) continue;
    const [proper, desig, hip] = stars.names[ni];
    items.push({ ref: { kind: 'star', index: i }, name: proper || desig, sub: `${tx('Stella', 'Star', 'Étoile', 'Estrella', 'Stern')}${proper && desig ? ' · ' + desig : ''} · mag ${num(starAppMag(i), 1, 1)}`, key: norm(`${proper} ${desig} hip${hip} ${stars.alias?.[ni] ?? ''}`), rank: (proper ? 1.5 : 4) + starAppMag(i) * 0.05,
      dist: stars.distUnknown[i] ? undefined : starDistPc(i) * 3.26156, mag: starAppMag(i), size: starPhysical(i).R * 696340 * KM_LY });
  }
  for (let i = 0; i < exoplanets.length; i++) {
    const p = exoplanets[i], hst = exoHosts[p.host];
    items.push({ ref: { kind: 'exo', index: i }, name: p.name, sub: `${tx('Esopianeta', 'Exoplanet', 'Exoplanète', 'Exoplaneta', 'Exoplanet')} · ${EXO_CLASS_NAME(p.cls)} · ${hst.name}`,
      key: norm(`${p.name} ${p.name.replace(/\s+/g, '')} ${hst.name} ${EXO_CLASS_NAME(p.cls)} exoplanet esopianeta exoplanete`), rank: 3 + (p.name.length > 14 ? 0.2 : 0),
      dist: hst.distPc * 3.26156, size: p.radiusEarth * 6371 / 9.4607e12 });
  }
  index = items;
  return items;
}

// ---------------------------------------------------------------------------
// Categorie: ogni oggetto del catalogo appartiene ad almeno una categoria
// ---------------------------------------------------------------------------
export interface Category { id: string; name: string; icon: string; items: SearchItem[] }

const MESSIER_GROUP: Record<string, string> = {
  s: 'galaxies', sg: 'galaxies', sd: 'galaxies', s0: 'galaxies', e: 'galaxies', i: 'galaxies',
  gc: 'clusters', oc: 'clusters', pos: 'clusters', ast: 'clusters', ds: 'clusters',
  en: 'nebulae', rn: 'nebulae', bn: 'nebulae', sfr: 'nebulae', pn: 'nebulae', snr: 'nebulae', dn: 'nebulae',
};
const DEEP_GROUP: Record<string, string> = {
  galaxy: 'galaxies', nebula: 'nebulae', pn: 'nebulae', snr: 'nebulae', gc: 'clusters', oc: 'clusters',
  blackhole: 'exotic', quasar: 'exotic', pulsar: 'exotic',
};

let cats: Category[] | null = null;
export function categories(): Category[] {
  if (cats) return cats;
  const C = (id: string, name: string, icon: string): Category => ({ id, name, icon, items: [] });
  const list = [
    C('solar', tx('Sistema solare', 'Solar System', 'Système solaire', 'Sistema Solar', 'Sonnensystem'), '☉'),
    C('moons', tx('Lune', 'Moons', 'Lunes', 'Lunas', 'Monde'), '☾'),
    C('craft', tx('Satelliti e sonde', 'Satellites & probes', 'Satellites et sondes', 'Satélites y sondas', 'Satelliten und Sonden'), '⌁'),
    C('small', tx('Comete e asteroidi', 'Comets & asteroids', 'Comètes et astéroïdes', 'Cometas y asteroides', 'Kometen und Asteroiden'), '☄'),
    C('stars', tx('Stelle', 'Stars', 'Étoiles', 'Estrellas', 'Sterne'), '✦'),
    C('constellations', tx('Costellazioni', 'Constellations', 'Constellations', 'Constelaciones', 'Sternbilder'), '✧'),
    C('galaxies', tx('Galassie', 'Galaxies', 'Galaxies', 'Galaxias', 'Galaxien'), '◎'),
    C('nebulae', tx('Nebulose', 'Nebulae', 'Nébuleuses', 'Nebulosas', 'Nebel'), '☁'),
    C('clusters', tx('Ammassi stellari', 'Star clusters', 'Amas d\'étoiles', 'Cúmulos estelares', 'Sternhaufen'), '⁂'),
    C('exotic', tx('Buchi neri, quasar e pulsar', 'Black holes, quasars & pulsars', 'Trous noirs, quasars et pulsars', 'Agujeros negros, cuásares y púlsares', 'Schwarze Löcher, Quasare und Pulsare'), '●'),
    C('exoplanets', tx('Esopianeti', 'Exoplanets', 'Exoplanètes', 'Exoplanetas', 'Exoplaneten'), '◐'),
    C('messier', tx('Catalogo di Messier', 'Messier catalogue', 'Catalogue de Messier', 'Catálogo Messier', 'Messier-Katalog'), 'M'),
    C('caldwell', tx('Catalogo Caldwell', 'Caldwell catalogue', 'Catalogue de Caldwell', 'Catálogo Caldwell', 'Caldwell-Katalog'), 'C'),
  ];
  const by = Object.fromEntries(list.map((c) => [c.id, c]));
  for (const it of searchIndex()) {
    const r = it.ref;
    let g = '';
    if (r.kind === 'body') g = 'solar';
    else if (r.kind === 'moon') g = 'moons';
    else if (r.kind === 'iss' || r.kind === 'craft') g = 'craft';
    else if (r.kind === 'small') g = 'small';
    else if (r.kind === 'star') g = 'stars';
    else if (r.kind === 'constellation') g = 'constellations';
    else if (r.kind === 'deep') g = deepById(r.id)?.id === 'milkyway' ? 'galaxies' : DEEP_GROUP[deepById(r.id)?.type ?? ''] ?? 'nebulae';
    else if (r.kind === 'exo') g = 'exoplanets';
    else if (r.kind === 'messier') g = MESSIER_GROUP[messier.find((m) => m.id === r.id)?.type ?? ''] ?? 'nebulae';
    by[g]?.items.push(it);
  }
  // cataloghi: tutti gli oggetti, anche quelli che hanno un render dedicato
  for (const m of messier) {
    const d = deepForMessier(m.id);
    const ref: ObjRef = d ? { kind: 'deep', id: d.id } : { kind: 'messier', id: m.id };
    const name = d ? d.name : messierName(m);
    const item: SearchItem = { ref, name: name === m.id ? m.id : `${m.id} · ${name}`, sub: `${MESSIER_TYPES[m.type] ?? ''}${m.ngc ? ' · ' + m.ngc : ''}`, key: norm(`${m.id} ${name} ${m.ngc ?? ''}`), rank: +m.id.slice(1),
      dist: d ? d.ly : MESSIER_EXTRA[m.id]?.ly, mag: m.mag < 50 ? m.mag : undefined, size: d?.radiusLy };
    (m.id[0] === 'C' ? by.caldwell : by.messier).items.push(item);
  }
  for (const c of list) c.items = sortItems(c.items, 'name');
  // categorie vuote (per esempio senza comete del momento) non si mostrano
  cats = list.filter((c) => c.items.length > 0);
  return list;
}

export type SortKey = 'name' | 'dist' | 'mag' | 'size';
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
/** Ordina: nome (A→Z, numeri in ordine naturale), distanza crescente, luminosità (magnitudine crescente), dimensione decrescente. */
export function sortItems(items: SearchItem[], key: SortKey): SearchItem[] {
  const v = (it: SearchItem) => (key === 'dist' ? it.dist : key === 'mag' ? it.mag : key === 'size' ? it.size : undefined);
  return [...items].sort((a, b) => {
    if (key === 'name') return collator.compare(a.name, b.name);
    const va = v(a), vb = v(b);
    if (va == null && vb == null) return collator.compare(a.name, b.name);
    if (va == null) return 1;
    if (vb == null) return -1;
    return key === 'size' ? vb - va : va - vb;
  });
}

export function filterItems(items: SearchItem[], q: string) {
  const nq = norm(q.trim());
  return nq ? items.filter((it) => it.key.includes(nq) || norm(it.name).includes(nq)) : items;
}

export function search(q: string, limit = 80): SearchItem[] {
  return searchEx(q, limit).items;
}

/** Distanza di Damerau–Levenshtein (con scambio di lettere adiacenti), interrotta oltre `max`. */
function editDist(a: string, b: string, max: number): number {
  const n = a.length, m = b.length;
  if (Math.abs(n - m) > max) return max + 1;
  let p2: number[] = [], p1: number[] = Array.from({ length: m + 1 }, (_, j) => j), cur: number[] = [];
  for (let i = 1; i <= n; i++) {
    cur = [i];
    let best = i;
    for (let j = 1; j <= m; j++) {
      const c = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
      let v = Math.min(p1[j] + 1, cur[j - 1] + 1, p1[j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 1);
      cur[j] = v;
      if (v < best) best = v;
    }
    if (best > max) return max + 1;
    p2 = p1; p1 = cur;
  }
  return p1[m];
}

/** Errori tollerati: nessuno sotto le 4 lettere, 1 fino a 6, 2 oltre. */
const allowed = (len: number) => (len < 4 ? 0 : len <= 6 ? 1 : 2);
const tokensOf = (key: string) => [...new Set(key.split(/[^a-z0-9]+/).filter((w) => w.length >= 3))];
/** Parole del catalogo → oggetti che le contengono (le distanze si calcolano una volta per parola, non per oggetto). */
let tokIndex: { toks: string[]; items: SearchItem[][] } | null = null;
let tokIndexOf: SearchItem[] | null = null;
function tokenIndex() {
  const all = searchIndex();
  if (tokIndex && tokIndexOf === all) return tokIndex;
  const map = new Map<string, SearchItem[]>();
  for (const it of all) for (const t of tokensOf(it.key)) { const l = map.get(t); if (l) l.push(it); else map.set(t, [it]); }
  tokIndex = { toks: [...map.keys()], items: [...map.values()] };
  tokIndexOf = all;
  return tokIndex;
}

/** Distanza di una parola cercata da una parola del catalogo, intera o come inizio di parola. */
function wordDist(w: string, t: string, max: number) {
  if (t.startsWith(w)) return 0;
  let d = max + 1;
  if (Math.abs(t.length - w.length) <= max) d = editDist(w, t, max);
  if (d > 0 && t.length > w.length) d = Math.min(d, editDist(w, t.slice(0, w.length), Math.min(max, d - 1)));
  return d;
}

/**
 * Ricerca nel catalogo, in qualunque lingua: prima il nome esatto, poi i nomi che iniziano così, poi le parole
 * (anche nelle altre lingue: «Saturne», «Mond», «Ganymede»), poi il resto. Se i risultati sono pochi, anche i nomi
 * scritti con qualche errore («Betelgeuze», «Andromda», «Jupyter»): `fuzzy` dice che sono solo suggerimenti.
 */
export function searchEx(q: string, limit = 80): { items: SearchItem[]; fuzzy: boolean } {
  const nq = norm(q.trim());
  if (!nq) return { items: [], fuzzy: false };
  const tiers: SearchItem[][] = [[], [], [], [], []];
  for (const it of searchIndex()) {
    if (!it.key.includes(nq)) continue;
    const n = norm(it.name);
    const tier = n === nq ? 0 : n.startsWith(nq) ? 1 : (' ' + it.key + ' ').includes(' ' + nq + ' ') ? 2 : (' ' + it.key).includes(' ' + nq) ? 3 : 4;
    tiers[tier].push(it);
  }
  // con tantissimi risultati, solo quelli più pertinenti
  if (tiers[4].length > 3000) tiers[4] = tiers[4].slice(0, 3000);
  const byRank = (l: SearchItem[]) => l.sort((a, b) => a.rank - b.rank || collator.compare(a.name, b.name));
  const found = [...byRank(tiers[0]), ...sortItems(tiers[1], 'name'), ...byRank(tiers[2]), ...byRank(tiers[3]), ...sortItems(tiers[4], 'name')].slice(0, limit);
  // bastano i risultati, o una parola cercata è già un nome vero: niente suggerimenti per errori di battitura
  if (found.length >= 5 || tiers[0].length + tiers[1].length + tiers[2].length > 0) return { items: found, fuzzy: false };
  // tolleranza agli errori di battitura: ogni parola cercata deve somigliare a una parola dell'oggetto
  const words = nq.split(/[^a-z0-9]+/).filter(Boolean);
  if (!words.some((w) => allowed(w.length) > 0)) return { items: found, fuzzy: false };
  const { toks, items } = tokenIndex();
  let score: Map<SearchItem, number> | null = null;
  for (const w of words) {
    const max = allowed(w.length);
    const best = new Map<SearchItem, number>();
    const c0 = w.charCodeAt(0), c1 = w.charCodeAt(1);
    for (let i = 0; i < toks.length; i++) {
      const t = toks[i];
      // veloce: l'errore quasi mai è sulla prima lettera (si accettano però le prime due scambiate o una in più/in meno)
      const t0 = t.charCodeAt(0);
      if (t0 !== c0 && t.charCodeAt(1) !== c0 && t0 !== c1) continue;
      if (t.length + max < w.length) continue;
      const d = max ? wordDist(w, t, max) : (t.startsWith(w) ? 0 : 1);
      if (d > max) continue;
      for (const it of items[i]) { const p = best.get(it); if (p == null || d < p) best.set(it, d); }
    }
    if (!score) score = best;
    else { const next = new Map<SearchItem, number>(); for (const [it, d] of best) { const p = score.get(it); if (p != null) next.set(it, p + d); } score = next; }
    if (!score.size) break;
  }
  const seen = new Set(found);
  const near = [...(score ?? new Map<SearchItem, number>())].filter(([it, d]) => d > 0 && !seen.has(it))
    .sort((a, b) => a[1] - b[1] || a[0].rank - b[0].rank || collator.compare(a[0].name, b[0].name));
  const extra = near.slice(0, Math.max(0, Math.min(limit, 20) - found.length)).map((x) => x[0]);
  return { items: [...found, ...extra], fuzzy: !found.length && extra.length > 0 };
}

// ---------------------------------------------------------------------------
// Dati per la scheda informativa
// ---------------------------------------------------------------------------

export interface InfoData {
  title: string;
  subtitle: string;
  facts: [string, string][];
  desc?: string;
  lightYears?: number;
  lightSeconds?: number;
  canFly: boolean;
}

const fmt = (n: number, d = 0) => num(n, d);
const LY = () => tx('anni luce', 'light years', 'années-lumière', 'años luz', 'Lichtjahre');
const MLY = () => tx('milioni di anni luce', 'million light years', 'millions d\'années-lumière', 'millones de años luz', 'Millionen Lichtjahre');

function kindName(k: string, long: boolean) {
  if (k === 'star') return tx('Stella', 'Star', 'Étoile', 'Estrella', 'Stern');
  if (k === 'moon') return long ? tx('Satellite naturale', 'Natural satellite', 'Satellite naturel', 'Satélite natural', 'Natürlicher Satellit') : tx('Satellite', 'Satellite', 'Satellite', 'Satélite', 'Satellit');
  if (k === 'dwarf') return tx('Pianeta nano', 'Dwarf planet', 'Planète naine', 'Planeta enano', 'Zwergplanet');
  return tx('Pianeta', 'Planet', 'Planète', 'Planeta', 'Planet');
}

export function formatDistanceKm(km: number): string {
  if (km < 1) return `${fmt(km * 1000)} m`;
  if (km < 10) return `${fmt(km, 1)} km`;
  if (km < 1e6) return `${fmt(km)} km`;
  if (km < 0.05 * LY_IN_KM) {
    const au = km / AU_IN_KM;
    return au < 0.1 ? `${fmt(km / 1e6, 2)} ${tx('milioni di km', 'million km', 'millions de km', 'millones de km', 'Millionen km')}` : `${fmt(au, 2)} ${tx('UA', 'AU', 'UA', 'UA', 'AE')}`;
  }
  const ly = km / LY_IN_KM;
  if (ly < 1e6) return `${fmt(ly, ly < 10 ? 2 : 0)} ${LY()}`;
  return `${fmt(ly / 1e6, 2)} ${MLY()}`;
}

export function info(r: ObjRef, frame: SkyFrame): InfoData {
  if (r.kind === 'small') {
    const b = smallBodyById(r.id);
    if (!b) return { title: r.id, subtitle: '', facts: [], canFly: false };
    const st = smallState(b, state.time);
    const name = smallName(b, SMALL_LOCAL);
    const when = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
    const eye = st.mag < 6 ? tx('a occhio nudo', 'naked eye', 'à l\'œil nu', 'a simple vista', 'mit bloßem Auge') : st.mag < 9 ? tx('con un binocolo', 'with binoculars', 'aux jumelles', 'con prismáticos', 'mit dem Fernglas') : st.mag < 13 ? tx('con un telescopio', 'with a telescope', 'au télescope', 'con telescopio', 'mit Teleskop') : tx('solo con grandi telescopi', 'large telescopes only', 'grands télescopes seulement', 'solo grandes telescopios', 'nur große Teleskope');
    const facts: [string, string][] = [
      [tx('Luminosità', 'Brightness', 'Luminosité', 'Brillo', 'Helligkeit'), `mag ${num(st.mag, 1, 1)} · ${eye}`],
      [tx('Distanza dalla Terra', 'Distance from Earth', 'Distance de la Terre', 'Distancia a la Tierra', 'Entfernung zur Erde'), `${num(st.delta, 2)} ${tx('UA', 'AU', 'UA', 'UA', 'AE')}`],
      [tx('Distanza dal Sole', 'Distance from the Sun', 'Distance du Soleil', 'Distancia al Sol', 'Entfernung zur Sonne'), `${num(st.r, 2)} ${tx('UA', 'AU', 'UA', 'UA', 'AE')}`],
    ];
    if (b.comet) {
      facts.push([tx('Perielio', 'Perihelion', 'Périhélie', 'Perihelio', 'Perihel'), `${when(jdToMs(b.tp))} · ${num(b.q, 2)} ${tx('UA', 'AU', 'UA', 'UA', 'AE')}`]);
      if (b.peakMag < st.mag - 0.2) facts.push([tx('Più luminosa', 'Brightest', 'Plus brillante', 'Máximo brillo', 'Am hellsten'), `${when(jdToMs(b.peakJd))} · mag ${num(b.peakMag, 1, 1)}`]);
    } else facts.push([tx('Orbita', 'Orbit', 'Orbite', 'Órbita', 'Umlaufbahn'), `${num(Math.pow(b.q / (1 - b.e), 1.5), 1)} ${tx('anni', 'years', 'ans', 'años', 'Jahre')}`]);
    return {
      title: name, subtitle: b.comet ? tx('Cometa · in tempo reale', 'Comet · live', 'Comète · en temps réel', 'Cometa · en directo', 'Komet · live') : tx('Asteroide · in tempo reale', 'Asteroid · live', 'Astéroïde · en temps réel', 'Asteroide · en directo', 'Asteroid · live'),
      facts, canFly: false, lightSeconds: st.delta * AU_IN_KM / C_KMS,
      desc: b.comet
        ? tx('Una palla di ghiaccio e polvere: avvicinandosi al Sole si scalda, si circonda di una chioma e allunga la coda. Posizione calcolata dagli elementi orbitali di NASA/JPL.',
          'A ball of ice and dust: as it nears the Sun it warms up, grows a coma and stretches out its tail. Position computed from NASA/JPL orbital elements.',
          'Une boule de glace et de poussière : en s\'approchant du Soleil, elle se réchauffe, s\'entoure d\'une chevelure et déploie sa queue. Position calculée à partir des éléments orbitaux de la NASA/JPL.', 'Una bola de hielo y polvo: al acercarse al Sol se calienta, forma una coma y extiende su cola. Posición calculada con elementos orbitales de NASA/JPL.', 'Eine Kugel aus Eis und Staub: Nahe der Sonne erwärmt sie sich, bildet eine Koma und streckt ihren Schweif aus. Position aus NASA/JPL-Bahnelementen berechnet.')
        : tx('Uno dei grandi asteroidi della fascia principale, tra Marte e Giove. Posizione calcolata dagli elementi orbitali di NASA/JPL.',
          'One of the large main-belt asteroids, between Mars and Jupiter. Position computed from NASA/JPL orbital elements.',
          'L\'un des grands astéroïdes de la ceinture principale, entre Mars et Jupiter. Position calculée à partir des éléments orbitaux de la NASA/JPL.', 'Uno de los grandes asteroides del cinturón principal, entre Marte y Júpiter. Posición calculada con elementos orbitales de NASA/JPL.', 'Einer der großen Asteroiden des Hauptgürtels zwischen Mars und Jupiter. Position aus NASA/JPL-Bahnelementen berechnet.'),
    };
  }
  if (r.kind === 'moon' || r.kind === 'craft') {
    const here = v3.scale(frame.observerPc, PC_IN_KM);
    const pos = refHelioKm(r, state.time);
    const distKm = pos ? v3.len(v3.sub(pos, here)) : 0;
    const dist = distKm > 1e7 ? `${num(distKm / AU_IN_KM, 2)} ${tx('UA', 'AU', 'UA', 'UA', 'AE')}` : `${fmt(distKm)} km`;
    if (r.kind === 'moon') {
      const m = moonById(r.id)!;
      const pl = bodyById(m.planet)?.name ?? m.planet;
      const per = 360 / m.n / 86400;
      return { title: m.name, subtitle: `${tx('Luna di', 'Moon of', 'Lune de', 'Luna de', 'Mond von')} ${pl}`, canFly: true, lightSeconds: distKm / C_KMS,
        facts: [[tx('Distanza', 'Distance', 'Distance', 'Distancia', 'Entfernung'), dist], [tx('Raggio', 'Radius', 'Rayon', 'Radio', 'Radius'), `${fmt(m.r)} km`],
          [tx('Distanza dal pianeta', 'Distance from planet', 'Distance à la planète', 'Distancia al planeta', 'Abstand zum Planeten'), `${fmt(m.a)} km`],
          [tx('Orbita', 'Orbit', 'Orbite', 'Órbita', 'Umlaufbahn'), per < 2 ? `${num(per * 24, 1)} ${tx('ore', 'hours', 'heures', 'horas', 'Stunden')}` : `${num(per, 1)} ${tx('giorni', 'days', 'jours', 'días', 'Tage')}`]] };
    }
    const c = craftById(r.id)!;
    const facts: [string, string][] = [[tx('Distanza', 'Distance', 'Distance', 'Distancia', 'Entfernung'), dist], [tx('Dimensioni', 'Size', 'Taille', 'Tamaño', 'Größe'), `${fmt(c.sizeKm * 1000)} m`]];
    if (c.kind === 'leo' && pos) {
      const e = A.HelioVector(A.Body.Earth, new Date(state.time));
      const alt = v3.len(v3.sub(pos, [e.x * AU_IN_KM, e.y * AU_IN_KM, e.z * AU_IN_KM])) - 6371;
      facts.push([tx('Quota', 'Altitude', 'Altitude', 'Altitud', 'Höhe'), `${fmt(alt)} km`]);
    }
    return { title: c.name, subtitle: c.kind === 'leo' ? tx('Satellite · in tempo reale', 'Satellite · live', 'Satellite · en temps réel', 'Satélite · en directo', 'Satellit · live') : tx('Sonda · in tempo reale', 'Probe · live', 'Sonde · en temps réel', 'Sonda · en directo', 'Sonde · live'),
      facts, desc: c.desc, canFly: !!pos, lightSeconds: distKm / C_KMS };
  }
  if (r.kind === 'exo') {
    const p = exoplanets[r.index], hst = exoHosts[p.host];
    const ly = hst.distPc * PC_IN_LY;
    const facts: [string, string][] = [
      [tx('Stella', 'Star', 'Étoile', 'Estrella', 'Stern'), hst.name],
      [tx('Distanza', 'Distance', 'Distance', 'Distancia', 'Entfernung'), `${fmt(ly, ly < 20 ? 1 : 0)} ${LY()}`],
      [tx('Raggio', 'Radius', 'Rayon', 'Radio', 'Radius'), `${num(p.radiusEarth, p.radiusEarth < 3 ? 2 : 1)} × ${tx('Terra', 'Earth', 'Terre', 'Tierra', 'Erde')}`],
    ];
    if (p.massEarth > 0) facts.push([tx('Massa', 'Mass', 'Masse', 'Masa', 'Masse'), p.massEarth > 300 ? `${num(p.massEarth / 317.8, 2)} × ${tx('Giove', 'Jupiter', 'Jupiter', 'Júpiter', 'Jupiter')}` : `${num(p.massEarth, 1)} × ${tx('Terra', 'Earth', 'Terre', 'Tierra', 'Erde')}`]);
    facts.push([tx('Anno (orbita)', 'Year (orbit)', 'Année (orbite)', 'Año (órbita)', 'Jahr (Umlauf)'), p.periodD < 2 ? `${num(p.periodD * 24, 1)} ${tx('ore', 'hours', 'heures', 'horas', 'Stunden')}` : p.periodD < 730 ? `${num(p.periodD, 1)} ${tx('giorni', 'days', 'jours', 'días', 'Tage')}` : `${num(p.periodD / 365.25, 1)} ${tx('anni', 'years', 'ans', 'años', 'Jahre')}`]);
    facts.push([tx('Distanza dalla stella', 'Distance from star', 'Distance à l\'étoile', 'Distancia a la estrella', 'Abstand zum Stern'), `${num(p.aAU, p.aAU < 1 ? 3 : 2)} ${tx('UA', 'AU', 'UA', 'UA', 'AE')}`]);
    facts.push([tx('Temperatura', 'Temperature', 'Température', 'Temperatura', 'Temperatur'), `≈ ${fmt(p.eqTempK - 273)} °C`]);
    if (p.year) facts.push([tx('Scoperto', 'Discovered', 'Découverte', 'Descubierto', 'Entdeckt'), `${p.year} · ${p.method}`]);
    return { title: p.name, subtitle: `${tx('Esopianeta', 'Exoplanet', 'Exoplanète', 'Exoplaneta', 'Exoplanet')} · ${EXO_CLASS_NAME(p.cls)}`, facts,
      desc: EXO_CLASS_DESC(p.cls) + ' ' + tx('Render generato dai dati reali (raggio e temperatura).', 'Render generated from real data (radius and temperature).', 'Rendu généré à partir des données réelles (rayon et température).', 'Imagen generada a partir de datos reales (radio y temperatura).', 'Aus echten Daten erzeugte Darstellung (Radius und Temperatur).'), lightYears: ly, canFly: true };
  }
  if (r.kind === 'deep') {
    const o = deepById(r.id)!;
    const facts: [string, string][] = [[tx('Distanza', 'Distance', 'Distance', 'Distancia', 'Entfernung'), o.ly >= 1e6 ? `${fmt(o.ly / 1e6, 2)} ${MLY()}` : `${fmt(o.ly)} ${LY()}`]];
    if (o.id === 'milkyway') facts[0] = [tx('Distanza dal centro', 'Distance to centre', 'Distance au centre', 'Distancia al centro', 'Abstand zum Zentrum'), `${fmt(o.ly)} ${LY()}`];
    facts.push([o.type === 'blackhole' || o.type === 'quasar' || o.type === 'pulsar' ? tx('Dimensione mostrata', 'Size shown', 'Taille affichée', 'Tamaño mostrado', 'Dargestellte Größe') : tx('Diametro', 'Diameter', 'Diamètre', 'Diámetro', 'Durchmesser'), `${fmt(o.radiusLy * 2, o.radiusLy < 1 ? 3 : 0)} ${LY()}`]);
    if (o.mass) facts.push([tx('Massa', 'Mass', 'Masse', 'Masa', 'Masse'), o.mass]);
    return { title: o.name, subtitle: DEEP_TYPE_NAME(o.type, o.galaxy), facts, desc: o.desc, lightYears: o.id === 'milkyway' ? undefined : o.ly, canFly: true };
  }
  if (r.kind === 'body') {
    const b = bodyById(r.id)!;
    const sb = frame.bodies.find((x) => x.id === r.id);
    const facts: [string, string][] = [];
    if (sb) {
      facts.push([tx('Distanza', 'Distance', 'Distance', 'Distancia', 'Entfernung'), formatDistanceKm(sb.distKm)]);
      if (sb.mag < 30) facts.push([tx('Magnitudine', 'Magnitude', 'Magnitude', 'Magnitud', 'Helligkeit (mag)'), num(sb.mag, 1, 1)]);
      facts.push([tx('Diametro apparente', 'Apparent diameter', 'Diamètre apparent', 'Diámetro aparente', 'Scheinbarer Durchmesser'), `${((sb.angRadius * 2 * 180 * 3600) / Math.PI).toFixed(0)}″`]);
    }
    facts.push([tx('Raggio', 'Radius', 'Rayon', 'Radio', 'Radius'), `${fmt(b.radiusKm)} km`]);
    if (r.id === 'moon' && state.placeId === 'earth') {
      // atlante: i rilievi lungo il terminatore, dove le ombre lunghe li fanno risaltare
      const term = terminatorHighlights(frame, new Date(state.time));
      if (term.length) facts.push([tx('Da guardare al terminatore', 'Along the terminator', 'Le long du terminateur', 'En el terminador', 'Am Terminator'), term.join(', ')]);
    }
    return { title: b.name, subtitle: kindName(b.kind, true), facts, desc: b.desc, lightSeconds: sb ? sb.distKm / C_KMS : undefined, canFly: true };
  }
  if (r.kind === 'star') {
    const i = r.index;
    const dpc = starDistPc(i);
    const ly = dpc * PC_IN_LY;
    const ph = starPhysical(i);
    const { ra, dec } = starRaDec(i);
    const con = constellationById(stars.con[i]);
    const facts: [string, string][] = [
      [tx('Distanza', 'Distance', 'Distance', 'Distancia', 'Entfernung'), stars.distUnknown[i] ? tx('sconosciuta', 'unknown', 'inconnue', 'desconocido', 'unbekannt') : `${fmt(ly, ly < 20 ? 2 : 0)} ${LY()}`],
      [tx('Magnitudine', 'Magnitude', 'Magnitude', 'Magnitud', 'Helligkeit (mag)'), num(starAppMag(i), 2, 2)],
      [tx('Temperatura', 'Temperature', 'Température', 'Temperatura', 'Temperatur'), `${fmt(Math.round(ph.T / 100) * 100)} K`],
      [tx('Luminosità', 'Luminosity', 'Luminosité', 'Luminosidad', 'Leuchtkraft'), `${fmt(ph.L, ph.L < 10 ? 2 : 0)} × ${tx('Sole', 'Sun', 'Soleil', 'Sol', 'Sonne')}`],
      [tx('Raggio stimato', 'Estimated radius', 'Rayon estimé', 'Radio estimado', 'Geschätzter Radius'), `${fmt(ph.R, ph.R < 10 ? 2 : 0)} × ${tx('Sole', 'Sun', 'Soleil', 'Sol', 'Sonne')}`],
      [tx('Coordinate', 'Coordinates', 'Coordonnées', 'Coordenadas', 'Koordinaten'), `${tx('AR', 'RA', 'AD', 'AR', 'RA')} ${(ra / 15).toFixed(2)}h · Dec ${dec.toFixed(1)}°`],
    ];
    const sp = starSpectrum(i);
    if (sp) facts.splice(2, 0, [tx('Tipo spettrale', 'Spectral type', 'Type spectral', 'Tipo espectral', 'Spektraltyp'), sp]);
    return {
      title: starName(i), subtitle: [tx('Stella', 'Star', 'Étoile', 'Estrella', 'Stern'), starSubtitle(i), con ? `${tx('in', 'in', 'dans', 'en', 'in')} ${con.name}` : ''].filter(Boolean).join(' · '),
      facts, desc: starDescription(ph.T, ph.R), lightYears: stars.distUnknown[i] ? undefined : ly, canFly: !stars.distUnknown[i],
    };
  }
  if (r.kind === 'messier') {
    const m = messier.find((x) => x.id === r.id)!;
    const ex = MESSIER_EXTRA[m.id];
    const facts: [string, string][] = [[tx('Catalogo', 'Catalogue', 'Catalogue', 'Catálogo', 'Katalog'), m.id], [tx('Magnitudine', 'Magnitude', 'Magnitude', 'Magnitud', 'Helligkeit (mag)'), num(m.mag, 1, 1)]];
    if (ex) facts.unshift([tx('Distanza', 'Distance', 'Distance', 'Distancia', 'Entfernung'), ex.ly >= 1e6 ? `${fmt(ex.ly / 1e6, 2)} ${MLY()}` : `${fmt(ex.ly)} ${LY()}`]);
    return { title: messierName(m), subtitle: MESSIER_TYPES[m.type] ?? tx('Oggetto del profondo cielo', 'Deep-sky object', 'Objet du ciel profond', 'Objeto de cielo profundo', 'Deep-Sky-Objekt'), facts, lightYears: ex?.ly, canFly: !!ex };
  }
  if (r.kind === 'constellation') {
    const c = constellationById(r.id)!;
    return { title: c.name, subtitle: `${tx('Costellazione', 'Constellation', 'Constellation', 'Constelación', 'Sternbild')} · ${c.la}`, facts: [[tx('Genitivo', 'Genitive', 'Génitif', 'Genitivo', 'Genitiv'), c.gen], [tx('Sigla', 'Abbreviation', 'Abréviation', 'Abreviatura', 'Abkürzung'), c.id]], desc: tx('Le stelle di una costellazione sembrano vicine, ma spesso sono a distanze molto diverse: prova a guardarle dalla navicella.', 'The stars of a constellation look close together, but they are often at very different distances: try viewing them from the spaceship.', 'Les étoiles d\'une constellation semblent proches, mais elles sont souvent à des distances très différentes : essayez de les voir depuis le vaisseau.', 'Las estrellas de una constelación parecen cercanas, pero a menudo están a distancias muy distintas: prueba a verlas desde la nave.', 'Die Sterne eines Sternbilds wirken nah beieinander, liegen aber oft in ganz verschiedenen Entfernungen: Betrachte sie mal vom Raumschiff aus.'), canFly: false };
  }
  return {
    title: tx('Stazione Spaziale Internazionale', 'International Space Station', 'Station spatiale internationale', 'Estación Espacial Internacional', 'Internationale Raumstation'),
    subtitle: tx('Satellite con equipaggio', 'Crewed satellite', 'Satellite habité', 'Satélite tripulado', 'Bemannter Satellit'),
    facts: [[tx('Quota', 'Altitude', 'Altitude', 'Altitud', 'Höhe'), '≈ 420 km'], [tx('Velocità', 'Speed', 'Vitesse', 'Velocidad', 'Geschwindigkeit'), `${num(27600)} km/h`], [tx('Giro della Terra', 'Orbit of Earth', 'Tour de la Terre', 'Órbita de la Tierra', 'Erdumlaufbahn'), '≈ 92 min']],
    desc: tx('Il più grande oggetto costruito dall\'uomo nello spazio. Si vede a occhio nudo come una stella che si muove veloce, senza lampeggiare. Con la navicella puoi raggiungerla e seguirla nella sua orbita.', 'The largest human-made object in space. It is visible to the naked eye as a fast-moving star that does not blink. You can fly the spaceship to it and follow it along its orbit.', 'Le plus grand objet construit par l\'homme dans l\'espace. On la voit à l\'œil nu comme une étoile qui se déplace vite, sans clignoter. Avec le vaisseau, vous pouvez la rejoindre et la suivre sur son orbite.', 'El mayor objeto humano en el espacio. Se ve a simple vista como una estrella rápida que no parpadea. Puedes volar con la nave hasta ella y seguirla en su órbita.', 'Das größte von Menschen gebaute Objekt im All. Mit bloßem Auge sieht sie aus wie ein schneller Stern, der nicht blinkt. Du kannst mit dem Raumschiff hinfliegen und ihr auf ihrer Bahn folgen.'),
    canFly: !!craftHelioKm('iss', state.time),
  };
}

function starDescription(T: number, R: number) {
  const type = T > 25000 ? tx('blu e caldissima', 'blue and extremely hot', 'bleue et extrêmement chaude', 'azul y extremadamente caliente', 'blau und extrem heiß')
    : T > 10000 ? tx('bianco-azzurra', 'blue-white', 'blanc-bleu', 'blanquiazul', 'bläulich weiß')
    : T > 7500 ? tx('bianca', 'white', 'blanche', 'blanca', 'weiß')
    : T > 6000 ? tx('bianco-gialla', 'yellow-white', 'blanc-jaune', 'blanco-amarilla', 'gelblich weiß')
    : T > 5000 ? tx('gialla, come il Sole', 'yellow, like the Sun', 'jaune, comme le Soleil', 'amarilla, como el Sol', 'gelb wie die Sonne')
    : T > 3700 ? tx('arancione', 'orange', 'orange', 'naranja', 'orange')
    : tx('rossa e relativamente fredda', 'red and relatively cool', 'rouge et relativement froide', 'roja y relativamente fría', 'rot und relativ kühl');
  const a = /^[aeiou]/i.test(type) ? 'an' : 'a';
  if (R > 100) return tx(`È una supergigante ${type}.`, `It is ${a} ${type} supergiant.`, `C'est une supergéante ${type}.`, `Es una supergigante ${type}.`, `Ein Überriese – ${type}.`);
  if (R > 10) return tx(`È una gigante ${type}.`, `It is ${a} ${type} giant.`, `C'est une géante ${type}.`, `Es una gigante ${type}.`, `Ein Riesenstern – ${type}.`);
  if (R < 0.6) return tx(`È una nana ${type}.`, `It is ${a} ${type} dwarf.`, `C'est une naine ${type}.`, `Es una enana ${type}.`, `Ein Zwergstern – ${type}.`);
  return tx(`È una stella ${type}, di dimensioni simili al Sole.`, `It is ${a} ${type} star, similar in size to the Sun.`, `C'est une étoile ${type}, de taille comparable au Soleil.`, `Es una estrella ${type}, de tamaño parecido al Sol.`, `Ein Stern, etwa so groß wie die Sonne – ${type}.`);
}
