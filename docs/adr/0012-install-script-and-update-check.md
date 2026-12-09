# ADR 0012 — Installazione macOS con un comando e controllo aggiornamenti

- **Stato:** accettato
- **Data:** 2026-12-09

## Contesto
L'app non è notarizzata (ADR 0001). Un DMG scaricato dal browser riceve la quarantena e Gatekeeper ne blocca il primo avvio: finora l'utente doveva lanciare `xattr` e `open` nel Terminale, sapendo prima se il Mac è Apple Silicon o Intel. Chi aveva già l'app non sapeva quando usciva una versione nuova.

## Decisione
- **macOS:** `scripts/install-mac.sh`, caricato dalla CI su ogni release, si lancia con un solo comando incollato nel Terminale: `curl -fsSL https://github.com/Prv2106/Grideko/releases/latest/download/install-mac.sh | bash`. Lo script riconosce l'architettura, scarica `Grideko-<arch>.dmg` (`build.dmg.artifactName`), installa in `/Applications` (o in `~/Applications` senza diritti di amministratore) e avvia l'app. curl non imposta la quarantena, quindi Gatekeeper non blocca l'app. Resta documentata la strada senza Terminale ("Apri comunque").
- **Controllo aggiornamenti:** `GET /api/updates` chiede a GitHub l'ultima release pubblicata e la confronta con la versione dell'app. La UI lo chiama una volta per avvio se `grideko.updateCheck` è attivo (default on, interruttore in Impostazioni). Se c'è una versione nuova, un toast persistente offre "Scarica", che apre la pagina della release. A ogni avvio una finestra spiega la chiamata, con "Non ricordarmelo più" (`grideko.updateNotice`). Un errore di rete viene solo registrato in console: l'app funziona offline.
- **Windows:** per ora niente firma. Il README spiega SmartScreen.

## Alternative scartate
- **Script `.command` o `.pkg` nel DMG:** sono in quarantena come l'app, quindi Gatekeeper li blocca allo stesso modo.
- **Developer ID e notarizzazione:** sono la soluzione pulita, ma costano 99 USD all'anno. Restano nel backlog.
- **electron-updater su macOS:** Squirrel.Mac rifiuta le app con firma ad-hoc. L'installazione in-app dell'aggiornamento è una decisione separata, ancora aperta.

## Conseguenze
- È una nuova chiamata di rete all'avvio verso `api.github.com`: è dichiarata in `docs/LEGAL.md`, nella schermata Info e nell'avviso di avvio, ed è disattivabile.
- I nomi dei DMG non contengono più la versione: `Grideko-arm64.dmg` e `Grideko-x64.dmg`.
- Lo script funziona solo con una release pubblicata, non con una bozza.
