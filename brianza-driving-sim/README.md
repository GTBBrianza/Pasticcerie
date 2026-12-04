# GTB Brianza — Real World Open World

*(Il gioco si chiamava "Brianza Driving Simulator"; da dicembre 2026 si chiama **GTB Brianza**. Cartelle e nomi interni, come `brianza-driving-sim` e `window.BDS`, restano gli stessi.)*

Simulatore di guida open world nel browser, ambientato nella **Brianza reale**:
strade, incroci, rotatorie, sensi unici, ponti, edifici, boschi, laghi e confini
comunali provengono da **OpenStreetMap**; salite e discese da un **modello
altimetrico reale**. Nessuna strada è generata a caso.

Motore grafico: **Three.js (WebGL)**, impacchettato in un unico file con esbuild.

Comuni inclusi: Giussano · Meda · Seregno · Mariano Comense · Carate Brianza ·
Besana in Brianza · Verano Brianza · Arosio · Inverigo · Briosco · Desio · Lissone ·
Albiate · Veduggio con Colzano · Renate (+ i comuni confinanti dentro l'area,
fino al Lago di Alserio).

## Come si gioca

**Apri `index.html` con doppio clic** (Chrome, Edge o Firefox recenti): non serve
un server né una connessione internet, i dati sono già inclusi in `data/`.
In alternativa: `python3 -m http.server 8080` e apri <http://localhost:8080>.

1. Scegli l'auto (6 modelli con dati tecnici diversi) oppure l'**aereo da turismo** (vedi sotto).
2. Scegli la partenza: predefinita **Giussano – Via Arturo Toscanini 22A**,
   oppure Via Milano, il centro di qualunque comune, o un punto qualsiasi sulla mappa.
3. Guida liberamente; premi **M** per la mappa, cerca un paese/via/chiesa/stazione
   e imposta la destinazione: il navigatore calcola il percorso sulla rete reale
   (rispettando i sensi unici) e dà le indicazioni, anche vocali.

> Il civico 22A non è presente in OpenStreetMap: la partenza è a metà di Via Arturo
> Toscanini (Giussano). Per un punto esatto apri
> `index.html?lat=45.68210&lon=9.21141` con le tue coordinate, oppure aggiungi
> in `index.html`, prima di `dist/game.js`:
> `<script>window.BDS_START = { lat: 45.68210, lon: 9.21141 };</script>`

### Gamepad

Funziona qualsiasi gamepad riconosciuto dal browser (il browser lo rende visibile solo dopo la prima
pressione di un tasto). Con i controller "standard" (Xbox, PlayStation, Switch Pro riconosciuti come
tali) si gioca subito: stick sinistro sterzo / alettoni (indietro = cabra), RT/LT gas e freno (con
l'aereo: manetta su/giù), A freno a mano, B scendi/sali, Y visuale, X fari, LB riparti, View mappa,
Menu pausa, pressione dello stick sinistro clacson. Per i gamepad non standard c'è una mappatura di
base (riconosce da solo i grilletti montati come assi).

**Controller PlayStation (DualShock 4 / DualSense)**: con la mappatura standard del browser (Chrome,
Edge) funzionano subito; senza (Firefox, alcuni sistemi) il gioco riconosce il controller Sony e usa
L2/R2 analogici sugli assi giusti. Accorgimenti: un grilletto mai toccato, che molti browser danno a 0
invece che a -1, non conta come mezzo premuto (l'auto partiva da sola); i sensori di movimento che su
Linux compaiono come un secondo gamepad sono ignorati (inclinando il controller sterzava); la croce
come asse "hat" e gli assi rumorosi non vengono scelti dalla configurazione guidata.

**Per cambiare i comandi**: menu iniziale (**🎮 Comandi** → *Configura gamepad e volante*) o pausa (Esc) → **🎮 Gamepad** → *Configura i comandi*.
Il gioco chiede un comando alla volta (con più controller collegati, per esempio con DS4Windows, usa quello su cui premi; dopo uno stick aspetta che torni al centro, e per i grilletti registra la posizione di riposo quando li rilasci) (sterzo, acceleratore, freno, cabra, freno a mano, visuale,
scendi, mappa, clacson, fari, riparti, pausa): si muove lo stick o si preme il tasto voluto, oppure
si salta. Vanno bene assi, grilletti analogici e tasti. La configurazione si salva nel browser per
quel modello di gamepad; *Ripristina predefiniti* la cancella. Nella stessa finestra si vedono in
tempo reale i valori di assi e tasti.

### Moto da corsa

Nel menu ci sono due **moto da corsa** (modelli originali, senza marchi): la *Supersportiva 1000*
(150 kW, 280 kg con il pilota: 0-100 in ~3,7 s, ~285 km/h) e la *Sportiva 600* (90 kW, più facile,
~245 km/h). Usano la stessa fisica a bicicletta delle auto con i dati di una moto (carreggiata
stretta, massa leggera, trazione posteriore, frenata ~30 m da 100 km/h). In curva **si piegano**
verso l'interno con l'angolo reale, tan(piega) = velocità × imbardata / g (fino a ~55°); dal casco
(visuale abitacolo) si vedono cupolino, semimanubri e strumentazione e l'orizzonte si inclina con
la piega. Una sola traccia di gomma per ruota nelle derapate. Si comprano anche dal concessionario.

### Caccia a reazione

Nel menu c'è anche un **caccia a reazione** biposto (modello originale, senza insegne) per gli
spostamenti veloci: parte in volo a 500 m e 580 km/h, arriva a circa 900 km/h a manetta piena e va
da Milano a Lecco in circa tre minuti. Comandi come l'aereo da turismo; oltre l'85% di manetta si
accende il postbruciatore (fiamma all'ugello). Senza comandi tiene la quota; rolla molto più in
fretta e si inclina fino a 80°, il carrello rientra sopra i 40 m. Decolla da terra a ~275 km/h
(serve un rettilineo lungo, per esempio la SS36) e atterra sotto i 340 km/h. Tetto: 4.500 m dal
suolo. La telecamera esterna segue il mezzo nel suo sistema di riferimento, quindi resta alla
stessa distanza anche a 900 km/h. In volo la minimappa usa la rete stradale completa (non solo le
tessere già caricate) e si allarga con velocità e quota (col caccia ~2 km attorno); il mondo si
carica davanti all'aereo, fino a 1,2 km più avanti della posizione.

**Razzi** (`src/rockets.js`):
- **Come si sparano**: in volo con Spazio, A/croce sul gamepad o il tasto 🚀 sullo schermo touch.
  A terra lo Spazio resta il freno.
- **Lanciarazzi**: due sotto le ali, si alternano.
- **Munizioni**: 16 razzi, se ne ricarica uno ogni 2,5 s; quelli rimasti sono accanto alla manetta.
- **Mirino**: un cerchio con il punto rosso mostra dove punta il muso (600 m avanti); diventa rosso
  quando i razzi sono finiti.
- **Volo**: il razzo parte con la velocità dell'aereo più 230 m/s, cala appena e lascia una scia di
  fumo. Dopo 5 s (circa 1,5-2 km) si spegne in aria.
- **Bersagli**: il percorso si controlla con lo stesso raggio delle armi a piedi (persone, animali,
  veicoli, edifici, alberi, terreno); sull'acqua scoppia alla superficie.
- **Scoppio**: l'esplosione delle auto (`blast` in `src/fire.js`), più grande. Danni entro 9 m a
  pedoni, agenti, animali, auto, volanti e amici; il veicolo colpito in pieno prende fuoco; a terra
  resta una macchia bruciata.
- **Polizia**: sente i colpi come gli spari a piedi.

### Aereo da turismo

L'ultima scelta del menu è un piccolo monomotore ad ala alta (modello originale, non riproduce un
aereo reale). Parte in volo a 250 m sopra il punto di partenza scelto; si può atterrare su un prato
o su una strada dritta, scendere (F), e ridecollare.

| Tasto | Aereo |
|---|---|
| **W / S** | manetta su / giù (resta dove la lasci) |
| **↑ / ↓** | cabra / picchia |
| **A / D** (o ← / →) | inclina e vira |
| **Spazio** | freni a terra |
| **R** | di nuovo in volo a 250 m |
| **C** | visuale esterna / abitacolo / sopra l'ala / lontana |
| Gamepad | stick sinistro (alettoni e cabra/picchia), grilletti per la manetta |

Fisica: spinta dell'elica che cala con la velocità, resistenza parassita e indotta, stallo sotto
~72 km/h (il muso cade), virate coordinate, trim automatico che a motore ridotto mantiene ~90 km/h
in planata (circa 8:1). Decollo dopo ~8 s di corsa a ~90 km/h; salita fino a ~5 m/s. Atterraggio:
velocità di discesa sotto 4 m/s, ali quasi orizzontali e muso non in picchiata, altrimenti è uno
schianto e si riparte in volo. Edifici, alberi e tralicci hanno la loro altezza: ci si schianta solo
se si passa più in basso della loro sommità. In volo traffico, pedoni, autovelox e cancelli ignorano
l'aereo e il navigatore indica la destinazione in linea d'aria.

### Comandi

| Tasto | Azione |
|---|---|
| W / ↑ | acceleratore (Shift = parziale) |
| S / ↓ | freno; tenuto da fermo inserisce la retromarcia |
| A D / ← → | sterzo |
| Spazio | freno a mano |
| C | visuale: esterna / abitacolo / cofano / esterna lontana |
| V | guarda indietro |
| M | mappa completa, ricerca, destinazione, teletrasporto |
| N | mostra/nasconde la minimappa |
| H | fari (si accendono da soli di notte) |
| X | controllo di stabilità acceso/spento (spento: derapate libere) |
| F | scendi dall'auto / sali sul veicolo più vicino |
| E | clacson |
| mouse (trascina) | ruota la telecamera |
| R | rimetti l'auto sulla strada più vicina |
| T, + / - | velocità del tempo, cambia ora |
| K | nomi dei punti di riferimento |
| P | pilota automatico fino alla destinazione del navigatore (rete addestrata) |
| J | lavori: consegne, inseguimenti, evasioni (e abbandono del lavoro in corso) |
| G | da fermo: distributore (pieno, munizioni), officina (elaborazioni), concessionario (auto) |
| 1-9 | scelta nei pannelli di lavori e negozi |
| Esc | pausa: traffico, tempo, voce, audio, **configurazione volante** |
| Tab (a piedi) | estrai / rinfodera l'arma (il mouse passa alla mira) |
| clic sinistro / destro (arma in mano) | spara / mira (zoom sopra la spalla) |
| R (a piedi, arma in mano) | ricarica |
| 1-4 / rotellina (a piedi) | pistola, mitraglietta, fucile d'assalto, fucile a pompa |

**Gamepad, come in GTA V** (PlayStation 4 / Xbox):

| Tasto | A piedi | In auto | In aereo |
|---|---|---|---|
| stick sinistro | cammina e gira (con l'arma: passo laterale) | sterzo | inclina e cabra/picchia |
| L3 | furtività (accovacciato, passo lento) | clacson | — |
| stick destro | guarda attorno; con l'arma mira | guarda attorno | guarda attorno |
| R3 | guarda dietro | guarda dietro | guarda dietro |
| quadrato (X) | salta e scavalca; mirando: schivata (capriola) | — | — |
| triangolo (Y) | sali sul veicolo | scendi | scendi (a terra) |
| croce (A) | scatto | — | — |
| cerchio (B) | ricarica | — | — |
| L1 (LB) | tenuto: ruota delle armi (scegli con lo stick destro, rilascia); un tocco: arma successiva | — | virata a sinistra |
| R1 (RB) | — | freno a mano | virata a destra |
| L2 (LT) | mira | freno / retromarcia | spinta giù (a terra a fondo: freni) |
| R2 (RT) | spara | accelera | spinta su |
| touchpad / Share (View) | cambia visuale | cambia visuale | cambia visuale |
| croce ↑ | telefono: lavori | telefono: lavori | |
| croce → | entra nel negozio (vicino a distributore, officina, concessionario) | fari / entra nel negozio (da fermo) | |
| croce ↓ / ← | mappa / — | mappa / rimetti in strada | mappa / riparti in volo |
| Options (Menu) | pausa | pausa | pausa |

Nei pannelli di negozi e lavori: croce ↑↓ scorre, croce (A) sceglie, cerchio (B) chiude. Non ci
sono, perché il gioco non ha quelle funzioni: abilità speciale (L3+R3), cambio personaggio,
copertura (R1 a piedi), colpi corpo a corpo, radio e armi dei veicoli. La croce ↓ apre la mappa (in GTA
V la mappa è nel menu di pausa). Tastiera: Ctrl furtività, Spazio mirando schivata, Q/E timone dell'aereo.

I gamepad senza mappatura standard (DualShock e compatibili Xbox su alcuni sistemi) usano la stessa
disposizione dove il browser la riconosce; in pausa c'è la configurazione guidata, che ora chiede
anche lo stick destro e i comandi a piedi (le configurazioni salvate prima prendono questi comandi
nella posizione predefinita).
Volanti e pedaliere (Logitech, Thrustmaster, Fanatec…) via Gamepad API: in pausa
scegli gli assi di sterzo/acceleratore/freno (vengono mostrati in tempo reale).

## Carriera, polizia, meteo (novembre 2026)

Meccaniche da open world di guida, scritte da zero per questo gioco (idee ispirate al progetto
liberty3d, di cui non si usa codice), sui luoghi reali della mappa:

- **Derapate**: segni degli pneumatici sull'asfalto (buffer di 2.400 tratti, una sola chiamata di
  disegno), fumo dalle gomme e stridio quando l'auto slitta: derapata, freno a mano, sgommata in
  partenza, frenata al limite. Sull'erba niente segni neri; sul bagnato meno fumo.
- **Meteo dinamico** (menu *Meteo*: variabile o fisso): sereno, nuvoloso, pioggia, temporale con
  lampi e tuoni, nebbia della pianura. Si somma al ciclo giorno/notte: cielo coperto, luci più
  basse, foschia vicina (con la nebbia ~170 m), pioggia attorno alla telecamera (non in galleria).
  L'asfalto si bagna in fretta e si asciuga piano: più scuro e con il 30% di aderenza in meno.
- **Polizia** (menu *Polizia*: attiva o no), senza armi. In calma le pattuglie **circolano come il
  resto del traffico**: corsia di destra, limiti di velocità, semafori, precedenze e distanza di
  sicurezza, lampeggianti e sirena spenti (il traffico si ferma dietro di loro e viceversa). Solo
  quando ci sono stelle lasciano la corsia e inseguono; in inseguimento il navigatore delle volanti
  ammette il contromano e l'inversione a U (prima per raggiungere chi stava su una carreggiata a senso
  unico facevano giri di 3-4 km fino allo svincolo). **Le volanti sono commisurate al tuo veicolo**:
  potenza proporzionata al tuo rapporto peso/potenza (da un po' meno di te a 1★ a pari a 5★) e velocità
  massima voluta tra l'88% e il 102% della tua: in rettilineo ci si stacca, nel traffico, in curva e
  ai posti di blocco ti riprendono. Prima la volante (200 kW, 234 km/h) batteva ogni auto tranne la
  coupé; con l'utilitaria ora arriva a 145-164 km/h, con coupé e moto si resta a 255 km/h. I reati
  visti da una volante entro 50 m (da ricercato entro 100 m; rosso, velocità oltre 35 km/h sul limite, incidenti) o gravi (pedone
  investito, speronare una volante) alzano il livello di ricerca (★ 1-5). Le volanti hanno la
  stessa fisica dell'auto del giocatore: lontane seguono il percorso stradale calcolato dal
  navigatore verso l'ultima posizione nota, vicine puntano dove stai andando e cercano di
  speronarti; da 3★ fanno posti di blocco davanti. **Arresto**: fermo vicino a una volante (alla stessa
  quota: non dal cavalcavia sopra) per 3 secondi, oppure chiuso tra due volanti anche se provi a
  ripartire piano; un attimo di movimento non azzera il conteggio (scende piano). Poi il veicolo
  resta bloccato per qualche secondo e le volanti
  tornano in servizio normale nel traffico. **Fuga**: nessuna volante ti vede (entro 100 m e con la linea di
  vista libera da edifici, muri, siepi e recinzioni oltre 1,5 m) per 10 s + 5 s per stella, dopo che ti sei allontanato dall'ultimo
  avvistamento. Sirena bitonale, lampeggianti (luce vera di notte), volanti sulla minimappa.
- **Economia** (salvata nel browser): soldi e carburante (circa 650 km con un pieno). Niente multe,
  punti patente o danni in percentuale (come in GTA: rosso, eccesso di velocità e pedoni investiti
  contano solo per la polizia). Da fermo, con **G**: ai **distributori** reali il pieno (1,85 €/l) e
  le munizioni, nelle **officine** reali (OSM `shop=car_repair`) le elaborazioni (motore, gomme,
  freni), dai **concessionari** reali (`shop=car`) le auto del gioco. R con il serbatoio vuoto:
  carro attrezzi.
- **Missioni** (tasto **J**, tre offerte vicino a te):
  - *consegna*: ritiro in un negozio vero (pasticcerie, panetterie, fiorai, gastronomie, pizzerie
    e ristoranti di OSM) e consegna a tempo in una via vera a 1-3,5 km; il carico teme gli urti e
    il compenso cala se arriva rovinato o in ritardo;
  - *inseguimento*: un pirata della strada scappa (stessa IA delle volanti, ma in fuga): speronalo
    finché la sua resistenza arriva a zero;
  - *evasione*: un pacco che scotta e la polizia già a 2-3★: seminala entro il tempo.
  Il navigatore guida verso l'obiettivo (anche verso l'auto in fuga, ricalcolando).
- **Dialoghi e audio**: personaggi con voce italiana (sintesi vocale del browser, gratuita) e
  sottotitoli colorati: Rosa della pasticceria, Ugo dell'officina, l'agente Bassi, il Biondo, la
  Centrale via radio (inseguimenti, posti di blocco, fughe), gli agenti all'arresto. Suoni
  sintetizzati: sirena, stridio delle gomme, pioggia e tuoni.

## Grafica delle auto (novembre 2026)

- **Riflessi**: mappa d'ambiente ricavata dal cielo del gioco (stesso cielo, con ora, nuvole e
  meteo) più suolo e orizzonte di case, rigenerata quando il cielo cambia (al massimo una volta al
  secondo, `src/envmap.js`). Vernice metallizzata con trasparente lucido, vetri scuri che riflettono
  il cielo, cromature e cerchi in metallo vero. Di notte i riflessi si spengono con il cielo, in
  galleria quasi del tutto.
- **Dettagli**: fari con parabola e cornice cromata, frecce, fanali, stop e retromarcia che si
  accendono davvero (con il bagliore notturno), targhe italiane generiche davanti e dietro,
  tergicristalli, linee delle portiere e maniglie, ombra morbida sotto ogni auto. Le auto del
  traffico hanno vetri lucidi, fari e fanali accesi di notte (le parcheggiate restano spente),
  targhe, cerchi a razze e ombra.
- **Forme arrotondate**: scocche con spalle e fianchi curvi, cofano e tetto bombati, muso e coda
  arrotondati anche in pianta, raccordo morbido tra tetto e vetri (auto del giocatore, volanti e
  traffico); fari, calandra, fanali e targhe appoggiati alla superficie vera. Nella mappa: pali di
  cartelli, paline e pensiline cilindrici, lampioni e pali più tondi, colonne dei portici rotonde
  con plinto, echino e abaco, statue e cavalli fatti di forme tonde, chiome degli alberi
  ombreggiate come sfere (stessi triangoli di prima), siepi con il dorso arrotondato.
- Le auto disegnate a mano restano per furgone, autobus e come riserva; quelle del menu e del
  traffico ora sono i modelli 3D veri descritti sotto.

## Auto vere (dal progetto OSDS)

Dodici modelli 3D di auto reali presi dal progetto open source
[OSDS – Open Source Driving Simulator](https://github.com/simcruisegame/osds) (Unreal Engine 5,
codice MIT). I modelli sono di autori di Sketchfab e del simulatore CARLA, tutti sotto licenza
**CC BY 4.0** (uso libero citando l'autore): i crediti sono nella pagina di caricamento del gioco e in
`data/cars/index.json`.

| Nel gioco | Modello 3D (autore) |
|---|---|
| Citycar 2.0 Turbo | "MINI Cooper" del simulatore CARLA (CARLA Team) |
| Roadster 1.8 | "Mazda MX-5 (NB) convertible HQ interior" (Nieve5677) |
| Berlina 1.5 Turbo | "2018 Honda Accord" (roflowhale) |
| Berlina elettrica | "Tesla M3 model" (wintrez) |
| SUV compatto 1.5 Turbo | "2025 Honda CR-V 1.5 VTEC Turbo CVT" (Palma123 JAAT) |
| Monovolume 3.5 V6 | "Honda Odessey" (MattDoesBlender) |
| SUV 4x4 6.4 V8 | "2013 Jeep Grand Cherokee SRT8" (Galaxy Car Showroom) |
| SUV grande 5.3 V8 | "Chevrolet Tahoe Suv" (maznalamri80) |
| Pick-up 3.5 V6 Biturbo | "2018 Ford F-150 Raptor" (Galaxy Car Showroom) |
| Cabriolet classica V8 (1965) | "1965 Ford Mustang Convertible" (Kristian LaGrange) |
| Coupe anni 80 V8 | "1985 Chevrolet Camaro IROC-Z" (Tony) |
| Supercar V8 a motore centrale | "2019 Chevrolet Corvette C8 Stingray" (Hari Prasath R) |

- **Conversione** (`tools/import-cars.mjs`, da lanciare sulla cartella di OSDS): ogni modello viene
  raddrizzato nel sistema del gioco e portato alla lunghezza vera; le quattro ruote si trovano dalle
  zone d'appoggio a terra e si staccano dalla scocca con il perno al mozzo (girano e sterzano);
  vernice, vetri, fanali e pneumatici si riconoscono dai nomi dei materiali (ruoli presi dal file
  `CarPresentation.json` di OSDS più regole nostre); targhe e loghi si tolgono dove i materiali li
  separano. Triangoli ridotti con meshoptimizer (al massimo ~75.000 per l'auto guidata, da oltre
  un milione nel modello originale della roadster) e texture ridotte a 1024 px.
- **Due versioni per auto**: quella completa con le texture (`data/cars/<id>.js`, 1–5 MB, si carica
  solo quando la si guida: nel frattempo si guida la versione del traffico) e quella compatta per
  traffico e parcheggi (`<id>_fleet.js`, circa 0,35 MB: ~8.000 triangoli da vicino, ~1.300 oltre i
  60 m, colori dei materiali e delle texture riportati nei vertici, vernice colorata per istanza).
  Le chiamate di disegno restano quelle di prima (una per parte e per modello, istanziate).
- **Dati di guida** dalle schede tecniche di OSDS (massa, coppia, potenza, rapporti, trazione,
  resistenza aerodinamica, aderenza delle gomme, ricavati da prove su strada pubblicate); misure e
  passo dal modello. Nomi generici, senza marchi.
- **Traffico e parcheggi**: berline, elettrica e sportive al posto delle "auto", SUV, monovolume e
  citycar al posto delle "familiari", il pick-up tra i furgoni; le più comuni compaiono più spesso.
  Ingombri per gli urti misurati sul modello.
- **Polizia**: volanti sul SUV compatto blu con fascia e barra luminosa, fuggitivi sulla berlina.
- **Abitacolo**: si vede l'interno vero del modello (volante, strumenti, schermi: completo nella
  supercar, nella roadster, nella citycar e nel pick-up; i modelli di SUV e monovolume hanno interni
  appena abbozzati) con i vetri trasparenti; l'occhio del guidatore si ricava dalla base del
  parabrezza di ogni modello.

## Suono del motore (dal progetto OSDS)

Ogni veicolo ha la sua voce, sintetizzata campione per campione in un AudioWorklet
(`src/enginesynth.js`), adattata dal sintetizzatore di [OSDS](https://github.com/simcruisegame/osds)
(codice MIT):

- **Gli scoppi nell'ordine di accensione vero**: 4 per ciclo nel quattro cilindri, 6 nel V6, 8 nel V8;
  ogni scoppio esce dal tubo della sua bancata, quello più vicino si sente di più. Da qui il borbottio
  del V8 a croce (cabriolet anni '60, coupé anni '80, supercar, SUV V8) e il ringhio del V6 a 60°
  (monovolume, pick-up). Il timbro passa da carico leggero a pieno carico con l'acceleratore.
- **Risonanze fisse** della marmitta e del tubo (restano ferme mentre i giri salgono, come in un'auto
  vera), piccole differenze tra cilindro e cilindro, "lope" della camma al minimo sulle V8.
- **Limitatore**: sopra il regime massimo con il pedale giù l'iniezione si taglia e il motore
  "balbetta" a 14 Hz; rilasciando ad alti giri qualche scoppiettio sulle sportive e sulle moto.
- **Turbo** (citycar, SUV compatto, berlina, pick-up biturbo, furgone, autobus): fischio della
  turbina che sale con la pressione, soffio dell'aria, sfiato della valvola al rilascio.
- **Elettrica**: fischio magnetico del motore (ordini dei poli e delle cave) e ingranaggi del
  riduttore che crescono con la coppia.
- **Abitacolo e fuori**: dall'abitacolo il suono è più cupo e c'è il rimbombo della scocca; da fuori
  è più brillante. A piedi il motore dell'auto lasciata resta al minimo, più piano.
- Disposizione dei cilindri, ordine di accensione, bancate, timbro e turbo vengono dalle schede di
  OSDS dove ci sono; per le altre auto (berlina, SUV grande, furgone, autobus, moto) sono stime.
  Se il browser non ha AudioWorklet (o il gioco è aperto da disco) la stessa voce gira nel thread
  principale.

## Personaggio animato (Quaternius)

A piedi si gioca con il manichino della **Universal Animation Library** di
[Quaternius](https://quaternius.com) (licenza CC0, preso dal progetto open source
[OpenCity](https://github.com/webgl-games/opencity)): 65 ossa, 17 delle sue animazioni
(`tools/import-character.mjs` le sceglie e le comprime: `data/char/player.js`, 2 MB).

- **Locomozione** miscelata sulla velocità vera: fermo, camminata, corsa e scatto, accelerate o
  rallentate perché i piedi non scivolino; salto in tre tempi (stacco, volo, atterraggio).
- **Movimento** (idee da [ecctrl](https://github.com/pmndrs/ecctrl),
  [three-player-controller](https://github.com/hh-hang/three-player-controller) e
  [Kinema](https://github.com/2600th/Kinema), tutti MIT; riscritte, `updateFoot` in `src/main.js`):
  - salto "perdonato": premuto fino a 0,18 s prima di toccare terra parte all'atterraggio (*buffer*);
    per 0,12 s dopo essere scesi da un bordo si può ancora saltare (*coyote time*);
  - in aria lo slancio è un vettore che si conserva: girarsi non piega la traiettoria, avanti la
    orienta un poco senza frenare, indietro frena; contro un muro si scivola lungo invece di fermarsi;
  - gradini e marciapiedi: i piedi salgono subito, il personaggio disegnato sale o scende in un
    attimo invece di scattare.
- **Con l'arma**: le gambe camminano e corrono, busto e braccia tengono la mira e si inclinano in su
  e in giù con lei (pose di mira di Quaternius), con le animazioni di sparo e di ricarica sopra;
  l'arma segue la mano destra.
- Colori ritoccati (giacca blu-grigia, giunture scure); i pedoni restano le figure semplici, molto
  più leggere da disegnare in decine.

## Armi da raccogliere in giro (come in GTA)

`src/pickups.js`, `src/weapons.js`:
- **Pacchetto iniziale**: pistola (caricatore pieno e 45 colpi di riserva) e mitraglietta (pieno e 60).
  Il fucile d'assalto e il fucile a pompa non si hanno all'inizio: nella ruota delle armi compaiono
  sbiaditi con "da trovare".
- **Armi in giro**: per ogni quadrato di 220 m c'è circa 4 volte su 10 qualcosa, sempre nello stesso
  posto. Il posto e l'oggetto si ricavano dalle coordinate e stanno su un marciapiede, un sentiero o il
  bordo di una strada di quartiere, mai in carreggiata né dentro case e muri.
  - Si trovano scatole di munizioni (verdi), pistole e mitragliette (azzurre), fucili a pompa
    (arancioni) e fucili d'assalto (rossi).
  - Come in GTA, l'oggetto gira e ondeggia sopra un anello luminoso, con una colonna di luce che si
    vede da lontano.
- **Raccolta**: passandoci sopra, a piedi o in auto.
  - Un'arma nuova arriva con il caricatore pieno e metà riserva; una che si ha già dà due caricatori in
    più (fino a una volta e mezza la riserva piena).
  - Una scatola di munizioni aggiunge metà riserva a ogni arma posseduta.
  - L'oggetto ricompare dopo 4 minuti.
- Il distributore (G, negozi) continua a vendere munizioni, solo per le armi che si hanno.

## Armi a piedi (sistema di sparo di Riposte: Frontline)

**Prova delle armi (dicembre 2026)**: si spara contro un muro a ~15 m e si proietta il foro sullo schermo.
- **Mirino allineato**: mirando (tasto destro) il colpo cade al centro del mirino (0-1 px) con tutte le
  armi; dall'anca a 5-13 px, cioè la dispersione prevista. Il colpo parte dalla telecamera lungo la mira e
  passa per il centro dello schermo.
- **Modalità di sparo**:
  - pistola: colpo singolo, al massimo 8 colpi al secondo (480/min);
  - fucile a pompa: colpo singolo da 8 pallini, circa 2 al secondo con la pompata;
  - mitraglietta e fucile d'assalto: automatiche.
  - La ricarica parte da sola a caricatore vuoto.
- **Corretto**: le automatiche sparavano più piano del dovuto, 12 colpi al secondo invece di 15
  (mitraglietta) e 13 (fucile d'assalto). L'attesa tra un colpo e l'altro si arrotondava al fotogramma
  successivo e il resto si perdeva; ora si conserva, e con pochi fotogrammi al secondo possono partire due
  colpi nello stesso fotogramma.
- **Corretto**: al primo clic con l'arma in mano la mira scattava in alto di 30-35 gradi, fino a guardare il
  cielo. Quando il gioco cattura il puntatore, Chrome manda un movimento del mouse finto e grandissimo. Ora
  si ignorano gli eventi dei primi 150 ms dalla cattura e i salti impossibili (oltre 180 px in un evento).

A piedi, `Tab` estrae l'arma: la telecamera passa sopra la spalla destra, il mouse mira (il
puntatore viene catturato; `Esc` lo libera), il personaggio si gira dove si mira e `A`/`D` spostano
di lato. Clic destro per mirare (zoom, passo più lento, rinculo e dispersione ridotti), clic sinistro
per sparare, `R` ricarica, `1-4` o rotellina per cambiare arma. Gamepad: grilletto sinistro mira,
destro spara, si cammina con lo stick.

Il "sistema di sparo" è adattato dal gioco open source
[Riposte: Frontline](https://github.com/BenDBSS/Riposte-Frontline-Source) (codice MIT; i suoi nomi,
musiche, animazioni e suoni non sono usati):

- **Quattro armi** con i valori di Riposte: pistola 9 mm (semiautomatica, 15 colpi), mitraglietta
  (900 colpi/min), fucile d'assalto (780 colpi/min), fucile a pompa (8 pallini per colpo, ricarica
  cartuccia per cartuccia interrompibile sparando, pompa tra un colpo e l'altro).
- **Colpo istantaneo** lungo la mira con **dispersione a cono**: larga dall'anca, stretta mirando, più
  larga camminando, in aria e tenendo premuto ("bloom"); il mirino si allarga e si stringe con lei.
- **Danno che cala con la distanza** e colpi alla testa più forti.
- **Rinculo a schema**: il fucile sale e serpeggia, la mitraglietta saltella, pistola e pompa a caso;
  primo colpo più dolce, pieno rinculo dopo 5 colpi; meno mirando, di più correndo e in aria.
- **Ritorno della mira**: 0,1 s dopo l'ultimo colpo la mira scende da sola di gran parte del rinculo
  (70% per fucile e mitraglietta, 85-90% per pistola e pompa) non ancora ripreso con il mouse:
  raffiche brevi restano sul bersaglio, una raffica lunga sale (prova: 12 colpi di fucile alzano la
  mira di 8,5°, dopo il ritorno ne restano 2,5°).
- **Ricarica** con il caricatore che entra al 60% del gesto, più lunga a caricatore vuoto; ricarica
  automatica quando si svuota; munizioni al distributore (`G`, € 300).
- **Bersagli**: pedoni (cadono nella direzione del colpo; feriti si rialzano e scappano, colpiti a
  morte restano a terra), auto del traffico (si fermano; con troppi colpi restano ferme e fumano),
  auto parcheggiate e volanti (scintille), edifici, muri, alberi e terreno (polvere e fori).
- **Effetti**: lampo alla bocca, scia del proiettile, scintille, polvere, segnale di colpo a segno,
  sobbalzo della vista; spari sintetizzati diversi per arma (schiocco, corpo, botta ed eco tra le
  case), rumori di caricatore, cartucce e pompa.
- **Conseguenze**: chi è vicino scappa; gli spari si sentono lontano (la polizia arriva se una
  volante è entro ~125 m), colpire una persona o una volante fa salire subito le stelle.

- **Segnale di colpo** al centro del mirino (idea da [three-fps](https://github.com/mohsenheydari/three-fps),
  MIT; riscritta): bianco per un colpo, rosso per la testa, croce grande e rossa per chi cade
  (agenti, pedoni, animali, amici); ognuno con il suo suono e un piccolo scatto.

## Facciate con dettaglio fotografico

Sopra l'intonaco disegnato delle facciate c'è ora la grana di foto vere (Poly Haven, licenza CC0):
intonaco tinteggiato per case, villette, palazzine e condomini, cemento a casseri per gli edifici
moderni e industriali, blocchi di arenaria per le chiese, intonaco vissuto per i muri ciechi. Le foto
sono ridotte a rilievo in scala di grigi (`tools/facade-detail.mjs`, `data/tex/`), quindi ogni edificio
tiene il suo colore; finestre, persiane e vetrine non le prendono; il dettaglio sfuma oltre i
~150 m. Costo: 4 texture da 512 px e una lettura in più per pixel delle facciate.

## Grafica: post-produzione, strade fisiche, alberi veri, cielo e luce

Con qualità **media** e **alta** (la bassa resta com'era, per i PC datati):

- **Post-produzione** (`src/post.js`): la scena si disegna in HDR su un'immagine intermedia a 4
  campioni per pixel, poi
  - **occlusione ambientale** (GTAO): angoli, piedi dei muri, sotto le auto e tra gli alberi;
    - si ricava dalla profondità già disegnata, senza ridisegnare la scena;
    - sparisce oltre ~300 m, dove c'è la foschia;
    - mezza risoluzione in qualità media, piena in alta;
  - **bagliore** (bloom) curato: di giorno solo il sole e i suoi riflessi, di notte lampioni, fari e
    finestre; la soglia segue l'esposizione;
  - **finale**: esposizione, curva ACES, correzione del colore (bilanciamento del bianco,
    saturazione, contrasto a S, ombre appena sollevate), vignettatura leggera, rumore contro le bande.
- **Foschia atmosferica** (`src/fog.js`, per tutti i materiali):
  - esponenziale con la distanza, quindi senza un bordo netto dove inizia;
  - più fitta in basso e più rada in quota: le cime e i palazzi alti escono dalla foschia;
  - verso il sole si scalda, per il controluce al tramonto.
- **Esposizione automatica** (adattamento dell'occhio):
  - entrando in galleria all'inizio è buio, poi l'occhio si apre (adattamento al buio ~1,5 s);
  - uscendo c'è un attimo di abbagliamento (adattamento alla luce ~0,5 s);
  - di notte e con il cielo coperto l'esposizione sale un po', ma la notte resta notte;
  - il colore segue l'ora: neutro di giorno, caldo con il sole basso, freddo di notte, spento sotto
    la pioggia, giallo sodio in galleria.
- **Cielo e luce** (`src/sky.js`): diffusione atmosferica semplificata.
  - Il sole cambia colore con lo spessore d'aria attraversato (massa d'aria di Kasten-Young,
    estinzione per colore): bianco a mezzogiorno, giallo, arancio e rosso verso l'orizzonte; la sua
    luce in scena prende lo stesso colore.
  - Alone attorno al sole (Henyey-Greenstein) e disco luminoso, che il bagliore fa brillare.
  - Orizzonte caldo dalla parte del sole al tramonto; fascia rosata dalla parte opposta nel
    crepuscolo (la "cintura di Venere").
  - Nuvole con il bordo argentato in controluce e la pancia grigia quando il cielo è coperto.
- **Strade e marciapiedi fisici (PBR)** (`src/roads.js`, `tools/road-pbr.mjs`): asfalto, porfido e
  lastre dei marciapiedi da foto CC0 di Poly Haven, con colore, rilievo (normal map) e rugosità.
  - Una variazione di tono su larga scala nasconde la ripetizione.
  - Da asciutto è opaco.
  - **Con la pioggia** l'asfalto si scurisce e diventa lucido; nelle conche si formano pozzanghere
    a specchio, più estese quanto più piove.
  - Il tono per tipo di strada resta quello di prima.
- **Alberi veri vicino alla telecamera** (`src/vegetation.js`, `tools/import-trees.mjs`): entro
  ~110 m (media) o ~160 m (alta) ci sono i modelli dell'"Ultimate Nature Pack" di **Quaternius**
  (CC0):
  - 5 latifoglie, 2 autunnali, 3 betulle per i filari e 3 pini per le conifere;
  - tronco e rami veri, chioma con normali ammorbidite, tinta e rotazione per albero;
  - ombre comprese.
  - Più lontano restano le chiome semplici, molto più leggere (migliaia di alberi per km²).
  - Il cambio è esatto: le chiome semplici dentro il raggio spariscono nello shader, anche dalle
    ombre, e al loro posto ci sono i modelli, scelti con lo stesso centro e raggio.
  - Nei boschi fitti il raggio si riduce: al massimo 550 alberi in qualità media, 900 in alta.
- **Qualità automatica**: se i fotogrammi rallentano si spegne prima l'occlusione ambientale, poi
  le ombre, poi si abbassa la risoluzione.

## Rotatorie sormontabili

Le isole delle rotatorie e delle rotonde non sono più un muro: ci si sale sopra con l'auto.
- La quota segue la forma dell'isola che si vede (`RoadNetwork.islandAt`): cordolo, corona in porfido
  appena inclinata, gradino dell'aiuola, cupola verso il centro. Le ruote "sentono" il cordolo
  (beccheggio e rollio dai 4 punti d'appoggio).
- Muretti, siepi e recinzioni basse (fino a 1,2 m) mappati attorno alle isole: tolti.
- Gli alberi aggiunti a caso dal gioco sulle isole: tolti. Restano gli alberi veri mappati, che
  sono ostacoli come nella realtà.
- Prova: un'auto a 35 km/h attraversa dritta un'isola di 9 m di raggio a Seregno senza urti
  sull'isola.

## Stile grafico: animazione 3D, realistico, cartoon

Nel menu iniziale, **Stile grafico** (`src/style.js`): Animazione 3D (predefinito), Realistico, Cartoon.
Lo stile "Stilizzato" (colori vivi) non c'è più nel menu: chi lo aveva scelto passa ad Animazione 3D,
che ne tiene personaggi, auto giocattolo e prati (la descrizione qui sotto resta come riferimento).
La scelta si ricorda. Cambiarlo ricarica
la pagina, perché auto e shader si preparano all'avvio.

**Animazione 3D** (come un film d'animazione): parte dallo stilizzato (stessi personaggi, auto
giocattolo, prati, colori pastello) e aggiunge la luce e il colore dei film in computer grafica.
- **Luce che avvolge** gli oggetti, con il **passaggio tra luce e ombra che si scalda** (arancio-rosato,
  come la luce che filtra nella materia), un bordo luminoso in controluce più marcato.
- **Rimbalzo caldo dal suolo** e **cielo che riempie le ombre**. Il sole è un po' più forte, così le ombre
  restano leggibili ma non nere.
- **Pieghe e angoli viola-blu**: l'occlusione ambientale è colorata invece che grigia.
- **Toni separati da film**: ombre verso il blu, luci verso il caldo. Colori meno "neon", contrasto morbido.
- **Foschia lavanda in lontananza**, che separa i piani come negli sfondi dipinti.
- **Profondità di campo leggera**: lo sfondo oltre ~200 m si ammorbidisce, senza spalmare gli oggetti
  vicini sullo sfondo.
- **Bagliore morbido** su sole e luci.

**Stilizzato, ovunque**:
- **Personaggi** (`src/people3d.js`, `tools/import-people.mjs`): il giocatore a piedi e i pedoni vicini
  (fino a 24 entro ~60 m) sono le persone vestite dell'"Ultimate Animated Character Pack" di
  **Quaternius** (CC0).
  - 16 modelli: casual, completo, operai, cuochi, medici, anziani eleganti.
  - Testa grande da cartone, pelle e capelli vari per persona.
  - Animazioni:
    - camminata, corsa e scatto, a velocità adattata perché i piedi non scivolino;
    - salto e capriola;
    - con l'arma le gambe seguono il passo e il busto tiene la mira, piegato in su o in giù; lo
      sparo è un gesto apposta.
  - I pedoni lontani restano figure leggere, ma vestite in colori vivaci.
  - Le animazioni stanno una volta sola, nel primo modello (1,6 MB per tutti e 16).
- **Auto** (`tools/import-kenney.mjs`, `data/cars_soft/`): "Car Kit" **3.1** di **Kenney** (CC0, da kenney.nl), la
  versione rifatta nel 2024-2026: forme più tonde e massicce, smussi veri, colori da una tavolozza. Le parti
  (vernice, vetri, fari, stop, finiture) si riconoscono dalle caselle della tavolozza; le sfumature restano
  nei colori dei vertici.
  - Ogni auto del gioco tiene scheda tecnica e prende il modello cartoon più simile:
    - sportive (Camaro, Mustang, Corvette C8, Miata): coupé sportiva con spoiler;
    - Mini: hatchback sportiva;
    - Model 3, Accord: berlina;
    - CR-V: SUV; Tahoe, Grand Cherokee: SUV di lusso;
    - Odyssey: furgone; F-150: pick-up.
  - **Proporzioni da giocattolo**: si scala sulla lunghezza dell'auto vera e si correggono poco
    larghezza e altezza (al massimo 10-15%). Prima ogni asse aveva la sua scala: le sportive basse
    venivano schiacciate e le ruote, ovali, uscivano dalla carrozzeria.
  - **Ruote** sempre rotonde, appoggiate a terra e tenute dentro il fianco della scocca.
  - Il verso (muso avanti) si ricava dai nomi delle ruote anteriori e posteriori. I "fanali anteriori"
    di Kenney comprendono anche luci dietro: prima alcuni modelli erano montati al contrario.
  - **Spigoli ammorbiditi**: le normali si sfumano sugli smussi (sotto ~50 gradi), gli angoli veri
    restano netti. La scocca a pochi poligoni sembra arrotondata come plastica stampata; anche le gomme
    sono più tonde.
  - **Vernice laccata** da modellino (lucido trasparente sopra il colore pieno), vetri azzurri, traffico
    in colori vivaci.
  - Ruote con perno, fanali che si accendono e polizia come prima.
  - Foglio di prova di tutti i modelli: `tools/carpreview/index.html?set=cars_soft&car=<id>&view=heroside`
    (o `view=hero34`).
- **Quali auto si usano (verifica di dicembre 2026)**. Prima, negli stili cartoon, c'erano 12 auto Kenney
  ma solo 7 forme diverse (4 sportive uguali, 2 berline, 2 SUV di lusso, una forma ciascuna per CR-V,
  Mini, Odyssey e F-150). Restavano poi le carrozzerie disegnate dal gioco, "a scatole": furgoni, monovolume,
  autobus (circa 1 veicolo su 5 del traffico) e le 6 auto base guidabili (city, compatta, berlina, SUV,
  sportiva, furgone). Ora:
  - **Menu "Auto (stili cartoon)"**:
    - **Modelli veri, colori cartoon** (predefinito): le 12 auto vere (Mini, Model 3, Accord, Camaro,
      Mustang, Corvette C8, Miata, CR-V, Grand Cherokee, Tahoe, Odyssey, F-150) con vernice laccata a
      tinta piena e vetri chiari, come la Mini;
    - **Giocattolo (Kenney)**: le versioni del Car Kit.
  - **Veicoli Kenney in più**, in entrambi i casi: furgone, furgone con cassone, cassonato, pick-up a
    pianale, taxi, ambulanza, camion dei rifiuti. Taxi, ambulanza e camion dei rifiuti tengono i loro
    colori. Il pick-up a pianale, senza colori vivi nella tavolozza, si vernicia sulla fascia bassa.
  - **Niente più carrozzerie a scatole**:
    - il traffico usa solo modelli 3D (l'autobus resta, e si alterna al camion dei rifiuti);
    - le 6 auto base prendono un modello vero: city → Mini, compatta → Accord, berlina → Model 3,
      SUV → CR-V, sportiva → Camaro, furgone → furgone Kenney;
    - la Mini non è più doppia nella lista delle station wagon.
- **Solo stile Cartoon** (dicembre 2026): il menu non offre più scelte di stile. Si gioca sempre nel
  "Cartoon" (contorni, colori pieni, luce a fasce), per mondo, auto e personaggi:
  - palazzi in tinte pastello e verde vivo;
  - erba vera;
  - personaggi cartoon: giocatore e pedoni vicini, come gli agenti;
  - carrozzerie "elastiche";
  - auto: i 12 modelli veri con vernice laccata a tinta piena e **vetri scuri** (i vetri azzurri restano solo
    sulle auto giocattolo), più i veicoli Kenney (furgoni, taxi, ambulanza, camion dei rifiuti).
  Gli altri stili e le auto giocattolo restano nel codice solo per prove: `?stile=anim`, `?stile=real`,
  `?auto=toy` nell'indirizzo.
- **Più erba** (dicembre 2026), in tutte le qualità con il bloom (media e alta):
  - ora c'è anche nel terreno non classificato, nei giardini delle zone residenziali (più rada, mai
    dentro case e cortili), sulle rive, negli incolti, negli impianti sportivi e nei boschi (sottobosco
    rado);
  - il raggio passa da 60/80 m a 75/100 m;
  - le celle si costruiscono dalla più vicina: prima andavano per righe e il prato accanto poteva
    comparire per ultimo.
- **Pedoni più vivi**: chi è fermo da un po' ogni 5-14 s fa un gesto con il busto (saluta, gesticola),
  che sfuma dentro e fuori.
- **Palazzi pastello** (dicembre 2026): intonaci in tinte pastello (crema, pesca, menta, azzurro, rosa,
  lavanda), tetti in cotto più chiaro, persiane pastello. I pixel scuri delle facciate disegnate si
  schiariscono verso un grigio-azzurro, così niente sembra tetro. Nello stile Animazione 3D le ombre sono
  appena sollevate e l'esposizione è un po' più alta.
- **Prati veri** (`src/grass.js`): ciuffi d'erba attorno alla telecamera.
  - Raggio e densità: 45 m e ~2,4 ciuffi/m² in qualità media, 60 m e ~3,2 in alta.
  - Solo dove la mappa del suolo dice prato, parco, giardino, aiuola, campo sportivo, pascolo o
    campo; mai su strade e marciapiedi.
  - Un solo disegno per migliaia di ciuffi; il suolo è diviso in celle da 6 m, calcolate una volta e
    riusate.
  - Colore dalla base scura alla punta chiara, tinta per tipo di prato.
  - Luce appiattita verso l'alto (niente sfarfallio), ombre del sole, controluce.
  - Raffiche di vento che scorrono sul prato.
  - Al bordo del raggio i fili si abbassano fino a sparire.
  - Idee prese da due progetti open source di erba stilizzata per three.js (three-stylized e
    threejs-grass-water-shaders, MIT), riscritte per il gioco.
  - Più lontano, i prati del suolo hanno macchie di due verdi e tinte più profonde, vicine a quelle
    dei fili.
- **Qualità bassa**: stessi colori, cielo, palazzi, personaggi e auto, senza erba vera e senza
  post-produzione.

Gli altri stili:

- **Realistico**: com'era (foto CC0 su facciate e strade, luce fisica).
- **Stilizzato** (colori vivi, luce morbida, nello spirito dei giochi d'azione cartoon moderni):
  - **Luce**:
    - avvolge gli oggetti: le zone in ombra restano leggibili e un po' azzurrine, con un leggero
      bordo luminoso in controluce;
    - le carrozzerie tengono la luce normale (i riflessi della vernice non si accendono dal lato
      in ombra) e riflettono meno l'ambiente.
  - **Colori**: più saturi e caldi, ombre sollevate verso l'azzurro, bagliore un po' più forte di
    giorno.
  - **Cielo**: azzurro acceso con nuvole a batuffolo, grandi, a bordo netto, cima bianca e base
    azzurrina; con il sereno qualche nuvola resta.
  - **Palazzi**:
    - intonaci in tinte pastello vivaci e tetti in cotto acceso;
    - vetri azzurri con cornici bianche, persiane colorate;
    - meno sporco sulle facciate, niente grana fotografica.
  - **Suolo**:
    - prati, campi, piazze e boschi a zone dai bordi netti, con la mappa dei colori (4 m per pixel)
      letta in modo "sharp bilinear" invece che sfumato;
    - colori più vivi senza arancioni, poca grana.
  - **Strade**: le texture disegnate, senza foto.
  - **Alberi**: verde più vivo; da vicino i modelli Quaternius, già nello stile giusto.
- **Cartoon**: contorni attorno a oggetti e spigoli (dalla profondità: la derivata seconda
  dell'inverso della distanza è zero sui piani e grande sui bordi), luce a due fasce, colori pieni.
  - Contorni leggeri (dicembre 2026): spessi la metà di prima, solo sui bordi netti.
  - Non più neri ma una tinta scura dello stesso colore, al 70%.
  - Svaniscono tra 120 e 500 m.

Gli shader della luce si cambiano una volta sola, all'avvio, prima che si compilino i materiali.
Per cambiare stile basta sceglierlo nel menu: la pagina si ricarica da sola e lo ricorda.

## Stile open world

- **Pedoni** sui marciapiedi delle strade reali e nelle vie pedonali: svoltano agli incroci,
  attraversano sulle strisce quando non arrivano auto, si scansano se un'auto punta verso di loro
  o se suoni il clacson. Se li urti cadono e poi si rialzano (e la polizia lo viene a sapere).
- **A piedi** (alla GTA): `F` per scendere dall'auto. `W/S` avanti/indietro, `A/D` gira,
  **`Shift` scatta** (6,9 m/s) con il fiato contato: 15 s di scatto, poi **5 s di fiatone** in cui si
  cammina piano piegati in avanti (barra del fiato sopra la velocità: verde, rossa durante il recupero);
  camminando il fiato si ricarica. **`Spazio` salta** (circa 1 m); davanti a un muretto, una recinzione
  o una siepe fino a 2 m il salto diventa uno **scavalcamento** (gli edifici no). Dai bordi si cade e
  si atterra piegando le ginocchia; da più di ~4 m l'atterraggio è pesante e ci si ferma un attimo. La
  telecamera segue i salti senza sobbalzare e si allarga un po' nello scatto. Gamepad: stick o grilletto
  destro per camminare, grilletto a fondo per scattare, tasto del freno a mano per saltare.
  `F` vicino a un altro veicolo per salirci: auto del traffico ferme, auto parcheggiate, perfino gli
  autobus di linea; si guida proprio la carrozzeria che si vedeva.
- **Varietà delle auto**: il traffico e le auto parcheggiate usano 16 carrozzerie (le 4 di base, le 6
  delle auto guidabili e 6 sagome solo per il traffico: hatchback corta, station wagon lunga,
  monovolume, coupé bassa, berlina lunga, minivan), una fissa per ogni posto della flotta. Scocche più
  arrotondate: spalle e fianchi a raggio ampio, profilo con stazioni ogni ~25 cm, raccordo
  tetto-vetri più morbido.
- **Auto parcheggiate negli stalli reali** (117.000 posti calcolati dalla pipeline):
  stalli mappati uno per uno (`amenity=parking_space`), file a pettine lungo le corsie interne
  (`service=parking_aisle`, ora percorribili), soste lungo strada in linea / a pettine / a spina
  secondo `orientation`, piazzali con file e corsie. Rispettano `capacity`, evitano edifici,
  strade e alberi; le righe degli stalli sono disegnate a terra e ogni parcheggio ha un suo
  grado di riempimento (55–95%).
- **Traffico**: auto, familiari, furgoni e autobus; danno la precedenza in rotatoria e nelle
  immissioni, si fermano per i pedoni e per il giocatore a piedi.
- **Arredo urbano reale**: panchine, cestini, paletti, idranti, rastrelliere e fontanelle dove
  OSM li mappa.
- **Telecamera**: trascina con il mouse per ruotarla attorno all'auto o al personaggio.
- **Resa**: tone mapping filmico e alone delle luci di notte.

### Crediti per la grafica importata

I modelli di **veicoli**, **pedoni** (figura articolata, camminata, caduta) e **arredo urbano**
vengono dal progetto [donmutti/city](https://github.com/donmutti/city) e stanno in
`src/vendor/city/` con l'elenco delle modifiche in `NOTICE.md`. Il `package.json` di quel
progetto dichiara licenza **ISC**, ma il repository non ha un file LICENSE: prima di una
distribuzione pubblica conviene chiedere conferma all'autore. Tutto il resto (mappa, strade,
segnaletica, edifici, fisica, navigatore, comportamento di pedoni e traffico) è di questo progetto.

## Cosa c'è (fasi 1–6)

- **Mappa reale**: 33.421 vie OSM (nome, classe, limite, sensi unici, corsie, ponti,
  gallerie), 108.774 edifici con impronta reale e altezza da `height`/`building:levels`
  (o stimata per tipologia), 149 cavalcavia ricostruiti con rampe al 6%, rotatorie con
  isola centrale, ferrovie, laghi (Alserio, Pusiano, Montorfano), fiumi (Lambro, Seveso…),
  boschi/prati/campi/aree urbane dalla copertura del suolo, 1.339 punti di interesse.
- **Strade aderenti a OpenStreetMap**:
  - curve morbide: spline che passa esattamente per i nodi OSM, usata anche da fisica,
    traffico e navigatore;
  - larghezza e corsie dai tag `width`, `lanes`, `lanes:forward/backward`;
  - frecce di corsia da `turn:lanes`; pavé/porfido da `surface`; sterrati;
  - marciapiedi da `sidewalk=*` (o stimati nelle aree edificate), interrotti agli incroci;
  - percorsi pedonali, ciclabili, sentieri e marciapiedi mappati a parte (`footway`,
    `cycleway`, `path`), piazze pedonali;
  - muri di cinta, siepi, muri di sostegno e guardrail (`barrier=*`), elettrodotti con
    tralicci (`power=line`), piazzole di manovra, mini-rotatorie, dossi e attraversamenti rialzati;
  - recinzioni (`barrier=fence`: cancellata su muretto, rete, staccionata, ringhiera) e
    **cancelli** (`barrier=gate`, `swing_gate`, `sliding_gate`, `lift_gate`, `chain`) orientati
    sulla via che li attraversa, con il varco nel muro o nella recinzione. I cancelli dei passi
    carrai, delle strade private e dei campi sono chiusi (non si passa e il navigatore li evita);
    sbarre e cancelli privati sulle strade pubbliche si aprono da soli quando arriva un veicolo;
    gli altri sono aperti.
- **Altimetria reale**: griglia di 20 m (Terrarium/AWS, da SRTM ed EU-DEM, 160–530 m s.l.m.);
  dove c'è l'altimetria del DBGT la griglia passa a 10 m ed è corretta sui dati misurati (vedi sotto).
- **Edifici in lontananza** (qualità media e alta): oltre il raggio degli edifici dettagliati i
  paesi si vedono come volumi semplici (un parallelepipedo orientato per edificio, con altezza e
  colore del tetto; `data/far/`, a blocchi di 4×4 km), fino a 5–7 km in volo e 3 km a
  terra. In quota la foschia si allontana, così dall'aereo si vedono i paesi vicini.
- **Gallerie**: la pipeline calcola il profilo di ogni galleria sull'intera catena di vie OSM (quota
  fissa agli imbocchi veri, mai sopra il terreno, pendenza massima 7%) e segna nella mappa dei
  colori, con un colore riservato, dove il terreno va aperto (copertura sotto i 7 m: imbocchi e
  sottopassi). Il gioco disegna volta e pareti lungo la strada, lampade al soffitto, portali in
  cemento agli imbocchi e, dove il tubo affiora, il guscio esterno; dentro, il sole si spegne, la
  foschia si scurisce e si accendono i fari (344 tratti, 299 gallerie, 619 imbocchi).
- **Strade lisce**: ogni via (tranne ponti e gallerie, che hanno un profilo proprio) ha un profilo
  di quota suo, campionato ogni 4 m dal terreno e lisciato con una media mobile su circa ±20 m;
  agli incroci tutte le vie passano per la stessa quota (gli estremi di ponti e gallerie restano
  fissi) e dove due vie si sovrappongono l'auto usa la media pesata delle due quote. La carreggiata
  è piana in senso trasversale. Il terreno sotto la strada è spianato e gli angoli delle celle da
  10 m che toccano la carreggiata sono abbassati, così il terreno non sporge sull'asfalto
  (sbancamento del versante, mai terrapieni). Profili e spianamento si calcolano una volta sola nella
  pipeline (`tools/bake.mjs`, con lo stesso codice del gioco). Risultato: 99,9% dei punti lisci
  lungo le vie (prima 95,8%), terreno sopra l'asfalto nello 0,03% dei punti (prima 2,2%); restano i
  raccordi delle rampe dei cavalcavia.
- **Chiese e grattacieli** (novembre 2026): le chiese hanno facciate in pietra con finestroni ad arco,
  vetrate, oculi e lesene, e colori da intonaco, pietra o mattone. Le cattedrali sono in marmo chiaro
  con terrazze di pietra e pinnacoli fitti lungo la gronda (le guglie del Duomo di Milano), le chiese
  medie hanno pinnacoli più radi. I campanili (anche quelli che il DBGT separa dalla chiesa come
  volume alto e stretto) hanno la cella campanaria con le aperture ad arco e la cuspide in rame o in
  coppi. Gli edifici oltre 38 m hanno facciate continue in vetro (Porta Nuova, CityLife) con le luci
  degli uffici di notte; i palazzi dai tre piani hanno il cornicione in aggetto.
- **Chiese gotiche** (dicembre 2026): le chiese gotiche e del gotico lombardo hanno una facciata
  dedicata: contrafforti a riseghe, finestroni a sesto acuto stretti e alti con colonnina, vetrate a
  losanghe (blu, rubino, oro, verde) e rosone a quadrilobo nella punta, archetti pensili acuti sotto la
  gronda, conci di pietra. Hanno i loro colori: marmo di Candoglia rosato e tetto in marmo per il Duomo
  di Milano (con guglie più alte e fitte), marmo chiaro con le fasce verdi per il Duomo di Monza, marmo e
  tetto in piombo per il Duomo di Como, cotto per Santa Maria delle Grazie, Sant'Eustorgio, San Marco,
  il Carmine, San Pietro in Gessate, l'Incoronata, San Gottardo in Corte (Milano) e Santa Maria in
  Strada (Monza). Sono scelte per nome (`GOTHIC` in `src/buildings.js`, ogni nome è unico nei dati);
  le altre chiese restano romaniche/classiche con gli archi a tutto sesto. I volumi della stessa chiesa
  (il DBGT la divide in navate, abside e cappelle) ora hanno tutti lo stesso colore, scelto dal nome,
  invece di un colore a caso per volume. I colori OSM molto scuri (`building:colour`) si schiariscono
  tenendo la tinta: il campanile del Duomo di Monza (#5C4638) in ombra diventava nero, ora è mattone bruno.
- **Stelle e ruote del pick-up** (dicembre 2026): le stelle del cielo notturno stanno su una sfera di
  1,2 km e in volo si vedevano davanti alle montagne più lontane; ora si disegnano sul piano lontano
  della telecamera e qualunque rilievo o palazzo le copre. Il Pick-up del giocatore (modello completo
  dell'F-150) aveva le ruote rotte come la sua versione del traffico (gomma a pezzi, un frammento fuori
  centro sulle posteriori che girava con la ruota): anche lui ora usa le ruote del Grand Cherokee
  riscalate al suo raggio (`borrowWheels` in `src/realcars.js`).
- **Gallerie sotto le strade** (dicembre 2026): molte gallerie e sottopassi passano sotto vie,
  binari o altre strade, ma il profilo calcolato dalla pipeline teneva conto solo del terreno: in
  città il tubo restava poco sotto la superficie (o più in alto della strada che lo scavalca) e il
  guscio spuntava in mezzo agli incroci. `tools/fix-tunnels.mjs` (ultimo passo della pipeline, sulle
  tessere `data/ground`) trova ogni incrocio fra una galleria e ciò che le passa sopra (strade e
  binari, a meno di 2 m di distanza in pianta) e abbassa la galleria finché sotto la strada sopra
  restano 7,2 m (5,6 m nei sottopassi corti, sotto i 120 m, che hanno la volta bassa da 4,5 m, flag
  `LOW`). L'abbassamento si raccorda con una pendenza massima del 10% lungo la galleria e lungo le
  rampe che la continuano fuori dagli imbocchi (fino a 200 m, solo la stessa strada), senza toccare
  incroci e ponti; dove una rampa scende sotto il terreno diventa una trincea (flag `CUT`) con i muri
  di sostegno, il fondo e un cordolo in cima, e il terreno lì sopra si apre (colore riservato). Le
  vecchie aperture del terreno sopra le gallerie spostate si richiudono con il colore vicino.
  Risultato: 2209 incroci in conflitto, 499 gallerie abbassate (fino a 9,7 m) e 817 rampe
  d'accesso abbassate, di cui 752 in trincea. Restano 316 incroci con meno spazio del minimo,
  quasi tutti sottopassi ferroviari urbani con un incrocio a 15-40 m dall'imbocco (non c'è spazio per
  scendere al 10%): lì si potrebbe alzare la ferrovia su un rilevato invece di abbassare la strada.
- **Muretti, muri e siepi continui** (dicembre 2026): ogni muro era fatto di blocchi da 6-8 m messi
  in fila: sui pendii salivano a gradini, nelle curve restavano fessure da una parte e sovrapposizioni
  dall'altra, e ogni blocco aveva le sue teste. Ora muri di cinta, muri di sostegno, siepi e i muretti
  sotto le cancellate sono un unico nastro lungo tutta la spezzata (`sweepPath` e `wallStrip` in
  `src/geo.js`): vertici in comune, spigoli a mitra nelle curve, cima che segue il terreno senza
  scalini, piede che scende fino al terreno su entrambi i lati, teste solo alle due estremità (nessuna
  se il muro si chiude ad anello). I pezzi dello stesso tipo che si toccano (o restano a meno di 80 cm)
  vengono uniti in un pezzo solo (`joinPolylines`), raccordando le altezze diverse. Anche i guardrail
  delle superstrade sono scostati lungo la direzione a mitra dei bordi, come la carreggiata: nelle
  curve i tratti di due segmenti vicini finiscono nello stesso punto.
- **Menu iniziale più snello** (dicembre 2026): i crediti (dati OSM, DBGT, modelli delle auto) sono
  solo nella pagina di caricamento, in fondo, e restano lì mentre il mondo si carica. Il menu tiene in
  vista solo l'essenziale: il veicolo, diviso in schede (🚗 Auto, 🏍 Moto, ✈ Aerei) con schede compatte
  e una riga di dati del mezzo scelto, poi partenza, ora del giorno e i pulsanti *Gioca* / *Carica*.
  Il resto è in sottomenu richiudibili con un riassunto accanto al titolo: **💾 Partite salvate**
  (ultima partita: soldi e data), **⚙ Impostazioni** (meteo, polizia, traffico, qualità, distanza
  visiva) e **🎮 Comandi** (tasti, tocco e configurazione di gamepad e volante). Sul telefono i veicoli
  scorrono in orizzontale in una sola riga.
- **Piazze storiche: gallerie, portici, monumenti, metro** (novembre 2026), dai dati e quindi
  ovunque ci siano:
  - **portici e sottopassaggi** dal DBGT (`UN_VOL_POR` 03 soffitto di portico, 05 loggia, 04
    sottopassaggio): il volume parte dalla quota reale del soffitto (o, se manca, da circa un terzo
    dell'altezza), sotto c'è il soffitto e, per portici e logge, una fila di pilastri con capitello
    lungo il perimetro. Si passa a piedi e in auto sotto gli archi (es. i portici settentrionali e
    meridionali di Piazza del Duomo, Piazza Mercanti);
  - **gallerie coperte in vetro** da OSM (`building=roof` con `roof:material=glass` e i percorsi
    pedonali coperti al suo interno): volta a botte in vetro e costole di ferro lungo ogni braccio,
    larga quanto il passaggio e impostata alla gronda dei palazzi vicini, e cupola dove i bracci si
    incrociano (Galleria Vittorio Emanuele II);
  - **monumenti e statue** da OSM (`historic=monument|memorial`, `tourism=artwork`, `memorial=statue`
    …): basamento in pietra e figura in bronzo o marmo (statua equestre, statua in piedi, busto,
    stele, colonna, obelisco, scultura) con altezza, quota del basamento e colore dei tag quando ci
    sono; sono rivolti verso la strada più vicina e hanno la collisione;
  - **ingressi della metropolitana** (`railway=subway_entrance`): vano scala con parapetti e palina
    con il cubo rosso della M.
- **Portici e vetrine su tutta la mappa** (novembre 2026):
  - controllo dei 30.000 volumi sollevati del DBGT (portici, sottopassaggi, sporti): quelli che non
    toccano nessun edificio a terra per almeno il 30% del perimetro (circa 1.500, prima sospesi nel
    vuoto) ora hanno i pilastri;
  - i portici hanno i pilastri solo sui lati aperti (non più contro le vetrine dell'edificio
    dietro) e archi a tutto sesto tra un pilastro e l'altro;
  - **vetrine al piano terra**: negli edifici che contengono un negozio o un locale OSM (o ne hanno
    uno entro 6 m: `shop=*`, bar, ristoranti, farmacie, banche…), negli edifici dietro un portico e
    negli edifici commerciali piccoli (`building=retail/commercial/kiosk`). Quattro tipi: negozio,
    bar e ristorante, farmacia (croce verde accesa), banca e servizi; insegna, vetrina con la merce,
    porta ogni quattro campate. Di notte le vetrine e le insegne sono illuminate;
  - **tende da sole** sulle vetrine che danno sulla strada (non sui muri in comune né sotto i
    portici), di colori diversi da negozio a negozio;
  - nel gioco ogni lato di un edificio è classificato (su strada, muro in comune, sotto un portico)
    guardando gli edifici vicini della tessera; nei dati il bit 32 di `flags` segna le vetrine e i
    bit 64-128 il tipo.
  Numeri dell'ultima elaborazione: 33.281 negozi e locali OSM, vetrine in 21.487 edifici con negozi,
  9.200 dietro i portici e 12.791 edifici commerciali.
- **Tutto esplorabile, strade senza blocchi** (novembre 2026):
  - tutti i cancelli e le sbarre restano aperti (il navigatore evita comunque i passaggi privati);
  - controllo automatico di tutte le autostrade, superstrade, statali e provinciali, dei ponti e
    delle gallerie (1.234 tessere, corsie campionate ogni 4 m con le regole del veicolo): da 5.387
    punti con ostacoli o salti a 7 ostacoli residui al centro della corsia (i caselli della barriera
    autostradale e pochi casi di dati) e gradini sotto i 60 cm. Correzioni:
    - gli ostacoli hanno quota di base e di sommità: la superstrada che passa sotto una rotatoria
      sopraelevata o sotto un muro sul ciglio della trincea non urta, e nemmeno l'auto che passa
      sopra un muro o una recinzione (rilevati); le isole delle rotatorie stanno alla quota
      dell'anello e mancano se una via attraversa il piazzale;
    - muri e recinzioni si tagliano dove entrano nella carreggiata di qualunque via alla stessa
      quota; alberi e paletti in carreggiata restano senza collisione;
    - edifici attraversati da una via carrozzabile: diventano androni o pensiline (si passa sotto);
      se la via li tocca solo ai bordi o li attraversa in quota, perdono la collisione;
    - la superficie su cui sta l'auto è la sua carreggiata (rampe che si staccano da una via alla
      stessa quota, terreno che sporge ai bordi di trincee e spalle dei cavalcavia);
    - profili stradali con pendenza massima (16%, 25% su servizio e sterrati) attorno a incroci ed
      estremi di ponti e gallerie, e quote degli imbocchi corrette dove la strada di accesso era
      impossibile (330 casi: imbocchi presi dal terreno su versanti ripidi);
  - prova di guida automatica in tutte le 152 gallerie stradali oltre 120 m: 131 percorse da un
    capo all'altro, comprese tutte quelle delle strade principali (Monte Barro, San Martino,
    Valsassina, Pusiano, Somana, Scoglio, Melgone, Tangenziale Nord…); gli altri casi sono rampe
    di autorimesse e vie di servizio dove il pilota automatico della prova parte fuori strada.
- **Tipologie edilizie** (novembre 2026): i pacchetti DBGT usati non contengono il livello degli
  edifici con l'uso (EDIFC: la pipeline trova 0 "corpi edificati"; se un pacchetto lo contiene,
  il riduttore lo tiene già). La tipologia si ricava da altezza vera DBGT, piani, superficie e
  muri in comune con gli edifici vicini: **villetta** (isolata, fino a 3 piani: persiane in legno,
  davanzali in pietra, balconcino in ferro, garage e portoncino con pensilina, zoccolo in pietra),
  **palazzina** (3-5 piani: finestre con tapparella, logge con parapetto, androne vetrato, box),
  **condominio** (6 piani e oltre, balconi), **case in linea e centri storici** (muri in comune:
  persiane e portoni), oltre a capannoni, chiese, torri e grattacieli. Di notte le finestre si
  accendono in tutte le tipologie.
- **Correzioni (novembre 2026)**:
  - *quadrati neri a schermo* (di notte, all'imbrunire, in galleria): alcuni vertici avevano la
    normale nulla (triangoli degeneri o facce opposte che si annullano); nello shader diventava NaN,
    e il bloom notturno sfocava quel pixel in un quadrato nero grande come mezzo schermo. Ora le
    normali nulle sono sostituite alla costruzione (`fixNormals` in `src/geo.js`, agganciato a ogni
    `computeVertexNormals`, modelli importati compresi) e un passaggio di pulizia prima del bloom
    scarta comunque i pixel NaN o infiniti;
  - *gallerie non percorribili*: le collisioni sono in pianta, e alberi, recinzioni e case sul monte
    sopra la galleria fermavano l'auto in galleria. Ora in galleria (o sotto terra) gli ostacoli in
    superficie non contano, e gli ostacoli con la sommità sotto l'auto (isole delle rotatorie,
    muretti, alberi bassi sotto un viadotto) non la fermano. Nelle gallerie poco profonde (Monza) la
    superficie scelta è la carreggiata più vicina alla quota dell'auto, non la via sopra la volta.
    Verifica: Galleria Monte Barro (3,3 km) e Galleria Monza (1,9 km) percorse da un capo all'altro.
- **Palazzi**: numero intero di piani per edificio (finestre allineate in alto e in basso), piano
  terra distinto (portoni, garage, ingressi vetrati), stili condominio con balconi e palazzina
  moderna oltre a casa con persiane e capannone, base dei muri più scura, file di coppi sui tetti a
  falde (da vicino).
- **Strade**: tinta dell'asfalto leggermente diversa da via a via, banchina di ghiaia che sfuma
  nell'erba sulle strade extraurbane senza marciapiede.
- **Cartelli dedotti** (dove OSM non li mappa): strada senza uscita all'imbocco dei vicoli ciechi,
  parcheggio dove una corsia di parcheggio si stacca dalla strada, curva pericolosa (svolta oltre
  ~32° in 45 m, fuori dai centri abitati), discesa ripida oltre il 9% (dalle quote reali),
  attenzione bambini davanti alle scuole.
- **Recinzioni dedotte**: lungo il perimetro delle aree che nella realtà sono quasi sempre recintate
  (scuole, cimiteri, campi sportivi, stadi, cabine elettriche, depuratori, parchi giochi, aree
  cani), con il varco dove passano strade e vialetti, senza attraversare edifici e senza
  raddoppiare muri e recinzioni già mappati (5.600 tratti da 3.200 aree).
- **Schermo sgombro**: la barra dei comandi compare per pochi secondi (all'avvio, cambiando
  veicolo, uscendo dalla pausa) e poi sparisce; le etichette dei luoghi mostrano solo le 7 più
  vicine, senza sovrapposizioni.
- **Prestazioni** (novembre 2026): curve delle strade con freccia di 12 cm (non 4), passo adattivo
  di asfalto e marciapiedi (10 m dove il terreno è regolare), segnaletica continua non spezzata,
  recinzioni senza facce nascoste e senza ombre, edifici dettagliati solo entro 1,5–2,2 km (oltre
  ci sono i volumi semplici), piano lontano della telecamera legato alla foschia. Strade ed edifici
  di una tessera si costruiscono a passi su più fotogrammi (niente scatti da 100 ms). **Qualità
  automatica**: sotto ~24 fps il gioco spegne prima le ombre e poi riduce la risoluzione di disegno
  (non sotto il 75%, per non sfocare l'immagine); risale sopra ~50 fps. Di notte, con il bagliore
  delle luci, l'immagine è disegnata con antialiasing a 4 campioni. Si disattiva con `index.html?auto=0`.
- **Laghi, fiumi e corsi d'acqua** (novembre 2026): il terreno è scavato sotto ogni specchio d'acqua,
  così la riva coincide con il bordo dell'acqua, e una fascia di sponda ne segna il confine (prima il
  blu della mappa dei colori sbordava sul terreno). I laghi hanno un livello unico; fiumi e canali
  disegnati come area (Adda, Lambro, Navigli) scendono con le rive: ogni vertice prende la quota più
  bassa delle sponde entro 45 m. I corsi d'acqua disegnati come linea (Seveso, Molgora, rogge, canali)
  sono nastri d'acqua veri con un profilo che non risale mai verso valle; da 4 m di larghezza in su
  hanno il letto scavato, i ruscelli seguono il terreno; lungo le sponde l'erba è più verde e ci sono
  più alberi. Anche gli stagni dai 150 m² hanno l'acqua (accorpati per blocchi da 4 km: una mesh per
  blocco). Pontili in legno su pali dove OSM li mappa (`man_made=pier`).
- **Aspetto**: acqua dei laghi con onde animate e riflesso del cielo, roccia sui pendii oltre ~45°,
  luce riflessa dal suolo sulle facciate in ombra.
- **Guida**: modello a bicicletta con pneumatici a saturazione, cerchio d'attrito,
  trasferimento di carico, curva di coppia, cambio automatico, freno motore, pendenze,
  aderenza ridotta su sterrato/erba, ESC leggero; collisioni con edifici, muri, alberi,
  isole delle rotatorie e veicoli. Visuale esterna e abitacolo con volante e quadro strumenti.
- **Segnaletica italiana dai dati OSM**:
  - orizzontale: margini, mezzeria (continua vicino agli incroci, doppia a 4 corsie),
    corsie, strisce zebrate (`highway=crossing`, non quelle `unmarked`), linee di arresto,
    scritta STOP, triangoli di precedenza, frecce;
  - semafori funzionanti, STOP e dare precedenza nel verso indicato dal tag `direction`;
  - rotatorie: dare precedenza + segnale di rotatoria a ogni ingresso;
  - senso unico all'ingresso e senso vietato all'uscita delle vie `oneway`;
  - attraversamento pedonale, dosso, passaggio a livello con sbarre, autovelox;
  - limiti di velocità dove `maxspeed` cambia;
  - **targhe con il nome della via** a ogni incrocio;
  - inizio/fine centro abitato: dai nodi `traffic_sign=city_limit` e ai confini comunali reali;
  - tabelle di direzione agli svincoli dal tag `destination`; identificazione strada (SP/SS) da `ref`;
  - frecce di direzione alle uscite delle rotatorie: indicano il primo comune o la prima
    località che si raggiunge davvero seguendo quella strada (calcolato sulla rete);
  - fermate bus con pensilina e nome, distributori, lampioni (`lit=yes`, `highway=street_lamp`).
- **Ambiente**: edifici con intonaci lombardi, persiane, tetti in coppi con gronda
  (a capanna, a padiglione, a falde su piante irregolari), comignoli, capannoni; alberi
  da OSM e dai boschi reali (latifoglie, conifere, filari); cielo con nuvole, ciclo
  giorno/notte con sole calcolato per la latitudine della Brianza, stelle, finestre
  illuminate, aloni di luce dei lampioni, fari.
- **Traffico AI** sulla rete reale: rispetta sensi unici, limiti, semafori e distanze (IDM).
- **Interfaccia**: minimappa stile navigatore orientata con la marcia, tachimetro e
  contagiri, nome della via e del comune/frazione, coordinate GPS e quota, limite
  di velocità (reale o indicativo), indicazioni di svolta e rotatorie con distanza ed ETA.
- **Prestazioni**: tessere di 1 km caricate/scaricate in streaming attorno all'auto,
  geometrie unite per materiale, atlanti di texture per i cartelli, alberi e lampioni
  instanziati, tre livelli di qualità.
- **Caricamento a blocchi** (novembre 2026): anche terreno, colori del suolo e strade arrivano a
  tessere, solo attorno al giocatore. All'avvio si caricano soltanto l'indice, una panoramica del
  terreno a bassa risoluzione (orizzonte e ripiego dove una tessera non c'è ancora) e la rete del
  navigatore, quindi la dimensione della mappa non pesa più su avvio e memoria. Vedi
  [Struttura dei dati](#struttura-dei-dati).

## Edifici, altimetria e dettagli dal DBGT di Regione Lombardia (facoltativo)

Il **DBGT** (Database Geo-Topografico) della Regione contiene le forme degli edifici rilevate
dalla cartografia comunale e, per ogni porzione di edificio di altezza omogenea ("unità
volumetrica"), l'**altezza misurata**. Se lo fornisci alla pipeline, nei comuni coperti le forme
e le altezze degli edifici vengono dal DBGT invece che da OpenStreetMap; tipologia, nomi e
colori restano quelli di OSM.

1. Registrati gratuitamente sul [Geoportale della Lombardia](https://www.geoportale.regione.lombardia.it/download-dati),
   fai l'accesso, cerca nel catalogo il *Database Geo-Topografico* e scarica il pacchetto di
   ciascun comune che ti interessa.
2. Hai due possibilità:
   - metti gli zip così come sono (anche il pacchetto provinciale da oltre 1 GB) in
     `brianza-driving-sim/dbgt/` (cartella esclusa da git): la pipeline legge l'intestazione dei
     file dentro lo zip ed estrae solo i livelli degli edifici;
   - oppure, **senza installare nulla**, apri con doppio clic `riduci-dbgt.html` (nella cartella
     del gioco), scegli lo zip del DBGT e scarica i file ridotti con edifici, altimetria e dettagli
     dell'ambiente dell'area del gioco, ognuno sotto i 28 MB. Funziona nel browser (Chrome, Edge, Firefox), senza inviare il
     file da nessuna parte; anche il pacchetto provinciale da oltre 1 GB va bene;
     se la pagina viene aperta da sola (senza la cartella `data/` accanto) ritaglia comunque,
     sull'area predefinita del gioco;
   - oppure fai la stessa riduzione da riga di comando, se hai Python:
     `python3 tools/dbgt_solo_edifici.py pacchetto.zip DBGT_MB` (su Windows `py` al posto di
     `python3`). Usa solo la libreria standard di Python, ritaglia sull'area del gioco e scrive
     uno o più file `DBGT_MB_N.dbgt.json.gz` sotto i 28 MB ciascuno. Con i ~110.000 edifici
     dell'area attuale si ottengono pochi MB: si possono conservare, inviare o mettere in `dbgt/`.

   Il pacchetto di Monza e Brianza non comprende i comuni in provincia di Como (Mariano Comense,
   Arosio, Inverigo): lì restano gli edifici OSM, a meno di aggiungere anche il pacchetto di Como.
3. Rigenera i dati: `tools/run_pipeline.sh` (oppure solo `build_data.py`).

I pacchetti del Geoportale sono **GeoPackage** (`dbgt.gpkg`, un database SQLite): gli edifici
sono nella tabella `UN_VOL`, in coordinate RDN2008 / UTM 32N (EPSG 7791). Sono supportati anche
gli shapefile. La pipeline riconosce i livelli dai nomi dei campi (`UN_VOL_AV` per le unità volumetriche,
`CR_EDF_*` / `EDIFC_USO` per i corpi edificati), legge il sistema di riferimento dal `.prj` e
stampa un riepilogo: comuni coperti, edifici OSM sostituiti, volumi aggiunti. Un
comune viene sostituito solo se la maggior parte dei suoi edifici OSM trova un volume DBGT, così
i pacchetti dei comuni vicini non lasciano buchi ai confini. I crediti compaiono nella pagina di caricamento.

I volumi contenuti per oltre l'80% in un volume più alto (porzioni interne) vengono scartati.
Nel repository sono conservati solo i file ridotti `dbgt/*.dbgt.json.gz` (gli zip originali sono
esclusi da git). Comuni già importati: tutta la parte delle **province di Monza e Brianza e di Como**
dentro l'area del gioco (57 comuni, tra cui Giussano, Seregno, Meda, Desio, Lissone, Carate, Besana,
Verano, Briosco, Albiate, Renate, Veduggio, Monza, Mariano Comense, Arosio, Inverigo, Cabiate):
circa 240.000 volumi al posto di 101.000 edifici OSM. Restano con gli edifici OSM i comuni in
provincia di Lecco e quelli coperti solo in parte dall'area del gioco o dal pacchetto (Como, Casatenovo,
Paderno Dugnano).

Quando lo stesso comune compare in più pacchetti (per esempio Cabiate nel pacchetto comunale e in
quello provinciale di Como, di aggiornamento diverso) si usa un solo pacchetto per comune, quello con
più volumi in quel comune, per evitare edifici doppi.

Controlli di qualità applicati ai dati: le porzioni di tipo 08 senza altezza (piccole e quasi mai
corrispondenti a edifici reali) vengono scartate; le altezze non plausibili per l'impronta (per
esempio 212 m su 13 m²) vengono considerate mancanti e stimate dalla tipologia.

### Dettagli dell'ambiente dal DBGT

Oltre a edifici e altimetria, riduttore e pipeline tengono i livelli che descrivono l'ambiente
attorno agli edifici (codici del Catalogo dei dati territoriali, D.M. 10/11/2011):

| Classe DBGT | Nel gioco |
|---|---|
| `ALBERO` alberi isolati | alberi (gli alberi OSM entro 3 m vengono tolti; quelli messi a caso in giardini e parchi si riducono) |
| `FIL_AL` filari | filari di alberi; le siepi diventano siepi |
| `EL_DIV` elementi divisori | cancellate su muretto, reti, staccionate, siepi, muri di cinta; tagliati dove passa una strada; tolgono le recinzioni OSM doppie e quelle dedotte |
| `MU_SOS` muri di sostegno | muri lungo la linea mediana del poligono |
| `AC_VEI`, `AC_PED`, `AC_CIC` | asfalto, pavimentazione pedonale, ciclabili nella mappa dei colori del terreno |
| `AATT` aree attrezzate | cortili, corti, aie, vialetti (pavimentati: l'auto tiene come su strada) |
| `AR_VRD` aree verdi | giardini, prati, aiuole, siepi |
| `ATTR_SP` attrezzature sportive | piscine, campi da calcio, tennis in terra rossa, piste |
| `MAN_TR` manufatti di trasporto | isole di traffico e spartitraffico |
| `MN_IND` manufatti industriali | cabine elettriche, silos e serbatoi (altezza dal diametro), ciminiere, serre; vasche e pannelli solari come superfici |
| `PALO` pali | lampioni (illuminazione pubblica) e pali delle linee elettriche e telefoniche |

Box, tettoie e baracche (`EDI_MIN`) sono già tra le unità volumetriche. Esempio, Cabiate (3,2 km²):
8.370 alberi, 5.923 recinzioni e muri, 2.552 cortili, 3.393 aree verdi; il file compatto passa da
0,35 a 0,65 MB.
Con Monza e Brianza, Como e Lecco complete (189 comuni): 908.000 alberi, 781.000 recinzioni e
muri, 48.500 muri di sostegno, oltre 300.000 cortili e 330.000 aree verdi; prima di Lecco: 607.000
alberi, 635.000 recinzioni e muri, 12.000 manufatti, 52.000 lampioni e 14.000 pali di linea.
Solo la provincia di Monza e Brianza (parte nella mappa): 440.000 alberi, 385.000 recinzioni e muri,
180.000 cortili, 158.000 aree verdi, 68.000 carreggiate, 30.000 aree pedonali, 6.900 manufatti,
35.000 pali; i file compatti passano da 14 a 49 MB (tre parti). Per non appesantire la grafica gli
alberi oltre ~650 m hanno una chioma semplificata e muri e recinzioni oltre ~1,1 km non si
disegnano.

La pipeline tiene i dati in forma compatta: legge i file DBGT un record alla volta, conserva quote e
dettagli in tabelle di numeri invece che come oggetti singoli, disegna la mappa dei colori
direttamente con la tavolozza fissa della copertura del suolo (un byte per pixel) e calcola
l'ingombro degli ostacoli solo dove serve; la correzione dell'altimetria (20 milioni di quote, quasi
tutte dalle curve di livello) lavora a blocchi. Con Monza e Brianza, Como e Lecco complete il
picco di memoria è ~9,1 GB (7,7 GB senza Lecco; prima oltre 11 GB solo con Monza e Brianza), con risultati identici byte per
byte; i passaggi pesanti stampano `[memoria]` con il picco raggiunto.

### Altimetria dal DBGT

Il DBGT contiene anche l'altimetria rilevata: punti quotati (`PT_QUO`), curve di livello
(`CV_LIV`), assi stradali con la quota (`EL_STR`) e la quota del piede di ogni edificio (la Z delle
unità volumetriche). La pagina `riduci-dbgt.html` e `tools/dbgt_solo_edifici.py` li conservano
insieme agli edifici (i punti quotati in gronda, `PT_QUO_SED = 0302`, vengono scartati perché non
sono il terreno). Se ci sono, la pipeline:

1. porta la griglia del terreno da 20 a 10 m e la corregge sui punti misurati (convoluzione
   normalizzata: prima su ~40 m, poi ripetuta su ~14 m); lontano dai dati resta il modello satellitare;
2. dà ai nodi delle strade OSM a raso la quota dell'asse DBGT più vicino e parallelo e porta il
   terreno sotto la strada a quella quota (trincee, rilevati, rampe); ponti e gallerie sono esclusi;
3. verifica il risultato sul 5% dei punti quotati tenuti da parte e stampa l'errore prima e dopo.

**Area della mappa** (novembre 2026): i 15 comuni principali più un rettangolo da Milano a Bellagio
(lat 45,44–45,99, lon 9,06–9,415, circa 1.700 km² in 1.707 tessere da 1 km): a sud Milano fino alla
Darsena e all'inizio dei Navigli, con tutto il centro e il nord (Porta Ticinese, Duomo, Porta Nuova,
Città Studi, Bicocca), Sesto, Cinisello, Rho e Monza; poi la Brianza, i laghi brianzoli, il lago di
Como con il ramo di Como e quello di Lecco fino a Bellagio, il triangolo lariano, i Corni di Canzo,
il San Martino e la Grigna sul bordo. Edifici e altimetria DBGT in 226 comuni (province di Monza e
Brianza, Como, Lecco e Milano per la parte nella mappa), anche a Milano e Monza: 955.000 volumi,
1,55 milioni di alberi, 1,25 milioni di recinzioni e muri. La pipeline con tutti i pacchetti
arriva a un picco di ~11,3 GB. Sulle pareti di
roccia la griglia da 10 m non segue i salti verticali: le curve di livello lì si discostano anche
di decine di metri e vengono scartate dalla correzione. La mappa dei colori del terreno è a 4 m
per pixel (6.890 × 11.188 in tutto), consegnata al gioco a tessere da 1 km. Le curve di livello vengono semplificate (1,5 m in pianta) dal
riduttore Python.

L'altimetria è importata per le **province di Monza e Brianza e di Como** (e Cabiate dal pacchetto
comunale; della provincia di Milano nella mappa cade solo la parte nord di Paderno Dugnano, importata): circa 2,9 milioni di punti a terra (punti quotati e vertici delle curve di livello),
250.000 piedi di edifici e 770.000 campioni lungo gli assi stradali; 111.000 nodi stradali hanno la
quota reale. Sui punti di verifica (146.000, dentro la mappa) l'errore medio del terreno passa da
3,9 m a 0,6 m (95% dei punti: da 12,8 a 2,2 m). Le correzioni più grandi sono nelle valli (Lambro
tra Triuggio e Albiate: fino a 38 m), che il modello satellitare riempiva. Le curve di livello
concordano con i punti quotati (scarto mediano 2 cm).

Dati scartati come errori: quote sotto i 50 m s.l.m. (nel pacchetto di Como ~2.700 punti quotati
con valori di 2–4 m, quote relative e non sul livello del mare), quote che si discostano più di
15 m da quelle vicine (~2.900 su 3,8 milioni) e nodi stradali a più di 12 m dal terreno corretto.
Manca ancora la provincia di Lecco.

I pacchetti provinciali ridotti senza ritaglio (tutta la provincia) si possono ritagliare
sull'area del gioco ripassandoli in `tools/dbgt_solo_edifici.py`, che legge anche i file compatti:
`python3 tools/dbgt_solo_edifici.py cartella_con_le_parti DBGT_PROV_COMO`.

**Licenza:** i DBGT usati dal gioco (province di Milano, Monza e Brianza, Como e Lecco, comune di Cabiate)
sono pubblicati dal Geoportale della Lombardia con licenza **CC BY 4.0** (verificata nelle schede metadati,
dicembre 2026). La licenza chiede di citare la fonte, indicare la licenza e dire se i dati sono stati
modificati: la pagina di caricamento del gioco e la sezione "Licenze dei dati" lo fanno. Per un DBGT nuovo controlla la sua
scheda metadati: altri prodotti del Geoportale hanno licenze diverse (IODL 2.0, CC BY-NC-ND...).

## Ampliare la mappa (fase 4)

Aggiungi i comuni a `tools/config.json` (nome come in OSM) e rigenera i dati:

```bash
pip install -r requirements.txt
tools/run_pipeline.sh          # scarica l'estratto Lombardia, ritaglia, genera data/
```

La pipeline: `extract_bbox.py` (confini comunali → ritaglio), `build_elevation.py`
(altimetria), `build_data.py` (strade, edifici a tessere, copertura del suolo, POI, nella cartella
di stadio `.work/stage`), `bake.mjs` (taglio a tessere per il gioco, vedi sotto).
Per altre regioni cambia `source_pbf_url` con un altro estratto OSM. Con i pacchetti DBGT completi di
Monza e Brianza, Como e Lecco servono circa 9–10 GB di memoria.

## Struttura dei dati

Il gioco carica solo quello che serve attorno al giocatore; nessun file cresce con l'area tranne
l'indice e la rete del navigatore, entrambi piccoli.

| File | Contenuto | Quando si carica |
|---|---|---|
| `data/meta.js` | proiezione, comuni, località, punti di interesse, laghi, fiumi, elenco dei blocchi | all'avvio |
| `data/overview.js` | quote ogni 40 m e colori del suolo ogni 32 m (orizzonte, ripiego) | all'avvio |
| `data/net.js` | strade carrabili semplificate (navigatore, mappa completa, ricerca vie) | all'avvio |
| `data/ground/g_i_j.js` | per tessera da 1 km: quote ogni 10 m (già spianate sotto le strade), colori del suolo ogni 4 m, strade che la toccano con curve, larghezze, limiti e profilo di quota già calcolati, ferrovie, rotatorie | anello attorno al giocatore (raggio di vista + 1 tessera) |
| `data/tiles/t_i_j.js` | edifici, alberi, arredo, cancelli, recinzioni | tessere entro il raggio di vista |
| `data/far/f_I_J.js` | edifici semplificati per la vista da lontano, blocchi 4×4 km | entro 3–7 km |

Le strade di una tessera includono intere tutte le vie che la toccano: costruendo una tessera
quando le otto vicine sono caricate, ogni incrocio, marciapiede e cartello trova tutte le sue vie.
Una via condivisa tra tessere si aggiunge una volta sola (id globale); le vie restano in memoria
anche lasciando la zona (pochi MB per centinaia di km di strade), mentre quote, colori e mesh
vengono liberati. Il terreno lontano (orizzonte, fino a 11 km) si costruisce a pezzi da 2 km
dalla panoramica, sempre un po' sotto quello vicino.

Misure (CPU rallentata 4×): con la mappa da 1.240 km² l'avvio fino al menu è sceso da 10,0 s a
3,9 s e la memoria JavaScript da ~450 MB a 167 MB al menu. Con la mappa fino a Milano (1.700 km²,
il doppio delle strade: 154.000 vie) l'avvio è di 3,8 s e la memoria al menu di 212 MB: la rete del
navigatore si costruisce senza tabelle di id e il grafo del percorso in due passate su array compatti.

`tools/bake.mjs` usa `src/roadprep.js` (curve morbide, rotatorie, profili di quota, spianamento:
lo stesso codice che prima girava nel browser all'avvio) e scrive i file sopra. Per mappe molto
più grandi (tutta la Lombardia) il collo di bottiglia diventa la pipeline Python, che tiene ancora
tutta l'area in memoria; il gioco invece non cambia.

## Mondo vivo: vento, uccelli, foglie, telecamera dinamica

Per togliere l'effetto "statico" (`src/life.js`, `src/vegetation.js`, `src/main.js`, `src/post.js`):
- **Alberi al vento**: tutte le chiome (quelle semplici lontane e i modelli veri vicini) ondeggiano nella
  direzione del vento, con raffiche che attraversano il paesaggio e un fremito veloce delle foglie.
  - Anche le ombre si muovono.
  - Brezza con il sereno, vento forte con nuvole e pioggia; la direzione gira piano.
- **Uccelli**: stormi che volano sopra la città, virano, battono le ali e ogni tanto planano.
  - Di più al mattino e verso sera, nessuno di notte o con la pioggia forte.
- Pulviscolo e foglie che cadevano sono stati tolti: sembravano coriandoli.
- **Fumo più leggero**: le gomme fumano solo in derapata vera, sgommata o frenata al limite (circa un
  terzo di prima, più trasparente). Il motore fuma solo con il muso schiacciato oltre 22 cm, e poco.
- **Telecamera viva**:
  - l'inquadratura si allarga con la velocità (fino a +13° a 210 km/h), di più scattando a piedi;
  - accelerando la telecamera resta un po' indietro, frenando si avvicina;
  - in curva si inclina appena;
  - ad alta velocità un leggero tremolio e una **sfocatura di movimento** ai bordi dell'immagine
    (oltre 90 km/h).
- **Carrozzerie elastiche** (stili cartoon e Animazione 3D):
  - beccheggio e rollio accentuati;
  - l'auto si schiaccia atterrando, sui dossi presi forte e negli urti, e rimbalza come in un cartone
    animato;
  - si allunga appena accelerando.

## Guardrail sfondabili e rampe raccordate

- **Guardrail sfondabili**: presi a più di 35 km/h e non di striscio (almeno ~9 km/h verso il
  guardrail), cedono.
  - Le collisioni del tratto colpito e dei vicini (circa 4,5 m) spariscono.
  - La lama si piega verso l'esterno e si abbassa, di più dove è stata colpita.
  - Volano pezzi di metallo e si sente la botta; l'auto perde molta meno velocità che contro un muro
    e si ammacca.
  - Sotto i 35 km/h il guardrail tiene. Vale sia per quelli lungo le superstrade sia per quelli
    mappati in OpenStreetMap, e anche per i relitti che ci finiscono contro.
- **Guardrail mappati rifatti**: lama ondulata da 50 a 85 cm e paletti ogni 2 m, alla quota della
  carreggiata accanto. Prima seguivano il terreno: sulle rampe in rilevato o in trincea diventavano
  lastre grigie alte o sparivano a pezzi.
- **Rampe raccordate alla superstrada** (`RoadPrep.alignParallel`, nella preparazione dei dati): dove
  una rampa corre affiancata alla carreggiata principale, le quote si raccordano.
  - Il peso va da pieno (bordi a contatto) a niente (6 m tra i bordi), così la rampa si stacca piano.
  - Prima ognuna seguiva il suo terreno lisciato: all'ingresso della SS36 a Verano la superstrada stava
    1,5 m sopra la rampa, con un gradino grigio lungo l'immissione e i guardrail sospesi sopra la rampa.
    Ora la differenza è di circa 40 cm.
  - Raccordate 794 rampe in tutta la mappa; rigenerate 192 tessere di terreno su 1.736.

## Camaro con il tetto, tachimetro in volo (dicembre 2026)

- **Camaro**: tetto e cofano del modello hanno le facce girate verso l'interno. Con la vernice disegnata da
  un solo lato sparivano, e si vedevano abitacolo e motore. Ora la vernice delle auto guidate e di quelle
  ferme è disegnata da entrambi i lati (quella del traffico lo era già). I vetri della Camaro, che ha il
  tetto "T-top" di vetro, sono quasi pieni: da sopra sembrava aperta (`GLASS_OPACITY` in `src/realcars.js`).
- **Tachimetro**: in volo le scritte (manetta, salita, "IN VOLO") si accavallavano. Ora il riquadro si
  allarga quando serve.

## Treni, griglia delle gare, auto lasciate in pendenza, polizia dopo l'arresto, ruote (dicembre 2026)

- **Treni** (nuovo modulo `src/trains.js`):
  - **Dove e quando**: ogni 25-55 secondi si tira a sorte (una volta su due) se far passare un treno sui
    binari entro 450 m da te. Così non ce ne sono sempre. Si usano solo i binari già caricati attorno a te,
    quelli disegnati da `buildRails` in `src/roads.js`, e mai mentre voli.
  - **Il treno**: un regionale cartoon di 3-5 carrozze da 22 m, con livrea generica (bianco, verde e
    blu, porte gialle), cabine alle due estremità, fari e pantografi. Va a 65-110 km/h.
  - **Percorso**: il treno parte fuori vista, circa 650 m prima lungo il binario, e il percorso si allunga
    man mano che si caricano le tessere davanti. Agli scambi prende la linea più dritta. Dove i binari
    finiscono frena e si ferma. Sparisce quando è lontano.
  - **Solido**: le carrozze sono ostacoli mobili con massa infinita (`traffic.trains`, usato da
    `resolveCircle`). Auto, volanti, avversari delle gare e giocatore a piedi non le attraversano.
  - **Urti**:
    - un treno che prende un'auto guidata la spinge e la danneggia, con l'urto a due corpi già usato tra
      le auto;
    - le auto del traffico prese in pieno diventano relitti spinti via;
    - chi è a piedi e viene investito muore, con il ricovero come quando si muore in una sparatoria.
- **Gare: griglia e partenza**:
  - **Retromarcia in griglia**: gli avversari in griglia tenevano il freno a fondo, e da fermi il freno
    inserisce la retromarcia. Ora c'è un comando "fermo" (`park` in `src/vehicle.js`) che frena senza mai
    cambiare marcia e tiene l'auto immobile anche in salita.
  - **Corsie**: le due auto della prima fila puntavano ciascuna alla corsia dell'altra e si incrociavano
    al via. Ora ognuno tiene la corsia in cui parte.
  - **Partenza**: la seconda fila parte 0,7 secondi dopo la prima.
  - **Distanza di sicurezza**: chi ha un concorrente più lento poco davanti, nella stessa traiettoria,
    resta dietro alla sua velocità.
  - **Traffico**: dalla partenza fino a 8 secondi dopo il via, nessun'auto del traffico entro 75 m dalla
    linea (`traffic.keepOut`).
- **Freno a mano quando scendi**: l'auto lasciata scivolava avanti o indietro, perché lo stesso freno da
  fermi inseriva la retromarcia e poi la faceva partire. Ora resta ferma con il freno di stazionamento.
- **Polizia dopo arresto o ricovero**:
  - Con `reset()` in `src/police.js` si azzerano le stelle, il "Ti cercano" e l'ultimo avvistamento.
  - Le volanti tornano di pattuglia, con sirena e lampeggiante spenti. La sirena restava accesa perché, a
    piedi e senza stelle, l'aggiornamento della polizia usciva prima di spegnerla.
  - Per qualche secondo dopo il fermo non si viene segnalati, così l'auto ancora in movimento non
    rialza subito il livello.
- **Ruote del SUV Patrol e del 4x4**: nei modelli completi il perno della ruota non stava al centro del
  cerchio, quindi girando la ruota usciva dal passaruota. Ora il perno viene riportato al centro del
  cerchio (`centerWheel` in `src/realcars.js`).

## Gioco con gli amici (dicembre 2026)

Giro libero insieme, gratis, senza server e senza account. Nuovo modulo `src/multi.js`.

- **Come si gioca**:
  - in partita premi **O**, oppure apri la pausa e scegli **👥 Gioca con gli amici**;
  - scrivi il tuo nome e premi **Crea una stanza**: compare un codice di 6 caratteri e il link da mandare
    (per esempio `…/Pasticcerie/?stanza=K7MQ2A`);
  - chi apre il link vede l'invito nel menu, sceglie il veicolo e preme **▶ Nuova partita** (o carica la
    sua): entra da solo nella stanza. Si può anche scrivere il codice a mano nel pannello;
  - massimo 8 giocatori.
- **Cosa vedi degli amici**:
  - il loro veicolo (stesso modello e colore: auto, moto, aereo o caccia) e il personaggio quando vanno a
    piedi, con il nome sopra;
  - un punto colorato sulla minimappa e, nel pannello, la distanza e il pulsante **📍 Raggiungi**, che ti
    porta dietro di loro sulla strada più vicina;
  - la chat (pannello, campo in basso): i messaggi compaiono sopra la minimappa per qualche secondo.
- **Passaggi in auto**:
  - a piedi, vicino all'auto di un amico, compare "🚗 F per salire sull'auto di …": con **F** (o il tasto
    per scendere del gamepad e dello schermo touch) si chiede un posto;
  - decide il guidatore: l'auto e' sua e i posti li conta lui (guidatore compreso):
    - **4 posti** nelle auto grandi: berline, SUV, monovolume, pick-up, furgone, autobus;
    - **2 posti** nelle piccole e sportive: utilitaria, citycar, coupe, supercar, roadster, cabriolet;
    - **nessun passeggero** su moto e aerei;
  - a bordo la telecamera insegue l'auto dell'amico, il contachilometri segna la sua velocita' e in alto
    compare "🚗 con …";
  - tutti vedono chi e' a bordo: i nomi dei passeggeri sono impilati sopra l'auto (i vetri delle auto
    cartoon non sono trasparenti);
  - la propria auto resta parcheggiata dov'era;
  - si scende con **F** quando l'auto e' quasi ferma (sotto ~10 km/h), accanto al proprio posto:
    davanti a destra, dietro a sinistra o dietro a destra;
  - si scende da soli anche se il guidatore cambia veicolo o esce dalla stanza;
  - "📍 Raggiungi" fa scendere prima di partire;
  - il traffico nasce attorno al passeggero, non attorno alla sua auto parcheggiata;
  - salendo da un amico la polizia ti perde di vista (stelle azzerate): a bordo non si puo' essere
    arrestati ne' investiti dal treno come se si fosse a piedi.
- **Spari tra amici** (sempre attivi):
  - con l'arma in mano si colpiscono gli amici a piedi e le auto con qualcuno a bordo;
  - decide chi spara: sul suo schermo vede il colpo andare a segno e manda il danno all'amico, che lo
    applica alla propria salute (barra rossa, schermo che arrossa), come per i colpi della polizia;
  - danno:
    - a piedi: meta' del danno dell'arma (alla testa 0,8);
    - in auto: un quinto, per guidatore e passeggeri;
    - l'auto parcheggiata vuota prende solo i colpi;
  - chi finisce la salute riparte dall'ospedale piu' vicino, come con la polizia, ma senza perdere soldi e
    senza toccare le stelle; per 5 secondi dopo non puo' essere colpito;
  - compensazione del ritardo: chi spara vede l'amico com'era un attimo fa (interpolazione più rete)
    e il colpo vale su quella vista, come negli sparatutto online. Chi viene colpito però controlla
    (idea dei server di Valve, "Lag Compensation", riscritta):
    - niente colpi su una vista più vecchia di 0,6 s (non si viene colpiti molto dopo essere spariti
      dietro un angolo);
    - niente colpi su un punto dove nell'ultimo secondo e mezzo non si è mai stati (l'altro, senza
      pacchetti, aveva proseguito il movimento a indovinare);
  - in chat compare "💥 Marco ha steso Luca"; nel pannello (O) ci sono i conti di chi ha steso chi;
  - senza un server centrale, chi modifica il codice del gioco potrebbe barare: e' un gioco tra amici.
- **Cosa resta di ciascuno**: traffico, pedoni, polizia, missioni, soldi, ora e meteo.
- **Urti**: le auto degli amici sono ostacoli in movimento per la fisica (`traffic.friends`, usato da
  `resolveCircle`). Ognuno calcola l'urto per la propria auto, quindi si rimbalza tutti e due senza
  messaggi in più.
- **Come funziona**:
  - collegamento WebRTC diretto tra i browser;
  - per trovarsi la prima volta si usano relay Nostr pubblici, tramite la libreria
    [Trystero](https://github.com/dmotz/trystero) di Dan Motzenbecker (MIT, dipendenza npm `trystero@0.27.0`);
  - il codice della stanza fa anche da password: i messaggi di aggancio sono cifrati e senza codice non si
    entra;
  - 15 volte al secondo ognuno manda posizione, assetto e velocità del veicolo e del personaggio; gli altri li
    mostrano con 120 ms di ritardo, interpolati tra due pacchetti, così il movimento resta fluido;
  - il profilo (nome, veicolo, colore) si manda quando cambia e comunque ogni 5 secondi.
- **Limiti**:
  - serve la pagina https (GitHub Pages);
  - da alcune reti (certi operatori mobili, reti aziendali) il collegamento diretto può non riuscire, perché
    non c'è un server di inoltro (TURN);
  - come in ogni collegamento diretto, gli amici nella stanza vedono il tuo indirizzo IP.
- **Prove**: con `?rete=locale` due schede dello stesso browser si parlano senza rete (BroadcastChannel).
  Due giocatori in prova automatica, in locale e via relay veri:
  - si vedono, la chat arriva e il punto compare sulla minimappa;
  - l'auto dell'amico è un ostacolo;
  - "Raggiungi" porta da 425 a 13 m dall'amico.

## Controllo dei volumi: niente più oggetti dentro muri ed edifici (dicembre 2026)

Uno script di prova (Playwright) carica 8 zone (Giussano, Milano, Monza, Seregno, Como, Lecco, Bellagio,
Meda) e controlla tutto ciò che il gioco piazza da solo contro gli ostacoli solidi (edifici, muri,
recinzioni, alberi, parapetti). Sono quasi 5.000 oggetti: auto parcheggiate, traffico, pedoni, armi a terra,
animali, ragazze, volanti, griglie delle gare, treni e posti di ripartenza dopo arresto o ricovero.

- **Auto parcheggiate lungo strada** (la maggior parte dei casi, oltre 300 su 3.100):
  - i posti calcolati dai dati finivano spesso dentro un muro di cinta o una recinzione;
  - ora ogni posto viene controllato con tre cerchi lungo la scocca (`clearSpot` in `src/traffic.js`);
  - se tocca un ostacolo, l'auto si scosta fino a 0,8 m senza entrare in carreggiata, altrimenti il posto
    si scarta;
  - si scartano anche i posti sopra gli alberi presi dai dati;
  - muri e recinzioni dei blocchi vicini arrivano dopo: i posti già calcolati si ricontrollano quando la
    griglia delle collisioni cambia (`collision.ver`).
- **Griglia delle gare**: un'auto finiva dentro una casa gialla (foto 23). Ora ogni auto si cerca un posto
  libero fino a 90 m indietro lungo il percorso.
- **Treni e pensiline**:
  - a Monza i binari passavano dentro le pensiline della stazione;
  - un edificio con un binario sotto, al livello del suolo, ora è un volume sospeso da 5,6 m, quindi il treno
    passa sotto (`railUnder` in `src/buildings.js`);
  - i binari "in galleria" fino a 600 m sono considerati coperture; nelle gallerie vere il treno non entra
    (`deepRail` in `src/geo.js`).
- **Ragazze a bordo strada**: non compaiono più dentro un muro o una casa.
- **Ripartenza dopo arresto o ricovero** (per esempio a Bellagio):
  - l'auto e il personaggio finivano dentro un edificio che nei dati sporge sulla via;
  - ora si cerca un posto libero lungo la strada e verso il centro della carreggiata.
- **Pedoni**: dove il marciapiede passa dentro una casa o un muro, girano attorno all'ostacolo.
- **Armi a terra**: si tolgono se un muro o una recinzione caricati dopo le coprono.

Risultato su 8 zone. Prima: 377 oggetti dentro un ostacolo. Dopo: 2 su circa 3.900, cioè un'auto in un
cortile a 450 m dal giocatore (ora il ricontrollo arriva fino a 520 m) e un treno che sfiora di 37 cm il
parapetto di un ponte.

## Ragazze a bordo strada (dicembre 2026)

Nuovo modulo `src/escort.js`, che riprende un'idea dei GTA in 3D.

- **Dove e quando**: di sera e di notte (dalle 19 alle 6), fino a 3 ragazze sul bordo di strade
  secondarie e di periferia, a 90-230 m da te. Mai su ponti, in galleria o a meno di 160 m da scuole e
  chiese. Sono i personaggi femminili del pacchetto Quaternius (CC0) già usati per i pedoni, con gli abiti
  in un colore acceso (`makeWoman` in `src/people3d.js`).
- **Salire in auto**: quando rallenti vicino a lei si gira verso l'auto e ti saluta con una battuta. Fermo
  accanto a lei, premi G, la croce destra del gamepad, il clacson o "💋 Fai salire" sul telefono, e lei
  raggiunge la portiera del passeggero e sale. Non vale in moto o in aereo.
- **La sosta**:
  - appena ti fermi, l'auto accosta da sola al bordo della carreggiata;
  - per 10 secondi ondeggia sulle sospensioni (un effetto solo grafico; i comandi restano fermi);
  - si pagano € 20 ogni 2 secondi, al massimo € 100; se finiscono i soldi si smette prima;
  - poi lei scende sul lato del marciapiede e se ne va.
  Se scendi dall'auto prima, scende anche lei.
- Niente di esplicito: si vede solo l'auto che dondola, con qualche battuta.

## Gare clandestine (dicembre 2026)

Nuovo modulo `src/race.js`. Le sfide sono un tipo di lavoro sulla mappa (🏁 viola, a 300-1.000 m) e si
trovano anche nel pannello J. Si accettano arrivando sul segnaposto e premendo G, la croce destra del
gamepad o "▶ Inizia" sul telefono. Si corre in **auto o in moto**, e gli avversari sono della stessa categoria.

- **Formati**, sempre al massimo 2 km in tutto:
  - **Sprint**: dalla linea di partenza a un traguardo a 1-2 km di strada. Il percorso consigliato è
    sul GPS, ma le scorciatoie sono ammesse: conta l'arco d'arrivo.
  - **Circuito**: un anello di vie attorno al ritrovo (450 m - 1 km), 2 o 3 giri, con le porte di
    controllo da attraversare in ordine. Se nella zona non c'è un anello adatto diventa uno sprint.
- **Percorso**: viene dal navigatore, con tappe intorno al ritrovo per l'anello. Gli anelli che ripassano
  sulla stessa strada in senso opposto vengono scartati. Si vede in viola su minimappa e mappa grande.
- **Archi ben visibili**:
  - PARTENZA (verde, a scacchi);
  - porte di controllo numerate ogni ~170 m (arancioni; la prossima ha i pali azzurri e pulsa);
  - ARRIVO (rosso, a scacchi).
  Partenza e arrivo hanno anche la linea a scacchi sull'asfalto, e la scritta si legge da tutti e due i lati.
- **Partenza**: griglia 2×2 dietro la linea, con le file che si stringono nelle vie strette, e conto alla
  rovescia 3-2-1-VIA. Fino al via tutti restano fermi.
- **Avversari** (3):
  - un pilota segue la linea di gara, decide la velocità dalle curve davanti tenendo conto dello
    spazio di frenata, e ha un "elastico" leggero;
  - per la difficoltà: ★ fisica realistica, ★★ +12% di tenuta, ★★★ la stessa fisica arcade del giocatore;
  - se restano fermi o lontani dalla linea per 3 s vengono rimessi in strada poco più avanti;
  - si urtano con il giocatore e tra loro.
- **Regole**:
  - niente iscrizione;
  - premio al primo di € 300, 600 o 1.000 secondo la difficoltà; al secondo un quarto del premio;
  - si perde se l'auto esplode, se ci si allontana più di 300 m dal percorso, se si resta a piedi più di
    20 s o se finisce il tempo.
  - Polizia: se una volante vi vede correre arriva una stella. Il traffico resta normale.
- **Prove** a Giussano (tempo simulato a passi fissi):
  - circuito di 659 m × 3 giri = 1.976 m, 4 porte per giro: gli avversari girano a 40-95 km/h, e
    attraversando le porte in ordine si vince € 600 (★★);
  - sprint di 1.633 m: due avversari arrivano in 77 e 87 s.

**Tachimetro** più piccolo e in un angolo:
- su computer in basso a destra, con il limite di velocità e il nome della via accanto;
- sul telefono in alto a destra, sotto ora e soldi.
Il centro dello schermo resta libero in tutte le visuali.

## Guida arcade, danni solo estetici, consegne fallite, parapetti solidi (dicembre 2026)

- **Guida più arcade, solo per l'auto del giocatore** (`src/vehicle.js`). Traffico e volanti restano
  realistici, perché i piloti automatici sono tarati su quella fisica.

  | Misura (Mini, pista senza ostacoli) | Prima | Adesso |
  |---|---|---|
  | 0-100 km/h | 9,1 s | 6,7 s |
  | Frenata da 100 km/h | 32,8 m | 20,3 m |
  | Curva a 60 km/h con sterzo a fondo: tenuta | 0,84 g | 1,2 g |
  | Curva a 60 km/h: rotazione in 2 s | 65° | 95° (senza derapare) |

  Come: +45% di spinta, +15% di tenuta delle gomme, presa laterale +20% davanti e +12% dietro (l'auto
  entra in curva e la coda resta), sterzata +30% con il doppio di sterzata concessa in velocità, volante
  più rapido, freni +60% con +45% di aderenza in frenata, limite del controllo di stabilità alzato.
- **Danni solo estetici** (`MECHANICAL_DAMAGE = false` in `src/crash.js`): ammaccature, detriti, fori e fumo
  dal cofano restano, ma potenza e sterzo non peggiorano mai e lo sterzo non tira da un lato. L'auto si
  ferma solo se esplode dopo un incendio.
- **Consegne**: se il carico arriva a 0% la consegna fallisce.
- **Parapetti di ponti, cavalcavia e rilevati**: oltre a essere disegnati sono solidi e non si sfondano.
  Sono una striscia di 30 cm appena fuori dal bordo, valgono solo per chi viaggia alla quota della strada,
  e mancano dove si stacca un'altra carreggiata alla stessa quota (rampe e svincoli). Prova: sul
  cavalcavia di Via Furlanelli, 10,7 m sopra il terreno, l'auto puntata contro il bordo a 50 km/h resta in
  strada. I guardrail normali si sfondano ancora sopra i 35 km/h.

## Lavori sulla mappa, mappa col gamepad, frenata, navigatore muto, Accord (dicembre 2026)

- **Lavori sul territorio** (`Career.updateOffers` in `src/career.js`):
  - intorno a te ci sono le consegne nei 6 negozi più vicini 📦, un pirata della strada 🚨 a 300-900 m e un
    pacco che scotta 🕶️ a 400-1.200 m (il pacco solo con la polizia attiva);
  - compaiono sulla minimappa (icone piccole) e sulla mappa grande, con il nome e un riquadro che spiega
    come iniziarli;
  - si rinnovano quando ti sposti di 700 m o dopo 4 minuti;
  - si inizia arrivando sul segnaposto, entro 25 m e fermi, e premendo G, la croce destra del gamepad o
    "▶ Inizia" sul telefono;
  - il pannello J resta come prima.
- **Mappa grande con gamepad e tastiera** (`mapPad` in `src/main.js`):
  - stick sinistro o frecce spostano la mappa, con un mirino al centro;
  - grilletti, stick destro o +/- fanno lo zoom;
  - A/croce o Invio sceglie il punto sotto il mirino e imposta subito la destinazione;
  - B/cerchio chiude.
  Con il mouse e con le dita funziona come prima.
- **Frenata più forte** solo per l'auto del giocatore (poi aumentata ancora: vedi "Guida arcade"). Traffico e volanti restano come prima, perché i piloti
  automatici sono tarati sulla fisica realistica.
- **Navigatore muto** per scelta predefinita. Si riattiva in pausa, con "Indicazioni vocali del
  navigatore". I dialoghi delle missioni hanno la loro voce.
- **Honda Accord**:
  - il modello completo ha un'unica texture "cotta", ma il materiale era metallico al 64% senza mappa del
    metallo, e sulla lamiera irregolare rifletteva cielo e palazzi a chiazze bianche e grigie;
  - ora i modelli di questo tipo diventano una vernice opaca (`src/realcars.js`).

## Smartphone e touchscreen (dicembre 2026)

Il gioco si può giocare con le dita su telefoni e tablet. Il modulo è `src/touch.js`.

**Comandi.** Funzionano come un gamepad in più: `Input.read()` chiama `TouchControls.apply()`, che scrive gli
stessi valori del gamepad (sterzo, gas, freno, stick, azioni). Il resto del gioco non cambia.

| Zona | In auto | A piedi | In aereo |
|---|---|---|---|
| Metà sinistra (levetta dove appoggi il pollice) | sterzo | cammina e gira; tutta avanti corre | inclina e cabra |
| Resto dello schermo (trascina) | telecamera | telecamera, oppure mira con l'arma | telecamera |
| Pulsanti a destra | ▲ Gas, ▼ Freno/retro, Freno a mano, 🚪 Scendi, 📯 Clacson/sirena, 🔧 Rimetti in strada | 🏃 Corri, ⤴ Salta, 🚗 Sali, 🔫 Arma; con l'arma 💥 Spara, 🎯 Mira, 🔄 Ricarica | ▲/▼ Motore, 🚪, 🔧 |
| Fila in alto | ⏸ Pausa, 🗺 Mappa, 📱 Lavori, 🎥 Visuale, 🛒 Entra (solo vicino a un negozio) | uguale | uguale |

**Schermo e grafica**:
- **Mappa grande**: un dito trascina, due dita fanno lo zoom, un tocco sceglie il punto. Funzionano Pointer
  Events per mouse e dita insieme.
- **Pannelli di negozi e lavori**: hanno un pulsante "✕ Chiudi".
- **Avvio della partita**: schermo intero e blocco in orizzontale dove il browser lo permette (Android). In
  verticale compare l'avviso "Ruota il telefono". Il viewport non permette lo zoom con le dita.
- **HUD compatto**: minimappa piccola in alto a sinistra e tachimetro piccolo in basso al centro.
  Coordinate GPS, nome della via e barra d'aiuto sono nascosti.
- **Qualità**: sul telefono parte con qualità "Bassa" e 2 km di vista, se non hai già scelto tu.

**Quando si attiva**: da solo sui dispositivi touch (`pointer: coarse`), con `?touch=1` nell'indirizzo per
provarlo su un computer, oppure al primo tocco sullo schermo di un portatile con il touch.

## Pubblicazione su GitHub Pages (dicembre 2026)

Il gioco si pubblica come sito su **https://alessandrolongoninovaterra-crypto.github.io/Pasticcerie/**.

- **Il file di pubblicazione** è `.github/workflows/pages.yml`, nella radice del repository. A ogni push sul
  branch principale (`claude/great-meitner-fouxn6`) che tocca `index.html`, `dist/` o `data/` prepara il
  sito e lo pubblica. Si può anche lanciare a mano: scheda Actions, "Pubblica il gioco su GitHub Pages",
  Run workflow.
- **Cosa va online**: solo `index.html`, `dist/` (il gioco compilato) e `data/`, circa 218 MB. Restano fuori
  i dati grezzi (`dbgt/`), il codice sorgente, gli strumenti e le mappe di debug (`*.map`).
- **Da fare una volta sola**: in Settings, Pages, impostare Source su **GitHub Actions**.
- **Limiti di GitHub Pages**: sito massimo 1 GB, file massimo 100 MB, traffico indicativo 100 GB al mese.
- **Salvataggi**: le partite salvate restano nel browser e sono legate al sito. Quelle fatte aprendo
  `index.html` dal disco non compaiono online.

## Missioni: controllo e segnaposti sulla mappa (dicembre 2026)

**Le tre missioni** (tasto J): tutte provate dall'inizio alla fine, partendo dal Duomo.

| Missione | Cosa si fa | Paga |
|---|---|---|
| 📦 Consegna | Ritiro in un negozio vero entro 2,5 km, consegna a tempo in una via a 1-3,5 km. Gli urti rovinano il carico. | da 70 € + 55 €/km, ridotta da carico rovinato e ritardo |
| 🚨 Pirata della strada | Un'auto in fuga va speronata, o ora anche colpita con le armi, finché non si ferma. | 380-620 € |
| 🕶️ Il pacco che scotta | Arrivano 2 o 3 stelle e devi seminare la polizia entro 5 minuti. | 850-1.050 € |

**Correzioni**:
- se vieni ricoverato (salute a zero) il lavoro in corso fallisce. Prima "Il pacco che scotta" restava
  aperto fino allo scadere del tempo;
- il pirata colpito con le armi conta i colpi come speronate e a zero si ferma: missione compiuta.
  Prima prendeva fuoco e continuava a scappare;
- la consegna vale solo in auto, perché il carico è lì. A piedi vicino alla meta il gioco te lo ricorda;
- la distanza dal pirata si misura da dove sei, anche a piedi.

**Segnaposti sulle mappe**:
- **Minimappa**: mostra gli obiettivi del lavoro in corso (📦 ritiro, 🏁 consegna, 🚨 pirata, 🕶️ ultimo
  avvistamento della polizia). Se sono fuori vista restano sul bordo con la distanza.
- **Mappa grande (M)**: mostra le stesse icone con il nome e, in basso a sinistra, un riquadro con il
  lavoro in corso. Senza lavori mostra i 6 negozi vicini che offrono consegne (📦) con l'invito a
  premere J.

## Nuova partita e Carica partita (dicembre 2026)

- **Sezione "Partita" nel menu iniziale**: ci sono tre slot di salvataggio. Ogni slot mostra soldi,
  veicoli posseduti, lavori fatti, l'auto che stavi guidando, il comune e la data del salvataggio.
- **Carica partita**: riprendi dallo stesso punto, con la stessa auto e alla stessa ora del giorno.
- **Nuova partita**: riparte da € 1.500 nello slot scelto, con l'auto e il punto di partenza scelti
  nel menu. Se lo slot non è vuoto chiede conferma prima di cancellarlo.
- **🗑**: elimina un salvataggio.
- **Salvataggio**: avviene da solo ogni 15 secondi, quando guadagni o spendi e quando torni al menu.
- **Vecchi salvataggi**: diventano la "Partita 1", con la chiave `bds-career` di sempre. Le partite 2 e 3
  usano `bds-career-2` e `bds-career-3`.
- **Non vengono salvati**: le missioni in corso, i relitti e le auto lasciate in giro.

## Colpi sulle auto, incidenti più leggeri, modelli completi, luce del fuoco (dicembre 2026)

- **Colpi d'arma sulle auto**:
  - ogni colpo lascia una piccola ammaccatura e un foro scuro nel punto esatto della carrozzeria
    (`CrashSystem.bullet` in `src/crash.js`). Il punto si trova con un raggio sul modello vero;
  - le auto del traffico e quelle dei parcheggi sono disegnate tutte insieme e non si possono ammaccare
    una per una. Al primo colpo diventano quindi un'auto a sé: quella del traffico si ferma con le quattro
    frecce, quella parcheggiata resta al suo posto;
  - si ammaccano anche la tua auto e le volanti. I fori spariscono dal carrozziere (R).
- **Incidenti**: la carrozzeria è più robusta. Per lo stesso urto si schiaccia circa il 40% in meno
  (`E0` 2000 → 3000 J, `CRUSH_F` 110 → 180 kN), e di conseguenza anche i danni al motore e allo sterzo
  sono minori.
- **Auto con il modello semplificato**:
  - relitti, auto ferme e volanti nascevano con la versione semplificata usata dal traffico, quella con
    altri materiali e frammenti attorno alle ruote. Solo l'auto del giocatore veniva poi sostituita con il
    modello completo;
  - ora anche le auto ferme e i relitti passano al modello completo appena è caricato, conservando
    ammaccature, fori e bruciature;
  - i modelli delle volanti (CR-V e Tahoe) vengono caricati all'inizio della partita.
- **Esplosione a catena**: le auto del traffico vicine vengono sbalzate via come relitti e possono prendere
  fuoco. Prendono fuoco anche le auto ferme vicine.
- **Luce del fuoco**:
  - la luce cala con il quadrato della distanza, come una luce vera;
  - un'auto in fiamme illumina bene fino a 6-8 m e la sua luce si spegne del tutto a **15 m**;
  - la vegetazione in fiamme arriva a 9 m;
  - la vampata dell'esplosione arriva a 30 m per un istante;
  - di notte la luce è più forte. Le luci restano due e seguono i fuochi più vicini.

## Auto in fiamme, esplosioni, fuoco nella vegetazione (dicembre 2026)

Nuovo modulo `src/fire.js`.

- **Quando un'auto prende fuoco**: quando i colpi la portano a zero. Vale per le auto del traffico, quelle
  parcheggiate, quelle lasciate in strada e la tua, se le spari da fuori.
- **Il fuoco**: parte dal vano motore e si allarga verso l'abitacolo. Dopo 8-12 secondi l'auto **esplode**.
- **L'esplosione**:
  - effetti: vampata, scintille, fumo, rottami, tremolio della telecamera e botto;
  - entro 6 m: pedoni, agenti e animali vengono colpiti, le altre auto si danneggiano e possono
    incendiarsi a catena, e il giocatore perde salute (di più se è a piedi).
- **Dopo l'esplosione**: l'auto resta carbonizzata e brucia ancora per circa mezzo minuto. Poi a terra
  rimane una macchia scura, che svanisce dopo un minuto. La tua auto esplosa non va più: si sistema con R
  (carro attrezzi). Stare a piedi vicino a un'auto in fiamme brucia un po'.
- **Vegetazione**: un'auto in fiamme incendia gli alberi e l'erba entro **3 m**, al massimo 3 alberi e 3
  ciuffi d'erba. Il fuoco della vegetazione non si propaga oltre e si spegne da solo in 10-26 secondi.
- **Grafica**:
  - fiamme cartoon a tre colori piatti: rumori che scorrono verso l'alto, tagliati a fasce (tecnica dei
    Toon Fire Shaders);
  - scintille e fumo come particelle calcolate dalla scheda video: il processore scrive solo i dati di
    nascita in un buffer circolare (schema di threejs-vfx);
  - due luci arancioni tremolanti seguono i due fuochi più vicini. Sono create una volta sola, così
    l'accensione di un fuoco non ricompila gli shader.

## Partenza da Piazza del Duomo, salvataggi (dicembre 2026)

**Partenza predefinita**: Milano, Piazza del Duomo. La piazza è pedonale: si parte sulla via carrabile più
vicina, larga almeno 5 m e aperta al traffico (Via Dogana, a 142 m dal sagrato). Giussano (Via
Toscanini) resta tra i punti di partenza del menu.

**Cosa si salva** (nel browser, `localStorage`, per la cartella da cui si apre il gioco):
- `bds-career`: soldi, benzina, auto possedute, elaborazioni, statistiche (a ogni spesa o guadagno);
- `bds_view`: distanza visiva; `bds-wheel`, `bds-pad`: volante e gamepad.

Il mondo non si salva. Relitti, auto lasciate, animali e pedoni esistono solo durante la partita:
- al massimo 8 relitti, ognuno sparisce dopo 50 s quando sei a oltre 140 m;
- al massimo 6 auto lasciate;
- le auto parcheggiate distrutte o rubate tornano quando il blocco di mappa si ricarica.

**Debito**: le versioni con multe e danni scalavano soldi senza limite e il saldo negativo restava nel
salvataggio (anche -150.000 €). Ora il saldo non va mai sotto zero e i debiti dei salvataggi vecchi si
cancellano (si riparte da 1.500 €, con un avviso).

## Personaggio che si piegava mirando (corretto, dicembre 2026)

Con l'arma in mano il busto si piega per seguire la mira in alto o in basso (`StylePlayer.update`). La
piega veniva tolta alla rotazione del busto a ogni fotogramma, ma nessuna delle animazioni attive in
quel momento muove quell'osso (gambe e posa di mira): nessuno lo rimetteva dritto e la piega si sommava.
Mirando, il personaggio si chiudeva a libro, testa sui piedi. Ora il busto torna in posa prima delle
animazioni e la piega si applica una volta sola. Prova: mirando con il mirino verso l'alto per 15 s il
busto resta fermo a -0,40 rad.

## Animali: uccelli, gatti e cani (dicembre 2026)

`src/fauna.js`.

**Modelli**: campione gratuito "Free Low-Poly Animals" di Vuena
(github.com/Vuena/free-low-poly-animals-cc0, **CC0**), trovato cercando su GitHub e Hugging Face. È un
gatto, una volpe e un gufo in stile giocattolo, con 12 animazioni ciascuno. Ridotti da
`tools/import-animals.mjs`: solo il modello leggero, texture a 512 px, 550 KB in tutto. Per i cani non
c'erano modelli CC0 animati: la volpe ricolorata (marrone, dorato, nero, bianco-grigio, cioccolato)
diventa un cane tipo volpino. Il gufo, piccolo e ricolorato, fa da piccione, passero, merlo o gufo.

**Uccelli** (18 entro ~75 m, meno di notte):
- posati in cima agli alberi e sulle recinzioni, alcuni a terra vicino alle strade;
- becchettano, si guardano attorno, si girano;
- volano via se ti avvicini a piedi (5 m), se passa un'auto veloce (14 m) o se si spara.

**Gatti e cani** (10 entro ~95 m):
- nei cortili davanti alle case e sui marciapiedi delle vie residenziali;
- fanno due passi attorno a casa, si siedono, annusano;
- scappano di corsa da auto e spari, ma non entrano in acqua e si fermano contro muri e case.

**Si possono colpire**: con le armi (`weapons.trace`, tipo `animal`) e investendoli. Muoiono con
l'animazione di caduta, l'uccello colpito cade dall'albero, e restano a terra 25 s. Anche il colpo ai
cilindri dei bersagli (pedoni, agenti, animali) ora conta l'ingresso dalla base e dalla cima: un uccello
sull'albero colpito da sotto prima si mancava.

**Prova** a Giussano: 18 uccelli (15-16 su alberi e recinzioni), 10 tra cani e gatti. Il cane e l'uccello
colpiti con il raggio delle armi muoiono; dopo lo sparo alcuni uccelli vicini volano via.

## Laghi e fiumi profondi, sirena delle volanti rubate (dicembre 2026)

**Fondali** (`Terrain.carveWater`, al caricamento di ogni tessera di terreno). Il modello del terreno sotto
l'acqua era piatto e poco sotto la superficie: l'acqua era uno strato senza spessore. Ora:
- **laghi e fiumi larghi** (zone d'acqua della mappa del suolo a 4 m, la stessa per tutte le tessere,
  così i bordi combaciano): profondità 0,5 m + 12 cm per metro di distanza dalla riva, fino a 20 m;
- **corsi d'acqua disegnati come nastri** (larghi almeno 5 m): al centro fino a 0,4 m + 15% della larghezza
  (massimo 3,5 m), a zero sulle rive;
- **superficie dell'acqua invariata**, con la quota vera di com'è disegnata (laghi a quota unica, fiumi
  vertice per vertice). Il modello del terreno sotto i laghi stava già 1-2 m sotto la superficie.
- **Prova** sul lago di Pusiano, profondità ogni 20 m dalla riva verso il largo: 0,8 - 3,8 - 4,4 - 7,9 -
  ... fino a 14 m.

**Sott'acqua** (niente animazioni nuove):
- **a piedi**: oltre il ginocchio si cammina più lenti, sott'acqua (oltre 1,2 m) a metà passo sul fondo;
- **in auto**: l'acqua frena; con più di 90 cm d'acqua sopra il fondo il motore si spegne (R per tornare
  in strada);
- **telecamera sotto la superficie**: acqua verde-azzurra torbida (si vede a una ventina di metri) e un
  velo sull'immagine, più scuro in profondità.

**Sirena**: sulle volanti e sui SUV Patrol rubati il tasto del clacson (E, o il clacson del gamepad)
accende e spegne sirena e lampeggianti blu alternati. Scendendo dall'auto si spegne.

## Marciapiedi, furti, volanti rubabili, sterzo (dicembre 2026)

**Pedoni e giocatore che affondavano**:
- **Causa**: i marciapiedi sono disegnati 13 cm sopra la quota della strada per 1,6 m oltre il cordolo, ma
  il calcolo dell'altezza dei piedi (`RoadNetwork.surfaceAt`) li ignorava e lì usava il terreno. Dove la
  strada sta più in alto del terreno, giocatore, pedoni e agenti affondavano fino a mezzo metro. I pedoni
  usavano poi una regola loro (terreno + 31 cm).
- **Correzione**: ora `surfaceAt` conosce i marciapiedi, decisi come chi li disegna (al centro del tratto,
  dal lato giusto); la carreggiata finisce al cordolo e i pedoni usano la stessa funzione del giocatore.
- **Misura** (2.400 punti a caso attorno a Giussano e a Monza, altezza dei piedi contro la superficie
  disegnata, trovata con un raggio dall'alto): sui marciapiedi, piedi oltre 15 cm sotto la superficie da
  352 su 421 a 10 su 494 a Giussano, 16 su 790 a Monza. Mediana da 35 cm a 0. Sul terreno nessuno
  sfasamento (il calcolo usa gli stessi triangoli del disegno).

**Polizia e furti**:
- A piedi le volanti sono ostacoli: prima ci si passava attraverso.
- **Furto d'auto** (dal traffico o dal parcheggio): 1 stella.
- **Furto di una volante**: 2 stelle. Le volanti si guidano solo rubandole: devono essere ferme (sotto
  7 km/h) e ci si sale con il tasto per salire. L'equipaggio a bordo scende e resta a piedi (con le stelle
  ti insegue). Si guida la stessa auto con la sua scheda (il SUV Patrol ha 310 kW), con fascia bianca e
  barra luminosa, anche dopo il caricamento del modello completo.

**Auto nei cortili delle case**: in circa una casa su tre (villette, case, palazzine piccole) c'è un'auto
parcheggiata nel cortile tra la facciata e la strada:
- perpendicolare alla strada, col muso verso casa (3 su 10 entrate in retromarcia), a 1,5 m dalla
  facciata;
- scartata se tocca carreggiata o marciapiede, edifici, muri e recinzioni, alberi o un'altra auto;
- come le altre auto parcheggiate: si può rubare (1 stella) e si sposta negli urti.

A Giussano sono 1.626 dei 12.694 posti auto della zona caricata.

**Sterzo** (solo l'auto del giocatore; traffico e volanti restano come prima perché i piloti addestrati
sono tarati su quella fisica):
- angolo massimo +15%;
- sterzata concessa in velocità +30% (a 50 km/h da circa 0,16 a 0,21 rad);
- volante più rapido: 2,9 rad/s in entrata (prima 2,0), 4,2 in uscita (prima 3,2).

## Distanza visiva, qualità Ultra e ottimizzazioni (dicembre 2026)

**Distanza visiva** (cursore nel menu e nella pausa, 2-8 km, ricordato tra una partita e l'altra; parte
da 2/3/4/6 km per qualità bassa/media/alta/ultra). Regola insieme:
- la zona caricata a blocchi da 1 km: fino a 4 blocchi attorno, oltre memoria e caricamenti crescono troppo;
- i palazzi con le facciate e i dettagli di strade e palazzi;
- la foschia (non la nebbia vera del meteo);
- i palazzi semplificati lontani, fino a 3 km oltre la distanza scelta (si vedono i paesi all'orizzonte).

Misura a Giussano: da 3 a 8 km la foschia passa da 3,0 a 8,0 km, i blocchi caricati da 16 a 56, i palazzi
lontani da 42 a 236 blocchi, la memoria JavaScript da 410 a 491 MB.

**Qualità Ultra** (PC da gioco): risoluzione piena (fino a 2×), 720 auto parcheggiate, 90 pedoni.

**Ottimizzazioni** (misurate con il profilo della CPU e contando ciò che si manda alla scheda video, in
guida automatica a Monza e a Giussano):
- **Dati caricati sulla scheda a ogni fotogramma: da 16,8 a ~2-5 MB.** L'erba e i fiori tengono posto
  per 80.000 e 28.000 istanze, ma ne usano 10.000-15.000. Si ricaricavano per intero ogni volta che la
  telecamera si spostava di 4 m, e a ogni cella costruita nella fascia di scorta (cioè di continuo). Ora
  si carica solo la parte usata, e solo quando cambia qualcosa dentro il raggio (cespugli a parte).
- **Erba: da 961.000 a 629.000 triangoli nei campi (-35%).** Tutti i ciuffi fino al 55% del raggio, poi
  uno su due, oltre l'80% uno su tre ma più larghi: il prato resta pieno. Anche i fiori si diradano oltre
  il 65%.
- **Recinzioni costruite in metà tempo**, con lo stesso numero esatto di triangoli (886.708 in 9 blocchi):
  - il controllo "è in carreggiata?" cerca le strade vicine una volta per recinzione, non ogni 1,5 m, e
    se nessuna strada è abbastanza vicina la recinzione resta intera senza campionarla;
  - i parallelepipedi di muretti e paletti calcolano gli 8 spigoli una volta e solo le facce visibili.
  - Misura: da ~1.190 a ~600-770 ms per 9 blocchi.
- **Reti e cancellate a riquadri di 250 m**, visibili entro ~420 m (prima: tutto il blocco da 1 km fino a
  1,1 km). Muri, siepi e guardrail restano come prima.
- Il predefinito dei palazzi lontani da terra resta a 3,2 km come prima; si allarga solo alzando il
  cursore.
- **Verificato e già a posto**: durante la guida si compila al massimo uno shader nuovo; i passaggi
  vicino/lontano del traffico non ricaricano nulla; i palazzi lontani spariscono dove ci sono quelli
  dettagliati.

## Auto che cambiavano modello o colore avvicinandosi (corretto, dicembre 2026)

**Parcheggi**: il modello di un'auto parcheggiata dipende dal "posto" del disegno a istanze che le tocca.
Ogni 1,5 s i posti visibili si riassegnavano da capo agli stalli più vicini, in ordine di distanza:
avvicinandosi, lo stesso stallo passava a un altro posto e quindi a un altro modello (una berlina
diventava un taxi giallo o un furgone). Ora ogni stallo sceglie una volta sola la sua carrozzeria, dalla
posizione e pesata come i posti, e tiene il suo posto finché resta tra quelli visibili. Si libera solo
quando esce o quando lo prendi.
**Prova** (26 passi da 500 m a 0 verso un parcheggio di Monza): prima 1.310 cambi su 4.109 osservazioni,
ora 0 su 3.432.

**Relitti e auto prese**: prendevano il colore dalla tavolozza realistica, mentre il traffico cartoon usa
quella cartoon. Dopo un urto, o salendo su un'auto del traffico, il colore cambiava. Ora usano la stessa
tavolozza del traffico.

## Recinzioni dalle particelle del catasto

`tools/add_parcel_fences.py` (dicembre 2026). Il DBGT e OpenStreetMap hanno solo le recinzioni viste
dall'alto: molte mancano, perché coperte da alberi e siepi o mai rilevate.

**Dati**: le particelle della cartografia catastale dell'Agenzia delle Entrate (CC BY 4.0), convertite
in geoparquet nel dataset "Italian_Parcels" (huggingface.co/datasets/do-me/Italian_Parcels, file
`LOMBARDIA_parcels.geoparquet`, 1,5 GB, 8,4 milioni di particelle).

**Quali lotti si chiudono**: quelli tra 80 e 6.000 m² con dentro una casa o un capannone e un po' di
cortile (edifici sotto il 75% del lotto). Negozi e chiese restano aperti.

**Tipo di recinzione**:
- lato strada (entro 14 m da una strada carrabile): cancellata (villette e palazzine) o rete alta
  (capannoni);
- altri lati: siepe o rete, scelta fissa per lotto; dove due lotti si toccano, un solo tratto.

**Dove non si mettono**:
- mai sopra strade e marciapiedi: fascia libera pari alla larghezza stimata più 2 m;
- mai su vialetti e sentieri: si lascia il varco;
- mai attraverso gli edifici (case a schiera);
- mai dove c'è già una recinzione o un muro (DBGT, OSM).

**Come si aggiungono**: in coda a `ba` di ogni blocco di `data/tiles`; `bcat` ne conta il numero, così si
può rilanciare lo script senza doppioni:
`python3 tools/add_parcel_fences.py LOMBARDIA_parcels.geoparquet area.osm.pbf data/tiles`.

**Prova a Giussano** (2,5 km²): 2.203 lotti, 3.155 tratti nuovi, che chiudono soprattutto i lati tra lotti
che il DBGT non aveva.

**Su tutta la mappa**: 1.179.464 particelle nel riquadro, 277.100 lotti chiusi, 586.597 tratti nuovi. Si
aggiungono al 1.280.026 recinzioni e muri che c'erano già. I dati a blocchi passano da 72 a 81 MB e il
calcolo dura circa 20 minuti. Il credito (CC BY 4.0) è nei crediti del menu.

## Polizia che spara (dalle 3 stelle)

`src/copfire.js`:
- **Dal finestrino**: dalle 3 stelle le volanti a meno di 60 m che vedono il giocatore sparano, un colpo
  ogni 0,9-1,6 s.
- **Agenti a piedi**: quando una volante si ferma vicino (meno di 45 m) e il giocatore è a piedi,
  scendono 1 agente (2 dal SUV Patrol). Sono il manichino di Quaternius in divisa blu, con la pistola in
  mano, e sparano a raffiche brevi. Si possono colpire: incassano il colpo o cadono. Tornano in auto se
  la volante riparte, se le stelle scendono o se il giocatore è lontano.
- **Mira**: la dispersione cresce con la distanza, con la velocità del giocatore e con quella di chi
  spara. I colpi seguono un raggio vero: muri, auto e palazzi riparano. Si vedono le scie.
- **Salute**: barra in basso e bordo rosso quando si è colpiti. Un colpo toglie 5-8 punti a piedi e
  2-4 in auto. Dopo 7 s senza colpi la salute torna a 6 punti al secondo.
- **A zero**: "Ricoverato!". Si perde il 10% dei soldi, la polizia smette di cercare e si riparte
  lontano (500-800 m), con salute piena.
- **Prova**: fermi a piedi davanti a tre agenti, la salute va da 100 a 2 in circa 15 s (15 colpi su 37).

**Equipaggio, arresto a piedi, caserme e ospedali (dicembre 2026)**:
- **Equipaggio**: ogni volante ha a bordo un agente in divisa blu, seduto al volante e visibile dai
  vetri. Il SUV Patrol ne ha due in abito nero. Il pacchetto di animazioni non ha una posa seduta: la si
  costruisce girando le ossa di gambe e braccia, e la figura si adatta all'altezza del tetto.
- **Scendono loro, dalla propria portiera** (non compaiono a caso), con qualsiasi livello di ricerca,
  quando la volante si ferma vicino e sei a piedi. La volante resta ferma finché non risalgono: tornano
  correndo alla portiera e si risiedono. Se un agente cade, il suo posto resta vuoto.
- **Arresto a piedi**: niente più arresto "a distanza" da una volante ferma. Con 1-2 stelle gli agenti ti
  corrono addosso (5 m/s): camminando ti prendono, scattando li semini finché hai fiato. Quando ti
  raggiungono ti tengono (ti muovi appena); dopo ~1,5 s sei arrestato. Scattando per 0,7 s mentre ti
  tengono ti divincoli e l'agente barcolla. Da 3 stelle restano a distanza e sparano; se sei a 2-3 m ti
  bloccano.
- **Dopo l'arresto** (cauzione € 150 per stella): schermo nero, poi riparti a piedi dalla **caserma più
  vicina** (carabinieri, polizia di stato, polizia locale), con la tua auto parcheggiata davanti.
- **Dopo il ricovero** (salute a zero, −10% dei soldi): riparti dall'**ospedale più vicino**, preferendo
  quelli con pronto soccorso.
- **Dati**: `tools/build_emergency.py` estrae da OpenStreetMap (ODbL) `amenity=hospital` e
  `amenity=police`, sia punti sia aree, e scrive `src/emergency-data.js`. Sulla mappa ci sono 74 ospedali
  (27 con pronto soccorso) e 216 caserme: 81 dei carabinieri, 50 della polizia di stato, 74 della polizia
  locale e 11 della guardia di finanza (queste ultime non si usano). La caserma si riconosce da
  operator e name.
- **Prova** (1 stella, a piedi e fermi): la volante si ferma a 9 m, l'agente scende, ti raggiunge, ti
  tiene e ti arresta. Si riparte dal comando di polizia locale più vicino, a 139 m.
- **Ruote delle volanti**: nella versione semplificata del Tahoe (SUV Patrol) e dell'F-150 le ruote
  erano "sbriciolate": schegge nere che sporgevano dai passaruota, più gomme ferme rimaste nella scocca.
  Ora usano la ruota del Grand Cherokee riscalata, e i pezzi di gomma dentro la scocca si tolgono
  all'avvio, per tutte le auto. Anche la ruota del Mustang, girata di 17°, si raddrizza da sola. La
  fascia bianca delle volanti si appoggia sulla fiancata vera (prima sporgeva) e sta tra i passaruota.

## Polizia: SUV Patrol

**Prova degli inseguimenti (dicembre 2026)**: 5 fughe a 100 km/h per zona, versione prima e dopo i cambi di
questa settimana. Seregno 36% / 35% del tempo entro 75 m, Lissone 19% / 19%, Monza 25% / 28%: invariato.
Lo stesso test ripetuto sulla stessa versione può variare da 19% a 40% in una zona (traffico e volanti
partono in modo diverso ogni volta): servono più fughe e più zone per confrontare. Corretti due difetti
trovati guardando le fughe peggiori:
- due volanti nello stesso punto del percorso, fuori vista, si vedevano a vicenda "davanti", si seguivano
  e si fermavano entrambe a 0 km/h per sempre. Ora si segue solo una volante davvero davanti di almeno 3 m;
  se sono sovrapposte passa una sola, e chi segue non scende sotto i 10 km/h;
- i muri mappati che i dati mettono dentro la carreggiata si tolgono, ma non dove la strada è a più di
  2,5 m dal terreno (ponti e gallerie). Con le rampe raccordate alcune carreggiate in rilevato superavano
  la soglia e un muro tornava in mezzo alla rampa (una volante ci finiva contro a 83 km/h). Soglia a 4,5 m.


Da 3 stelle nell'inseguimento c'è sempre almeno un **SUV Patrol**, e poi circa una volante su tre.
- È un SUV grande nero (310 kW, circa 2.500 kg), più potente e pesante: sperona più forte.
- Ha fascia bianca più alta e barra luminosa più lunga.
- Da 4 stelle uno dei due mezzi del posto di blocco è un SUV.
- Quando arriva il primo compare l'avviso "🚙 Arriva il SUV Patrol!".
- Fasce e barra delle volanti si mettono sulla sagoma vera del modello. Le auto cartoon sono un po' più
  larghe e alte delle misure della scheda, e prima fasce e barra finivano dentro la carrozzeria.

## Natura e dettagli (dicembre 2026)

`src/grass.js`, `src/vegetation.js`, `src/traffic.js`, `src/main.js`:
- **Prato più vivo**:
  - raffiche larghe che attraversano il prato nella direzione del vento (la stessa degli alberi) e si
    vedono come un'onda chiara sui fili piegati;
  - piegatura più ampia e un fremito veloce dei fili;
  - nei prati incolti e nei campi qualche ciuffo alto con le punte dorate.
- **Fiori**: margherite, papaveri, tarassaco, lavanda, fiordalisi e fiori rosa.
  - Stelo con foglioline e corolla a coppa di 6 petali con il centro, alti sopra l'erba.
  - Ondeggiano con il vento. Sono a macchie di una specie (quadrati di 3 m) in parchi, giardini,
    prati, cimiteri e frutteti, e fitti nelle aiuole (dove l'erba è più rada).
- **Cespugli**: arbusti tondi e irregolari, con ombra, che ondeggiano piano.
  - Si trovano in giardini, parchi, cimiteri, aiuole, macchie e cortili, fuori da strade, case e muri.
  - Si vedono fino a 1,6 volte il raggio dell'erba.
- **Alberi**: ondeggiamento più ampio (+55%) e foglie che fremono il doppio.
- **Distanze dei dettagli** (qualità media / alta):

  | Dettaglio | Media | Alta |
  |---|---|---|
  | Segnaletica, arredo e cancelli | 800 m (prima 500) | 1.100 m (prima 750) |
  | Edifici dettagliati | 1,8 km | 2,6 km |
  | Alberi veri | 150 m | 220 m |
  | Erba e fiori | 60 m | 80 m |
  | Cespugli | ~100 m | ~130 m |
  | Auto dettagliate (traffico e parcheggi) | fino a ~120 m (prima 60) | fino a ~120 m (prima 60) |
  | Auto parcheggiate | 360 | 560 |

- **Auto nei parcheggi**:
  - stanno sulla superficie vera dello stallo (l'asfalto è 18 cm sopra il terreno e prima le ruote ci
    affondavano);
  - gli stalli dei dati che farebbero compenetrare due auto (doppi o più stretti dell'auto) si scartano.

## Incidenti: urti tra auto, carrozzerie che si deformano, relitti

Idee prese da progetti aperti su GitHub e riscritte da zero (`src/crash.js`):
- **open-road** (MIT): ammaccatura come campo di spostamenti attorno al punto d'urto, con pieghe da
  lamiera; energia per zona trasformata in danno meccanico.
- **nodeng** e **crush-stream**: detriti che restano a terra, fumo dal cofano, auto incidentate che
  restano in strada.
- **Rigs of Rods**: la lamiera ha una soglia (sotto non resta il segno) e un limite (l'abitacolo).

L'auto resta un corpo rigido. La deformazione è del disegno, calcolata dall'energia dell'urto.

- **Urti a due corpi**: un'auto del traffico, un'auto parcheggiata o un relitto non sono più muri. Nel
  punto di contatto l'impulso si divide secondo le masse (utilitaria 1.250 kg, station wagon 1.500,
  furgone 2.300, autobus 12.000), con la rotazione e l'attrito lungo il contatto.
  - Tamponando a 50 km/h in più un'auto che va a 40 km/h, lei viene spinta avanti e si gira.
  - Contro un autobus si rimbalza e lui quasi non si sposta.
- **Relitti**: un'auto del traffico (o parcheggiata) colpita forte esce dalla corsia e diventa un corpo
  libero.
  - Scivola di lato con l'attrito delle gomme, mentre chi guidava frena.
  - Urta muri, alberi e altre auto: i **tamponamenti a catena** sono possibili.
  - Chi guidava accende le **quattro frecce**; con il davanti sfondato esce fumo dal cofano.
  - Il traffico dietro si ferma. Dopo circa 50 s, quando sei lontano, il relitto viene portato via
    (al massimo 8 relitti alla volta).
- **Carrozzerie che si deformano** (giocatore, volanti, relitti): ogni urto lascia un'ammaccatura dove è
  avvenuto.
  - Profondità: energia oltre la soglia del paraurti (2 kJ) divisa per la forza di schiacciamento.
  - Larghezza: cresce con la forza del colpo.
  - La lamiera fa pieghe, l'abitacolo cede meno, le gomme quasi niente, al massimo 42 cm.
  - Misure nel gioco (60 km/h di lato su un'auto: muso dentro 45 cm; 80 km/h contro un'auto a
    40 km/h: 33 cm).
  - Le ammaccature restano anche quando il modello dettagliato sostituisce quello provvisorio.
- **Danni meccanici**:
  - muso schiacciato oltre 12 cm: si perde potenza, fino a -65% (radiatore e motore);
  - una ruota anteriore colpita resta storta e l'auto **tira da un lato**;
  - fumo leggero dal cofano (oltre 22 cm).
  - **R** (rimesso in strada dal carro attrezzi) **ripara** carrozzeria e motore.
- **Detriti e vetri**: pochi pezzi, quasi tutti di plastica scura, qualcuno del colore dell'auto, e vetri
  (sopra i 12 cm di schiacciamento). Volano, rimbalzano e restano sull'asfalto circa 15 s.
- **Suono e scossone**: botta sorda, lamiera che si accartoccia, vetri; la telecamera trema in
  proporzione al colpo.
- **Volanti**: anche loro si ammaccano e perdono potenza.
  - Nell'inseguimento a 5 stelle la rete resta entro 75 m nel 48% del tempo (come prima).
  - La vecchia guida di riserva (non attiva di base) ora si danneggia di più negli urti con il traffico.

## Fisica: sospensioni per ruota

La fisica dell'auto (`src/vehicle.js`) segue l'idea dei "raycast vehicle" dei giochi (cannon-es,
Rapier, nordschleife-racer): ogni ruota sonda il suolo sotto di sé e fa da molla e ammortizzatore.
È scritta per il gioco, sopra il calcolo del suolo che il gioco ha già (strade, terreno, isole delle
rotatorie), quindi senza un motore fisico esterno e senza forme solide per tutta la mappa.
- **Sospensioni**:
  - circa 1,6 Hz, smorzamento circa il 45% del critico, corsa 12 cm e tampone di fine corsa;
  - molle più rigide sull'asse più carico, così da ferma l'auto sta in piano;
  - l'impronta della gomma sente un gradino un po' prima, quindi i gradini diventano rampe corte;
  - la velocità di compressione è limitata (niente lanci dagli scalini del suolo).
- **Scocca** con sobbalzo, beccheggio e rollio propri: i carichi sulle ruote, quindi l'aderenza,
  vengono dalle molle.
  - In frenata si abbassa davanti (circa 2-3° da 100 km/h) e in accelerazione si siede dietro.
  - In curva si inclina (circa 4° a 60 km/h).
  - Su cordoli, dossi e isole sobbalza: un cordolo di 15 cm a 50 km/h solleva l'auto senza
    staccarla.
- **Voli**: se il suolo sparisce (bordo di un dosso, scalino alto, rampa) l'auto vola, gira su se
  stessa in aria e atterra; l'atterraggio pesante conta come urto. Niente ribaltamenti a terra.
- **Urti da corpo rigido**: impulso nel punto di contatto (tre cerchi lungo la scocca) con la
  rotazione dell'auto.
  - Un colpo d'angolo la fa girare; uno pieno la ferma e la rimanda indietro un poco.
  - Strisciando su un muro si continua a scorrere, frenati dall'attrito.
- Motore, cambio, gomme, controllo di trazione e di stabilità sono quelli di prima.
- Prove su suolo piatto (`Vehicle` con un suv da 1,3 t):

  | prova | risultato |
  |---|---|
  | 0-100 km/h | 6,8 s |
  | frenata da 100 km/h | 32,5 m |
  | beccheggio in frenata | -2,3° |
  | rollio a 60 km/h in curva | 4,2° |
  | cordolo di 15 cm a 50 km/h | sobbalzo di 14 cm |
  | urto frontale a 91 km/h | rimbalzo a 7 km/h |

**Piloti riallenati sulla nuova fisica** (affinamento DAgger dalle reti di prima, circa 20 minuti):

| rete | arrivi | urti/km | velocità media |
|---|---|---|---|
| inseguimento delle volanti (circa 100 km, voluta 109 km/h) | 76% (come il maestro) | 0,15 | 60 km/h |
| guida (pilota automatico e volanti fuori inseguimento, circa 64 km) | 86% (maestro 83%) | 0,08 | 40 km/h |

Nel gioco:
- **Inseguimento a 5 stelle** (tu a 110 km/h, fughe a Seregno): le volanti con la rete sono
  entro 75 m nel 48% del tempo, a 229 m in media, senza urti. Con la guida di prima: 43%, 287 m,
  5 urti.
- **Avvicinamento al giocatore fermo**: 9 volanti su 9 arrivano, in circa 22 s di mediana e al
  massimo 30 s, senza retromarce (prima 7 su 9, alcune dopo 80 s). Tre correzioni:
  - *cordone*: chi trova un collega già fermo davanti, tra sé e il giocatore, si ferma dietro di lui
    invece di spingerlo a passo d'uomo; chi si è fermato resta fermo finché il giocatore non riparte;
  - *fermi davvero*: il freno tenuto a auto ferma innesta la retromarcia (come per il giocatore), e le
    volanti "ferme" indietreggiavano a 25 km/h per poi ripartire; ora frenano solo finché avanzano e
    poi tirano il freno a mano (vale anche per i posti di blocco e dopo l'arresto);
  - *niente sovrapposizioni*: una volante non nasce a meno di 25 m da un'altra e, scorrendo lungo il
    percorso fuori vista, segue a distanza quella davanti (prima due volanti sovrapposte si
    respingevano a ogni passo e avanzavano a 3-5 km/h per decine di secondi).
  Con il giocatore fermo la strada si segue con la rete fin quasi addosso (20 m, non più 35): lo
  sterzo diretto da lontano finiva contro cordoli, aiuole e auto in sosta.

## Guidabilità e guardrail

- **Controllo di stabilità (ESC)** come quello vero: confronta la rotazione dell'auto con quella
  chiesta dallo sterzo (entro il limite d'aderenza) e, se la coda parte, la riporta in traiettoria e
  smorza la deriva; il controsterzo funziona. Si spegne tenendo il freno a mano (derapate) o del
  tutto con il tasto **X**.
- **Controllo di trazione**: la spinta si ferma al limite dell'aderenza, le ruote motrici non
  pattinano e non perdono tenuta in curva (la moto da 150 kW su 280 kg pattinava sempre e partiva
  di coda). Col freno a mano tirato si spegne anche questo.
- **Freni più potenti** del 30% (sempre entro il limite delle gomme): da 100 km/h le auto comuni si
  fermano in ~33 m (prima ~42), il furgone in ~40 (prima 52), la coupé in ~29.
- **Più tenuta**: +10% di aderenza sull'asfalto, pneumatici che oltre il limite perdono poca
  aderenza (scivolata progressiva), nessun asse che si scarica del tutto in frenata o in accelerazione.
  Moto con baricentro più basso (pilota in carena).
- Prova su un percorso tortuoso con un "pilota" da tastiera: le auto passano da 1-7 uscite di strada
  per giro (scarto fino a 72 m) a nessuna (scarto massimo 2,6 m); le moto da 3-4 testacoda e 15
  uscite a nessun testacoda e 0-3 allargate, e girano più veloci.
- **Isole delle rotatorie solide**: la collisione segue il bordo vero del cordolo (prima un cerchio
  quasi un metro più piccolo: l'auto montava su cordolo e corona prima di fermarsi) e non si toglie più
  per una galleria o una strada che passa sotto o sopra l'isola (a Vimercate 3 rotatorie su 19 erano
  scavalcabili per la tangenziale in galleria).
- **Guardrail solidi**: quelli delle superstrade e quelli mappati in OSM (`barrier=guard_rail`, tranne
  i tratti che cadrebbero dentro la carreggiata stimata) ora fermano i veicoli. Nell'urto la componente
  contro l'ostacolo rimbalza poco, quella lungo l'ostacolo resta (attrito proporzionale all'urto) e il
  muso si allinea: a 130 km/h con 10° si striscia e si esce a circa 95 km/h, frontalmente ci si ferma.
  Vale anche per muri ed edifici: strisciando non ci si inchioda più.
  I guardrail non diventano muri invisibili: niente collisione dove il guardrail passerebbe dentro
  una carreggiata (anche su rilevato, in trincea o in un casello largo 60 m) o a meno di 90 cm da
  un'altra carreggiata affiancata (immissioni, rampe parallele: lì quello vero finisce); i tratti OSM
  lunghi si controllano a pezzi di 6 m. Verifica sulle corsie di superstrade, ponti e gallerie (984
  tessere): da 14 punti bloccati a 1 (un raccordo tra due tratti dell'A8).

## Collaudo automatico di tutte le strade

Quattro "piloti" automatici in parallelo (un browser senza schermo ciascuno) hanno percorso con
una utilitaria **ogni via carrozzabile della mappa** (1.600 tessere, circa 36.000 tratti, oltre
10.000 km a giro), tenendo la corsia di destra al limite di velocità (massimo 90 km/h). Ogni
problema viene annotato con la posizione: urto contro un ostacolo, auto bloccata, uscita di
strada, auto sotto o sopra l'asfalto, salto, atterraggio brusco.

Correzioni nate dal collaudo:

- **Vie strette tra le case**: dove i muri degli edifici sono più vicini della larghezza stimata
  dall'OSM, la carreggiata si restringe a quella reale (campioni ogni 3 m); sotto i 5,2 m una via a
  doppio senso ha una sola corsia centrale e le auto viaggiano al centro.
- **Auto parcheggiate fuori dalla corsia**: i posti che cadevano in carreggiata si spostano verso il
  bordo (fino a 1,6 m) o si tolgono se il muro è troppo vicino.
- **Pilastri dei portici** fuori dalla carreggiata; **pali dei cartelli e dei semafori** spostati sul
  marciapiede.
- **Dati che invadono la strada**: dove il contorno di un edificio, un muro, una recinzione o un
  albero cade dentro la carreggiata (imprecisioni dei dati, non ostacoli veri) non c'è collisione.
- **Rotatorie**: l'isola segue le corsie dell'anello senza invaderle; le gallerie sotto l'isola non
  tolgono più la collisione.
- **Viadotti e rampe**: dove una rampa si stacca da un ponte l'auto resta sulla carreggiata giusta
  (prima poteva "saltare" sul livello sbagliato).

| Giro | Problemi distinti | Su strade principali | Auto sotto/sopra l'asfalto | Salti |
|---|---|---|---|---|
| Primo | 3.251 | 106 | 60 | 27 |
| Ultimo | 1.076 (152 solo atterraggi bruschi) | 33 | 40 | 15 |

Gli urti rimasti sono quasi tutti strisciate nei vicoli dei centri storici, dove i muri sono
davvero al bordo della strada.

## Pilota addestrato (agente che impara a guidare)

Una rete neurale piccola (41 ingressi, due strati da 96, 2 uscite: sterzo e gas/freno; 64 kB) che
guida "da A a B nel traffico, rispettando corsie e semafori". Nel gioco:

- **Pilota automatico** (`P`, con una destinazione scelta sulla mappa): guida la rete fino alla
  destinazione del navigatore; toccando sterzo, gas o freno si riprendono i comandi. Prova nel gioco
  (Seregno, traffico 35): 3 destinazioni su 3 raggiunte (da 1 a 1,9 km), nessun urto, 35-41 km/h.
- **Volanti**: quando seguono il navigatore lungo le strade (e quando ti vedono ma sono ancora oltre
  35 m) guida la rete; a sirena accesa una seconda rete allenata apposta per gli **inseguimenti
  veloci** (vedi sotto). Speronamento e intercetto da vicino restano quelli di prima.
- **Avvicinamento da lontano**: in inseguimento la volante nasce sulla strada che porta davvero a te
  (fra 6 punti si sceglie quello con il percorso più diretto, non uno a 1 km di giri); lontano
  (oltre 110 m) scorre lungo il percorso alla velocità permessa dalle curve, agganciata alla corsia
  vera, alla stessa velocità della guida vicina; se resta incastrata più volte, qualche secondo di
  scorrimento la sblocca. Con il giocatore fermo le volanti arrivano in circa 25 s (prima circa 80).

**Come è fatta** (`src/agent/`, `tools/agent/`):

1. **Ambiente** (`src/agent/env.js`): stessa fisica, strade, traffico e semafori del gioco, senza
   disegnare (circa 1.100 passi al secondo per processo, oltre 100 volte il tempo reale). Partenza su
   una via vera, destinazione a 300-1.200 m, percorso del navigatore appoggiato sulla corsia di
   destra delle vie dettagliate con i semafori lungo il percorso. Osservazioni: velocità, scarto dalla
   corsia, 10 punti del percorso fino a 90 m, limiti, veicolo davanti, prossimo semaforo, 7 raggi
   contro edifici e veicoli, distanza dall'arrivo. Ricompensa: metri percorsi; penalità per scarto,
   sterzate brusche, eccesso di velocità, sfregamenti, rossi, urti e uscite di strada.
2. **Imitazione** (DAgger, `node tools/agent/train.mjs dagger`): la rete impara dal pilota scritto a
   mano (il "maestro": inseguimento del percorso, velocità per le curve, distanza dal veicolo davanti,
   arresto al rosso), guidando sempre più da sola mentre il maestro corregge. 7 giri, 315.000 esempi
   su Monza, Seregno e Giussano (3 processi in parallelo), circa 12 minuti.
3. **Rinforzo** (PPO, `node tools/agent/train.mjs ppo`): la rete guida da sola e impara da
   ricompense e penalità, restando vicina al maestro. Stabile, ma su una prova lunga non è migliore
   della sola imitazione: nel gioco c'è la rete imitata.
4. **Livello di sicurezza** (`DriveEnv.shield`): sopra la rete, come nei sistemi di guida veri; se c'è
   un rosso (o un giallo a cui si fa in tempo a fermarsi) e la frenata non basta, frena quanto
   serve; frenata d'emergenza se il veicolo davanti è troppo vicino.

**Prova lunga** (stesse partenze e destinazioni, circa 85 percorsi e 90 km ciascuno):

| | arrivi | urti/km | rossi/km | velocità media |
|---|---|---|---|---|
| maestro (scritto a mano) | 77% | 0,06 | 0 | 37 km/h |
| rete imitata | 85% | 0,05 | 0,15 | 39 km/h |
| rete con rinforzo | 85% | 0,05 | 0,17 | 41 km/h |
| **rete imitata + sicurezza (nel gioco)** | **82%** | **0,08** | **0,06** | **38 km/h** |

La rete arriva più spesso del maestro (che resta bloccato più volte); i rossi che restano con il
livello di sicurezza sono gialli diventati rossi mentre l'auto era già troppo vicina per fermarsi.
Pesi in `data/agent/driver.json`, registro dell'allenamento in `data/agent/train.log`.

**Rete degli inseguimenti** (`node tools/agent/train.mjs dagger|refine|eval --pursuit`, pesi in
`data/agent/pursuit.json`): stesso ambiente in modalità inseguimento, sulla volante vera (200 kW,
gomme e freni della polizia). Niente limiti: la velocità voluta (60-160 km/h, a caso per ogni
percorso) prende il posto del limite; al posto del "limite più basso nei prossimi 100 m" la rete
riceve la velocità che le curve dei prossimi 250 m permettono (i punti del percorso arrivano a 90 m,
troppo pochi a 150 km/h). Il maestro prende le curve a 0,62 g e frena a 6,5 m/s²; il rosso si passa
ma rallentando a 50 km/h (chi attraversa non si centra). Si parte dalla rete di guida (corsie,
curve e traffico li sa già): DAgger e affinamento, circa 25 minuti.
Nel gioco: il percorso della volante punta dove sarai tra ~3 s e la rete sa che "l'arrivo" si
muove alla tua velocità (prima frenava per arrivare in fondo al percorso mentre scappavi).

| prova | arrivi | urti/km | km/h medi (voluti 110) |
|---|---|---|---|
| maestro all'inseguimento | 78% | 0,13 | 64 |
| rete dell'inseguimento (circa 100 km) | 82% | 0,08 | 61 |

Inseguimento nel gioco (5 stelle, tu a 110 km/h con curve a 0,6 g, 2 volanti partite 40 e 80 m
dietro, 4 fughe per zona):

| | entro 75 m | distanza media | urti delle volanti |
|---|---|---|---|
| Seregno, rete dell'inseguimento | 53% del tempo | 230 m | 2 |
| Seregno, guida di prima | 37% | 297 m | 7 |
| Monza, rete dell'inseguimento | 27% | 344 m | 1 |
| Monza, guida di prima | 18% | 418 m | 4 |

In rettilineo si scappa ancora (le volanti hanno la potenza commisurata alla tua auto): in curva e
nel traffico ora ti restano attaccate, e senza finire contro i muri.

## Fluidità: niente blocchi al tramonto e durante il caricamento

- **Shader**: con il bagliore attivo (qualità media e alta) ogni fotogramma passa dal composer,
  di giorno con il bagliore spento. Prima al tramonto si passava dal disegno diretto al composer e
  tutti gli shader della scena si ricompilavano (47 nella prova a Monza: un blocco di secondi).
  A fine caricamento si precompilano anche gli oggetti che compaiono solo di notte (aloni dei
  lampioni, fasci dei fari, pioggia), i passaggi del bagliore e la variante senza ombre che la
  qualità automatica può attivare. Il numero di luci in scena è fisso (volanti, fuggitivi e auto
  lasciate usano solo fanali emissivi): ogni luce in più o in meno ricompilava tutti i materiali.
  Prova (Monza, giorno→notte e 1,2 km di guida): shader nuovi da 47 al tramonto a 0, in guida da 31 a 2.
- **Costruzione delle tessere a passi**: segnaletica, muri e recinzioni e l'unione finale delle
  geometrie (normali calcolate a blocchi) sono generatori che si fermano quando il fotogramma ha
  esaurito il suo tempo. Prova su quattro zone caricate da zero: fotogrammi oltre 40 ms da 72 a 3,
  il 99% sotto 22 ms (prima 66 ms), il più lento 43 ms (prima 132).

### Frame rate (meno lavoro per la scheda video)

Misure a Monza centro, mezzogiorno, traffico 60%: triangoli e chiamate di disegno per fotogramma.

| Qualità | prima | dopo |
|---|---|---|
| Media | 4,9 milioni di triangoli, 706 chiamate | 2,6 milioni, 553 chiamate |
| Alta | 6,3 milioni, 914 chiamate | 4,0 milioni, 798 chiamate |

- **Auto del traffico e parcheggiate**: si disegnano solo le istanze in uso (prima ogni posto,
  anche vuoto, passava per la scheda video) e oltre 60-75 m una scocca leggera (circa un quarto dei
  triangoli, ruote a 8 lati) che non proietta ombra.
- **Ombre**: le proiettano solo le tessere a ridosso dell'area delle ombre (180 m attorno al
  giocatore): i triangoli nella mappa delle ombre sono scesi da 2,7 milioni a meno di 0,5.
- **Dettagli per distanza**: segnaletica, arredo, percorsi, cancelli, segnaletica orizzontale e i
  dettagli a livello strada degli edifici (tende, cornicioni, portici) si nascondono oltre 350/500/750 m
  (bassa/media/alta); oltre 700 m i boschi si diradano (istanze in ordine casuale), gli alberi vicini
  usano la chioma piena solo entro ~300 m.
- **Di giorno si disegna direttamente sullo schermo**; l'immagine intermedia del bagliore serve
  solo di notte (gli shader di entrambe le strade si preparano al caricamento, niente blocchi al tramonto).
- Risoluzione di disegno predefinita 1× in media e 1,5× in alta (prima 1,25× e 2× sugli schermi ad alta
  densità); la qualità automatica ora punta ai 30 fps (sotto spegne le ombre, poi scende fino al 70%).
- Mappa d'ambiente dei riflessi rigenerata al massimo ogni 4 s (prima ogni secondo).

## Sviluppo

```bash
npm install
npm run build     # src/*.js -> dist/game.js
npm run watch
```

| File | Ruolo |
|---|---|
| `src/data.js` | caricamento dati compressi (funziona anche da file://), proiezione |
| `src/terrain.js` | altimetria e copertura del suolo a tessere, panoramica, mesh del terreno |
| `src/roads.js` | rete stradale caricata a tessere (e rete del navigatore), corsie, quote/ponti, marciapiedi, segnaletica orizzontale, percorsi, muri |
| `src/roadprep.js` | preparazione della rete completa (solo per `tools/bake.mjs`) |
| `tools/bake.mjs` | taglio dei dati a tessere per il gioco |
| `src/buildings.js` | edifici estrusi, facciate, tetti |
| `src/signs.js` | atlante dei segnali italiani, semafori, cartelli da OSM, indicazioni, lampioni |
| `src/vegetation.js` | alberi |
| `src/vehicle.js` / `src/cars.js` | fisica e modelli delle auto |
| `src/traffic.js` | traffico AI, precedenze, auto parcheggiate |
| `src/pedestrians.js` | comportamento dei pedoni |
| `src/vendor/city/` | modelli di veicoli, pedoni e arredo urbano (da donmutti/city) |
| `src/router.js` | navigatore (A*) e indicazioni |
| `src/maps.js` | minimappa e mappa completa |
| `src/world.js` | streaming delle tessere, laghi, etichette |
| `src/sky.js` | ciclo giorno/notte |
| `src/main.js` | menu, HUD, telecamere, ciclo di gioco |
| `tools/dbgt.py` | lettura dei pacchetti DBGT di Regione Lombardia |
| `tools/dbgt_solo_edifici.py` | riduce un pacchetto DBGT a file compatti (< 28 MB) con edifici e altimetria dell'area |
| `src/gates.js` | cancelli, sbarre e recinzioni |
| `src/plane.js` | aereo da turismo: modello, fisica di volo, strumenti |

## Licenze dei dati

- Texture di asfalto, porfido e marciapiedi (`data/tex/road_*`) e facciate: Poly Haven, **CC0**
  (vedi `data/tex/CREDITS.md`).
- Personaggi stilizzati (`data/char/people.js`): "Ultimate Animated Character Pack" di Quaternius, **CC0**
  (`data/char/LICENSE-Quaternius-UACP.txt`).
- Auto stilizzate (`data/cars_soft/`): "Car Kit" di Kenney, **CC0** (`data/cars_soft/CREDITS.md`).
- Alberi vicini (`data/veg/trees.js`): "Ultimate Nature Pack" di Quaternius, **CC0**
  (`data/veg/LICENSE-Quaternius-Nature.txt`).
- Fuoco (`src/fire.js`), codice riscritto da zero, nessun file copiato:
  - la tecnica delle fiamme cartoon viene dai "Toon Fire Shaders" di Emma Prats
    (github.com/EmmaPrats/Toon-Fire-Shaders); la repository non indica una licenza, quindi qui c'e' solo
    l'idea, con un grazie all'autrice;
  - lo schema delle particelle calcolate sulla scheda video viene da "threejs-vfx"
    (github.com/majidmanzarpour/threejs-vfx, licenza **MIT**, © mohamedachrefelouafi).

- Edifici, alberi, filari, recinzioni, muri, manufatti e quote di dettaglio (`data/`, ricavati da `dbgt/`):
  DBGT © Regione Lombardia – [Geoportale della Lombardia](https://www.geoportale.regione.lombardia.it/),
  licenza [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.it). I dati sono stati
  semplificati e rielaborati per il gioco: geometrie ridotte, quote ricampionate, classi raggruppate.
- Cartografia © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL.
- Altimetria: Terrarium tiles (Mapzen / AWS Open Data Registry; fonti SRTM, EU-DEM e altre).
