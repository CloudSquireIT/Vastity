// Comete e asteroidi da NASA/JPL (public/data/smallbodies.json, rigenerato ogni mese e a ogni release):
// posizione dagli elementi orbitali (problema dei due corpi, precisione di qualche primo d'arco
// per i mesi vicini all'epoca degli elementi), luminosità e passaggi ravvicinati degli asteroidi.
import * as A from 'astronomy-engine';
import { dataFetch } from '../core/remote';
import { AU_IN_KM } from './catalog';
import type { V3 } from '../astro/astro';

export interface SmallBody {
  id: string; name: string; e: number; q: number; i: number; om: number; w: number; tp: number;
  /** comete: magnitudine totale M1 e pendenza K1; asteroidi: H e G */
  M1?: number; K1?: number; H?: number; G?: number;
  peakMag: number; peakJd: number; comet: boolean;
}
export interface Approach { name: string; t: number; au: number; kms: number; H: number | null }

const K = 0.01720209895; // costante di Gauss (rad/giorno)
const OBL = 23.4392911 * Math.PI / 180;
const JD_UNIX = 2440587.5;
let bodies: SmallBody[] = [];
let approaches: Approach[] = [];
let updated = '';
let loading: Promise<void> | null = null;

export function loadSmallBodies(): Promise<void> {
  if (loading) return loading;
  loading = (async () => {
    try {
      const d = await (await dataFetch('data/smallbodies.json')).json();
      bodies = [...(d.comets ?? []).map((c: SmallBody) => ({ ...c, comet: true })), ...(d.asteroids ?? []).map((a: SmallBody) => ({ ...a, comet: false }))];
      approaches = d.approaches ?? [];
      updated = d.t ?? '';
    } catch { /* senza file: niente comete */ }
  })();
  return loading;
}

export const smallBodies = () => bodies;
export const smallBodyById = (id: string) => bodies.find((b) => b.id === id);
export const closeApproaches = () => approaches;
export const smallBodiesUpdated = () => updated;

/** Nome breve: «C/2026 O1 (PANSTARRS)» resta, «1 Ceres (A801 AA)» diventa «Cerere» nelle lingue note. */
export function smallName(b: SmallBody, local?: Record<string, string>) {
  if (b.comet) return b.name;
  const m = b.name.match(/^\d+\s+([^(]+?)\s*(\(|$)/);
  const n = m ? m[1].trim() : b.name;
  return local?.[n] ?? n;
}

/** Posizione eliocentrica sull'eclittica J2000 (UA). */
function helioEcl(b: SmallBody, jd: number): V3 {
  const { e, q, i, om, w, tp } = b;
  const dt = jd - tp;
  let r: number, nu: number;
  if (Math.abs(e - 1) < 1e-6) {
    const W = 3 * K * dt / Math.sqrt(2 * q ** 3);
    const Y = Math.cbrt(W / 2 + Math.sqrt(W * W / 4 + 1));
    const s = Y - 1 / Y;
    nu = 2 * Math.atan(s); r = q * (1 + s * s);
  } else if (e < 1) {
    const a = q / (1 - e), M = K / a ** 1.5 * dt;
    const Mm = ((M % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI;
    let E = e > 0.8 ? Math.PI * Math.sign(Mm || 1) : Mm;
    for (let k = 0; k < 60; k++) { const d = (E - e * Math.sin(E) - Mm) / (1 - e * Math.cos(E)); E -= d; if (Math.abs(d) < 1e-12) break; }
    r = a * (1 - e * Math.cos(E));
    nu = 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2));
  } else {
    const a = q / (e - 1), M = K / a ** 1.5 * dt;
    let H = Math.asinh(M / e);
    for (let k = 0; k < 60; k++) { const d = (e * Math.sinh(H) - H - M) / (e * Math.cosh(H) - 1); H -= d; if (Math.abs(d) < 1e-12) break; }
    r = a * (e * Math.cosh(H) - 1);
    nu = 2 * Math.atan2(Math.sqrt(e + 1) * Math.sinh(H / 2), Math.sqrt(e - 1) * Math.cosh(H / 2));
  }
  const R = Math.PI / 180, u = w * R + nu, O = om * R, I = i * R;
  return [r * (Math.cos(O) * Math.cos(u) - Math.sin(O) * Math.sin(u) * Math.cos(I)),
    r * (Math.sin(O) * Math.cos(u) + Math.cos(O) * Math.sin(u) * Math.cos(I)),
    r * Math.sin(u) * Math.sin(I)];
}

/** Posizione eliocentrica equatoriale J2000 (UA). */
export function smallHelioAU(b: SmallBody, t: number): V3 {
  const h = helioEcl(b, t / 86400e3 + JD_UNIX);
  return [h[0], h[1] * Math.cos(OBL) - h[2] * Math.sin(OBL), h[1] * Math.sin(OBL) + h[2] * Math.cos(OBL)];
}
export const smallHelioKm = (b: SmallBody, t: number): V3 => smallHelioAU(b, t).map((x) => x * AU_IN_KM) as V3;

/** Distanze dal Sole e dalla Terra (UA) e magnitudine apparente. */
export function smallState(b: SmallBody, t: number) {
  const s = smallHelioAU(b, t);
  const E = A.HelioVector(A.Body.Earth, new Date(t));
  const d: V3 = [s[0] - E.x, s[1] - E.y, s[2] - E.z];
  const r = Math.hypot(...s), delta = Math.hypot(...d);
  let mag: number;
  if (b.comet) mag = (b.M1 ?? 15) + 5 * Math.log10(delta) + (b.K1 ?? 10) * Math.log10(r);
  else {
    // angolo di fase Sole–asteroide–Terra
    const al = Math.acos(Math.max(-1, Math.min(1, (s[0] * (s[0] - E.x) + s[1] * (s[1] - E.y) + s[2] * (s[2] - E.z)) / (r * delta))));
    const p1 = Math.exp(-3.33 * Math.tan(al / 2) ** 0.63), p2 = Math.exp(-1.87 * Math.tan(al / 2) ** 1.22), G = b.G ?? 0.15;
    mag = (b.H ?? 10) + 5 * Math.log10(r * delta) - 2.5 * Math.log10((1 - G) * p1 + G * p2);
  }
  return { r, delta, mag };
}

export const jdToMs = (jd: number) => (jd - JD_UNIX) * 86400e3;
