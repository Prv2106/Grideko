<p align="center">
  <img src="build/grideko_logo.jpeg" alt="Grideko logo" width="160">
</p>

<h1 align="center">Grideko</h1>

<p align="center">Plan your trading card binders page by page, then print or share them as PDF.</p>

Grideko is a free, open source desktop app for macOS and Windows. It works with Pokémon, Magic: The Gathering and Yu-Gi-Oh! cards, or with any card you scan or photograph yourself. Your collection stays on your computer: the app only goes online when you search for a card or refresh prices.

The interface is available in English and Italian; switch it in **Settings → Language**.

<!-- MEDIA: demo.gif -->

## Features

**A shelf for your binders.** Grideko opens on a shelf with your binders on titled rows. Drag binders between rows, pick their cover and pocket colours, and open one to flip through it.

<!-- MEDIA: shelf.png -->

**Binders that look like binders.** Grids from 2×2 to 4×3 and more, front and back pages, page-turn animation, and cards that span several pockets (wide or jumbo cards).

<!-- MEDIA: binder.png -->

**A card library next to the binder.** Folders, sorting, a search box and drag and drop from the library into any pocket.

<!-- MEDIA: workspace.png -->

**Online search.** Find cards by name, expansion or number through TCGdex (Pokémon, with PokéWallet for cards TCGdex has no picture for), Scryfall (Magic) and YGOPRODeck (Yu-Gi-Oh!). Images are downloaded once and kept on your computer.

<!-- MEDIA: search.png -->

**Pockets you can tune.** Crop and zoom the image, attach a link, and see the price.

<!-- MEDIA: pocket.png -->

**Prices on demand.** Indicative prices in EUR, refreshed only when you ask. Pokémon prices are the Cardmarket trend of the product, which groups every language of the same edition and every condition, so treat them as a guide. Each card gets a search link that helps you check the exact listing. Prices you type by hand are never overwritten.

**Your own photos too.** Upload scans or photos of any card ("cardboard" cards). They work everywhere except price refresh.

**PDF and backups.** Export a binder as PDF, and save or restore everything as a ZIP backup, with a preview and undo for imports.

<!-- MEDIA: settings.png -->

## Install

Download the latest version from [Releases](https://github.com/Prv2106/Grideko/releases).

### macOS

1. Find out which Mac you have. Open **Terminal** (Applications → Utilities) and run:

   ```bash
   uname -m
   ```

   `arm64` means Apple Silicon (M1 or later): download the `arm64` DMG. `x86_64` means Intel: download the `x64` DMG.

2. Open the DMG and drag **Grideko** into **Applications**.

3. Grideko is not notarized by Apple, so macOS blocks it on first launch. Remove the quarantine flag that macOS put on the downloaded app:

   ```bash
   xattr -dr com.apple.quarantine /Applications/Grideko.app
   ```

   This only tells macOS that you trust this app. It changes nothing else on your system.

4. Start the app:

   ```bash
   open -a Grideko
   ```

   From now on you can open it from Launchpad or Applications like any other app.

If you prefer not to use the Terminal: try to open the app once, then go to **System Settings → Privacy & Security**, scroll down and click **Open Anyway**. This button appears only for about an hour after the blocked launch; if you don't see it, use the commands above.

#### Troubleshooting

- **"Grideko is damaged and can't be opened"**: the quarantine flag is still there. Run the `xattr` command from step 3 again, then `open -a Grideko`.
- **"command not found" or "No such file"**: check that the app is in `/Applications` and named `Grideko.app`:

  ```bash
  ls /Applications | grep Grideko
  ```

- **The app does not appear**: Grideko runs one window at a time. If an old window is hidden, quit it from the Dock and open the app again.

### Windows

1. Download either the `Setup` installer or the `portable` executable.
2. If SmartScreen says "Windows protected your PC", click **More info → Run anyway**.
3. If Windows still blocks the file, open **PowerShell** in your Downloads folder and run (adjust the file name to the one you downloaded):

   ```powershell
   Unblock-File ".\Grideko Setup 3.0.1.exe"
   ```

### Where your data lives

- macOS: `~/Library/Application Support/Grideko`
- Windows: `%APPDATA%\Grideko`

Back up that folder, or use **Settings → Backup → Export** inside the app.

### Uninstall

Delete the app (macOS: drag `Grideko.app` from Applications to the Trash; Windows: **Settings → Apps**). Your collection stays in the data folder above. To erase it too, export a backup first, then:

```bash
# macOS. This permanently deletes your binders, library and card images.
rm -rf ~/Library/Application\ Support/Grideko
```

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

To try the app with a demo collection, without touching your own data:

```bash
npm run build
node scripts/demo-data.mjs /tmp/grideko-demo 3999
```

Then open the printed address. The default demo uses invented cards; `--real` adds real cards through online search, and media made that way must not be committed (see [docs/LEGAL.md](docs/LEGAL.md)).

### Contributing translations

Interface strings live in `frontend/src/i18n/en.json` and `it.json`. To add a language, copy `en.json` to a new file (for example `es.json`), translate the values, and register it in `LANGUAGES` in `frontend/src/i18n/index.js`. `npm test` checks that every language has the same keys and placeholders.

## Legal

Grideko is an independent project. It is not affiliated with, sponsored or endorsed by The Pokémon Company, Nintendo, Creatures, GAME FREAK, Wizards of the Coast, Konami or Cardmarket. Card names, images and trademarks belong to their respective owners. The screenshots above show cards found through the in-app search, for illustration only; card images are not part of this repository.

Card data from TCGdex is licensed under CC BY-SA 4.0. Grideko does not scrape websites; it uses the public APIs listed above. See [docs/LEGAL.md](docs/LEGAL.md) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## License

[MIT](LICENSE)
