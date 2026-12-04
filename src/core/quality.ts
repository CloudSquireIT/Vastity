// Qualità grafica in base al dispositivo e risoluzione adattiva per restare fluidi
// anche sugli schermi a 120 Hz.
import * as THREE from 'three';
import { fullAtLaunch } from './access';

export type Tier = 'low' | 'mid' | 'high' | 'ultra';

export interface Quality {
  tier: Tier;
  /** Cartella delle texture preferita. */
  tex: '1k' | '2k' | '4k';
  maxDpr: number;
  galaxyParticles: number;
  dustParticles: number;
  sphereSegments: number;
  streaks: number;
}

const TIER_IDS: Tier[] = ['low', 'mid', 'high', 'ultra'];
/** Scelta dell'utente nelle impostazioni ('auto' = in base al dispositivo). */
function userChoice(): Tier | 'auto' {
  // forzatura per test e supporto: ?q=low|mid|high|ultra
  const forced = new URLSearchParams(location.search).get('q') as Tier;
  if (TIER_IDS.includes(forced)) return forced;
  try {
    const q = JSON.parse(localStorage.getItem('vastity.settings.v1') ?? '{}').quality;
    if (TIER_IDS.includes(q)) return q;
  } catch { /* */ }
  return 'auto';
}

function detectTier(): Tier {
  const nav = navigator as any;
  const mobile = matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad/i.test(navigator.userAgent);
  const mem: number = nav.deviceMemory ?? 8;
  const cores: number = navigator.hardwareConcurrency ?? 4;
  let gpu = '';
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    gpu = ext ? String(gl!.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
  } catch { /* */ }
  const weakGpu = /Mali-[GT]?[4-7]\d|Adreno \(TM\) [3-5]\d\d|PowerVR|SwiftShader|llvmpipe/i.test(gpu);
  if (weakGpu || mem <= 3 || cores <= 4) return 'low';
  if (!mobile && cores >= 8) return 'high';
  return 'mid';
}

const TIERS: Record<Tier, Omit<Quality, 'tier'>> = {
  low: { tex: '1k', maxDpr: 1.5, galaxyParticles: 40000, dustParticles: 9000, sphereSegments: 64, streaks: 1500 },
  mid: { tex: '2k', maxDpr: 2, galaxyParticles: 70000, dustParticles: 16000, sphereSegments: 96, streaks: 3000 },
  high: { tex: '4k', maxDpr: 2, galaxyParticles: 110000, dustParticles: 26000, sphereSegments: 128, streaks: 5000 },
  // massima: tutto al massimo, a discapito delle prestazioni (niente riduzioni automatiche)
  ultra: { tex: '4k', maxDpr: 3, galaxyParticles: 170000, dustParticles: 38000, sphereSegments: 160, streaks: 8000 },
};

/** Livello consigliato per questo dispositivo. */
export const detectedTier: Tier = detectTier();

// Ogni sessione parte con il massimo dettaglio e la qualità non scende mai da sola. Se l'app rallenta, si chiede
// all'utente se vuole alleggerirla: la risposta vale 48 ore (in quel periodo non si chiede più).
const LAG_KEY = 'vastity.lagChoice.v1';
const LAG_TTL = 48 * 3600e3;
export type LagChoice = 'reduce' | 'keep';
export function lagChoice(): LagChoice | null {
  try {
    const v = JSON.parse(localStorage.getItem(LAG_KEY) || 'null') as { t: number; c: LagChoice } | null;
    if (v && Date.now() - v.t < LAG_TTL && (v.c === 'reduce' || v.c === 'keep')) return v.c;
  } catch { /* */ }
  return null;
}
export function rememberLagChoice(c: LagChoice) {
  try { localStorage.setItem(LAG_KEY, JSON.stringify({ t: Date.now(), c })); } catch { /* */ }
}

const choice = userChoice();
const reduced = lagChoice() === 'reduce';
// automatica: massimo dettaglio; quella del dispositivo solo se l'utente ha chiesto di alleggerire
const chosenTier: Tier = choice === 'auto' ? (reduced ? detectedTier : 'ultra') : choice;
/** Versione gratuita a qualità ridotta (accesso completo finito): al massimo «media». */
export const STANDARD_MAX: Tier = 'mid';
export function capTier(t: Tier, max: Tier): Tier { return TIER_IDS.indexOf(t) > TIER_IDS.indexOf(max) ? max : t; }
/** Avvio a qualità ridotta perché l'accesso completo di oggi è già finito. */
export const launchedReduced = !fullAtLaunch && chosenTier !== capTier(chosenTier, STANDARD_MAX);
const tier: Tier = fullAtLaunch ? chosenTier : capTier(chosenTier, STANDARD_MAX);
/** Valori pieni del livello scelto (per tornare al massimo dopo un annuncio o un acquisto). */
export const chosenQuality = { tier: chosenTier, ...TIERS[chosenTier] };
export const quality: Quality & { auto: boolean; adaptive: boolean } = {
  tier, auto: choice === 'auto', ...TIERS[tier],
  /** riduzioni automatiche (risoluzione, risparmio energetico) solo se l'utente le ha accettate */
  adaptive: reduced,
};

/**
 * Risoluzione adattiva: misura il tempo medio dei fotogrammi e abbassa o alza la
 * densità di pixel per restare vicini alla frequenza dello schermo (60/90/120 Hz).
 */
export class AdaptiveResolution {
  scale: number;
  private acc = 0;
  private frames = 0;
  private minDelta = 1 / 60;
  private cooldown = 8;
  private slowChecks = 0;
  private hitches = 0;
  /** Avvio e filmato: non si misura (caricamenti di texture e shader). */
  hold(seconds: number) { this.cooldown = Math.max(this.cooldown, seconds); this.slowChecks = 0; }
  /** Risparmio energetico/temperatura: 0 nessuno, 1 leggero, 2 forte (risoluzione al minimo). */
  saver = 0;
  setSaver(level: number) {
    if (!quality.adaptive) level = 0;
    this.saver = level;
    if (level >= 2) { this.scale = 1; this.renderer.setPixelRatio(1); }
    else if (level === 1) { const cap = Math.min(this.scale, 1.5); if (cap !== this.scale) { this.scale = cap; this.renderer.setPixelRatio(cap); } }
    this.cooldown = 3;
  }
  /** Chiamata quando l'app resta lenta o scattosa per qualche secondo. */
  onStruggle: (() => void) | null = null;

  constructor(private renderer: THREE.WebGLRenderer) {
    this.scale = Math.min(window.devicePixelRatio || 1, quality.maxDpr);
    renderer.setPixelRatio(this.scale);
  }

  /** Frequenza stimata dello schermo in Hz. */
  get refresh() { return Math.round(1 / this.minDelta); }

  update(dt: number) {
    if (dt <= 0 || dt > 0.25) return;
    this.minDelta = Math.min(this.minDelta * 1.0005, Math.max(1 / 144, dt));
    this.acc += dt;
    this.frames++;
    if (dt > 0.08) this.hitches++;
    this.cooldown -= dt;
    if (this.acc < 1.5) return;
    const avg = this.acc / this.frames, hitches = this.hitches;
    this.acc = 0;
    this.frames = 0;
    this.hitches = 0;
    if (this.cooldown > 0) return;
    // rallentamenti: sotto i ~30 fps o con scatti frequenti per circa 5 secondi di fila
    if (avg > 1 / 30 || hitches >= 4) {
      if (++this.slowChecks === 3) this.onStruggle?.();
    } else this.slowChecks = 0;
    // senza il consenso dell'utente la qualità resta quella scelta: nessuna riduzione automatica
    if (!quality.adaptive) return;
    const maxS = Math.min(window.devicePixelRatio || 1, quality.maxDpr, this.saver >= 2 ? 1 : this.saver === 1 ? 1.5 : 99);
    if (this.saver >= 2) return;
    const minS = Math.min(maxS, (window.devicePixelRatio || 1) >= 2 ? 1.5 : 1);
    let next = this.scale;
    // in risparmio si punta a 30 fps (i fotogrammi in più vengono saltati di proposito)
    const slow = this.saver ? 1 / 26 : 1 / 45, fast = this.saver ? 1 / 29 : 1 / 56;
    if (avg > slow) next = Math.max(minS, this.scale * 0.88);
    else if (avg < fast && this.scale < maxS) next = Math.min(maxS, this.scale * 1.12);
    if (Math.abs(next - this.scale) > 0.02) {
      this.scale = next;
      this.renderer.setPixelRatio(next);
      this.cooldown = 3;
    }
  }
}

/**
 * Passaggio a qualità ridotta durante l'uso (accesso completo finito e l'utente continua gratis):
 * risoluzione e texture nuove scendono subito; stelle e polveri già costruite restano fino al prossimo avvio.
 */
export function applyReducedLive(renderer: THREE.WebGLRenderer) {
  const s = TIERS[capTier(chosenTier, STANDARD_MAX)];
  quality.tex = s.tex;
  quality.maxDpr = Math.min(quality.maxDpr, s.maxDpr);
  if (renderer.getPixelRatio() > quality.maxDpr) renderer.setPixelRatio(quality.maxDpr);
}
/** Ritorno al massimo senza ricaricare (possibile solo se la scena è stata costruita al massimo). */
export function applyFullLive(renderer: THREE.WebGLRenderer) {
  quality.tex = chosenQuality.tex;
  quality.maxDpr = chosenQuality.maxDpr;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality.maxDpr));
}
