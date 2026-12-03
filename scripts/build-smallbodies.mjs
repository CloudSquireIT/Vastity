// Comete e asteroidi del momento da NASA/JPL (Small-Body Database e Close Approach Data), per public/data/smallbodies.json.
//  - comete con perielio da 5 mesi fa a 14 mesi da oggi che arrivano almeno alla magnitudine 14 (telescopio);
//  - i 16 asteroidi più luminosi della fascia principale (Cerere, Vesta, Pallade…);
//  - passaggi ravvicinati di asteroidi alla Terra nei prossimi 60 giorni (entro 0,05 UA).
// Gli elementi sono eliocentrici, eclittica ed equinozio J2000 (come li fornisce JPL).
// Uso: node scripts/build-smallbodies.mjs   (lo esegue anche il workflow mensile «Data refresh» e la release)
import { writeFileSync } from 'node:fs';
import * as A from 'astronomy-engine';

const API = 'https://ssd-api.jpl.nasa.gov';
const JD_UNIX = 2440587.5;
const jdNow = Date.now() / 86400e3 + JD_UNIX;
const K = 0.01720209895; // costante gravitazionale di Gauss (rad/giorno)
const OBL = 23.4392911 * Math.PI / 180;

async function get(url) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url);
      if (r.ok) return await r.json();
      console.warn('HTTP', r.status, url);
    } catch (e) { console.warn(String(e)); }
    await new Promise((res) => setTimeout(res, 3000 * (i + 1)));
  }
  throw new Error('JPL non raggiungibile');
}
const q = (fields, kind, cdata, extra = '') =>
  `${API}/sbdb_query.api?fields=${fields.join(',')}&sb-kind=${kind}&sb-cdata=${encodeURIComponent(JSON.stringify(cdata))}${extra}`;
const rows = (j) => (j.data ?? []).map((r) => Object.fromEntries(j.fields.map((f, i) => [f, r[i]])));

// --- stessa meccanica orbitale dell'app (src/data/smallbodies.ts) --------------------------------
function helioEcl(el, jd) {
  const { e, q: qq, i, om, w, tp } = el;
  const dt = jd - tp;
  let r, nu;
  if (Math.abs(e - 1) < 1e-6) {
    const W = 3 * K * dt / Math.sqrt(2 * qq ** 3);
    const Y = Math.cbrt(W / 2 + Math.sqrt(W * W / 4 + 1));
    const s = Y - 1 / Y;
    nu = 2 * Math.atan(s); r = qq * (1 + s * s);
  } else if (e < 1) {
    const a = qq / (1 - e), M = K / a ** 1.5 * dt;
    const Mm = ((M % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI;
    let E = e > 0.8 ? Math.PI * Math.sign(Mm || 1) : Mm;
    for (let k = 0; k < 60; k++) { const d = (E - e * Math.sin(E) - Mm) / (1 - e * Math.cos(E)); E -= d; if (Math.abs(d) < 1e-12) break; }
    r = a * (1 - e * Math.cos(E));
    nu = 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2));
  } else {
    const a = qq / (e - 1), M = K / a ** 1.5 * dt;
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
function geo(el, jd) {
  const h = helioEcl(el, jd);
  const eq = [h[0], h[1] * Math.cos(OBL) - h[2] * Math.sin(OBL), h[1] * Math.sin(OBL) + h[2] * Math.cos(OBL)];
  const E = A.HelioVector(A.Body.Earth, new Date((jd - JD_UNIX) * 86400e3));
  const d = [eq[0] - E.x, eq[1] - E.y, eq[2] - E.z];
  return { r: Math.hypot(...h), delta: Math.hypot(...d), sun: [eq[0], eq[1], eq[2]], earth: [E.x, E.y, E.z] };
}
function mag(el, jd) {
  const g = geo(el, jd);
  if (el.M1 != null) return el.M1 + 5 * Math.log10(g.delta) + el.K1 * Math.log10(g.r);
  // asteroidi: sistema H-G
  const cosA = ((g.sun[0] - g.earth[0]) * g.sun[0] + (g.sun[1] - g.earth[1]) * g.sun[1] + (g.sun[2] - g.earth[2]) * g.sun[2]) / (g.r * g.delta);
  const al = Math.acos(Math.max(-1, Math.min(1, cosA)));
  const p1 = Math.exp(-3.33 * Math.tan(al / 2) ** 0.63), p2 = Math.exp(-1.87 * Math.tan(al / 2) ** 1.22);
  const G = el.G ?? 0.15;
  return el.H + 5 * Math.log10(g.r * g.delta) - 2.5 * Math.log10((1 - G) * p1 + G * p2);
}
/** Magnitudine e data del massimo nei prossimi 400 giorni (e magnitudine di oggi). */
function peak(el) {
  let best = { jd: jdNow, m: 99 };
  for (let d = -30; d <= 400; d += 1) { const m = mag(el, jdNow + d); if (m < best.m) best = { jd: jdNow + d, m }; }
  return { now: +mag(el, jdNow).toFixed(1), peakMag: +best.m.toFixed(1), peakJd: +best.jd.toFixed(2) };
}

const num = (v) => (v == null || v === '' ? null : +v);
const clean = (s) => String(s).trim().replace(/\s+/g, ' ');

// --- comete -----------------------------------------------------------------------------------
const cj = await get(q(['full_name', 'e', 'q', 'i', 'om', 'w', 'tp', 'epoch', 'M1', 'K1'], 'c',
  { AND: [`tp|RG|${(jdNow - 150).toFixed(1)}|${(jdNow + 430).toFixed(1)}`, 'q|LT|5', 'M1|LT|15'] }));
const comets = [];
for (const c of rows(cj)) {
  const el = { e: num(c.e), q: num(c.q), i: num(c.i), om: num(c.om), w: num(c.w), tp: num(c.tp), M1: num(c.M1), K1: num(c.K1) ?? 10 };
  if ([el.e, el.q, el.i, el.om, el.w, el.tp, el.M1].some((v) => v == null || !isFinite(v))) continue;
  const p = peak(el);
  if (p.peakMag > 14) continue;
  comets.push({ id: clean(c.full_name).replace(/[^A-Za-z0-9/-]+/g, '_'), name: clean(c.full_name), ...el, epoch: num(c.epoch), ...p });
}
comets.sort((a, b) => a.peakMag - b.peakMag);

// --- asteroidi più luminosi -----------------------------------------------------------------------
const aj = await get(q(['full_name', 'e', 'q', 'i', 'om', 'w', 'tp', 'epoch', 'H', 'G'], 'a', { AND: ['H|LT|7', 'q|LT|5'] }));
const asteroids = rows(aj).map((a) => {
  const el = { e: num(a.e), q: num(a.q), i: num(a.i), om: num(a.om), w: num(a.w), tp: num(a.tp), H: num(a.H), G: num(a.G) ?? 0.15 };
  return { id: clean(a.full_name).replace(/[^A-Za-z0-9/-]+/g, '_'), name: clean(a.full_name), ...el, epoch: num(a.epoch), ...peak(el) };
}).filter((a) => [a.e, a.q, a.i, a.om, a.w, a.tp, a.H].every((v) => v != null && isFinite(v)))
  .sort((a, b) => a.H - b.H).slice(0, 16);

// --- passaggi ravvicinati ---------------------------------------------------------------------------
const cad = await get(`${API}/cad.api?date-min=now&date-max=%2B60&dist-max=0.05&sort=date&fullname=true`);
const approaches = (cad.data ?? []).map((r) => Object.fromEntries(cad.fields.map((f, i) => [f, r[i]])))
  .map((a) => ({ name: clean(a.fullname ?? a.des), t: Date.parse(a.cd.replace(/-(\w{3})-/, ' $1 ') + ' UTC'), au: +a.dist, kms: +a.v_rel, H: num(a.h) }))
  .filter((a) => isFinite(a.t));

const out = { t: new Date().toISOString(), source: 'NASA/JPL SBDB, CAD', comets: comets.slice(0, 24), asteroids, approaches };
writeFileSync(new URL('../public/data/smallbodies.json', import.meta.url), JSON.stringify(out));
console.log(`comete ${out.comets.length}, asteroidi ${asteroids.length}, passaggi ravvicinati ${approaches.length}`);
for (const c of out.comets.slice(0, 8)) console.log(' ', c.name, 'oggi', c.now, 'massimo', c.peakMag, new Date((c.peakJd - JD_UNIX) * 86400e3).toISOString().slice(0, 10));
for (const a of asteroids.slice(0, 5)) console.log(' ', a.name, 'oggi', a.now);
