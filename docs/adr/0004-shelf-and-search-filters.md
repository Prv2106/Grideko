# ADR 0004 — Scaffale d'ingresso e ricerca per set e numero

- **Stato:** accettato
- **Data:** 2026-12-06

## Contesto
La ricerca solo per nome non basta per trovare una stampa precisa (es. Charizard 4/102 della collezione Celebrations), e la schermata d'ingresso non mostrava la collezione in modo riconoscibile.

## Decisione
- I provider espongono `sets(ctx, language)` → `[{ id, name }]` e `search(ctx, { name, setId, number }, language)`. Il numero è filtrato anche lato server con `matchesNumber`, perché i formati differiscono (TCGdex `CC002`, YGOPRODeck `LOB-005`) e il filtro numero di TCGdex non è esatto. TCGdex filtra il set con `set.id=eq:<id>`.
- `GET /api/cards/sets` e i parametri `set`/`number` di `GET /api/cards/search`. La risposta della ricerca include `withoutImage`: le carte senza immagine nel database non si possono aggiungere, ma l'utente deve sapere che esistono.
- Lo scaffale è HTML/CSS (dorsi con il colore reale del raccoglitore) e l'animazione usa la Web Animations API solo su `transform` e `opacity`. Le texture realistiche sono render nostri fatti in Blender e salvati in `frontend/public/shelf/`; il file `.blend` sorgente sta in `build/`. Nessun asset di terzi.
- `pocketColor` è un campo obbligatorio del raccoglitore; i dati precedenti ricevono il default con una migrazione in `normalizeState`.

## Conseguenze
- Un nuovo provider deve implementare anche `sets()`.
- Lo scaffale si può disattivare da Impostazioni; "Riduci movimento" salta l'animazione.
