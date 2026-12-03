// Widget «Stanotte» (schermata Home e di blocco) e conto alla rovescia automatico (Dynamic Island su iPhone,
// notifica con il cronometro su Android). L'app calcola i dati a ogni apertura e li passa al widget, che poi
// fa scorrere da solo i conti alla rovescia senza svegliare l'app.
import { native, Widgets } from '../core/native';
import { computeTonight } from './tonight';
import { SkyEvent } from './alerts';
import { azName } from './iss';
import { state, saveSettings } from '../state';
import { tx } from '../i18n';

export const EVENT_SYMBOL: Record<string, string> = {
  iss: 'dot.radiowaves.up.forward', satellites: 'dot.radiowaves.up.forward', comets: 'sparkle', meteors: 'sparkles', conjunctions: 'circle.grid.2x1',
  planets: 'globe', moon: 'moon.stars', eclipses: 'circle.lefthalf.filled',
};
export const ISLAND_LABELS = () => ({
  startsIn: tx('Inizia tra', 'Starts in', 'Commence dans', 'Empieza en', 'Beginnt in'),
  liveNow: tx('In corso', 'Happening now', 'En cours', 'En curso', 'Läuft gerade'),
  finished: tx('Concluso', 'Finished', 'Terminé', 'Terminado', 'Beendet'),
});
export const eventEnd = (e: SkyEvent) => e.end ?? new Date(e.date.getTime() + (e.type === 'meteors' ? 3 : 1) * 3600e3);

let lastWidget = 0;
/** Ricalcola e invia i dati al widget (al massimo ogni 20 minuti, o subito con force). */
export async function updateWidgets(events: SkyEvent[], force = false) {
  if (!native.isNative) return;
  if (!force && Date.now() - lastWidget < 20 * 60e3) return;
  lastWidget = Date.now();
  try {
    const t = await computeTonight(new Date());
    const now = Date.now();
    const next = events.find((e) => e.type !== 'iss' && e.quality > 0 && eventEnd(e).getTime() > now);
    const iss = t.iss.find((p) => p.end.getTime() > now);
    const data = {
      v: 1, updated: now, place: state.location.name, score: Math.round(t.score), label: t.label, best: t.best.getTime(),
      moonPhase: t.moon.phase, moonIllum: Math.round(t.moon.illum * 100),
      next: next ? { title: next.title, detail: next.desc, at: next.date.getTime(), end: eventEnd(next).getTime(), symbol: EVENT_SYMBOL[next.type] ?? 'sparkles' } : null,
      iss: iss ? {
        title: tx('Passaggio della ISS', 'ISS pass', 'Passage de l\'ISS', 'Paso de la ISS', 'ISS-Überflug'),
        detail: tx(`da ${azName(iss.startAz)} a ${azName(iss.endAz)} · max ${Math.round(iss.maxAlt)}°`, `from ${azName(iss.startAz)} to ${azName(iss.endAz)} · max ${Math.round(iss.maxAlt)}°`, `de ${azName(iss.startAz)} à ${azName(iss.endAz)} · max ${Math.round(iss.maxAlt)}°`, `de ${azName(iss.startAz)} a ${azName(iss.endAz)} · máx. ${Math.round(iss.maxAlt)}°`, `von ${azName(iss.startAz)} nach ${azName(iss.endAz)} · max. ${Math.round(iss.maxAlt)}°`),
        at: iss.start.getTime(), end: iss.end.getTime(), symbol: EVENT_SYMBOL.iss,
      } : null,
      labels: {
        tonight: tx('Stanotte', 'Tonight', 'Cette nuit', 'Esta noche', 'Heute Nacht'), next: tx('Prossimo', 'Next', 'Prochain', 'Próximo', 'Nächstes'), iss: 'ISS',
        open: tx('Apri Vastity', 'Open Vastity', 'Ouvrir Vastity', 'Abrir Vastity', 'Vastity öffnen'), moon: tx('Luna', 'Moon', 'Lune', 'Luna', 'Mond'),
        best: tx('Ora migliore', 'Best time', 'Meilleure heure', 'Mejor momento', 'Beste Zeit'), now: tx('In corso', 'Happening now', 'En cours', 'En curso', 'Läuft gerade'),
      },
    };
    await Widgets.update({ json: JSON.stringify(data) });
  } catch { /* plugin assente o niente dati: il widget mostra l'ultimo stato */ }
}

const AUTO_KEY = 'vastity.island.auto.v1';
/**
 * Conto alla rovescia automatico: se un passaggio della ISS inizia entro 30 minuti o un evento del cielo
 * entro 90, lo porta nella Dynamic Island (o nelle notifiche su Android) senza doverlo chiedere.
 * Ogni evento parte una volta sola, così se lo si chiude non ricompare.
 */
export async function autoCountdown(events: SkyEvent[]) {
  if (!native.isNative || state.settings.autoCountdown === false) return;
  const now = Date.now();
  const e = events.find((x) => {
    if (x.quality === 0 || state.settings.alerts[x.type] === false) return false;
    const lead = (x.type === 'iss' || x.type === 'satellites' ? 30 : 90) * 60e3;
    return x.date.getTime() - now < lead && eventEnd(x).getTime() > now;
  });
  if (!e) return;
  let done: string[] = [];
  try { done = JSON.parse(localStorage.getItem(AUTO_KEY) || '[]'); } catch { /* */ }
  if (done.includes(e.id)) return;
  if (!(await native.liveActivityAvailable())) return;
  const ok = await native.startLiveActivity({
    kind: e.type === 'iss' || e.type === 'satellites' ? 'iss' : 'event', title: e.title, detail: e.desc,
    start: e.date.getTime(), end: eventEnd(e).getTime(), symbol: EVENT_SYMBOL[e.type] ?? 'sparkles',
  }, ISLAND_LABELS());
  if (!ok) return;
  done.push(e.id);
  try { localStorage.setItem(AUTO_KEY, JSON.stringify(done.slice(-100))); } catch { /* */ }
}

export function setAutoCountdown(on: boolean) {
  state.settings.autoCountdown = on;
  saveSettings();
}
