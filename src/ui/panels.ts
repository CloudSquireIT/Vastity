import { AstroPlan, Interval, computeAstroPlan } from '../features/astrophoto';
import { cloud, exportBackup, importBackup } from '../features/backup';
import { EVENT_SYMBOL, ISLAND_LABELS, autoCountdown, eventEnd, setAutoCountdown, updateWidgets } from '../features/widgets';
import { tzOpt } from '../features/location';
import { freshnessLine } from '../features/freshness';
import { power } from '../core/power';
import { coordinatesSection, locate, locationSection, useplace } from './locationUI';
import { APP_VERSION, openFeedback } from './feedback';
import { AppIcon, LiveActivitySpec, native } from '../core/native';
import { openTours } from '../features/tours';
import { story } from '../data/stories';
// Pannelli dell'interfaccia: scheda oggetto, ricerca, Stasera, Missioni, Avvisi, Mondi, Impostazioni, Macchina del tempo.
import { closeSheet, fmtTime, h, icon, iconButton, openSheet, sheetOpen, toast } from './dom';
import { galaxyPhotos, stars } from '../data/catalog';
import { photoCredits } from '../data/photoCredits';
import { feel, reducedMotion } from '../core/feel';
import { diagnosticsReport, issueCount } from '../core/diagnostics';
import { quality } from '../core/quality';
import { Category, ObjRef, SearchItem, SortKey, categories, filterItems, sortItems, info, refName, search, searchEx } from '../features/objects';
import { formatLightTime, formatYear, lightJourney, nearestEvent, parallelAt, timelineEvents, timelinePos, timelineYears } from '../features/history';
import { computeTonight } from '../features/tonight';
import { achievements, activeMissions, ensureDailyMissions, isLogged, logObservation, progress, rankOf, removeJournalEntry, setJournalText, unlogObservation, visitPlace } from '../features/missions';
import { ALERT_TYPES, SkyEvent, computeEvents, downloadICS, fmtDay, notificationsEnabled, requestNotifications, scheduleNotifications } from '../features/alerts';
import { PLACES, SkyFrame } from '../astro/astro';
import { bus, saveSettings, setTime, state } from '../state';
import { azName } from '../features/iss';
import { LANGS, LOCALE, lang, num, setLang, tx } from '../i18n';
import { objectThumb } from './thumb';
import { worldTransition } from './fx';

export interface AppApi {
  frame(): SkyFrame;
  centerSky(ref: ObjRef): void;
  selectSky(ref: ObjRef | null): void;
  flyTo(ref: ObjRef): void;
  teleport(ref: ObjRef): void;
  setPlace(id: string): void;
  setMode(m: 'sky' | 'ship', instant?: boolean): void;
  /** Cartolina (immagine) del cielo, centrata sull'oggetto se indicato. */
  shareImage(ref?: ObjRef): void;
  tutorial(): void;
  opening(): void;
  setAR(on: boolean): Promise<boolean>;
  ar(): boolean;
  gl(): WebGL2RenderingContext;
  landSky(): void;
  /** true se la vista segue il telefono ed è agganciata al nord (si può allineare su un astro). */
  compassReady(): boolean;
  /** Allinea la bussola sull'astro centrato; restituisce la correzione applicata (gradi). */
  alignCompass(ref: ObjRef): number | null;
}

let api: AppApi;
export function initPanels(a: AppApi) { api = a; }

// ---------------------------------------------------------------------------
// Scheda dell'oggetto (con il "Viaggio della luce")
// ---------------------------------------------------------------------------
function storyKey(ref: ObjRef): string {
  switch (ref.kind) {
    case 'body': case 'deep': case 'messier': return `${ref.kind}:${ref.id}`;
    case 'constellation': return `cons:${ref.id}`;
    case 'iss': return 'iss';
    case 'star': { const ni = stars.name[ref.index]; return ni >= 0 ? `hip:${stars.names[ni][2]}` : ''; }
    default: return '';
  }
}

/**
 * Linea del tempo interattiva del «Viaggio della luce»: scala logaritmica dal Big Bang (a sinistra) a oggi (a destra) (gli anni fa
 * coincidono con gli anni luce di distanza). Si trascina il cursore o si tocca un'epoca: sotto compaiono
 * l'evento sulla Terra e un oggetto noto la cui luce è partita in quel momento.
 */
function journeyTimeline(ly: number, pct: number) {
  const ev = timelineEvents();
  const out = h('div', { class: 'tl-out', 'aria-live': 'polite', 'data-hint': tx('Tocca o trascina la linea per esplorare le epoche.', 'Tap or drag the line to explore the epochs.', 'Touchez ou faites glisser la ligne pour explorer les époques.', 'Toca o arrastra la línea para explorar las épocas.', 'Tippe auf die Linie oder zieh sie, um die Epochen zu erkunden.') });
  const knob = h('i', { class: 'tl-knob' });
  const bar = h('div', { class: 'timeline-bar' }, h('div', { class: 'timeline-fill photon', style: { '--w': pct + '%' } }, h('i', { class: 'photon-dot' })), knob);
  // il tempo scorre verso destra: Big Bang a sinistra, oggi a destra (posizione sullo schermo = 1 − «quanto fa»)
  const X = (p: number) => `${(1 - p) * 100}%`;
  let lastPos = -1;
  for (const e of ev) if (e.pos - lastPos > 0.025) { lastPos = e.pos; bar.append(h('button', { class: 'tl-tick', style: { left: X(e.pos) }, 'aria-label': `${formatYear(-e.ago)}: ${e.text}`, onclick: (x: Event) => { x.stopPropagation(); show(e.pos); } })); }
  const scale = h('div', { class: 'tl-scale' });
  for (const [v, l] of [[1, '1'], [1e3, '10³'], [1e6, '10⁶'], [1e9, '10⁹']] as [number, string][]) scale.append(h('span', { style: { left: X(timelinePos(v)) } }, l));
  scale.append(h('em', {}, tx('anni fa = anni luce', 'years ago = light-years', 'années = années-lumière', 'años atrás = años luz', 'Jahre zurück = Lichtjahre')));
  const show = (p: number) => {
    p = Math.max(0, Math.min(1, p));
    knob.style.left = X(p); knob.classList.add('on');
    const ago = timelineYears(p), e = nearestEvent(ago), par = parallelAt(ago);
    out.replaceChildren(
      h('b', {}, formatYear(-Math.max(1, ago))), ' · ', e.text,
      h('div', { class: 'tl-par' }, tx(`Luce partita allora: arriva oggi da ${par.name} (${formatLy(par.ly)}).`, `Light leaving then arrives today from ${par.name} (${formatLy(par.ly)}).`, `La lumière partie alors arrive aujourd'hui de ${par.name} (${formatLy(par.ly)}).`, `La luz que salió entonces llega hoy desde ${par.name} (${formatLy(par.ly)}).`, `Licht, das damals aufbrach, kommt heute von ${par.name} (${formatLy(par.ly)}) an.`),
        ' ', ago > ly ? tx('Più lontano di questo oggetto.', 'Farther than this object.', 'Plus loin que cet objet.', 'Más lejos que este objeto.', 'Weiter entfernt als dieses Objekt.') : tx('Più vicino di questo oggetto.', 'Closer than this object.', 'Plus proche que cet objet.', 'Más cerca que este objeto.', 'Näher als dieses Objekt.')));
  };
  const at = (x: number) => { const r = bar.getBoundingClientRect(); show(1 - (x - r.left) / r.width); };
  bar.addEventListener('pointerdown', (e) => { e.stopPropagation(); try { bar.setPointerCapture(e.pointerId); } catch { /* */ } at(e.clientX); });
  bar.addEventListener('pointermove', (e) => { if (bar.hasPointerCapture?.(e.pointerId)) at(e.clientX); });
  return h('div', { class: 'timeline interactive' }, bar,
    h('div', { class: 'timeline-labels' }, h('span', {}, 'Big Bang'), h('span', {}, tx('oggi', 'today', 'aujourd\'hui', 'hoy', 'heute'))), scale, out);
}
const formatLy = (v: number) => v >= 1e9 ? tx(`${num(v / 1e9, 1)} miliardi di al`, `${num(v / 1e9, 1)} billion ly`, `${num(v / 1e9, 1)} milliards d'al`, `${num(v / 1e9, 1)} mil millones de a. l.`, `${num(v / 1e9, 1)} Mrd. Lj`)
  : v >= 1e6 ? tx(`${num(v / 1e6, 1)} milioni di al`, `${num(v / 1e6, 1)} million ly`, `${num(v / 1e6, 1)} millions d'al`, `${num(v / 1e6, 1)} millones de a. l.`, `${num(v / 1e6, 1)} Mio. Lj`) : `${num(v, v < 10 ? 1 : 0)} ${tx('al', 'ly', 'al', 'a. l.', 'Lj')}`;

export function showInfo(ref: ObjRef) {
  const d = info(ref, api.frame());
  const body = h('div', { class: 'info' });
  // intestazione: foto reale o render generico, tipo e etichette di catalogo
  const tags = h('div', { class: 'tags' });
  for (const [k, v] of d.facts) {
    if (/Magnitud|Magnitude/.test(k)) tags.append(h('span', { class: 'tag' }, `MAG ${v}`));
    if (/Catalogo|Catalogue|Sigla|Abbreviation|Abréviation|Tipo spettrale|Spectral type|Type spectral/.test(k)) tags.append(h('span', { class: 'tag' }, v));
  }
  body.append(h('div', { class: 'info-head' }, objectThumb(ref), h('div', { class: 'info-head-text' }, d.subtitle ? h('div', { class: 'info-sub' }, d.subtitle) : null, tags)));

  const actions = h('div', { class: 'actions' });
  if (state.mode === 'sky') {
    actions.append(h('button', { class: 'btn', onclick: () => { api.centerSky(ref); closeSheet(); } }, icon('target'), tx('Centra', 'Centre', 'Centrer', 'Centrar', 'Zentrieren')));
    if (d.canFly) actions.append(h('button', { class: 'btn primary', onclick: () => { closeSheet(); api.flyTo(ref); } }, icon('ship'), tx('Vola', 'Fly', 'Voler', 'Volar', 'Fliegen')));
  } else if (d.canFly) {
    actions.append(h('button', { class: 'btn primary', onclick: () => { closeSheet(); api.flyTo(ref); } }, icon('fly'), tx('Vola', 'Fly', 'Voler', 'Volar', 'Fliegen')));
    actions.append(h('button', { class: 'btn', onclick: () => { closeSheet(); api.teleport(ref); } }, icon('place'), tx('Teletrasporto', 'Teleport', 'Téléportation', 'Teletransporte', 'Teleportieren')));
  }
  // diario: interruttore (aggiungi / togli)
  const logBtn = h('button', { class: 'btn ghost' });
  const paintLog = () => {
    const on = isLogged(ref);
    logBtn.classList.toggle('on', on);
    logBtn.replaceChildren(icon(on ? 'check' : 'journal'), on ? tx('Nel diario', 'In your log', 'Dans le journal', 'En tu diario', 'Im Tagebuch') : tx('Diario', 'Log', 'Journal', 'Diario', 'Tagebuch'));
  };
  logBtn.addEventListener('click', () => {
    if (isLogged(ref)) { unlogObservation(ref); toast(tx(`${d.title} tolto dal diario`, `${d.title} removed from your log`, `${d.title} retiré du journal`, `${d.title} quitado de tu diario`, `${d.title} aus dem Tagebuch entfernt`)); }
    else { logObservation(ref); toast(tx(`${d.title} aggiunto al diario`, `${d.title} added to your log`, `${d.title} ajouté au journal`, `${d.title} añadido a tu diario`, `${d.title} ins Tagebuch eingetragen`)); }
    paintLog();
  });
  paintLog();
  actions.append(logBtn);
  if (state.mode === 'sky') actions.append(h('button', { class: 'btn ghost', 'aria-label': tx('Condividi come immagine', 'Share as image', 'Partager en image', 'Compartir como imagen', 'Als Bild teilen'), onclick: () => api.shareImage(ref) }, icon('share'), tx('Condividi', 'Share', 'Partager', 'Compartir', 'Teilen')));
  // le azioni subito sotto il titolo: visibili anche con la scheda a metà altezza
  body.append(actions);
  if (state.mode === 'sky' && state.gyro && api.compassReady()) {
    body.append(h('button', { class: 'link small align-link', onclick: () => { closeSheet(); startAlign(ref, d.title); } },
      icon('compass'), tx(`Allinea la bussola su ${d.title}`, `Align the compass on ${d.title}`, `Aligner la boussole sur ${d.title}`, `Alinear la brújula con ${d.title}`, `Kompass an ${d.title} ausrichten`)));
  }
  if (d.desc) body.append(h('p', { class: 'info-desc' }, d.desc));
  const st = story(storyKey(ref));
  if (st) body.append(h('div', { class: 'story' }, h('div', { class: 'story-k' }, tx('La storia', 'The story', 'L\'histoire', 'La historia', 'Die Geschichte')), h('p', {}, st)));

  // Idea 2: viaggio della luce
  const LJ = tx('Viaggio della luce', 'Light\'s journey', 'Voyage de la lumière', 'El viaje de la luz', 'Die Reise des Lichts');
  if (d.lightYears && d.lightYears > 0.5) {
    const lj = lightJourney(d.lightYears, new Date(state.time));
    const pct = Math.max(2, lj.timeline * 100);
    const close = Math.abs(lj.eventYear - lj.departureYear) <= 3;
    const yr = close ? '' : ` (${formatYear(lj.eventYear)})`;
    body.append(h('div', { class: 'journey' },
      h('div', { class: 'journey-k' }, LJ),
      h('div', { class: 'journey-big' }, tx('La luce che vedi è partita ', 'The light you see set off ', 'La lumière que vous voyez est partie ', 'La luz que ves partió hace ', 'Reisezeit des Lichts, das du siehst: '), countUp(lj.departureText)),
      h('p', {}, close
        ? tx(`In quel momento sulla Terra ${lj.event}.`, `At that moment on Earth, ${lj.event}.`, `À ce moment-là sur Terre, ${lj.event}.`, `En ese momento en la Tierra, ${lj.event}.`, `In diesem Moment auf der Erde: ${lj.event}.`)
        : tx(`In quell'epoca sulla Terra ${lj.event}${yr}.`, `Around that time on Earth, ${lj.event}${yr}.`, `À cette époque sur Terre, ${lj.event}${yr}.`, `Por entonces en la Tierra, ${lj.event}${yr}.`, `Um diese Zeit auf der Erde: ${lj.event}${yr}.`)),
      journeyTimeline(lj.lightYears, pct),
      h('p', { class: 'muted' }, lj.mirror),
    ));
  } else if (d.lightSeconds) {
    const lt = formatLightTime(d.lightSeconds);
    const ago = d.lightSeconds < 60 ? tx('un attimo', 'a moment', 'un instant', 'un instante', 'einen Augenblick') : lt;
    body.append(h('div', { class: 'journey' },
      h('div', { class: 'journey-k' }, LJ),
      h('div', { class: 'journey-big' }, tx(`La sua luce impiega ${lt} per arrivare a te`, `Its light takes ${lt} to reach you`, `Sa lumière met ${lt} à vous parvenir`, `Su luz tarda ${lt} en llegar a ti`, `Sein Licht braucht ${lt}, um dich zu erreichen`)),
      h('p', { class: 'muted' }, tx(`Quello che vedi è com'era ${ago} fa.`, `What you see is how it looked ${ago} ago.`, `Ce que vous voyez est son aspect d'il y a ${ago}.`, `Lo que ves es su aspecto de hace ${ago}.`, `Was du siehst, ist ${ago} alt.`)),
    ));
  }

  const facts = h('dl', { class: 'facts' });
  for (const [k, v] of d.facts) facts.append(h('dt', {}, k), h('dd', {}, v));
  body.append(facts);
  // chiudere la scheda non toglie la selezione: l'oggetto resta "agganciato" (lo si deseleziona ritoccandolo)
  openSheet('info', d.title, body, { compact: true, peek: true });
}

// ---------------------------------------------------------------------------
// Ricerca
// ---------------------------------------------------------------------------
const QUICK: Record<string, string[]> = {
  it: ['Luna', 'Giove', 'Saturno', 'Marte', 'Sirio', 'Betelgeuse', 'Orione', 'Andromeda', 'Pleiadi', 'Stella Polare', 'Proxima Centauri', 'ISS'],
  en: ['Moon', 'Jupiter', 'Saturn', 'Mars', 'Sirius', 'Betelgeuse', 'Orion', 'Andromeda', 'Pleiades', 'Polaris', 'Proxima Centauri', 'ISS'],
  fr: ['Lune', 'Jupiter', 'Saturne', 'Mars', 'Sirius', 'Bételgeuse', 'Orion', 'Andromède', 'Pléiades', 'Étoile polaire', 'Proxima du Centaure', 'ISS'],
  es: ['Luna', 'Júpiter', 'Saturno', 'Marte', 'Sirio', 'Betelgeuse', 'Orión', 'Andrómeda', 'Pléyades', 'Estrella Polar', 'Próxima Centauri', 'ISS'],
  de: ['Mond', 'Jupiter', 'Saturn', 'Mars', 'Sirius', 'Beteigeuze', 'Orion', 'Andromeda', 'Plejaden', 'Polarstern', 'Proxima Centauri', 'ISS'],
};

/** Mostra un oggetto nel cielo e apre la sua scheda (da Siri, Spotlight, widget, link). */
export function showInSky(r: ObjRef) {
  closeSheet();
  if (state.mode !== 'sky') api.setMode('sky');
  api.selectSky(r); api.centerSky(r);
  setTimeout(() => showInfo(r), 1150);
}

// ricerche recenti: gli ultimi oggetti scelti dalla ricerca
const RECENT_KEY = 'vastity.search.recent.v1';
function recentRefs(): ObjRef[] {
  try { const v = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); return Array.isArray(v) ? v.slice(0, 8) : []; } catch { return []; }
}
function rememberRef(r: ObjRef) {
  const k = JSON.stringify(r);
  const list = [r, ...recentRefs().filter((x) => JSON.stringify(x) !== k)].slice(0, 8);
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(list)); } catch { /* */ }
}

export function openSearch(onPick?: (r: ObjRef) => void) {
  const input = h('input', { class: 'search-input', type: 'search', placeholder: tx('Pianeti, stelle, costellazioni, galassie…', 'Planets, stars, constellations, galaxies…', 'Planètes, étoiles, constellations, galaxies…', 'Planetas, estrellas, constelaciones, galaxias…', 'Planeten, Sterne, Sternbilder, Galaxien …'), autocomplete: 'off', spellcheck: 'false' }) as HTMLInputElement;
  const list = h('div', { class: 'list' });
  const quick = QUICK[lang];
  const pick = (r: ObjRef) => {
    rememberRef(r);
    closeSheet();
    if (onPick) return onPick(r);
    if (state.mode === 'sky') { api.selectSky(r); api.centerSky(r); setTimeout(() => showInfo(r), 1150); }
    else showInfo(r);
  };
  let cat: Category | null = null;
  let shown = 60;
  let sortKey: SortKey = 'name';
  const sortCache = new Map<string, SearchItem[]>();
  const sorted = (c: Category) => {
    const k = c.id + ':' + sortKey;
    if (!sortCache.has(k)) sortCache.set(k, sortItems(c.items, sortKey));
    return sortCache.get(k)!;
  };
  const SORTS: [SortKey, string][] = [
    ['name', tx('A–Z', 'A–Z', 'A–Z', 'A–Z', 'A–Z')], ['dist', tx('Distanza', 'Distance', 'Distance', 'Distancia', 'Entfernung')],
    ['mag', tx('Luminosità', 'Brightness', 'Luminosité', 'Brillo', 'Helligkeit')], ['size', tx('Dimensione', 'Size', 'Taille', 'Tamaño', 'Größe')],
  ];
  const row = (it: SearchItem, extra = '') => h('button', { class: 'row', onclick: () => pick(it.ref) }, h('div', { class: 'row-main' }, h('div', { class: 'row-t' }, it.name), h('div', { class: 'row-s' }, it.sub)), extra ? h('span', { class: 'row-x' }, extra) : null);
  const fmtLy = (ly: number) => ly < 0.01 ? `${num(ly * 63241, ly * 63241 < 10 ? 2 : 0)} ${tx('UA', 'AU', 'UA', 'UA', 'AE')}` : ly < 1000 ? `${num(ly, ly < 10 ? 1 : 0)} ${tx('al', 'ly', 'al', 'a. l.', 'Lj')}` : ly < 1e6 ? `${num(ly / 1000, 1)} ${tx('mila al', 'kly', 'k al', 'kal', 'kLj')}` : `${num(ly / 1e6, 1)} ${tx('mln al', 'Mly', 'M al', 'Mal', 'Mio. Lj')}`;
  const render = () => {
    const q = input.value;
    list.replaceChildren();
    if (cat) {
      // dentro una categoria: elenco completo, filtrabile, caricato a blocchi
      const c = cat;
      const items = filterItems(sorted(c), q);
      const extra = (it: SearchItem) => sortKey === 'dist' && it.dist != null ? fmtLy(it.dist) : sortKey === 'mag' && it.mag != null ? `mag ${num(it.mag, 1, 1)}` : sortKey === 'size' && it.size != null ? `⌀ ${fmtLy(it.size * 2)}` : '';
      list.append(h('div', { class: 'cat-head' },
        h('button', { class: 'chip', onclick: () => { cat = null; input.value = ''; input.placeholder = basePh; render(); } }, '‹ ' + tx('Categorie', 'Categories', 'Catégories', 'Categorías', 'Kategorien')),
        h('span', { class: 'cat-title' }, `${c.name} · ${num(items.length)}`)));
      list.append(h('div', { class: 'chips sort' }, h('span', { class: 'sort-l' }, tx('Ordina per', 'Sort by', 'Trier par', 'Ordenar por', 'Sortieren nach')),
        ...SORTS.map(([k, l]) => h('button', { class: 'chip' + (sortKey === k ? ' on' : ''), onclick: () => { sortKey = k; shown = 60; render(); } }, l))));
      if (!items.length) list.append(h('p', { class: 'muted pad' }, tx('Nessun risultato.', 'No results.', 'Aucun résultat.', 'Sin resultados.', 'Keine Ergebnisse.')));
      for (const it of items.slice(0, shown)) list.append(row(it, extra(it)));
      if (items.length > shown) list.append(h('button', { class: 'btn more', onclick: () => { shown += 120; render(); } }, tx(`Mostra altri (${num(items.length - shown)})`, `Show more (${num(items.length - shown)})`, `Afficher plus (${num(items.length - shown)})`, `Ver más (${num(items.length - shown)})`, `Mehr anzeigen (${num(items.length - shown)})`)));
      return;
    }
    if (!q.trim()) {
      const rec = recentRefs().map((r) => { try { return { r, n: refName(r) }; } catch { return null; } }).filter((x): x is { r: ObjRef; n: string } => !!x && !!x.n);
      if (rec.length) {
        list.append(h('div', { class: 'sec-row' }, h('h3', { class: 'sec' }, tx('Recenti', 'Recent', 'Récents', 'Recientes', 'Zuletzt')),
          h('button', { class: 'link small', onclick: () => { try { localStorage.removeItem(RECENT_KEY); } catch { /* */ } render(); } }, tx('Cancella', 'Clear', 'Effacer', 'Borrar', 'Löschen'))));
        list.append(h('div', { class: 'chips row-scroll' }, ...rec.map((x) => h('button', { class: 'chip', onclick: () => pick(x.r) }, icon('clock'), x.n))));
      }
      list.append(h('h3', { class: 'sec' }, tx('Suggeriti', 'Suggested', 'Suggestions', 'Sugerencias', 'Vorschläge')));
      list.append(h('div', { class: 'chips row-scroll' }, ...quick.slice(0, 8).map((t) => h('button', { class: 'chip', onclick: () => { input.value = t; render(); } }, t))));
      list.append(h('h3', { class: 'sec' }, tx('Categorie', 'Categories', 'Catégories', 'Categorías', 'Kategorien')));
      list.append(h('div', { class: 'cats' }, ...categories().map((c) => h('button', { class: 'world cat', onclick: () => {
        cat = c; shown = 60; input.value = '';
        input.placeholder = tx(`Filtra in ${c.name}…`, `Filter ${c.name}…`, `Filtrer : ${c.name}…`, `Filtrar ${c.name}…`, `${c.name} filtern …`);
        render(); list.parentElement?.parentElement?.scrollTo?.(0, 0);
      } }, h('span', { class: 'cat-ico' }, c.icon), h('span', { class: 'cat-n' }, c.name), h('span', { class: 'cat-c' }, num(c.items.length))))));
      return;
    }
    const { items: res, fuzzy } = searchEx(q);
    if (!res.length) list.append(h('p', { class: 'muted pad' }, tx('Nessun risultato.', 'No results.', 'Aucun résultat.', 'Sin resultados.', 'Keine Ergebnisse.')));
    else if (fuzzy) list.append(h('h3', { class: 'sec' }, tx('Forse cercavi', 'Did you mean', 'Vouliez-vous dire', 'Quizá buscabas', 'Meintest du')));
    for (const it of res) list.append(row(it));
  };
  const basePh = input.placeholder;
  input.addEventListener('input', () => { shown = 60; render(); });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const r = cat ? filterItems(cat.items, input.value)[0] : search(input.value)[0]; if (r) pick(r.ref); } });
  render();
  // la tastiera compare solo se si tocca la barra: prima si possono esplorare le categorie
  openSheet('search', state.mode === 'ship' ? tx('Dove vuoi andare?', 'Where do you want to go?', 'Où voulez-vous aller ?', '¿Adónde quieres ir?', 'Wohin möchtest du?') : tx('Cerca nel cielo', 'Search the sky', 'Chercher dans le ciel', 'Buscar en el cielo', 'Am Himmel suchen'), h('div', {}, input, list));
  if (!matchMedia('(pointer: coarse)').matches) setTimeout(() => input.focus(), 250);
}

// ---------------------------------------------------------------------------
// Idea 1: Stasera vale la pena?
// ---------------------------------------------------------------------------
/** Fotografia del cielo: buio vero, ore senza Luna, Via Lattea, soggetti e tempi di posa. */
function astroPhotoSection() {
  const box = h('details', { class: 'adv astro' }, h('summary', {}, icon('camera'), tx('Fotografia del cielo', 'Astrophotography', 'Astrophotographie', 'Astrofotografía', 'Astrofotografie')));
  let filled = false;
  box.addEventListener('toggle', () => {
    if (!box.open || filled) return;
    filled = true;
    let p: AstroPlan;
    try { p = computeAstroPlan(new Date()); } catch { box.append(h('p', { class: 'muted small' }, tx('Calcolo non riuscito.', 'Couldn\'t work it out.', 'Calcul impossible.', 'No se ha podido calcular.', 'Konnte nicht berechnet werden.'))); return; }
    const span = (i: Interval) => `${fmtTime(i.start)} – ${fmtTime(i.end)}`;
    // valori brevi nella tabella, le spiegazioni lunghe come note sotto
    const rows: [string, string][] = [];
    const notes: string[] = [];
    if (p.dark) rows.push([tx('Buio completo', 'Full darkness', 'Nuit noire', 'Oscuridad total', 'Völlige Dunkelheit'), span(p.dark)]);
    else notes.push(tx('Stanotte il cielo non diventa del tutto buio.', 'The sky won\'t get fully dark tonight.', 'Le ciel ne sera pas complètement noir cette nuit.', 'Esta noche el cielo no llegará a oscurecer del todo.', 'Heute Nacht wird der Himmel nicht ganz dunkel.'));
    if (p.moonless) rows.push([tx('Senza Luna', 'Moon-free', 'Sans Lune', 'Sin Luna', 'Ohne Mond'), span(p.moonless)]);
    else if (p.dark && p.moonIllum > 0.15) notes.push(tx(`La Luna (${Math.round(p.moonIllum * 100)}%) resta in cielo: meglio soggetti luminosi o paesaggi illuminati.`, `The Moon (${Math.round(p.moonIllum * 100)}%) stays up: go for bright targets or moonlit landscapes.`, `La Lune (${Math.round(p.moonIllum * 100)} %) reste levée : privilégiez les sujets lumineux ou les paysages éclairés.`, `La Luna (${Math.round(p.moonIllum * 100)}%) sigue en el cielo: mejor objetivos brillantes o paisajes iluminados.`, `Der Mond (${Math.round(p.moonIllum * 100)} %) bleibt am Himmel: besser helle Ziele oder mondbeschienene Landschaften.`));
    if (p.milkyWay) rows.push([tx('Via Lattea (centro)', 'Milky Way core', 'Voie lactée (centre)', 'Centro de la Vía Láctea', 'Zentrum der Milchstraße'), `${fmtTime(p.milkyWay.when)} · ${Math.round(p.milkyWay.alt)}° ${azName(p.milkyWay.az)}`]);
    else notes.push(tx('Il centro della Via Lattea non è visibile stanotte (stagione: da febbraio a ottobre).', 'The Milky Way core isn\'t visible tonight (season: February to October).', 'Le centre de la Voie lactée n\'est pas visible cette nuit (saison : de février à octobre).', 'El centro de la Vía Láctea no es visible esta noche (temporada: de febrero a octubre).', 'Das Zentrum der Milchstraße ist heute Nacht nicht sichtbar (Saison: Februar bis Oktober).'));
    rows.push([tx('ISO di partenza', 'Starting ISO', 'ISO de départ', 'ISO inicial', 'Start-ISO'), String(p.iso)]);
    const dl = h('dl', { class: 'facts' });
    for (const [k, v] of rows) dl.append(h('dt', {}, k), h('dd', {}, v));
    box.append(dl);
    // tempi di posa per focale: oltre, le stelle diventano strisce
    box.append(h('div', { class: 'muted small sec' }, tx('Posa massima per stelle puntiformi (full frame, f/2.8)', 'Longest exposure for pin-sharp stars (full frame, f/2.8)', 'Pose maximale pour des étoiles ponctuelles (plein format, f/2.8)', 'Exposición máxima con estrellas puntuales (full frame, f/2.8)', 'Längste Belichtung für punktförmige Sterne (Vollformat, f/2.8)')));
    box.append(h('div', { class: 'astro-exp' }, ...p.exposures.map((e) => h('div', {}, h('b', {}, `${e.seconds} s`), h('span', {}, `${e.focal} mm`)))));
    notes.push(tx('Treppiede, autoscatto 2 s, messa a fuoco manuale su una stella luminosa. Col telefono: modalità notte appoggiato, 10–30 s.', 'Tripod, 2 s timer, manual focus on a bright star. With a phone: night mode, resting on something, 10–30 s.', 'Trépied, retardateur 2 s, mise au point manuelle sur une étoile brillante. Au téléphone : mode nuit, posé, 10–30 s.', 'Trípode, temporizador de 2 s, enfoque manual en una estrella brillante. Con el móvil: modo noche, apoyado en algo, 10–30 s.', 'Stativ, 2-s-Selbstauslöser, manuell auf einen hellen Stern fokussieren. Mit dem Handy: Nachtmodus, irgendwo aufgelegt, 10–30 s.'));
    for (const n of notes) box.append(h('p', { class: 'muted small astro-note' }, n));
    if (p.targets.length) {
      box.append(h('div', { class: 'muted small sec' }, tx('Soggetti migliori', 'Best targets', 'Meilleurs sujets', 'Mejores objetivos', 'Beste Motive')));
      const list = h('div', { class: 'list' });
      for (const t of p.targets) list.append(h('button', { class: 'row', onclick: () => { closeSheet(); setTime(t.when.getTime()); bus.emit('time-ui'); api.selectSky(t.ref); api.centerSky(t.ref); } },
        h('div', { class: 'row-ico' }, icon('camera')),
        h('div', { class: 'row-main' }, h('div', { class: 'row-t' }, t.name), h('div', { class: 'row-s' }, `${fmtTime(t.when)} · ${Math.round(t.alt)}° ${tx('verso', 'towards', 'vers', 'hacia el', 'Richtung')} ${azName(t.az)}`))));
      box.append(list);
    }
  });
  return box;
}

export async function openTonight() {
  const body = h('div', { class: 'tonight' }, h('div', { class: 'loading' }, tx('Controllo meteo, Luna e cielo…', 'Checking weather, Moon and sky…', 'Vérification de la météo, de la Lune et du ciel…', 'Comprobando meteo, Luna y cielo…', 'Wetter, Mond und Himmel werden geprüft …')));
  openSheet('tonight', tx('Stasera vale la pena?', 'Is tonight worth it?', 'Ce soir, ça vaut le coup ?', '¿Merece la pena esta noche?', 'Lohnt sich die Nacht?'), body, { wide: true });
  try {
    const t = await computeTonight(new Date());
    if (!sheetOpen('tonight')) return;
    const ring = h('div', { class: 'score', style: { '--p': String(t.score) } as any },
      h('div', { class: 'score-n' }, String(t.score)), h('div', { class: 'score-of' }, '/100'));
    const head = h('div', { class: 'tonight-head' }, ring, h('div', {}, h('div', { class: 'tonight-label' }, t.label), h('p', { class: 'muted' }, t.summary),
      h('div', { class: 'muted small' }, `${tx('Notte', 'Night', 'Nuit', 'Noche', 'Nacht')}: ${fmtTime(t.start)} – ${fmtTime(t.end)} · ${state.location.name}`)));
    // andamento della notte (punteggio ogni mezz'ora)
    const maxS = Math.max(1, ...t.hours.map((x) => x.score));
    const bars = h('div', { class: 'bars', role: 'img', 'aria-label': tx('Punteggio della notte ora per ora', 'Hour-by-hour score for the night', 'Score de la nuit heure par heure', 'Puntuación de la noche hora a hora', 'Bewertung der Nacht Stunde für Stunde') });
    for (const hs of t.hours) {
      const isBest = hs.t === t.best.getTime();
      const label = `${fmtTime(new Date(hs.t))} · ${Math.round(hs.score)}/100${hs.cloud != null ? ` · ${tx('nuvole', 'clouds', 'nuages', 'nubes', 'Wolken')} ${Math.round(hs.cloud)}%` : ''}${hs.moonUp ? ' · ' + tx('Luna alta', 'Moon up', 'Lune levée', 'Luna arriba', 'Mond oben') : ''}`;
      bars.append(h('div', { class: 'bar' + (isBest ? ' best' : ''), title: label, 'data-tip': label, style: { height: `${Math.max(4, (hs.score / Math.max(maxS, 60)) * 100)}%` } }));
    }
    const tip = h('div', { class: 'bars-tip muted small' }, tx(`Migliore: ${fmtTime(t.best)} · tocca una barra per i dettagli`, `Best: ${fmtTime(t.best)} · tap a bar for details`, `Meilleur : ${fmtTime(t.best)} · touchez une barre pour les détails`, `Mejor: ${fmtTime(t.best)} · toca una barra para ver detalles`, `Am besten: ${fmtTime(t.best)} · Balken antippen für Details`));
    bars.addEventListener('pointermove', (e) => { const el = (e.target as HTMLElement).closest('.bar') as HTMLElement | null; if (el) tip.textContent = el.dataset.tip ?? ''; });
    bars.addEventListener('click', (e) => { const el = (e.target as HTMLElement).closest('.bar') as HTMLElement | null; if (el) tip.textContent = el.dataset.tip ?? ''; });
    const axis = h('div', { class: 'bars-axis muted small' }, h('span', {}, fmtTime(t.start)), h('span', {}, fmtTime(t.end)));

    const factors = h('div', { class: 'factors' }, ...t.factors.map((f) => h('div', { class: 'factor ' + (f.ok ? 'ok' : 'bad') }, h('span', { class: 'dot' }), h('span', { class: 'f-n' }, f.name), h('span', { class: 'f-v' }, f.value))));

    const sugg = h('div', { class: 'list' });
    if (!t.suggestions.length) sugg.append(h('p', { class: 'muted' }, tx('Niente di particolare in alto stasera.', 'Nothing special up high tonight.', 'Rien de particulier haut dans le ciel ce soir.', 'Nada especial en lo alto esta noche.', 'Heute Nacht nichts Besonderes hoch am Himmel.')));
    for (const s of t.suggestions) {
      // tocco sulla riga: punta il cielo all'ora giusta; l'icona a destra parte con la navicella
      const row = h('button', { class: 'row', onclick: () => { closeSheet(); setTime(s.when.getTime()); bus.emit('time-ui'); api.selectSky(s.ref); api.centerSky(s.ref); } },
        h('div', { class: 'row-ico' }, icon(s.icon === 'moon' ? 'tonight' : s.icon === 'planet' ? 'worlds' : s.icon === 'cons' ? 'light' : 'eye')),
        h('div', { class: 'row-main' }, h('div', { class: 'row-t' }, s.name), h('div', { class: 'row-s' }, `${fmtTime(s.when)} · ${Math.round(s.alt)}° ${tx('verso', 'towards', 'vers', 'hacia el', 'Richtung')} ${azName(s.az)} · ${s.note}`)));
      sugg.append(s.ref.kind === 'constellation' ? row : h('div', { class: 'row-wrap' }, row,
        iconButton('fly', tx('Vola', 'Fly', 'Voler', 'Volar', 'Fliegen'), () => { closeSheet(); api.flyTo(s.ref); }, 'ibtn small row-fly')));
    }
    for (const p of t.iss) {
      const path = tx(`da ${azName(p.startAz)} a ${azName(p.endAz)}`, `from ${azName(p.startAz)} to ${azName(p.endAz)}`, `de ${azName(p.startAz)} à ${azName(p.endAz)}`, `de ${azName(p.startAz)} a ${azName(p.endAz)}`, `von ${azName(p.startAz)} bis ${azName(p.endAz)}`);
      const row = h('button', { class: 'row', onclick: () => { closeSheet(); setTime(p.peak.getTime()); bus.emit('time-ui'); api.selectSky({ kind: 'iss' }); api.centerSky({ kind: 'iss' }); } },
        h('div', { class: 'row-ico' }, icon('target')),
        h('div', { class: 'row-main' }, h('div', { class: 'row-t' }, tx('Passaggio della ISS', 'ISS pass', 'Passage de l\'ISS', 'Paso de la ISS', 'ISS-Überflug')),
          h('div', { class: 'row-s' }, `${fmtTime(p.start)}–${fmtTime(p.end)} · ${path} · max ${Math.round(p.maxAlt)}°`)));
      sugg.append(h('div', { class: 'row-wrap' }, row, islandButton(() => ({
        kind: 'iss', title: tx('Passaggio della ISS', 'ISS pass', 'Passage de l\'ISS', 'Paso de la ISS', 'ISS-Überflug'),
        detail: `${path} · max ${Math.round(p.maxAlt)}°`, start: p.start.getTime(), end: p.end.getTime(), symbol: EVENT_SYMBOL.iss,
      }), 'icon')));
    }
    const moon = h('p', { class: 'muted small' }, `${tx('Luna', 'Moon', 'Lune', 'Luna', 'Mond')}: ${t.moon.phase} (${Math.round(t.moon.illum * 100)}%)${t.moon.rise ? ` · ${tx('sorge', 'rises', 'lever', 'sale', 'Aufgang')} ${fmtTime(t.moon.rise)}` : ''}${t.moon.set ? ` · ${tx('tramonta', 'sets', 'coucher', 'se pone', 'Untergang')} ${fmtTime(t.moon.set)}` : ''}`);
    const go = h('button', { class: 'btn primary block', onclick: () => { closeSheet(); setTime(t.best.getTime()); bus.emit('time-ui'); } }, icon('clock'), tx(`Mostrami il cielo delle ${fmtTime(t.best)}`, `Show me the sky at ${fmtTime(t.best)}`, `Montrez-moi le ciel à ${fmtTime(t.best)}`, `Muéstrame el cielo a las ${fmtTime(t.best)}`, `Zeig mir den Himmel um ${fmtTime(t.best)}`));
    const fr = freshnessLine();
    body.replaceChildren(head, h('div', { class: 'chart' }, bars, axis, tip), factors, h('h3', {}, tx('Cosa guardare', 'What to look at', 'Quoi observer', 'Qué mirar', 'Was du sehen kannst')), sugg, moon, astroPhotoSection(), go,
      h('p', { class: 'fresh small' + (fr.stale ? ' stale' : '') }, fr.text));
    // da non perdere questo mese: i migliori eventi dei prossimi 30 giorni
    refreshAlerts().then((ev) => {
      const top = ev.filter((e) => e.quality >= 2 && e.type !== 'iss' && e.type !== 'satellites').slice(0, 4);
      if (!top.length || !sheetOpen('tonight')) return;
      const month = h('div', { class: 'list' });
      for (const e of top) month.append(h('button', { class: 'row', onclick: () => { closeSheet(); api.setMode('sky'); setTime(e.date.getTime()); bus.emit('time-ui'); if (e.ref) { api.selectSky(e.ref); api.centerSky(e.ref); } } },
        h('div', { class: 'row-ico' }, icon('calendar')),
        h('div', { class: 'row-main' }, h('div', { class: 'row-t' }, e.title), h('div', { class: 'row-s' }, `${fmtDay(e.date)} · ${e.desc}`))));
      body.append(h('h3', {}, tx('Da non perdere nei prossimi 30 giorni', 'Not to miss in the next 30 days', 'À ne pas manquer dans les 30 prochains jours', 'No te pierdas en los próximos 30 días', 'Nicht verpassen in den nächsten 30 Tagen')), month,
        h('button', { class: 'btn block', onclick: () => openAlerts() }, icon('bell'), tx('Tutti gli eventi e i promemoria', 'All events and reminders', 'Tous les événements et rappels', 'Todos los eventos y recordatorios', 'Alle Ereignisse und Erinnerungen')));
    }).catch(() => {});
  } catch (e) {
    body.replaceChildren(h('p', { class: 'muted' }, tx('Non riesco a calcolare la serata in questo momento.', 'I can\'t work out tonight\'s conditions right now.', 'Impossible d\'évaluer la soirée pour le moment.', 'Ahora mismo no puedo calcular las condiciones de esta noche.', 'Die Bedingungen für heute Nacht lassen sich gerade nicht berechnen.')));
    console.error(e);
  }
}

// ---------------------------------------------------------------------------
// Idea 5: Missioni, badge e diario
// ---------------------------------------------------------------------------
export function openMissions() {
  const ms = ensureDailyMissions();
  const r = rankOf(progress.xp);
  const body = h('div', { class: 'missions' });
  body.append(h('div', { class: 'rank' },
    h('div', { class: 'rank-n' }, r.name),
    h('div', { class: 'muted small' }, `${progress.xp} XP${r.next ? ' · ' + tx(`${r.toNext} XP per diventare ${r.next}`, `${r.toNext} XP to become ${r.next}`, `${r.toNext} XP pour devenir ${r.next}`, `${r.toNext} XP para ser ${r.next}`, `${r.toNext} XP bis ${r.next}`) : ''}`),
    h('div', { class: 'progress' }, h('div', { style: { width: `${Math.round(r.progress * 100)}%` } }))));
  body.append(h('button', { class: 'btn block tours-btn', onclick: () => openTours() }, icon('ship'), tx('Tour guidati con la navicella', 'Guided spaceship tours', 'Visites guidées en vaisseau', 'Visitas guiadas en nave', 'Geführte Touren mit dem Raumschiff')));
  body.append(h('h3', {}, tx('Missioni di oggi', 'Today\'s missions', 'Missions du jour', 'Misiones de hoy', 'Missionen von heute')));
  const list = h('div', { class: 'list' });
  if (!ms.length) list.append(h('p', { class: 'muted' }, tx('Nessuna missione disponibile oggi dalla tua posizione.', 'No missions available today from your location.', 'Aucune mission disponible aujourd\'hui depuis votre position.', 'Hoy no hay misiones disponibles desde tu ubicación.', 'Heute sind von deinem Standort aus keine Missionen verfügbar.')));
  for (const m of ms) {
    list.append(h('button', { class: 'row mission' + (m.done ? ' done' : ''), onclick: () => { if (m.done) return; closeSheet(); api.setMode('sky'); api.selectSky(m.ref); bus.emit('mission-focus'); } },
      h('div', { class: 'row-ico' }, m.done ? '✓' : icon('missions')),
      h('div', { class: 'row-main' }, h('div', { class: 'row-t' }, m.title), h('div', { class: 'row-s' }, m.done ? tx(`Completata alle ${fmtTime(new Date(m.done))}`, `Completed at ${fmtTime(new Date(m.done))}`, `Accomplie à ${fmtTime(new Date(m.done))}`, `Completada a las ${fmtTime(new Date(m.done))}`, `Abgeschlossen um ${fmtTime(new Date(m.done))}`) : m.hint)),
      h('div', { class: 'xp' }, `+${m.xp}`)));
  }
  body.append(list, h('p', { class: 'muted small' }, tx(
    'Tieni l\'oggetto nel mirino al centro per qualche istante. Con il giroscopio (cielo vero) ottieni il doppio dei punti.',
    'Keep the object in the central reticle for a moment. With the gyroscope (real sky) you earn double points.',
    'Gardez l\'objet dans le viseur central quelques instants. Avec le gyroscope (vrai ciel), vous gagnez le double de points.', 'Mantén el objeto en la retícula central un momento. Con el giroscopio (cielo real) ganas el doble de puntos.', 'Halte das Objekt einen Moment im zentralen Fadenkreuz. Mit dem Gyroskop (echter Himmel) gibt es doppelte Punkte.')));
  // achievement: completamento totale 0–100% e avanzamento di ciascuno; i segreti restano nascosti finché non li sblocchi
  const ach = achievements();
  const secretsLeft = ach.list.filter((a) => a.b.secret && !a.got).length;
  body.append(h('div', { class: 'ach-head' },
    h('h3', {}, 'Achievement'),
    h('div', { class: 'ach-total' }, h('b', {}, `${ach.total}%`), h('span', { class: 'muted small' }, tx(`${ach.list.filter((a) => a.got).length} di ${ach.list.length} sbloccati`, `${ach.list.filter((a) => a.got).length} of ${ach.list.length} unlocked`, `${ach.list.filter((a) => a.got).length} sur ${ach.list.length} débloqués`, `${ach.list.filter((a) => a.got).length} de ${ach.list.length} desbloqueados`, `${ach.list.filter((a) => a.got).length} von ${ach.list.length} freigeschaltet`)))),
    h('div', { class: 'progress ach-bar' }, h('div', { style: { width: `${ach.total}%` } })));
  body.append(h('div', { class: 'badges ach' }, ...ach.list.map((a) => {
    const hidden = a.b.secret && !a.got;
    return h('div', { class: 'badge' + (a.got ? ' got' : '') + (hidden ? ' secret' : ''), title: hidden ? '' : a.b.desc },
      h('div', { class: 'badge-i' }, hidden ? '?' : a.b.icon),
      h('div', { class: 'badge-n' }, hidden ? tx('Segreto', 'Secret', 'Secret', 'Secreto', 'Geheim') : a.b.name),
      h('div', { class: 'badge-d' }, hidden ? tx('Continua a esplorare per scoprirlo', 'Keep exploring to discover it', 'Continuez à explorer pour le découvrir', 'Sigue explorando para descubrirlo', 'Erkunde weiter, um es zu entdecken') : a.b.desc),
      a.got || hidden ? null : h('div', { class: 'ach-p' }, h('div', { class: 'progress' }, h('div', { style: { width: `${Math.round(a.k * 100)}%` } })), h('span', {}, a.goal > 1 ? `${a.cur}/${a.goal}` : `${Math.round(a.k * 100)}%`)));
  })));
  if (secretsLeft) body.append(h('p', { class: 'muted small' }, tx(`${secretsLeft} achievement segreti da scoprire.`, `${secretsLeft} secret achievements to discover.`, `${secretsLeft} succès secrets à découvrir.`, `${secretsLeft} logros secretos por descubrir.`, `${secretsLeft} geheime Erfolge zu entdecken.`)));
  body.append(h('h3', {}, tx('Diario delle osservazioni', 'Observation log', 'Journal d\'observation', 'Diario de observación', 'Beobachtungstagebuch')),
    h('button', { class: 'btn', onclick: () => openJournal() }, icon('journal'), tx(`Apri il diario (${progress.journal.length})`, `Open the log (${progress.journal.length})`, `Ouvrir le journal (${progress.journal.length})`, `Abrir el diario (${progress.journal.length})`, `Tagebuch öffnen (${progress.journal.length})`)));
  openSheet('missions', tx('Caccia al tesoro celeste', 'Celestial treasure hunt', 'Chasse au trésor céleste', 'Búsqueda del tesoro celeste', 'Himmlische Schatzsuche'), body, { wide: true });
}

// ---------------------------------------------------------------------------
// Idea 9: Avvisi intelligenti
// ---------------------------------------------------------------------------
let lastEvents: SkyEvent[] = [];
export async function refreshAlerts() {
  try {
    lastEvents = await computeEvents(new Date(), 30);
    scheduleNotifications(lastEvents);
    void autoCountdown(lastEvents);
    void updateWidgets(lastEvents);
    bus.emit('alerts', lastEvents);
  } catch (e) { console.error(e); }
  return lastEvents;
}

// --- Dynamic Island: conto alla rovescia per un passaggio della ISS o un evento del cielo ---------
/** Pulsante «Nella Dynamic Island»: compare solo nell'app iOS quando le attività in tempo reale sono attive. */
function islandButton(spec: () => LiveActivitySpec, cls: 'icon' | 'link') {
  const android = native.platform === 'android';
  const label = android ? tx('Conto alla rovescia', 'Countdown', 'Compte à rebours', 'Cuenta atrás', 'Countdown') : tx('Nella Dynamic Island', 'In the Dynamic Island', 'Dans la Dynamic Island', 'En la Dynamic Island', 'In der Dynamic Island');
  const go = async () => {
    const ok = await native.startLiveActivity(spec(), ISLAND_LABELS());
    toast(android
      ? (ok ? tx('Conto alla rovescia nelle notifiche', 'Countdown added to your notifications', 'Compte à rebours dans les notifications', 'Cuenta atrás añadida a tus notificaciones', 'Countdown zu deinen Mitteilungen hinzugefügt')
        : tx('Consenti le notifiche di Vastity nelle impostazioni di Android', 'Allow Vastity notifications in Android settings', 'Autorisez les notifications de Vastity dans les réglages Android', 'Permite las notificaciones de Vastity en los ajustes de Android', 'Erlaube Vastity-Benachrichtigungen in den Android-Einstellungen'))
      : ok ? tx('Conto alla rovescia nella Dynamic Island e sulla schermata di blocco', 'Countdown added to the Dynamic Island and Lock Screen', 'Compte à rebours dans la Dynamic Island et sur l\'écran verrouillé', 'Cuenta atrás añadida a la Dynamic Island y a la pantalla de bloqueo', 'Countdown zur Dynamic Island und zum Sperrbildschirm hinzugefügt')
        : tx('Attiva le Attività in tempo reale per Vastity nelle Impostazioni di iOS', 'Turn on Live Activities for Vastity in iOS Settings', 'Activez les Activités en direct pour Vastity dans les Réglages iOS', 'Activa las Actividades en directo para Vastity en Ajustes de iOS', 'Aktiviere Live-Aktivitäten für Vastity in den iOS-Einstellungen'));
  };
  const b = cls === 'icon' ? iconButton('island', label, () => { void go(); }, 'ibtn small row-fly') : h('button', { class: 'link', onclick: () => { void go(); } }, label);
  b.hidden = true;
  native.liveActivityAvailable().then((ok) => { b.hidden = !ok; });
  return b;
}

export async function openAlerts() {
  const body = h('div', { class: 'alerts' }, h('div', { class: 'loading' }, tx('Calcolo gli eventi dei prossimi 30 giorni…', 'Working out the events of the next 30 days…', 'Calcul des événements des 30 prochains jours…', 'Calculando los eventos de los próximos 30 días…', 'Ereignisse der nächsten 30 Tage werden berechnet …')));
  openSheet('alerts', tx('Avvisi del cielo', 'Sky alerts', 'Alertes du ciel', 'Avisos del cielo', 'Himmelshinweise'), body, { wide: true });
  const ev = await refreshAlerts();
  if (!sheetOpen('alerts')) return;
  const notifBtn = h('button', { class: 'btn' + (notificationsEnabled() ? ' on' : ''), onclick: async () => {
    const ok = await requestNotifications();
    toast(ok ? tx('Notifiche attive mentre Vastity è aperta', 'Notifications on while Vastity is open', 'Notifications actives tant que Vastity est ouverte', 'Notificaciones activas mientras Vastity está abierta', 'Benachrichtigungen aktiv, solange Vastity geöffnet ist') : tx('Notifiche non consentite dal browser', 'Notifications blocked by the browser', 'Notifications bloquées par le navigateur', 'Notificaciones bloqueadas por el navegador', 'Benachrichtigungen vom Browser blockiert'));
    notifBtn.classList.toggle('on', ok);
    if (ok) scheduleNotifications(lastEvents);
  } }, icon('bell'), notificationsEnabled() ? tx('Notifiche attive', 'Notifications on', 'Notifications actives', 'Notificaciones activadas', 'Benachrichtigungen an') : tx('Attiva notifiche', 'Turn on notifications', 'Activer les notifications', 'Activar notificaciones', 'Benachrichtigungen aktivieren'));
  const ics = h('button', { class: 'btn', onclick: () => downloadICS(ev.filter((e) => e.quality > 0)) }, icon('calendar'), tx('Aggiungi tutti al calendario', 'Add all to calendar', 'Tout ajouter au calendrier', 'Añadir todo al calendario', 'Alle zum Kalender hinzufügen'));
  const list = h('div', { class: 'list' });
  if (!ev.length) list.append(h('p', { class: 'muted' }, tx('Nessun evento nei prossimi giorni per i tipi selezionati.', 'No events in the coming days for the selected types.', 'Aucun événement dans les prochains jours pour les types choisis.', 'No hay eventos en los próximos días para los tipos seleccionados.', 'Keine Ereignisse in den nächsten Tagen für die gewählten Arten.')));
  const q = [tx('scarso', 'poor', 'faible', 'malo', 'schlecht'), tx('buono', 'good', 'bon', 'bueno', 'gut'), tx('ottimo', 'great', 'excellent', 'excelente', 'ausgezeichnet')];
  for (const e of ev) {
    const row = h('div', { class: `event q${e.quality}` },
      h('div', { class: 'event-when' }, h('div', {}, fmtDay(e.date)), h('div', { class: 'muted small' }, fmtTime(e.date))),
      h('div', { class: 'row-main' },
        h('div', { class: 'row-t' }, e.title, h('span', { class: `qtag q${e.quality}` }, q[e.quality])),
        h('div', { class: 'row-s' }, e.desc),
        e.weather ? h('div', { class: 'row-s weather' }, e.weather) : null,
        h('div', { class: 'event-actions' },
          h('button', { class: 'link', onclick: () => { closeSheet(); api.setMode('sky'); setTime(e.date.getTime()); bus.emit('time-ui'); if (e.ref) { api.selectSky(e.ref); api.centerSky(e.ref); } } }, tx('Mostra nel cielo', 'Show in the sky', 'Voir dans le ciel', 'Mostrar en el cielo', 'Am Himmel zeigen')),
          h('button', { class: 'link', onclick: () => downloadICS([e], `${e.id}.ics`) }, tx('Promemoria', 'Reminder', 'Rappel', 'Recordatorio', 'Erinnerung')),
          islandButton(() => ({ kind: e.type === 'iss' || e.type === 'satellites' ? 'iss' : 'event', title: e.title, detail: e.desc, start: e.date.getTime(), end: eventEnd(e).getTime(), symbol: EVENT_SYMBOL[e.type] ?? 'sparkles' }), 'link'))));
    list.append(row);
  }
  const types = h('div', { class: 'toggles' }, ...ALERT_TYPES.map((t) => toggle(t.name, state.settings.alerts[t.id] !== false, (v) => { state.settings.alerts[t.id] = v; saveSettings(); openAlerts(); })));
  body.replaceChildren(
    h('p', { class: 'muted' }, tx(
      'Eventi calcolati per la tua posizione e incrociati con il meteo: ti avvisiamo solo quando vale la pena guardare.',
      'Events worked out for your location and checked against the weather: we only alert you when it is worth looking up.',
      'Événements calculés pour votre position et croisés avec la météo : on ne vous prévient que quand ça vaut le coup.', 'Eventos calculados para tu ubicación y contrastados con el tiempo: solo te avisamos cuando vale la pena mirar arriba.', 'Für deinen Standort berechnete und mit dem Wetter abgeglichene Ereignisse: Wir melden uns nur, wenn sich der Blick nach oben lohnt.')),
    h('div', { class: 'actions' }, notifBtn, ics), list, h('h3', {}, tx('Tipi di avviso', 'Alert types', 'Types d\'alertes', 'Tipos de aviso', 'Arten von Hinweisen')), types,
    h('p', { class: 'muted small' }, tx(
      'Le notifiche funzionano mentre l\'app è aperta; il calendario ti avvisa sempre. Nella versione app (iOS/Android) diventeranno notifiche di sistema.',
      'Notifications work while the app is open; the calendar always reminds you. In the iOS/Android app they will become system notifications.',
      'Les notifications fonctionnent quand l\'app est ouverte ; le calendrier vous prévient toujours. Dans l\'app iOS/Android, elles deviendront des notifications système.', 'Las notificaciones funcionan con la app abierta; el calendario siempre te avisa. En la app de iOS/Android serán notificaciones del sistema.', 'Benachrichtigungen funktionieren bei geöffneter App; der Kalender erinnert dich immer. In der iOS-/Android-App werden daraus Systemmitteilungen.')));
}

// ---------------------------------------------------------------------------
// Idea 4: il cielo da un altro mondo
// ---------------------------------------------------------------------------
export function openWorlds() {
  const grid = h('div', { class: 'worlds' });
  for (const p of PLACES) {
    const active = state.placeId === p.id;
    const dotColor = `rgb(${p.ground.map((c) => Math.round(Math.min(1, c * 2.6 + 0.12) * 255)).join(',')})`;
    grid.append(h('button', { class: 'world' + (active ? ' active' : ''), onclick: () => {
      closeSheet();
      if (active) return;
      worldTransition(p.name, dotColor, () => { if (state.mode !== 'sky') api.setMode('sky', true); api.setPlace(p.id); visitPlace(p.id); }, () => { api.landSky(); if (p.note) setTimeout(() => toast(p.note), 900); });
    } },
    h('div', { class: 'world-dot', style: { background: `rgb(${p.ground.map((c) => Math.round(Math.min(1, c * 2.6 + 0.12) * 255)).join(',')})` } }),
    h('div', { class: 'world-n' }, p.name), h('div', { class: 'world-s' }, p.sub)));
  }
  openSheet('worlds', tx('Guarda il cielo da…', 'See the sky from…', 'Voir le ciel depuis…', 'Ver el cielo desde…', 'Den Himmel sehen von …'), h('div', {}, h('p', { class: 'muted' }, tx(
    'Le stelle sono nelle loro vere posizioni in 3D: dagli esopianeti le costellazioni si deformano e il Sole diventa una stella tra le altre.',
    'Stars are in their true 3D positions: from exoplanets the constellations warp and the Sun becomes just another star.',
    'Les étoiles sont à leur vraie position en 3D : depuis les exoplanètes, les constellations se déforment et le Soleil devient une étoile parmi d\'autres.', 'Las estrellas están en sus posiciones 3D reales: desde los exoplanetas las constelaciones se deforman y el Sol es solo una estrella más.', 'Die Sterne stehen an ihren echten 3D-Positionen: Von Exoplaneten aus verzerren sich die Sternbilder und die Sonne ist nur ein Stern unter vielen.')), grid), { wide: true });
}

/** Allineamento della bussola: l'utente inquadra l'astro vero nel cerchio al centro e conferma. */
function startAlign(ref: ObjRef, name: string) {
  document.querySelector('.align-ui')?.remove();
  const done = () => { ui.remove(); document.body.classList.remove('aligning'); };
  const ui = h('div', { class: 'align-ui', role: 'dialog', 'aria-label': tx('Allinea la bussola', 'Align the compass', 'Aligner la boussole', 'Alinear la brújula', 'Kompass ausrichten') },
    h('div', { class: 'align-ring' }),
    h('div', { class: 'align-card' },
      h('p', {}, tx(`Punta il telefono verso ${name} nel cielo vero e mettilo al centro del cerchio.`, `Point your phone at the real ${name} and put it in the centre of the circle.`, `Pointez le téléphone vers ${name} dans le vrai ciel et placez-le au centre du cercle.`, `Apunta el teléfono a ${name} en el cielo real y ponlo en el centro del círculo.`, `Richte dein Handy auf ${name} am echten Himmel und bring es in die Mitte des Kreises.`)),
      h('div', { class: 'actions' },
        h('button', { class: 'btn ghost', onclick: done }, tx('Annulla', 'Cancel', 'Annuler', 'Cancelar', 'Abbrechen')),
        h('button', { class: 'btn primary', onclick: () => {
          const dlt = api.alignCompass(ref);
          done();
          if (dlt != null && isNaN(dlt)) { toast(tx(`Differenza troppo grande: sicuro di aver inquadrato ${name}? Riprova.`, `Difference too large: are you sure that was ${name}? Try again.`, `Écart trop grand : était-ce bien ${name} ? Réessayez.`, `Diferencia demasiado grande: ¿seguro que era ${name}? Inténtalo de nuevo.`, `Abweichung zu groß: War das wirklich ${name}? Versuch es noch einmal.`), 4500); return; }
          if (dlt == null) { toast(tx('Allineamento non riuscito: riprova con la bussola attiva', 'Alignment failed: try again with the compass on', 'Échec de l\'alignement : réessayez avec la boussole active', 'Alineación fallida: inténtalo de nuevo con la brújula activada', 'Ausrichtung fehlgeschlagen: Versuch es mit eingeschaltetem Kompass erneut')); return; }
          feel.toggle(true);
          toast(tx(`Bussola allineata (correzione ${num(dlt, 1)}°)`, `Compass aligned (corrected by ${num(dlt, 1)}°)`, `Boussole alignée (correction ${num(dlt, 1)}°)`, `Brújula alineada (corregida ${num(dlt, 1)}°)`, `Kompass ausgerichtet (um ${num(dlt, 1)}° korrigiert)`));
        } }, icon('check'), tx('Allinea', 'Align', 'Aligner', 'Alinear', 'Ausrichten')))));
  document.body.classList.add('aligning');
  document.body.append(ui);
}

// ---------------------------------------------------------------------------
// Impostazioni
// ---------------------------------------------------------------------------
function toggle(label: string, value: boolean, on: (v: boolean) => void) {
  const inp = h('input', { type: 'checkbox' }) as HTMLInputElement;
  inp.checked = value;
  inp.addEventListener('change', () => { feel.toggle(inp.checked); on(inp.checked); });
  return h('label', { class: 'toggle' }, h('span', {}, label), inp, h('span', { class: 'switch' }));
}

/** Scelta dell'icona dell'app (iPhone): quattro stili, cambiano subito nella schermata Home. */
function iconPicker() {
  const styles: [string, string, string][] = [
    ['', 'night', tx('Notte', 'Night', 'Nuit', 'Noche', 'Nacht')], ['AppIcon-Aurora', 'aurora', 'Aurora'], ['AppIcon-Gold', 'gold', tx('Oro', 'Gold', 'Or', 'Oro', 'Gold')], ['AppIcon-Minimal', 'minimal', 'Minimal'],
  ];
  const row = h('div', { class: 'icon-pick' });
  const paint = (cur: string) => row.replaceChildren(...styles.map(([name, file, label]) => h('button', {
    class: 'icon-opt' + (cur === name ? ' on' : ''), 'aria-pressed': String(cur === name),
    onclick: () => AppIcon.set({ name }).then(() => paint(name)).catch(() => toast(tx('Non è stato possibile cambiare l\'icona', 'Couldn\'t change the icon', 'Impossible de changer l\'icône', 'No se pudo cambiar el icono', 'Das Symbol konnte nicht geändert werden'))),
  }, h('img', { src: `icons/alt/${file}.png`, alt: '' }), h('span', {}, label))));
  paint('');
  AppIcon.get().then((r) => paint(r.name)).catch(() => {});
  return h('div', {}, h('h3', {}, tx('Icona dell\'app', 'App icon', 'Icône de l\'app', 'Icono de la app', 'App-Symbol')), row);
}

/** Conto alla rovescia automatico e backup del diario (iCloud, file). */
function backupSection() {
  const file = h('input', { type: 'file', accept: 'application/json,.json', hidden: true }) as HTMLInputElement;
  file.addEventListener('change', async () => {
    const f = file.files?.[0];
    if (!f) return;
    const ok = await importBackup(f);
    toast(ok ? tx('Backup importato: riavvio…', 'Backup imported: restarting…', 'Sauvegarde importée : redémarrage…', 'Copia importada: reiniciando…', 'Sicherung importiert: Neustart …') : tx('Questo file non è un backup di Vastity', 'This file is not a Vastity backup', 'Ce fichier n\'est pas une sauvegarde de Vastity', 'Este archivo no es una copia de Vastity', 'Diese Datei ist keine Vastity-Sicherung'));
    if (ok) setTimeout(() => location.reload(), 900);
  });
  const isIOS = native.platform === 'ios';
  const note = isIOS
    ? (cloud.available ? tx('Il diario, i badge e i luoghi preferiti si copiano da soli in iCloud e passano agli altri tuoi dispositivi.', 'Your journal, badges and favourite places are copied to iCloud automatically and reach your other devices.', 'Votre journal, vos badges et vos lieux favoris sont copiés automatiquement dans iCloud et rejoignent vos autres appareils.', 'Tu diario, insignias y lugares favoritos se copian en iCloud automáticamente y llegan a tus otros dispositivos.', 'Dein Tagebuch, deine Abzeichen und Lieblingsorte werden automatisch in iCloud kopiert und erreichen deine anderen Geräte.')
      : tx('Accedi a iCloud nelle Impostazioni di iOS per copiare il diario tra i tuoi dispositivi.', 'Sign in to iCloud in iOS Settings to copy your journal between devices.', 'Connectez-vous à iCloud dans les Réglages iOS pour copier votre journal entre vos appareils.', 'Inicia sesión en iCloud en Ajustes de iOS para copiar tu diario entre dispositivos.', 'Melde dich in den iOS-Einstellungen bei iCloud an, um dein Tagebuch zwischen Geräten zu kopieren.'))
    : native.platform === 'android' ? tx('Il diario è incluso nel backup automatico di Android.', 'Your journal is included in Android\'s automatic backup.', 'Votre journal est inclus dans la sauvegarde automatique d\'Android.', 'Tu diario se incluye en la copia de seguridad automática de Android.', 'Dein Tagebuch ist in der automatischen Android-Sicherung enthalten.')
      : tx('Il diario resta in questo browser: esporta un backup per non perderlo.', 'Your journal stays in this browser: export a backup so you don\'t lose it.', 'Votre journal reste dans ce navigateur : exportez une sauvegarde pour ne pas le perdre.', 'Tu diario se queda en este navegador: exporta una copia para no perderlo.', 'Dein Tagebuch bleibt in diesem Browser: Exportiere eine Sicherung, damit es nicht verloren geht.');
  return [
    h('h3', {}, tx('Diario e avvisi', 'Journal and alerts', 'Journal et alertes', 'Diario y avisos', 'Tagebuch und Hinweise')),
    native.isNative ? toggle(native.platform === 'ios'
      ? tx('Conto alla rovescia automatico nella Dynamic Island', 'Automatic countdown in the Dynamic Island', 'Compte à rebours automatique dans la Dynamic Island', 'Cuenta atrás automática en la Dynamic Island', 'Automatischer Countdown in der Dynamic Island')
      : tx('Conto alla rovescia automatico nelle notifiche', 'Automatic countdown in notifications', 'Compte à rebours automatique dans les notifications', 'Cuenta atrás automática en las notificaciones', 'Automatischer Countdown in den Mitteilungen'),
    state.settings.autoCountdown !== false, (v) => setAutoCountdown(v)) : null,
    native.isNative ? h('p', { class: 'muted small' }, tx('Quando la ISS passa entro 30 minuti o un evento del cielo inizia entro un\'ora e mezza, il conto alla rovescia parte da solo.', 'When the ISS passes within 30 minutes or a sky event starts within an hour and a half, the countdown starts on its own.', 'Quand l\'ISS passe dans les 30 minutes ou qu\'un événement du ciel commence dans l\'heure et demie, le compte à rebours démarre tout seul.', 'Cuando la ISS pasa en menos de 30 minutos o un evento del cielo empieza en menos de hora y media, la cuenta atrás arranca sola.', 'Wenn die ISS innerhalb von 30 Minuten vorbeizieht oder ein Himmelsereignis innerhalb von anderthalb Stunden beginnt, startet der Countdown von selbst.')) : null,
    h('p', { class: 'muted small' }, note),
    h('div', { class: 'actions' },
      h('button', { class: 'btn', onclick: async () => { const ok = await exportBackup(); if (ok && !native.isNative) toast(tx('Backup scaricato', 'Backup downloaded', 'Sauvegarde téléchargée', 'Copia descargada', 'Sicherung heruntergeladen')); } }, icon('share'), tx('Esporta backup', 'Export backup', 'Exporter une sauvegarde', 'Exportar copia', 'Sicherung exportieren')),
      h('button', { class: 'btn', onclick: () => file.click() }, icon('journal'), tx('Importa backup', 'Import backup', 'Importer une sauvegarde', 'Importar copia', 'Sicherung importieren')),
      file),
  ];
}

export function openSettings() {
  const st = state.settings;
  const set = (k: keyof typeof st) => (v: boolean) => { (st as any)[k] = v; saveSettings(); };
  const bortle = h('input', { type: 'range', min: '1', max: '9', step: '1', value: String(st.bortle) }) as HTMLInputElement;
  const bortleLbl = h('span', { class: 'muted small' }, bortleName(st.bortle));
  bortle.addEventListener('input', () => { st.bortle = +bortle.value; st.bortleManual = true; bortleLbl.textContent = bortleName(st.bortle); saveSettings(); });
  const langs = h('div', { class: 'chips' }, ...LANGS.map((l) => h('button', { class: 'chip' + (l.id === lang ? ' on' : ''), lang: l.id, onclick: () => { if (l.id !== lang) setLang(l.id); } }, l.name)));
  const body = h('div', { class: 'settings' },
    h('h3', {}, tx('Lingua', 'Language', 'Langue', 'Idioma', 'Sprache')),
    langs,
    h('h3', {}, tx('Posizione', 'Location', 'Position', 'Ubicación', 'Standort')),
    locationSection(),
    toggle(tx('Posizione precisa (GPS)', 'Precise location (GPS)', 'Position précise (GPS)', 'Ubicación precisa (GPS)', 'Genauer Standort (GPS)'), st.preciseLocation !== false, (v) => { st.preciseLocation = v; saveSettings(); if (state.location.source === 'gps') locate(false, false); }),
    coordinatesSection(),
    h('h3', {}, tx('Cielo', 'Sky', 'Ciel', 'Cielo', 'Himmel')),
    toggle(tx('Costellazioni e orbite', 'Constellations and orbits', 'Constellations et orbites', 'Constelaciones y órbitas', 'Sternbilder und Umlaufbahnen'), st.constellations, set('constellations')),
    toggle(tx('Nomi', 'Labels', 'Noms', 'Etiquetas', 'Beschriftungen'), st.labels, set('labels')),
    h('div', { class: 'full density' }, h('span', { class: 'muted small' }, tx('Quante etichette', 'How many labels', 'Combien d\'étiquettes', 'Cuántas etiquetas', 'Wie viele Beschriftungen')),
      h('div', { class: 'chips' }, ...([['essential', tx('Essenziale', 'Essential', 'Essentiel', 'Imprescindible', 'Unverzichtbar')], ['explorer', tx('Esploratore', 'Explorer', 'Explorateur', 'Explorador', 'Entdecker')], ['astronomer', tx('Astronomo', 'Astronomer', 'Astronome', 'Astrónomo', 'Astronom')]] as const).map(([id, name]) =>
        h('button', { class: 'chip' + ((st.labelDensity ?? 'explorer') === id ? ' on' : ''), onclick: (e: Event) => {
          st.labelDensity = id; saveSettings();
          (e.currentTarget as HTMLElement).parentElement!.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === e.currentTarget));
        } }, name)))),
    toggle(tx('Via Lattea', 'Milky Way', 'Voie lactée', 'Vía Láctea', 'Milchstraße'), st.milkyWay, set('milkyWay')),
    toggle(tx('Terreno', 'Ground', 'Sol', 'Suelo', 'Boden'), st.ground, set('ground')),
    toggle(tx('Atmosfera e luce del giorno', 'Atmosphere and daylight', 'Atmosphère et lumière du jour', 'Atmósfera y luz del día', 'Atmosphäre und Tageslicht'), st.atmosphere, set('atmosphere')),
    toggle(tx('Cielo realistico per la mia zona', 'Realistic sky for my area', 'Ciel réaliste pour ma zone', 'Cielo realista para mi zona', 'Realistischer Himmel für meine Gegend'), st.realisticSky, set('realisticSky')),
    h('label', { class: 'full' }, h('span', {}, tx('Inquinamento luminoso (scala di Bortle) ', 'Light pollution (Bortle scale) ', 'Pollution lumineuse (échelle de Bortle) ', 'Contaminación lumínica (escala de Bortle) ', 'Lichtverschmutzung (Bortle-Skala) ')), bortleLbl, bortle),
    st.bortleManual
      ? h('button', { class: 'link small', onclick: () => { st.bortleManual = false; saveSettings(); toast(tx('Il cielo verrà stimato dal luogo', 'The sky will be estimated from your location', 'Le ciel sera estimé depuis le lieu', 'El cielo se estimará a partir de tu ubicación', 'Der Himmel wird anhand deines Standorts geschätzt')); const l = state.location; if (l.source !== 'default') useplace({ ...l } as any); openSettings(); } }, tx('Stima automatica dal luogo', 'Estimate from my location', 'Estimer depuis le lieu', 'Estimar desde mi ubicación', 'Anhand meines Standorts schätzen'))
      : h('p', { class: 'muted small' }, tx('Stimato dal luogo (puoi correggerlo).', 'Estimated from your location (you can adjust it).', 'Estimé depuis le lieu (modifiable).', 'Estimado a partir de tu ubicación (puedes ajustarlo).', 'Anhand deines Standorts geschätzt (anpassbar).')),
    h('h3', {}, tx('Grafica', 'Graphics', 'Graphismes', 'Gráficos', 'Grafik')), qualityControl(),
    h('h3', {}, tx('Immersione', 'Immersion', 'Immersion', 'Inmersión', 'Eintauchen')),
    toggle(tx('Modalità notte (rossa, protegge la vista al buio)', 'Night mode (red, protects your dark vision)', 'Mode nuit (rouge, préserve la vision nocturne)', 'Modo noche (rojo, protege la visión nocturna)', 'Nachtmodus (rot, schont die Dunkeladaption)'), st.nightMode, set('nightMode')),
    toggle(tx('Relatività realistica (le stelle si comprimono davanti a te vicino alla velocità della luce)', 'Realistic relativity (stars bunch up ahead of you near light speed)', 'Relativité réaliste (les étoiles se resserrent devant vous près de la vitesse de la lumière)', 'Relatividad realista (las estrellas se agolpan delante de ti cerca de la velocidad de la luz)', 'Realistische Relativität (die Sterne drängen sich nahe der Lichtgeschwindigkeit vor dir)'), st.realRelativity, set('realRelativity')),
    toggle(tx('Eclittica (il percorso del Sole e dei pianeti)', 'Ecliptic (the path of the Sun and planets)', 'Écliptique (le chemin du Soleil et des planètes)', 'Eclíptica (el camino del Sol y los planetas)', 'Ekliptik (der Weg von Sonne und Planeten)'), st.ecliptic !== false, (v) => { st.ecliptic = v; saveSettings(); }),
    toggle(tx('Realtà aumentata con la fotocamera', 'Augmented reality with the camera', 'Réalité augmentée avec la caméra', 'Realidad aumentada con la cámara', 'Erweiterte Realität mit der Kamera'), api.ar(), async (v) => { const ok = await api.setAR(v); if (!ok && v) toast(tx('Fotocamera non disponibile', 'Camera unavailable', 'Caméra indisponible', 'Cámara no disponible', 'Kamera nicht verfügbar')); }),
    st.compassTrim ? h('div', { class: 'compass-trim' },
      h('span', { class: 'muted small' }, tx(`Correzione della bussola: ${num(st.compassTrim, 1)}°`, `Compass correction: ${num(st.compassTrim, 1)}°`, `Correction de la boussole : ${num(st.compassTrim, 1)}°`, `Corrección de la brújula: ${num(st.compassTrim, 1)}°`, `Kompasskorrektur: ${num(st.compassTrim, 1)}°`)),
      h('button', { class: 'link small', onclick: () => { st.compassTrim = 0; saveSettings(); toast(tx('Correzione azzerata', 'Correction reset', 'Correction réinitialisée', 'Corrección restablecida', 'Korrektur zurückgesetzt')); openSettings(); } }, tx('Azzera', 'Reset', 'Réinitialiser', 'Restablecer', 'Zurücksetzen'))) : null,
    h('p', { class: 'muted small' }, tx('Il cielo si orienta sul nord geografico. Se le stelle risultano spostate, apri una stella o la Luna con «Punta il telefono» attivo e usa «Allinea la bussola».', 'The sky is aligned to true north. If stars look shifted, open a star or the Moon with phone-pointing on and use “Align the compass”.', 'Le ciel est orienté sur le nord géographique. Si les étoiles semblent décalées, ouvrez une étoile ou la Lune avec le pointage actif et utilisez « Aligner la boussole ».', 'El cielo está orientado al norte geográfico. Si las estrellas parecen desplazadas, abre una estrella o la Luna con el apuntado activado y usa «Alinear la brújula».', 'Der Himmel ist nach geografisch Nord ausgerichtet. Wirken die Sterne verschoben, öffne bei aktiver Handy-Ausrichtung einen Stern oder den Mond und nutze „Kompass ausrichten“.')),
    h('div', { class: 'actions' },
      h('button', { class: 'btn', onclick: () => api.shareImage() }, icon('camera'), tx('Condividi come immagine', 'Share as image', 'Partager en image', 'Compartir como imagen', 'Als Bild teilen')),
      h('button', { class: 'btn', onclick: () => api.tutorial() }, icon('eye'), tx('Rivedi il tutorial', 'Replay the tutorial', 'Revoir le tutoriel', 'Volver a ver el tutorial', 'Tutorial erneut ansehen')),
      h('button', { class: 'btn', onclick: () => api.opening() }, icon('play'), tx('Rivedi l\'apertura', 'Replay the opening', 'Revoir l\'ouverture', 'Volver a ver la apertura', 'Intro erneut ansehen')),
      h('button', { class: 'btn', onclick: () => openFeedback() }, icon('bell'), tx('Segnala un problema o suggerisci un\'idea', 'Report a problem or suggest an idea', 'Signaler un problème ou suggérer une idée', 'Informar de un problema o sugerir una idea', 'Problem melden oder Idee vorschlagen'))),
    h('p', { class: 'muted small' }, `Vastity ${APP_VERSION}`),
    native.isNative && native.platform === 'ios' ? iconPicker() : null,
    h('h3', {}, tx('Suoni e vibrazioni', 'Sound and haptics', 'Sons et vibrations', 'Sonido y vibración', 'Ton und Haptik')),
    toggle(tx('Suoni ed effetti', 'Sound and effects', 'Sons et effets', 'Sonido y efectos', 'Ton und Effekte'), st.sound !== false, (v) => { st.sound = v; saveSettings(); feel.refresh(); }),
    toggle(tx('Musica ambientale', 'Ambient music', 'Musique d\'ambiance', 'Música ambiental', 'Ambient-Musik'), st.music !== false, (v) => { st.music = v; saveSettings(); feel.refresh(); }),
    toggle(tx('Vibrazioni leggere', 'Light haptics', 'Vibrations légères', 'Vibración suave', 'Sanfte Haptik'), st.haptics !== false, (v) => { st.haptics = v; saveSettings(); }),
    h('h3', {}, tx('Accessibilità', 'Accessibility', 'Accessibilité', 'Accesibilidad', 'Bedienungshilfen')),
    toggle(tx('Riduci movimento (meno scosse, scie e flash)', 'Reduce motion (fewer shakes, streaks and flashes)', 'Réduire les animations (moins de secousses, traînées et flashs)', 'Reducir movimiento (menos sacudidas, estelas y destellos)', 'Bewegung reduzieren (weniger Wackeln, Schlieren und Blitze)'), reducedMotion(), (v) => { st.reduceMotion = v; saveSettings(); applyAccessibility(); }),
    textSizeControl(),
    ...backupSection(),
    h('h3', {}, tx('Informazioni', 'About', 'À propos', 'Información', 'Info')),
    h('div', { class: 'actions' },
      h('button', { class: 'btn', onclick: () => openCredits() }, icon('journal'), tx('Crediti e licenze', 'Credits and licences', 'Crédits et licences', 'Créditos y licencias', 'Danksagungen und Lizenzen')),
      h('a', { class: 'btn', href: PRIVACY_URL + (lang === 'it' ? '' : '?lang=' + (lang === 'fr' ? 'fr' : 'en')), target: '_blank', rel: 'noopener' }, icon('eye'), tx('Informativa sulla privacy', 'Privacy policy', 'Politique de confidentialité', 'Política de privacidad', 'Datenschutzerklärung')),
      diagButton()),
    h('p', { class: 'muted small' }, `Vastity © 2026 ${AUTHOR}`),
  );
  openSheet('settings', tx('Impostazioni', 'Settings', 'Réglages', 'Ajustes', 'Einstellungen'), body, { wide: true });
}

/** Testo con un numero (anno) che "scorre" dall'anno attuale a quello finale. */
function countUp(text: string): HTMLElement {
  const el = h('span', { class: 'count' }, text);
  const m = text.match(/-?\d[\d.\s]*/);
  if (!m || reducedMotion()) return el;
  const target = parseInt(m[0].replace(/[.\s]/g, ''), 10);
  const now = new Date(state.time).getFullYear();
  if (!isFinite(target) || target > now || now - target < 2) return el;
  const t0 = performance.now(), dur = 1400;
  const step = (t: number) => {
    const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    const y = Math.round(now + (target - now) * e);
    el.textContent = text.replace(m[0], String(y) + (m[0].endsWith(' ') ? ' ' : ''));
    if (k < 1 && el.isConnected) requestAnimationFrame(step); else el.textContent = text;
  };
  setTimeout(() => requestAnimationFrame(step), 250);
  return el;
}

/** Diario delle osservazioni: tutto ciò che hai salvato o trovato, raggruppato per giorno. */
export function openJournal() {
  const body = h('div', { class: 'journal' });
  const render = () => {
    body.replaceChildren();
    const list = progress.journal;
    body.append(h('div', { class: 'journal-stats' },
      h('div', {}, h('b', {}, num(new Set(list.map((e) => JSON.stringify(e.ref))).size)), h('span', {}, tx('oggetti', 'objects', 'objets', 'objetos', 'Objekte'))),
      h('div', {}, h('b', {}, num(progress.days.length)), h('span', {}, tx('notti', 'nights', 'nuits', 'noches', 'Nächte'))),
      h('div', {}, h('b', {}, num(progress.xp)), h('span', {}, 'XP'))));
    if (!list.length) {
      body.append(h('p', { class: 'muted pad' }, tx('Il diario è vuoto. Apri la scheda di un oggetto e tocca «Diario» per salvarlo, oppure completa una missione.', 'Your log is empty. Open an object\'s card and tap “Log” to save it, or complete a mission.', 'Le journal est vide. Ouvrez la fiche d\'un objet et touchez « Journal » pour l\'enregistrer, ou accomplissez une mission.', 'Tu diario está vacío. Abre la ficha de un objeto y toca «Diario» para guardarlo, o completa una misión.', 'Dein Tagebuch ist leer. Öffne die Karte eines Objekts und tippe auf „Tagebuch“, um es zu speichern, oder schließe eine Mission ab.')));
      return;
    }
    let day = '';
    for (const e of list) {
      const d = new Date(e.t);
      const k = d.toDateString();
      if (k !== day) { day = k; body.append(h('h3', { class: 'sec' }, d.toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', ...tzOpt() }))); }
      const note = e.note === 'mission' || e.note === 'Missione completata' ? tx('Missione completata', 'Mission complete', 'Mission accomplie', 'Misión cumplida', 'Mission erfüllt')
        : e.note === 'visit' ? tx('Visitato con la navicella', 'Visited by spaceship', 'Visité en vaisseau', 'Visitado con la nave', 'Mit dem Raumschiff besucht') : e.note;
      const from = e.place === 'ship' ? (e.dist ? `${e.dist} ${tx('dalla Terra', 'from Earth', 'de la Terre', 'desde la Tierra', 'von der Erde')}` : '')
        : e.place !== 'earth' ? tx('da', 'from', 'depuis', 'desde', 'von') + ' ' + (PLACES.find((p) => p.id === e.place)?.name ?? '') : '';
      // nota personale: tocca la matita per scriverla, si salva uscendo dal campo
      const noteEl = h('div', { class: 'row-note' }, e.text ?? '');
      const editNote = () => {
        const inp = h('input', { class: 'row-note-in', type: 'text', maxlength: '280', value: e.text ?? '', placeholder: tx('Scrivi una nota…', 'Write a note…', 'Écrire une note…', 'Escribe una nota…', 'Notiz schreiben …') }) as HTMLInputElement;
        const save = () => { setJournalText(e.t, inp.value); noteEl.textContent = inp.value.trim(); inp.replaceWith(noteEl); };
        inp.addEventListener('blur', save);
        inp.addEventListener('keydown', (k) => { if (k.key === 'Enter') inp.blur(); });
        noteEl.replaceWith(inp); inp.focus();
      };
      const row = h('div', { class: 'row journal-row' },
        objectThumb(e.ref),
        h('button', { class: 'row-main', onclick: () => { closeSheet(); setTimeout(() => showInfo(e.ref), 380); } },
          h('div', { class: 'row-t' }, refName(e.ref)),
          h('div', { class: 'row-s' }, [fmtTime(d), e.gyro ? tx('cielo vero', 'real sky', 'vrai ciel', 'cielo real', 'echter Himmel') : '', from, note].filter(Boolean).join(' · ')),
          noteEl),
        iconButton('journal', tx('Nota', 'Note', 'Note', 'Nota', 'Notiz'), () => editNote(), 'ibtn small row-edit'),
        iconButton('close', tx('Rimuovi dal diario', 'Remove from log', 'Retirer du journal', 'Quitar del diario', 'Aus dem Tagebuch entfernen'), () => { removeJournalEntry(e.t); render(); }, 'ibtn small row-del'));
      body.append(row);
    }
  };
  render();
  openSheet('journal', tx('Diario delle osservazioni', 'Observation log', 'Journal d\'observation', 'Diario de observación', 'Beobachtungstagebuch'), body, { wide: true });
}

/** Dimensione del testo di sistema riportata all'intervallo dell'interfaccia (90–140%). */
const systemTextScale = () => (power.fontScale ? Math.max(0.9, Math.min(1.4, 1 + (power.fontScale - 1) * 0.6)) : 1);
const effectiveTextScale = () => state.settings.textScale ?? systemTextScale();

/** Dimensione del testo dell'interfaccia (90–140%): segue il telefono finché non la si cambia a mano. */
function textSizeControl() {
  const v = effectiveTextScale();
  const follow = state.settings.textScale == null;
  const lbl = h('b', {}, `${Math.round(v * 100)}%`);
  const r = h('input', { type: 'range', min: '0.9', max: '1.4', step: '0.05', value: String(v), class: 'range', 'aria-label': tx('Dimensione del testo', 'Text size', 'Taille du texte', 'Tamaño del texto', 'Textgröße') }) as HTMLInputElement;
  r.addEventListener('input', () => { state.settings.textScale = +r.value; lbl.textContent = `${Math.round(+r.value * 100)}%`; applyAccessibility(); });
  r.addEventListener('change', () => { saveSettings(); openSettings(); });
  return h('div', { class: 'full' },
    h('label', { class: 'full' }, h('span', {}, tx('Dimensione del testo: ', 'Text size: ', 'Taille du texte : ', 'Tamaño del texto: ', 'Textgröße: '), lbl), r),
    follow
      ? h('p', { class: 'muted small' }, tx('Segue la dimensione del testo impostata nel telefono.', 'Follows the text size set on your phone.', 'Suit la taille du texte réglée sur le téléphone.', 'Sigue el tamaño de texto configurado en tu teléfono.', 'Folgt der Textgröße deines Handys.'))
      : h('button', { class: 'link small', onclick: () => { delete state.settings.textScale; saveSettings(); applyAccessibility(); openSettings(); } }, tx('Usa la dimensione del telefono', 'Use my phone\'s text size', 'Utiliser la taille du téléphone', 'Usar el tamaño de texto del teléfono', 'Textgröße des Handys verwenden')));
}

/** Applica le preferenze di accessibilità all'interfaccia. */
export function applyAccessibility() {
  document.documentElement.style.setProperty('--ts', String(effectiveTextScale()));
  document.body.classList.toggle('reduce-motion', reducedMotion());
}

function diagButton() {
  const n = issueCount();
  return h('button', { class: 'btn', onclick: async () => {
    const rep = diagnosticsReport(api.gl());
    try { await navigator.clipboard.writeText(rep); toast(tx('Rapporto copiato: incollalo nella mail all\'assistenza', 'Report copied: paste it into your email to support', 'Rapport copié : collez-le dans votre e-mail au support', 'Informe copiado: pégalo en tu correo al soporte', 'Bericht kopiert: Füge ihn in deine E-Mail an den Support ein')); }
    catch { toast(tx('Impossibile copiare il rapporto', 'Could not copy the report', 'Impossible de copier le rapport', 'No se pudo copiar el informe', 'Bericht konnte nicht kopiert werden')); }
  } }, icon('settings'), tx(`Diagnostica (${n})`, `Diagnostics (${n})`, `Diagnostic (${n})`, `Diagnóstico (${n})`, `Diagnose (${n})`));
}

/** Autore dell'app e pagine pubbliche (sito, informativa sulla privacy). */
export const AUTHOR = 'Daniele Mancini';
export const SITE_URL = 'https://danielemancini.eu/vastity/';
export const PRIVACY_URL = SITE_URL + 'privacy.html';

/** Crediti e licenze: fonti dei dati, texture e ogni foto con autore e licenza. */
export function openCredits() {
  const src: [string, string, string][] = [
    ['HYG Database v4.1', 'astronexus', 'CC BY-SA 4.0'],
    ['d3-celestial (costellazioni, Messier)', 'Olaf Frohn', 'BSD-3-Clause'],
    ['Astronomy Engine', 'Don Cross', 'MIT'],
    ['satellite.js (SGP4)', 'Shashwat Kandadai e altri', 'MIT'],
    ['Three.js', 'three.js authors', 'MIT'],
    ['Capacitor', 'Ionic', 'MIT'],
    [tx('Previsioni meteo e quota del terreno', 'Weather forecasts and terrain height', 'Prévisions météo et altitude du terrain', 'Previsiones meteorológicas y altitud del terreno', 'Wettervorhersage und Geländehöhe'), 'MET Norway (Norwegian Meteorological Institute)', 'CC BY 4.0'],
    [tx('Ricerca dei luoghi', 'Place search', 'Recherche de lieux', 'Búsqueda de lugares', 'Ortssuche'), 'Photon (komoot) · © OpenStreetMap contributors', 'ODbL'],
    [tx('Fusi orari', 'Time zones', 'Fuseaux horaires', 'Husos horarios', 'Zeitzonen'), 'tz-lookup (PhotoStructure, D. Lazar)', 'CC0'],
    ['CelesTrak (orbita ISS)', 'CelesTrak', 'uso pubblico'],
    [tx('Texture planetarie e Via Lattea', 'Planet textures and Milky Way', 'Textures planétaires et Voie lactée', 'Texturas planetarias y Vía Láctea', 'Planetentexturen und Milchstraße'), 'Solar System Scope (NASA/ESO)', 'CC BY 4.0'],
    [tx('Illustrazione della Via Lattea', 'Milky Way illustration', 'Illustration de la Voie lactée', 'Ilustración de la Vía Láctea', 'Illustration der Milchstraße'), 'NASA/JPL-Caltech/R. Hurt', 'NASA/JPL'],
    [tx('Distanze Messier, catalogo Caldwell', 'Messier distances, Caldwell catalogue', 'Distances Messier, catalogue Caldwell', 'Distancias Messier, catálogo Caldwell', 'Messier-Entfernungen, Caldwell-Katalog'), 'Wikipedia', 'CC BY-SA 4.0'],
    [tx('Modelli 3D di ISS, Hubble, James Webb e Voyager', '3D models of the ISS, Hubble, James Webb and Voyager', 'Modèles 3D de l\'ISS, Hubble, James Webb et Voyager', 'Modelos 3D de la ISS, Hubble, James Webb y Voyager', '3D-Modelle von ISS, Hubble, James Webb und Voyager'), 'NASA 3D Resources', tx('pubblico dominio', 'public domain', 'domaine public', 'dominio público', 'gemeinfrei')],
    [tx('Disco di accrescimento dei buchi neri', 'Black hole accretion disk', 'Disque d\'accrétion des trous noirs', 'Disco de acreción de los agujeros negros', 'Akkretionsscheibe der Schwarzen Löcher'), 'NASA Goddard Space Flight Center / J. Schnittman, B. Powell', tx('pubblico dominio', 'public domain', 'domaine public', 'dominio público', 'gemeinfrei')],
    [tx('Orbite di lune e sonde', 'Orbits of moons and probes', 'Orbites des lunes et des sondes', 'Órbitas de lunas y sondas', 'Bahnen von Monden und Sonden'), 'NASA/JPL Horizons', tx('pubblico dominio', 'public domain', 'domaine public', 'dominio público', 'gemeinfrei')],
    ['Inter, Space Grotesk, JetBrains Mono', 'Rasmus Andersson, Florian Karsten, JetBrains', 'SIL OFL 1.1'],
  ];
  const body = h('div', { class: 'credits-page' },
    h('p', {}, h('b', {}, 'Vastity'), ` · ${tx('ideata e sviluppata da', 'created and developed by', 'conçue et développée par', 'creada y desarrollada por', 'entwickelt von')} ${AUTHOR} · © 2026`),
    h('p', { class: 'muted' }, tx('Vastity è costruita con dati, immagini e strumenti aperti. Grazie a chi li rende disponibili.', 'Vastity is built with open data, images and tools. Thanks to everyone who makes them available.', 'Vastity est construite avec des données, images et outils ouverts. Merci à celles et ceux qui les rendent disponibles.', 'Vastity está hecho con datos, imágenes y herramientas abiertos. Gracias a todos los que los ponen a disposición.', 'Vastity entsteht mit offenen Daten, Bildern und Werkzeugen. Danke an alle, die sie bereitstellen.')),
    h('h3', {}, tx('Dati e software', 'Data and software', 'Données et logiciels', 'Datos y software', 'Daten und Software')),
    h('div', { class: 'list' }, ...src.map(([a, b, c]) => h('div', { class: 'row static' }, h('div', { class: 'row-main' }, h('div', { class: 'row-t' }, a), h('div', { class: 'row-s' }, `${b} · ${c}`))))),
    h('h3', {}, tx('Foto delle galassie', 'Galaxy photos', 'Photos des galaxies', 'Fotos de galaxias', 'Galaxienfotos')),
    h('div', { class: 'list' }, ...Object.entries(galaxyPhotos).map(([id, p]) => h('a', { class: 'row', href: p.source, target: '_blank', rel: 'noopener' },
      h('div', { class: 'row-main' }, h('div', { class: 'row-t' }, refName({ kind: 'deep', id })), h('div', { class: 'row-s' }, `${p.credit || 'Wikimedia Commons'} · ${p.license}`))))),
    h('h3', {}, tx('Foto di pianeti, nebulose e ammassi', 'Photos of planets, nebulae and clusters', 'Photos des planètes, nébuleuses et amas', 'Fotos de planetas, nebulosas y cúmulos', 'Fotos von Planeten, Nebeln und Sternhaufen')),
    h('div', { class: 'list' }, ...photoCredits.map((p) => h('a', { class: 'row', href: p.source, target: '_blank', rel: 'noopener' },
      h('div', { class: 'row-main' }, h('div', { class: 'row-t' }, p.id === 'iss' ? 'ISS' : refName(/^M\d/.test(p.id) ? { kind: 'messier', id: p.id } : { kind: 'body', id: p.id })), h('div', { class: 'row-s' }, `${p.credit} · ${p.license === 'Public domain' ? tx('pubblico dominio', 'public domain', 'domaine public', 'dominio público', 'gemeinfrei') : p.license}`))))),
    h('h3', {}, tx('Privacy', 'Privacy', 'Confidentialité', 'Privacidad', 'Datenschutz')),
    h('a', { class: 'link', href: PRIVACY_URL, target: '_blank', rel: 'noopener' }, PRIVACY_URL),
  );
  openSheet('credits', tx('Crediti e licenze', 'Credits and licences', 'Crédits et licences', 'Créditos y licencias', 'Danksagungen und Lizenzen'), body, { wide: true });
}

/** Slider della qualità grafica: Auto (consigliata per il dispositivo) → Massima. */
function qualityControl() {
  const ids = ['auto', 'low', 'mid', 'high', 'ultra'] as const;
  const names: Record<string, string> = {
    low: tx('Bassa', 'Low', 'Basse', 'Baja', 'Niedrig'), mid: tx('Media', 'Medium', 'Moyenne', 'Media', 'Mittel'), high: tx('Alta', 'High', 'Haute', 'Alta', 'Hoch'), ultra: tx('Massima', 'Maximum', 'Maximale', 'Máxima', 'Maximal'),
  };
  const cur = state.settings.quality ?? 'auto';
  const lbl = h('b', {});
  const hint = h('p', { class: 'muted small' });
  const paint = (id: string) => {
    const autoTier = quality.auto ? quality.tier : 'ultra';
    lbl.textContent = id === 'auto' ? `${tx('Automatica', 'Automatic', 'Automatique', 'Automática', 'Automatisch')} · ${names[autoTier]}` : names[id];
    hint.textContent = id === 'ultra'
      ? tx('Tutto al massimo, senza riduzioni automatiche: più bello, ma può scaldare il telefono e consumare batteria.', 'Everything maxed out with no automatic reductions: prettier, but it may heat up your phone and use more battery.', 'Tout au maximum, sans réduction automatique : plus beau, mais le téléphone peut chauffer et consommer plus.', 'Todo al máximo sin reducciones automáticas: más bonito, pero puede calentar el teléfono y gastar más batería.', 'Alles auf Maximum ohne automatische Reduzierung: schöner, aber das Handy kann warm werden und mehr Akku verbrauchen.')
      : id === 'auto' ? tx('Massimo dettaglio a ogni avvio, senza riduzioni automatiche. Se l\'app rallenta ti chiedo se alleggerire la grafica (la scelta vale 48 ore).', 'Maximum detail at every launch, with no automatic reductions. If the app lags I will ask whether to lighten the graphics (your choice lasts 48 hours).', 'Détails maximum à chaque lancement, sans réduction automatique. Si l\'app ralentit, je vous demande s\'il faut alléger (le choix dure 48 heures).', 'Máximo detalle en cada inicio, sin reducciones automáticas. Si la app va lenta te pregunto si aligerar los gráficos (la elección dura 48 horas).', 'Maximale Details bei jedem Start, ohne automatische Reduzierung. Wenn die App ruckelt, frage ich, ob die Grafik leichter werden soll (die Wahl gilt 48 Stunden).')
      : tx('Più alta è la qualità, più stelle, polveri e dettagli; meno fluidità sui dispositivi lenti.', 'Higher quality means more stars, dust and detail, and less smoothness on slow devices.', 'Plus la qualité est haute, plus il y a d\'étoiles, de poussières et de détails ; moins de fluidité sur les appareils lents.', 'Más calidad significa más estrellas, polvo y detalle, y menos fluidez en dispositivos lentos.', 'Höhere Qualität bedeutet mehr Sterne, Staub und Details – und weniger Flüssigkeit auf langsamen Geräten.');
  };
  const range = h('input', { type: 'range', min: '0', max: '4', step: '1', value: String(ids.indexOf(cur)), class: 'range', 'aria-label': tx('Qualità grafica', 'Graphics quality', 'Qualité graphique', 'Calidad gráfica', 'Grafikqualität') }) as HTMLInputElement;
  range.addEventListener('input', () => paint(ids[+range.value]));
  range.addEventListener('change', () => {
    const id = ids[+range.value];
    if (id === (state.settings.quality ?? 'auto')) return;
    state.settings.quality = id;
    saveSettings();
    toast(tx('Applico la nuova qualità…', 'Applying the new quality…', 'Application de la nouvelle qualité…', 'Aplicando la nueva calidad…', 'Neue Qualität wird angewendet …'));
    setTimeout(() => location.reload(), 700);
  });
  paint(cur);
  return h('label', { class: 'full quality' }, h('span', {}, tx('Qualità grafica: ', 'Graphics quality: ', 'Qualité graphique : ', 'Calidad gráfica: ', 'Grafikqualität: '), lbl), range,
    h('div', { class: 'range-ticks' }, h('span', {}, 'Auto'), h('span', {}, names.low), h('span', {}, names.mid), h('span', {}, names.high), h('span', {}, names.ultra)), hint);
}

function bortleName(b: number) {
  const it = ['cielo perfetto', 'cielo buio', 'campagna', 'campagna/periferia', 'periferia', 'periferia luminosa', 'periferia/città', 'città', 'centro città'];
  const en = ['perfect sky', 'dark sky', 'countryside', 'rural/suburban', 'suburban', 'bright suburban', 'suburban/urban', 'city', 'inner city'];
  const fr = ['ciel parfait', 'ciel noir', 'campagne', 'campagne/banlieue', 'banlieue', 'banlieue lumineuse', 'banlieue/ville', 'ville', 'centre-ville'];
  const es = ['cielo perfecto', 'cielo oscuro', 'campo', 'campo/periferia', 'periferia', 'periferia luminosa', 'periferia/ciudad', 'ciudad', 'centro urbano'];
  const de = ['perfekter Himmel', 'dunkler Himmel', 'ländlich', 'ländlich/Vorort', 'Vorort', 'heller Vorort', 'Vorort/Stadt', 'Stadt', 'Innenstadt'];
  return `${b} · ${tx(it[b - 1], en[b - 1], fr[b - 1], es[b - 1], de[b - 1])}`;
}

export { locate };

// ---------------------------------------------------------------------------
// Macchina del tempo
// ---------------------------------------------------------------------------
export function openTime() {
  const pad = (n: number) => String(n).padStart(2, '0');
  const d = new Date(state.time);
  const dt = h('input', { type: 'datetime-local', value: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`, class: 'txt' }) as HTMLInputElement;
  dt.addEventListener('change', () => { const t = new Date(dt.value).getTime(); if (!isNaN(t)) { setTime(t); bus.emit('time-ui'); } });
  const step = (ms: number) => () => { setTime(state.time + ms); bus.emit('time-ui'); };
  const hr = tx('ora', 'hour', 'heure', 'hora', 'Stunde'), day = tx('giorno', 'day', 'jour', 'día', 'Tag');
  const rates: [string, number][] = [
    [tx('Pausa', 'Pause', 'Pause', 'Pausa', 'Pause'), 0], [tx('Reale', 'Real time', 'Temps réel', 'Tiempo real', 'Echtzeit'), 1], ['1 min/s', 60],
    [`1 ${hr}/s`, 3600], [`1 ${day}/s`, 86400], [`−1 ${hr}/s`, -3600],
  ];
  const chips = h('div', { class: 'chips' }, ...rates.map(([l, r]) => h('button', { class: 'chip' + (!state.live && state.timeRate === r ? ' on' : ''), onclick: () => {
    state.live = false; state.timeRate = r;
    bus.emit('time-ui'); openTime();
  } }, l)));
  const body = h('div', { class: 'time' },
    h('div', { class: 'actions' },
      iconButton('back', `−1 ${day}`, step(-86400e3), 'btn'), iconButton('back', `−1 ${hr}`, step(-3600e3), 'btn'),
      h('button', { class: 'btn primary', onclick: () => { setTime(Date.now(), true); bus.emit('time-ui'); closeSheet(); } }, tx('Adesso', 'Now', 'Maintenant', 'Ahora', 'Jetzt')),
      iconButton('fwd', `+1 ${hr}`, step(3600e3), 'btn'), iconButton('fwd', `+1 ${day}`, step(86400e3), 'btn')),
    h('label', { class: 'full' }, tx('Data e ora', 'Date and time', 'Date et heure', 'Fecha y hora', 'Datum und Uhrzeit'), dt),
    h('h3', {}, tx('Velocità del tempo', 'Time speed', 'Vitesse du temps', 'Velocidad del tiempo', 'Zeitraffer')), chips,
    h('p', { class: 'muted small' }, tx(
      'Suggerimento: tocca l\'ora in basso a sinistra per tornare al presente; tienila premuta per riaprire questa macchina del tempo, o trascinala per scorrere il cielo come un film.',
      'Tip: tap the time at the bottom left to return to the present; press and hold it to reopen this time machine, or drag it to play the sky like a film.',
      'Astuce : touchez l\'heure en bas à gauche pour revenir au présent ; maintenez-la pour rouvrir cette machine à remonter le temps, ou faites-la glisser pour dérouler le ciel comme un film.', 'Consejo: toca la hora abajo a la izquierda para volver al presente; mantenla pulsada para reabrir esta máquina del tiempo, o arrástrala para reproducir el cielo como una película.', 'Tipp: Tippe unten links auf die Uhrzeit, um zur Gegenwart zurückzukehren; halte sie gedrückt, um diese Zeitmaschine wieder zu öffnen, oder zieh daran, um den Himmel wie einen Film abzuspielen.')));
  openSheet('time', tx('Macchina del tempo', 'Time machine', 'Machine à remonter le temps', 'Máquina del tiempo', 'Zeitmaschine'), body, { compact: true });
}

// ---------------------------------------------------------------------------
// Missioni attive in sovrimpressione
// ---------------------------------------------------------------------------
export function missionHintText(): string | null {
  const a = activeMissions();
  return a.length ? a[0].title : null;
}

export { refName };
