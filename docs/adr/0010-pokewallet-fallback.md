# ADR 0010 — PokéWallet come seconda fonte per le carte Pokémon

- **Stato:** accettato
- **Data:** 2026-12-08

## Contesto
TCGdex ha poche immagini fuori da italiano e inglese (circa 22% in giapponese, 34% in cinese tradizionale): molte carte si trovano solo senza immagine. Nessuna API gratuita copre ogni lingua (ricerca del 2026-12-08). PokéWallet (`api.pokewallet.io`) ha carte giapponesi e asiatiche con immagini e un piano gratuito (100 richieste/ora, 1.000/giorno), ma richiede una chiave: i termini (3.2) vietano di condividerla con terzi, quindi non può stare nell'app. Chiedono anche un'attribuzione visibile, "Data by PokéWallet", con link a pokewallet.io (4.4). L'uso commerciale è ammesso anche sul piano gratuito.

PokemonPriceTracker è stato scartato: 100 crediti al giorno (una carta restituita costa un credito, quindi circa 10 ricerche al giorno per tutti gli utenti), solo inglese e giapponese, piano gratuito non commerciale.

## Decisione
- **Ordine.** Ricerca per nome: prima TCGdex nella lingua scelta. Se nessuna carta ha un'immagine, PokéWallet nella stessa lingua. Solo dopo, le altre lingue di TCGdex (come prima). Vince il primo risultato con immagine; senza immagini, il primo con almeno una carta. La ricerca per sola espansione non usa PokéWallet.
- **Relay.** Il Worker di `relay/` (ADR 0009) aggiunge `GET /cards/pokemon?q&lang` e `GET /cards/pokemon/image/:id?size&lang`. Tiene la chiave come segreto `POKEWALLET_API_KEY`, limita a 60 richieste al minuto per IP (`CARDS_LIMITER`), converte i risultati nel formato dei provider dell'app e fa da proxy alle immagini (che su PokéWallet richiedono la chiave). Le immagini rispondono con cache immutabile di un anno, così il browser dell'app non le richiede due volte.
- **Backend.** `providers.js`: `tcgdex.fallback` è PokéWallet; l'host del relay è negli `imageHosts` di Pokémon (l'anti-SSRF di `add-online` resta). Gli id diventano `pokewallet:<id>` e non arrivano mai a TCGdex: il prezzo di queste carte resta vuoto.
- **Quota finita.** Un 429 del relay (quota PokéWallet o limite per IP) non fa fallire la ricerca: la risposta porta `busy: true`, la ricerca continua con le altre lingue e la finestra dice "troppe richieste oggi, riprova più tardi o domani". Ogni altro errore del relay è un 502.
- **Attribuzione.** Quando compaiono carte di PokéWallet, la finestra di ricerca mostra "Dati di PokéWallet" con il link; anche "Informazioni", README e THIRD_PARTY_NOTICES lo citano.

## Conseguenze
- La quota gratuita è condivisa da tutti gli utenti: con molti utenti la seconda fonte si esaurisce presto. Un piano a pagamento si attiva cambiando solo la chiave del Worker.
- Il relay va pubblicato con la chiave prima della release: senza, ogni ricerca che arriva a PokéWallet risponde 502.
- Le carte di PokéWallet non hanno prezzo né aggiornamento prezzi.
