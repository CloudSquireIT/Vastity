// Caricamento progressivo delle texture: prima una versione leggera, poi quella definitiva.
// Fonte: Solar System Scope (CC BY 4.0), basate su dati NASA.
import * as THREE from 'three';
import { quality } from './quality';
import { texture4kUrl } from './remote';

// texture 4K (incluse nell'app): solo per le texture gestite su richiesta, quando il corpo è grande sullo schermo
const HI_RES = new Set(['earth', 'earth_scl', 'earth_lights', 'moon', 'mars', 'mercury', 'jupiter', 'saturn', 'sun', 'venus', 'milkyway', 'gal_m31g']);
const cache = new Map<string, THREE.Texture>();
const loader = new THREE.TextureLoader();
// decodifica delle immagini fuori dal thread principale (niente scatti mentre arrivano le texture)
const bitmapOK = typeof createImageBitmap === 'function';
const bitmapLoader = new THREE.ImageBitmapLoader();
bitmapLoader.setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none' });

function loadImage(url: string, onLoad: (img: any, isBitmap: boolean) => void, onError?: () => void) {
  if (bitmapOK) bitmapLoader.load(url, (b) => onLoad(b, true), undefined, () => loader.load(url, (t) => onLoad(t.image, false), undefined, onError));
  else loader.load(url, (t) => onLoad(t.image, false), undefined, onError);
}
let maxAniso = 4;
let gl: THREE.WebGLRenderer | null = null;

export function initTextures(renderer: THREE.WebGLRenderer) {
  gl = renderer;
  maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
}

function folderFor(name: string) {
  if (quality.tex === '4k' && HI_RES.has(name)) return '4k';
  return quality.tex === '1k' ? '1k' : '2k';
}

/**
 * Cambia l'immagine di una texture già caricata sulla GPU. Three.js riserva la memoria della texture una volta
 * sola, con la misura della prima immagine: un'immagine più grande (anteprima 1K → 2K → 4K) non ci starebbe
 * («Offset overflows texture dimensions») e su iPhone la texture resterebbe rovinata. Se la misura cambia si
 * libera la vecchia texture sulla GPU, che viene ricreata della misura giusta al prossimo uso.
 */
function swapImage(tex: THREE.Texture, img: any) {
  const old = tex.image as { width?: number; height?: number } | null;
  if (old && old.width && (old.width !== img.width || old.height !== img.height)) tex.dispose();
  (old as any)?.close?.(); // ImageBitmap non più usata
  tex.image = img;
}

/**
 * Restituisce subito una texture (inizialmente vuota) che si riempie appena le
 * immagini arrivano. `color` = true per le mappe di colore (spazio sRGB).
 */
export function planetTexture(name: string, color = true): THREE.Texture {
  const key = name + (color ? '' : ':data');
  const hit = cache.get(key);
  if (hit) return hit;
  const tex = new THREE.Texture();
  tex.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = maxAniso;
  tex.wrapS = THREE.RepeatWrapping;
  tex.userData.ready = false;
  cache.set(key, tex);
  const final = folderFor(name) === '4k' ? '2k' : folderFor(name);
  const apply = (img: any, isBitmap: boolean) => {
    swapImage(tex, img);
    tex.flipY = !isBitmap; // le ImageBitmap arrivano già capovolte
    tex.needsUpdate = true;
    tex.userData.ready = true;
  };
  if (final !== '1k') {
    loadImage(`textures/1k/${name}.webp`, (img, b) => { if (!tex.userData.final) apply(img, b); });
  }
  const done = (img: any, b: boolean) => { if (!tex.userData.hi) { tex.userData.final = true; apply(img, b); } };
  loadImage(`textures/${final}/${name}.webp`, done);
  return tex;
}

// ------------------------------------------------------------------ texture su richiesta
// Le mappe dei pianeti e delle galassie non stanno tutte in memoria: ognuna vive alla risoluzione che serve
// alla sua misura sullo schermo (256 px, 1K, 2K, 4K) e scende da sola quando l'oggetto esce dalla vista o
// rimpicciolisce. Il passaggio a una risoluzione più alta avviene a gradini (prima 1K, poi 2K, poi 4K), le
// immagini grandi salgono sulla GPU a strisce (niente scatti) e la copia decodificata in RAM si libera appena
// la texture è sulla GPU. Su iPhone la memoria a disposizione della WebView è poca: prima, con tutte le foto
// delle galassie a 2K e i 4K dei pianeti caricati anche fuori dall'inquadratura, si superava il gigabyte.

/** 0 nessuna, 1 = 256 px, 2 = 1K, 3 = 2K, 4 = 4K. */
type Lv = 0 | 1 | 2 | 3 | 4;
const TINY = 256;
/** Quanto a lungo si tiene una risoluzione non più richiesta prima di scendere (ms). */
const HOLD_MS = 5000;
/** Decodifiche contemporanee al massimo (ognuna occupa RAM finché non arriva sulla GPU). */
const MAX_LOADS = 3;

interface Managed {
  name: string;
  /** Texture che gli oggetti tengono: contiene 256 px o 1K (o, senza ImageBitmap, qualsiasi livello). */
  handle: THREE.Texture; hLv: Lv; hLoading: boolean;
  /** 2K o 4K, caricata a strisce in una texture a parte. */
  hi: THREE.Texture | null; hiLv: Lv; hiLoading: boolean;
  maxLv: Lv;
  need: Lv; target: Lv; targetT: number;
}
const managed = new Map<string, Managed>();
let loads = 0;
let gen = 0; // cresce quando il contesto WebGL viene ricreato: i caricamenti in corso diventano inutili

const BLANK = (() => {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = c.height = 1;
  const g = c.getContext('2d'); if (g) { g.fillStyle = '#000'; g.fillRect(0, 0, 1, 1); }
  return c;
})();

/** Dopo il caricamento sulla GPU la copia in RAM non serve più: resta solo la misura. */
function releaseAfterUpload(tex: THREE.Texture) {
  tex.onUpdate = () => {
    const img = tex.image as any;
    if (!img || img === BLANK || img.isStub) return;
    tex.image = { width: img.width, height: img.height, isStub: true } as any;
    img.close?.();
  };
}

function maxLevel(name: string): Lv {
  if (quality.tex === '1k') return 2;
  return quality.tex === '4k' && HI_RES.has(name) ? 4 : 3;
}

/**
 * Texture gestita su richiesta: parte vuota (o leggera) e prende la risoluzione che `texNeed` chiede.
 * `color` = true per le mappe di colore (spazio sRGB).
 */
export function managedTexture(name: string, color = true): THREE.Texture {
  const key = name + (color ? '' : ':data');
  const hit = managed.get(key);
  if (hit) return hit.handle;
  const tex = new THREE.Texture();
  tex.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = maxAniso;
  tex.wrapS = THREE.RepeatWrapping;
  tex.userData.managed = key;
  releaseAfterUpload(tex);
  managed.set(key, { name, handle: tex, hLv: 0, hLoading: false, hi: null, hiLv: 0, hiLoading: false, maxLv: maxLevel(name), need: 0, target: 0, targetT: 0 });
  return tex;
}

/** Livello per una larghezza di texture richiesta (texel). */
function levelFor(w: number): Lv { return w <= 0 ? 0 : w <= 200 ? 1 : w <= 900 ? 2 : w <= 1800 ? 3 : 4; }

/**
 * Chiede per questo fotogramma una texture larga almeno `texels` (0 = non serve: fuori vista o invisibile) e
 * restituisce quella da usare adesso. Per una sfera con mappa equirettangolare si passa ~7 × raggio in pixel.
 */
export function texNeed<T extends THREE.Texture | null | undefined>(tex: T, texels: number): T | THREE.Texture {
  const key = tex?.userData?.managed as string | undefined;
  const m = key ? managed.get(key) : undefined;
  if (!m) return tex;
  const lv = Math.min(m.maxLv, levelFor(texels)) as Lv;
  if (lv > m.need) m.need = lv;
  return m.hi ?? m.handle;
}

function url(name: string, lv: Lv) {
  return lv >= 4 ? texture4kUrl(name) : `textures/${lv === 3 ? '2k' : '1k'}/${name}.webp`;
}

function setHandle(m: Managed, img: any, isBitmap: boolean, lv: Lv) {
  const tex = m.handle;
  swapImage(tex, img);
  tex.flipY = !isBitmap;
  tex.needsUpdate = true;
  tex.userData.ready = true;
  m.hLv = lv;
}

function loadHandle(m: Managed, lv: Lv) {
  m.hLoading = true; loads++;
  const g = gen;
  const done = () => { m.hLoading = false; loads--; };
  loadImage(url(m.name, lv), (img, isBitmap) => {
    done();
    if (g !== gen) { img.close?.(); return; }
    if (lv === 1) {
      // 256 px ricavati dall'1K: bastano per un disco di qualche decina di pixel
      const c = document.createElement('canvas');
      c.width = TINY; c.height = Math.max(1, Math.round((img.height / img.width) * TINY));
      const g2 = c.getContext('2d');
      if (g2) { g2.imageSmoothingQuality = 'high'; g2.drawImage(img, 0, 0, c.width, c.height); img.close?.(); setHandle(m, c, isBitmap, 1); return; }
    }
    setHandle(m, img, isBitmap, lv);
  }, done);
}

function loadHi(m: Managed, lv: Lv) {
  m.hiLoading = true; loads++;
  const g = gen;
  const fail = () => { m.hiLoading = false; loads--; };
  loadImage(url(m.name, lv), (img, isBitmap) => {
    if (g !== gen || !gl) { fail(); img.close?.(); return; }
    if (!isBitmap || typeof requestAnimationFrame !== 'function') {
      // senza ImageBitmap non si può caricare a strisce: si sostituisce l'immagine della texture
      fail(); setHandle(m, img, isBitmap, lv); return;
    }
    uploadInStrips(gl, img, m.handle, (dst) => {
      m.hiLoading = false; loads--;
      if (!dst || g !== gen) { dst?.dispose(); return; }
      dst.userData.managed = m.handle.userData.managed;
      const old = m.hi;
      m.hi = dst; m.hiLv = lv;
      old?.dispose();
    });
  }, fail);
}

/** Una volta per fotogramma: decide cosa caricare e cosa liberare. */
export function textureTick(now = performance.now()) {
  for (const m of managed.values()) {
    const n = m.need; m.need = 0;
    if (n >= m.target) { m.target = n; m.targetT = now; }
    else if (now - m.targetT > HOLD_MS) { m.target = n; m.targetT = now; }
    const t = m.target;
    // 2K/4K non più richiesti: si liberano appena la texture di base può prenderne il posto
    if (m.hi && t < 3 && m.hLv >= Math.min(2, Math.max(1, t))) { m.hi.dispose(); m.hi = null; m.hiLv = 0; }
    // texture di base: 1K se serve almeno quello (e sempre sotto un 2K/4K), altrimenti 256 px
    const wantH: Lv = t >= 2 ? 2 : t === 1 ? 1 : m.hLv ? 1 : 0;
    if (!m.hLoading && wantH && wantH !== m.hLv && !(m.hLv > 2 && t > 2) && loads < MAX_LOADS) loadHandle(m, wantH);
    // 2K e 4K a gradini, solo con la base 1K già pronta
    const wantHi = t >= 3 ? t : 0;
    if (wantHi && !m.hiLoading && m.hiLv !== wantHi && m.hLv >= 2 && loads < MAX_LOADS) {
      const next = (m.hiLv && m.hiLv < wantHi ? m.hiLv + 1 : m.hiLv ? wantHi : 3) as Lv;
      if (m.hLv < next) loadHi(m, next);
    }
  }
}

/** Memoria stimata delle texture gestite (MB, con le mipmap), per la diagnostica. */
export function managedMemoryMB() {
  let b = 0;
  for (const m of managed.values()) {
    const i = m.handle.image as any; if (i?.width) b += i.width * i.height * 4 * 1.33;
    const h = m.hi?.image as any; if (h?.width) b += h.width * h.height * 4 * 1.33;
  }
  return b / 1e6;
}

/** Contesto WebGL ricreato (iOS può toglierlo in background): le texture gestite si ricaricano su richiesta. */
export function resetManagedTextures() {
  gen++;
  for (const m of managed.values()) {
    m.hi = null; m.hiLv = 0; m.hiLoading = false; m.hLoading = false;
    if (BLANK) { m.handle.image = BLANK; m.handle.flipY = false; m.handle.needsUpdate = true; }
    m.hLv = 0; m.target = 0;
  }
  loads = 0;
}

// ------------------------------------------------------------------ cosa si vede
const viewFwd = new THREE.Vector3(0, 0, -1);
let viewHalf = 1;
/** Da chiamare prima di disegnare: la direzione e l'ampiezza della vista attuale. */
export function setViewCamera(cam: THREE.PerspectiveCamera) {
  cam.getWorldDirection(viewFwd);
  const t = Math.tan((cam.fov * Math.PI) / 360);
  viewHalf = Math.atan(t * Math.sqrt(1 + cam.aspect * cam.aspect));
}
/** La direzione (unitaria, nel riferimento del mondo) con un raggio angolare `ang` cade nell'inquadratura? */
export function inView(dir: THREE.Vector3, ang: number) {
  const c = Math.max(-1, Math.min(1, dir.dot(viewFwd)));
  return Math.acos(c) < viewHalf + Math.min(Math.PI, ang) + 0.05;
}

function uploadInStrips(renderer: THREE.WebGLRenderer, img: ImageBitmap, base: THREE.Texture, done: (t: THREE.Texture | null) => void) {
  const w = img.width, h = img.height;
  const dst = new THREE.DataTexture(null, w, h);
  dst.source.dataReady = false; // si riserva solo la memoria (con tutti i livelli di mipmap)
  dst.colorSpace = base.colorSpace;
  dst.wrapS = base.wrapS; dst.wrapT = base.wrapT;
  dst.anisotropy = base.anisotropy;
  dst.magFilter = THREE.LinearFilter; dst.minFilter = THREE.LinearMipmapLinearFilter;
  dst.generateMipmaps = true;
  dst.flipY = false; // le ImageBitmap arrivano già capovolte
  dst.unpackAlignment = 4;
  dst.needsUpdate = true;
  try { renderer.initTexture(dst); } catch { img.close?.(); done(null); return; }
  dst.generateMipmaps = false; // le mipmap si generano una volta, con l'ultima striscia
  const rows = Math.max(32, Math.floor((1 << 19) / w)); // ~2 MB per fotogramma
  const at = new THREE.Vector2();
  // ogni striscia è un'immagine a sé (ritaglio): su iPhone caricare una regione di un'immagine grande
  // elabora ogni volta l'immagine intera, e i fotogrammi del caricamento diventavano piccoli scatti
  const crop = typeof createImageBitmap === 'function';
  const whole = new THREE.Texture(img as any); whole.flipY = false;
  const region = new THREE.Box2();
  let y = 0;
  const fail = () => { dst.dispose(); img.close?.(); done(null); };
  const put = (part: ImageBitmap | null, n: number) => {
    try {
      if (y + n >= h) dst.generateMipmaps = true;
      at.set(0, y);
      if (part) { const t = new THREE.Texture(part as any); t.flipY = false; renderer.copyTextureToTexture(t, dst, null, at); part.close(); }
      else { region.min.set(0, y); region.max.set(w, y + n); renderer.copyTextureToTexture(whole, dst, region, at); }
      y += n;
    } catch { part?.close(); fail(); return; }
    if (y < h) { requestAnimationFrame(step); return; }
    img.close?.();
    done(dst);
  };
  const step = () => {
    const n = Math.min(rows, h - y);
    if (crop) createImageBitmap(img, 0, y, w, n, { premultiplyAlpha: 'none' }).then((p) => put(p, n), () => put(null, n));
    else put(null, n);
  };
  requestAnimationFrame(step);
}

export function ringTexture(): THREE.Texture {
  const hit = cache.get('ring');
  if (hit) return hit;
  const tex = loader.load('textures/saturn_ring.png');
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  cache.set('ring', tex);
  return tex;
}

/** Texture 1×1 nera usata quando un corpo non ha immagini. */
export const blankTexture = (() => {
  const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  t.needsUpdate = true;
  return t;
})();

// diagnostica in sviluppo: stato delle texture gestite
if (import.meta.env?.DEV) (globalThis as any).__vastityTex = () => [...managed.values()].filter((m) => m.hLv || m.hi).map((m) => `${m.name}:${m.hLv}/${m.hiLv}→${m.target}`).join(' ');
