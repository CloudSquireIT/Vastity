// Caricamento progressivo delle texture: prima una versione leggera, poi quella definitiva.
// Fonte: Solar System Scope (CC BY 4.0), basate su dati NASA.
import * as THREE from 'three';
import { quality } from './quality';
import { texture4kUrl } from './remote';

// texture 4K (incluse nell'app): si caricano solo quando il corpo è grande sullo schermo, per la memoria
const HI_RES = new Set(['earth', 'earth_scl', 'moon', 'mars', 'mercury', 'jupiter', 'saturn', 'sun', 'venus', 'milkyway', 'gal_m31g']);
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
  // il 4K resta in attesa: lo chiede `wantHiRes` quando il corpo si avvicina
  tex.userData.hiName = quality.tex === '4k' && HI_RES.has(name) ? name : '';
  return tex;
}

/**
 * Chiede la versione 4K di una texture (una volta sola), quando il corpo occupa molto schermo, e restituisce la
 * texture da usare: quella 4K quando è pronta, altrimenti quella passata. Il 4K non si carica sulla GPU in un
 * colpo solo (32 MB: lo scatto che si vedeva poco prima di arrivare) ma a strisce, una per fotogramma, in una
 * texture a parte che sostituisce la vecchia solo quando è completa.
 */
export function wantHiRes<T extends THREE.Texture | null | undefined>(tex: T): T | THREE.Texture {
  if (!tex) return tex;
  const ready = tex.userData?.hiTex as THREE.Texture | undefined;
  if (ready) return ready;
  const name = tex.userData?.hiName as string | undefined;
  if (!name || tex.userData.hiReq) return tex;
  tex.userData.hiReq = true;
  loadImage(texture4kUrl(name), (img, b) => {
    if (gl && b && typeof requestAnimationFrame === 'function') { uploadInStrips(gl, img, tex); return; }
    tex.userData.hi = true;
    swapImage(tex, img);
    tex.flipY = !b;
    tex.needsUpdate = true;
  });
  return tex;
}

function uploadInStrips(renderer: THREE.WebGLRenderer, img: ImageBitmap, base: THREE.Texture) {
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
  try { renderer.initTexture(dst); } catch { base.userData.hiReq = false; return; }
  dst.generateMipmaps = false; // le mipmap si generano una volta, con l'ultima striscia
  const src = new THREE.Texture(img as any);
  src.flipY = false;
  const rows = Math.max(32, Math.floor((1 << 19) / w)); // ~2 MB per fotogramma
  const region = new THREE.Box2(), at = new THREE.Vector2();
  let y = 0;
  const step = () => {
    try {
      const n = Math.min(rows, h - y);
      if (y + n >= h) dst.generateMipmaps = true;
      region.min.set(0, y); region.max.set(w, y + n); at.set(0, y);
      renderer.copyTextureToTexture(src, dst, region, at);
      y += n;
    } catch { dst.dispose(); base.userData.hiReq = false; return; }
    if (y < h) { requestAnimationFrame(step); return; }
    base.userData.hiTex = dst;
    base.userData.hi = true;
    (img as any).close?.();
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
