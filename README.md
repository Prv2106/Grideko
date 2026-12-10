<p align="center">
  <img src="build/grideko_logo.jpeg" alt="Grideko logo" width="160">
</p>

<h1 align="center">Grideko</h1>

<p align="center"><b>English</b> · <a href="README.it.md">Italiano</a></p>

<p align="center">Plan your trading card binders page by page, then print or share them as PDF.</p>

Grideko is a free, open source desktop app for macOS and Windows. It works with Pokémon, Magic: The Gathering and Yu-Gi-Oh! cards, or with any card you scan or photograph yourself. Your collection stays on your computer: the app only goes online when you search for a card or refresh prices.

The interface is available in English and Italian; switch it in **Settings → Language**.

<p align="center">
  <img src="docs/media/demo.webp" alt="Grideko demo: the shelf with spotlights, opening a binder, turning pages and editing a pocket" width="800">
</p>

<sub>The demo uses invented placeholder cards made by <code>scripts/demo-data.mjs</code>.</sub>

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

Every version is on the [Releases](https://github.com/Prv2106/Grideko/releases) page.

### macOS

Grideko is not notarized by Apple (that needs a paid developer account), so a DMG downloaded with a browser is blocked on first launch. The installer command below avoids that and picks the right build for your Mac (Apple Silicon or Intel) by itself.

1. Open **Terminal**: press `⌘ Space`, type `Terminal`, press Return.
2. Paste this line and press Return:

   ```bash
   curl -fsSL https://github.com/Prv2106/Grideko/releases/latest/download/install-mac.sh | bash
   ```

3. Grideko opens by itself. From now on open it from Launchpad or Applications like any other app.

The command downloads the latest DMG from this repository's Releases, copies `Grideko.app` into `/Applications` (or `~/Applications` if your account is not an administrator) and starts it. It changes nothing else on your system; you can read it in [`scripts/install-mac.sh`](scripts/install-mac.sh). Run the same command again to update.

#### Without the Terminal

1. Download `Grideko-arm64.dmg` (Apple Silicon: M1 or later) or `Grideko-x64.dmg` (Intel). Not sure? Apple menu → **About This Mac**: "Chip Apple M…" means arm64, "Processor Intel" means x64.
2. Open the DMG and drag **Grideko** into **Applications**.
3. Open Grideko. macOS says it cannot verify the app: click **Done** (not "Move to Trash").
4. Go to **System Settings → Privacy & Security**, scroll down and click **Open Anyway**, then confirm with your password. The button appears only for about an hour after the blocked launch.

#### Troubleshooting

- **"Grideko is open: quit it"**: the installer does not replace a running app. Quit Grideko (`⌘ Q`) and run the command again.
- **"Grideko is damaged and can't be opened"**: the app was installed from a browser download. Run the installer command above, or remove the quarantine flag yourself:

  ```bash
  xattr -dr com.apple.quarantine /Applications/Grideko.app
  ```

- **The app does not appear**: Grideko runs one window at a time. If an old window is hidden, quit it from the Dock and open the app again.

### Windows

1. Download `Grideko-Setup-<version>.exe` (installer, recommended) or `Grideko-<version>.exe` (portable, runs without installing).
2. Grideko is not code-signed yet, so SmartScreen may say "Windows protected your PC". Click **More info**, then **Run anyway**.
3. In the installer choose the folder and finish. Grideko appears in the Start menu.

If Windows still blocks the file, right-click it → **Properties** → tick **Unblock** → **OK**, then open it again.

### Updates

At launch Grideko asks GitHub whether a newer version is out. If there is one, a notice appears. On macOS click **Restart to update**: Grideko downloads the new version, checks it, replaces itself and opens again. On Windows, or if the Mac app runs straight from the DMG or the Downloads folder, the **Download** button opens the release page instead (on macOS you can also run the installer command again). The check sends nothing about you or your collection, and you can turn it off in **Settings → Updates**.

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

Grideko is an independent project. It is not affiliated with, sponsored or endorsed by The Pokémon Company, Nintendo, Creatures, GAME FREAK, Wizards of the Coast, Konami or Cardmarket. Card names, images and trademarks belong to their respective owners. The demo above shows invented placeholder cards; no real card images are part of this repository.

Card data from TCGdex is licensed under CC BY-SA 4.0. Grideko does not scrape websites; it uses the public APIs listed above. See [docs/LEGAL.md](docs/LEGAL.md) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## License

[MIT](LICENSE)
