# ADR 0008 — Scaffale "Galleria", controlli di vetro, nomi neutri

- **Stato:** accettato
- **Data:** 2026-12-07

## Contesto
Lo scaffale in legno (render `room.webp`) non convinceva; tra i prototipi è stata scelta la "Galleria": una stanza scura con faretti. Inoltre il codice usava nomi e font legati a un produttore di sistemi operativi (`-apple-system`, "SF Pro", il nome commerciale "liquid glass"), che un progetto open source multipiattaforma non deve richiamare.

## Decisione
- **Galleria.** `Shelf.jsx` mostra ripiani di vetro con i raccoglitori di tre quarti. `Spotlights.jsx` disegna tre faretti che seguono il puntatore, si stringono sul raccoglitore sotto il cursore e spazzano il muro quando il puntatore è fermo; la logica è pura in `utils/spots.js`. Con animazioni spente o "riduci movimento" le luci restano ferme e saltano sul raccoglitore puntato, senza ciclo `requestAnimationFrame`.
- **Apertura.** Il raccoglitore vola al centro e la copertina si apre sulla sua vera prima pagina: stesse tasche, carte e ritagli della vista raccoglitore, tramite l'helper condiviso `pageCells` in `utils/slots.js`.
- **Controlli di vetro.** Pulsanti a pillola trasparenti; in Chromium un unico filtro SVG `#control-refract` in `index.html` li fa rifrangere. Nessuna libreria.
- **Musica.** Un pianoforte generato dal vivo con Web Audio (`utils/piano.js`): progressione fissa, melodia casuale a piccoli passi, nessuna registrazione. Spento di default (`grideko.music`).
- **Nomi neutri.** `useLiquidGlass` diventa `useGlass`, le classi `liquid-glass-*` diventano `glass-*`, i font sono `system-ui` e Palatino. Questo ADR aggiorna i nomi citati in ADR 0007; la decisione tecnica di 0007 resta valida.
- **Tasche rosse.** Il preset "rosso" passa dal bordeaux `#991b1b` al rosso chiaro delle buste vere `#e8625c`; `normalizeState` migra una volta i raccoglitori salvati con il vecchio valore.

## Conseguenze
- `frontend/public/shelf/` (render dello scaffale in legno) e `build/shelf.blend` non sono usati dall'interfaccia: restano per una futura skin "legno" selezionabile dal menu.
- Il costo dei faretti è un canvas di particelle e tre maschere CSS per frame, solo con le animazioni attive.
- Un utente che avesse scelto proprio `#991b1b` a mano vede il nuovo rosso: è l'unico valore toccato.
