// Pianificatore di astrofotografia (dentro «Stanotte»): finestra di buio vero, ore senza Luna,
// quando il centro della Via Lattea è più alto, i soggetti migliori da fotografare e i tempi di posa
// massimi per avere stelle puntiformi con le focali più comuni.
import { A, eqjToHor, nightWindow, observer } from '../astro/astro';
import { messier, messierName, radecToVec } from '../data/catalog';
import { ObjRef } from './objects';
import { state } from '../state';

/** Soggetti fotogenici (Messier e Caldwell): nebulose, galassie e ammassi che rendono anche con focali brevi. */
const PHOTO_TARGETS = ['M31', 'M42', 'M45', 'M8', 'M16', 'M20', 'M17', 'M27', 'M33', 'M51', 'M101', 'M81', 'M13', 'M44', 'C20', 'C49', 'C33', 'C14'];
/** Centro galattico (Sagittario A*). */
const GC: [number, number] = [266.405, -28.936];

export interface Interval { start: Date; end: Date }
export interface PhotoTarget { ref: ObjRef; name: string; when: Date; alt: number; az: number }
export interface AstroPlan {
  /** notte astronomica (Sole sotto −18°), o null se stanotte non c'è buio completo */
  dark: Interval | null;
  /** buio completo e Luna sotto l'orizzonte: l'intervallo più lungo */
  moonless: Interval | null;
  moonIllum: number;
  milkyWay: { when: Date; alt: number; az: number } | null;
  targets: PhotoTarget[];
  /** tempo massimo (s) per stelle puntiformi, sensore full frame, regola NPF semplificata */
  exposures: { focal: number; seconds: number }[];
  iso: number;
}

export function computeAstroPlan(now = new Date()): AstroPlan {
  const obs = observer();
  let win = nightWindow(now);
  if (win.dawn && win.dawn.getTime() < now.getTime()) win = nightWindow(new Date(now.getTime() + 12 * 3600e3));
  const sunAlt = (d: Date) => { const e = A.Equator(A.Body.Sun, d, obs, true, true); return A.Horizon(d, obs, e.ra, e.dec).altitude; };
  const moonAlt = (d: Date) => { const e = A.Equator(A.Body.Moon, d, obs, true, true); return A.Horizon(d, obs, e.ra, e.dec, 'normal').altitude; };

  // campioni ogni 5 minuti dal tramonto all'alba
  const from = (win.sunset ?? win.dusk ?? now).getTime();
  const to = win.dawn ? win.dawn.getTime() + 3600e3 : from + 14 * 3600e3;
  const samples: { t: number; dark: boolean; moonDown: boolean }[] = [];
  for (let t = Math.max(from, now.getTime() - 300e3); t <= to; t += 300e3) {
    const d = new Date(t);
    samples.push({ t, dark: sunAlt(d) < -18, moonDown: moonAlt(d) < -0.5 });
  }
  const longest = (ok: (s: typeof samples[number]) => boolean): Interval | null => {
    let best: Interval | null = null, cur: number | null = null;
    for (let i = 0; i <= samples.length; i++) {
      const s = samples[i];
      if (s && ok(s)) { if (cur == null) cur = s.t; continue; }
      if (cur != null) {
        const end = samples[i - 1].t;
        if (!best || end - cur > best.end.getTime() - best.start.getTime()) best = { start: new Date(cur), end: new Date(end) };
        cur = null;
      }
    }
    return best && best.end.getTime() - best.start.getTime() >= 15 * 60e3 ? best : null;
  };
  const dark = longest((s) => s.dark);
  const moonless = longest((s) => s.dark && s.moonDown);
  const window = moonless ?? dark;

  // quando un punto del cielo è più alto nella finestra migliore
  const highest = (dir: [number, number, number]) => {
    let best = { when: new Date(), alt: -90, az: 0 };
    if (!window) return best;
    for (let t = window.start.getTime(); t <= window.end.getTime(); t += 600e3) {
      const d = new Date(t), hz = eqjToHor(dir, d);
      if (hz.alt > best.alt) best = { when: d, alt: hz.alt, az: hz.az };
    }
    return best;
  };
  const mw = highest(radecToVec(GC[0], GC[1]));
  const targets: PhotoTarget[] = [];
  for (const id of PHOTO_TARGETS) {
    const m = messier.find((x) => x.id === id);
    if (!m) continue;
    const r = highest(radecToVec(m.ra, m.dec));
    if (r.alt >= 30) targets.push({ ref: { kind: 'messier', id }, name: messierName(m), when: r.when, alt: r.alt, az: r.az });
  }
  targets.sort((a, b) => b.alt - a.alt);

  // regola NPF semplificata (pixel da ~4,3 µm, f/2.8): t ≈ (35·N + 30·p) / f, poi corretta per la declinazione
  // del soggetto (le stelle vicine al polo scorrono più piano)
  const dec = mw.alt > 10 ? GC[1] : 0;
  const npf = (f: number) => Math.max(1, Math.round(((35 * 2.8 + 30 * 4.3) / f) / Math.max(0.35, Math.cos(dec * Math.PI / 180))));
  const b = state.settings.bortle;
  return {
    dark, moonless,
    moonIllum: A.Illumination(A.Body.Moon, window?.start ?? now).phase_fraction,
    milkyWay: mw.alt > 10 ? mw : null,
    targets: targets.slice(0, 4),
    exposures: [14, 20, 24, 35, 50].map((f) => ({ focal: f, seconds: npf(f) })),
    iso: b <= 4 ? 3200 : b <= 6 ? 1600 : 800,
  };
}
