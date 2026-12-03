// Altri satelliti da vedere a occhio nudo: la stazione cinese Tiangong, il telescopio Hubble e i «treni»
// di satelliti Starlink nei giorni dopo un lancio (una fila di puntini luminosi in movimento).
// Tiangong e Hubble usano gli elementi orbitali già caricati per il cielo; i treni Starlink si cercano
// tra gli oggetti lanciati negli ultimi 30 giorni (CelesTrak), un satellite per lancio.
import type { SatRec } from 'satellite.js';
import { IssPass, azName, satFromTLE, satPasses } from './iss';
import { satrecById } from '../data/ephem';
import { tx } from '../i18n';

const KEY = 'vastity.starlink.v1';
interface Train { launch: string; l1: string; l2: string; epoch: number }
let trains: { launch: string; rec: SatRec; epoch: number }[] = [];
let loading: Promise<void> | null = null;

/** Epoca di un TLE (ms). */
function tleEpoch(l1: string) {
  const yy = +l1.slice(18, 20), doy = +l1.slice(20, 32);
  return Date.UTC(yy < 57 ? 2000 + yy : 1900 + yy, 0, 1) + (doy - 1) * 86400e3;
}

export function loadStarlinkTrains(): Promise<void> {
  if (loading) return loading;
  loading = (async () => {
    let cache: { t: number; trains: Train[] } | null = null;
    try { cache = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { /* */ }
    let list = cache?.trains ?? [];
    if (!cache || Date.now() - cache.t > 12 * 3600e3) {
      try {
        const txt = await (await fetch('https://celestrak.org/NORAD/elements/gp.php?GROUP=last-30-days&FORMAT=TLE')).text();
        const lines = txt.trim().split(/\r?\n/);
        const groups = new Map<string, Train[]>();
        for (let i = 0; i + 2 < lines.length; i += 3) {
          const name = lines[i]?.trim() ?? '', l1 = lines[i + 1]?.trim() ?? '', l2 = lines[i + 2]?.trim() ?? '';
          if (!/^STARLINK/i.test(name) || !l1.startsWith('1 ') || !l2.startsWith('2 ')) continue;
          const launch = l1.slice(9, 14);
          const g = groups.get(launch) ?? [];
          g.push({ launch, l1, l2, epoch: tleEpoch(l1) });
          groups.set(launch, g);
        }
        // un treno = almeno 10 satelliti dello stesso lancio; si tiene il primo della fila (orbita più bassa)
        list = [...groups.values()].filter((g) => g.length >= 10).map((g) => g.sort((a, b) => +b.l2.slice(52, 63) - +a.l2.slice(52, 63))[0]);
        localStorage.setItem(KEY, JSON.stringify({ t: Date.now(), trains: list }));
      } catch { /* offline: cache */ }
    }
    // i treni si vedono bene per circa due settimane dopo il lancio, poi i satelliti si separano e salgono
    trains = list.filter((x) => Date.now() - x.epoch < 16 * 86400e3).map((x) => ({ launch: x.launch, rec: satFromTLE(x.l1, x.l2), epoch: x.epoch }));
  })();
  return loading;
}

export interface SatPass extends IssPass { id: string; name: string; craft?: string; train?: boolean }

/** Passaggi visibili (satellite illuminato, cielo buio) dei prossimi giorni. */
export function otherSatPasses(from: Date, days = 3): SatPass[] {
  const out: SatPass[] = [];
  const add = (id: string, name: string, rec: SatRec | null, minAlt: number, extra: Partial<SatPass>) => {
    for (const p of satPasses(rec, from, days)) if (p.visible && p.maxAlt >= minAlt) out.push({ ...p, id: `${id}-${p.peak.getTime()}`, name, ...extra });
  };
  add('tiangong', tx('Stazione spaziale Tiangong', 'Tiangong space station', 'Station spatiale Tiangong', 'Estación espacial Tiangong', 'Raumstation Tiangong'), satrecById('tiangong'), 25, { craft: 'tiangong' });
  add('hubble', tx('Telescopio Hubble', 'Hubble Space Telescope', 'Télescope Hubble', 'Telescopio espacial Hubble', 'Hubble-Weltraumteleskop'), satrecById('hubble'), 30, { craft: 'hubble' });
  for (const t of trains) add(`starlink-${t.launch}`, tx('Treno di satelliti Starlink', 'Starlink satellite train', 'Train de satellites Starlink', 'Tren de satélites Starlink', 'Starlink-Satellitenzug'), t.rec, 30, { train: true });
  return out.sort((a, b) => a.start.getTime() - b.start.getTime());
}

export function satPassDesc(p: SatPass) {
  const a = azName(p.startAz), b = azName(p.endAz), h = Math.round(p.maxAlt);
  const min = Math.max(1, Math.round((p.end.getTime() - p.start.getTime()) / 60000));
  const base = tx(`Da ${a} verso ${b}, alto fino a ${h}°, per circa ${min} minuti.`, `From ${a} to ${b}, up to ${h}° high, for about ${min} minutes.`, `De ${a} vers ${b}, jusqu'à ${h}° de hauteur, pendant environ ${min} minutes.`, `De ${a} a ${b}, hasta ${h}° de altura, durante unos ${min} minutos.`, `Von ${a} nach ${b}, bis ${h}° hoch, etwa ${min} Minuten lang.`);
  return p.train
    ? base + ' ' + tx('Una fila di puntini che si muovono insieme, visibile nei giorni dopo il lancio.', 'A line of dots moving together, visible in the days after launch.', 'Une file de points qui avancent ensemble, visible les jours suivant le lancement.', 'Una fila de puntos que avanzan juntos, visible en los días posteriores al lanzamiento.', 'Eine Reihe von Punkten, die gemeinsam wandern, sichtbar in den Tagen nach dem Start.')
    : p.craft === 'hubble'
      ? base + ' ' + tx('Debole (circa magnitudine 2): cercalo lontano dalle luci.', 'Faint (about magnitude 2): look for it away from lights.', 'Faible (magnitude 2 environ) : cherchez-le loin des lumières.', 'Débil (magnitud 2 aprox.): búscalo lejos de las luces.', 'Lichtschwach (etwa 2 mag): abseits von Lichtern suchen.')
      : base + ' ' + tx('Brillante come le stelle più luminose.', 'As bright as the brightest stars.', 'Aussi brillante que les étoiles les plus lumineuses.', 'Tan brillante como las estrellas más brillantes.', 'So hell wie die hellsten Sterne.');
}
