// Render 3D degli oggetti del profondo cielo:
// - galassie come dischi procedurali inclinati nel loro vero piano (riconoscibili da lontano),
//   che sfumano nelle particelle quando ci si entra;
// - buchi neri (ombra, anello di fotoni, disco di accrescimento), quasar con getti, pulsar con fasci.
import * as THREE from 'three';
import { DeepObject, deepObjects } from '../data/deep';
import { galaxyPhotos, radecToVec } from '../data/catalog';
import { inView, managedTexture, texNeed } from '../core/textures';
import { blankTexture } from '../core/textures';

const LY_PC = 1 / 3.26156;

const NOISE = /* glsl */ `
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * n2(p); p = p * 2.03 + 17.0; a *= 0.5; } return s; }
`;

// ----------------------------------------------------------------------------- galassie
const galVert = /* glsl */ `
uniform vec3 uObs;
uniform vec3 uCenter;
uniform vec3 uA;
uniform vec3 uB;
uniform float uR;
uniform float uMinCos;
varying vec2 vP;
void main() {
  vP = (uv - 0.5) * 2.0 * 1.25;
  vec3 off = (uA * vP.x + uB * vP.y) * uR;
  // profondità: da angolazioni radenti il disco si inclina un po' verso chi guarda, così non diventa
  // mai una lama piatta (rapporto apparente minimo uMinCos) e resta leggibile come un render 3D
  if (uMinCos > 0.0) {
    vec3 n = normalize(cross(uA, uB));
    vec3 f = normalize(uCenter - uObs);
    float c = dot(n, f);
    if (abs(c) < uMinCos) {
      vec3 m = cross(n, f);
      float lm = length(m);
      if (lm > 1e-5) {
        m /= lm;
        float d = acos(clamp(abs(c), 0.0, 1.0)) - acos(uMinCos);
        float sgn = sign(dot(cross(m, n), f) * (c == 0.0 ? 1.0 : c));
        float a = d * sgn;
        off = off * cos(a) + cross(m, off) * sin(a) + m * dot(m, off) * (1.0 - cos(a));
      }
    }
  }
  vec3 p = uCenter + off;
  vec3 rel = p - uObs;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(normalize(rel) * 1000.0, 1.0);
}
`;

const galFrag = /* glsl */ `
uniform float uShape;   // 0 spirale, 1 barrata, 2 ellittica, 3 lenticolare, 4 irregolare, 5 anello
uniform float uArms;
uniform float uSeed;
uniform float uK;
uniform float uSpin;
uniform vec3 uTint;
uniform sampler2D uMap;
uniform float uUseMap;  // 1 = render fotografico (texture reale di una galassia vista di fronte)
uniform float uMirror;
uniform float uRot;
uniform float uBright;
uniform float uPhoto;
varying vec2 vP;
${NOISE}
void main() {
  float r = length(vP);
  if (r > 1.25) discard;
  if (uUseMap > 0.5) {
    // galassia vista da fuori come nelle foto: texture reale ruotata nel piano del disco
    float a = uRot + uSpin;
    vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * vec2(vP.x * uMirror, vP.y);
    vec2 uv = 0.5 + q * (0.5 / 1.12);
    float lent = (uShape > 2.5 && uShape < 3.5 && uPhoto < 0.5) ? 1.0 : 0.0;
    vec3 c = texture2D(uMap, uv, lent * 3.0).rgb;
    // lenticolari: disco liscio e caldo, senza bracci evidenti
    float l = dot(c, vec3(0.33, 0.5, 0.17));
    c = mix(c, vec3(l) * vec3(1.05, 0.95, 0.82), lent * 0.75);
    c *= mix(vec3(1.0), uTint, 0.5 * (1.0 - uPhoto));
    // esposizione morbida: colori della foto senza bruciare il nucleo
    // foto reali: un po' più di saturazione e contrasto, come nei render astronomici
    float lp = dot(c, vec3(0.3, 0.55, 0.15));
    c = mix(c, max(mix(vec3(lp), c, 1.25), 0.0), uPhoto);
    c = 1.0 - exp(-c * mix(1.35, 1.9, uPhoto));
    float edge = 1.0 - smoothstep(1.0, 1.2, r);
    gl_FragColor = vec4(c * edge * uK * uBright, 1.0);
    return;
  }
  float th = atan(vP.y, vP.x) + uSpin;
  vec2 q = vec2(cos(th), sin(th)) * r;
  vec3 warm = vec3(1.0, 0.82, 0.58);
  vec3 blue = vec3(0.55, 0.7, 1.0) * uTint;
  vec3 pink = vec3(1.0, 0.38, 0.6);
  vec3 col = vec3(0.0);
  float edge = 1.0 - smoothstep(0.85, 1.22, r);
  if (uShape > 1.5 && uShape < 2.5) {
    // ellittica: alone liscio, più caldo al centro
    float I = exp(-pow(r / 0.42, 0.9) * 2.4);
    col = mix(warm * 0.9, warm, I) * I * 1.6 + warm * exp(-r * r / 0.004) * 1.5;
  } else if (uShape > 3.5 && uShape < 4.5) {
    // irregolare: nubi di stelle e regioni di formazione
    float n = fbm(q * 3.0 + uSeed);
    float I = exp(-r * 2.4) * smoothstep(0.35, 0.75, n + 0.25 * (1.0 - r));
    col = mix(blue, vec3(1.0, 0.92, 0.85), 0.4) * I * 1.4;
    col += pink * smoothstep(0.72, 0.85, fbm(q * 9.0 - uSeed)) * exp(-r * 2.0) * 0.8;
  } else if (uShape > 4.5) {
    // anello: nucleo e un anello di stelle giovani blu
    float ring = exp(-pow((r - 0.72) / 0.08, 2.0)) * (0.65 + 0.5 * fbm(q * 6.0 + uSeed));
    col = blue * ring * 1.5 + pink * ring * smoothstep(0.6, 0.8, fbm(q * 12.0)) * 0.6;
    col += warm * exp(-r * r / 0.01) * 1.6;
  } else {
    // spirali (anche barrate e lenticolari)
    float lr = log(r + 0.04);
    float pitch = 0.32;
    float arms = max(uArms, 1.0);
    float phase = arms * (th - lr / pitch);
    float warp = fbm(q * 4.0 + uSeed) * 1.4;
    float arm = pow(0.5 + 0.5 * cos(phase + warp), 5.0);
    float dust = pow(0.5 + 0.5 * cos(phase + warp - 0.85), 9.0);
    float disk = exp(-r / 0.42);
    float lent = uShape > 2.5 ? 1.0 : 0.0;
    float armK = mix(1.0, 0.15, lent);
    float bulge = exp(-r * r / 0.02) * 1.4 + exp(-r / 0.09) * 0.6;
    float bar = 0.0;
    if (uShape > 0.5 && uShape < 1.5) bar = exp(-(q.x * q.x / 0.055 + q.y * q.y / 0.005)) * 0.9;
    float detail = 0.75 + 0.5 * fbm(q * 14.0 + uSeed);
    vec3 starlight = mix(warm, blue, smoothstep(0.05, 0.45, r));
    col = starlight * disk * (0.35 + armK * arm * 1.7) * detail;
    col *= 1.0 - dust * 0.75 * smoothstep(0.08, 0.3, r) * armK;
    col *= 1.0 - lent * 0.8 * exp(-pow(q.y / 0.035, 2.0)) * step(0.06, abs(q.x));
    col += warm * (bulge + bar) * 1.1;
    float hii = smoothstep(0.8, 0.92, fbm(q * 18.0 + uSeed * 3.0)) * arm * armK * smoothstep(0.1, 0.3, r);
    col += pink * hii * 1.8;
  }
  gl_FragColor = vec4(col * edge * uK * 1.8, 1.0);
}
`;

// strato "di taglio": spessore del disco, banda di polvere e rigonfiamento quando la galassia è vista di profilo
const edgeVert = /* glsl */ `
uniform vec3 uObs;
uniform vec3 uCenter;
uniform vec3 uN;
uniform float uR;
varying vec2 vP;
varying float vCos;
void main() {
  vP = (uv - 0.5) * 2.0;
  vec3 f = normalize(uCenter - uObs);
  vec3 m = cross(uN, f);
  float lm = length(m);
  m = lm > 1e-4 ? m / lm : normalize(cross(f, vec3(0.0, 0.0, 1.0)));
  vec3 u = normalize(cross(f, m));
  vCos = dot(uN, f);
  vec3 p = uCenter + (m * vP.x * 1.2 + u * vP.y * 0.42) * uR;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(normalize(p - uObs) * 1000.0, 1.0);
}
`;
const edgeFrag = /* glsl */ `
uniform float uK;
uniform float uShape;
uniform float uSeed;
uniform vec3 uTint;
uniform sampler2D uMap;
uniform float uUseMap;
uniform float uRef;
varying vec2 vP;
varying float vCos;
${NOISE}
void main() {
  float X = vP.x * 1.2, Y = vP.y * 0.42;
  float ax = abs(X);
  if (ax > 1.2) discard;
  // bordi del rettangolo sfumati: l'alone non deve mai finire con un taglio dritto (sembrava incollato)
  float soft = (1.0 - smoothstep(0.22, 0.41, abs(Y))) * (1.0 - smoothstep(0.98, 1.19, ax));
  if (uUseMap > 0.5) {
    // foto reale del profilo della galassia
    // la banda di polvere sta dal lato del disco più vicino: attraversando il piano della galassia passa
    // dall'altra parte (la foto è come la si vede dalla Terra, lato uRef)
    float fy = (vCos * uRef >= 0.0) ? 1.0 : -1.0;
    vec3 c = texture2D(uMap, vec2(vP.x * 0.5 + 0.5, vP.y * fy * 0.5 + 0.5)).rgb;
    // la foto è in sRGB: si riporta a luce lineare (colori e alone come nella foto, non lavati e grigi),
    // poi esposizione morbida perché il disco luminoso non diventi una lama bianca piatta
    c = pow(c, vec3(2.0));
    float l = dot(c, vec3(0.3, 0.55, 0.15));
    c = max(mix(vec3(l), c, 1.15), 0.0);
    c = 1.0 - exp(-c * 2.2);
    gl_FragColor = vec4(c * soft * uK, 1.0);
    return;
  }
  float lent = uShape > 2.5 ? 1.0 : 0.0;
  // spessore apparente: il disco sottile più la sua proiezione per l'inclinazione residua
  float h = mix(0.06, 0.1, lent) + abs(vCos) * 0.25 * (1.0 - smoothstep(0.0, 1.0, ax));
  float mott = 0.7 + 0.6 * fbm(vec2(X * 9.0, Y * 30.0) + uSeed);
  float disk = exp(-ax / mix(0.45, 0.38, lent)) * exp(-pow(Y / h, 2.0)) * mott;
  float bulgeR = mix(0.16, 0.24, lent);
  float bulge = exp(-(X * X + Y * Y * 2.2) / (bulgeR * bulgeR)) * 1.1 + exp(-(X * X + Y * Y) / 0.0025) * 0.9;
  vec3 warm = vec3(1.0, 0.84, 0.62);
  vec3 blue = vec3(0.62, 0.74, 1.0) * uTint;
  vec3 col = mix(warm, blue, smoothstep(0.08, 0.6, ax)) * disk * 2.4 + warm * bulge;
  // banda di polvere: scura, sottile, un po' spostata verso il lato più vicino e frastagliata
  float laneY = sign(vCos + 1e-4) * h * 0.25;
  float laneW = h * mix(0.38, 0.28, lent) * (0.8 + 0.4 * fbm(vec2(X * 14.0, 3.0) + uSeed));
  float lane = exp(-pow((Y - laneY) / laneW, 2.0)) * smoothstep(0.03, 0.14, ax) * (1.0 - smoothstep(0.85, 1.15, ax));
  col *= 1.0 - 0.88 * lane;
  gl_FragColor = vec4(col * soft * uK, 1.0);
}
`;

// alone del nucleo sempre rivolto verso l'osservatore (dà volume anche di taglio)
const coreVert = /* glsl */ `
uniform vec3 uObs;
uniform vec3 uCenter;
uniform float uR;
varying vec2 vP;
void main() {
  vP = (uv - 0.5) * 2.0;
  vec3 rel = uCenter - uObs;
  vec3 f = normalize(rel);
  vec3 up = abs(f.z) < 0.95 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
  vec3 right = normalize(cross(f, up));
  vec3 u2 = cross(right, f);
  vec3 p = uCenter + (right * vP.x + u2 * vP.y) * uR;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(normalize(p - uObs) * 1000.0, 1.0);
}
`;
const coreFrag = /* glsl */ `
uniform float uK;
uniform vec3 uColor;
varying vec2 vP;
void main() {
  float r2 = dot(vP, vP);
  if (r2 > 1.0) discard;
  float f = exp(-r2 * 7.0) * 0.9 + exp(-r2 * 40.0) * 0.8;
  gl_FragColor = vec4(uColor * f * uK, 1.0);
}
`;


// stelle risolte: da vicino una galassia senza modello 3D proprio (nane, ellittiche...) diventa un insieme di stelle
const resVert = /* glsl */ `
attribute vec3 color;
attribute float size;
uniform vec3 uObs;
uniform vec3 uCenter;
uniform vec3 uA;
uniform vec3 uB;
uniform vec3 uN;
uniform float uR;
uniform float uPix;
uniform float uK;
varying vec3 vC;
void main() {
  vec3 p = uCenter + (uA * position.x + uB * position.y + uN * position.z) * uR;
  vec3 rel = p - uObs;
  float d = length(rel);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(rel / d * 1000.0, 1.0);
  float s = size * uR;
  float px = s / d * uPix;
  float a = smoothstep(s * 0.5, s * 3.0, d);
  if (px < 1.3) { a *= px * px / 1.69; px = 1.3; }
  if (px > 48.0) { a *= 48.0 / px; px = 48.0; }
  gl_PointSize = px;
  vC = color * a * uK;
}
`;
const resFrag = /* glsl */ `
varying vec3 vC;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  float r2 = dot(p, p) * 4.0;
  if (r2 > 1.0) discard;
  gl_FragColor = vec4(vC * (exp(-r2 * 5.0) - 0.007), 1.0);
}
`;

/** Stelle di una galassia in coordinate unitarie (raggio 1), secondo la forma. */
function resolvedStars(shape: string, seed: number, n: number) {
  let t = seed * 2654435761 >>> 0;
  const r = () => { t = (t + 0x6d2b79f5) >>> 0; let x = Math.imul(t ^ (t >>> 15), 1 | t); x ^= x + Math.imul(x ^ (x >>> 7), 61 | x); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  const g = () => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const pos: number[] = [], col: number[] = [], size: number[] = [];
  const sph = shape === 'elliptical' || shape === 'lenticular';
  const irr = shape === 'irregular';
  const clumps = Array.from({ length: 14 }, () => [g() * 0.35, g() * 0.3, g() * 0.08]);
  for (let i = 0; i < n; i++) {
    let x: number, y: number, z: number, c: number[];
    if (sph || (!irr && r() < 0.2)) {
      // profilo di de Vaucouleurs: densissimo al centro, alone esteso
      const rad = Math.min(1.05, 0.1 * Math.pow(-Math.log(1 - r() * 0.9995), 1.45) * (sph ? 1 : 0.35));
      const cz = r() * 2 - 1, ph = r() * Math.PI * 2, s = Math.sqrt(1 - cz * cz);
      x = rad * s * Math.cos(ph); y = rad * s * Math.sin(ph) * (sph ? 0.85 : 1); z = rad * cz * (shape === 'lenticular' ? 0.35 : 0.7);
      const k = 0.55 + r() * 0.6;
      c = r() < 0.08 ? [1.0 * k, 0.72 * k, 0.5 * k] : [1.0 * k, 0.88 * k, 0.72 * k];
    } else if (irr && r() < 0.55) {
      const cl = clumps[Math.floor(r() * clumps.length)];
      x = cl[0] + g() * 0.09; y = cl[1] + g() * 0.09; z = cl[2] + g() * 0.05;
      const k = 0.6 + r() * 0.7;
      c = r() < 0.12 ? [1.1 * k, 0.5 * k, 0.62 * k] : [0.78 * k, 0.86 * k, 1.0 * k];
    } else {
      const rad = Math.min(1.05, -Math.log(1 - r() * 0.99) * (irr ? 0.3 : 0.24));
      const ph = r() * Math.PI * 2;
      x = rad * Math.cos(ph); y = rad * Math.sin(ph); z = g() * (irr ? 0.1 : 0.025);
      const k = 0.5 + r() * 0.6;
      c = r() < 0.05 ? [1.1 * k, 0.48 * k, 0.6 * k] : r() < 0.5 ? [0.75 * k, 0.84 * k, 1.0 * k] : [1.0 * k, 0.93 * k, 0.84 * k];
    }
    pos.push(x, y, z); col.push(c[0], c[1], c[2]);
    size.push((0.0018 + Math.pow(r(), 3) * 0.006) * (sph ? 1 : 1.2));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('size', new THREE.Float32BufferAttribute(size, 1));
  return geo;
}

// ----------------------------------------------------------------------------- oggetti esotici
const exoticFrag = /* glsl */ `
uniform float uKind;   // 0 buco nero, 1 quasar, 2 pulsar
uniform float uTime;
uniform float uK;
uniform float uSeed;
uniform sampler2D uVid;
uniform float uPal;     // 0 = colori originali NASA, 1 = tavolozza uPalA→uPalB→uPalC
uniform vec3 uPalA;
uniform vec3 uPalB;
uniform vec3 uPalC;
uniform float uRoll;
uniform float uFlip;
uniform float uScale;
varying vec2 vP;
${NOISE}
void main() {
  vec2 p = vP;
  float r = length(p);
  if (r > 1.0) discard;
  vec3 col = vec3(0.0);
  float occ = 0.0;
  if (uKind < 1.5) {
    // Disco di accrescimento dalla simulazione NASA/Goddard (J. Schnittman): video in loop, ricolorato
    // per ogni buco nero. Il video è in rosso→arancio→giallo: il rosso dà la luminosità, il rapporto
    // verde/rosso la temperatura, che si rimappa sulla tavolozza dell'oggetto.
    vec2 q = vec2(p.x * uFlip, p.y);
    q = mat2(cos(uRoll), sin(uRoll), -sin(uRoll), cos(uRoll)) * q / uScale;
    vec2 tuv = q * 0.5 + 0.5;
    vec3 v = vec3(0.0);
    if (tuv.x > 0.0 && tuv.x < 1.0 && tuv.y > 0.0 && tuv.y < 1.0) v = texture2D(uVid, tuv).rgb;
    v = max(vec3(0.0), (v - 0.035) / 0.965);                 // nero del video, senza rumore di compressione
    float I = v.r;
    float heat = clamp(v.g / max(v.r, 0.02), 0.0, 1.0);
    vec3 tone = mix(uPalA, uPalB, smoothstep(0.05, 0.75, heat));
    tone = mix(tone, uPalC, smoothstep(0.7, 1.0, heat));
    col = uPal < 0.5 ? v : tone * I * (0.9 + 0.5 * heat);
    col *= 1.0 - smoothstep(0.86, 1.0, r);
    // l'ombra copre le stelle dietro (tranne dove il disco le passa davanti)
    float lr = length(q - vec2(0.006, 0.011));
    float shadow = 1.0 - smoothstep(0.145, 0.165, lr);
    occ = shadow * (1.0 - min(1.0, I * 2.5));
    if (uKind > 0.5) {
      // quasar: nucleo accecante e getti relativistici perpendicolari al disco
      float jet = exp(-pow(q.x / (0.018 + abs(q.y) * 0.05), 2.0)) * smoothstep(1.0, 0.12, abs(q.y)) * smoothstep(0.08, 0.2, abs(q.y));
      col += vec3(0.6, 0.75, 1.0) * jet * 1.3 * (0.7 + 0.3 * fbm(vec2(q.y * 10.0 - uTime * 2.0, 0.0)));
      col += vec3(1.0, 0.95, 0.9) * exp(-dot(q, q) / 0.0012) * 1.2 * (1.0 - shadow * 0.5);
    }
  } else {
    // pulsar: stella di neutroni e due fasci rotanti
    float a = uTime * 3.0;
    vec2 dir = vec2(cos(a), sin(a) * 0.35);
    float along = dot(p, normalize(dir));
    float perp = length(p - normalize(dir) * along);
    float beam = exp(-pow(perp / (0.015 + abs(along) * 0.12), 2.0)) * smoothstep(1.0, 0.05, abs(along));
    col = vec3(0.6, 0.8, 1.0) * beam * 1.2;
    col += vec3(0.8, 0.9, 1.0) * exp(-r * r / 0.0015) * 2.5 + vec3(0.4, 0.55, 1.0) * exp(-r * 6.0) * 0.4;
    col += vec3(0.3, 0.6, 0.9) * fbm(p * 5.0 + uTime * 0.05) * exp(-r * 2.5) * 0.25;
  }
  // l'ombra del buco nero copre davvero le stelle dietro (alfa premoltiplicato)
  gl_FragColor = vec4(col * uK, occ * uK);
}
`;

// ----------------------------------------------------------------------------- aspetto dei buchi neri
// Tutti usano la stessa simulazione NASA, con uno schema fisso: i supermassicci condividono colori
// originali e proporzioni; i buchi neri stellari e il quasar hanno ciascuno la propria tavolozza
// (6 varianti in tutto), un'inclinazione sul cielo e, a volte, il disco che gira nell'altro verso.
type BhLook = { pal: 0 | 1; a?: [number, number, number]; b?: [number, number, number]; c?: [number, number, number]; roll: number; flip: 1 | -1; scale: number };
const SUPERMASSIVE: BhLook = { pal: 0, roll: 0, flip: 1, scale: 1 };
const BH_LOOKS: Record<string, BhLook> = {
  sgra: SUPERMASSIVE,
  m87bh: SUPERMASSIVE,
  // Cygnus X-1: gas caldissimo strappato a una supergigante blu, brilla nei raggi X
  cygx1: { pal: 1, a: [0.1, 0.3, 1.0], b: [0.45, 0.75, 1.0], c: [0.92, 0.97, 1.0], roll: 0.35, flip: -1, scale: 0.86 },
  // V404 Cygni: esplosioni violente, magenta e viola
  v404: { pal: 1, a: [0.45, 0.05, 0.6], b: [1.0, 0.3, 0.75], c: [1.0, 0.86, 0.95], roll: -0.3, flip: 1, scale: 0.8 },
  // Gaia BH3: il più massiccio tra gli stellari, oro
  gaiabh3: { pal: 1, a: [0.55, 0.3, 0.02], b: [1.0, 0.78, 0.25], c: [1.0, 0.97, 0.82], roll: 0.18, flip: -1, scale: 0.9 },
  // Gaia BH1: dormiente, un disco tenue verde acqua
  gaiabh1: { pal: 1, a: [0.0, 0.25, 0.3], b: [0.2, 0.8, 0.75], c: [0.8, 1.0, 0.96], roll: -0.5, flip: 1, scale: 0.78 },
  // TON 618 (quasar): bianco abbagliante con riflessi azzurri
  ton618: { pal: 1, a: [0.35, 0.4, 0.75], b: [0.85, 0.9, 1.0], c: [1.0, 1.0, 1.0], roll: 0, flip: 1, scale: 1 },
};

let bhVideo: HTMLVideoElement | null = null;
const bhTex = { value: null as THREE.Texture | null };
/** Texture condivisa: prima la locandina (subito), poi il video quando parte davvero. */
function bhTexture() {
  if (bhTex.value) return bhTex;
  const poster = new THREE.TextureLoader().load('video/blackhole.jpg');
  poster.minFilter = THREE.LinearFilter; poster.generateMipmaps = false;
  bhTex.value = poster;
  return bhTex;
}
function bhPlay(on: boolean) {
  if (!on) { if (bhVideo && !bhVideo.paused) bhVideo.pause(); return; }
  if (!bhVideo) {
    const v = document.createElement('video');
    v.src = 'video/blackhole.mp4';
    v.loop = true; v.muted = true; v.playsInline = true; v.preload = 'auto';
    v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', ''); v.setAttribute('muted', '');
    v.addEventListener('playing', () => {
      if (bhTex.value instanceof THREE.VideoTexture) return;
      const t = new THREE.VideoTexture(v);
      t.minFilter = THREE.LinearFilter; t.generateMipmaps = false;
      bhTex.value = t;
    }, { once: true });
    bhVideo = v;
  }
  if (bhVideo.paused) bhVideo.play().catch(() => { /* niente autoplay (risparmio energetico): resta la locandina */ });
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.hidden) bhVideo?.pause(); });
function bhUniforms(id: string) {
  const L = BH_LOOKS[id] ?? SUPERMASSIVE;
  return {
    uVid: bhTexture(), uPal: { value: L.pal }, uRoll: { value: L.roll }, uFlip: { value: L.flip }, uScale: { value: L.scale },
    uPalA: { value: new THREE.Vector3(...(L.a ?? [1, 0.3, 0])) }, uPalB: { value: new THREE.Vector3(...(L.b ?? [1, 0.6, 0.2])) }, uPalC: { value: new THREE.Vector3(...(L.c ?? [1, 1, 0.9])) },
  };
}

interface GalaxyMesh { a: THREE.Vector3; b: THREE.Vector3; close: boolean; obj: DeepObject; center: THREE.Vector3; R: number; coreR: number; disk: THREE.Mesh; core: THREE.Mesh; hasParticles: boolean; edge: THREE.Mesh | null; normal: THREE.Vector3; spin: number; spinDir: number }
interface ExoticMesh { obj: DeepObject; center: THREE.Vector3; R: number; mesh: THREE.Mesh }

const SHAPES: Record<string, number> = { spiral: 0, barred: 1, elliptical: 2, lenticular: 3, irregular: 4, ring: 5 };
/** Foto reali di galassie viste di fronte (senza stelle in primo piano), usate come render da lontano. */
function galaxyMap(id: string, shape: string, seed: number): THREE.Texture | null {
  const own: Record<string, string> = { milkyway: 'gal_mw', m31g: 'gal_mw', m101g: 'gal_m101', m83g: 'gal_m83', ngc1300: 'gal_ngc1300', m33g: 'gal_m101', m51g: 'gal_m83', m81g: 'gal_mw' };
  if (own[id]) return managedTexture(own[id], false);
  if (shape === 'barred') return managedTexture(seed % 2 ? 'gal_ngc1300' : 'gal_mw', false);
  if (shape === 'spiral') return managedTexture(['gal_m101', 'gal_m83', 'gal_mw', 'gal_ngc1300'][seed % 4], false);
  if (shape === 'lenticular') return managedTexture('gal_m83', false);
  return null;
}

/** Galassie che hanno anche una versione a particelle (si dissolvono quando ci si entra). */
export const PARTICLE_GALAXIES = ['milkyway', 'm31g', 'm33g', 'lmc', 'smc'];

function diskBasis(o: DeepObject, galPlane?: { a: THREE.Vector3; b: THREE.Vector3 }, inclOverride?: number) {
  if (galPlane) return galPlane;
  const g = { ...o.galaxy!, incl: inclOverride ?? o.galaxy!.incl };
  const L = new THREE.Vector3(...radecToVec(o.ra, o.dec));
  const n0 = new THREE.Vector3(0, 0, 1).sub(L.clone().multiplyScalar(L.z)).normalize();
  // est sul cielo (angolo di posizione misurato da nord verso est, come nei cataloghi)
  const e0 = new THREE.Vector3().crossVectors(n0, L).normalize();
  const pa = (g.pa * Math.PI) / 180, incl = (g.incl * Math.PI) / 180;
  const a = n0.clone().multiplyScalar(Math.cos(pa)).add(e0.clone().multiplyScalar(Math.sin(pa)));
  const m = new THREE.Vector3().crossVectors(L, a);
  const normal = L.clone().multiplyScalar(Math.cos(incl)).add(m.multiplyScalar(Math.sin(incl))).normalize();
  const b = new THREE.Vector3().crossVectors(normal, a).normalize();
  return { a, b };
}

/**
 * Sistema di riferimento del disco di una galassia (centro, asse maggiore a, asse b nel disco, normale, raggio in pc),
 * lo stesso del render fotografico: serve a mettere le stelle 3D esattamente sopra la mappa.
 */
export function galaxyFrame(o: DeepObject) {
  const photo = galaxyPhotos[o.id];
  const inclPhoto = photo?.kind === 'face' ? photo.incl ?? Math.min(74, (Math.acos(Math.max(0.28, Math.min(1, photo.q))) * 180) / Math.PI) : photo?.kind === 'edge' ? 87 : undefined;
  const { a, b } = diskBasis(o, undefined, inclPhoto);
  return { center: deepCenterPc(o), a, b, n: new THREE.Vector3().crossVectors(a, b).normalize(), R: o.radiusLy * LY_PC };
}

/** Posizione (pc) di un oggetto del catalogo profondo; la Via Lattea usa il centro galattico. */
export function deepCenterPc(o: DeepObject, gc?: [number, number, number]): THREE.Vector3 {
  if (o.id === 'milkyway' && gc) return new THREE.Vector3(...gc);
  return new THREE.Vector3(...radecToVec(o.ra, o.dec)).multiplyScalar(o.ly * LY_PC);
}

export class DeepRenderer {
  group = new THREE.Group();
  galaxies: GalaxyMesh[] = [];
  exotics: ExoticMesh[] = [];
  clusters: ExoticMesh[] = [];
  /** Visibilità delle particelle (1 = piene) per le galassie che le hanno. */
  particleFactor: Record<string, number> = {};
  private obs = { value: new THREE.Vector3() };
  private time = { value: 0 };
  private tmp = new THREE.Vector3();
  /**
   * Risalto cinematografico del Gruppo Locale (0…1, usato dal filmato d'apertura): le galassie entro
   * ~6 milioni di anni luce non scendono sotto qualche pixel, così le nane attorno alla Via Lattea e ad
   * Andromeda si vedono anche da lontano. A 0 tutto torna in scala reale.
   */
  localBoost = 0;
  /** Stelle risolte della galassia (senza modello 3D proprio) più vicina. */
  private resolved = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
    vertexShader: resVert, fragmentShader: resFrag,
    uniforms: { uObs: { value: new THREE.Vector3() }, uCenter: { value: new THREE.Vector3() }, uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3() }, uN: { value: new THREE.Vector3() }, uR: { value: 1 }, uPix: { value: 1000 }, uK: { value: 0 } },
    blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true,
  }));
  private resolvedFor: GalaxyMesh | null = null;

  constructor(gc: [number, number, number], mwPlane: { a: THREE.Vector3; b: THREE.Vector3 }) {
    this.resolved.frustumCulled = false;
    this.resolved.renderOrder = 0.3;
    this.resolved.visible = false;
    this.group.add(this.resolved);
    const plane = new THREE.PlaneGeometry(1, 1, 24, 24);
    const quad = new THREE.PlaneGeometry(1, 1, 1, 1);
    let seed = 1;
    for (const o of deepObjects()) {
      if (o.type === 'galaxy' && o.galaxy) {
        const center = deepCenterPc(o, gc);
        const R = o.radiusLy * LY_PC;
        // foto reale: l'inclinazione è quella misurata sulla foto, così da Terra il render coincide con la foto
        const photo = o.id === 'milkyway' ? undefined : galaxyPhotos[o.id];
        const inclPhoto = photo?.kind === 'face' ? photo.incl ?? Math.min(74, (Math.acos(Math.max(0.28, Math.min(1, photo.q))) * 180) / Math.PI) : photo?.kind === 'edge' ? 87 : undefined;
        const { a, b } = diskBasis(o, o.id === 'milkyway' ? mwPlane : undefined, inclPhoto);
        const g = o.galaxy;
        const tint = new THREE.Color(...(g.tint ?? [1, 1, 1]));
        const map = photo?.kind === 'face' ? managedTexture('gal_' + o.id, false) : galaxyMap(o.id, g.shape, seed);
        const ownPhoto = photo?.kind === 'face' || ['milkyway', 'm101g', 'm83g', 'ngc1300'].includes(o.id);
        const disk = new THREE.Mesh(plane, new THREE.ShaderMaterial({
          vertexShader: galVert, fragmentShader: galFrag,
          uniforms: {
            uObs: this.obs, uCenter: { value: center }, uA: { value: a }, uB: { value: b }, uR: { value: R },
            uShape: { value: SHAPES[g.shape] }, uArms: { value: g.arms ?? 2 }, uSeed: { value: seed++ * 3.7 },
            uK: { value: 0 }, uSpin: { value: 0 }, uTint: { value: tint },
            uMap: { value: map ?? blankTexture }, uUseMap: { value: map ? 1 : 0 }, uMirror: { value: photo?.kind === 'face' ? -1 : ownPhoto ? 1 : seed % 2 ? -1 : 1 },
            uRot: { value: ownPhoto ? 0 : (seed * 2.399) % 6.283 }, uBright: { value: 1 }, uPhoto: { value: photo?.kind === 'face' ? 1 : 0 },
            // le galassie viste di taglio "vere" (profilo fotografato o catalogate di taglio) restano tali
            uMinCos: { value: o.id === 'milkyway' || o.id === 'm31g' || photo?.kind === 'edge' || (!photo && g.incl > 78) ? 0 : 0.5 },
          },
          blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide,
        }));
        disk.frustumCulled = false;
        disk.renderOrder = 0.2;
        const elliptical = g.shape === 'elliptical';
        const core = new THREE.Mesh(quad, new THREE.ShaderMaterial({
          vertexShader: coreVert, fragmentShader: coreFrag,
          uniforms: { uObs: this.obs, uCenter: { value: center }, uR: { value: R * (elliptical ? 0.9 : g.shape === 'lenticular' ? 0.75 : 0.25) }, uK: { value: 0 }, uColor: { value: new THREE.Color(1, 0.85, 0.62) } },
          blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true,
        }));
        core.frustumCulled = false;
        core.renderOrder = 0.25;
        this.group.add(disk, core);
        const normal = new THREE.Vector3().crossVectors(a, b).normalize();
        let edge: THREE.Mesh | null = null;
        // strato di taglio: procedurale, o la foto del profilo per le galassie di taglio
        if (photo?.kind !== 'face' && (['spiral', 'barred', 'lenticular'].includes(g.shape) || photo?.kind === 'edge')) {
          edge = new THREE.Mesh(quad, new THREE.ShaderMaterial({
            vertexShader: edgeVert, fragmentShader: edgeFrag,
            uniforms: {
              uObs: this.obs, uCenter: { value: center }, uN: { value: normal }, uR: { value: R }, uK: { value: 0 }, uShape: { value: SHAPES[g.shape] }, uSeed: { value: seed * 1.7 }, uTint: { value: tint },
              uMap: { value: photo?.kind === 'edge' ? managedTexture('gal_' + o.id, false) : blankTexture }, uUseMap: { value: photo?.kind === 'edge' ? 1 : 0 },
              uRef: { value: normal.dot(center) >= 0 ? 1 : -1 },
            },
            blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide,
          }));
          edge.frustumCulled = false;
          edge.renderOrder = 0.22;
          this.group.add(edge);
        }
        this.galaxies.push({ a, b, close: o.id === 'm31g', obj: o, center, R, coreR: (core.material as THREE.ShaderMaterial).uniforms.uR.value, disk, core, hasParticles: PARTICLE_GALAXIES.includes(o.id), edge, normal, spin: 0, spinDir: seed % 3 ? 1 : -1 });
      } else if (o.type === 'gc' || o.type === 'oc') {
        // bagliore d'insieme dell'ammasso: si dissolve quando le singole stelle si risolvono
        const center = deepCenterPc(o);
        const R = o.radiusLy * LY_PC;
        const core = new THREE.Mesh(quad, new THREE.ShaderMaterial({
          vertexShader: coreVert, fragmentShader: coreFrag,
          uniforms: { uObs: this.obs, uCenter: { value: center }, uR: { value: R * (o.type === 'gc' ? 0.5 : 0.8) }, uK: { value: 0 }, uColor: { value: o.type === 'gc' ? new THREE.Color(1, 0.86, 0.65) : new THREE.Color(0.7, 0.8, 1) } },
          blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true,
        }));
        core.frustumCulled = false;
        core.renderOrder = 0.3;
        this.group.add(core);
        this.clusters.push({ obj: o, center, R, mesh: core });
      } else if (o.type === 'blackhole' || o.type === 'quasar' || o.type === 'pulsar') {
        const center = deepCenterPc(o);
        const R = o.radiusLy * LY_PC * (o.type === 'pulsar' ? 4 : 1);
        const mesh = new THREE.Mesh(quad, new THREE.ShaderMaterial({
          vertexShader: coreVert, fragmentShader: exoticFrag,
          uniforms: {
            // posizione relativa calcolata in doppia precisione sulla CPU (distanze di decine di milioni di pc)
            uObs: { value: new THREE.Vector3() }, uCenter: { value: center.clone() }, uR: { value: R }, uTime: this.time, uK: { value: 0 },
            uKind: { value: o.type === 'blackhole' ? 0 : o.type === 'quasar' ? 1 : 2 }, uSeed: { value: seed++ },
            ...bhUniforms(o.id),
          },
          blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
          depthTest: false, depthWrite: false, transparent: true,
        }));
        mesh.frustumCulled = false;
        mesh.renderOrder = 2.5;
        this.group.add(mesh);
        this.exotics.push({ obj: o, center, R, mesh });
      }
    }
  }

  private lastTime = 0;
  private dirW = new THREE.Vector3();
  private rotW = new THREE.Matrix3();
  update(obsPc: THREE.Vector3, time: number, dim: number, spin: number, pixPerRad: number) {
    this.rotW.setFromMatrix4(this.group.matrixWorld);
    const dt = Math.min(0.1, Math.max(0, time - this.lastTime));
    this.lastTime = time;
    this.obs.value.copy(obsPc);
    this.time.value = time;
    let bestRes = Infinity, resG: GalaxyMesh | null = null, resK = 0;
    for (const g of this.galaxies) {
      const d = this.tmp.copy(g.center).sub(obsPc).length();
      // da lontano il render "fotografico", da vicino le particelle
      let far = g.hasParticles ? smooth(0.45 * g.R, 1.25 * g.R, d) : smooth(0.3 * g.R, 0.9 * g.R, d);
      // Andromeda: la mappa (Hubble PHAT + DSS) resta anche da vicino, sotto le stelle 3D; si assottiglia solo
      // quando si è quasi nel piano del disco, dove una superficie piatta diventerebbe una riga
      let nearM = 0;
      if (g.close) {
        const h = Math.abs(this.tmp.copy(obsPc).sub(g.center).dot(g.normal));
        nearM = smooth(2.2 * g.R, 0.6 * g.R, d);
        far = 1 - smooth(1.2 * g.R, 0.7 * g.R, d) * (1 - smooth(0.008 * g.R, 0.05 * g.R, h));
        this.tmp.copy(g.center).sub(obsPc);
      }
      let px = (g.R / d) * pixPerRad;
      let grow = 1;
      if (this.localBoost > 0 && g.center.length() < 1.9e6) {
        // Via Lattea grandissima, Andromeda e Triangolo ben riconoscibili, le nane almeno qualche pixel; da vicino
        // vale la dimensione vera (si prende la maggiore), così avvicinandosi le galassie non si rimpiccioliscono
        const minPx = g.obj.id === 'milkyway' ? 0.27 * pixPerRad : g.obj.id === 'm31g' ? 0.15 * pixPerRad : g.obj.id === 'm33g' ? 0.055 * pixPerRad : 11;
        const cap = g.obj.id === 'milkyway' || g.obj.id === 'm31g' ? 60 : 18;
        grow = 1 + (Math.min(cap, Math.max(1, minPx / Math.max(px, 1e-3))) - 1) * this.localBoost;
        px *= grow;
      }
      (g.disk.material as THREE.ShaderMaterial).uniforms.uR.value = g.R * grow;
      (g.core.material as THREE.ShaderMaterial).uniforms.uR.value = g.coreR * grow;
      if (g.edge) (g.edge.material as THREE.ShaderMaterial).uniforms.uR.value = g.R * grow;
      const visible = smooth(1.5, 6, px);
      // nel filmato d'apertura le nane del Gruppo Locale sono un po' più visibili
      // vicino a una galassia senza modello 3D: le sue stelle risolte prendono il posto del bagliore
      const nearR = g.hasParticles ? 0 : smooth(6 * g.R, 1.6 * g.R, d);
      if (nearR > 0 && d / g.R < bestRes) { bestRes = d / g.R; resG = g; resK = nearR; }
      const k = far * visible * dim * Math.max(g.obj.bright ?? 1, grow > 1 ? 0.6 * this.localBoost : 0) * (1 - 0.15 * nearM) * (1 - 0.4 * nearR); // da vicino il disco resta pieno (non trasparente) sotto le stelle risolte
      // quanto è "di taglio": il disco piatto lascia il posto allo strato con spessore e polveri
      const cosv = Math.abs(this.tmp.normalize().dot(g.normal));
      const tilted = (g.disk.material as THREE.ShaderMaterial).uniforms.uMinCos.value > 0;
      const edgeK = g.edge && !tilted ? smooth((g.edge.material as THREE.ShaderMaterial).uniforms.uUseMap.value > 0.5 ? 0.6 : 0.5, 0.12, cosv) : 0;
      if (g.edge) {
        (g.edge.material as THREE.ShaderMaterial).uniforms.uK.value = k * edgeK * ((g.edge.material as THREE.ShaderMaterial).uniforms.uUseMap.value > 0.5 ? 1.0 : 0.9);
        g.edge.visible = k * edgeK > 0.005;
      }
      const edgePhoto = !!g.edge && (g.edge.material as THREE.ShaderMaterial).uniforms.uUseMap.value > 0.5;
      (g.disk.material as THREE.ShaderMaterial).uniforms.uK.value = k * 0.95 * (1 - (edgePhoto ? 1 : 0.75) * edgeK);
      // ogni galassia ruota lentamente quando la si guarda da vicino (come la Via Lattea)
      if (g.obj.id !== 'milkyway' && !g.close) {
        const near = smooth(7 * g.R, 1.6 * g.R, d);
        g.spin += dt * 0.035 * near * g.spinDir;
      }
      (g.disk.material as THREE.ShaderMaterial).uniforms.uSpin.value = g.obj.id === 'milkyway' ? -spin : g.spin;
      // le foto di profilo hanno già il loro nucleo: il bagliore aggiunto lo trasformerebbe in una "stella" bianca
      (g.core.material as THREE.ShaderMaterial).uniforms.uK.value = k * 0.8 * (1 - (edgePhoto ? 0.97 : 0.45) * edgeK) * ((g.disk.material as THREE.ShaderMaterial).uniforms.uUseMap.value ? 0.35 : 1) * (1 - 0.7 * nearM) * (1 - 0.55 * nearR);
      g.disk.visible = g.core.visible = k > 0.005;
      // foto alla risoluzione che serve (la mappa copre ~2,2 raggi), solo se la galassia è nell'inquadratura
      const du = (g.disk.material as THREE.ShaderMaterial).uniforms;
      const seen = g.disk.visible && inView(this.dirW.copy(g.center).sub(obsPc).applyMatrix3(this.rotW).normalize(), Math.atan((g.R * grow) / Math.max(d, 1e-9)));
      du.uMap.value = texNeed(du.uMap.value, seen ? px * 3.5 : 0);
      if (g.edge) { const eu = (g.edge.material as THREE.ShaderMaterial).uniforms; eu.uMap.value = texNeed(eu.uMap.value, seen && g.edge.visible ? px * 3.5 : 0); }
      if (g.hasParticles) this.particleFactor[g.obj.id] = g.close ? 0.03 + 0.97 * nearM : 1 - 0.97 * far;
    }
    const ru = (this.resolved.material as THREE.ShaderMaterial).uniforms;
    if (resG !== this.resolvedFor) {
      this.resolvedFor = resG;
      if (resG) {
        this.resolved.geometry.dispose();
        this.resolved.geometry = resolvedStars(resG.obj.galaxy!.shape, resG.obj.id.length * 131 + resG.obj.id.charCodeAt(0), 7000);
        ru.uCenter.value.copy(resG.center); ru.uA.value.copy(resG.a); ru.uB.value.copy(resG.b); ru.uN.value.copy(resG.normal); ru.uR.value = resG.R;
      }
    }
    ru.uObs.value.copy(obsPc);
    ru.uPix.value = pixPerRad;
    ru.uK.value = resK * dim * Math.min(1.2, Math.max(0.5, resG?.obj.bright ?? 1)) * 0.45;
    this.resolved.visible = !!resG && ru.uK.value > 0.003;
    for (const c of this.clusters) {
      const d = this.tmp.copy(c.center).sub(obsPc).length();
      const px = (c.R / d) * pixPerRad;
      const k = smooth(1, 6, px) * (1 - 0.7 * smooth(0.8 * c.R, 0.2 * c.R, d)) * dim * (c.obj.type === 'gc' ? 0.55 : 0.3);
      (c.mesh.material as THREE.ShaderMaterial).uniforms.uK.value = k;
      c.mesh.visible = k > 0.003;
    }
    let bhOn = false;
    for (const e of this.exotics) {
      (e.mesh.material as THREE.ShaderMaterial).uniforms.uCenter.value.set(e.center.x - obsPc.x, e.center.y - obsPc.y, e.center.z - obsPc.z);
      const d = this.tmp.copy(e.center).sub(obsPc).length();
      const px = (e.R / d) * pixPerRad;
      const k = smooth(2, 10, px) * dim;
      (e.mesh.material as THREE.ShaderMaterial).uniforms.uK.value = k;
      e.mesh.visible = k > 0.005;
      if (e.mesh.visible && e.obj.type !== 'pulsar' && px > 24) bhOn = true;
    }
    // il video gira solo mentre un buco nero è abbastanza grande da vederlo (batteria)
    bhPlay(bhOn && !document.hidden);
  }
}

function smooth(a: number, b: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
