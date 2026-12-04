# ADR 0001 — Shell desktop con Electron

- **Stato:** accettato
- **Data:** 2026-12-04

## Contesto
La v2 richiedeva Docker oppure binari `pkg` separati dal frontend. Serve un'app installabile gratuitamente su macOS e Windows, che riusi il backend Express esistente.

## Decisione
Usare Electron con electron-builder. Il main process avvia Express in-process su `127.0.0.1` con porta 0 e carica la UI da lì. Su macOS la firma è ad-hoc (`identity: "-"`). Le build Windows si fanno in CI.

## Alternative scartate
- **Tauri:** richiederebbe un sidecar Node o una riscrittura in Rust del backend.
- **pkg più browser:** l'esperienza non è quella di un'app, e `pkg` non è più mantenuto.

## Conseguenze
- Pacchetti di circa 120 MB.
- Senza notarizzazione, al primo avvio macOS mostra un avviso di Gatekeeper; le istruzioni sono nel README.
- Nessuna dipendenza da Docker o Python.
