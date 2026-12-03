// Diario, badge e luoghi al sicuro:
//  - iPhone/iPad: copia automatica in iCloud (archivio chiave-valore), che passa tra i dispositivi e torna
//    dopo una reinstallazione; i dati di due dispositivi si uniscono senza perdere nulla;
//  - Android: il backup automatico di Google copia già i dati dell'app;
//  - ovunque: esportazione e importazione di un file di backup (.json).
import { CloudSync, native } from '../core/native';
import { mergeProgress, progressSnapshot } from './missions';
import { bus } from '../state';
import { tx } from '../i18n';

const FAV = 'vastity.places.fav.v1';
/** Chiavi copiate nel file di backup (le cache di meteo e orbite no: si riscaricano). */
const FILE_KEYS = ['vastity.settings.v1', 'vastity.location.v1', FAV, 'vastity.places.recent.v1', 'vastity.search.recent.v1', 'vastity.lang'];

const readJson = (k: string) => { try { const v = localStorage.getItem(k); return v == null ? null : JSON.parse(v); } catch { return localStorage.getItem(k); } };

interface Payload { app: 'vastity'; v: 1; at: number; progress: unknown; data: Record<string, unknown> }

function payload(keys: string[]): Payload {
  const data: Record<string, unknown> = {};
  for (const k of keys) { const v = readJson(k); if (v != null) data[k] = v; }
  return { app: 'vastity', v: 1, at: Date.now(), progress: progressSnapshot(), data };
}

/** Luoghi preferiti: unione per nome e coordinate. */
function mergeFavourites(remote: unknown): boolean {
  if (!Array.isArray(remote)) return false;
  const mine = (readJson(FAV) as any[]) ?? [];
  const key = (p: any) => `${p?.name}|${(+p?.lat).toFixed(3)}|${(+p?.lon).toFixed(3)}`;
  const have = new Set(mine.map(key));
  const add = remote.filter((p) => p && typeof p.lat === 'number' && typeof p.lon === 'number' && !have.has(key(p)));
  if (!add.length) return false;
  try { localStorage.setItem(FAV, JSON.stringify([...mine, ...add].slice(0, 50))); } catch { /* */ }
  return true;
}

function applyRemote(p: Partial<Payload> | null): boolean {
  if (!p || p.app !== 'vastity') return false;
  const a = mergeProgress(p.progress as any);
  const b = mergeFavourites(p.data?.[FAV]);
  return a || b;
}

// --- iCloud ---------------------------------------------------------------------------------------
export const cloud = { available: false, last: 0 };
let pushT = 0;
function pushCloud() {
  clearTimeout(pushT);
  pushT = window.setTimeout(() => {
    const json = JSON.stringify(payload([FAV]));
    CloudSync.set({ json }).then(() => { cloud.last = Date.now(); }).catch(() => {});
  }, 4000);
}

export async function initCloudSync() {
  if (native.platform !== 'ios') return;
  try {
    const r = await CloudSync.get();
    cloud.available = r.available;
    if (r.json) { try { if (applyRemote(JSON.parse(r.json))) bus.emit('toast', tx('Diario aggiornato da iCloud', 'Journal updated from iCloud', 'Journal mis à jour depuis iCloud', 'Diario actualizado desde iCloud', 'Tagebuch aus iCloud aktualisiert')); } catch { /* */ } }
    pushCloud();
    bus.on('progress-saved', pushCloud);
    CloudSync.addListener('change', (d) => { try { applyRemote(JSON.parse(d.json)); } catch { /* */ } }).catch(() => {});
  } catch { /* plugin assente */ }
}

// --- File di backup -------------------------------------------------------------------------------
export async function exportBackup(): Promise<boolean> {
  const text = JSON.stringify(payload(FILE_KEYS), null, 1);
  const name = `vastity-backup-${new Date().toISOString().slice(0, 10)}.json`;
  if (native.isNative) {
    try { await CloudSync.shareFile({ name, text }); return true; } catch { /* plugin assente: si prova come sul web */ }
  }
  try {
    const file = new File([text], name, { type: 'application/json' });
    if ((navigator as any).canShare?.({ files: [file] }) && matchMedia('(pointer: coarse)').matches) {
      await navigator.share({ files: [file], title: name });
      return true;
    }
  } catch (e) { if ((e as Error)?.name === 'AbortError') return false; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  return true;
}

/**
 * Importa un file di backup: il diario si unisce a quello attuale; impostazioni e luogo vengono
 * ripristinati. Restituisce false se il file non è un backup di Vastity.
 */
export async function importBackup(file: File): Promise<boolean> {
  let p: Payload;
  try { p = JSON.parse(await file.text()); } catch { return false; }
  if (!p || p.app !== 'vastity' || typeof p.data !== 'object') return false;
  mergeProgress(p.progress as any);
  mergeFavourites(p.data[FAV]);
  for (const k of FILE_KEYS) {
    if (k === FAV || !(k in p.data)) continue;
    const v = p.data[k];
    try { localStorage.setItem(k, typeof v === 'string' && k === 'vastity.lang' ? v : JSON.stringify(v)); } catch { /* */ }
  }
  pushCloud();
  return true;
}
