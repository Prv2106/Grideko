# Relay dei feedback di Grideko

Un piccolo programma (Cloudflare Worker) che riceve le segnalazioni inviate dall'app e te le manda per email, con gli
screenshot in uno ZIP. L'app conosce solo l'indirizzo del relay: la tua email e la chiave per spedire restano segrete
su Cloudflare.

## Cosa controlla

- al massimo 15 immagini, solo JPEG veri (controllati dai byte, non dal nome), 8 MB l'una e 40 MB in tutto;
- un testo da 1 a 5.000 caratteri, spedito come testo semplice (mai HTML);
- sistema (`macOS`, `Windows`, `Linux`), lingua (`it`, `en`) e versione dell'app nell'intestazione `X-Grideko-Version`;
- l'email di risposta, se il tester la scrive, deve avere la forma di un indirizzo;
- al massimo 5 invii al minuto dallo stesso indirizzo IP.

Se qualcosa non va risponde con un errore e non spedisce niente.

## Cosa ti arriva

- **Oggetto:** `Grideko – feedback v3.0.1 (macOS)`
- **Testo:** ID della segnalazione, data, versione, sistema, lingua, email di risposta (se c'è), numero di screenshot e
  il messaggio del tester.
- **Allegato:** `feedback-<id>.zip` con `feedback.txt` (lo stesso testo) e `screenshot-01.jpg`, `screenshot-02.jpg`, …

## Costi

Nessuno: bastano i piani gratuiti di Cloudflare Workers e di Resend, molto sopra quello che serve per i tester.
Controlla i limiti attuali sulle loro pagine dei prezzi.

## Guida passo passo

### 1. Account Cloudflare

1. Vai su <https://dash.cloudflare.com> e scegli **Sign up**.
2. Inserisci email e password e conferma l'email che ti arriva.
3. Non serve un dominio: se ti propone di aggiungere un sito, salta.

### 2. Account Resend

1. Vai su <https://resend.com> e scegli **Sign up** con **l'email su cui vuoi ricevere i feedback**. Senza un dominio
   tuo, Resend può spedire solo a quell'indirizzo: è proprio quello che serve.
2. Conferma l'email.
3. Apri **API Keys** → **Create API Key**: nome `grideko-feedback`, permesso *Sending access*.
4. Copia la chiave (inizia con `re_`). Non condividerla con nessuno e non metterla nel codice.

### 3. Pubblicare il relay

Dal terminale, nella cartella del progetto:

```bash
cd relay
npx wrangler login
```

Si apre il browser: premi **Allow** per collegare il terminale al tuo account Cloudflare.

```bash
npx wrangler secret put RESEND_API_KEY
```

Quando chiede il valore, incolla la chiave `re_…` e premi Invio.

```bash
npx wrangler secret put FEEDBACK_TO
```

Quando chiede il valore, scrivi l'email del tuo account Resend.

```bash
npx wrangler deploy
```

Alla fine compare un indirizzo come `https://grideko-feedback.<tuo-nome>.workers.dev`: è il tuo relay. Il percorso a
cui l'app scrive è `/feedback`.

### 4. Prova

Con un'immagine JPEG qualsiasi (`prova.jpg`) nella cartella:

```bash
curl -F "text=Prova dal terminale" -F "os=macOS" -F "language=it" -F "images=@prova.jpg;type=image/jpeg" -H "X-Grideko-Version: 3.0.1" https://grideko-feedback.<tuo-nome>.workers.dev/feedback
```

Deve rispondere `{"id":"…"}` e dopo pochi secondi ti arriva l'email (la prima volta controlla anche lo spam).

### 5. Ricerca carte Pokémon (PokéWallet)

L'app chiede a PokéWallet le carte Pokémon che TCGdex ha senza immagine. La chiave resta qui, come segreto.

1. Vai su <https://www.pokewallet.io> e crea un account (piano gratuito: 1.000 richieste al giorno).
2. Nel pannello crea una chiave API (inizia con `pk_live_`). Non condividerla e non metterla nel codice.
3. Dal terminale, nella cartella `relay`:

```bash
npx wrangler secret put POKEWALLET_API_KEY
```

4. Incolla la chiave, premi Invio, poi pubblica di nuovo:

```bash
npx wrangler deploy
```

Prova: `https://grideko-feedback.<tuo-nome>.workers.dev/cards/pokemon?q=gengar&lang=ja` deve rispondere `{"data":[…]}`.
Quando la quota del giorno finisce risponde 429 e l'app avvisa l'utente di riprovare più tardi.

### 6. Collegare l'app

Passa a chi sviluppa l'app solo l'indirizzo del relay, mai la chiave.

## Più avanti

- **Un dominio tuo:** verificandolo su Resend puoi cambiare il mittente in `wrangler.toml` (`FEEDBACK_FROM`).
- **Spam:** se arrivano segnalazioni false, si può aggiungere Cloudflare Turnstile (anti-bot) o abbassare il limite in
  `wrangler.toml`.
- **Log:** `npx wrangler tail` mostra in diretta le richieste e gli errori del relay.

## Sviluppo

```bash
npm test
```

I test girano con Node (≥ 20), non toccano la rete e leggono gli ZIP con `adm-zip` del progetto principale. Lo ZIP
è scritto a mano (voci non compresse: i JPEG non si comprimono oltre), quindi il relay pubblicato non ha dipendenze.
