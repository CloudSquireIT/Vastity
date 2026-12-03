// Atlante della Luna: mari, crateri, montagne e siti Apollo con le coordinate selenografiche (IAU).
// Ingrandendo la Luna nel cielo compaiono i nomi; quelli nella parte buia sono attenuati e quelli lungo
// il terminatore (la linea tra luce e ombra, dove le ombre lunghe fanno risaltare il rilievo) evidenziati.
import { A, SkyFrame, V3, bodyAxes, v3 } from '../astro/astro';
import { lang } from '../i18n';

type Kind = 'mare' | 'crater' | 'mount' | 'site';
// [latino/inglese, italiano, francese, lat, lon (est positiva), tipo, spagnolo, tedesco]
const F: [string, string, string, number, number, Kind, string, string][] = [
  ['Mare Tranquillitatis', 'Mare della Tranquillità', 'Mer de la Tranquillité', 8.5, 31.4, 'mare', 'Mar de la Tranquilidad', 'Meer der Ruhe'],
  ['Mare Serenitatis', 'Mare della Serenità', 'Mer de la Sérénité', 28.0, 17.5, 'mare', 'Mar de la Serenidad', 'Meer der Heiterkeit'],
  ['Mare Imbrium', 'Mare delle Piogge', 'Mer des Pluies', 32.8, -15.6, 'mare', 'Mar de la Lluvia', 'Regenmeer'],
  ['Mare Crisium', 'Mare delle Crisi', 'Mer des Crises', 17.0, 59.1, 'mare', 'Mar de las Crisis', 'Meer der Gefahren'],
  ['Mare Fecunditatis', 'Mare della Fecondità', 'Mer de la Fécondité', -7.8, 51.3, 'mare', 'Mar de la Fecundidad', 'Meer der Fruchtbarkeit'],
  ['Mare Nectaris', 'Mare del Nettare', 'Mer du Nectar', -15.2, 35.5, 'mare', 'Mar del Néctar', 'Nektarmeer'],
  ['Mare Nubium', 'Mare delle Nubi', 'Mer des Nuées', -21.3, -16.6, 'mare', 'Mar de las Nubes', 'Wolkenmeer'],
  ['Mare Humorum', 'Mare degli Umori', 'Mer des Humeurs', -24.4, -38.6, 'mare', 'Mar de los Humores', 'Feuchtigkeitsmeer'],
  ['Mare Frigoris', 'Mare del Freddo', 'Mer du Froid', 56.0, 1.4, 'mare', 'Mar del Frío', 'Meer der Kälte'],
  ['Mare Vaporum', 'Mare dei Vapori', 'Mer des Vapeurs', 13.3, 3.6, 'mare', 'Mar de los Vapores', 'Meer der Dünste'],
  ['Oceanus Procellarum', 'Oceano delle Tempeste', 'Océan des Tempêtes', 18.4, -57.4, 'mare', 'Océano de las Tormentas', 'Ozean der Stürme'],
  ['Copernicus', 'Copernico', 'Copernic', 9.6, -20.1, 'crater', 'Copérnico', 'Kopernikus'],
  ['Tycho', 'Ticone', 'Tycho', -43.3, -11.2, 'crater', 'Tycho', 'Tycho'],
  ['Kepler', 'Keplero', 'Kepler', 8.1, -38.0, 'crater', 'Kepler', 'Kepler'],
  ['Plato', 'Platone', 'Platon', 51.6, -9.4, 'crater', 'Platón', 'Plato'],
  ['Aristarchus', 'Aristarco', 'Aristarque', 23.7, -47.4, 'crater', 'Aristarco', 'Aristarchus'],
  ['Clavius', 'Clavio', 'Clavius', -58.4, -14.4, 'crater', 'Clavius', 'Clavius'],
  ['Ptolemaeus', 'Tolomeo', 'Ptolémée', -9.3, -1.9, 'crater', 'Ptolomeo', 'Ptolemäus'],
  ['Langrenus', 'Langrenus', 'Langrenus', -8.9, 61.0, 'crater', 'Langrenus', 'Langrenus'],
  ['Petavius', 'Petavius', 'Petavius', -25.1, 60.4, 'crater', 'Petavius', 'Petavius'],
  ['Grimaldi', 'Grimaldi', 'Grimaldi', -5.2, -68.6, 'crater', 'Grimaldi', 'Grimaldi'],
  ['Archimedes', 'Archimede', 'Archimède', 29.7, -4.0, 'crater', 'Arquímedes', 'Archimedes'],
  ['Theophilus', 'Teofilo', 'Théophile', -11.4, 26.4, 'crater', 'Teófilo', 'Theophilus'],
  ['Eratosthenes', 'Eratostene', 'Ératosthène', 14.5, -11.3, 'crater', 'Eratóstenes', 'Eratosthenes'],
  ['Montes Apenninus', 'Appennini lunari', 'Apennins lunaires', 18.9, -3.7, 'mount', 'Montes Apeninos', 'Mondapenninen'],
  ['Apollo 11', 'Apollo 11', 'Apollo 11', 0.674, 23.47, 'site', 'Apolo 11', 'Apollo 11'],
  ['Apollo 15', 'Apollo 15', 'Apollo 15', 26.13, 3.63, 'site', 'Apolo 15', 'Apollo 15'],
  ['Apollo 17', 'Apollo 17', 'Apollo 17', 20.19, 30.77, 'site', 'Apolo 17', 'Apollo 17'],
];
const MOON_R = 1737.4;

export interface MoonFeature { name: string; kind: Kind; dir: V3; lit: boolean; terminator: boolean }

const nameOf = (f: typeof F[number]) => (lang === 'it' ? f[1] : lang === 'fr' ? f[2] : lang === 'es' ? f[6] : lang === 'de' ? f[7] : f[0]);

/** Normale alla superficie (EQJ) di un punto selenografico. */
function normalAt(ax: { X: V3; Y: V3; Z: V3 }, lat: number, lon: number): V3 {
  const la = lat * Math.PI / 180, lo = lon * Math.PI / 180;
  return v3.add(v3.add(v3.scale(ax.X, Math.cos(la) * Math.cos(lo)), v3.scale(ax.Y, Math.cos(la) * Math.sin(lo))), v3.scale(ax.Z, Math.sin(la)));
}

/** Particolari della faccia visibile, con la direzione dall'osservatore e l'illuminazione. */
export function moonFeatures(frame: SkyFrame, date: Date): MoonFeature[] {
  const moon = frame.bodies.find((b) => b.id === 'moon');
  if (!moon) return [];
  const ax = bodyAxes(A.Body.Moon, date);
  const toObs = v3.scale(moon.dir, -1);
  const out: MoonFeature[] = [];
  for (const f of F) {
    const n = normalAt(ax, f[3], f[4]);
    if (v3.dot(n, toObs) < 0.12) continue; // sul bordo o dietro
    const sunCos = v3.dot(n, frame.sunDir);
    const pos = v3.add(v3.scale(moon.dir, moon.distKm), v3.scale(n, MOON_R));
    out.push({ name: nameOf(f), kind: f[5], dir: v3.norm(pos), lit: sunCos > 0, terminator: sunCos > -0.05 && sunCos < 0.3 });
  }
  return out;
}

/** Nomi dei crateri e dei mari lungo il terminatore: i più belli da guardare al telescopio stanotte. */
export function terminatorHighlights(frame: SkyFrame, date: Date, max = 4): string[] {
  return moonFeatures(frame, date).filter((f) => f.terminator && f.kind !== 'site').sort((a, b) => (a.kind === 'crater' ? 0 : 1) - (b.kind === 'crater' ? 0 : 1)).slice(0, max).map((f) => f.name);
}
