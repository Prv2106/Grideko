# ADR 0003 — Provider multi-TCG

- **Stato:** accettato
- **Data:** 2026-12-04

## Contesto
L'app deve servire più giochi senza legarsi a un solo marchio.

## Decisione
`backend/src/providers.js` definisce un oggetto per gioco con questi campi: `game`, `source`, `priceSource`, `languages`, `imageHosts`, `search()` e `prices()`. Le carte salvano `game` ed `externalId`. I servizi ricerca, libreria e prezzi usano solo questa interfaccia. Una migrazione dati converte il vecchio `pokemontcgId`.

## Conseguenze
- Per aggiungere un gioco bastano un provider, i suoi test con `fetchImpl` mockato e la voce corrispondente in `GAMES` nel frontend.
- `imageHosts` è anche l'allowlist anti-SSRF.
