# ADR 0013 — Aggiornamento in-app su macOS senza firma Apple

- **Stato:** accettato
- **Data:** 2026-12-09

## Contesto
L'ADR 0012 avvisa delle nuove versioni e apre la pagina della release. L'utente vuole un pulsante "Riavvia per aggiornare". electron-updater su macOS usa Squirrel.Mac, che accetta solo app firmate con Developer ID: Grideko ha firma ad-hoc (ADR 0001).

## Decisione
- La CI pubblica anche `Grideko-<arch>-mac.zip` (`build.mac.target` con `zip`, `build.mac.artifactName`).
- `GET /api/updates` risponde `installable: true` se c'è una versione nuova, se esiste lo zip per l'architettura e se `config.updater` è presente. Il desktop (`desktop/updater.js`) lo inietta solo nell'app Mac impacchettata, quando il bundle sta in una cartella scrivibile, non su un DMG montato e non in App Translocation.
- `POST /api/updates/install` riscarica i dati della release e accetta solo URL `https://github.com/Prv2106/Grideko/releases/download/`. Scarica lo zip, rifiuta dimensioni anomale e confronta lo SHA-256 con il `digest` che GitHub calcola per l'asset (`digest` assente: 502). Poi `updater.stage` estrae lo zip con `ditto` e controlla che contenga l'app. Solo dopo la risposta 202, `updater.restart` avvia uno script staccato e chiude l'app. Lo script aspetta la chiusura, sposta il vecchio bundle in `.old`, copia il nuovo (se la copia fallisce rimette il vecchio) e riapre l'app.
- I file scaricati da Node non hanno la quarantena, quindi Gatekeeper non blocca l'aggiornamento.
- Windows e le copie Mac che non possono sostituirsi mantengono il pulsante "Scarica" verso la pagina della release.

## Alternative scartate
- **electron-updater con Squirrel.Mac:** richiede Developer ID (99 USD all'anno).
- **electron-updater su Windows:** aggiunge una dipendenza e non è verificabile senza un PC Windows. Si valuterà in seguito.

## Conseguenze
- L'integrità dipende da HTTPS e dal digest di GitHub: protegge dai download corrotti, non da un account GitHub compromesso. Per questo l'account deve avere l'autenticazione a due fattori.
- Per gli account non amministratori l'app sta in `~/Applications` (script di installazione), che è scrivibile.
- I file temporanei stanno in `<dataDir>/update/` e vengono rimossi a ogni tentativo e dopo lo scambio.
