# ADR 0009 — Feedback dei tester tramite relay

- **Stato:** accettato
- **Data:** 2026-12-07

## Contesto
I tester devono poter segnalare errori e idee dall'app, con screenshot, senza che l'app contenga l'email dello sviluppatore o una chiave di un servizio email: tutto ciò che sta in un'app desktop si può estrarre. Chi riceve le segnalazioni deve ricevere solo testo e immagini, mai file eseguibili o link cliccabili.

## Decisione
- **Relay.** Un Cloudflare Worker (`relay/`, progetto a sé) riceve `POST /feedback` e spedisce un'email via Resend. Destinatario (`FEEDBACK_TO`) e chiave (`RESEND_API_KEY`) sono segreti del Worker. L'app conosce solo l'URL del relay (`config.feedbackUrl`).
- **Il backend locale invia, non il renderer.** `POST /api/feedback` (`services/feedback.js`) valida testo (1–5.000 caratteri), lingua, email di risposta facoltativa e al massimo 15 immagini; la CSP resta `connect-src 'self'`.
- **Ricodifica.** Ogni screenshot è decodificato e riscritto da zero come JPEG (max 1920 px) da Electron `nativeImage` (`config.imageShrinker`, iniettato da `desktop/main.js`): passano solo i pixel, spariscono metadati (posizione GPS inclusa) e qualunque cosa nascosta nel file. Senza Electron l'endpoint risponde 503.
- **Il relay ricontrolla tutto**, perché l'URL è pubblico e si può chiamare senza l'app: versione nell'intestazione `X-Grideko-Version`, solo JPEG completi (inizio `FF D8 FF`, fine `FF D9`), 8 MB l'uno e 40 MB in tutto, testo semplice senza caratteri di controllo, link e indirizzi disattivati (`hxxps[:]//sito[.]com`, `[at]`), 5 invii al minuto per IP. Email in solo testo, formato fisso, screenshot in uno ZIP non compresso scritto dal relay.
- **Ingressi.** Pulsante "Feedback" nella barra dello scaffale (la schermata d'avvio) e sezione "Feedback" nelle Impostazioni.

## Conseguenze
- Nuova destinazione di rete oltre alle API delle carte, usata solo quando il tester preme Invia. La finestra dice cosa viene spedito.
- Gli errori: 400 input invalido, 429 troppe segnalazioni, 502 relay irraggiungibile o in errore, 503 senza app desktop.
- I piani gratuiti di Cloudflare e Resend hanno tetti giornalieri: in caso di spam si aggiunge Turnstile o si abbassa il limite. Cambiare chiave o destinatario non richiede una release; cambiare l'URL sì.
