# ADR 0002 — Niente scraping, solo API pubbliche

- **Stato:** accettato
- **Data:** 2026-12-04

## Contesto
La v2 leggeva i prezzi da Cardmarket con un browser automatizzato che aggirava Cloudflare Turnstile. Questo viola i termini di servizio del sito e rende l'app non pubblicabile.

## Decisione
Eliminare lo scraper. Ricerca e prezzi passano solo da API pubbliche e gratuite che ne permettono l'uso: TCGdex, Scryfall e YGOPRODeck. Le chiamate partono solo su azione esplicita dell'utente, con un User-Agent onesto e nel rispetto dei limiti di frequenza documentati.

## Conseguenze
- I prezzi sono indicativi e dipendono dalla copertura dei provider.
- Ogni nuovo provider deve avere termini che ne consentano l'uso in un'app gratuita, e va registrato in `docs/LEGAL.md`.
