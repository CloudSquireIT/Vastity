// Quanto sono aggiornati i dati che arrivano da internet (meteo, orbite dei satelliti).
// Senza rete l'app continua con l'ultima copia salvata e lo dice.
import { tx } from '../i18n';

const age = (key: string): number | null => {
  try { const c = JSON.parse(localStorage.getItem(key) || 'null'); return c?.t ? Date.now() - c.t : null; } catch { return null; }
};

function ago(ms: number) {
  const m = Math.round(ms / 60000);
  if (m < 2) return tx('adesso', 'just now', 'à l\'instant', 'ahora mismo', 'gerade eben');
  if (m < 60) return tx(`${m} min fa`, `${m} min ago`, `il y a ${m} min`, `hace ${m} min`, `vor ${m} Min.`);
  const hh = Math.round(m / 60);
  if (hh < 36) return tx(`${hh} h fa`, `${hh} h ago`, `il y a ${hh} h`, `hace ${hh} h`, `vor ${hh} Std.`);
  const d = Math.round(hh / 24);
  return tx(`${d} giorni fa`, `${d} days ago`, `il y a ${d} jours`, `hace ${d} días`, `vor ${d} Tagen`);
}

export const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

/** Riga di stato: "Meteo aggiornato 12 min fa · orbita ISS 1 h fa" (+ avviso se offline o datato). */
export function freshnessLine(): { text: string; stale: boolean } {
  const w = age('vastity.weather.v1'), iss = age('vastity.iss.tle');
  const parts: string[] = [];
  if (w != null) parts.push(tx(`Meteo aggiornato ${ago(w)}`, `Weather updated ${ago(w)}`, `Météo mise à jour ${ago(w)}`, `Meteo actualizado ${ago(w)}`, `Wetter aktualisiert ${ago(w)}`));
  if (iss != null) parts.push(tx(`orbita della ISS ${ago(iss)}`, `ISS orbit ${ago(iss)}`, `orbite de l'ISS ${ago(iss)}`, `Órbita de la ISS ${ago(iss)}`, `ISS-Bahn ${ago(iss)}`));
  const stale = (w != null && w > 6 * 3600e3) || (iss != null && iss > 3 * 86400e3);
  if (isOffline()) parts.unshift(tx('Sei offline: uso gli ultimi dati salvati', 'You\'re offline: using the last saved data', 'Hors ligne : dernières données enregistrées', 'Sin conexión: se usan los últimos datos guardados', 'Offline: Die zuletzt gespeicherten Daten werden verwendet'));
  else if (stale) parts.push(tx('alcuni dati sono vecchi e si aggiorneranno con la rete', 'some data is old and will refresh when online', 'certaines données sont anciennes et se mettront à jour en ligne', 'algunos datos son antiguos y se actualizarán con conexión', 'einige Daten sind alt und werden online aktualisiert'));
  return { text: parts.join(' · '), stale: stale || isOffline() };
}
