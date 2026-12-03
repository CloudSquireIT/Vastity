// Idea 2 — "Viaggio della luce": cosa succedeva sulla Terra quando è partita la luce che vedi.
import { num, pick, tx } from '../i18n';

/** [anno (negativo = a.C.), italiano, inglese, francese] in ordine cronologico. */
const EVENTS_RAW: [number, string, string, string, string, string][] = [
  [-13.8e9, 'il Big Bang: nasceva l\'universo stesso', 'the Big Bang: the universe itself was born', 'le Big Bang : l\'univers lui-même naissait', 'el Big Bang: nacía el propio universo', 'der Urknall: Das Universum selbst entstand'],
  [-13.2e9, 'si accendevano le prime stelle dell\'universo', 'the first stars in the universe were lighting up', 'les premières étoiles de l\'univers s\'allumaient', 'se encendían las primeras estrellas del universo', 'die ersten Sterne des Universums leuchteten auf'],
  [-10e9, 'si formava il disco della Via Lattea', 'the disc of the Milky Way was forming', 'le disque de la Voie lactée se formait', 'se formaba el disco de la Vía Láctea', 'die Scheibe der Milchstraße bildete sich'],
  [-4.6e9, 'nasceva il Sole da una nube di gas e polvere', 'the Sun was born from a cloud of gas and dust', 'le Soleil naissait d\'un nuage de gaz et de poussière', 'el Sol nacía de una nube de gas y polvo', 'die Sonne entstand aus einer Wolke aus Gas und Staub'],
  [-4.5e9, 'una collisione gigante formava la Luna', 'a giant collision was forming the Moon', 'une collision géante formait la Lune', 'una colisión gigante formaba la Luna', 'ein gewaltiger Zusammenstoß formte den Mond'],
  [-3.8e9, 'comparivano le prime forme di vita negli oceani', 'the first life was appearing in the oceans', 'les premières formes de vie apparaissaient dans les océans', 'la primera vida aparecía en los océanos', 'das erste Leben erschien in den Ozeanen'],
  [-2.4e9, 'i cianobatteri riempivano l\'aria di ossigeno', 'cyanobacteria were filling the air with oxygen', 'les cyanobactéries remplissaient l\'air d\'oxygène', 'las cianobacterias llenaban el aire de oxígeno', 'Cyanobakterien füllten die Luft mit Sauerstoff'],
  [-540e6, 'esplodeva la vita: l\'esplosione del Cambriano', 'life was exploding: the Cambrian explosion', 'la vie explosait : l\'explosion cambrienne', 'la vida explotaba: la explosión cámbrica', 'das Leben explodierte: die Kambrische Explosion'],
  [-375e6, 'i primi animali uscivano dall\'acqua', 'the first animals were crawling out of the water', 'les premiers animaux sortaient de l\'eau', 'los primeros animales salían del agua', 'die ersten Tiere krochen aus dem Wasser'],
  [-230e6, 'comparivano i primi dinosauri', 'the first dinosaurs were appearing', 'les premiers dinosaures apparaissaient', 'aparecían los primeros dinosaurios', 'die ersten Dinosaurier erschienen'],
  [-66e6, 'un asteroide poneva fine all\'era dei dinosauri', 'an asteroid was ending the age of the dinosaurs', 'un astéroïde mettait fin à l\'ère des dinosaures', 'un asteroide ponía fin a la era de los dinosaurios', 'ein Asteroid beendete das Zeitalter der Dinosaurier'],
  [-55e6, 'comparivano i primi primati', 'the first primates were appearing', 'les premiers primates apparaissaient', 'aparecían los primeros primates', 'die ersten Primaten erschienen'],
  [-7e6, 'i nostri antenati iniziavano a camminare su due zampe', 'our ancestors were starting to walk on two legs', 'nos ancêtres commençaient à marcher sur deux jambes', 'nuestros antepasados empezaban a caminar sobre dos piernas', 'unsere Vorfahren begannen, auf zwei Beinen zu gehen'],
  [-3.2e6, 'viveva Lucy, l\'australopiteco', 'Lucy the australopithecine was alive', 'vivait Lucy, l\'australopithèque', 'vivía Lucy, la australopiteca', 'die Australopithecine Lucy lebte'],
  [-2.5e6, 'i primi esseri umani scheggiavano utensili di pietra', 'the first humans were chipping stone tools', 'les premiers humains taillaient des outils en pierre', 'los primeros humanos tallaban herramientas de piedra', 'die ersten Menschen schlugen Steinwerkzeuge'],
  [-1e6, 'gli esseri umani addomesticavano il fuoco', 'humans were taming fire', 'les humains domestiquaient le feu', 'los humanos dominaban el fuego', 'die Menschen zähmten das Feuer'],
  [-300000, 'comparivano i primi Homo sapiens in Africa', 'the first Homo sapiens were appearing in Africa', 'les premiers Homo sapiens apparaissaient en Afrique', 'aparecían en África los primeros Homo sapiens', 'in Afrika erschienen die ersten Homo sapiens'],
  [-70000, 'i sapiens iniziavano a uscire dall\'Africa', 'Homo sapiens were beginning to leave Africa', 'les sapiens commençaient à quitter l\'Afrique', 'el Homo sapiens empezaba a salir de África', 'der Homo sapiens begann, Afrika zu verlassen'],
  [-40000, 'i Neanderthal vivevano ancora in Europa', 'Neanderthals still lived in Europe', 'les Néandertaliens vivaient encore en Europe', 'los neandertales aún vivían en Europa', 'in Europa lebten noch Neandertaler'],
  [-36000, 'qualcuno dipingeva la grotta Chauvet', 'someone was painting the Chauvet Cave', 'quelqu\'un peignait la grotte Chauvet', 'alguien pintaba la cueva de Chauvet', 'jemand bemalte die Chauvet-Höhle'],
  [-17000, 'si dipingevano i tori della grotta di Lascaux', 'the bulls of Lascaux were being painted', 'on peignait les taureaux de la grotte de Lascaux', 'se pintaban los toros de Lascaux', 'die Stiere von Lascaux wurden gemalt'],
  [-11600, 'finiva l\'ultima era glaciale', 'the last ice age was ending', 'la dernière période glaciaire s\'achevait', 'terminaba la última glaciación', 'die letzte Eiszeit ging zu Ende'],
  [-9500, 'si costruiva Göbekli Tepe, il tempio più antico', 'Göbekli Tepe, the oldest temple, was being built', 'on construisait Göbekli Tepe, le plus ancien temple', 'se construía Göbekli Tepe, el templo más antiguo', 'Göbekli Tepe, der älteste Tempel, wurde gebaut'],
  [-7000, 'nascevano i primi villaggi agricoli', 'the first farming villages were appearing', 'naissaient les premiers villages agricoles', 'aparecían las primeras aldeas agrícolas', 'die ersten Bauerndörfer entstanden'],
  [-3200, 'in Mesopotamia si inventava la scrittura', 'writing was being invented in Mesopotamia', 'l\'écriture était inventée en Mésopotamie', 'se inventaba la escritura en Mesopotamia', 'in Mesopotamien wurde die Schrift erfunden'],
  [-3000, 'si innalzavano le pietre di Stonehenge', 'the stones of Stonehenge were being raised', 'on dressait les pierres de Stonehenge', 'se levantaban las piedras de Stonehenge', 'die Steine von Stonehenge wurden aufgerichtet'],
  [-2560, 'si completava la Grande Piramide di Giza', 'the Great Pyramid of Giza was being completed', 'on achevait la Grande Pyramide de Gizeh', 'se terminaba la Gran Pirámide de Guiza', 'die Große Pyramide von Gizeh wurde vollendet'],
  [-1750, 'Hammurabi scriveva il suo codice di leggi', 'Hammurabi was writing his code of laws', 'Hammurabi rédigeait son code de lois', 'Hammurabi escribía su código de leyes', 'Hammurabi schrieb seinen Gesetzeskodex'],
  [-1323, 'veniva sepolto Tutankhamon', 'Tutankhamun was being buried', 'Toutânkhamon était enterré', 'enterraban a Tutankamón', 'Tutanchamun wurde bestattet'],
  [-1200, 'cadeva Troia (secondo la leggenda)', 'Troy was falling (according to legend)', 'Troie tombait (selon la légende)', 'caía Troya (según la leyenda)', 'Troja fiel (der Legende nach)'],
  [-776, 'si svolgevano le prime Olimpiadi', 'the first Olympic Games were held', 'avaient lieu les premiers Jeux olympiques', 'se celebraban los primeros Juegos Olímpicos', 'die ersten Olympischen Spiele fanden statt'],
  [-753, 'secondo la tradizione veniva fondata Roma', 'Rome was founded, according to tradition', 'Rome était fondée, selon la tradition', 'se fundaba Roma, según la tradición', 'Rom wurde der Überlieferung nach gegründet'],
  [-585, 'Talete prevedeva un\'eclissi di Sole', 'Thales was predicting a solar eclipse', 'Thalès prédisait une éclipse de Soleil', 'Tales predecía un eclipse de Sol', 'Thales sagte eine Sonnenfinsternis voraus'],
  [-490, 'si combatteva la battaglia di Maratona', 'the Battle of Marathon was being fought', 'se déroulait la bataille de Marathon', 'se libraba la batalla de Maratón', 'die Schlacht von Marathon wurde geschlagen'],
  [-432, 'si completava il Partenone ad Atene', 'the Parthenon in Athens was being completed', 'on achevait le Parthénon à Athènes', 'se terminaba el Partenón de Atenas', 'der Parthenon in Athen wurde vollendet'],
  [-399, 'moriva Socrate', 'Socrates was dying', 'Socrate mourait', 'moría Sócrates', 'Sokrates starb'],
  [-323, 'moriva Alessandro Magno', 'Alexander the Great was dying', 'Alexandre le Grand mourait', 'moría Alejandro Magno', 'Alexander der Große starb'],
  [-240, 'Eratostene misurava la circonferenza della Terra', 'Eratosthenes was measuring the Earth\'s circumference', 'Ératosthène mesurait la circonférence de la Terre', 'Eratóstenes medía la circunferencia de la Tierra', 'Eratosthenes maß den Erdumfang'],
  [-218, 'Annibale attraversava le Alpi con gli elefanti', 'Hannibal was crossing the Alps with elephants', 'Hannibal franchissait les Alpes avec ses éléphants', 'Aníbal cruzaba los Alpes con elefantes', 'Hannibal überquerte mit Elefanten die Alpen'],
  [-44, 'veniva assassinato Giulio Cesare', 'Julius Caesar was being assassinated', 'Jules César était assassiné', 'asesinaban a Julio César', 'Julius Caesar wurde ermordet'],
  [0, 'iniziava l\'anno zero del nostro calendario', 'year zero of our calendar was beginning', 'commençait l\'an zéro de notre calendrier', 'comenzaba el año cero de nuestro calendario', 'das Jahr null unserer Zeitrechnung begann'],
  [79, 'il Vesuvio seppelliva Pompei', 'Vesuvius was burying Pompeii', 'le Vésuve ensevelissait Pompéi', 'el Vesubio sepultaba Pompeya', 'der Vesuv begrub Pompeji'],
  [80, 'si inaugurava il Colosseo', 'the Colosseum was being inaugurated', 'on inaugurait le Colisée', 'se inauguraba el Coliseo', 'das Kolosseum wurde eingeweiht'],
  [150, 'Tolomeo scriveva l\'Almagesto e catalogava le stelle', 'Ptolemy was writing the Almagest and cataloguing the stars', 'Ptolémée écrivait l\'Almageste et cataloguait les étoiles', 'Ptolomeo escribía el Almagesto y catalogaba las estrellas', 'Ptolemäus schrieb den Almagest und katalogisierte die Sterne'],
  [476, 'cadeva l\'Impero romano d\'Occidente', 'the Western Roman Empire was falling', 'l\'Empire romain d\'Occident tombait', 'caía el Imperio romano de Occidente', 'das Weströmische Reich fiel'],
  [622, 'nasceva il calendario islamico', 'the Islamic calendar was beginning', 'naissait le calendrier musulman', 'comenzaba el calendario islámico', 'der islamische Kalender begann'],
  [800, 'Carlo Magno veniva incoronato imperatore', 'Charlemagne was being crowned emperor', 'Charlemagne était couronné empereur', 'Carlomagno era coronado emperador', 'Karl der Große wurde zum Kaiser gekrönt'],
  [1000, 'i Vichinghi arrivavano in America', 'the Vikings were reaching America', 'les Vikings atteignaient l\'Amérique', 'los vikingos llegaban a América', 'die Wikinger erreichten Amerika'],
  [1054, 'si vedeva in pieno giorno la supernova che creò la Nebulosa del Granchio', 'the supernova that made the Crab Nebula was visible in broad daylight', 'la supernova à l\'origine de la nébuleuse du Crabe était visible en plein jour', 'la supernova que creó la Nebulosa del Cangrejo era visible en pleno día', 'die Supernova, die den Krebsnebel schuf, war am helllichten Tag zu sehen'],
  [1088, 'nasceva a Bologna la prima università del mondo', 'the world\'s first university was founded in Bologna', 'naissait à Bologne la première université du monde', 'se fundaba en Bolonia la primera universidad del mundo', 'in Bologna wurde die erste Universität der Welt gegründet'],
  [1271, 'Marco Polo partiva per la Cina', 'Marco Polo was setting off for China', 'Marco Polo partait pour la Chine', 'Marco Polo partía hacia China', 'Marco Polo brach nach China auf'],
  [1321, 'Dante completava la Divina Commedia', 'Dante was completing the Divine Comedy', 'Dante achevait la Divine Comédie', 'Dante terminaba la Divina Comedia', 'Dante vollendete die Göttliche Komödie'],
  [1348, 'la peste nera devastava l\'Europa', 'the Black Death was ravaging Europe', 'la peste noire ravageait l\'Europe', 'la peste negra asolaba Europa', 'der Schwarze Tod wütete in Europa'],
  [1436, 'Brunelleschi completava la cupola di Firenze', 'Brunelleschi was completing the dome of Florence', 'Brunelleschi achevait la coupole de Florence', 'Brunelleschi terminaba la cúpula de Florencia', 'Brunelleschi vollendete die Kuppel von Florenz'],
  [1455, 'Gutenberg stampava la prima Bibbia', 'Gutenberg was printing the first Bible', 'Gutenberg imprimait la première Bible', 'Gutenberg imprimía la primera Biblia', 'Gutenberg druckte die erste Bibel'],
  [1492, 'Colombo arrivava in America', 'Columbus was reaching America', 'Christophe Colomb atteignait l\'Amérique', 'Colón llegaba a América', 'Kolumbus erreichte Amerika'],
  [1503, 'Leonardo iniziava a dipingere la Gioconda', 'Leonardo was starting to paint the Mona Lisa', 'Léonard commençait à peindre la Joconde', 'Leonardo empezaba a pintar la Gioconda', 'Leonardo begann, die Mona Lisa zu malen'],
  [1512, 'Michelangelo completava la Cappella Sistina', 'Michelangelo was finishing the Sistine Chapel', 'Michel-Ange achevait la chapelle Sixtine', 'Miguel Ángel terminaba la Capilla Sixtina', 'Michelangelo vollendete die Sixtinische Kapelle'],
  [1543, 'Copernico metteva il Sole al centro', 'Copernicus was putting the Sun at the centre', 'Copernic plaçait le Soleil au centre', 'Copérnico ponía el Sol en el centro', 'Kopernikus stellte die Sonne in die Mitte'],
  [1572, 'Tycho Brahe osservava una "stella nuova"', 'Tycho Brahe was observing a "new star"', 'Tycho Brahe observait une « nouvelle étoile »', 'Tycho Brahe observaba una «estrella nueva»', 'Tycho Brahe beobachtete einen „neuen Stern“'],
  [1610, 'Galileo puntava il telescopio verso Giove', 'Galileo was pointing his telescope at Jupiter', 'Galilée pointait sa lunette vers Jupiter', 'Galileo apuntaba su telescopio a Júpiter', 'Galilei richtete sein Fernrohr auf Jupiter'],
  [1687, 'Newton pubblicava la legge di gravitazione', 'Newton was publishing the law of gravitation', 'Newton publiait la loi de la gravitation', 'Newton publicaba la ley de la gravitación', 'Newton veröffentlichte das Gravitationsgesetz'],
  [1769, 'Watt brevettava la macchina a vapore', 'Watt was patenting the steam engine', 'Watt brevetait la machine à vapeur', 'Watt patentaba la máquina de vapor', 'Watt ließ die Dampfmaschine patentieren'],
  [1776, 'veniva firmata la Dichiarazione d\'Indipendenza americana', 'the American Declaration of Independence was being signed', 'on signait la Déclaration d\'indépendance américaine', 'se firmaba la Declaración de Independencia de Estados Unidos', 'die amerikanische Unabhängigkeitserklärung wurde unterzeichnet'],
  [1781, 'Herschel scopriva Urano', 'Herschel was discovering Uranus', 'Herschel découvrait Uranus', 'Herschel descubría Urano', 'Herschel entdeckte Uranus'],
  [1789, 'scoppiava la Rivoluzione francese', 'the French Revolution was breaking out', 'éclatait la Révolution française', 'estallaba la Revolución francesa', 'die Französische Revolution brach aus'],
  [1800, 'Alessandro Volta inventava la pila', 'Alessandro Volta was inventing the battery', 'Alessandro Volta inventait la pile', 'Alessandro Volta inventaba la pila', 'Alessandro Volta erfand die Batterie'],
  [1815, 'Napoleone veniva sconfitto a Waterloo', 'Napoleon was being defeated at Waterloo', 'Napoléon était vaincu à Waterloo', 'Napoleón era derrotado en Waterloo', 'Napoleon wurde bei Waterloo geschlagen'],
  [1838, 'si misurava per la prima volta la distanza di una stella', 'the distance to a star was measured for the first time', 'on mesurait pour la première fois la distance d\'une étoile', 'se medía por primera vez la distancia a una estrella', 'die Entfernung eines Sterns wurde zum ersten Mal gemessen'],
  [1846, 'si scopriva Nettuno', 'Neptune was being discovered', 'on découvrait Neptune', 'se descubría Neptuno', 'Neptun wurde entdeckt'],
  [1861, 'nasceva il Regno d\'Italia', 'the Kingdom of Italy was born', 'naissait le royaume d\'Italie', 'nacía el Reino de Italia', 'das Königreich Italien entstand'],
  [1869, 'Mendeleev pubblicava la tavola periodica', 'Mendeleev was publishing the periodic table', 'Mendeleïev publiait le tableau périodique', 'Mendeléiev publicaba la tabla periódica', 'Mendelejew veröffentlichte das Periodensystem'],
  [1876, 'si brevettava il telefono', 'the telephone was being patented', 'on brevetait le téléphone', 'se patentaba el teléfono', 'das Telefon wurde patentiert'],
  [1895, 'Marconi trasmetteva i primi segnali radio', 'Marconi was sending the first radio signals', 'Marconi transmettait les premiers signaux radio', 'Marconi enviaba las primeras señales de radio', 'Marconi sendete die ersten Funksignale'],
  [1903, 'i fratelli Wright facevano volare il primo aereo', 'the Wright brothers were flying the first aeroplane', 'les frères Wright faisaient voler le premier avion', 'los hermanos Wright hacían volar el primer avión', 'die Brüder Wright flogen das erste Flugzeug'],
  [1905, 'Einstein pubblicava la relatività ristretta', 'Einstein was publishing special relativity', 'Einstein publiait la relativité restreinte', 'Einstein publicaba la relatividad especial', 'Einstein veröffentlichte die spezielle Relativitätstheorie'],
  [1915, 'Einstein completava la relatività generale', 'Einstein was completing general relativity', 'Einstein achevait la relativité générale', 'Einstein completaba la relatividad general', 'Einstein vollendete die allgemeine Relativitätstheorie'],
  [1918, 'finiva la Prima guerra mondiale', 'the First World War was ending', 'la Première Guerre mondiale s\'achevait', 'terminaba la Primera Guerra Mundial', 'der Erste Weltkrieg ging zu Ende'],
  [1924, 'Hubble dimostrava che esistono altre galassie', 'Hubble was showing that other galaxies exist', 'Hubble montrait que d\'autres galaxies existent', 'Hubble demostraba que existen otras galaxias', 'Hubble zeigte, dass es andere Galaxien gibt'],
  [1930, 'veniva scoperto Plutone', 'Pluto was being discovered', 'on découvrait Pluton', 'se descubría Plutón', 'Pluto wurde entdeckt'],
  [1945, 'finiva la Seconda guerra mondiale', 'the Second World War was ending', 'la Seconde Guerre mondiale s\'achevait', 'terminaba la Segunda Guerra Mundial', 'der Zweite Weltkrieg ging zu Ende'],
  [1946, 'nasceva la Repubblica Italiana', 'the Italian Republic was born', 'naissait la République italienne', 'nacía la República Italiana', 'die Italienische Republik entstand'],
  [1957, 'lo Sputnik diventava il primo satellite artificiale', 'Sputnik was becoming the first artificial satellite', 'Spoutnik devenait le premier satellite artificiel', 'el Sputnik se convertía en el primer satélite artificial', 'Sputnik wurde der erste künstliche Satellit'],
  [1961, 'Jurij Gagarin diventava il primo uomo nello spazio', 'Yuri Gagarin was becoming the first person in space', 'Youri Gagarine devenait le premier homme dans l\'espace', 'Yuri Gagarin se convertía en la primera persona en el espacio', 'Juri Gagarin wurde der erste Mensch im All'],
  [1969, 'l\'Apollo 11 portava l\'uomo sulla Luna', 'Apollo 11 was landing people on the Moon', 'Apollo 11 posait l\'homme sur la Lune', 'el Apolo 11 llevaba personas a la Luna', 'Apollo 11 brachte Menschen auf den Mond'],
  [1977, 'partivano le sonde Voyager', 'the Voyager probes were launching', 'les sondes Voyager décollaient', 'despegaban las sondas Voyager', 'die Voyager-Sonden starteten'],
  [1989, 'cadeva il muro di Berlino', 'the Berlin Wall was falling', 'le mur de Berlin tombait', 'caía el Muro de Berlín', 'die Berliner Mauer fiel'],
  [1990, 'veniva lanciato il telescopio spaziale Hubble', 'the Hubble Space Telescope was being launched', 'on lançait le télescope spatial Hubble', 'se lanzaba el telescopio espacial Hubble', 'das Hubble-Weltraumteleskop wurde gestartet'],
  [1991, 'nasceva il World Wide Web', 'the World Wide Web was born', 'naissait le World Wide Web', 'nacía la World Wide Web', 'das World Wide Web entstand'],
  [1995, 'si scopriva il primo pianeta attorno a un\'altra stella simile al Sole', 'the first planet around another Sun-like star was discovered', 'on découvrait la première planète autour d\'une autre étoile semblable au Soleil', 'se descubría el primer planeta alrededor de otra estrella como el Sol', 'der erste Planet um einen anderen sonnenähnlichen Stern wurde entdeckt'],
  [1998, 'iniziava la costruzione della Stazione Spaziale Internazionale', 'construction of the International Space Station was starting', 'commençait la construction de la Station spatiale internationale', 'empezaba la construcción de la Estación Espacial Internacional', 'der Bau der Internationalen Raumstation begann'],
  [2000, 'la Stazione Spaziale ospitava il suo primo equipaggio', 'the Space Station was welcoming its first crew', 'la Station spatiale accueillait son premier équipage', 'la Estación Espacial recibía a su primera tripulación', 'die Raumstation empfing ihre erste Crew'],
  [2007, 'veniva presentato il primo iPhone', 'the first iPhone was being unveiled', 'on présentait le premier iPhone', 'se presentaba el primer iPhone', 'das erste iPhone wurde vorgestellt'],
  [2012, 'si scopriva il bosone di Higgs', 'the Higgs boson was being discovered', 'on découvrait le boson de Higgs', 'se descubría el bosón de Higgs', 'das Higgs-Boson wurde entdeckt'],
  [2015, 'si rilevavano per la prima volta le onde gravitazionali', 'gravitational waves were detected for the first time', 'on détectait pour la première fois des ondes gravitationnelles', 'se detectaban por primera vez ondas gravitacionales', 'Gravitationswellen wurden zum ersten Mal nachgewiesen'],
  [2019, 'si fotografava il primo buco nero', 'the first black hole was being photographed', 'on photographiait le premier trou noir', 'se fotografiaba el primer agujero negro', 'das erste Schwarze Loch wurde fotografiert'],
  [2021, 'veniva lanciato il telescopio spaziale James Webb', 'the James Webb Space Telescope was being launched', 'on lançait le télescope spatial James Webb', 'se lanzaba el telescopio espacial James Webb', 'das James-Webb-Weltraumteleskop wurde gestartet'],
  [2024, 'il telescopio Webb scopriva galassie antichissime', 'the Webb telescope was finding extremely ancient galaxies', 'le télescope Webb découvrait des galaxies très anciennes', 'el telescopio Webb encontraba galaxias antiquísimas', 'das Webb-Teleskop fand uralte Galaxien'],
];

const EVENTS: [number, string][] = EVENTS_RAW.map((e) => [e[0], pick(e.slice(1) as string[])]);

export function formatYear(y: number): string {
  const ay = Math.abs(y);
  if (ay >= 1e9) return tx(`${num(ay / 1e9, 1)} miliardi di anni fa`, `${num(ay / 1e9, 1)} billion years ago`, `il y a ${num(ay / 1e9, 1)} milliards d'années`, `hace ${num(ay / 1e9, 1)} mil millones de años`, `vor ${num(ay / 1e9, 1)} Milliarden Jahren`);
  if (ay >= 1e6) return tx(`${num(ay / 1e6, 1)} milioni di anni fa`, `${num(ay / 1e6, 1)} million years ago`, `il y a ${num(ay / 1e6, 1)} millions d'années`, `hace ${num(ay / 1e6, 1)} millones de años`, `vor ${num(ay / 1e6, 1)} Millionen Jahren`);
  if (ay >= 20000) return tx(`${num(Math.round(ay / 1000))} mila anni fa`, `${num(Math.round(ay / 1000))},000 years ago`, `il y a ${num(Math.round(ay / 1000))} 000 ans`, `hace ${num(Math.round(ay / 1000))} 000 años`, `vor ${num(Math.round(ay / 1000))}.000 Jahren`);
  if (y < 0) return tx(`${Math.round(ay)} a.C.`, `${Math.round(ay)} BC`, `${Math.round(ay)} av. J.-C.`, `${Math.round(ay)} a. C.`, `${Math.round(ay)} v. Chr.`);
  return `${Math.round(y)}`;
}

export interface LightJourney {
  lightYears: number;
  departureYear: number;
  departureText: string;
  event: string;
  eventYear: number;
  /** Testo dell'"inverso": cosa vedrebbero da lì guardando la Terra. */
  mirror: string;
  /** 0..1 posizione dell'evento su una scala logaritmica del tempo. */
  timeline: number;
}

export function lightJourney(lightYears: number, now = new Date()): LightJourney {
  const yearNow = now.getFullYear() + now.getMonth() / 12;
  const dep = yearNow - lightYears;
  let best = EVENTS[0];
  let bestScore = Infinity;
  for (const e of EVENTS) {
    const score = Math.abs(Math.log((yearNow - e[0] + 1) / (yearNow - dep + 1)));
    if (score < bestScore) { bestScore = score; best = e; }
  }
  const recent = dep > -20000;
  const yearTxt = recent ? (dep < 0 ? formatYear(dep) : String(Math.round(dep))) : formatYear(dep);
  const departureText = lightYears < 1
    ? tx('meno di un anno fa', 'less than a year ago', 'il y a moins d\'un an', 'hace menos de un año', 'vor weniger als einem Jahr')
    : recent ? tx(`nel ${yearTxt}`, `in ${yearTxt}`, `en ${yearTxt}`, `en ${yearTxt}`, `im Jahr ${yearTxt}`) : yearTxt;
  const mirror = lightYears < 30
    ? tx(`Se qualcuno lì guardasse la Terra adesso, vedrebbe il ${Math.round(dep)}.`, `If someone there looked at Earth right now, they would see the year ${Math.round(dep)}.`, `Si quelqu'un, là-bas, regardait la Terre maintenant, il verrait l'année ${Math.round(dep)}.`, `Si alguien allí mirara la Tierra ahora mismo, vería el año ${Math.round(dep)}.`, `Würde dort jemand jetzt zur Erde schauen, sähe er das Jahr ${Math.round(dep)}.`)
    : recent
      ? tx(`Un osservatore lì, puntando un telescopio sulla Terra, vedrebbe il mondo del ${yearTxt}.`, `An observer there, pointing a telescope at Earth, would see the world of ${yearTxt}.`, `Un observateur là-bas, pointant un télescope vers la Terre, verrait le monde de ${yearTxt}.`, `Un observador allí, apuntando un telescopio a la Tierra, vería el mundo de ${yearTxt}.`, `Ein Beobachter dort, der ein Teleskop auf die Erde richtet, sähe die Welt von ${yearTxt}.`)
      : tx(`Un osservatore lì, puntando un telescopio sulla Terra, vedrebbe la Terra di ${yearTxt}.`, `An observer there, pointing a telescope at Earth, would see the Earth of ${yearTxt}.`, `Un observateur là-bas, pointant un télescope vers la Terre, verrait la Terre d'${yearTxt}.`, `Un observador allí, apuntando un telescopio a la Tierra, vería la Tierra de ${yearTxt}.`, `Ein Beobachter dort, der ein Teleskop auf die Erde richtet, sähe die Erde von ${yearTxt}.`);
  const timeline = Math.min(1, Math.log10(lightYears + 1) / Math.log10(13.8e9));
  return { lightYears, departureYear: dep, departureText, event: best[1], eventYear: best[0], mirror, timeline };
}

export function formatLightTime(seconds: number): string {
  if (seconds < 60) return tx(`${num(seconds, 1)} secondi`, `${num(seconds, 1)} seconds`, `${num(seconds, 1)} secondes`, `${num(seconds, 1)} segundos`, `${num(seconds, 1)} Sekunden`);
  if (seconds < 3600) return tx(`${num(seconds / 60, 1)} minuti`, `${num(seconds / 60, 1)} minutes`, `${num(seconds / 60, 1)} minutes`, `${num(seconds / 60, 1)} minutos`, `${num(seconds / 60, 1)} Minuten`);
  if (seconds < 86400 * 2) return tx(`${num(seconds / 3600, 1)} ore`, `${num(seconds / 3600, 1)} hours`, `${num(seconds / 3600, 1)} heures`, `${num(seconds / 3600, 1)} horas`, `${num(seconds / 3600, 1)} Stunden`);
  return tx(`${num(seconds / 86400, 1)} giorni`, `${num(seconds / 86400, 1)} days`, `${num(seconds / 86400, 1)} jours`, `${num(seconds / 86400, 1)} días`, `${num(seconds / 86400, 1)} Tage`);
}

/** Posizione 0..1 sulla scala logaritmica del tempo (anni fa = anni luce di distanza). */
export const timelinePos = (yearsAgo: number) => Math.min(1, Math.max(0, Math.log10(Math.max(0, yearsAgo) + 1) / Math.log10(13.8e9)));
export const timelineYears = (p: number) => Math.pow(10, p * Math.log10(13.8e9)) - 1;

/** Epoche della linea del tempo (anni fa, testo). */
export function timelineEvents(now = new Date()): { ago: number; text: string; pos: number }[] {
  const yearNow = now.getFullYear();
  return EVENTS.map(([y, t]) => ({ ago: Math.max(1, yearNow - y), text: t, pos: timelinePos(Math.max(1, yearNow - y)) }));
}

/** Paralleli: oggetti noti a distanze crescenti (anni luce), per dare una scala alla luce. */
export const PARALLELS: [number, string, string, string, string, string][] = [
  [4.24, 'Proxima Centauri', 'Proxima Centauri', 'Proxima Centauri', 'Próxima Centauri', 'Proxima Centauri'],
  [8.6, 'Sirio', 'Sirius', 'Sirius', 'Sirio', 'Sirius'],
  [548, 'Betelgeuse', 'Betelgeuse', 'Bételgeuse', 'Betelgeuse', 'Beteigeuze'],
  [1344, 'la Nebulosa di Orione', 'the Orion Nebula', 'la nébuleuse d\'Orion', 'la Nebulosa de Orión', 'der Orionnebel'],
  [26000, 'il centro della Via Lattea', 'the centre of the Milky Way', 'le centre de la Voie lactée', 'el centro de la Vía Láctea', 'das Zentrum der Milchstraße'],
  [163000, 'la Grande Nube di Magellano', 'the Large Magellanic Cloud', 'le Grand Nuage de Magellan', 'la Gran Nube de Magallanes', 'die Große Magellansche Wolke'],
  [2.5e6, 'la Galassia di Andromeda', 'the Andromeda Galaxy', 'la galaxie d\'Andromède', 'la Galaxia de Andrómeda', 'die Andromedagalaxie'],
  [54e6, 'l\'Ammasso della Vergine', 'the Virgo Cluster', 'l\'amas de la Vierge', 'el Cúmulo de Virgo', 'der Virgo-Haufen'],
  [2.4e9, 'il quasar 3C 273', 'the quasar 3C 273', 'le quasar 3C 273', 'el cuásar 3C 273', 'der Quasar 3C 273'],
  [13.1e9, 'le galassie più lontane viste dal Webb', 'the most distant galaxies seen by Webb', 'les galaxies les plus lointaines vues par Webb', 'las galaxias más lejanas vistas por el Webb', 'die fernsten von Webb gesehenen Galaxien'],
];
export function parallelAt(yearsAgo: number) {
  let best = PARALLELS[0], bs = Infinity;
  for (const p of PARALLELS) { const sc = Math.abs(Math.log(p[0] / Math.max(1, yearsAgo))); if (sc < bs) { bs = sc; best = p; } }
  return { ly: best[0], name: pick(best.slice(1) as string[]) };
}
export function nearestEvent(yearsAgo: number, now = new Date()) {
  const ev = timelineEvents(now);
  let best = ev[0], bs = Infinity;
  for (const e of ev) { const sc = Math.abs(Math.log((e.ago + 1) / (yearsAgo + 1))); if (sc < bs) { bs = sc; best = e; } }
  return best;
}
