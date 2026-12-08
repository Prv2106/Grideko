# ADR 0011 — Link della carta senza nome del marketplace

- **Stato:** accettato
- **Data:** 2026-12-08
- **Sostituisce in parte:** ADR 0006 (link di ricerca delle carte online)

## Contesto
ADR 0006 dava alle carte online un link di ricerca web con nome, set, numero, lingua e la parola "cardmarket". Era un uso descrittivo e lecito, ma legava l'app a un marketplace di cui non è partner: chi clicca vede il nome di un marchio di terzi scritto dall'app.

## Decisione
`cardSearchUrl` (`frontend/src/utils/cards.js`) cerca solo nome, set, numero e lingua della carta, senza nomi di marketplace. Il prezzo resta il trend di Cardmarket fornito dai provider, citato come fonte nel tooltip.

## Conseguenze
- La ricerca è neutrale: i risultati possono portare a qualunque negozio o database, non per forza alla pagina del prezzo.
- Le carte aggiunte prima tengono il link salvato (è un dato dell'utente, modificabile in "Modifica carta").
