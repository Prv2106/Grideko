# Grideko — PRD v3

## Visione
Grideko è un'app desktop gratuita e local-first per progettare i raccoglitori di carte collezionabili: Pokémon, Magic: The Gathering, Yu-Gi-Oh! e carte caricate a mano. La collezione resta sul computer dell'utente. La rete si usa solo quando l'utente la richiede.

## Utenti
Collezionisti che vogliono pianificare la disposizione delle carte nelle tasche di un raccoglitore, tenere traccia del valore indicativo e stampare o condividere le pagine in PDF.

## Requisiti funzionali
- **FR-1 Raccoglitori:** creare, rinominare ed eliminare raccoglitori. Le pagine hanno una griglia configurabile (3×3, 4×3…) e il fronte/retro.
- **FR-2 Libreria:** caricare immagini locali, ritagliarle, organizzarle in cartelle, ripristinare quelle eliminate di recente.
- **FR-3 Ricerca online:** cercare carte per gioco e lingua tramite TCGdex (Pokémon), Scryfall (Magic) e YGOPRODeck (Yu-Gi-Oh!), poi aggiungerle alla libreria scaricando l'immagine in locale.
- **FR-4 Prezzi:** aggiornare su richiesta i prezzi indicativi in EUR delle carte aggiunte dalla ricerca. I prezzi manuali non vengono mai sovrascritti.
- **FR-5 PDF:** esportare un raccoglitore in PDF con il marchio Grideko.
- **FR-6 Backup:** esportare e importare ZIP con anteprima e annullamento dell'import.
- **FR-7 Informazioni:** una finestra con le fonti dei dati, la licenza e il disclaimer di non affiliazione.

## Requisiti non funzionali
- **NFR-1 Local-first:** tutte le operazioni locali funzionano offline. I dati stanno in `~/Library/Application Support/Grideko` (macOS), in `%APPDATA%\Grideko` (Windows) o in `~/.config/grideko` (Linux).
- **NFR-2 Sicurezza:** il server ascolta solo su `127.0.0.1` con porta casuale e rifiuta gli Host non loopback. La CSP è restrittiva. Il renderer è sandboxed. I download sono limitati agli host immagine dei provider e i redirect vengono rifiutati.
- **NFR-3 Robustezza:** i dati corrotti falliscono in modo esplicito, senza riparazioni silenziose. Le scritture sono atomiche.
- **NFR-4 Distribuzione:** DMG per macOS (arm64 e x64) e installer NSIS più versione portable per Windows. Le build sono gratuite, senza firma a pagamento.
- **NFR-5 Legale e IP:** niente scraping, niente asset di terzi, niente immagini di carte nel repository, User-Agent onesto. Il disclaimer di non affiliazione è visibile in app e nel README. Dettagli in `docs/LEGAL.md`.

## Fuori ambito (v3)
Account, sincronizzazione cloud, marketplace, acquisti in-app e scraping di siti di prezzi.

## Backlog
- Scomporre `App.jsx` in componenti e hook, e `index.css` per area.
- Firma e notarizzazione macOS quando ci sarà un account Apple Developer.
- Altri giochi tramite nuovi provider con API pubblica.
- Aggiornamento automatico dell'app (electron-updater) con le release GitHub.
