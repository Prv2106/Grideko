# Grideko — PRD v3

## Visione
Grideko è un'app desktop gratuita e local-first per progettare i raccoglitori di carte collezionabili: Pokémon, Magic: The Gathering, Yu-Gi-Oh! e carte caricate a mano. La collezione resta sul computer dell'utente. La rete si usa solo quando l'utente la richiede.

## Utenti
Collezionisti che vogliono pianificare la disposizione delle carte nelle tasche di un raccoglitore, tenere traccia del valore indicativo e stampare o condividere le pagine in PDF.

## Requisiti funzionali
- **FR-1 Raccoglitori:** creare, rinominare ed eliminare raccoglitori. Le pagine hanno una griglia configurabile (3×3, 4×3…) e il fronte/retro. Colore di copertina e colore delle tasche sono personalizzabili; la carta resta più piccola della tasca, come in un raccoglitore vero.
- **FR-2 Libreria:** caricare immagini locali, ritagliarle, organizzarle in cartelle, ripristinare quelle eliminate di recente. Le immagini incollate dagli appunti finiscono nella cartella "Ritagli", creata al primo incolla.
- **FR-3 Ricerca online:** cercare carte per gioco e lingua tramite TCGdex (Pokémon), Scryfall (Magic) e YGOPRODeck (Yu-Gi-Oh!), per nome, espansione (elenco dei set del provider) e numero nel set, anche scritto nella barra ("Charizard 4/102"). Poi aggiungerle alla libreria scaricando l'immagine in locale. Lingue: Pokémon italiano, inglese, giapponese e cinese tradizionale (il cinese semplificato di TCGdex è quasi vuoto e senza immagini, quindi non c'è); Magic inglese, italiano, francese, tedesco e giapponese; Yu-Gi-Oh! solo inglese (YGOPRODeck traduce i nomi ma le immagini e i codici set restano inglesi). I nomi che coincidono con la ricerca vengono per primi. Se nella lingua scelta non c'è niente con immagine, per i Pokémon la ricerca prova prima PokéWallet nella stessa lingua (tramite il relay, ADR 0010; se la sua quota giornaliera è finita lo dice e consiglia di riprovare domani), poi le altre lingue del provider, e dice quale ha usato. Una carta senza immagine nel database si aggiunge lo stesso, con un segnaposto neutro, e tiene link e prezzo: una foto caricata o incollata (⌘V/Ctrl+V) nella finestra della tasca prende il posto del segnaposto.
- **FR-4 Prezzi:** aggiornare su richiesta i prezzi indicativi in EUR delle carte aggiunte dalla ricerca (per Pokémon il trend Cardmarket del prodotto, che copre tutte le lingue della stessa edizione e tutte le condizioni; senza prezzo si vede "n.d."). Ogni carta online riceve un link di ricerca per verificare l'inserzione. Solo queste carte hanno link e prezzo; le foto caricate o incollate sono solo "cartoncino".
- **FR-5 PDF:** esportare un raccoglitore in PDF con il marchio Grideko.
- **FR-6 Backup:** esportare e importare ZIP con anteprima e annullamento dell'import.
- **FR-7 Informazioni:** una finestra con le fonti dei dati, la licenza e il disclaimer di non affiliazione.
- **FR-8 Scaffale:** all'avvio i raccoglitori sono dorsi su una libreria a tutto schermo, in una stanza. La libreria ha ripiani con un titolo (es. "Pokémon", "Yu-Gi-Oh!"): si aggiungono, rinominano ed eliminano, e un dorso si trascina da un ripiano all'altro. Un clic estrae il raccoglitore, apre la cerniera e mostra la vista attuale.
- **FR-10 Feedback:** dal pulsante "Feedback" dello scaffale o dalle Impostazioni il tester scrive cosa è successo, allega fino a 15 screenshot (scelti, trascinati o incollati) e, se vuole, la sua email. Le immagini sono ricodificate in JPEG, i link nel testo arrivano disattivati; la segnalazione passa da un relay che la spedisce allo sviluppatore (ADR 0009).
- **FR-9 Impostazioni:** una finestra raccoglie lingua dell'interfaccia (inglese o italiano, ADR 0006), tema, scaffale all'avvio, animazioni, musica di sottofondo (pianoforte generato, spenta di default; tutto in `localStorage`), feedback, backup ed eliminati di recente. La sidebar mostra solo la lista dei raccoglitori, con le azioni nel menu ⋯.

## Requisiti non funzionali
- **NFR-1 Local-first:** tutte le operazioni locali funzionano offline. I dati stanno in `~/Library/Application Support/Grideko` (macOS), in `%APPDATA%\Grideko` (Windows) o in `~/.config/grideko` (Linux).
- **NFR-2 Sicurezza:** il server ascolta solo su `127.0.0.1` con porta casuale e rifiuta gli Host non loopback. La CSP è restrittiva. Il renderer è sandboxed. I download sono limitati agli host immagine dei provider e i redirect vengono rifiutati.
- **NFR-6 Prestazioni:** griglie e tasche usano miniature da 400 px generate localmente (originali fino a 12 MB). La ricerca nella libreria non ridisegna l'intera app. Lo sfondo anima solo `transform` e rispetta "Riduci movimento". Sfogliata e apertura dallo scaffale animano solo `transform`/`opacity`, e l'apertura mostra la vera prima pagina del raccoglitore; i faretti dello scaffale girano solo con le animazioni attive; la sfogliata parte dopo aver decodificato le miniature della pagina nuova.
- **NFR-3 Robustezza:** i dati corrotti falliscono in modo esplicito, senza riparazioni silenziose. Le scritture sono atomiche.
- **NFR-4 Distribuzione:** DMG per macOS (arm64 e x64) e installer NSIS più versione portable per Windows. Le build sono gratuite, senza firma a pagamento. Su macOS l'installazione si fa con un solo comando (`scripts/install-mac.sh`, ADR 0012). L'app avvisa delle nuove versioni (controllo su GitHub Releases, disattivabile); su macOS le installa con "Riavvia per aggiornare" (ADR 0013).
- **NFR-5 Legale e IP:** niente scraping, niente asset di terzi, niente immagini di carte nel repository, User-Agent onesto. Il disclaimer di non affiliazione è visibile in app e nel README. Dettagli in `docs/LEGAL.md`.

## Fuori ambito (v3)
Account, sincronizzazione cloud, marketplace, acquisti in-app e scraping di siti di prezzi.

## Backlog
- Continuare a scomporre `App.jsx` (export/import, intestazione) e `index.css` per area.
- Generazione PDF in un worker; tasche focalizzabili da tastiera e focus trap nelle modali.
- Firma e notarizzazione macOS quando ci sarà un account Apple Developer.
- Altri giochi tramite nuovi provider con API pubblica.
- Installazione in-app degli aggiornamenti su Windows (oggi l'app avvisa e apre la pagina della release; su macOS c'è "Riavvia per aggiornare", ADR 0013).
