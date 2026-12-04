# Changelog

Vastity è in sviluppo: la numerazione riparte da 0.5.0 (le build provvisorie 1.0.0 e 1.1.0 sono state ritirate).

## 0.8.20

- Codici beta a uso singolo: il server di riscatto ricorda su quale dispositivo è stato usato ogni codice
  (lo stesso dispositivo può reinserirlo); il codice personale vale ovunque.
- Annunci con premio pronti con Google AdMob (consenso GDPR, permesso di tracciamento su iPhone,
  «Privacy degli annunci» nelle impostazioni). Restano spenti finché gli acquisti non sono collegati;
  Android e iPhone si accendono ciascuno per conto suo.
- Impostazioni: link alla privacy policy, ora su danielemancini.eu/vastity, aggiornata con annunci,
  acquisti e codici beta.

## 0.8.19

- Codici beta: in **Impostazioni → Il tuo piano → Inserisci codice** un codice valido sblocca tutto, come Pro.
  - Ogni codice vale per iPhone/iPad oppure per Android; nell'app ci sono solo le impronte dei codici, mai i
    codici in chiaro (`scripts/gen-codes.mjs` li genera fuori dal repository).
  - Uso singolo tra dispositivi diversi con il server di riscatto (`server/`), attivo quando `REDEEM_URL` è impostato.
- Versione gratuita (spenta finché annunci e acquisti non sono configurati; si prova con `?paywall`): 5 minuti al
  giorno con tutto sbloccato, un annuncio per altri 30 minuti senza annunci, piani Plus e Pro, qualità ridotta
  per chi continua gratis. Il primo giorno il conteggio parte dopo il «Primo viaggio».

## 0.8.18

- Galassie: i bordi dell'alone non finiscono più con un taglio dritto (sembravano incollate sullo sfondo).
  - Foto reali: dove il fotogramma originale tagliava l'alone tenue (M100, M77, NGC 1300, IC 1101, Grande Nube
    di Magellano e altre) il bordo ora sfuma con una rampa morbida (scripts/feather_galaxies.py, tutte le
    texture 1K/2K/4K tranne la Via Lattea).
  - Strato "di taglio" procedurale e fotografico: l'alone sfuma prima dei bordi del rettangolo su cui è
    disegnato (con le galassie un po' inclinate il disco arrivava al bordo al 16% di luminosità).

## 0.8.17

- Galassie: all'arrivo si vede il disco, non più una riga.
  - Con «Vola» e «Teletrasporto» si arriva dal lato in cui si trova la navicella, ma la vista resta entro ~50°
    dalla perpendicolare al disco (sulla faccia rivolta verso di te): niente più galassie viste esattamente di taglio.
  - Da vicino il disco e il nucleo non diventano più trasparenti: il bagliore si attenua molto meno quando
    compaiono le stelle risolte.
- NGC 7814 (C43, il «piccolo Sombrero»): era una spirale tenue e semitrasparente. Ora ha un grande rigonfiamento
  luminoso e un disco sottile; vista di taglio usa la foto Hubble (NASA, CC BY 2.0), completata per simmetria
  dove l'inquadratura originale taglia la galassia.
- Teletrasporto: si arriva sul lato più vicino alla navicella invece che sempre sulla stessa faccia; per
  pianeti, lune e satelliti la vista è spostata un po' verso il lato illuminato, per non arrivare nel buio pieno.
- Viaggio della luce: la linea del tempo va dal Big Bang (a sinistra) a oggi (a destra); il fotone parte
  dall'epoca in cui la luce ha lasciato l'oggetto e corre verso oggi.
- Sole nel cielo: ingrandendo, il punto bianco diventa il modello 3D senza salti. Il disco bianco-caldo si
  dissolve nella superficie, che nasce chiara e prende i suoi colori crescendo; l'alone si scalda e si spegne
  invece di restare acceso dietro la sfera.

## 0.8.16

- Terra di notte vista da vicino: le luci delle città ora sono punti netti su terre nere, come nelle foto dalla ISS.
  - Le luci erano nel canale blu della texture combinata (oceani/nuvole/luci), compressa con perdita: il colore
    era a risoluzione ridotta e a blocchi, e il debole chiarore delle terre diventava un tappeto marrone.
  - Nuova mappa solo per le luci (texture 8K NASA via Solar System Scope, CC BY 4.0), in scala di grigi senza
    perdita, con il chiarore delle terre e del mare tolto (1K/2K/4K, 37–300 KB).
  - Vista di taglio dall'orbita: filtro anisotropo nel shader (prima le mipmap trasformavano le luci in quadrati
    sfocati); da vicino interpolazione bicubica e bordi più netti; molto da vicino le luci si sgranano in punti.

## 0.8.15

- Navicella alla ISS: l'orbita non si piega più e i trattini non scorrono. Prima era fatta di segmenti da un
  minuto (460 km) ricalcolati una volta al secondo, così da vicino la Stazione stava fino a 4 km fuori dalla sua
  linea, che saltava a ogni ricalcolo. Ora i punti sono fitti vicino al satellite (ogni 2 s) e radi lontano, si
  ricalcolano a ogni fotogramma quando si è vicini, e il tratteggio è ancorato al satellite (che sta al centro di
  uno spazio vuoto, senza linea che lo attraversa). Vicino a un satellite si vede solo la sua orbita.
- Cielo: anche Tiangong e Hubble diventano modelli 3D in scala e assetto reali quando lo zoom li ingrandisce
  abbastanza, come la ISS. Selezionati, lo zoom arriva fino a farli riempire lo schermo, la vista li insegue senza
  ritardo e il tempo non va in pausa.
- Satelliti nel cielo: aggiunta la luce riflessa dalla Terra, così il lato rivolto verso chi guarda non è nero.

## 0.8.14

- Menu principale e pulsanti in alto: spariti gli aloni chiari negli angoli. Il riflesso in alto dei pulsanti di
  vetro era un mezzo rettangolo con angoli più stretti di quelli del pulsante e ne sporgeva; ora segue
  esattamente la forma.
- Slider dello zoom (e della magnitudine): la corsa resta ferma mentre si zooma. Prima si spostava di lato quando
  l'etichetta si allungava (×1 → ×1.505).

## 0.8.13

- Caricamento: all'apertura torna sempre quello completo (circa 5 s, lettere che si accendono una dopo l'altra).
  L'istantanea per riprendere da dove si era veniva salvata a ogni passaggio in background, anche chiudendo l'app a
  mano, e nell'ora successiva faceva partire il caricamento breve (1,4 s). La posizione viene ancora ripristinata.
- Controlli del tempo più piccoli del 30%.
- Slider di zoom e magnitudine: senza pillola di fondo, solo la corsa e il cursore con un'ombra leggera, come la
  manetta della navicella.
- Pulsante per nascondere l'interfaccia: solo l'occhio, senza cerchio, con un'ombra.

## 0.8.12

- Cielo: lo slider dello zoom passa a sinistra, sopra i controlli del tempo; a destra resta quello della magnitudine.

## 0.8.11

- Controlli del tempo: tornano su una sola riga. Se accanto al menu centrale non c'è spazio si accorciano da soli:
  prima sparisce lo stato («pausa», «×60», già indicato dal pulsante centrale e dalle frecce), poi la data, infine
  i tasti si rimpiccioliscono un poco. Non toccano mai il menu.
- Cielo: torna lo slider dello zoom, a destra accanto a quello della magnitudine.
- ISS nel cielo: c'è sempre, anche quando gli elementi orbitali del cielo non si scaricano (si usano quelli della
  navicella, aggiornati o di riserva). Selezionata, si vede e si segue anche sotto l'orizzonte (il terreno diventa
  trasparente).
- Navicella: i comandi restano bloccati per tutto il viaggio e si sbloccano all'arrivo (o con «Ferma»).

## 0.8.10

- Controlli del tempo: sui telefoni in orizzontale la barra non si sovrappone più al menu centrale. Se accanto al
  menu non c'è spazio, tasti e ora si dispongono su due righe centrate; il menu resta com'è.

## 0.8.9

- Viaggio nel Sistema Solare: niente più "salto" dello sfondo quando la navicella rallenta sotto la velocità della
  luce. L'aberrazione delle stelle si azzerava di colpo a 1 c (la Via Lattea si ingrandiva in un fotogramma); ora
  sfuma con continuità avvicinandosi alla velocità della luce.
- Pannello a destra: in orizzontale rispetta la tacca e la Dynamic Island (si sposta più a sinistra). Con il pannello
  aperto lo stato della navicella e la missione si nascondono, e tornano a pannello chiuso.
- Badge delle missioni e «Arrivato»: compaiono in basso al centro, poco sopra il menu; se lì coprirebbero l'oggetto
  inquadrato (un pianeta appena raggiunto), si spostano accanto al disco.
- La scritta VASTITY in alto a sinistra resta sempre visibile, anche a interfaccia nascosta.
- In viaggio i comandi sono bloccati (trascinare, zoom, manetta, menu) tranne «Ferma»: non si perde più la rotta
  toccando lo schermo. Si sbloccano poco prima dell'arrivo.
- Testi: il pulsante per partire è sempre «Vola», in tutte le lingue.
- Stato della navicella in alto: da ferma si riduce al minimo (stato e bersaglio su una riga), in viaggio si espande
  con velocità, arrivo e tempo a bordo. Tolta la distanza dal Sole.
- Navicella: tolta la bussola, il pulsante «Cielo» diventa «Terra».
- Impostazioni: tolti «Schermo intero» e «Condividi questa vista».
- ISS nel cielo: zoomando si vede il modello 3D NASA (lo stesso della navicella), in scala, orientamento e posizione
  reali; la vista la segue mentre attraversa il cielo, il tempo non va più in pausa con lo zoom su di lei e, zoomando
  abbastanza, compare la sua orbita (il quarto d'ora prima e dopo).
- Controlli del tempo: «, ‖, » e l'ora in un'unica barra a pillola, senza il bordo dietro l'orario; il pulsante
  centrale è più grande e in evidenza, il pallino verde indica il tempo reale.

## 0.8.8

- Niente più chiusure improvvise ingrandendo su iPhone: le texture si caricano su richiesta, alla risoluzione che
  serve alla misura sullo schermo (256 px, 1K, 2K, 4K), solo per ciò che è nell'inquadratura, e scendono da sole
  quando l'oggetto esce dalla vista. Prima tutte le foto delle galassie stavano in memoria a 2K e ingrandendo si
  caricavano i 4K di Sole, Luna e pianeti anche fuori dallo schermo, senza mai liberarli (oltre 1 GB sulla GPU);
  ora all'avvio servono circa 13 MB e la qualità vista da vicino è la stessa (4K quando un corpo riempie lo schermo).
  La copia delle immagini in RAM si libera appena sono sulla GPU.
- Meno calore: sugli schermi a 120 Hz, con la vista ferma e senza toccare, si disegna a 60 fotogrammi al secondo
  (immagine identica); al primo tocco, zoom o viaggio si torna alla frequenza piena.
- Niente piccoli scatti arrivando vicino al Sole: le immagini grandi salgono sulla GPU a strisce ritagliate,
  senza rielaborare ogni volta l'immagine intera.
- Cielo: lo slider a destra ora sceglie la magnitudine limite (quanto deboli sono le stelle mostrate; doppio tocco
  sull'etichetta per tornare al cielo del luogo). Lo zoom si fa con due dita.
- Navicella: lo slider dello zoom a sinistra resta, senza i tasti + e −. Gli slider verticali usano tutta la corsa.

## 0.8.7

- Andromeda (M31) ricostruita dal mosaico Hubble PHAT (heic1502a) e dal campo largo DSS2 (heic1502b): mappa
  vista di fronte con il bulbo, le bande di polvere e gli anelli di formazione stellare veri, senza M32 e M110
  sovrapposte. Da vicino (per esempio entrando in M32) Andromeda non è più fatta di macchie: è un campo di
  stelle in 3D campionate dalla mappa reale, con la polvere che le oscura, come la Via Lattea vista da dentro.
- Galassie nane vicine (M32, M110 e le altre): da vicino si vedono le singole stelle e il nucleo non è più un «sole».
- Orientamento delle galassie corretto: l'angolo di posizione era specchiato (est e ovest invertiti) e le foto
  viste di fronte uscivano rovesciate.
- Le etichette degli oggetti che riempiono lo schermo restano al centro invece di finire lontano, sotto.

## 0.8.6

- Sombrero e galassie di profilo più belle: i colori della foto si convertono in luce lineare (prima uscivano
  lavati, grigio-azzurri), le luci non saturano più in una lama bianca, il bagliore aggiunto al nucleo non si
  somma più alla foto (niente "sole" bianco al centro), e l'alone del Sombrero è caldo e si spegne con dolcezza.

## 0.8.5

- Galassia Sombrero (M104): niente più ovale bianco piatto con il bordo netto attorno. La foto Hubble, presa quasi
  di profilo, veniva «raddrizzata» come un disco visto di fronte e l'alone diventava un piatto luminoso; ora è
  mostrata di profilo, con il nucleo brillante, l'alone che sfuma con dolcezza e la banda di polvere netta.
- Galassie di profilo con foto: la banda di polvere passa dall'altra parte del nucleo quando si attraversa il
  piano della galassia (il lato del disco più vicino cambia).

## 0.8.4

- Galassie (e pianeti) di nuovo nitide: ogni texture arriva prima in anteprima e poi a piena risoluzione, ma la
  memoria sulla GPU restava della misura dell'anteprima e l'immagine grande non ci stava («Offset overflows
  texture dimensions»), lasciando texture rovinate su alcune schede grafiche. Ora, se la misura cambia, la
  texture si ricrea della misura giusta. Con la qualità massima per tutti (0.8.3) il problema era diventato visibile.
- Navicella: niente più scatto (e «sfondo che si ricarica») poco prima di arrivare a un pianeta. Le texture 4K
  si caricano sulla GPU a strisce, una per fotogramma, e sostituiscono quelle 2K solo quando sono complete;
  gli shader di atmosfere, anelli e corone si preparano durante il caricamento invece che all'arrivo.
- ISS di nuovo raggiungibile, dalla navicella e con «Vola fin lì» dal cielo: gli elementi orbitali arrivano da
  tre fonti (con limite di tempo), la cache è condivisa tra cielo e navicella, se sono vecchi di settimane si
  calcola l'orbita senza attrito invece di perdere la Stazione, e senza rete né cache c'è un'orbita di riserva.

## 0.8.3

- Animazione «VASTITY» all'avvio più rapida del 30%.
- Ogni sessione parte con il massimo dettaglio e la grafica non si riduce più da sola. Se l'app rallenta o
  scatta, chiede se alleggerirla: la risposta (sì o no) vale 48 ore e in quel periodo non lo chiede più.
- Filmato iniziale: il Gruppo Locale è più popolato (20 galassie nane in più, tra cui M32, M110, Draco,
  Ursa Minor, Carina, Sextans, Leo A e B, NGC 3109, Andromeda I–III) e la Via Lattea, Andromeda e il
  Triangolo appaiono molto più grandi. Il passaggio dal Sistema Solare alla Terra non ruota più su se
  stesso: la camera scende dall'alto del sistema verso la Terra senza giri.
- iPhone: la build .ipa torna a essere compilata su GitHub (runner macOS Intel) e allegata a ogni release.

## 0.8.2

- Buchi neri nuovi: il disco di accrescimento è la simulazione della NASA (Goddard), animata. Schema fisso: i
  supermassicci (Sagittarius A*, M87*) hanno i colori originali e le stesse proporzioni; Cygnus X-1 (azzurro),
  V404 Cygni (magenta), Gaia BH3 (oro), Gaia BH1 (verde acqua) e il quasar TON 618 (bianco, con i getti) hanno
  ciascuno la propria tavolozza e inclinazione. Il video gira solo quando un buco nero è sullo schermo.
- «Mondi»: il passaggio verso un altro mondo non rimpicciolisce più il cielo (niente bordi neri) e non si
  sovrappone al cambio di modalità; un velo blu notte copre il cambio e il nuovo cielo riemerge.
- In navicella c'è sempre il pulsante «Cielo» per tornare alla vista classica; «Atterra» resta per quando
  c'è un mondo vicino (lontano da tutto è attenuato).
- Il Sole ingrandito nel cielo diventa la sfera 3D con la sua superficie, come in navicella.
- In background l'app non si chiude più: niente disegno mentre è in secondo piano, nessun riavvio dopo la perdita
  del contesto grafico, su Android la WebView si ricrea invece di far chiudere l'app, e se il sistema la chiude
  comunque si riparte in un attimo da dove si era (modalità, luogo, inquadratura, posizione della navicella).

## 0.8.1

- Spagnolo e tedesco: tutta l'interfaccia, le schede, i racconti, i tour, la macchina del tempo della luce, gli avvisi,
  i nomi delle costellazioni, delle stelle, delle lune, dei mari e crateri lunari e degli oggetti del profondo cielo.
  La lingua si sceglie in Impostazioni (o segue quella del telefono). Anche le richieste di permesso su iPhone,
  le frasi di Siri, il widget e le scorciatoie Android sono tradotti.
- Ricerca anche con i nomi spagnoli e tedeschi («Osa Mayor», «Großer Bär»).

## 0.8.0

- Altri satelliti negli avvisi e in «Stanotte»: la stazione cinese Tiangong, il telescopio Hubble e i «treni» di
  satelliti Starlink nei giorni dopo un lancio (solo i passaggi visibili, con direzione, altezza e durata).
- Comete e asteroidi dal vivo (NASA/JPL, aggiornati ogni mese): si cercano per nome, hanno la scheda con magnitudine,
  distanza, perielio e data del massimo, e compaiono nel cielo quando sono abbastanza luminosi. Avvisi per le comete
  al massimo e per gli asteroidi che passano vicino alla Terra. Posizioni verificate con JPL Horizons (meno di 3′).
- Fotografia del cielo (in «Stanotte»): finestra di buio completo e senza Luna, quando il centro della Via Lattea è
  più alto, i soggetti migliori della notte, la posa massima per focale per avere stelle puntiformi e l'ISO di partenza.
- Atlante della Luna: ingrandendo la Luna compaiono i nomi di mari, crateri, Appennini lunari e siti Apollo; quelli
  lungo il terminatore (dove le ombre lunghe fanno risaltare il rilievo) sono evidenziati, e la scheda della Luna dice
  quali guardare stanotte.
- Cartoline da condividere: «Condividi» nella scheda di un oggetto (o «Condividi come immagine» nelle impostazioni)
  crea un'immagine del cielo con il nome, il luogo e la data.

## 0.7.9

- Widget «Stanotte»:
  - iPhone: schermata Home (piccolo e medio) e schermata di blocco (cerchio, riga, rettangolo) con il punteggio
    della notte, la Luna e il conto alla rovescia al prossimo evento o passaggio della ISS;
  - Android: widget per la schermata Home con punteggio, Luna e conto alla rovescia.
- Conto alla rovescia automatico: se la ISS passa entro 30 minuti o un evento del cielo inizia entro un'ora e mezza,
  parte da solo nella Dynamic Island (iPhone) o in una notifica con il cronometro (Android); si può spegnere.
  Su Android il pulsante «Conto alla rovescia» c'è anche negli avvisi e in «Stanotte».
- Siri e Comandi rapidi: «Com'è il cielo stasera con Vastity», «Quando passa la ISS con Vastity» (risponde senza aprire
  l'app), «Cerca nel cielo con Vastity». Spotlight trova pianeti, stelle, costellazioni e galassie e li apre nel cielo.
  Su Android: scorciatoie con la pressione lunga sull'icona.
- Diario al sicuro: su iPhone/iPad il diario, i badge e i luoghi preferiti si copiano in iCloud e si uniscono tra
  dispositivi; ovunque si può esportare e importare un file di backup (Impostazioni → Diario e avvisi).
- Nota per la firma iOS: l'app e l'estensione usano il gruppo condiviso «group.app.vastity» e iCloud (chiave-valore).

## 0.7.8

- Ricerca più furba:
  - perdona gli errori di battitura («Betelgeuze», «Andromda», «Jupyter», «Sirious») e propone «Forse cercavi»;
  - trova gli oggetti con il nome in qualunque lingua: «Saturne», «Mond», «Ganymede», «Polaris», «Pleiades»
    (italiano, inglese, francese, latino; i pianeti anche in spagnolo e tedesco);
  - risultati in ordine di pertinenza: prima il nome esatto, poi i nomi che iniziano così, poi il resto;
  - «Recenti»: gli ultimi oggetti cercati in cima, con «Cancella».
- Accessibilità: contrasto più alto con «Aumenta contrasto», superfici piene con «Riduci trasparenza»,
  contorno di selezione visibile con la tastiera.

## 0.7.7

- Posizione, rifatta:
  - si cerca un luogo per nome o indirizzo («Milano», «Via Roma 1, Torino», «Mauna Kea») con Apple Maps su
    iPhone, il geocodificatore di Android nell'app e OpenStreetMap sul web; le coordinate restano tra le opzioni avanzate;
  - luoghi preferiti e ricerche recenti; scelta chiara tra «Segui il GPS» e «Luogo fisso»;
  - il punto GPS prende il nome reale del luogo, la quota vera e la precisione (±m);
  - corretto: la posizione GPS non si aggiornava più dopo il primo avvio, né dopo aver dato il permesso
    dalle impostazioni del telefono; ora si rilegge a ogni apertura dell'app;
  - posizione precisa (GPS) invece di quella approssimata e vecchia fino a 10 minuti; si può tornare
    all'approssimata per privacy;
  - gli orari si mostrano nel fuso orario del luogo scelto; la «notte» si calcola sul mezzogiorno del luogo;
  - l'inquinamento luminoso (Bortle) si stima dal luogo, se non lo si è scelto a mano.
- Cielo puntato col telefono, più preciso:
  - correzione della declinazione magnetica (modello WMM2025): prima il cielo era ruotato della differenza
    tra nord magnetico e nord geografico (circa 3° in Italia, oltre 10° in parte del Nord America);
  - su iPhone si usano i sensori nativi (Core Motion, nord geografico) al posto degli eventi del browser;
    la bussola meno affidabile viene scartata;
  - «Allinea la bussola su…»: si inquadra la Luna o una stella vera e la correzione viene salvata;
  - avviso di calibrazione (movimento a 8) quando la bussola è imprecisa;
  - realtà aumentata: il campo visivo del cielo coincide con quello della fotocamera.
- «Stanotte» dice quanto sono aggiornati meteo e orbite, e se si è offline.
- Pieghevoli e doppio schermo: aperto «a libro» il cielo sta a sinistra e la scheda a destra, senza la cerniera
  in mezzo; piegato «a tavolo» il cielo sta sopra e i comandi sotto (API Viewport Segments, Jetpack WindowManager su Android).
- Risparmio energetico e calore: con «Risparmio energetico» attivo, batteria scarica o telefono caldo l'app scende
  a 30 fotogrammi al secondo e a una risoluzione più bassa, e lo dice.
- Accessibilità: il testo segue la dimensione scelta nelle impostazioni del telefono (si può ancora cambiare a mano);
  VoiceOver/TalkBack descrivono cosa si sta guardando e annunciano l'oggetto scelto; etichette nel cielo
  raggiungibili da tastiera; più contrasto con «Aumenta contrasto» e superfici piene con «Riduci trasparenza».
- Sviluppo: la release non aspetta più la compilazione iOS (i file iOS si aggiungono dopo); controlli automatici
  a ogni push (tipi, build, precisione contro JPL Horizons, controllo multi-dispositivo, compilazione iOS).

## 0.7.6

- iPhone: Dynamic Island e Live Activity. Dalla scheda «Stanotte» (passaggi della ISS) e da «Avvisi» (eventi del cielo)
  si può portare il conto alla rovescia nella Dynamic Island e sulla schermata di blocco; il tempo scorre anche ad app
  chiusa e l'attività si chiude da sola a evento concluso (iOS 16.1+, Dynamic Island da iPhone 14 Pro).
- Rifinitura dell'interfaccia, senza cambiare layout, colori o identità:
  - scala tipografica unica (10,5 · 12 · 13 · 14 · 15 · 17 · 20 px) al posto di 20 dimensioni diverse;
  - tre livelli di vetro (comandi, carte, schede) con la stessa sfocatura ovunque;
  - transizioni unificate sugli stessi tempi e curve; rimossi stili duplicati;
  - margini sicuri sinistro/destro coerenti (tacca e Dynamic Island in orizzontale), meno regole forzate;
  - in orizzontale, con una scheda aperta, il riquadro di stato si centra nel cielo rimasto libero;
  - angoli delle card nella scheda concentrici con la scheda.

## 0.7.5

- Niente più striscia scura dietro i pulsanti della scheda: lo sfondo (vetro sfocato, come la scheda) compare solo
  quando il contenuto scorre sotto i pulsanti.
- «Pilota automatico» torna a chiamarsi «Vola».

## 0.7.4

- Tolte dai pulsanti della scheda la stima del tempo di volo e la scritta «istantaneo» del teletrasporto.

## 0.7.3

- La manetta non si sovrappone più all'occhio: il cursore era più lungo del suo contenitore (in orizzontale) e
  scendeva fin sopra il pulsante. Ora hanno la stessa lunghezza e la manetta sta sempre sopra l'occhio, anche con
  la barra di sistema dell'iPhone.

## 0.7.2

- Arrivo senza «passo indietro»: tolto il rimbalzo dell'obiettivo (si stringeva e poi si riallargava, e sembrava
  che la navicella arretrasse).
- Ci si ferma più vicino a tutto tranne le galassie: pianeti a 2,2 raggi (prima 3,6), pianeti con anelli a 4,2
  (prima 6,5), Sole a 5 (prima 10), lune a 2,2 (prima 4), esopianeti, nebulose, ammassi, buchi neri e pulsar più
  vicini.
- Satelliti e sonde molto più vicini: ci si ferma appena fuori dalla sagoma (0,9 volte la dimensione, prima 1,6).
- Corretto il pilota automatico verso i veicoli piccoli: sotto 0,3 km/s la velocità veniva azzerata e la navicella
  si piantava a circa 100 m senza mai arrivare.
- Anche le lune grandi sullo schermo coprono i nomi degli oggetti dietro.

## 0.7.1

- Viaggiando verso una stella la navicella si ferma molto più vicino: a circa 3 raggi invece di 7 (la stella occupa
  metà dello schermo), anche per le nane bianche e le nane rosse piccole.
- Le stelle vicine coprono i nomi degli oggetti che stanno dietro di loro (niente nebulose scritte sopra il disco).

## 0.7.0

Pulizia visiva:
- Densità dei nomi in Impostazioni (Essenziale / Esploratore / Astronomo): le etichette secondarie lontane dal
  centro o dall'oggetto inquadrato si nascondono da sole.
- Il badge sbloccato compare compatto sul lato destro: non copre più il riquadro in alto né l'oggetto inquadrato.
- Nella scheda le azioni (Pilota automatico, Teletrasporto, Diario) restano fisse in alto mentre si scorre; in
  orizzontale stanno su una riga sola. Niente frasi tagliate in fondo.
- Testi e unità coerenti: «Ferma» maiuscolo, manetta con 0 · 0,1 c · 1 c · 10¹² c, «sei vicino a …» nel riquadro.
- Distanze coerenti tra mirino, riquadro e scheda (da lontano al centro, da vicino alla superficie): Andromeda
  2,54 milioni di anni luce ovunque.
- Pulsante contestuale nella barra: «Atterra» vicino a un mondo, «Avvicinati» se c'è un bersaglio lontano,
  «Cielo» altrimenti.

Controlli:
- Manetta a scatti su 0,1 c e 1 c con vibrazione quando si attraversano le soglie.
- «Ferma»: prima frena, da fermi allinea la navicella al bersaglio.
- Stima del viaggio sui pulsanti: durata del pilota automatico, teletrasporto istantaneo.
- Viaggio della luce interattivo: si tocca o si trascina la linea del tempo (scala logaritmica, anni fa = anni
  luce) e compaiono l'epoca sulla Terra e un oggetto la cui luce è partita allora.
- Diario come registro delle visite: ogni arrivo con la navicella viene annotato con data e distanza dalla Terra,
  e a ogni voce si può aggiungere una nota.
- Stanotte: accanto a ogni suggerimento il pulsante per volarci con la navicella.

iOS:
- 120 Hz sugli iPhone ProMotion (CADisableMinimumFrameDurationOnPhone).

## 0.6.7

- Via Lattea vista dall'interno del disco (allontanandosi dal Sole di centinaia o migliaia di anni luce): il braccio
  diventava una striscia bianca saturata con un nucleo giallo, perché si sommavano di taglio tutte le particelle fino
  al centro galattico. Ora c'è l'estinzione della polvere (le stelle lontane nel piano si attenuano con la distanza),
  solo quando si è dentro il piano del disco: la vista da fuori e dall'alto resta identica.
- Rimessa la galassia nana del Sagittario, con un render adatto: una nube allungata e tenue (è sfilacciata dalle
  maree della Via Lattea), non più una sfera luminosa.

## 0.6.6

- Via Lattea: tolta la «palla gialla» vicino al centro. Era la galassia nana del Sagittario (aggiunta nella 0.5.5),
  disegnata come un'ellittica luminosa proprio dietro il centro galattico; le altre nane sferoidali ora sono tenui
  come nella realtà (restano visibili nel filmato d'apertura).
- Pulsante «occhio» di nuovo allineato alla colonna dei comandi a destra anche con la tacca dell'iPhone in
  orizzontale (usava un margine mai definito).
- Stelle tutte diverse: disegno e scala delle celle convettive propri di ogni stella (poche celle enormi per le
  supergiganti come Betelgeuse e Antares, granulazione fine per le nane); colori corretti, prima schiariti e
  "color pesca": giganti e nane rosse rosso-arancio, Sole giallo-oro, Rigel e Sirio blu-bianche.

## 0.6.5

- Badge dello zoom («1.2X») spostato in basso al centro, sopra il menu: in alto copriva la telemetria della
  navicella, l'obiettivo attuale e i messaggi.

## 0.6.4

- Zoom e scheda informativa: con la scheda aperta (mezzo schermo in orizzontale) un dito del pinch finiva sulla
  scheda e non veniva contato: niente zoom, un tocco "fantasma" sulla scheda e poi X e «Vola fin lì» che
  sembravano bloccati. Ora quel dito fa parte del pinch e il suo tocco viene ignorato; in più, se dopo un gesto
  il click di un pulsante della scheda non arriva, l'app lo invia comunque.
- Zoom fino a vedere da vicino i pianeti nella modalità esplorazione: con un pianeta selezionato si arriva finché
  riempie quasi lo schermo (Urano, Nettuno, Marte, Saturno…), non più fermi al limite fisso del telescopio.
- Prestazioni a forte ingrandimento: niente alone a tutto schermo dietro i pianeti già in 3D, dettaglio
  procedurale limitato alle scale visibili, shader di stelle e giganti gassosi più leggeri.

## 0.6.3

- Corretto il pulsare di tutto lo schermo durante il caricamento: la regola `.loading` (pensata per i testi
  "caricamento…" dei pannelli) colpiva anche il `<body>`, che all'avvio ha la classe `loading`, e lo faceva
  respirare (opacità 1 → 0,4 ogni 1,6 s). Ora vale solo per i pannelli.
- Lettere del caricamento: tolto il bagliore a croce, resta l'accensione di prima.
- «Primo viaggio» compare 25 secondi dopo la fine del primo tutorial ed è un po' più in basso (non tocca più
  l'intestazione della navicella).

## 0.6.2

- Caricamento: le lettere non fanno più "pulsare" tutto lo schermo. Ognuna si accende come una piccola stella, con un
  bagliore a croce solo attorno a sé (dietro la scritta), e poi scintilla piano con un ritmo tutto suo;
  luminosità massima un po' più bassa.

## 0.6.1

- Caricamento: il cielo non lampeggia più. Scintillio delle stelle lieve e lento, colori fissi (prima cambiavano a
  scatti) e nessun fotogramma vuoto quando su iPhone la pagina cambia misura durante l'apertura.

## 0.6.0

- Caricamento senza lampo: prima compare il cielo stellato (in dissolvenza), poi la scritta V A S T I T Y, poi le
  lettere si accendono una dopo l'altra; 7 secondi in tutto. La scritta non cambia più carattere a metà.
- Terra di notte con le luci vere di NASA Black Marble 2016 (VIIRS): nucleo bianco delle grandi città, alone arancio;
  di giorno oceani blu notte profondi, terre più sature, riflesso del Sole più sobrio.
- Luna con il colore LROC (NASA SVS CGI Moon Kit, 8K → 4K).
- iOS: `npm run ios` prepara tutto per Xcode (dipendenze, build, Pods) e apre il workspace giusto; tolto l'avviso
  "[CP] Embed Pods Frameworks". Istruzioni nel README.

## 0.5.9

- Tutorial ridotto a 5 passi in tutto (4 sull'interfaccia + 1 sulle missioni); l'area spiegata si illumina con un
  alone che pulsa e il resto si scurisce di più.
- Stelle come palle di fuoco: plasma animato con filamenti, granulazione e macchie, nel colore della loro
  temperatura (blu, bianche, gialle, arancioni, rosse), con una corona di fiamme che si muove; luminose ma non
  accecanti. Vale per il Sole, le stelle vicine e le stelle degli esopianeti.
- Giganti gassosi vivi: vortici che si avvolgono lungo le bande, turbolenza fine e tempeste che si muovono;
  ombra degli anelli su Saturno.
- Mondi rocciosi dettagliati da vicino: crateri e rugosità procedurali oltre la risoluzione delle mappe
  (Mercurio, Luna, Marte, Plutone, lune ed esopianeti rocciosi).
- Terra: mappe 4K nuove (giorno, luci notturne, nuvole, oceani), luci delle città vere sul lato notturno,
  ombra delle nuvole, crepuscolo, riflesso del Sole sugli oceani più realistico; sfere molto più fitte
  (niente poligoni sul bordo anche in orbita bassa).
- Texture 4K incluse nell'app anche su iPhone e Android (prima non arrivavano): Terra, Luna, Mercurio, Marte,
  Giove, Saturno, Venere, Sole. Si caricano solo quando il corpo è grande sullo schermo.

## 0.5.8

- Android: le APK ora sono sempre firmate. La `-release.apk` usciva senza firma (manca la chiave del Play Store)
  e Android la rifiutava come «pacchetto non valido». Le build di prova usano una chiave di test fissa, quindi le
  prossime versioni si installano sopra la precedente senza disinstallare.
- L'obiettivo attuale (es. «Trova Capella») torna in alto al centro; resta la dissolvenza dopo il primo tutorial.

## 0.5.7

- Caricamento: niente più lampo dello sfondo. Le stelle si vedono come dalla Terra: scintillano, cambiano colore
  a lampi e si avvicinano lentamente; due stelle cadenti attraversano lo schermo dietro la scritta.
- Pinch più tollerante: contano anche le dita che finiscono su un'etichetta, un piccolo movimento non avvia il
  trascinamento, e un gesto a due dita non diventa mai un tocco né sposta la vista. All'inizio del pinch: un "tic"
  e il badge dello zoom.
- Missioni in alto a sinistra, sotto il luogo: compaiono con una dissolvenza alla fine del primo tutorial.
- Badge sbloccati: scheda compatta in vetro liquido, leggibile su qualsiasi sfondo.
- Achievement nelle Missioni: completamento totale 0–100% e avanzamento di ciascun obiettivo; nuovo «Cacciatore di
  missioni» e tre achievement segreti da scoprire.

## 0.5.6

- Tocchi più affidabili dopo lo zoom: se durante un pinch un dito "si perde" (esce dallo schermo o finisce su un
  pannello) i tocchi successivi non vengono più scambiati per un secondo dito, quindi funzionano subito.
- Pannelli: la scheda non resta più bloccata a metà trascinamento; toccare il cielo vuoto chiude il pannello aperto;
  deselezionare un oggetto chiude la sua scheda.
- Niente più zoom involontario della pagina (pinch su un pannello o doppio tocco) che spostava l'interfaccia.
- Cursore dello zoom e manetta non restano "agganciati" se il dito scivola via.

## 0.5.5

- Caricamento: niente più cerchio; le lettere V A S T I T Y si accendono una dopo l'altra e sono l'indicatore.
  Si entra quando la Y è accesa (4 secondi in tutto), con un campo di stelle che si avvicina.
- Terreni veri: quote NASA LOLA (Luna) e MOLA (Marte) per il paesaggio fino a ~600 km, con la curvatura del pianeta
  e i colori della mappa del pianeta. Nuovi luoghi in «Mondi»: Olympus Mons, Valles Marineris, Cratere Gale,
  Hadley-Apennino (Apollo 15), Cratere Tycho. Anche atterrando dalla navicella si vede il paesaggio reale del punto.
- Globi 3D di Luna e Marte con il rilievo vero (Olympus Mons, Valles Marineris, bacini e crateri), uguali in cielo e in
  navicella; corretto il rilievo "granuloso" della Luna nel cielo a forte ingrandimento.
- Filmato iniziale: una sola carrellata in avanti, senza riposizionamenti; Gruppo Locale popolato (Via Lattea e
  Andromeda affiancate, Triangolo, Nubi di Magellano e dodici galassie nane); sosta sul Sole; dal Sole alla Terra
  si passa di lato, senza attraversarlo.
- Selezione agganciata: l'oggetto resta selezionato chiudendo la scheda; ritoccarlo lo deseleziona. Ingrandendo,
  la vista si centra da sola sull'oggetto selezionato (anche in navicella sul bersaglio).
- Navicella: arrivando a ISS, telescopi, sonde e Tesla ci si ferma a meno di due volte la loro dimensione.

## 0.5.4

- Atterraggio dalla navicella (ispirato a SpaceEngine): vicino a Luna, Mercurio, Venere, Marte, Giove, Saturno o Plutone,
  «Atterra» fa scendere la navicella sulla verticale del punto sottostante e apre il cielo da lì, con latitudine e
  longitudine reali; vicino a Proxima Centauri, TRAPPIST-1 o Kepler-186 si atterra sul loro pianeta; vicino alla Terra
  si torna a casa. Durante la discesa orbite ed etichette si nascondono.
- Suolo procedurale per i mondi rocciosi (crateri, dune, ghiaccio, curvatura del pianeta, foschia) illuminato dal Sole
  vero; copre stelle ed etichette sotto l'orizzonte.
- Badge rotondo dello zoom in alto («8.0X») che appare solo quando ingrandisci tu.
- Puntatore giallo sul bordo dello schermo verso il bersaglio fuori campo.
- Scritta V A S T I T Y del caricamento animata (comparsa lettera per lettera e respiro), senza artefatti.

## 0.5.3

- Modelli 3D ufficiali NASA (pubblico dominio) per ISS, Hubble, James Webb e Voyager, in scala reale.
- Tesla Roadster con Starman: nuovo modello 3D (carrozzeria sagomata, vernice lucida, ruote), che ruota lentamente.
- Marcatore di selezione: di nuovo i quattro angoli del riquadro, più sottili e minimali.
- Caricamento: scritta V A S T I T Y grande e centrata entro i margini sicuri, senza effetti per lettera; menu nascosti.
- Dock: torna in vetro HTML su tutti i dispositivi (reagisce allo sfondo) e sfuma via quando si apre un pannello;
  il tutorial sta sempre sopra a tutto e la sua scheda non scorre più.

## 0.5.2

- Triangolo di selezione bianco e sottile, come il riquadro di prima.
- La posizione torna facoltativa: senza, si usa il cielo di Roma.

## 0.5.1

- Marcatore di selezione: triangolo che ruota e racchiude sempre l'oggetto (cielo e navicella).
- Caricamento di almeno 2 secondi con la scritta V A S T I T Y; menu nascosti durante il caricamento.
- Tutorial fermo al centro, sopra tutto; durante il tutorial il dock nativo lascia il posto a quello evidenziato.
- ISS raggiungibile con la navicella («Vola fin lì»); immagini dedicate per ISS, Tesla Roadster, Hubble, James Webb e sonde;
  sonde e Tesla visibili anche nel cielo quando si ingrandisce.
- Ricerca: suggerimenti su una riga scorrevole, tastiera solo toccando la barra; in navicella una sola lente (nel dock).
- Niente selezione del testo nelle schede (bloccava lo scorrimento su iPhone).
- Filmato iniziale più fluido (velocità continua, camera senza scatti).
- Le notifiche si chiedono solo quando le attivi tu.

## 0.5.0

- Benvenuto al primo avvio con i permessi spiegati uno alla volta (posizione nativa: niente più richiesta «localhost»).
- Corretto il blocco dopo il filmato su iPhone (tutorial invisibile che catturava i tocchi); dopo il filmato: tutorial
  dell'interfaccia saltabile e poi tutorial delle missioni.
- Caricamento con la scritta V A S T I T Y sempre leggibile.
- Marcatore a lineette rotanti, eclittica tratteggiata, lune dei pianeti con orbite e scie, satelliti col loro percorso.
- In navicella: lune in 3D con le orbite reali (JPL), ISS, Tiangong, Hubble, James Webb, Tesla Roadster, Voyager 1 e 2,
  New Horizons in tempo reale; la navicella accompagna gli oggetti in movimento (si può "visitare" la ISS).
- Tocchi più precisi: un oggetto piccolo toccato con precisione vince, altrimenti il disco più vicino; mai la Via Lattea da dentro.
- Icona ufficiale (Saturno a linea) in quattro stili, cambiabile dalle impostazioni su iPhone; ingranaggio nuovo.
- Dock in vero vetro liquido su iOS 26 (tieni premuto e trascina); effetto lente anche su web e Android.
- Modulo «Segnala un problema o suggerisci un'idea».

## Build provvisorie ritirate (1.1.0)

- Bussola e giroscopio corretti su iPhone, anche nell'app nativa e con il telefono in orizzontale.
- Apertura cinematografica al primo avvio, dallo spazio profondo al cielo di casa tua (rivedibile dalle impostazioni).
- Prima missione guidata «Primo viaggio»: dalla Luna a Saturno, fino a uscire dalla galassia.
- Musica ambientale composta in tempo reale e una ventina di effetti sonori; interruttore per la musica.
- Racconti per circa 60 oggetti famosi e quattro tour narrati con la navicella, nelle tre lingue.
- «Da non perdere nei prossimi 30 giorni» nella sezione Stasera.
- Nuovo marchio: simbolo, wordmark e combinazioni.
- Precisione verificata con NASA/JPL Horizons: scarto massimo 16″ (docs/ACCURACY.md).
- App nativa più leggera (15 MB): le texture 4K arrivano dal sito solo con qualità Ultra.
- Aggiornamento mensile dei dati senza server; testi dei permessi iOS in it/en/fr; VoiceOver e TalkBack.
- Meteo: la posizione inviata è arrotondata a circa 10 km.

## Build provvisorie ritirate (1.0.0)

- Cielo in tempo reale da qualsiasi luogo della Terra e da altri mondi, con 52.000 stelle, 88 costellazioni,
  Via Lattea fotografica, pianeti 3D, giorno/notte e cielo notturno sotto l'orizzonte.
- Navicella: viaggio libero fino e oltre la velocità della luce, pilota automatico, teletrasporto,
  relatività, galassie con foto reali, buchi neri, pulsar, quasar, nebulose e ammassi.
- 6.438 esopianeti confermati (NASA) con render 3D generati dai dati reali.
- Cataloghi Messier e Caldwell completi, ricerca con categorie e ordinamento.
- "Stasera vale la pena?", viaggio della luce, missioni con badge, diario, avvisi (ISS, meteore, eclissi).
- Macchina del tempo, zoom fino a ×230, qualità grafica regolabile, modalità notte e accessibilità.
- Italiano, inglese, francese. Funziona offline. App per iOS e Android (Capacitor).
