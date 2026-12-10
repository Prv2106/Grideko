<p align="center">
  <img src="build/grideko_logo.jpeg" alt="Logo di Grideko" width="160">
</p>

<h1 align="center">Grideko</h1>

<p align="center"><a href="README.md">English</a> · <b>Italiano</b></p>

<p align="center">Progetta i tuoi raccoglitori di carte collezionabili pagina per pagina, poi stampali o condividili in PDF.</p>

Grideko è un'app desktop gratuita e open source per macOS e Windows. Funziona con le carte Pokémon, Magic: The Gathering e Yu-Gi-Oh!, o con qualsiasi carta che scansioni o fotografi tu. La collezione resta sul tuo computer: l'app va online solo quando cerchi una carta o aggiorni i prezzi.

L'interfaccia è in inglese e in italiano; si cambia in **Impostazioni → Lingua**.

<p align="center">
  <img src="docs/media/demo.webp" alt="Demo di Grideko: lo scaffale con i faretti, l'apertura di un raccoglitore, la sfogliata e la modifica di una tasca" width="800">
</p>

<sub>La demo usa carte segnaposto inventate, create da <code>scripts/demo-data.mjs</code>.</sub>

## Funzioni

**Uno scaffale per i raccoglitori.** Grideko si apre su uno scaffale con i raccoglitori su ripiani titolati. Trascina i raccoglitori tra i ripiani, scegli il colore della copertina e delle tasche, e aprine uno per sfogliarlo.

<!-- MEDIA: shelf.png -->

**Raccoglitori che sembrano raccoglitori.** Griglie da 2×2 a 4×3 e oltre, fronte e retro delle pagine, animazione della sfogliata e carte che occupano più tasche (carte larghe o jumbo).

<!-- MEDIA: binder.png -->

**Una libreria di carte accanto al raccoglitore.** Cartelle, ordinamento, una casella di ricerca e trascinamento dalla libreria in qualsiasi tasca.

<!-- MEDIA: workspace.png -->

**Ricerca online.** Trova le carte per nome, espansione o numero tramite TCGdex (Pokémon, con PokéWallet per le carte di cui TCGdex non ha l'immagine), Scryfall (Magic) e YGOPRODeck (Yu-Gi-Oh!). Le immagini si scaricano una volta e restano sul tuo computer.

<!-- MEDIA: search.png -->

**Tasche personalizzabili.** Ritaglia e ingrandisci l'immagine, aggiungi un link e guarda il prezzo.

<!-- MEDIA: pocket.png -->

**Prezzi su richiesta.** Prezzi indicativi in EUR, aggiornati solo quando lo chiedi. Per i Pokémon il prezzo è il trend Cardmarket del prodotto, che raggruppa tutte le lingue della stessa edizione e tutte le condizioni: prendilo come riferimento. Ogni carta ha un link di ricerca per controllare l'inserzione esatta. I prezzi scritti a mano non vengono mai sovrascritti.

**Anche le tue foto.** Carica scansioni o foto di qualsiasi carta (carte "cartoncino"). Funzionano ovunque tranne nell'aggiornamento prezzi.

**PDF e backup.** Esporta un raccoglitore in PDF, e salva o ripristina tutto con un backup ZIP, con anteprima e annullamento dell'importazione.

<!-- MEDIA: settings.png -->

## Installazione

Ogni versione è nella pagina [Releases](https://github.com/Prv2106/Grideko/releases).

### macOS

Grideko non è notarizzato da Apple (serve un account sviluppatore a pagamento), quindi un DMG scaricato dal browser viene bloccato al primo avvio. Il comando di installazione qui sotto evita il blocco e sceglie da solo la build giusta per il tuo Mac (Apple Silicon o Intel).

1. Apri il **Terminale**: premi `⌘ Spazio`, scrivi `Terminale`, premi Invio.
2. Incolla questa riga e premi Invio:

   ```bash
   curl -fsSL https://github.com/Prv2106/Grideko/releases/latest/download/install-mac.sh | bash
   ```

3. Grideko si apre da solo. Da quel momento aprilo dal Launchpad o da Applicazioni come ogni altra app.

Il comando scarica l'ultimo DMG dalle Releases di questo repository, copia `Grideko.app` in `/Applications` (o in `~/Applications` se il tuo account non è amministratore) e lo avvia. Non cambia nient'altro nel sistema; puoi leggerlo in [`scripts/install-mac.sh`](scripts/install-mac.sh). Per aggiornare, esegui di nuovo lo stesso comando.

#### Senza il Terminale

1. Scarica `Grideko-arm64.dmg` (Apple Silicon: M1 o successivi) o `Grideko-x64.dmg` (Intel). Non sei sicuro? Menu Apple → **Informazioni su questo Mac**: "Chip Apple M…" vuol dire arm64, "Processore Intel" vuol dire x64.
2. Apri il DMG e trascina **Grideko** in **Applicazioni**.
3. Apri Grideko. macOS dice che non può verificare l'app: clicca **Fine** (non "Sposta nel Cestino").
4. Vai in **Impostazioni di Sistema → Privacy e sicurezza**, scorri in basso e clicca **Apri comunque**, poi conferma con la password. Il pulsante compare solo per circa un'ora dopo l'avvio bloccato.

#### Problemi comuni

- **"Grideko è aperto: chiudilo"**: l'installer non sostituisce un'app in esecuzione. Chiudi Grideko (`⌘ Q`) ed esegui di nuovo il comando.
- **"Grideko è danneggiato e non può essere aperto"**: l'app è stata installata da un download del browser. Esegui il comando di installazione qui sopra, oppure togli tu il flag di quarantena:

  ```bash
  xattr -dr com.apple.quarantine /Applications/Grideko.app
  ```

- **L'app non compare**: Grideko apre una finestra alla volta. Se una vecchia finestra è nascosta, chiudila dal Dock e riapri l'app.

### Windows

1. Scarica `Grideko-Setup-<versione>.exe` (installer, consigliato) o `Grideko-<versione>.exe` (portable, parte senza installazione).
2. Grideko non è ancora firmato, quindi SmartScreen può dire "Windows ha protetto il PC". Clicca **Ulteriori informazioni**, poi **Esegui comunque**.
3. Nell'installer scegli la cartella e completa. Grideko compare nel menu Start.

Se Windows blocca ancora il file, clic destro → **Proprietà** → spunta **Annulla blocco** → **OK**, poi riaprilo.

### Aggiornamenti

All'avvio Grideko chiede a GitHub se è uscita una versione più nuova. Se c'è, compare un avviso. Su macOS clicca **Riavvia per aggiornare**: Grideko scarica la nuova versione, la verifica, si sostituisce e si riapre. Su Windows, o se l'app Mac parte direttamente dal DMG o dalla cartella Download, il pulsante **Scarica** apre invece la pagina della release (su macOS puoi anche rieseguire il comando di installazione). Il controllo non invia nulla su di te o sulla tua collezione, e puoi disattivarlo in **Impostazioni → Aggiornamenti**.

### Dove stanno i dati

- macOS: `~/Library/Application Support/Grideko`
- Windows: `%APPDATA%\Grideko`

Fai un backup di quella cartella, oppure usa **Impostazioni → Backup → Esporta** nell'app.

### Disinstallazione

Elimina l'app (macOS: trascina `Grideko.app` da Applicazioni al Cestino; Windows: **Impostazioni → App**). La collezione resta nella cartella dati qui sopra. Per cancellare anche quella, esporta prima un backup, poi:

```bash
# macOS. Cancella per sempre raccoglitori, libreria e immagini delle carte.
rm -rf ~/Library/Application\ Support/Grideko
```

## Sviluppo

Serve Node.js 22 o successivo.

```bash
npm install
npm run dev        # backend su :3001, Vite su :5173
npm run app        # avvia l'app Electron in locale
npm test && npm run build && npm run check
npm run dist:mac   # pacchetti macOS in ~/Grideko-release
```

I pacchetti Windows li genera GitHub Actions quando si pubblica un tag `v*`.

Lo stack è React 18 con Vite per l'interfaccia ed Express per l'API locale, con lo stato in JSON e le immagini come file. Electron li esegue entrambi dentro l'app, solo su `127.0.0.1`. Le note di progetto sono in [docs/PRD.md](docs/PRD.md) e [docs/adr](docs/adr).

Per provare l'app con una collezione demo, senza toccare i tuoi dati:

```bash
npm run build
node scripts/demo-data.mjs /tmp/grideko-demo 3999
```

Poi apri l'indirizzo stampato. La demo predefinita usa carte inventate; `--real` aggiunge carte vere tramite la ricerca online, e i media creati così non vanno committati (vedi [docs/LEGAL.md](docs/LEGAL.md)).

### Contribuire alle traduzioni

I testi dell'interfaccia sono in `frontend/src/i18n/en.json` e `it.json`. Per aggiungere una lingua copia `en.json` in un nuovo file (per esempio `es.json`), traduci i valori e registrala in `LANGUAGES` in `frontend/src/i18n/index.js`. `npm test` controlla che ogni lingua abbia le stesse chiavi e gli stessi segnaposto.

## Note legali

Grideko è un progetto indipendente. Non è affiliato, sponsorizzato né approvato da The Pokémon Company, Nintendo, Creatures, GAME FREAK, Wizards of the Coast, Konami o Cardmarket. Nomi, immagini e marchi delle carte appartengono ai rispettivi proprietari. La demo qui sopra mostra carte segnaposto inventate; nessuna immagine di carte vere fa parte di questo repository.

I dati delle carte di TCGdex sono sotto licenza CC BY-SA 4.0. Grideko non fa scraping di siti web; usa le API pubbliche elencate sopra. Vedi [docs/LEGAL.md](docs/LEGAL.md) e [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Licenza

[MIT](LICENSE)
