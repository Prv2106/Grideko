# ADR 0007 — Liquid glass nativo, senza liquid-glass-js

- **Stato:** accettato
- **Data:** 2026-12-07

## Contesto
Lo stile dell'app passa al "liquid glass": pannelli di vetro che rifrangono quello che hanno dietro, sopra una stanza dinamica fatta con le carte della pagina aperta. È stata proposta la libreria [liquid-glass-js](https://github.com/dashersw/liquid-glass-js) (MIT). Letta per intero, la libreria:
- cattura la pagina **una sola volta** con html2canvas (`Container.pageSnapshot` non si aggiorna), quindi il vetro mostrerebbe un'immagine ferma mentre pagine, carte e sfondo cambiano;
- apre un contesto WebGL per ogni elemento di vetro (Chromium ne regge circa 16) e il suo shader fa circa 800 letture di texture per pixel;
- crea bottoni come `div` cliccabili, non usabili da tastiera;
- non è un pacchetto npm: file con classi globali da caricare con `<script>`.

## Decisione
- Il vetro si costruisce con la piattaforma: `backdrop-filter` (blur e saturazione) più un filtro SVG `feDisplacementMap` dentro `backdrop-filter`, che piega lo sfondo **dal vivo** lungo il bordo arrotondato. È la stessa idea della libreria (rifrazione sul bordo, luce sul bordo, tinta), senza snapshot.
- `frontend/src/utils/lens.js` calcola la mappa di spostamento (funzione pura, testata); `hooks/useLiquidGlass.js` la disegna a metà risoluzione con la misura del pannello e la aggiorna con un `ResizeObserver`; `hooks/usePointerLight.js` porta la luce del puntatore sul bordo di ogni `.glass`.
- `components/Ambient.jsx` fa la stanza: le miniature della doppia pagina aperta, sfocate, che si muovono piano; al cambio pagina dissolve verso i nuovi colori.
- Nessuna dipendenza nuova.

## Conseguenze
- La rifrazione funziona solo nei motori Chromium: va bene perché l'app gira in Electron su macOS e Windows. In un browser diverso resta il vetro sfocato senza bordo rifratto.
- Il costo è sulla GPU: misurati 60 fps con la stanza in movimento e quattro pannelli rifrangenti a 1440×900.
- Su un vetro che si muove sopra colori variabili, il testo secondario usa `--text-2` anche per le didascalie, per restare AA.
- Con "Animazioni" spente o "riduci movimento" la stanza resta ferma; vetro e luce del puntatore restano, perché non sono movimento autonomo.
