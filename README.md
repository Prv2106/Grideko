<p align="center">
  <img src="build/grideko_logo.jpeg" alt="Grideko logo" width="160">
</p>

<h1 align="center">Grideko</h1>

<p align="center">Plan your trading card binders page by page, then print or share them as PDF.</p>

Grideko is a free, open source desktop app for macOS and Windows. It works with Pokémon, Magic: The Gathering and Yu-Gi-Oh! cards, or with any card you scan or photograph yourself. Your collection stays on your computer: the app only goes online when you search for a card or refresh prices.

The interface is in Italian.

## Features

- Binders with configurable grids (3×3, 4×3 and so on), front and back pages, and cards that span several pockets.
- A card library with folders, image cropping and a recycle bin.
- Online search through TCGdex, Scryfall and YGOPRODeck. Images are downloaded and kept locally.
- Indicative prices in EUR, refreshed only when you ask. Prices you type by hand are never overwritten.
- PDF export and ZIP backups, with a preview and undo for imports.

## Install

Download the latest version from [Releases](https://github.com/Prv2106/Grideko/releases).

### macOS

Open the `.dmg` (arm64 for Apple Silicon, x64 for Intel) and drag Grideko into Applications.

The app is not notarized by Apple, so macOS blocks the first launch. Open **System Settings → Privacy & Security** and click **Open Anyway**, or run:

```bash
xattr -dr com.apple.quarantine /Applications/Grideko.app
```

### Windows

Use the `Setup` installer or the `portable` executable. If SmartScreen shows a warning, click **More info → Run anyway**.

### Where your data lives

- macOS: `~/Library/Application Support/Grideko`
- Windows: `%APPDATA%\Grideko`

Back up that folder, or use the ZIP export inside the app.

## Development

You need Node.js 22 or later.

```bash
npm install
npm run dev        # backend on :3001, Vite on :5173
npm run app        # run the Electron app locally
npm test && npm run build && npm run check
npm run dist:mac   # macOS packages in ~/Grideko-release
```

Windows packages are built by GitHub Actions when a `v*` tag is pushed.

The stack is React 18 with Vite for the interface and Express for the local API, with state kept in JSON and images kept as files. Electron runs both inside the app, on `127.0.0.1` only. Design notes are in [docs/PRD.md](docs/PRD.md) and [docs/adr](docs/adr).

## Legal

Grideko is an independent project. It is not affiliated with, sponsored or endorsed by The Pokémon Company, Nintendo, Creatures, GAME FREAK, Wizards of the Coast, Konami or Cardmarket. Card names, images and trademarks belong to their respective owners.

Card data from TCGdex is licensed under CC BY-SA 4.0. Grideko does not scrape websites; it uses the public APIs listed above. See [docs/LEGAL.md](docs/LEGAL.md) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## License

[MIT](LICENSE)
