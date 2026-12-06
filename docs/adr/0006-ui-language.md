# ADR 0006 — Lingua dell'interfaccia (inglese e italiano) e prezzo trend

- **Stato:** accettato
- **Data:** 2026-12-06

## Contesto
L'interfaccia era solo in italiano, con i testi scritti direttamente nei componenti. Il README e le demo sono in inglese e servono utenti non italiani. Inoltre il prezzo Pokémon usato (`cardmarket.low`) poteva venire da un'inserzione in un'altra lingua (es. coreana per una carta giapponese).

## Decisione
- `frontend/src/i18n/`: dizionari piatti `it.json` ed `en.json` e un modulo `index.js` senza dipendenze. `t(key, vars)` interpola `{name}` e **lancia un errore** se la chiave manca.
- La lingua è salvata in `localStorage` `grideko.language`. Il valore iniziale viene da `navigator.language`: `it*` dà italiano, tutto il resto inglese. Si cambia da Impostazioni → Aspetto. `main.jsx` rimonta `App` al cambio lingua.
- `locale()` (`it-IT` / `en-GB`) formatta gli importi in euro.
- Un test verifica che le lingue abbiano le stesse chiavi e gli stessi segnaposto. I test girano in italiano (`src/test/setup.js`).
- I messaggi d'errore del backend restano in inglese e compaiono in coda ai toast.
- Prezzo Pokémon: `pricing.cardmarket.trend` al posto di `low`. Il prezzo è per prodotto: copre tutte le lingue della stessa edizione e tutte le condizioni, e la UI lo spiega. Le carte online ricevono un link di ricerca Google (nome, set, numero, lingua, "cardmarket") per verificare l'inserzione giusta.
- `scripts/demo-data.mjs` crea una collezione demo in una cartella vuota (mai `data/`). Con `--real` usa carte vere dalla ricerca online: i media fatti così restano fuori dal repository e vanno su GitHub come allegati.

## Conseguenze
- Aggiungere una lingua richiede solo un nuovo JSON e una voce in `LANGUAGES`.
- La cartella "Ritagli" prende il nome nella lingua attiva: cambiando lingua se ne può creare una seconda.
- Il cambio lingua chiude la finestra Impostazioni (rimontaggio di `App`).
