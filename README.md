# Grideko

Progetta i raccoglitori delle tue carte collezionabili (Pokémon, Magic: The Gathering, Yu-Gi-Oh! o carte caricate a mano), poi stampali o condividili in PDF. È un'app desktop gratuita e open source, e tutti i dati restano sul tuo computer.

## Funzioni
- Raccoglitori con griglie configurabili, fronte e retro.
- Libreria di carte con cartelle, ritaglio e cestino.
- Ricerca online tramite TCGdex, Scryfall e YGOPRODeck.
- Prezzi indicativi aggiornati su richiesta.
- Export PDF e backup ZIP.

## Installazione
Scarica l'ultima versione dalla pagina [Releases](https://github.com/Prv2106/Grideko/releases).

### macOS
1. Apri il `.dmg` (arm64 per Apple Silicon, x64 per Intel) e trascina Grideko in Applicazioni.
2. L'app non è notarizzata da Apple. Al primo avvio vai in **Impostazioni di Sistema → Privacy e sicurezza** e scegli **Apri comunque**. In alternativa:
   ```bash
   xattr -dr com.apple.quarantine /Applications/Grideko.app
   ```

### Windows
Usa l'installer `Setup` oppure la versione `portable`. Se SmartScreen mostra un avviso, scegli **Ulteriori informazioni → Esegui comunque**.

I dati si trovano in `~/Library/Application Support/Grideko` (macOS) o in `%APPDATA%\Grideko` (Windows).

## Sviluppo
Serve Node.js 22 o superiore.
```bash
npm install
npm run dev        # backend :3001 + Vite :5173
npm run app        # app Electron locale
npm test && npm run build && npm run check
npm run dist:mac   # pacchetti in ~/Grideko-release
```
I pacchetti Windows si generano con GitHub Actions al push di un tag `v*`.

## Note legali
Grideko è un progetto indipendente. Non è affiliato, sponsorizzato o approvato da The Pokémon Company, Nintendo, Creatures, GAME FREAK, Wizards of the Coast, Konami o Cardmarket. Nomi, immagini delle carte e marchi appartengono ai rispettivi titolari. I dati di TCGdex sono distribuiti con licenza CC BY-SA 4.0. Vedi [docs/LEGAL.md](docs/LEGAL.md) e [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Licenza
[MIT](LICENSE)
