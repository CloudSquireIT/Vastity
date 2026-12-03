// Ripresa dopo il background: se il sistema chiude la WebView mentre l'app è in secondo piano (iOS lo fa
// per liberare memoria, Android quando il processo di disegno viene terminato), al rientro si riparte da
// dove si era (stessa modalità, luogo, inquadratura, posizione della navicella) con un caricamento breve,
// senza filmato né lettere lente.
const KEY = 'vastity.resume.v1';
const MAX_AGE = 60 * 60e3;

export interface ResumeSnapshot {
  t: number;
  mode: 'sky' | 'ship';
  place: { id: string; lat?: number; lon?: number; sub?: string };
  sky: { yaw: number; pitch: number; fov: number };
  ship?: { pos: [number, number, number]; quat: [number, number, number, number]; target: unknown };
}

function read(): ResumeSnapshot | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null') as ResumeSnapshot | null;
    if (!s || typeof s.t !== 'number' || Date.now() - s.t > MAX_AGE) return null;
    // un link (#...) o un'apertura da widget/Siri hanno la precedenza
    if (location.hash) return null;
    return s;
  } catch { return null; }
}

/** Istantanea letta all'avvio (una volta sola). */
export const resumeSnapshot = read();
try { localStorage.removeItem(KEY); } catch { /* */ }

export function saveResume(s: Omit<ResumeSnapshot, 't'>) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...s, t: Date.now() })); } catch { /* */ }
}
/** Al rientro normale (app ancora viva) l'istantanea non serve più. */
export function clearResume() { try { localStorage.removeItem(KEY); } catch { /* */ } }
