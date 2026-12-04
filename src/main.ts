// Vastity — punto di ingresso: crea il renderer, le due viste (Cielo e Navicella) e l'interfaccia.
import { tzOpt } from './features/location';
import { initFold, sceneHeight, updateFold } from './core/fold';
import { initPower, power } from './core/power';
import * as THREE from 'three';
import '@fontsource-variable/inter';
import '@fontsource-variable/space-grotesk';
import '@fontsource-variable/jetbrains-mono';
import './style.css';
import { loadCatalogs } from './data/catalog';
import { Background } from './render/background';
import { SkyView } from './sky/SkyView';
import { ShipView, formatDuration, formatSpeed, speedToThrottle } from './space/ShipView';
import { V3, v3 } from './astro/astro';
import { bus, saveSettings, setTime, simDate, state, tick } from './state';
import { attachPointer } from './ui/pointer';
import { closeSheet, fmtDate, fmtTime, h, icon, iconButton, initSheet, initToasts, openSheet, sheetOpen, toast, toastLow } from './ui/dom';
import { AppApi, applyAccessibility, initPanels, openJournal, locate, openAlerts, openMissions, openSearch, openSettings, openTime, openTonight, openWorlds, refreshAlerts, showInfo, showInSky } from './ui/panels';
import { idToRef, initIntents } from './features/intents';
import { initCloudSync } from './features/backup';
import { loadSmallBodies } from './data/smallbodies';
import { resetSearchIndex, search as searchCatalog } from './features/objects';
import { ObjRef, formatDistanceKm, info, refName, sameRef, search } from './features/objects';
import { composeCard, shareCard } from './features/shareCard';
import { native } from './core/native';
import { Badge, activeMissions, awardSecret, ensureDailyMissions, flag, logVisit, tryComplete } from './features/missions';
import { deepById } from './data/deep';
import { animateIcon, badgeUnlocked, initFx, rippleAtLastTap, startShootingStars, trackPointer } from './ui/fx';
import { loadISS } from './features/iss';
import { AU_IN_KM, C_KMS, setLoadProgress, stars } from './data/catalog';
import { AdaptiveResolution, applyFullLive, applyReducedLive, lagChoice, launchedReduced, quality, rememberLagChoice } from './core/quality';
import { feel, haptic, reducedMotion } from './core/feel';
import { initDiagnostics } from './core/diagnostics';
import { initTextures, resetManagedTextures, textureTick } from './core/textures';
import { warmShaders } from './core/warmup';
import { azName } from './features/iss';
import { checkDataUpdates } from './core/remote';
import { startTutorial } from './ui/tutorial';
import { Prologue, startPrologue } from './ui/prologue';
import { clearResume, resumeSnapshot, saveResume } from './core/resume';
import { startFirstTrip } from './features/firstTrip';
import { showWelcome } from './ui/welcome';
import { liquidDock } from './ui/liquidDock';
import { initTours, openTours } from './features/tours';
import { MONETIZATION, clock, fullAtLaunch, isFull, tickAccess } from './core/access';
import { initPaywall, openGate, requireRef } from './features/paywall';
import { initAds } from './native/ads';
import { LOCALE, num, tx } from './i18n';

const app = document.getElementById('app')!;


function findHip(hip: string) {
  for (let i = 0; i < stars.count; i++) {
    const ni = stars.name[i];
    if (ni >= 0 && stars.names[ni][2] === hip) return i;
  }
  return -1;
}
const routeTo = (r: ObjRef) => tx(`Rotta verso ${refName(r)}`, `Course set for ${refName(r)}`, `Cap sur ${refName(r)}`, `Rumbo fijado a ${refName(r)}`, `Kurs gesetzt auf ${refName(r)}`);
const LYS = tx('anni luce', 'light years', 'années-lumière', 'años luz', 'Lichtjahre');
const loader = document.getElementById('loader');

/**
 * Caricamento: le sette lettere V A S T I T Y si accendono una dopo l'altra e fanno da indicatore.
 * L'avanzamento mostrato è il minore tra il tempo e il caricamento reale, così la Y si accende solo quando
 * l'app è davvero pronta (4,9 s in tutto); a quel punto si entra.
 */
// sempre il caricamento completo: l'istantanea di ripresa viene salvata a ogni passaggio in background,
// anche quando l'app viene chiusa a mano, quindi non distingue un vero rientro da una nuova apertura
const LOAD_MS = 4900;
// le lettere cominciano ad accendersi quando la scritta è comparsa (dopo il cielo stellato)
const LETTERS_FROM = 1400;
let loadReal = 0;
const loaderReady = new Promise<void>((resolve) => {
  const letters = [...document.querySelectorAll<HTMLElement>('#loader .loader-n span')];
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let shown = 0;
  const step = () => {
    const target = Math.min(loadReal, Math.max(0, (performance.now() - LETTERS_FROM) / (LOAD_MS - LETTERS_FROM)));
    // avanza in modo continuo (mai all'indietro), con un leggero inseguimento per non scattare
    shown = Math.min(1, Math.max(shown, shown + (target - shown) * 0.18));
    if (target >= 1 && shown > 0.995) shown = 1;
    letters.forEach((el, i) => {
      const b = Math.max(0, Math.min(1, shown * letters.length - i));
      const e = b * b * (3 - 2 * b);
      el.style.opacity = String(0.12 + 0.88 * e);
      el.style.transform = still ? '' : `translateY(${((1 - e) * 0.1).toFixed(3)}em)`;
    });
    if (shown >= 1) { setTimeout(resolve, 280); return; }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
});

// niente zoom della pagina (pinch su un pannello, doppio tocco): su iPhone l'interfaccia si ingrandirebbe
// tutta, i pannelli finirebbero fuori posto e i tocchi non arriverebbero più dove sembrano
for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', (e) => { if ((e as TouchEvent & { scale?: number }).scale !== undefined && (e as TouchEvent & { scale?: number }).scale !== 1) e.preventDefault(); }, { passive: false });

async function main() {
  // i cataloghi valgono l'85% del caricamento, la costruzione della scena il resto
  setLoadProgress((p) => { loadReal = Math.max(loadReal, Math.min(0.85, p * 0.85)); });
  await loadCatalogs();
  loadReal = Math.max(loadReal, 0.85);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, logarithmicDepthBuffer: true, powerPreference: 'high-performance' });
  const adaptive = new AdaptiveResolution(renderer);
  initDiagnostics(renderer.domElement);
  applyAccessibility();
  initTextures(renderer);
  // iOS può togliere il contesto WebGL (memoria, background): le texture gestite si ricaricano quando servono
  renderer.domElement.addEventListener('webglcontextrestored', () => resetManagedTextures());
  renderer.setClearColor(0x000000, 1);
  renderer.domElement.className = 'gl';
  renderer.domElement.setAttribute('role', 'img');
  renderer.domElement.setAttribute('aria-label', tx('Cielo interattivo: trascina per guardarti intorno, tocca un oggetto per le informazioni', 'Interactive sky: drag to look around, tap an object for details', 'Ciel interactif : glissez pour regarder autour, touchez un objet pour les détails', 'Cielo interactivo: arrastra para mirar alrededor, toca un objeto para ver detalles', 'Interaktiver Himmel: Ziehen zum Umsehen, auf ein Objekt tippen für Details'));
  const video = h('video', { class: 'ar-video', playsinline: true, muted: true, autoplay: true }) as HTMLVideoElement;
  app.append(video, renderer.domElement);
  const overlay = h('div', { class: 'overlay' });
  const ui = h('div', { class: 'ui' });
  const fade = h('div', { class: 'fade' });
  const night = h('div', { class: 'night-filter' });
  const flash = h('div', { class: 'warp-flash' });
  // tunnel di curvatura: vignetta azzurra che si stringe con la velocità
  const tunnel = h('div', { class: 'warp-tunnel' });
  app.append(overlay, tunnel, ui, flash, fade, night);
  // Vastity è pensata in orizzontale: invito a ruotare il telefono (si può continuare in verticale)
  const rotate = h('div', { class: 'rotate-hint', role: 'dialog' },
    h('span', { class: 'ico', html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/></svg>' }),
    h('b', {}, tx('Ruota il telefono', 'Rotate your phone', 'Tournez votre téléphone', 'Gira el teléfono', 'Dreh dein Handy')),
    h('p', {}, tx('Vastity dà il meglio in orizzontale.', 'Vastity looks its best in landscape.', 'Vastity est plus belle à l\'horizontale.', 'Vastity se ve mejor en horizontal.', 'Vastity sieht im Querformat am besten aus.')),
    h('button', { class: 'btn', onclick: () => { document.body.classList.add('portrait-ok'); try { sessionStorage.setItem('vastity.portrait', '1'); } catch { /* */ } } }, tx('Continua in verticale', 'Continue in portrait', 'Continuer en vertical', 'Seguir en vertical', 'Im Hochformat weiter')));
  try { if (sessionStorage.getItem('vastity.portrait')) document.body.classList.add('portrait-ok'); } catch { /* */ }
  app.append(rotate);
  const lockLandscape = () => { (screen.orientation as any)?.lock?.('landscape').catch(() => {}); };
  document.addEventListener('fullscreenchange', () => { if (document.fullscreenElement) lockLandscape(); });
  initSheet(ui);
  initToasts(ui);
  initFx(ui);
  trackPointer();

  const bg = new Background();
  // versione gratuita a qualità ridotta: niente polveri e cielo profondo in più
  if (!fullAtLaunch) bg.lite = true;
  const sky = new SkyView(bg, overlay);
  const ship = new ShipView(bg, overlay);
  sky.attach();
  ship.placeNear({ kind: 'body', id: 'earth' });
  ship.target = null; ship.arrived = null;

  // ------------------------------------------------------------------ API pannelli
  let arStream: MediaStream | null = null;
  const api: AppApi = {
    frame: () => sky.frame,
    centerSky: (r) => { if (state.mode !== 'sky') setMode('sky'); sky.centerOn(r); },
    selectSky: (r) => sky.select(r),
    flyTo: (r) => flyTo(r),
    teleport: (r) => requireRef(r, () => { if (state.mode !== 'ship') setMode('ship'); ship.placeNear(r); }),
    setPlace: (id) => sky.setPlace(id),
    setMode: (m, instant) => setMode(m, instant),
    shareImage: (r) => shareImage(r),
    tutorial: () => { closeSheet(); setTimeout(() => startTutorial(ui), 350); },
    opening: () => { closeSheet(); setTimeout(() => playOpening(), 350); },
    ar: () => sky.ar,
    gl: () => renderer.getContext() as WebGL2RenderingContext,
    landSky: () => sky.landIn(),
    compassReady: () => state.gyro && sky.compassAbsolute,
    alignCompass: (r) => sky.alignOn(r),
    setAR: async (on) => {
      if (on) {
        try {
          arStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
          video.srcObject = arStream;
          await video.play().catch(() => {});
          sky.ar = true;
          sky.arVideo = video;
          renderer.setClearColor(0x000000, 0);
          document.body.classList.add('ar');
          if (!state.gyro) await sky.setGyro(true);
          if (state.mode !== 'sky') setMode('sky');
          return true;
        } catch { return false; }
      }
      arStream?.getTracks().forEach((t) => t.stop());
      arStream = null;
      sky.ar = false;
      renderer.setClearColor(0x000000, 1);
      document.body.classList.remove('ar');
      return true;
    },
  };
  initPanels(api);
  // bussola imprecisa (interferenze, magneti, custodie): si chiede la calibrazione a 8, al massimo ogni 5 minuti
  let poorT = 0;
  bus.on('compass-poor', () => {
    if (Date.now() - poorT < 300e3) return;
    poorT = Date.now();
    toast(tx('Bussola imprecisa: muovi il telefono disegnando un 8 nell\'aria, lontano da magneti e metalli', 'Compass inaccurate: wave your phone in a figure 8, away from magnets and metal', 'Boussole imprécise : dessinez un 8 en l\'air avec le téléphone, loin des aimants et du métal', 'Brújula imprecisa: mueve el teléfono dibujando un 8, lejos de imanes y metales', 'Kompass ungenau: Beweg das Handy in einer Acht, fern von Magneten und Metall'), 5000);
  });

  // ------------------------------------------------------------------ HUD
  const placeLbl = h('button', { class: 'place-lbl', onclick: () => openWorlds() });
  const brand = h('div', { class: 'brand' }, h('span', { class: 'brand-n' }, 'Vastity'), placeLbl);
  const searchBtn = iconButton('search', tx('Cerca', 'Search', 'Chercher', 'Buscar', 'Suchen'), () => (state.mode === 'ship' ? openSearch((r) => { ship.goTo(r); toast(routeTo(r)); }) : openSearch()), 'ibtn lens');
  const gyroBtn = iconButton('compass', tx('Punta il telefono', 'Point your phone', 'Pointez votre téléphone', 'Apunta el teléfono', 'Handy ausrichten'), async () => {
    const ok = await sky.setGyro(!state.gyro);
    if (!ok) { feel.error(); gyroFail(sky.gyroError); }
  }, 'ibtn gyro-btn');
  const gyroFail = (why: string) => toast(why === 'denied'
    ? tx('Accesso ai sensori negato. Su iPhone: chiudi e riapri Vastity e tocca «Consenti»; in Safari: Impostazioni › App › Safari › Avanzate › Movimento e orientamento.', 'Sensor access denied. On iPhone: close and reopen Vastity and tap “Allow”; in Safari: Settings › Apps › Safari › Advanced › Motion & Orientation Access.', 'Accès aux capteurs refusé. Sur iPhone : fermez et rouvrez Vastity puis touchez « Autoriser » ; dans Safari : Réglages › Apps › Safari › Avancé › Mouvement et orientation.', 'Acceso a los sensores denegado. En iPhone: cierra y vuelve a abrir Vastity y toca «Permitir»; en Safari: Ajustes › Apps › Safari › Avanzado › Acceso a movimiento y orientación.', 'Sensorzugriff verweigert. Auf dem iPhone: Vastity schließen, neu öffnen und „Erlauben“ tippen; in Safari: Einstellungen › Apps › Safari › Erweitert › Zugriff auf Bewegung & Ausrichtung.')
    : why === 'blocked'
      ? tx('In questa anteprima i sensori sono bloccati: apri Vastity a schermo intero o nell\'app.', 'Sensors are blocked in this embedded preview: open Vastity full screen or in the app.', 'Les capteurs sont bloqués dans cet aperçu : ouvrez Vastity en plein écran ou dans l\'app.', 'Los sensores están bloqueados en esta vista incrustada: abre Vastity a pantalla completa o en la app.', 'Die Sensoren sind in dieser eingebetteten Vorschau blockiert: Öffne Vastity im Vollbild oder in der App.')
      : tx('Questo dispositivo non invia dati di bussola e giroscopio.', 'This device is not sending compass and gyroscope data.', 'Cet appareil n\'envoie pas de données de boussole et gyroscope.', 'Este dispositivo no envía datos de brújula ni giroscopio.', 'Dieses Gerät liefert keine Kompass- und Gyroskopdaten.'), 6000);
  bus.on('gyroFail', (w) => { feel.error(); gyroFail(String(w)); });
  const top = h('div', { class: 'top' }, brand, h('div', { class: 'top-r' }, searchBtn, iconButton('journal', tx('Diario', 'Log', 'Journal', 'Diario', 'Tagebuch'), () => openJournal(), 'ibtn journal-btn'), gyroBtn, iconButton('settings', tx('Impostazioni', 'Settings', 'Réglages', 'Ajustes', 'Einstellungen'), () => openSettings())));

  // controlli del tempo: ora (tocco = presente, pressione lunga = macchina del tempo), indietro, pausa, avanti
  const timePill = h('button', { class: 'time-pill', 'aria-label': tx('Torna al presente · tieni premuto per la macchina del tempo', 'Back to now · press and hold for the time machine', 'Revenir au présent · maintenez pour la machine à remonter le temps', 'Volver al presente · mantén pulsado para la máquina del tiempo', 'Zurück zu jetzt · gedrückt halten für die Zeitmaschine') }, h('span', { class: 'tp-dot' }), h('span', { class: 'tp-d' }), h('span', { class: 'tp-t' }), h('span', { class: 'tp-s' }));
  const TIME_STEPS = [60, 600, 3600, 21600, 86400];
  let timeLevel = 0;
  let resumeRate = 1;
  const stepTime = (dir: 1 | -1) => {
    feel.timeStep(dir);
    const same = !state.live && Math.sign(state.timeRate) === dir && Math.abs(state.timeRate) > 1;
    timeLevel = same ? Math.min(TIME_STEPS.length, timeLevel + 1) : 1;
    state.live = false;
    state.timeRate = dir * TIME_STEPS[timeLevel - 1];
    updateHud();
  };
  const togglePause = () => {
    feel.timeStep(0);
    if (!state.live && state.timeRate === 0) { state.timeRate = resumeRate || 1; }
    else { resumeRate = state.live ? 1 : state.timeRate; state.live = false; state.timeRate = 0; }
    updateHud();
  };
  const tBack = iconButton('rewind', tx('Indietro nel tempo', 'Back in time', 'Reculer dans le temps', 'Atrás en el tiempo', 'Zurück in der Zeit'), () => stepTime(-1), 'tbtn');
  const tPause = iconButton('pause', tx('Pausa', 'Pause', 'Pause', 'Pausa', 'Pause'), () => togglePause(), 'tbtn');
  const tFwd = iconButton('ffwd', tx('Avanti nel tempo', 'Forward in time', 'Avancer dans le temps', 'Adelante en el tiempo', 'Vorwärts in der Zeit'), () => stepTime(1), 'tbtn');
  const timeCtl = h('div', { class: 'time-ctl' }, h('div', { class: 'time-btns' }, tBack, tPause, tFwd), timePill);
  const dockSky = h('nav', { class: 'dock' },
    iconButton('tonight', tx('Stasera', 'Tonight', 'Ce soir', 'Noche', 'Nacht'), () => openTonight(), 'dbtn'),
    iconButton('missions', tx('Missioni', 'Missions', 'Missions', 'Misiones', 'Missionen'), () => openMissions(), 'dbtn'),
    iconButton('ship', tx('Navicella', 'Spaceship', 'Vaisseau', 'Nave', 'Schiff'), () => setMode('ship'), 'dbtn accent'),
    iconButton('worlds', tx('Mondi', 'Worlds', 'Mondes', 'Mundos', 'Welten'), () => openWorlds(), 'dbtn'),
    iconButton('bell', tx('Avvisi', 'Alerts', 'Alertes', 'Avisos', 'Hinweise'), () => openAlerts(), 'dbtn'),
  );
  // «Atterra» cambia con il contesto: atterra vicino a un mondo, «Avvicinati» al bersaglio lontano, «Terra» per tornare
  const landBtn = iconButton('worlds', tx('Atterra', 'Land', 'Atterrir', 'Aterrizar', 'Landen'), () => landHere(), 'dbtn');
  let landMode: 'land' | 'approach' | 'sky' = 'land';
  const setLandMode = (m: typeof landMode) => {
    if (m === landMode) return;
    landMode = m;
    // lontano da tutto «Atterra» resta al suo posto ma attenuato: per tornare al cielo c'è sempre «Terra»
    landBtn.classList.toggle('dim', m === 'sky');
    const lbl = m === 'approach' ? tx('Avvicinati', 'Approach', 'Approcher', 'Acercarse', 'Annähern') : tx('Atterra', 'Land', 'Atterrir', 'Aterrizar', 'Landen');
    landBtn.setAttribute('aria-label', lbl); landBtn.title = lbl;
    (landBtn.querySelector('.ibtn-label') as HTMLElement).textContent = lbl;
  };
  const dockShip = h('nav', { class: 'dock ship' },
    iconButton('search', tx('Vai a', 'Go to', 'Aller à', 'Ir a', 'Gehe zu'), () => openSearch((r) => { ship.goTo(r); toast(routeTo(r)); }), 'dbtn accent'),
    iconButton('place', tx('Posiziona', 'Place', 'Placer', 'Lugar', 'Ort'), () => openPlacePanel(), 'dbtn'),
    iconButton('stop', tx('Ferma', 'Stop', 'Stop', 'Parar', 'Stopp'), () => { if (ship.brakeOrAlign()) toast(tx('Allineata al bersaglio', 'Aligned to target', 'Aligné sur la cible', 'Alineado con el objetivo', 'Am Ziel ausgerichtet'), 1600); }, 'dbtn stop-btn'),
    landBtn,
    iconButton('earth', tx('Terra', 'Earth', 'Terre', 'Tierra', 'Erde'), () => backToSky(), 'dbtn earth-btn'),
  );
  const bottom = h('div', { class: 'bottom' }, dockSky, dockShip);
  liquidDock(dockSky);
  liquidDock(dockShip);
  // il dock è HTML anche su iPhone: vetro che reagisce allo sfondo come il resto dell'interfaccia,
  // sempre sotto tutorial e pannelli (una vista nativa starebbe sopra a tutto)

  // il pulsante del pannello aperto appare "attivo"; nessuno è evidenziato di default
  const dockIds: [HTMLElement, string][] = [
    [dockSky.children[0] as HTMLElement, 'tonight'], [dockSky.children[1] as HTMLElement, 'missions'],
    [dockSky.children[3] as HTMLElement, 'worlds'], [dockSky.children[4] as HTMLElement, 'alerts'],
    [dockShip.children[0] as HTMLElement, 'search'], [dockShip.children[1] as HTMLElement, 'place'],
  ];
  bus.on('sheet', (id: string | null) => { for (const [el, s] of dockIds) el.classList.toggle('on', id === s); });

  // nascondi/mostra l'interfaccia (in entrambe le modalità)
  const hideBtn = iconButton('eyeOff', tx('Nascondi interfaccia', 'Hide interface', 'Masquer l\'interface', 'Ocultar interfaz', 'Oberfläche ausblenden'), () => {
    const hidden = document.body.classList.toggle('ui-hidden');
    hideBtn.replaceChildren(icon(hidden ? 'eye' : 'eyeOff'));
    hideBtn.setAttribute('aria-label', hidden ? tx('Mostra interfaccia', 'Show interface', 'Afficher l\'interface', 'Mostrar interfaz', 'Oberfläche einblenden') : tx('Nascondi interfaccia', 'Hide interface', 'Masquer l\'interface', 'Ocultar interfaz', 'Oberfläche ausblenden'));
    if (hidden) closeSheet();
  }, 'ibtn hide-ui');

  const reticle = h('div', { class: 'reticle' }, h('div', { class: 'ret-ring' }), h('div', { class: 'ret-name' }));
  const missionChip = h('button', { class: 'mission-chip', onclick: () => openMissions() });
  // slider dello zoom (in basso a destra nel cielo, in basso a sinistra in navicella)
  const zoomRange = h('input', { type: 'range', min: '0', max: '1', step: '0.001', value: '0', class: 'zoom-range', 'aria-label': tx('Zoom', 'Zoom', 'Zoom', 'Zoom', 'Zoom') }) as HTMLInputElement;
  const zoomLbl = h('span', { class: 'zoom-lbl' }, '×1');
  const zView = () => (state.mode === 'sky' ? sky : ship);
  let zoomDrag = false;
  zoomRange.addEventListener('pointerdown', () => { zoomDrag = true; });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) zoomRange.addEventListener(ev, () => { zoomDrag = false; });
  zoomRange.addEventListener('input', () => { zView().zoom = +zoomRange.value; });
  // navicella: solo lo slider dello zoom (a sinistra), senza i tasti + e −
  const zoomCtl = h('div', { class: 'zoom-ctl zoom-only' }, zoomLbl, h('div', { class: 'zoom-track' }, zoomRange));
  // cielo: a destra lo slider della magnitudine limite (quanto deboli sono le stelle mostrate); lo zoom è col pizzico
  const MAG_MIN = 1, MAG_MAX = 9;
  const magRange = h('input', { type: 'range', min: String(MAG_MIN), max: String(MAG_MAX), step: '0.1', value: '6.5', class: 'zoom-range', 'aria-label': tx('Magnitudine limite', 'Limiting magnitude', 'Magnitude limite', 'Magnitud límite', 'Grenzgröße') }) as HTMLInputElement;
  const magLbl = h('button', { class: 'zoom-lbl mag-lbl', title: tx('Tocca due volte per tornare al cielo del luogo', 'Double-tap to return to your location\'s sky', 'Touchez deux fois pour revenir au ciel du lieu', 'Toca dos veces para volver al cielo del lugar', 'Doppeltippen für den Himmel deines Standorts') });
  let magDrag = false;
  magRange.addEventListener('pointerdown', () => { magDrag = true; });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) magRange.addEventListener(ev, () => { magDrag = false; saveSettings(); });
  magRange.addEventListener('input', () => { state.settings.magLimit = Math.round(+magRange.value * 10) / 10; syncMag(); });
  magRange.addEventListener('change', () => saveSettings());
  magLbl.addEventListener('dblclick', () => { delete state.settings.magLimit; saveSettings(); syncMag(); toast(tx('Stelle come nel cielo del luogo', 'Stars as in your location\'s sky', 'Étoiles comme dans le ciel du lieu', 'Estrellas como en el cielo del lugar', 'Sterne wie am Himmel deines Standorts')); });
  const magCtl = h('div', { class: 'zoom-ctl mag-ctl' }, magLbl, h('div', { class: 'zoom-track' }, magRange));
  function syncMag() {
    const m = sky.baseMagLimit();
    if (!magDrag) magRange.value = String(m);
    const t = `${num(m, 1, 1)} mag`;
    if (magLbl.textContent !== t) magLbl.textContent = t;
  }
  const zoomPill = zoomCtl;

  // telemetria della navicella
  const tSpeed = h('div', { class: 'tm-speed' });
  const tSub = h('div', { class: 'tm-sub' });
  const tTarget = h('div', { class: 'tm-target' });
  const telemetry = h('div', { class: 'telemetry' }, tSpeed, tTarget, tSub);
  const throttle = h('input', { type: 'range', min: '0', max: '1', step: '0.001', value: '0', class: 'throttle', 'aria-label': tx('Manetta', 'Throttle', 'Manette des gaz', 'Acelerador', 'Schub') }) as HTMLInputElement;
  const throttleMarks = h('div', { class: 'throttle-marks' }, h('span', { style: { bottom: '100%' } }, '10¹² c'), h('span', { style: { bottom: '55%' } }, '1 c'), h('span', { style: { bottom: '35%' } }, `${num(0.1, 1, 1)} c`), h('span', { style: { bottom: '2%' } }, '0'));
  const throttleWrap = h('div', { class: 'throttle-wrap' }, throttleMarks, throttle);
  let throttleActive = false;
  throttle.addEventListener('pointerdown', () => { throttleActive = true; });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) throttle.addEventListener(ev, () => { throttleActive = false; });
  // manetta a scatti: 0,1 c e 1 c «tengono» il dito (±1,5 %) con un colpo aptico quando si attraversano
  const DETENTS = [0.02, 0.35, 0.55];
  let lastZone = -1;
  throttle.addEventListener('input', () => {
    let v = +throttle.value;
    for (const d of DETENTS) if (Math.abs(v - d) < 0.015) { v = d; throttle.value = String(d); }
    const zone = DETENTS.filter((d) => v >= d).length;
    if (lastZone >= 0 && zone !== lastZone) haptic('medium');
    lastZone = zone;
    ship.setThrottle(v);
  });

  const zoomBadge = h('div', { class: 'zoom-badge', 'aria-hidden': 'true' });
  // l'obiettivo attuale resta in alto al centro; compare con una dissolvenza dopo il primo tutorial
  ui.append(top, reticle, missionChip, zoomPill, magCtl, zoomBadge, telemetry, throttleWrap, bottom, timeCtl, hideBtn);

  // ------------------------------------------------------------------ modalità
  function setMode(m: 'sky' | 'ship', instant = false) {
    if (state.mode === m) return;
    quietZoomUntil = performance.now() + 2600;
    const go = () => {
      if (m === 'ship') {
        // decollo: dalla tua posizione, guardando nella stessa direzione
        if (sky.place.id === 'earth' && sky.frame.observerHelioAU) {
          const up = sky.frame.rows[1] as V3;
          const surface = v3.scale(sky.frame.observerHelioAU, AU_IN_KM);
          // guarda verso l'orizzonte nella direzione in cui stavi guardando, poi decolla
          let dir = sky.viewDirEqj();
          dir = v3.norm(v3.sub(dir, v3.scale(up, v3.dot(dir, up) - 0.12)));
          ship.launchFrom(surface, dir, up);
          if (!prologue) feel.launch();
        } else if (sky.place.exo) {
          const i = sky.place.exo.hip ? findHip(sky.place.exo.hip) : -1;
          const r = i >= 0 ? { ref: { kind: 'star', index: i } as ObjRef } : search(sky.place.exo.starName)[0];
          if (r) ship.placeNear(r.ref);
        } else if (sky.place.body) {
          ship.placeNear({ kind: 'body', id: sky.place.world ?? sky.place.id });
        }
        if (state.gyro) sky.setGyro(false);
        if (sky.ar) api.setAR(false);
        sky.detach(); ship.attach();
      } else {
        ship.detach(); sky.attach();
        ship.stop();
      }
      state.mode = m;
      document.body.dataset.mode = m;
      feel.setMode(m);
      closeSheet();
      updateHud();
      bus.emit('mode', m);
    };
    if (instant) return go();
    // transizione: la vista "si tuffa" (zoom + sfocatura) in un velo blu notte, poi riemerge nella nuova modalità
    feel.whoosh();
    document.body.classList.add('mode-out', m === 'ship' ? 'to-ship' : 'to-sky');
    fade.classList.add('on');
    setTimeout(() => {
      go();
      document.body.classList.remove('mode-out');
      document.body.classList.add('mode-in');
      setTimeout(() => fade.classList.remove('on'), 60);
      setTimeout(() => document.body.classList.remove('mode-in', 'to-ship', 'to-sky'), 700);
    }, 420);
  }

  /**
   * «Atterra»: vicino a un mondo del Sistema Solare si scende sulla sua superficie, nel punto esatto sotto
   * la navicella (coordinate vere); vicino a Proxima, TRAPPIST-1 o Kepler-186 sul loro pianeta; vicino alla
   * Terra si torna a casa. Lontano da tutto si torna al cielo da cui si era partiti.
   */
  /** «Terra»: dalla navicella si torna sempre alla vista classica, dal luogo da cui si era partiti. */
  function backToSky() {
    if (ship.isLanding) return;
    setMode('sky');
  }

  function landHere() {
    if (ship.isLanding) return;
    const site = ship.landingSite();
    if (!site) {
      // niente su cui atterrare: con un bersaglio lontano ci si avvicina, altrimenti si torna al cielo
      if (ship.target && !ship.autopilot) { const r = ship.target; ship.goTo(r); toast(routeTo(r)); }
      else toast(tx('Nessun mondo qui vicino su cui atterrare: «Terra» ti riporta a casa', 'No world nearby to land on: «Earth» takes you back home', 'Aucun monde proche où se poser : « Terre » vous ramène à la maison', 'Ningún mundo cerca para aterrizar: «Tierra» te devuelve a casa', 'Keine Welt in der Nähe zum Landen: „Erde“ bringt dich nach Hause'), 2600);
      return;
    }
    if (site.placeId === 'earth') { sky.setPlace('earth'); setMode('sky'); return; }
    const coords = site.lat != null && site.lon != null
      ? `${Math.abs(site.lat).toFixed(1)}° ${site.lat >= 0 ? 'N' : 'S'} · ${Math.abs(site.lon).toFixed(1)}° ${site.lon >= 0 ? 'E' : tx('O', 'W', 'O', 'O', 'W')}`
      : undefined;
    const arrive = () => {
      sky.setPlace(site.placeId, site.lat != null && site.lon != null ? { lat: site.lat, lon: site.lon!, sub: coords } : undefined);
      sky.landIn();
      setMode('sky');
      toast(`${tx('Atterrato su', 'Landed on', 'Posé sur', 'Aterrizado en', 'Gelandet auf')} ${site.name}${coords ? ` · ${coords}` : ''}`);
      if (site.placeId === 'moon') setTimeout(() => awardSecret('smallstep'), 1800);
    };
    feel.whoosh();
    if (site.body && !reducedMotion()) {
      toast(`${tx('Discesa verso', 'Descending to', 'Descente vers', 'Descendiendo a', 'Sinkflug auf')} ${site.name}…`);
      ship.landOn(site.body, arrive);
    } else arrive();
  }

  initTours({ root: ui, flyTo: (r) => flyTo(r), stopShip: () => ship.stop() });
  let prologue: Prologue | null = null;
  /** Apertura cinematografica (primo avvio o dalle impostazioni). */
  function playOpening(then?: () => void) {
    closeSheet();
    prologue = startPrologue({
      root: app, ship, sky,
      toShip: () => setMode('ship', true),
      toSky: () => { setMode('sky', true); },
      done: () => { state.settings.prologueDone = true; saveSettings(); prologue = null; then?.(); },
    });
  }

  function flyTo(r: ObjRef) { requireRef(r, () => flyToNow(r)); }
  function flyToNow(r: ObjRef) {
    if (state.mode === 'sky') {
      setMode('ship');
      setTimeout(() => { ship.goTo(r); toast(routeTo(r)); }, 700);
    } else {
      ship.goTo(r);
      toast(routeTo(r));
    }
  }

  function openPlacePanel() {
    // mete nello spazio profondo: la funzione porta con sé l'oggetto, per il controllo dell'accesso
    const G = (ref: ObjRef) => Object.assign(() => ship.placeNear(ref), { ref });
    const presets: [string, string, () => void][] = [
      [tx('Orbita terrestre', 'Earth orbit', 'Orbite terrestre', 'Órbita terrestre', 'Erdumlaufbahn'), tx('Terra', 'Earth', 'Terre', 'Tierra', 'Erde'), () => ship.placeNear({ kind: 'body', id: 'earth' })],
      [tx('Luna', 'Moon', 'Lune', 'Luna', 'Mond'), `${num(384400)} km`, () => ship.placeNear({ kind: 'body', id: 'moon' })],
      [tx('Marte', 'Mars', 'Mars', 'Marte', 'Mars'), tx('Pianeta rosso', 'The red planet', 'La planète rouge', 'El planeta rojo', 'Der rote Planet'), () => ship.placeNear({ kind: 'body', id: 'mars' })],
      [tx('Giove', 'Jupiter', 'Jupiter', 'Júpiter', 'Jupiter'), tx('Gigante gassoso', 'Gas giant', 'Géante gazeuse', 'Gigante gaseoso', 'Gasriese'), () => ship.placeNear({ kind: 'body', id: 'jupiter' })],
      [tx('Saturno', 'Saturn', 'Saturne', 'Saturno', 'Saturn'), tx('Anelli', 'Rings', 'Anneaux', 'Anillos', 'Ringe'), () => ship.placeNear({ kind: 'body', id: 'saturn' })],
      [tx('Plutone', 'Pluto', 'Pluton', 'Plutón', 'Pluto'), tx('Fascia di Kuiper', 'Kuiper belt', 'Ceinture de Kuiper', 'Cinturón de Kuiper', 'Kuipergürtel'), () => ship.placeNear({ kind: 'body', id: 'pluto' })],
      [tx('Vicino al Sole', 'Near the Sun', 'Près du Soleil', 'Cerca del Sol', 'Nahe der Sonne'), tx('La nostra stella', 'Our star', 'Notre étoile', 'Nuestra estrella', 'Unser Stern'), () => ship.placeNear({ kind: 'body', id: 'sun' })],
      [tx('Proxima Centauri', 'Proxima Centauri', 'Proxima du Centaure', 'Próxima Centauri', 'Proxima Centauri'), `${num(4.2, 1, 1)} ${LYS}`, () => byHip('70890')],
      [tx('Sirio', 'Sirius', 'Sirius', 'Sirio', 'Sirius'), `${num(8.6, 1, 1)} ${LYS}`, () => byHip('32349')],
      [tx('Betelgeuse', 'Betelgeuse', 'Bételgeuse', 'Betelgeuse', 'Beteigeuze'), tx('Supergigante rossa', 'Red supergiant', 'Supergéante rouge', 'Supergigante roja', 'Roter Überriese'), () => byHip('27989')],
      [tx('Pleiadi', 'Pleiades', 'Pléiades', 'Pléyades', 'Plejaden'), `444 ${LYS}`, () => ship.placeNear({ kind: 'messier', id: 'M45' })],
      [tx('Nebulosa di Orione', 'Orion Nebula', 'Nébuleuse d\'Orion', 'Nebulosa de Orión', 'Orionnebel'), `${num(1344)} ${LYS}`, () => ship.placeNear({ kind: 'messier', id: 'M42' })],
      [tx('Via Lattea', 'Milky Way', 'Voie lactée', 'Vía Láctea', 'Milchstraße'), tx('Vista dall\'esterno', 'Seen from outside', 'Vue de l\'extérieur', 'Vista desde fuera', 'Von außen gesehen'), G({ kind: 'deep', id: 'milkyway' })],
      ['Sagittarius A*', tx('Buco nero al centro galattico', 'Black hole at the galactic centre', 'Trou noir au centre galactique', 'Agujero negro del centro galáctico', 'Schwarzes Loch im galaktischen Zentrum'), G({ kind: 'deep', id: 'sgra' })],
      ['Omega Centauri', tx('Ammasso globulare', 'Globular cluster', 'Amas globulaire', 'Cúmulo globular', 'Kugelsternhaufen'), G({ kind: 'deep', id: 'omegacen' })],
      [tx('Pulsar del Granchio', 'Crab Pulsar', 'Pulsar du Crabe', 'Púlsar del Cangrejo', 'Krebspulsar'), tx('Stella di neutroni', 'Neutron star', 'Étoile à neutrons', 'Estrella de neutrones', 'Neutronenstern'), G({ kind: 'deep', id: 'crabpsr' })],
      [tx('Andromeda', 'Andromeda', 'Andromède', 'Andrómeda', 'Andromeda'), tx(`${num(2.5, 1, 1)} milioni di anni luce`, `${num(2.5, 1, 1)} million light years`, `${num(2.5, 1, 1)} millions d'années-lumière`, `${num(2.5, 1, 1)} millones de años luz`, `${num(2.5, 1, 1)} Millionen Lichtjahre`), G({ kind: 'deep', id: 'm31g' })],
      [tx('Galassia Sombrero', 'Sombrero Galaxy', 'Galaxie du Sombrero', 'Galaxia del Sombrero', 'Sombrerogalaxie'), tx('31 milioni di anni luce', '31 million light years', '31 millions d\'années-lumière', '31 millones de años luz', '31 Millionen Lichtjahre'), G({ kind: 'deep', id: 'm104g' })],
      ['M87*', tx('Il primo buco nero fotografato', 'The first black hole imaged', 'Le premier trou noir photographié', 'El primer agujero negro fotografiado', 'Das erste abgebildete Schwarze Loch'), G({ kind: 'deep', id: 'm87bh' })],
      ['TON 618', tx('Quasar a 10 miliardi di anni luce', 'Quasar 10 billion light years away', 'Quasar à 10 milliards d\'années-lumière', 'Cuásar a 10 000 millones de años luz', 'Quasar in 10 Milliarden Lichtjahren'), G({ kind: 'deep', id: 'ton618' })],
    ];
    const grid = h('div', { class: 'worlds' }, ...presets.map(([n, s, f]) => h('button', { class: 'world', onclick: () => requireRef((f as { ref?: ObjRef }).ref, () => { closeSheet(); fade.classList.add('on'); setTimeout(() => { f(); fade.classList.remove('on'); }, 300); }) }, h('div', { class: 'world-n' }, n), h('div', { class: 'world-s' }, s))));
    const toursBtn = h('button', { class: 'btn block tours-btn', onclick: () => openTours() }, tx('Tour guidati', 'Guided tours', 'Visites guidées', 'Visitas guiadas', 'Geführte Touren'), ' ›');
    openSheet('place', tx('Posiziona la navicella', 'Place the spaceship', 'Placer le vaisseau', 'Coloca la nave', 'Raumschiff platzieren'), h('div', {}, toursBtn, h('p', { class: 'muted' }, tx('Teletrasportati ovunque, poi pilota liberamente: trascina per girare, usa la manetta a destra per accelerare (fino a e oltre la velocità della luce).', 'Teleport anywhere, then fly freely: drag to turn and use the throttle on the right to accelerate (up to and beyond the speed of light).', 'Téléportez-vous n\'importe où, puis pilotez librement : glissez pour tourner, utilisez la manette à droite pour accélérer (jusqu\'à la vitesse de la lumière et au-delà).', 'Teletranspórtate a cualquier lugar y luego vuela libremente: arrastra para girar y usa el acelerador de la derecha para acelerar (hasta la velocidad de la luz y más allá).', 'Teleportiere dich irgendwohin und flieg dann frei: Ziehen zum Drehen, mit dem Schubregler rechts beschleunigen (bis zur Lichtgeschwindigkeit und darüber hinaus).')), grid), { wide: true });
  }
  function byHip(hip: string) {
    const i = findHip(hip);
    if (i >= 0) ship.placeNear({ kind: 'star', index: i });
    return i >= 0;
  }

  // ------------------------------------------------------------------ input
  attachPointer(renderer.domElement, () => (state.mode === 'sky' ? sky.handlers() : ship.handlers()), {
    overlay,
    // pinch riconosciuto: un piccolo "tic" e il badge dello zoom compare subito
    onPinchStart: () => { feel.tick(); quietZoomUntil = 0; if (!zoomBadge.textContent) return; zoomBadge.classList.add('on'); clearTimeout(zoomBadgeT); zoomBadgeT = window.setTimeout(() => zoomBadge.classList.remove('on'), 1400); },
  });
  bus.on('select', (r: ObjRef | null) => {
    bg.highlightConstellation(r?.kind === 'constellation' ? r.id : null);
    if (r && state.mode === 'sky') { rippleAtLastTap(); feel.select(); showInfo(r); }
  });
  // costellazioni che si disegnano quando le riattivi
  let consOn = state.settings.constellations;
  bus.on('settings', () => { if (state.settings.constellations && !consOn) bg.drawConstellations(); consOn = state.settings.constellations; });
  // toccare il cielo vuoto chiude il pannello aperto; deselezionare chiude la scheda dell'oggetto
  bus.on('tap-empty', () => { if (sheetOpen()) closeSheet(); });
  bus.on('select', (r: ObjRef | null) => { if (!r && sheetOpen('info')) closeSheet(); });
  bus.on('ship-deselect', () => { if (sheetOpen('info')) closeSheet(); });
  bus.on('ship-select', (r: ObjRef) => { ship.target = r; rippleAtLastTap(); feel.select(); showInfo(r); });
  bus.on('badge', (b: Badge) => badgeUnlocked(b, !!b.secret));
  // icone della barra: ognuna ha la sua piccola animazione al tocco
  document.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest('.dbtn, .tbtn, .ibtn') as HTMLElement | null; if (b) animateIcon(b); }, { capture: true });
  // stelle cadenti nelle notti limpide: toccane una per esprimere un desiderio
  startShootingStars(
    () => state.mode === 'sky' && sky.dayFactor() < 0.15 && !sheetOpen(),
    () => { if (!awardSecret('wish')) toast(tx('Desiderio espresso ✨', 'Wish made ✨', 'Vœu exaucé ✨', 'Deseo pedido ✨', 'Wunsch gemacht ✨')); });
  bus.on('flash', () => { if (reducedMotion()) return; flash.classList.remove('on'); void flash.offsetWidth; flash.classList.add('on'); });
  // suoni e vibrazioni: l'audio si sblocca al primo tocco; un "tic" discreto sui pulsanti
  window.addEventListener('pointerdown', () => feel.unlock(), { once: true, capture: true });
  document.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('button')) feel.tick(); }, { capture: true });
  // prestazioni: si parte sempre al massimo e non si riduce nulla da soli. Se l'app rallenta o scatta, si chiede
  // all'utente se vuole alleggerire la grafica; la risposta vale 48 ore e in quel periodo non si chiede più.
  let lagAsked = false;
  const askLag = () => {
    if (lagAsked || quality.adaptive || lagChoice() || !quality.auto) return;
    // durante filmato, benvenuto, tutorial o un pannello aperto si rimanda (e si torna a misurare dopo)
    if (prologue || !state.settings.welcomeDone || sheetOpen() || document.querySelector('.tutorial, .welcome')) { adaptive.hold(10); return; }
    lagAsked = true;
    const reduce = () => {
      rememberLagChoice('reduce');
      quality.adaptive = true;
      bg.lite = true;
      adaptive.setSaver(power.saver);
      closeSheet();
      toast(tx('Grafica alleggerita per 48 ore (Impostazioni → Grafica per cambiarla)', 'Lighter graphics for 48 hours (Settings → Graphics to change it)', 'Graphismes allégés pendant 48 heures (Réglages → Graphismes pour changer)', 'Gráficos más ligeros durante 48 horas (Ajustes → Gráficos para cambiarlo)', 'Leichtere Grafik für 48 Stunden (Einstellungen → Grafik zum Ändern)'));
    };
    const keep = () => { rememberLagChoice('keep'); closeSheet(); };
    openSheet('lag', tx('Qualche rallentamento?', 'Some lag?', 'Quelques ralentissements ?', '¿Va un poco lento?', 'Etwas ruckelig?'), h('div', {},
      h('p', { class: 'muted' }, tx(
        'Vastity usa il massimo dettaglio e su questo dispositivo sembra faticare un po\'. Vuoi alleggerire la grafica per renderla più fluida? Ricorderò la tua scelta per 48 ore.',
        'Vastity runs at maximum detail and this device seems to be struggling a little. Would you like lighter graphics to make it smoother? I will remember your choice for 48 hours.',
        'Vastity tourne au maximum de détails et cet appareil semble un peu peiner. Voulez-vous des graphismes allégés pour plus de fluidité ? Je retiendrai votre choix pendant 48 heures.',
        'Vastity usa el máximo detalle y este dispositivo parece ir algo justo. ¿Quieres gráficos más ligeros para que vaya más fluido? Recordaré tu elección durante 48 horas.',
        'Vastity läuft mit maximalen Details, und dieses Gerät scheint etwas zu kämpfen. Möchtest du eine leichtere Grafik für mehr Flüssigkeit? Ich merke mir deine Wahl 48 Stunden lang.')),
      h('div', { class: 'actions' },
        h('button', { class: 'btn primary', onclick: reduce }, tx('Riduci la qualità', 'Reduce quality', 'Réduire la qualité', 'Reducir la calidad', 'Qualität reduzieren')),
        h('button', { class: 'btn', onclick: keep }, tx('Mantieni il massimo', 'Keep maximum', 'Garder le maximum', 'Mantener el máximo', 'Maximum behalten')))));
  };
  adaptive.onStruggle = askLag;
  bus.on('arrived', (r: ObjRef) => {
    feel.arrive();
    toastLow(`${tx('Arrivato', 'Arrived', 'Arrivé', 'Has llegado', 'Angekommen')}: ${refName(r)}`);
    { const e = ship.bodyPosKm('earth'); logVisit(r, formatDistanceKm(Math.hypot(ship.pos[0] - e[0], ship.pos[1] - e[1], ship.pos[2] - e[2]))); }
    if (r.kind === 'star') flag('star');
    if (r.kind === 'messier' && r.id === 'M31') flag('andromeda');
    if (r.kind === 'deep' && deepById(r.id)?.type === 'quasar') awardSecret('ancient');
  });
  bus.on('settings', () => { document.body.classList.toggle('night', state.settings.nightMode); });
  bus.on('place', () => updateHud());
  bus.on('location', () => { sky.setPlace(state.placeId); updateHud(); refreshAlerts(); });
  bus.on('gyro', () => gyroBtn.classList.toggle('on', state.gyro));
  bus.on('time-ui', () => updateHud());
  document.body.classList.toggle('night', state.settings.nightMode);
  document.body.dataset.mode = 'sky';

  // ora: tocco = presente; pressione lunga = macchina del tempo; trascinamento = scorrimento rapido
  {
    let x0 = 0, dragging = false, moved = false, prevRate = 1, prevLive = true, longT = 0, longDone = false;
    timePill.addEventListener('pointerdown', (e) => {
      x0 = e.clientX; dragging = true; moved = false; longDone = false; prevRate = state.timeRate; prevLive = state.live;
      timePill.setPointerCapture(e.pointerId);
      clearTimeout(longT);
      longT = window.setTimeout(() => { if (!moved && dragging) { longDone = true; timePill.classList.remove('press'); openTime(); } }, 520);
      timePill.classList.add('press');
    });
    timePill.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - x0;
      if (Math.abs(dx) > 8) moved = true;
      if (!moved) return;
      clearTimeout(longT);
      timePill.classList.remove('press');
      state.live = false;
      state.timeRate = Math.sign(dx) * Math.min(3e6, Math.pow(10, Math.abs(dx) / 32));
      timePill.classList.add('scrub');
    });
    const end = () => {
      clearTimeout(longT);
      timePill.classList.remove('press', 'scrub');
      if (!dragging) return;
      dragging = false;
      if (longDone) return;
      if (!moved) {
        setTime(Date.now(), true);
        timeLevel = 0;
        toast(tx('Di nuovo nel presente', 'Back to the present', 'Retour au présent', 'De vuelta al presente', 'Zurück in der Gegenwart'));
        updateHud();
        return;
      }
      state.timeRate = prevLive ? 0 : prevRate;
      updateHud();
    };
    timePill.addEventListener('pointerup', end);
    timePill.addEventListener('pointercancel', end);
    timePill.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  // auto-nascondi l'interfaccia per l'immersione totale
  let idleT = 0;
  const wake = () => { idleT = 0; document.body.classList.remove('idle'); };
  ['pointerdown', 'pointermove', 'keydown', 'wheel'].forEach((ev) => window.addEventListener(ev, wake, { passive: true }));

  // ------------------------------------------------------------------ HUD update
  function updateHud() {
    const d = simDate();
    const tt = timePill.querySelector('.tp-t')!, td = timePill.querySelector('.tp-d')!, ts = timePill.querySelector('.tp-s')!;
    const sameDay = new Date().toDateString() === d.toDateString();
    const dTxt = sameDay ? '' : d.toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', year: Math.abs(d.getFullYear() - new Date().getFullYear()) > 0 ? 'numeric' : undefined, ...tzOpt() }) + ' · ';
    const tTxt = d.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit', ...tzOpt() });
    const sTxt = state.live ? '' : state.timeRate === 0 ? ' · ' + tx('pausa', 'paused', 'pause', 'en pausa', 'pausiert') : state.timeRate === 1 ? '' : ` · ${rateLabel(state.timeRate)}`;
    if (td.textContent !== dTxt) td.textContent = dTxt;
    if (tt.textContent !== tTxt) tt.textContent = tTxt;
    if (ts.textContent !== sTxt) ts.textContent = sTxt;
    timePill.classList.toggle('live', state.live);
    const paused = !state.live && state.timeRate === 0;
    tPause.replaceChildren(icon(paused ? 'play' : 'pause'));
    tPause.setAttribute('aria-label', paused ? tx('Riprendi', 'Resume', 'Reprendre', 'Reanudar', 'Fortsetzen') : tx('Pausa', 'Pause', 'Pause', 'Pausa', 'Pause'));
    tPause.classList.toggle('on', paused);
    const fast = !state.live && Math.abs(state.timeRate) > 1;
    tFwd.classList.toggle('on', fast && state.timeRate > 0);
    tBack.classList.toggle('on', fast && state.timeRate < 0);
    tFwd.dataset.lv = fast && state.timeRate > 0 && timeLevel ? `×${timeLevel}` : '';
    tBack.dataset.lv = fast && state.timeRate < 0 && timeLevel ? `×${timeLevel}` : '';
    placeLbl.textContent = state.mode === 'ship' ? tx('Navicella', 'Spaceship', 'Vaisseau', 'Nave', 'Raumschiff') : sky.place.id === 'earth' ? state.location.name : `${tx('da', 'from', 'depuis', 'desde', 'von')} ${sky.place.name}`;

    const m = activeMissions()[0];
    missionChip.textContent = m && state.mode === 'sky' ? `◎ ${m.title}` : '';
    missionChip.style.display = m && state.mode === 'sky' ? '' : 'none';
    fitTimeCtl();
  }
  /**
   * Barra del tempo sempre su una riga, mai sopra il menu centrale: se accanto al menu non c'è spazio si toglie
   * prima lo stato («pausa», «×60»: lo dicono già il pulsante centrale e le frecce evidenziate), poi la data,
   * infine la barra si stringe un po'.
   */
  const fitCtx = document.createElement('canvas').getContext('2d');
  let fitOver = 0;
  function fitTimeCtl() {
    if (state.mode !== 'sky' || !fitCtx) return;
    const dock = dockSky.getBoundingClientRect();
    if (!dock.width) return;
    const box = timeCtl.getBoundingClientRect();
    const room = dock.left - 10 - box.left;
    fitCtx.font = getComputedStyle(timePill.querySelector('.tp-t')!).font;
    const tw = (sel: string) => fitCtx.measureText(timePill.querySelector(sel)!.textContent || '').width;
    const t = tw('.tp-t'), s1 = tw('.tp-s'), d1 = tw('.tp-d');
    const lv0 = +(timeCtl.dataset.fit || 0);
    // larghezza fissa della barra (tasti, pallino, margini) ricavata da quella reale meno il testo mostrato
    if (lv0 < 3) fitOver = box.width - t - (lv0 < 1 ? s1 : 0) - (lv0 < 2 ? d1 : 0);
    const base = fitOver + t;
    const lv = base + s1 + d1 <= room ? 0 : base + d1 <= room ? 1 : base <= room ? 2 : 3;
    if (lv !== lv0) timeCtl.dataset.fit = String(lv);
  }
  function rateLabel(r: number) {
    const a = Math.abs(r), s = r < 0 ? '−' : '';
    if (a < 60) return `${s}${Math.round(a)}×`;
    if (a < 3600) return `${s}${Math.round(a / 60)} min/s`;
    if (a < 86400) return `${s}${Math.round(a / 3600)} ${tx('ore', 'h', 'h', 'h', 'Std.')}/s`;
    return `${s}${Math.round(a / 86400)} ${tx('giorni', 'days', 'jours', 'días', 'Tage')}/s`;
  }

  function updateShipHud() {
    const t = ship.telemetry();
    feel.setWarp(Math.max(0, Math.min(1, (Math.log10(Math.max(1, t.speed)) - 3) / 7)));
    setLandMode(ship.landingSite() ? 'land' : ship.target && !ship.autopilot ? 'approach' : 'sky');
    // da ferma la telemetria si riduce al minimo (stato e bersaglio); si espande solo in movimento
    const moving = t.autopilot || t.speed > 0.5;
    telemetry.classList.toggle('min', !moving);
    tSpeed.textContent = formatSpeed(t.speed);
    if (!moving) {
      tTarget.textContent = t.target ? `◎ ${t.target}` : '';
      tSub.textContent = '';
    } else {
      const parts: string[] = [];
      if (t.beta > 0.4 && t.beta < 1) { const g = num(t.gamma, t.gamma < 10 ? 2 : 0), g1 = num(t.gamma, 1, 1); parts.push(`γ ${g} · ` + tx(`a bordo il tempo scorre ${g1}× più lento`, `time on board runs ${g1}× slower`, `à bord, le temps s'écoule ${g1}× plus lentement`, `el tiempo a bordo pasa ${g1}× más despacio`, `die Zeit an Bord vergeht ${g1}× langsamer`)); }
      if (t.speed >= C_KMS * 0.99995) parts.push(tx('Motore a curvatura', 'Warp drive', 'Moteur de distorsion', 'Motor de curvatura', 'Warpantrieb'));
      const near = t.nearest ? `${tx('vicino a', 'near', 'près de', 'cerca de', 'nahe bei')} ${t.nearest} (${t.nearestDist})` : '';
      const where = [t.where, near].filter(Boolean).join(' · ');
      if (where) parts.push(where);
      tSub.textContent = parts.join(' · ');
      if (t.target) {
        tTarget.replaceChildren(`◎ ${t.target}${t.targetDist ? ' · ' + t.targetDist : ''}`);
        if (t.eta) tTarget.append(' · ', h('b', {}, `${tx('arrivo', 'ETA', 'arrivée', 'Llegada', 'Ankunft')} ${t.eta}`));
        if (t.autopilot) tTarget.append(' · ', tx('pilota automatico', 'autopilot', 'pilote auto', 'piloto automático', 'Autopilot'));
      }
      else tTarget.textContent = tx(`Alla velocità attuale: Luna in ${formatDuration(384400 / t.speed)} · Proxima Centauri in ${formatDuration(4.0e13 / t.speed)}`, `At this speed: Moon in ${formatDuration(384400 / t.speed)} · Proxima Centauri in ${formatDuration(4.0e13 / t.speed)}`, `À cette vitesse : la Lune en ${formatDuration(384400 / t.speed)} · Proxima du Centaure en ${formatDuration(4.0e13 / t.speed)}`, `A esta velocidad: Luna en ${formatDuration(384400 / t.speed)} · Próxima Centauri en ${formatDuration(4.0e13 / t.speed)}`, `Bei diesem Tempo: Mond in ${formatDuration(384400 / t.speed)} · Proxima Centauri in ${formatDuration(4.0e13 / t.speed)}`);
    }
    if (!throttleActive) throttle.value = String(speedToThrottle(t.speed));
    if (t.beta >= 0.99 && t.beta < 1) flag('light');
  }

  // ------------------------------------------------------------------ missioni
  let holdRef: ObjRef | null = null, holdT = 0, warnedLive = false;
  let srTimer = 0;
  const srDesc = h('div', { class: 'sr-only', 'aria-live': 'polite', role: 'status' });
  ui.appendChild(srDesc);
  function checkMissions(dt: number) {
    const active = activeMissions();
    reticle.classList.toggle('on', state.mode === 'sky' && (active.length > 0 || state.gyro));
    if (state.mode !== 'sky') return;
    const hits = sky.centerHits(12);
    const name = reticle.querySelector('.ret-name') as HTMLElement;
    const tol = (r: ObjRef) => (r.kind === 'constellation' ? 12 : r.kind === 'iss' ? 5 : 2.5);
    const hit = hits.find((x) => active.some((m) => sameRef(m.ref, x.ref)) && x.sep < tol(x.ref));
    const closest = hits.find((x) => x.ref.kind !== 'constellation' && x.sep < 3) ?? hits.find((x) => x.sep < tol(x.ref));
    name.textContent = state.gyro && closest ? refName(closest.ref) : hit ? refName(hit.ref) : '';
    // descrizione per VoiceOver/TalkBack: direzione e oggetti al centro, solo quando cambiano
    const desc = `${tx('Guardi verso', 'Looking', 'Vous regardez vers', 'Mirando', 'Blick auf')} ${azName(sky.viewAz)}, ${Math.round(sky.viewAlt)}°${hits.length ? ' · ' + hits.slice(0, 3).map((x) => refName(x.ref)).join(', ') : ''}`;
    if (desc !== srDesc.dataset.last) { srDesc.dataset.last = desc; clearTimeout(srTimer); srTimer = window.setTimeout(() => { srDesc.textContent = desc; }, 1200); }
    if (hit && sameRef(hit.ref, holdRef)) holdT += dt;
    else { holdRef = hit?.ref ?? null; holdT = 0; }
    reticle.style.setProperty('--hold', String(Math.min(1, holdT / 1.5)));
    reticle.classList.toggle('holding', !!hit);
    if (hit && holdT > 1.5) {
      holdT = 0;
      if ((state.live || Math.abs(state.time - Date.now()) < 15 * 60e3) && sky.place.id === 'earth') { if (tryComplete(hit.ref)) feel.success(); updateHud(); }
      else if (!warnedLive) { warnedLive = true; toast(tx('Per completare le missioni torna al tempo reale dalla Terra', 'To complete missions, return to real time on Earth', 'Pour accomplir les missions, revenez au temps réel depuis la Terre', 'Para completar misiones, vuelve al tiempo real en la Tierra', 'Um Missionen abzuschließen, kehre zur Echtzeit auf der Erde zurück')); }
    }
  }

  // ------------------------------------------------------------------ condivisione
  /** Cartolina: il cielo com'è adesso (centrato sull'oggetto, se c'è) con nome, luogo e data. */
  let sharing = false;
  async function shareImage(ref?: ObjRef) {
    if (sharing) return;
    sharing = true;
    try {
      closeSheet();
      if (ref && state.mode === 'sky') { sky.select(ref); sky.centerOn(ref); }
      await new Promise((r) => setTimeout(r, ref ? 1400 : 400));
      // il buffer WebGL va letto subito dopo il disegno
      if (state.mode === 'sky') sky.render(renderer); else ship.render(renderer);
      const d = ref ? info(ref, sky.frame) : null;
      const when = new Date(state.time);
      const where = state.mode === 'ship' ? tx('Dalla navicella', 'From the spaceship', 'Depuis le vaisseau', 'Desde la nave', 'Vom Raumschiff aus') : sky.place.id === 'earth' ? state.location.name : `${tx('da', 'from', 'depuis', 'desde', 'von')} ${sky.place.name}`;
      const card = composeCard(renderer.domElement, {
        title: d?.title ?? (state.mode === 'ship' ? tx('In viaggio tra le stelle', 'Travelling among the stars', 'En voyage parmi les étoiles', 'Viajando entre las estrellas', 'Unterwegs zwischen den Sternen') : tx('Il mio cielo', 'My sky', 'Mon ciel', 'Mi cielo', 'Mein Himmel')),
        subtitle: d?.subtitle,
        meta: `${where} · ${fmtDate(when)} ${fmtTime(when)}`,
        mark: ref && state.mode === 'sky' ? sky.screenOf(ref) : null,
      });
      const ok = await shareCard(card, d?.title ?? 'vastity');
      if (ok && !native.isNative && !navigator.canShare) toast(tx('Immagine salvata', 'Image saved', 'Image enregistrée', 'Imagen guardada', 'Bild gespeichert'));
    } catch { toast(tx('Impossibile creare l\'immagine', 'Couldn\'t create the image', 'Impossible de créer l\'image', 'No se pudo crear la imagen', 'Das Bild konnte nicht erstellt werden')); }
    finally { sharing = false; }
  }
  function readHash() {
    if (!location.hash) return;
    const p = new URLSearchParams(location.hash.slice(1));
    if (p.get('place')) sky.setPlace(p.get('place')!);
    if (p.get('t')) setTime(+p.get('t')!);
    if (p.get('lat') && p.get('lon')) state.location = { ...state.location, lat: +p.get('lat')!, lon: +p.get('lon')!, name: tx('Vista condivisa', 'Shared view', 'Vue partagée', 'Vista compartida', 'Geteilte Ansicht'), source: 'manual' };
    if (p.get('az')) sky.setView(+p.get('az')!, +(p.get('alt') ?? 30), 75);
    state.timeRate = 0;
  }

  // ------------------------------------------------------------------ resize & loop
  function resize() {
    updateFold();
    // pieghevole appoggiato a «tavolo»: la scena occupa solo la metà superiore, i comandi quella inferiore
    const w = window.innerWidth, hgt = sceneHeight();
    renderer.setSize(w, hgt);
    sky.resize(w, hgt);
    ship.resize(w, hgt);
  }
  window.addEventListener('resize', resize);
  window.addEventListener('resize', () => requestAnimationFrame(fitTimeCtl));
  initFold();
  initPower();
  bus.on('power', (lvl: number, before: number) => {
    adaptive.setSaver(lvl);
    applyAccessibility();
    // senza consenso non si alleggerisce nulla: con il telefono caldo si chiede, come per i rallentamenti
    if (!quality.adaptive) { if (lvl >= 2 && lvl > before) askLag(); return; }
    if (lvl > before) toast(lvl >= 2
      ? tx('Il telefono è caldo: grafica alleggerita per farlo raffreddare', 'Your phone is warm: lighter graphics to let it cool down', 'Le téléphone chauffe : graphismes allégés pour le refroidir', 'Tu teléfono está caliente: gráficos más ligeros para que se enfríe', 'Dein Handy ist warm: leichtere Grafik, damit es abkühlt')
      : tx('Risparmio energetico: grafica alleggerita', 'Low Power Mode: lighter graphics', 'Économie d\'énergie : graphismes allégés', 'Modo de bajo consumo: gráficos más ligeros', 'Stromsparmodus: leichtere Grafik'));
  });
  bus.on('fold', () => resize());
  resize();
  // GPS: si rilegge a ogni avvio e quando si torna nell'app (anche se il permesso è stato dato dopo,
  // dalle impostazioni del telefono); un luogo fisso scelto dall'utente non viene mai sovrascritto
  const refreshGps = (ask: boolean) => { const s = state.location.source; if ((s === 'gps' || s === 'default') && state.settings.welcomeDone) locate(false, ask && s === 'default'); };
  refreshGps(true);
  let lastGps = Date.now();
  let lastAlerts = Date.now();
  // in background: niente disegno (iOS chiude le app che usano la GPU in secondo piano) e un'istantanea
  // per riprendere da qui se il sistema dovesse comunque chiudere la WebView
  const snapshot = () => {
    const p = sky.place;
    saveResume({
      mode: state.mode, sky: sky.viewState(),
      place: p.id !== 'earth' && p.lat != null && p.lon != null ? { id: p.id, lat: p.lat, lon: p.lon, sub: p.sub } : { id: p.id },
      ship: state.mode === 'ship' ? { pos: [...ship.pos] as [number, number, number], quat: [ship.quat.x, ship.quat.y, ship.quat.z, ship.quat.w], target: ship.target } : undefined,
    });
  };
  let looping = true;
  const sleep = () => { if (state.settings.welcomeDone && !prologue) snapshot(); if (looping) { looping = false; renderer.setAnimationLoop(null); } };
  const resumeLoop = () => { clearResume(); if (!looping) { looping = true; last = performance.now(); renderer.setAnimationLoop(frame); } };
  window.addEventListener('pagehide', sleep);
  document.addEventListener('freeze', sleep);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') { sleep(); return; }
    resumeLoop();
    if (Date.now() - lastGps > 90e3) { lastGps = Date.now(); refreshGps(false); }
    // eventi, widget e conto alla rovescia automatico si aggiornano quando si torna nell'app
    if (Date.now() - lastAlerts > 10 * 60e3) { lastAlerts = Date.now(); void refreshAlerts(); }
  });
  // backup nel cloud: funzione di Pro (non basta la prova del giorno)
  if (!MONETIZATION || clock.planAllows('cloud')) setTimeout(() => { void initCloudSync(); }, 3000);
  // Siri, Comandi rapidi, Spotlight, widget, scorciatoie dell'icona e link vastity://
  initIntents((a) => {
    if (!state.settings.welcomeDone) return;
    if (a.type === 'tonight') { api.setMode('sky'); void openTonight(); }
    else if (a.type === 'alerts') void openAlerts();
    else if (a.type === 'search') {
      const r = a.q ? searchCatalog(a.q, 1)[0] : undefined;
      if (r) showInSky(r.ref); else openSearch();
    } else if (a.type === 'object' && a.id) { const r = idToRef(a.id); if (r) showInSky(r); }
  });
  readHash();
  sky.setView(180, 25, 75);
  if (location.hash) readHash();
  updateHud();

  let last = performance.now();
  let hudT = 0;
  let lastZoomFov = 60;
  let tunnelK = 0, wasWarp = false;
  function syncZoom() {
    const v = zView();
    if (!zoomDrag) zoomRange.value = String(v.zoom);
    const mag = state.mode === 'sky' ? 75 / sky.zoomFov : ship.magnification;
    const label = `×${mag < 10 ? num(mag, 1) : num(Math.round(mag))}`;
    if (zoomLbl.textContent !== label) zoomLbl.textContent = label;
    // badge rotondo dello zoom in alto (stile SpaceEngine): appare quando lo zoom cambia, poi svanisce
    const badgeTxt = `${mag < 10 ? mag.toFixed(1) : Math.round(mag)}X`;
    if (badgeTxt !== zoomBadge.textContent) {
      const first = !zoomBadge.textContent;
      zoomBadge.textContent = badgeTxt;
      // solo per lo zoom scelto dall'utente: non durante cambi di modalità, atterraggi o arrivi
      if (!first && performance.now() - quietZoomUntil > 0 && !ship.isLanding) { zoomBadge.classList.add('on'); clearTimeout(zoomBadgeT); zoomBadgeT = window.setTimeout(() => zoomBadge.classList.remove('on'), 1400); }
    }
  }
  var zoomBadgeT = 0;
  var quietZoomUntil = 0;
  // Calore: sugli schermi a 120 Hz, quando la vista è ferma e non la si tocca, si disegna a 60 fotogrammi al
  // secondo (l'immagine è identica: lo scintillio delle stelle a 60 Hz non si distingue). Al primo tocco, zoom,
  // rotazione o viaggio si torna subito alla frequenza piena.
  let lastInput = 0, movedT = 0, calm = false, prevFov = 0;
  const prevQ = new THREE.Quaternion();
  for (const ev of ['pointerdown', 'pointermove', 'wheel', 'keydown', 'touchstart', 'touchmove']) window.addEventListener(ev, () => { lastInput = performance.now(); calm = false; }, { passive: true, capture: true });
  function updateCalm(now: number) {
    const cam = state.mode === 'sky' ? sky.camera : ship.camera;
    if (1 - Math.abs(prevQ.dot(cam.quaternion)) > 1e-9 || Math.abs(cam.fov - prevFov) > 1e-4 * cam.fov) movedT = now;
    prevQ.copy(cam.quaternion); prevFov = cam.fov;
    calm = now - lastInput > 1500 && now - movedT > 600 && Math.abs(state.timeRate) <= 60 && !prologue?.running
      && !(state.mode === 'ship' && (ship.speed > 0 || ship.autopilot || ship.isLanding)) && !document.body.classList.contains('touring');
  }
  // --- Accesso: 5 minuti al giorno con tutto sbloccato, poi annuncio, piano o qualità ridotta ------------
  const toReduced = () => {
    applyReducedLive(renderer); adaptive.scale = renderer.getPixelRatio(); bg.lite = true;
    toast(tx('Qualità ridotta · Impostazioni → Il tuo piano per tornare al massimo', 'Reduced quality · Settings → Your plan to go back to maximum', 'Qualité réduite · Réglages → Votre offre pour revenir au maximum', 'Calidad reducida · Ajustes → Tu plan para volver al máximo', 'Reduzierte Qualität · Einstellungen → Dein Tarif, um zurück zum Maximum zu gehen'));
  };
  // annunci: consenso GDPR e permesso di tracciamento all'avvio, solo per chi usa la versione gratuita
  if (MONETIZATION && clock.plan === 'free') setTimeout(() => { void initAds(); }, 1500);
  initPaywall({
    // tornati al massimo: se la scena è stata costruita ridotta si ricarica da qui (stessa vista), altrimenti subito
    unlocked: () => {
      if (launchedReduced) { snapshot(); setTimeout(() => location.reload(), 600); return; }
      applyFullLive(renderer); adaptive.scale = renderer.getPixelRatio();
      if (!quality.adaptive) bg.lite = false;
    },
    reduced: toReduced,
  });
  let gatePending = false, gateWait = 0, launchGate = MONETIZATION && !fullAtLaunch;
  /** Il conteggio parte dopo il filmato, il benvenuto e (il primo giorno) il «Primo viaggio». */
  const counting = () => !prologue && !!state.settings.welcomeDone && (state.settings.firstTrip ?? 0) >= 3;
  const naturalPause = () => !sheetOpen() && !prologue && !document.body.classList.contains('travel-lock') && !document.body.classList.contains('touring') && !document.querySelector('.tutorial, .welcome');
  function accessTick(dt: number) {
    if (!MONETIZATION) return;
    if (tickAccess(dt, counting())) { gatePending = true; gateWait = 0; }
    if (launchGate && counting() && naturalPause()) { launchGate = false; if (!isFull()) setTimeout(() => { if (naturalPause()) openGate(); }, 2500); }
    if (!gatePending) return;
    gateWait += dt;
    // si aspetta una pausa naturale (arrivo, pannello chiuso), al massimo un minuto
    if (naturalPause() || gateWait > 60) { gatePending = false; if (!isFull()) openGate(); }
  }
  function frame(now: number) {
    // risparmio energetico o telefono caldo: circa 30 fotogrammi al secondo
    if (power.saver && quality.adaptive && now - last < 30) return;
    // vista ferma: al massimo ~60 fotogrammi al secondo
    if (calm && now - last < 14) return;
    const raw = (now - last) / 1000;
    const dt = Math.min(0.1, raw);
    last = now;
    adaptive.update(raw);
    tick(dt);
    idleT += dt;
    if (idleT > 6 && !sheetOpen() && !throttleActive && !document.body.classList.contains('touring')) document.body.classList.add('idle');
    if (state.mode === 'sky') {
      sky.update(dt); sky.updateOverlay(); sky.render(renderer);
      if (document.body.classList.contains('travel-lock')) document.body.classList.remove('travel-lock');
      // ingrandimento come in un telescopio: 1× ≈ campo dell'occhio
      syncZoom(); syncMag();
      // zoom su un oggetto: il tempo va in pausa, così l'oggetto resta fermo nell'inquadratura
      // (non con la ISS, Tiangong o Hubble: si muovono in tempo reale e la vista li insegue)
      const zf = sky.zoomFov;
      if (zf < 12 && lastZoomFov >= 12 && !(state.timeRate === 0 && !state.live) && sky.selected?.kind !== 'iss' && !(sky.selected?.kind === 'craft' && ['tiangong', 'hubble'].includes(sky.selected.id))) {
        resumeRate = state.live ? 1 : state.timeRate;
        state.live = false; state.timeRate = 0;
        toast(tx('Tempo in pausa durante lo zoom · ▶ per riprendere', 'Time paused while zoomed · ▶ to resume', 'Temps en pause pendant le zoom · ▶ pour reprendre', 'Tiempo en pausa durante el zoom · ▶ para reanudar', 'Zeit beim Zoomen angehalten · ▶ zum Fortsetzen'));
        updateHud();
      }
      lastZoomFov = zf;
    }
    else {
      if (prologue?.running) prologue.tick(dt);
      ship.update(dt); ship.updateOverlay(); ship.render(renderer); syncZoom();
      // blocco dei comandi in viaggio: aggiornato a ogni fotogramma, così si scioglie nell'istante dell'arrivo
      if (document.body.classList.contains('travel-lock') !== ship.travelLocked) document.body.classList.toggle('travel-lock', ship.travelLocked);
      // curvatura: il tunnel cresce sopra la velocità della luce; lampo azzurro quando la si supera
      const sp = ship.speed / C_KMS;
      const w = reducedMotion() ? 0 : Math.max(0, Math.min(1, Math.log10(Math.max(sp, 1e-9)) / 4 + 0.15));
      tunnelK += (w - tunnelK) * Math.min(1, dt * 3);
      tunnel.style.setProperty('--warp', tunnelK.toFixed(3));
      const above = sp >= 0.9999;
      if (above && !wasWarp && !reducedMotion()) { flash.classList.remove('on', 'blue'); void flash.offsetWidth; flash.classList.add('on', 'blue'); feel.warpIn(); }
      if (!above && wasWarp && !reducedMotion()) feel.warpOut();
      wasWarp = above;
    }
    // texture su richiesta: carica la risoluzione che serve, libera quella che non si vede più
    textureTick(now);
    updateCalm(now);
    accessTick(dt);
    hudT += dt;
    if (hudT > 0.2) {
      checkMissions(hudT);
      hudT = 0;
      if (state.mode === 'ship') updateShipHud();
      if (!state.live || Math.floor(now / 1000) % 15 === 0) updateHud();
      // descrizione della vista per i lettori di schermo (ogni 3 s, solo se cambia)
      a11yT += 0.2;
      if (a11yT > 3 && state.mode === 'sky') {
        a11yT = 0;
        const d = sky.describe();
        if (d !== renderer.domElement.getAttribute('aria-label')) renderer.domElement.setAttribute('aria-label', d);
      }
    }
  }
  let a11yT = 0;
  renderer.domElement.setAttribute('role', 'img');
  // annuncio dell'oggetto selezionato (lettori di schermo)
  const srLive = h('div', { class: 'sr-only', 'aria-live': 'polite', role: 'status' });
  document.body.append(srLive);
  bus.on('select', (r: any) => {
    if (!r) return;
    try { srLive.textContent = tx('Selezionato: ', 'Selected: ', 'Sélectionné : ', 'Seleccionado: ', 'Ausgewählt: ') + refName(r); } catch { /* */ }
  });
  // ripresa dal background: stessa modalità, luogo e inquadratura di prima
  const R = resumeSnapshot;
  if (R) {
    try {
      const pl = R.place;
      if (pl.id !== sky.place.id || pl.lat != null) sky.setPlace(pl.id, pl.lat != null && pl.lon != null ? { lat: pl.lat, lon: pl.lon, sub: pl.sub } : undefined);
      sky.restoreView(R.sky);
      if (R.mode === 'ship' && R.ship) {
        setMode('ship', true);
        ship.placeAt(R.ship.pos, v3.add(R.ship.pos, [1, 0, 0]));
        ship.quat.set(...R.ship.quat);
        ship.target = (R.ship.target as ObjRef | null) ?? null;
      }
    } catch (e) { console.warn('resume', e); }
  }
  // shader di tutto ciò che è ancora nascosto (atmosfere, anelli, corone…), mentre c'è ancora il caricamento
  warmShaders(renderer, ship.scene, ship.camera);
  warmShaders(renderer, sky.scene, sky.camera);
  renderer.setAnimationLoop(frame);
  // si entra quando la Y è accesa (4,9 s in tutto, o di più se il dispositivo è lento); i menu restano nascosti
  loadReal = 1;
  await loaderReady;
  document.body.classList.remove('loading');
  bus.emit('loaded');
  // uscita dal caricamento: si entra nel buco nero, poi il cielo appare
  document.body.classList.add('intro');
  setTimeout(() => bg.drawConstellations(), 500);
  loader?.classList.add('done');
  setTimeout(() => document.body.classList.remove('intro'), 1100);
  // dopo il filmato: tutorial dell'interfaccia (saltabile), poi la prima missione e il suo tutorial
  const afterOpening = () => {
    const missions = () => {
      startFirstTrip(ui);
      if (!state.settings.missionTutorialDone) setTimeout(() => startTutorial(ui, 'missions'), 1100);
    };
    // la finestra «Primo viaggio» compare 25 secondi dopo la fine del primo tutorial (non prima):
    // intanto ci si gode il cielo
    if (!state.settings.tutorialDone) setTimeout(() => startTutorial(ui, 'ui', () => { revealMissions(); setTimeout(missions, 25000); }), 1400);
    else { setTimeout(revealMissions, 500); setTimeout(missions, 900); }
  };
  function revealMissions() { document.body.classList.add('missions-ready'); }
  if (location.hash && state.settings.tutorialDone) revealMissions();
  if (!location.hash && !state.settings.welcomeDone) {
    showWelcome({ root: app, locate: () => locate(false, true), motion: () => sky.requestMotion(), onStart: () => playOpening(afterOpening) });
  } else if (!state.settings.prologueDone && !location.hash) playOpening(afterOpening);
  else if (!location.hash) afterOpening();
  setTimeout(() => loader?.remove(), 950);

  // dati di rete in secondo piano; aggiornamenti del catalogo dal sito (usati al prossimo avvio)
  setTimeout(() => checkDataUpdates().then((g) => { if (g.length) console.info('Vastity: dati aggiornati', g); }), 9000);
  loadSmallBodies().then(() => resetSearchIndex()).catch(() => {});
  loadISS().then(() => { ensureDailyMissions(); updateHud(); refreshAlerts(); }).catch(() => { ensureDailyMissions(); updateHud(); });
  bus.on('alerts', (ev: any[]) => {
    const today = ev.filter((e) => e.quality > 0 && e.date.getTime() - Date.now() < 12 * 3600e3 && e.date.getTime() > Date.now());
    if (today.length && !sessionStorage.getItem('vastity.greeted')) {
      sessionStorage.setItem('vastity.greeted', '1');
      { const hh = today[0].date.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit', ...tzOpt() }); toast(tx(`Stanotte: ${today[0].title} alle ${hh}`, `Tonight: ${today[0].title} at ${hh}`, `Cette nuit : ${today[0].title} à ${hh}`, `Esta noche: ${today[0].title} a las ${hh}`, `Heute Nacht: ${today[0].title} um ${hh}`), 'alert'); }
    }
  });

  if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register('sw.js').catch(() => {});
  (window as any).vastity = {
    sky, ship, state, bus, setMode, setTime, playOpening: () => playOpening(), get prologue() { return prologue; }, feel, adaptive,
    /** Test: disegna un fotogramma e restituisce l'alfa minimo del canvas (deve essere 255: niente "buchi" trasparenti). */
    debugAlpha() {
      if (state.mode === 'sky') { sky.update(0.016); sky.render(renderer); } else { ship.update(0.016); ship.render(renderer); }
      const gl = renderer.getContext();
      const w = gl.drawingBufferWidth, hh = gl.drawingBufferHeight;
      const px = new Uint8Array(4);
      let min = 255;
      for (let i = 1; i < 12; i++) for (let j = 1; j < 8; j++) {
        gl.readPixels(Math.floor((w * i) / 12), Math.floor((hh * j) / 8), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        min = Math.min(min, px[3]);
      }
      return min;
    },
  };
}

main().catch((e) => {
  console.error(e);
  if (loader) loader.textContent = tx('Impossibile avviare Vastity: ', 'Vastity could not start: ', 'Impossible de démarrer Vastity : ', 'Vastity no ha podido arrancar: ', 'Vastity konnte nicht starten: ') + (e?.message ?? e);
});
