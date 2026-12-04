// Accesso gratuito, annunci e piani (Plus / Pro).
// Ogni giorno: 5 minuti di uso reale con tutto sbloccato al massimo. Poi un annuncio a scelta regala 30 minuti
// (senza altri annunci), oppure si continua gratis con qualità ridotta e alcune funzioni bloccate.
// Il primo giorno il conteggio parte solo dopo il «Primo viaggio», così la prima impressione non si interrompe.
// Plus toglie i limiti; Pro aggiunge gli strumenti. Finché gli store non sono configurati (MONETIZATION) l'app
// resta com'è oggi: tutto sbloccato, nessun contatore.
import { MONETIZATION_TEST, NATIVE_CONFIGURED } from '../native/config';

export type Plan = 'free' | 'plus' | 'pro';
/** Funzioni che dipendono dal piano. */
export type Feature =
  | 'ultra' // qualità alta/massima e texture 4K
  | 'deepSpace' // galassie, Andromeda, buchi neri, oltre la Via Lattea
  | 'allExo' // tutti gli esopianeti (gratis: i primi FREE_EXO)
  | 'tours' // tour guidati
  | 'cleanShare' // immagini da condividere senza logo
  | 'journal' // diario e storico delle osservazioni
  | 'astrophoto' // pianificatore di astrofotografia
  | 'cloud' // backup e sincronizzazione
  | 'widgets'; // widget e conto alla rovescia

const PLUS: ReadonlySet<Feature> = new Set(['ultra', 'deepSpace', 'allExo', 'tours', 'cleanShare']);
export const FREE_EXO = 50;

const params = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
/**
 * Monetizzazione attiva: in sviluppo, con ?paywall nell'indirizzo (prove), o quando le chiavi native sono
 * configurate (src/native/config.ts). Così una build pubblicata prima della configurazione non cambia nulla.
 */
export const MONETIZATION: boolean = params.has('paywall') || MONETIZATION_TEST || NATIVE_CONFIGURED;

/** Durate (ms). Per le prove: ?freeSec=20&passSec=30. */
export const FREE_MS = (Number(params.get('freeSec')) || 5 * 60) * 1000;
export const PASS_MS = (Number(params.get('passSec')) || 30 * 60) * 1000;
/** Senza tocchi, tasti o movimenti del telefono per questo tempo il contatore si ferma. */
export const IDLE_MS = 90 * 1000;

const KEY = 'vastity.access.v1';
interface Stored { day: string; usedMs: number; passMs: number; plan: Plan; lastWall: number; /** Sbloccata con un codice beta (resta anche se gli store dicono «nessun acquisto»). */ beta?: boolean }

export function dayKey(t: number) {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Logica pura (senza DOM), così si può provare da sola. */
export class AccessClock {
  s: Stored;
  constructor(saved: Partial<Stored> | null, now: number) {
    this.s = { day: dayKey(now), usedMs: 0, passMs: 0, plan: 'free', lastWall: now, ...(saved ?? {}) };
    if (!['free', 'plus', 'pro'].includes(this.s.plan)) this.s.plan = 'free';
    this.s.usedMs = Math.max(0, +this.s.usedMs || 0);
    this.s.passMs = Math.max(0, Math.min(PASS_MS, +this.s.passMs || 0));
    this.rollDay(now);
  }
  /** Nuovo giorno: 5 minuti di nuovo. Se l'orologio è tornato indietro non si azzera nulla. */
  rollDay(now: number) {
    if (now < this.s.lastWall - 60e3) return false;
    this.s.lastWall = Math.max(this.s.lastWall, now);
    const d = dayKey(now);
    if (d > this.s.day) { this.s.day = d; this.s.usedMs = 0; return true; }
    return false;
  }
  get plan(): Plan { return this.s.beta ? 'pro' : this.s.plan; }
  /** Tutto sbloccato in questo momento (prova del giorno, annuncio o piano). */
  get full() { return this.plan !== 'free' || this.s.passMs > 0 || this.s.usedMs < FREE_MS; }
  get onPass() { return this.plan === 'free' && this.s.passMs > 0; }
  /** Tempo di accesso completo rimasto (Infinity con un piano). */
  get remainingMs() {
    if (this.plan !== 'free') return Infinity;
    return this.s.passMs + Math.max(0, FREE_MS - this.s.usedMs);
  }
  /** Avanza di dtMs di uso reale. Restituisce true se l'accesso completo è appena finito. */
  tick(dtMs: number, now: number) {
    this.rollDay(now);
    if (this.plan !== 'free' || dtMs <= 0) return false;
    const was = this.full;
    dtMs = Math.min(dtMs, 1000);
    if (this.s.passMs > 0) this.s.passMs = Math.max(0, this.s.passMs - dtMs);
    else if (this.s.usedMs < FREE_MS) this.s.usedMs = Math.min(FREE_MS, this.s.usedMs + dtMs);
    return was && !this.full;
  }
  grantPass() { this.s.passMs = PASS_MS; }
  setPlan(p: Plan) { this.s.plan = p; }
  /** Accesso garantito dal piano (indipendente dalla prova e dagli annunci). */
  planAllows(f: Feature) { return this.plan === 'pro' || (this.plan === 'plus' && PLUS.has(f)); }
  setBeta() { this.s.beta = true; }
}

function load(): Partial<Stored> | null {
  try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; }
}
export const clock = new AccessClock(load(), Date.now());
function save() { try { localStorage.setItem(KEY, JSON.stringify(clock.s)); } catch { /* */ } }

/** Il piano richiesto per una funzione: Plus o Pro. */
export function planFor(f: Feature): 'plus' | 'pro' { return PLUS.has(f) ? 'plus' : 'pro'; }

/** La funzione è disponibile ora? */
export function can(f: Feature) {
  if (!MONETIZATION) return true;
  return clock.planAllows(f) || clock.full;
}
export function isFull() { return !MONETIZATION || clock.full; }
/** Era tutto sbloccato all'avvio (decide la qualità con cui si costruisce la scena). */
export const fullAtLaunch = isFull();

// --- Ascoltatori ---------------------------------------------------------------
type Listener = (full: boolean) => void;
const listeners: Listener[] = [];
export function onAccessChange(cb: Listener) { listeners.push(cb); }
function emit() { const f = isFull(); for (const l of listeners) l(f); }

export function grantPass() { clock.grantPass(); save(); emit(); }
export function setPlan(p: Plan) { clock.setPlan(p); save(); emit(); }
export function unlockBeta() { clock.setBeta(); save(); emit(); }

// --- Uso reale -----------------------------------------------------------------
let lastActivity = typeof performance !== 'undefined' ? performance.now() : 0;
let lastBeta: number | null = null, lastGamma: number | null = null;
if (typeof window !== 'undefined') {
  const mark = () => { lastActivity = performance.now(); };
  for (const ev of ['pointerdown', 'pointermove', 'wheel', 'keydown', 'touchstart']) window.addEventListener(ev, mark, { passive: true, capture: true });
  // telefono puntato al cielo: anche muoverlo è usare l'app (soglia per ignorare il tremolio della mano)
  window.addEventListener('deviceorientation', (e) => {
    if (e.beta == null || e.gamma == null) return;
    if (lastBeta == null || Math.abs(e.beta - lastBeta) + Math.abs(e.gamma - (lastGamma ?? 0)) > 3) { lastBeta = e.beta; lastGamma = e.gamma; mark(); }
  }, { passive: true });
}

let saveT = 0;
/**
 * Chiamata a ogni fotogramma (il ciclo di disegno si ferma da solo in background).
 * counting: false durante il primo avvio (prima della fine del «Primo viaggio») o il filmato iniziale.
 * Restituisce true se l'accesso completo è appena finito.
 */
export function tickAccess(dtSec: number, counting: boolean) {
  if (!MONETIZATION || clock.plan !== 'free') return false;
  const now = performance.now();
  const active = counting && document.visibilityState === 'visible' && now - lastActivity < IDLE_MS;
  const ended = clock.tick(active ? Math.min(dtSec, 0.25) * 1000 : 0, Date.now());
  saveT += dtSec;
  if (saveT > 5 || ended) { saveT = 0; save(); }
  if (ended) emit();
  return ended;
}
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save(); });
}
