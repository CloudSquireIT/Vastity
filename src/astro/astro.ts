// Calcoli astronomici: corpi del Sistema Solare, sistemi di riferimento, luoghi di osservazione.
import * as A from 'astronomy-engine';
import { AU_IN_KM, PC_IN_KM, radecToVec } from '../data/catalog';
import { tx } from '../i18n';
import { state } from '../state';

export type V3 = [number, number, number];

export const v3 = {
  sub: (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  add: (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  scale: (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a: V3) => Math.hypot(a[0], a[1], a[2]),
  norm: (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
};

const D2R = Math.PI / 180;

export interface BodyInfo {
  id: string;
  body?: A.Body;
  name: string;
  radiusKm: number;
  color: [number, number, number];
  kind: 'star' | 'planet' | 'dwarf' | 'moon';
  desc: string;
  /** Periodo orbitale in giorni (per disegnare le orbite). */
  period?: number;
  rings?: boolean;
}

export const BODIES: BodyInfo[] = [
  { id: 'sun', body: A.Body.Sun, name: tx('Sole', 'Sun', 'Soleil', 'Sol', 'Sonne'), radiusKm: 696340, color: [1, 0.95, 0.85], kind: 'star', desc: tx('La nostra stella: una nana gialla di 4,6 miliardi di anni.', 'Our star: a 4.6-billion-year-old yellow dwarf.', 'Notre étoile : une naine jaune de 4,6 milliards d\'années.', 'Nuestra estrella: una enana amarilla de 4600 millones de años.', 'Unser Stern: ein 4,6 Milliarden Jahre alter Gelber Zwerg.') },
  { id: 'mercury', body: A.Body.Mercury, name: tx('Mercurio', 'Mercury', 'Mercure', 'Mercurio', 'Merkur'), radiusKm: 2439.7, color: [0.62, 0.6, 0.58], kind: 'planet', period: 87.97, desc: tx('Il pianeta più vicino al Sole: un anno dura solo 88 giorni.', 'The closest planet to the Sun: a year lasts only 88 days.', 'La planète la plus proche du Soleil : une année ne dure que 88 jours.', 'El planeta más cercano al Sol: un año dura solo 88 días.', 'Der sonnennächste Planet: Ein Jahr dauert nur 88 Tage.') },
  { id: 'venus', body: A.Body.Venus, name: tx('Venere', 'Venus', 'Vénus', 'Venus', 'Venus'), radiusKm: 6051.8, color: [0.95, 0.88, 0.7], kind: 'planet', period: 224.7, desc: tx('La "stella del mattino": avvolta da nubi di acido solforico, è il pianeta più caldo.', 'The "morning star": wrapped in sulphuric acid clouds, it is the hottest planet.', 'L\'« étoile du berger » : enveloppée de nuages d\'acide sulfurique, c\'est la planète la plus chaude.', 'El «lucero del alba»: envuelto en nubes de ácido sulfúrico, es el planeta más caliente.', 'Der „Morgenstern“: In Wolken aus Schwefelsäure gehüllt, ist er der heißeste Planet.') },
  { id: 'earth', body: A.Body.Earth, name: tx('Terra', 'Earth', 'Terre', 'Tierra', 'Erde'), radiusKm: 6371, color: [0.3, 0.55, 0.95], kind: 'planet', period: 365.256, desc: tx('Casa. L\'unico posto conosciuto con la vita.', 'Home. The only place known to harbour life.', 'Notre maison. Le seul endroit connu abritant la vie.', 'Nuestro hogar. El único lugar conocido que alberga vida.', 'Unser Zuhause. Der einzige bekannte Ort mit Leben.') },
  { id: 'moon', body: A.Body.Moon, name: tx('Luna', 'Moon', 'Lune', 'Luna', 'Mond'), radiusKm: 1737.4, color: [0.78, 0.77, 0.75], kind: 'moon', period: 27.32, desc: tx('Il nostro satellite naturale, a circa 384.400 km.', 'Our natural satellite, about 384,400 km away.', 'Notre satellite naturel, à environ 384 400 km.', 'Nuestro satélite natural, a unos 384 400 km.', 'Unser natürlicher Trabant, etwa 384.400 km entfernt.') },
  { id: 'mars', body: A.Body.Mars, name: tx('Marte', 'Mars', 'Mars', 'Marte', 'Mars'), radiusKm: 3389.5, color: [0.86, 0.45, 0.28], kind: 'planet', period: 686.98, desc: tx('Il pianeta rosso, con il vulcano più alto del Sistema Solare.', 'The red planet, home to the tallest volcano in the Solar System.', 'La planète rouge, avec le plus haut volcan du Système solaire.', 'El planeta rojo, hogar del volcán más alto del Sistema Solar.', 'Der rote Planet mit dem höchsten Vulkan des Sonnensystems.') },
  { id: 'jupiter', body: A.Body.Jupiter, name: tx('Giove', 'Jupiter', 'Jupiter', 'Júpiter', 'Jupiter'), radiusKm: 69911, color: [0.86, 0.76, 0.62], kind: 'planet', period: 4332.6, desc: tx('Il gigante gassoso: potrebbe contenere oltre 1300 Terre.', 'The gas giant: it could hold more than 1,300 Earths.', 'La géante gazeuse : elle pourrait contenir plus de 1 300 Terres.', 'El gigante gaseoso: cabrían más de 1300 Tierras.', 'Der Gasriese: Mehr als 1.300 Erden hätten in ihm Platz.') },
  { id: 'saturn', body: A.Body.Saturn, name: tx('Saturno', 'Saturn', 'Saturne', 'Saturno', 'Saturn'), radiusKm: 58232, color: [0.92, 0.84, 0.62], kind: 'planet', period: 10759, rings: true, desc: tx('Il signore degli anelli, fatti di ghiaccio e roccia.', 'The lord of the rings, made of ice and rock.', 'Le seigneur des anneaux, faits de glace et de roche.', 'El señor de los anillos, hechos de hielo y roca.', 'Der Herr der Ringe – aus Eis und Gestein.') },
  { id: 'uranus', body: A.Body.Uranus, name: tx('Urano', 'Uranus', 'Uranus', 'Urano', 'Uranus'), radiusKm: 25362, color: [0.62, 0.85, 0.9], kind: 'planet', period: 30687, desc: tx('Ruota "sdraiato" su un fianco, con un\'inclinazione di 98°.', 'It spins lying on its side, tilted by 98°.', 'Elle tourne couchée sur le côté, inclinée de 98°.', 'Gira tumbado de lado, inclinado 98°.', 'Er rotiert auf der Seite liegend, um 98° geneigt.') },
  { id: 'neptune', body: A.Body.Neptune, name: tx('Nettuno', 'Neptune', 'Neptune', 'Neptuno', 'Neptun'), radiusKm: 24622, color: [0.35, 0.5, 0.95], kind: 'planet', period: 60190, desc: tx('Il pianeta più lontano, con venti fino a 2000 km/h.', 'The farthest planet, with winds up to 2,000 km/h.', 'La planète la plus lointaine, avec des vents jusqu\'à 2 000 km/h.', 'El planeta más lejano, con vientos de hasta 2000 km/h.', 'Der fernste Planet, mit Winden bis 2.000 km/h.') },
  { id: 'pluto', body: A.Body.Pluto, name: tx('Plutone', 'Pluto', 'Pluton', 'Plutón', 'Pluto'), radiusKm: 1188.3, color: [0.8, 0.7, 0.6], kind: 'dwarf', period: 90560, desc: tx('Pianeta nano con un cuore di ghiaccio di azoto.', 'A dwarf planet with a heart of nitrogen ice.', 'Une planète naine au cœur de glace d\'azote.', 'Un planeta enano con un corazón de hielo de nitrógeno.', 'Ein Zwergplanet mit einem Herz aus Stickstoffeis.') },
];

export const bodyById = (id: string) => BODIES.find((b) => b.id === id);

// ---------------------------------------------------------------------------
// Luoghi di osservazione (idea 4: il cielo visto da un altro mondo)
// ---------------------------------------------------------------------------

export interface ExoPlanet { name: string; aAU: number; periodD: number; radiusEarth: number; color: [number, number, number] }
export interface ExoSystem {
  starName: string;
  /** Numero Hipparcos della stella ospite, se è nel catalogo. */
  hip?: string;
  /** Posizione della stella ospite (EQJ, parsec dal Sole). */
  raDeg: number; decDeg: number; distPc: number;
  starRadiusSun: number; starTemp: number; absmag: number;
  planets: ExoPlanet[];
  observerIndex: number;
}

export interface Place {
  id: string;
  name: string;
  sub: string;
  body?: A.Body;
  lat?: number;
  lon?: number;
  ground: [number, number, number];
  sky: [number, number, number];
  exo?: ExoSystem;
  note: string;
  /** Per i luoghi celebri: il mondo a cui appartengono (es. 'mars' per Olympus Mons). */
  world?: string;
}

export const PLACES: Place[] = [
  { id: 'earth', name: tx('Terra', 'Earth', 'Terre', 'Tierra', 'Erde'), sub: tx('La tua posizione', 'Your location', 'Votre position', 'Tu ubicación', 'Dein Standort'), body: A.Body.Earth, ground: [0.11, 0.12, 0.11], sky: [0.25, 0.5, 0.95], note: '' },
  { id: 'moon', name: tx('Luna', 'Moon', 'Lune', 'Luna', 'Mond'), sub: tx('Mare della Tranquillità', 'Sea of Tranquillity', 'Mer de la Tranquillité', 'Mar de la Tranquilidad', 'Meer der Ruhe'), body: A.Body.Moon, lat: 0.67, lon: 23.47, ground: [0.16, 0.16, 0.16], sky: [0, 0, 0], note: tx('Nessuna atmosfera: le stelle si vedono anche di giorno. La Terra resta quasi ferma nel cielo.', 'No atmosphere: stars are visible even by day. Earth stays almost still in the sky.', 'Pas d\'atmosphère : les étoiles sont visibles même le jour. La Terre reste presque immobile dans le ciel.', 'Sin atmósfera: las estrellas se ven incluso de día. La Tierra está casi quieta en el cielo.', 'Keine Atmosphäre: Die Sterne sind sogar tagsüber zu sehen. Die Erde steht fast still am Himmel.') },
  { id: 'mercury', name: tx('Mercurio', 'Mercury', 'Mercure', 'Mercurio', 'Merkur'), sub: tx('Bacino Caloris', 'Caloris Basin', 'Bassin Caloris', 'Cuenca Caloris', 'Caloris-Becken'), body: A.Body.Mercury, lat: 30.5, lon: 170.2, ground: [0.14, 0.13, 0.12], sky: [0, 0, 0], note: tx('Il Sole appare tre volte più grande che dalla Terra.', 'The Sun looks three times larger than from Earth.', 'Le Soleil paraît trois fois plus grand que depuis la Terre.', 'El Sol parece tres veces más grande que desde la Tierra.', 'Die Sonne wirkt dreimal größer als von der Erde aus.') },
  { id: 'venus', name: tx('Venere', 'Venus', 'Vénus', 'Venus', 'Venus'), sub: tx('Sopra le nubi', 'Above the clouds', 'Au-dessus des nuages', 'Sobre las nubes', 'Über den Wolken'), body: A.Body.Venus, lat: 0, lon: 0, ground: [0.35, 0.28, 0.15], sky: [0.9, 0.7, 0.35], note: tx('Dalla superficie le nubi nascondono tutto: qui sei sopra di esse. Venere ruota al contrario!', 'From the surface the clouds hide everything: here you are above them. Venus spins backwards!', 'Depuis la surface, les nuages cachent tout : ici vous êtes au-dessus. Vénus tourne à l\'envers !', 'Desde la superficie las nubes lo ocultan todo: aquí estás por encima. ¡Venus gira al revés!', 'Von der Oberfläche aus verdecken die Wolken alles: Hier bist du über ihnen. Die Venus dreht sich rückwärts!') },
  { id: 'mars', name: tx('Marte', 'Mars', 'Mars', 'Marte', 'Mars'), sub: tx('Cratere Jezero', 'Jezero Crater', 'Cratère Jezero', 'Cráter Jezero', 'Jezero-Krater'), body: A.Body.Mars, lat: 18.38, lon: 77.58, ground: [0.2, 0.09, 0.05], sky: [0.75, 0.55, 0.4], note: tx('La Terra è una "stella del mattino" azzurra. Il tramonto su Marte è blu.', 'Earth is a blue "morning star". Sunsets on Mars are blue.', 'La Terre est une « étoile du matin » bleue. Les couchers de soleil sur Mars sont bleus.', 'La Tierra es un «lucero del alba» azul. Los atardeceres en Marte son azules.', 'Die Erde ist ein blauer „Morgenstern“. Sonnenuntergänge auf dem Mars sind blau.') },
  // luoghi celebri ricostruiti dalle quote vere (LOLA, MOLA)
  { id: 'olympus', world: 'mars', name: 'Olympus Mons', sub: tx('Marte · ai piedi della scarpata', 'Mars · at the foot of the scarp', 'Mars · au pied de l\'escarpement', 'Marte · al pie del escarpe', 'Mars · am Fuß der Steilwand'), body: A.Body.Mars, lat: 18.65, lon: -139.55, ground: [0.2, 0.09, 0.05], sky: [0.75, 0.55, 0.4],
    note: tx('Il vulcano più alto del Sistema Solare: la scarpata davanti a te è alta 7 km, la vetta (22 km) è 300 km più in là, oltre l\'orizzonte.', 'The tallest volcano in the Solar System: the cliff ahead is 7 km high; the summit (22 km) lies 300 km further, beyond the horizon.', 'Le plus haut volcan du Système solaire : la falaise devant vous mesure 7 km ; le sommet (22 km) est 300 km plus loin, au-delà de l\'horizon.', 'El volcán más alto del Sistema Solar: el acantilado de enfrente mide 7 km; la cima (22 km) está 300 km más allá, tras el horizonte.', 'Der höchste Vulkan des Sonnensystems: Die Klippe vor dir ist 7 km hoch; der Gipfel (22 km) liegt 300 km weiter, hinter dem Horizont.') },
  { id: 'valles', world: 'mars', name: 'Valles Marineris', sub: tx('Marte · Coprates Chasma', 'Mars · Coprates Chasma', 'Mars · Coprates Chasma', 'Marte · Coprates Chasma', 'Mars · Coprates Chasma'), body: A.Body.Mars, lat: -13.0, lon: -61.0, ground: [0.2, 0.09, 0.05], sky: [0.75, 0.55, 0.4],
    note: tx('Il canyon più grande del Sistema Solare: lungo 4000 km e profondo fino a 7 km. Le pareti si alzano a nord e a sud.', 'The largest canyon in the Solar System: 4,000 km long and up to 7 km deep. The walls rise to the north and south.', 'Le plus grand canyon du Système solaire : 4 000 km de long et jusqu\'à 7 km de profondeur. Les parois s\'élèvent au nord et au sud.', 'El cañón más grande del Sistema Solar: 4000 km de largo y hasta 7 km de profundidad. Las paredes se alzan al norte y al sur.', 'Der größte Canyon des Sonnensystems: 4.000 km lang und bis zu 7 km tief. Die Wände ragen im Norden und Süden auf.') },
  { id: 'gale', world: 'mars', name: tx('Cratere Gale', 'Gale Crater', 'Cratère Gale', 'Cráter Gale', 'Gale-Krater'), sub: tx('Marte · dove esplora Curiosity', 'Mars · where Curiosity explores', 'Mars · là où explore Curiosity', 'Marte · donde explora Curiosity', 'Mars · wo Curiosity forscht'), body: A.Body.Mars, lat: -4.59, lon: 137.44, ground: [0.2, 0.09, 0.05], sky: [0.75, 0.55, 0.4],
    note: tx('A sud-est si alza il Monte Sharp, 5 km di strati di roccia che raccontano l\'acqua antica di Marte.', 'To the south-east rises Mount Sharp, 5 km of rock layers telling the story of ancient water on Mars.', 'Au sud-est s\'élève le mont Sharp, 5 km de couches de roche qui racontent l\'eau ancienne de Mars.', 'Al sureste se alza el monte Sharp, 5 km de capas de roca que cuentan la historia del agua antigua en Marte.', 'Im Südosten erhebt sich Mount Sharp: 5 km Gesteinsschichten, die vom einstigen Wasser auf dem Mars erzählen.') },
  { id: 'hadley', world: 'moon', name: tx('Hadley-Apennino', 'Hadley-Apennine', 'Hadley-Apennin', 'Hadley-Apenino', 'Hadley-Apennin'), sub: tx('Luna · Apollo 15', 'Moon · Apollo 15', 'Lune · Apollo 15', 'Luna · Apolo 15', 'Mond · Apollo 15'), body: A.Body.Moon, lat: 26.13, lon: 3.63, ground: [0.16, 0.16, 0.16], sky: [0, 0, 0],
    note: tx('Il sito di Apollo 15 (1971): a est il Mons Hadley, alto 4,5 km, ai margini dei Montes Apenninus.', 'The Apollo 15 site (1971): to the east, Mons Hadley rises 4.5 km on the edge of the Montes Apenninus.', 'Le site d\'Apollo 15 (1971) : à l\'est, le mont Hadley culmine à 4,5 km au bord des Montes Apenninus.', 'El lugar del Apolo 15 (1971): al este, el Mons Hadley se alza 4,5 km en el borde de los Montes Apenninus.', 'Der Landeplatz von Apollo 15 (1971): Im Osten ragt Mons Hadley 4,5 km am Rand der Montes Apenninus auf.') },
  { id: 'tycho', world: 'moon', name: tx('Cratere Tycho', 'Tycho Crater', 'Cratère Tycho', 'Cráter Tycho', 'Krater Tycho'), sub: tx('Luna · vicino al picco centrale', 'Moon · near the central peak', 'Lune · près du pic central', 'Luna · cerca del pico central', 'Mond · nahe dem Zentralberg'), body: A.Body.Moon, lat: -43.05, lon: -11.2, ground: [0.16, 0.16, 0.16], sky: [0, 0, 0],
    note: tx('Un cratere giovane (108 milioni di anni), largo 86 km: tutto intorno le pareti salgono di quasi 5 km.', 'A young crater (108 million years old), 86 km wide: all around, the walls rise almost 5 km.', 'Un cratère jeune (108 millions d\'années), large de 86 km : tout autour, les parois s\'élèvent de près de 5 km.', 'Un cráter joven (108 millones de años), de 86 km de ancho: alrededor, las paredes se alzan casi 5 km.', 'Ein junger Krater (108 Millionen Jahre), 86 km breit: Ringsum ragen die Wände fast 5 km auf.') },
  { id: 'jupiter', name: tx('Giove', 'Jupiter', 'Jupiter', 'Júpiter', 'Jupiter'), sub: tx('Sopra le nubi', 'Above the clouds', 'Au-dessus des nuages', 'Sobre las nubes', 'Über den Wolken'), body: A.Body.Jupiter, lat: 10, lon: 0, ground: [0.25, 0.18, 0.12], sky: [0.2, 0.15, 0.1], note: tx('Un giorno dura meno di 10 ore: il cielo ruota velocissimo.', 'A day lasts less than 10 hours: the sky spins very fast.', 'Une journée dure moins de 10 heures : le ciel tourne très vite.', 'Un día dura menos de 10 horas: el cielo gira muy rápido.', 'Ein Tag dauert weniger als 10 Stunden: Der Himmel dreht sich sehr schnell.') },
  { id: 'saturn', name: tx('Saturno', 'Saturn', 'Saturne', 'Saturno', 'Saturn'), sub: tx('Sopra le nubi', 'Above the clouds', 'Au-dessus des nuages', 'Sobre las nubes', 'Über den Wolken'), body: A.Body.Saturn, lat: 20, lon: 0, ground: [0.3, 0.25, 0.15], sky: [0.2, 0.17, 0.1], note: tx('Il Sole è 90 volte più debole che dalla Terra.', 'The Sun is 90 times fainter than from Earth.', 'Le Soleil est 90 fois plus faible que depuis la Terre.', 'El Sol es 90 veces más débil que desde la Tierra.', 'Die Sonne ist 90-mal schwächer als von der Erde aus.') },
  { id: 'pluto', name: tx('Plutone', 'Pluto', 'Pluton', 'Plutón', 'Pluto'), sub: 'Sputnik Planitia', body: A.Body.Pluto, lat: 20, lon: 180, ground: [0.25, 0.22, 0.2], sky: [0, 0, 0], note: tx('Il Sole è solo una stella molto brillante.', 'The Sun is just a very bright star.', 'Le Soleil n\'est qu\'une étoile très brillante.', 'El Sol es solo una estrella muy brillante.', 'Die Sonne ist nur noch ein sehr heller Stern.') },
  {
    id: 'proxima', name: 'Proxima b', sub: tx('Proxima Centauri · 4,2 al', 'Proxima Centauri · 4.2 ly', 'Proxima du Centaure · 4,2 al', 'Próxima Centauri · 4,2 a. l.', 'Proxima Centauri · 4,2 Lj'), ground: [0.12, 0.05, 0.04], sky: [0.25, 0.08, 0.04],
    note: tx('Il pianeta più vicino fuori dal Sistema Solare. Probabilmente mostra sempre la stessa faccia alla sua stella. Guarda verso Cassiopea: il Sole è una stella in più.', 'The nearest planet outside the Solar System. It probably always shows the same face to its star. Look towards Cassiopeia: the Sun is an extra star there.', 'La planète la plus proche hors du Système solaire. Elle montre sans doute toujours la même face à son étoile. Regardez vers Cassiopée : le Soleil y est une étoile de plus.', 'El planeta más cercano fuera del Sistema Solar. Probablemente muestra siempre la misma cara a su estrella. Mira hacia Casiopea: allí el Sol es una estrella más.', 'Der nächste Planet außerhalb des Sonnensystems. Er zeigt seinem Stern wohl immer dieselbe Seite. Schau Richtung Kassiopeia: Dort ist die Sonne ein zusätzlicher Stern.'),
    exo: { starName: tx('Proxima Centauri', 'Proxima Centauri', 'Proxima du Centaure', 'Próxima Centauri', 'Proxima Centauri'), hip: '70890', raDeg: 217.4289, decDeg: -62.6795, distPc: 1.3012, starRadiusSun: 0.154, starTemp: 3042, absmag: 15.5, observerIndex: 0,
      planets: [
        { name: 'Proxima d', aAU: 0.02885, periodD: 5.12, radiusEarth: 0.8, color: [0.6, 0.5, 0.45] },
        { name: 'Proxima b', aAU: 0.04857, periodD: 11.19, radiusEarth: 1.07, color: [0.5, 0.35, 0.3] },
      ] },
  },
  {
    id: 'trappist', name: 'TRAPPIST-1e', sub: tx('TRAPPIST-1 · 40 al', 'TRAPPIST-1 · 40 ly', 'TRAPPIST-1 · 40 al', 'TRAPPIST-1 · 40 a. l.', 'TRAPPIST-1 · 40 Lj'), ground: [0.08, 0.05, 0.06], sky: [0.2, 0.06, 0.05],
    note: tx('Sette pianeti rocciosi vicinissimi tra loro: dal cielo di TRAPPIST-1e gli altri appaiono come lune.', 'Seven rocky planets packed close together: from TRAPPIST-1e the others look like moons.', 'Sept planètes rocheuses très proches les unes des autres : depuis TRAPPIST-1e, les autres ressemblent à des lunes.', 'Siete planetas rocosos muy juntos: desde TRAPPIST-1e los demás parecen lunas.', 'Sieben Gesteinsplaneten dicht beieinander: Von TRAPPIST-1e aus sehen die anderen wie Monde aus.'),
    exo: { starName: 'TRAPPIST-1', raDeg: 346.6223, decDeg: -5.0414, distPc: 12.43, starRadiusSun: 0.119, starTemp: 2566, absmag: 18.4, observerIndex: 3,
      planets: [
        { name: 'TRAPPIST-1b', aAU: 0.01154, periodD: 1.5109, radiusEarth: 1.116, color: [0.6, 0.45, 0.4] },
        { name: 'TRAPPIST-1c', aAU: 0.0158, periodD: 2.4218, radiusEarth: 1.097, color: [0.65, 0.55, 0.45] },
        { name: 'TRAPPIST-1d', aAU: 0.02227, periodD: 4.0496, radiusEarth: 0.788, color: [0.55, 0.6, 0.7] },
        { name: 'TRAPPIST-1e', aAU: 0.02925, periodD: 6.0996, radiusEarth: 0.92, color: [0.5, 0.6, 0.75] },
        { name: 'TRAPPIST-1f', aAU: 0.03849, periodD: 9.2067, radiusEarth: 1.045, color: [0.7, 0.75, 0.85] },
        { name: 'TRAPPIST-1g', aAU: 0.04683, periodD: 12.3529, radiusEarth: 1.129, color: [0.75, 0.8, 0.9] },
        { name: 'TRAPPIST-1h', aAU: 0.06189, periodD: 18.7729, radiusEarth: 0.755, color: [0.8, 0.85, 0.9] },
      ] },
  },
  {
    id: 'kepler186', name: 'Kepler-186f', sub: tx('Kepler-186 · 580 al', 'Kepler-186 · 580 ly', 'Kepler-186 · 580 al', 'Kepler-186 · 580 a. l.', 'Kepler-186 · 580 Lj'), ground: [0.1, 0.07, 0.05], sky: [0.35, 0.15, 0.08],
    note: tx('Il primo pianeta grande come la Terra trovato nella zona abitabile. Da qui le costellazioni sono già deformate.', 'The first Earth-sized planet found in a habitable zone. From here the constellations are already distorted.', 'La première planète de la taille de la Terre trouvée en zone habitable. D\'ici, les constellations sont déjà déformées.', 'El primer planeta del tamaño de la Tierra hallado en una zona habitable. Desde aquí las constelaciones ya están deformadas.', 'Der erste erdgroße Planet in einer habitablen Zone. Von hier aus sind die Sternbilder schon verzerrt.'),
    exo: { starName: 'Kepler-186', raDeg: 298.6527, decDeg: 43.955, distPc: 177.6, starRadiusSun: 0.523, starTemp: 3755, absmag: 8.6, observerIndex: 4,
      planets: [
        { name: 'Kepler-186b', aAU: 0.0378, periodD: 3.887, radiusEarth: 1.07, color: [0.6, 0.5, 0.4] },
        { name: 'Kepler-186c', aAU: 0.0574, periodD: 7.267, radiusEarth: 1.25, color: [0.6, 0.55, 0.5] },
        { name: 'Kepler-186d', aAU: 0.0861, periodD: 13.343, radiusEarth: 1.4, color: [0.65, 0.55, 0.5] },
        { name: 'Kepler-186e', aAU: 0.1216, periodD: 22.408, radiusEarth: 1.27, color: [0.55, 0.6, 0.65] },
        { name: 'Kepler-186f', aAU: 0.432, periodD: 129.94, radiusEarth: 1.17, color: [0.45, 0.55, 0.5] },
      ] },
  },
];

export const placeById = (id: string) => PLACES.find((p) => p.id === id) ?? PLACES[0];

export function observer() {
  const l = state.location;
  return new A.Observer(l.lat, l.lon, l.height);
}

const toV = (v: A.Vector): V3 => [v.x, v.y, v.z];

// ---------------------------------------------------------------------------
// Sistema di riferimento del cielo locale.
// Restituisce le righe della matrice EQJ → "orizzonte three.js"
// (x = Est, y = Zenit, z = Sud), così la camera che guarda -z guarda a Nord.
// ---------------------------------------------------------------------------

export interface SkyFrame {
  rows: [V3, V3, V3];
  observerPc: V3;
  observerHelioAU: V3 | null;
  bodies: SkyBody[];
  sunDir: V3;
  /** Altezza del "Sole" locale in gradi. */
  sunAlt: number;
}

export interface SkyBody {
  id: string;
  name: string;
  dir: V3;          // direzione EQJ unitaria
  distKm: number;
  angRadius: number; // radianti
  mag: number;
  color: [number, number, number];
  lightDir: V3;     // dal corpo verso la stella che lo illumina (EQJ)
  isStar: boolean;
  temp?: number;
  rings?: boolean;
  kind: string;
}

function frameFromAxes(E: V3, N: V3, U: V3): [V3, V3, V3] {
  return [E, U, [-N[0], -N[1], -N[2]]];
}

/** Assi del corpo in EQJ: X = meridiano zero, Z = polo nord, Y = 90° est (convenzione IAU). */
export function bodyAxes(body: A.Body, date: Date): { X: V3; Y: V3; Z: V3 } {
  const ax = A.RotationAxis(body, date);
  const pole = toV(ax.north);
  const a0 = ax.ra * 15 * D2R;
  const node: V3 = [-Math.sin(a0), Math.cos(a0), 0];
  const W = ax.spin * D2R;
  const pxn = v3.cross(pole, node);
  const X: V3 = v3.add(v3.scale(node, Math.cos(W)), v3.scale(pxn, Math.sin(W)));
  return { X, Y: v3.cross(pole, X), Z: pole };
}

function bodySurfaceFrame(body: A.Body, date: Date, latDeg: number, lonDeg: number) {
  const { X, Y, Z: pole } = bodyAxes(body, date);
  const lat = latDeg * D2R, lon = lonDeg * D2R;
  const eq = v3.add(v3.scale(X, Math.cos(lon)), v3.scale(Y, Math.sin(lon)));
  const U = v3.add(v3.scale(eq, Math.cos(lat)), v3.scale(pole, Math.sin(lat)));
  const E = v3.norm(v3.add(v3.scale(X, -Math.sin(lon)), v3.scale(Y, Math.cos(lon))));
  const N = v3.cross(U, E);
  return { E, N, U };
}

function earthFrame(date: Date): [V3, V3, V3] {
  const rot = A.Rotation_EQJ_HOR(date, observer());
  // HOR: x = Nord, y = Ovest, z = Zenit
  const cols = [new A.Vector(1, 0, 0, A.MakeTime(date)), new A.Vector(0, 1, 0, A.MakeTime(date)), new A.Vector(0, 0, 1, A.MakeTime(date))]
    .map((e) => A.RotateVector(rot, e));
  // riga i della matrice = immagine dell'asse i del frame orizzontale espresso in EQJ
  const N: V3 = [cols[0].x, cols[1].x, cols[2].x];
  const Wst: V3 = [cols[0].y, cols[1].y, cols[2].y];
  const U: V3 = [cols[0].z, cols[1].z, cols[2].z];
  return frameFromAxes([-Wst[0], -Wst[1], -Wst[2]], N, U);
}

let frameCache: { key: string; rows: [V3, V3, V3] } | null = null;
export function earthRows(date: Date) {
  const key = `${Math.round(date.getTime() / 200)}|${state.location.lat}|${state.location.lon}`;
  if (frameCache?.key !== key) frameCache = { key, rows: earthFrame(date) };
  return frameCache.rows;
}

/** Altezza/azimut (gradi) di una direzione EQJ vista dalla posizione dell'utente sulla Terra. */
export function eqjToHor(dir: V3, date: Date) {
  const r = earthRows(date);
  const x = v3.dot(r[0], dir), y = v3.dot(r[1], dir), z = v3.dot(r[2], dir);
  const alt = Math.asin(Math.max(-1, Math.min(1, y))) / D2R;
  let az = Math.atan2(x, -z) / D2R;
  if (az < 0) az += 360;
  return { alt, az };
}

export function horToEqj(altDeg: number, azDeg: number, date: Date): V3 {
  const r = earthRows(date);
  const alt = altDeg * D2R, az = azDeg * D2R;
  const h: V3 = [Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt)];
  // trasposta (matrice ortonormale)
  return [
    r[0][0] * h[0] + r[1][0] * h[1] + r[2][0] * h[2],
    r[0][1] * h[0] + r[1][1] * h[1] + r[2][1] * h[2],
    r[0][2] * h[0] + r[1][2] * h[1] + r[2][2] * h[2],
  ];
}

function sunMagAt(distAU: number) { return -26.74 + 5 * Math.log10(distAU); }

function planetMag(b: BodyInfo, date: Date, distFromObsAU: number) {
  if (!b.body) return 99;
  if (b.id === 'earth') {
    const r = v3.len(toV(A.HelioVector(A.Body.Earth, date)));
    return -3.99 + 5 * Math.log10(r * distFromObsAU);
  }
  try {
    const ill = A.Illumination(b.body, date);
    const geo = v3.len(toV(A.GeoVector(b.body, date, false)));
    return ill.mag + 5 * Math.log10(distFromObsAU / geo);
  } catch { return 99; }
}

/** Calcola il cielo visto da un luogo (Terra, altri pianeti, esopianeti) in un istante. */
export function skyFrame(place: Place, date: Date): SkyFrame {
  if (place.exo) return exoFrame(place, date);
  const bodies: SkyBody[] = [];
  let rows: [V3, V3, V3];
  let obsHelio: V3;
  if (place.id === 'earth') {
    rows = earthRows(date);
    const obs = observer();
    const earthH = toV(A.HelioVector(A.Body.Earth, date));
    const ov = toV(A.ObserverVector(date, obs, false));
    obsHelio = v3.add(earthH, ov);
    for (const b of BODIES) {
      if (b.id === 'earth' || !b.body) continue;
      const eq = A.Equator(b.body, date, obs, false, true);
      const vec = toV(eq.vec);
      const dist = eq.dist;
      const helio = b.id === 'sun' ? [0, 0, 0] as V3 : toV(A.HelioVector(b.body, date));
      const isSun = b.id === 'sun';
      bodies.push({
        id: b.id, name: b.name, dir: v3.norm(vec), distKm: dist * AU_IN_KM,
        angRadius: Math.atan(b.radiusKm / (dist * AU_IN_KM)),
        mag: isSun ? sunMagAt(dist) : planetMag(b, date, dist),
        color: b.color, lightDir: isSun ? [0, 0, 1] : v3.norm(v3.scale(helio, -1)),
        isStar: isSun, temp: isSun ? 5772 : undefined, rings: b.rings, kind: b.kind,
      });
    }
  } else {
    const body = place.body!;
    const f = bodySurfaceFrame(body, date, place.lat ?? 0, place.lon ?? 0);
    rows = frameFromAxes(f.E, f.N, f.U);
    const info = BODIES.find((b) => b.body === body)!;
    obsHelio = v3.add(toV(A.HelioVector(body, date)), v3.scale(f.U, (info.radiusKm * 1.0005) / AU_IN_KM));
    for (const b of BODIES) {
      if (!b.body || b.body === body) continue;
      const helio: V3 = b.id === 'sun' ? [0, 0, 0] : toV(A.HelioVector(b.body, date));
      const rel = v3.sub(helio, obsHelio);
      const dist = v3.len(rel);
      const isSun = b.id === 'sun';
      bodies.push({
        id: b.id, name: b.name, dir: v3.norm(rel), distKm: dist * AU_IN_KM,
        angRadius: Math.atan(b.radiusKm / (dist * AU_IN_KM)),
        mag: isSun ? sunMagAt(dist) : planetMag(b, date, dist),
        color: b.color, lightDir: isSun ? [0, 0, 1] : v3.norm(v3.scale(helio, -1)),
        isStar: isSun, temp: isSun ? 5772 : undefined, rings: b.rings, kind: b.kind,
      });
    }
  }
  const sun = bodies.find((b) => b.id === 'sun')!;
  const sunAlt = Math.asin(v3.dot(rows[1], sun.dir)) / D2R;
  return { rows, observerPc: v3.scale(obsHelio, AU_IN_KM / PC_IN_KM), observerHelioAU: obsHelio, bodies, sunDir: sun.dir, sunAlt };
}

function exoFrame(place: Place, date: Date): SkyFrame {
  const sys = place.exo!;
  const starPos = v3.scale(radecToVec(sys.raDeg, sys.decDeg), sys.distPc);
  const los = v3.norm(starPos);
  // piano orbitale "di taglio" rispetto alla Terra (i pianeti transitano)
  const pole = v3.norm(v3.cross(los, [0, 0, 1]));
  const u = los;
  const w = v3.cross(pole, u);
  const days = date.getTime() / 86400000;
  const pPos = sys.planets.map((p, i) => {
    const th = (2 * Math.PI * days) / p.periodD + i * 1.7;
    return v3.add(v3.scale(u, p.aAU * Math.cos(th)), v3.scale(w, p.aAU * Math.sin(th)));
  });
  const me = pPos[sys.observerIndex];
  const toStar = v3.norm(v3.scale(me, -1));
  // pianeta in rotazione sincrona: la stella resta ferma a 25° sull'orizzonte
  const zen = 65 * D2R;
  const U = v3.norm(v3.add(v3.scale(toStar, Math.cos(zen)), v3.scale(pole, Math.sin(zen))));
  const N = v3.norm(v3.sub(pole, v3.scale(U, v3.dot(pole, U))));
  const E = v3.cross(N, U);
  const rows = frameFromAxes(E, N, U);
  const bodies: SkyBody[] = [];
  const meDist = v3.len(me);
  bodies.push({
    id: 'host', name: sys.starName, dir: toStar, distKm: meDist * AU_IN_KM,
    angRadius: Math.atan((sys.starRadiusSun * 696340) / (meDist * AU_IN_KM)),
    mag: sys.absmag + 5 * Math.log10((meDist * AU_IN_KM) / PC_IN_KM) - 5,
    color: [1, 0.6, 0.4], lightDir: [0, 0, 1], isStar: true, temp: sys.starTemp, kind: 'star',
  });
  sys.planets.forEach((p, i) => {
    if (i === sys.observerIndex) return;
    const rel = v3.sub(pPos[i], me);
    const d = v3.len(rel);
    const R = p.radiusEarth * 6371;
    const lum = Math.pow(10, -0.4 * (sys.absmag - 4.83));
    // magnitudine approssimata di un pianeta roccioso (albedo 0.3)
    const flux = (lum * 0.3 * Math.pow(R / AU_IN_KM, 2)) / (4 * Math.pow(v3.len(pPos[i]), 2) * Math.pow(d, 2));
    bodies.push({
      id: `exo-${i}`, name: p.name, dir: v3.norm(rel), distKm: d * AU_IN_KM,
      angRadius: Math.atan(R / (d * AU_IN_KM)), mag: -26.74 - 2.5 * Math.log10(Math.max(flux, 1e-30)),
      color: p.color, lightDir: v3.norm(v3.scale(pPos[i], -1)), isStar: false, kind: 'planet',
    });
  });
  const sunAlt = Math.asin(v3.dot(rows[1], toStar)) / D2R;
  return { rows, observerPc: starPos, observerHelioAU: null, bodies, sunDir: toStar, sunAlt };
}

// ---------------------------------------------------------------------------
// Utilità per alba/tramonto e crepuscolo
// ---------------------------------------------------------------------------

export function riseSet(body: A.Body, date: Date) {
  const obs = observer();
  const start = new Date(date.getTime() - 12 * 3600e3);
  const safe = (f: () => A.AstroTime | null) => { try { return f()?.date ?? null; } catch { return null; } };
  return {
    rise: safe(() => A.SearchRiseSet(body, obs, +1, start, 1.5)),
    set: safe(() => A.SearchRiseSet(body, obs, -1, start, 1.5)),
    transit: (() => { try { return A.SearchHourAngle(body, obs, 0, start).time.date; } catch { return null; } })(),
  };
}

/** Alba/transito/tramonto di una stella fissa (ra in gradi). */
export function starRiseSet(raDeg: number, decDeg: number, date: Date) {
  A.DefineStar(A.Body.Star1, raDeg / 15, decDeg, 1000);
  const r = riseSet(A.Body.Star1, date);
  const lat = state.location.lat;
  const circumpolar = lat >= 0 ? decDeg > 90 - lat : decDeg < -90 - lat;
  return { ...r, circumpolar, neverRises: lat >= 0 ? decDeg < lat - 90 : decDeg > 90 + lat };
}

export function moonPhaseName(deg: number) {
  if (deg < 10 || deg > 350) return tx('Luna nuova', 'New Moon', 'Nouvelle lune', 'Luna nueva', 'Neumond');
  if (deg < 80) return tx('Luna crescente', 'Waxing crescent', 'Premier croissant', 'Luna creciente', 'Zunehmende Sichel');
  if (deg < 100) return tx('Primo quarto', 'First quarter', 'Premier quartier', 'Cuarto creciente', 'Erstes Viertel');
  if (deg < 170) return tx('Gibbosa crescente', 'Waxing gibbous', 'Gibbeuse croissante', 'Gibosa creciente', 'Zunehmender Mond');
  if (deg < 190) return tx('Luna piena', 'Full Moon', 'Pleine lune', 'Luna llena', 'Vollmond');
  if (deg < 260) return tx('Gibbosa calante', 'Waning gibbous', 'Gibbeuse décroissante', 'Gibosa menguante', 'Abnehmender Mond');
  if (deg < 280) return tx('Ultimo quarto', 'Last quarter', 'Dernier quartier', 'Cuarto menguante', 'Letztes Viertel');
  return tx('Luna calante', 'Waning crescent', 'Dernier croissant', 'Luna menguante', 'Abnehmende Sichel');
}

export function sunAltitude(date: Date) {
  const obs = observer();
  const eq = A.Equator(A.Body.Sun, date, obs, true, true);
  return A.Horizon(date, obs, eq.ra, eq.dec).altitude;
}

/** Inizio/fine della notte astronomica attorno a `date`. */
export function nightWindow(date: Date) {
  const obs = observer();
  // mezzogiorno solare del luogo osservato (non del telefono): conta anche per un luogo cercato
  // dall'altra parte del mondo
  const lonH = state.location.lon / 15;
  const solar = date.getTime() + lonH * 3600e3;
  const day = Math.floor(solar / 86400e3) * 86400e3;
  const solarNoon = (solar - day) / 3600e3 < 12 ? day - 12 * 3600e3 : day + 12 * 3600e3;
  const noon = new Date(solarNoon - lonH * 3600e3);
  const find = (dir: number, alt: number, from: Date) => { try { return A.SearchAltitude(A.Body.Sun, obs, dir, from, 1, alt)?.date ?? null; } catch { return null; } };
  const dusk = find(-1, -18, noon) ?? find(-1, -12, noon) ?? find(-1, -6, noon);
  const dawn = dusk ? (find(+1, -18, dusk) ?? find(+1, -12, dusk) ?? find(+1, -6, dusk)) : null;
  const sunset = find(-1, -0.833, noon);
  return { sunset, dusk, dawn };
}

export { A };
