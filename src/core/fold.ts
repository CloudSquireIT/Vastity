// Telefoni pieghevoli e a doppio schermo.
//  - «libro»: due metà affiancate (Surface Duo aperto, pieghevole tenuto come un libro): il cielo a
//    sinistra, la scheda informativa si aggancia alla metà destra e la cerniera non taglia nulla;
//  - «tavolo»: piegato a metà e appoggiato (una metà sopra, una sotto): cielo sopra, comandi sotto,
//    come un piccolo planetario da scrivania.
// Fonti: API Viewport Segments del browser (window.viewport.segments, media query *-viewport-segments)
// e, nell'app Android, il plugin nativo «Fold» (Jetpack WindowManager) se la WebView non la espone.
import { Capacitor, registerPlugin } from '@capacitor/core';
import { bus } from '../state';

export type FoldMode = 'flat' | 'book' | 'table';
interface Seg { left: number; top: number; width: number; height: number }
export const fold = { mode: 'flat' as FoldMode, segs: [] as Seg[] };

interface FoldInfo { state: 'flat' | 'half' | 'none'; orientation: 'vertical' | 'horizontal'; separating: boolean; left: number; top: number; right: number; bottom: number }
interface FoldPlugin {
  get(): Promise<FoldInfo>;
  addListener(ev: 'fold', cb: (f: FoldInfo) => void): Promise<{ remove: () => void }>;
}
const Fold = registerPlugin<FoldPlugin>('Fold');
let nativeSegs: Seg[] | null = null;

function fromNative(f: FoldInfo): Seg[] | null {
  // solo una piega che divide davvero lo schermo (cerniera fisica o telefono piegato a metà)
  if (f.state === 'none' || !(f.separating || f.state === 'half')) return null;
  const dpr = window.devicePixelRatio || 1;
  const W = window.innerWidth, H = window.innerHeight;
  const l = f.left / dpr, t = f.top / dpr, r = f.right / dpr, b = f.bottom / dpr;
  if (f.orientation === 'vertical') return [{ left: 0, top: 0, width: l, height: H }, { left: r, top: 0, width: W - r, height: H }];
  return [{ left: 0, top: 0, width: W, height: t }, { left: 0, top: b, width: W, height: H - b }];
}

function readSegments(): Seg[] {
  const vs = (window as any).viewport?.segments as Seg[] | undefined | null;
  if (vs && vs.length >= 2) return vs.map((s) => ({ left: s.left, top: s.top, width: s.width, height: s.height }));
  return nativeSegs ?? [];
}

export function updateFold() {
  const segs = readSegments();
  let mode: FoldMode = 'flat';
  if (segs.length >= 2) mode = Math.abs(segs[0].top - segs[1].top) < 1 ? 'book' : 'table';
  const changed = mode !== fold.mode || JSON.stringify(segs) !== JSON.stringify(fold.segs);
  fold.mode = mode; fold.segs = segs;
  const b = document.body, st = document.documentElement.style;
  b.classList.toggle('fold-book', mode === 'book');
  b.classList.toggle('fold-table', mode === 'table');
  if (mode !== 'flat') {
    const [a, c] = segs;
    st.setProperty('--seg-a-w', `${a.width}px`);
    st.setProperty('--seg-a-h', `${a.height}px`);
    st.setProperty('--seg-b-l', `${c.left}px`);
    st.setProperty('--seg-b-t', `${c.top}px`);
    st.setProperty('--seg-b-w', `${c.width}px`);
    st.setProperty('--seg-b-h', `${c.height}px`);
  }
  if (changed) bus.emit('fold', mode);
}

/** Altezza utile per la scena 3D: in modalità «tavolo» solo la metà superiore. */
export const sceneHeight = () => (fold.mode === 'table' ? fold.segs[0].height : window.innerHeight);

export function initFold() {
  updateFold();
  window.addEventListener('resize', updateFold);
  screen.orientation?.addEventListener?.('change', () => setTimeout(updateFold, 50));
  // Device Posture API (dove esiste): piegato/aperto
  (navigator as any).devicePosture?.addEventListener?.('change', () => setTimeout(updateFold, 50));
  if (Capacitor.getPlatform() === 'android') {
    const on = (f: FoldInfo) => { nativeSegs = fromNative(f); updateFold(); };
    Fold.get().then(on).catch(() => { /* plugin assente */ });
    Fold.addListener('fold', on).catch(() => {});
  }
}
