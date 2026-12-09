# Vincoli legali e IP

> Questo documento è una guida operativa e non costituisce consulenza legale.

## Marchi e disclaimer
Grideko è un progetto indipendente. Non è affiliato, sponsorizzato o approvato da The Pokémon Company, Nintendo, Creatures, GAME FREAK, Wizards of the Coast, Konami o Cardmarket. I nomi dei giochi compaiono solo in forma descrittiva ("compatibile con…"), mai nel nome, nel logo o nelle icone dell'app.

## Fonti dei dati
| Fonte | Uso | Termini principali |
|---|---|---|
| TCGdex | ricerca e prezzi Pokémon | dati CC BY-SA 4.0 (attribuzione); immagini © dei titolari |
| Scryfall | ricerca e prezzi Magic | User-Agent e Accept obbligatori, al massimo circa 10 richieste/s; vietato mettere i dati dietro paywall; immagini © Wizards of the Coast |
| PokeAPI (`pokemon_species_names.csv`) | nomi dei Pokémon in giapponese e cinese, per tradurre la ricerca; scaricati una volta e tenuti in locale | dati BSD 3-Clause; nomi © dei titolari |
| PokéWallet (tramite il relay) | seconda fonte Pokémon quando TCGdex non ha immagini (ADR 0010) | chiave solo nel relay, mai condivisa; attribuzione visibile "Data by PokéWallet" con link a pokewallet.io; 1.000 richieste/giorno sul piano gratuito; immagini © dei titolari |
| YGOPRODeck | ricerca e prezzi Yu-Gi-Oh! | al massimo 20 richieste/s; le immagini vanno salvate in locale, niente hotlink ripetuti |

L'attribuzione compare nella finestra di ricerca e in "Informazioni".

## Regole
- Niente scraping di siti web, né aggiramento di CAPTCHA o anti-bot.
- Niente immagini di carte, loghi o font di terzi nel repository o nei pacchetti.
- Le immagini scaricate restano sul computer dell'utente, per uso personale.
- Eccezione: gli screenshot e la GIF del README mostrano alcune carte vere trovate con la ricerca in app, solo a scopo illustrativo e con il disclaimer di non affiliazione. Sono allegati GitHub (user-attachments), non file del repository. Se un titolare dei diritti lo chiede, vanno sostituiti con la demo a carte inventate (`scripts/demo-data.mjs` senza `--real`).
- Nessuna telemetria: la rete si usa solo per ricerca e prezzi richiesti dall'utente e per il feedback, inviato solo quando il tester preme Invia. Il feedback contiene solo testo, screenshot ricodificati (senza metadati), versione dell'app, sistema operativo, lingua ed email di risposta se scritta; passa da Cloudflare (relay) e Resend (email) ed è letto solo dallo sviluppatore (ADR 0009). Le ricerche Pokémon senza immagini su TCGdex passano dal relay verso PokéWallet: il relay riceve solo il testo cercato, la lingua e l'indirizzo IP (per il limite di richieste). Il controllo aggiornamenti (ADR 0012), attivo di default e disattivabile in Impostazioni, a ogni avvio chiede a `api.github.com` l'ultima release: GitHub riceve solo la richiesta e l'indirizzo IP, nessun dato della collezione. È dichiarato nell'avviso di avvio e nella schermata Info. Su macOS, solo quando l'utente preme "Riavvia per aggiornare", l'app scarica lo zip della release da GitHub (ADR 0013).

## Monetizzazione futura
- Il codice è MIT: si può vendere supporto, build firmate o funzioni aggiuntive.
- Non vendere né mettere dietro paywall i dati di Scryfall. Prima di monetizzare, ricontrollare i termini di ogni provider.
- Le immagini delle carte non vanno mai incluse in prodotti a pagamento.
- Per una versione commerciale conviene una consulenza legale su marchi e diritti d'autore.
