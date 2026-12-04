// Codici beta: sbloccano tutto (come Pro) su questo dispositivo.
// Nell'app ci sono solo le impronte dei codici (src/data/betaCodes.ts): il codice non si ricava dal pacchetto.
// Ogni codice vale per una piattaforma (iPhone/iPad o Android) o per tutte; con REDEEM_URL il server
// controlla anche quante volte è già stato usato.
import { Capacitor } from '@capacitor/core';
import { BETA_HASHES, BETA_PEPPER } from '../data/betaCodes';
import { REDEEM_URL } from '../native/config';
import { clock, unlockBeta } from '../core/access';

export type RedeemResult = 'ok' | 'invalid' | 'used' | 'offline';

/** Maiuscole, senza trattini né spazi; O→0 e I/L→1 (alfabeto Crockford, senza lettere ambigue). */
export function normalizeCode(c: string) {
  return c.toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
}
async function sha256(s: string) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
/** Identificativo casuale del dispositivo (solo per il server dei codici: reinserire il codice qui resta valido). */
function deviceId() {
  const K = 'vastity.device.v1';
  let id = localStorage.getItem(K);
  if (!id) { id = crypto.randomUUID(); localStorage.setItem(K, id); }
  return id;
}

export function betaUnlocked() { return !!clock.s.beta; }

export async function redeemCode(input: string): Promise<RedeemResult> {
  const c = normalizeCode(input);
  if (c.length < 8) return 'invalid';
  const platform = Capacitor.getPlatform();
  let hit: string | null = null;
  for (const scope of [platform, 'any']) {
    const h = await sha256(`${BETA_PEPPER}|${scope}|${c}`);
    if (BETA_HASHES.includes(h)) { hit = h; break; }
  }
  if (!hit) return 'invalid';
  if (REDEEM_URL) {
    try {
      const r = await fetch(REDEEM_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ h: hit, d: deviceId() }) });
      if (r.status === 409) return 'used';
      if (!r.ok) return r.status === 404 ? 'invalid' : 'offline';
    } catch { return 'offline'; }
  }
  unlockBeta();
  return 'ok';
}
