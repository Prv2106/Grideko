# ADR 0005 — Ripiani dello scaffale e foto locali senza prezzo

- **Stato:** accettato
- **Data:** 2026-12-06

## Contesto
Con più giochi nella stessa collezione, un solo scaffale piatto non basta: servono ripiani con un nome. In più, le foto incollate o caricate potevano avere un link e un prezzo manuale, oppure essere "collegate" a una carta online. Il risultato erano prezzi misti (manuali e aggiornati) difficili da distinguere.

## Decisione
- Nuova collezione persistita `shelves: [{ id, name, createdAt }]`, con almeno un ripiano sempre presente. Ogni raccoglitore, anche in `recentlyDeleted`, ha uno `shelfId` esistente; un riferimento rotto fa fallire `normalizeState`.
- `services/shelves.js`: `POST/PUT/DELETE /api/shelves`. Il nome è unico senza distinzione di maiuscole (409). L'ultimo ripiano non si elimina (409). I raccoglitori di un ripiano eliminato passano al primo. `PUT /api/binders/:id/shelf` sposta un raccoglitore; `POST /api/binders` accetta `shelfId`.
- Il backup porta con sé i ripiani. Quello selettivo esporta solo i ripiani usati; l'import li unisce per nome, come le cartelle.
- Una carta è "online" se ha `game` ed `externalId`. Solo le carte online possono avere `cardUrl` e `lowPrice`: per le foto locali il backend risponde 400. `PUT /api/library/:id/link` è rimosso.
- Migrazione 3.1: crea il ripiano "Raccoglitori" e azzera link e prezzo delle carte locali. Prima della prima migrazione, `createStore` salva una copia `binders.pre-3.1.json` accanto al database, una sola volta.

## Conseguenze
- I prezzi visibili vengono tutti dai provider e sono aggiornabili.
- Chi aveva prezzi manuali su foto locali li perde, ma li ritrova nella copia `pre-3.1`.
- Lo scaffale è a tutto schermo (niente sidebar), con lo sfondo stanza renderizzato in Blender (`build/shelf.blend`, scena "GridekoRoom").
