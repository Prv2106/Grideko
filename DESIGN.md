# Grideko — Design direction

**Glass over the collection.** Grideko is where someone lays out the cards they own, page by page,
before putting them in a real binder. The shelf sets the world: a dark gallery where three lamps follow the
pointer along glass ledges of binders. When a binder is open, the room behind it is lit by the cards on the
open spread, hugely blurred and slowly drifting, and every panel is clear glass floating over that room: it
refracts the colors at its rim, catches the pointer light on its edge, and lets the collection show through. The cards stay the only saturated thing on screen;
the room is made of them, not of a decorative gradient.

The app is a desktop app (Electron, macOS and Windows). It should feel like a native tool, not a website in a
window.

## 1. Typography

- **UI:** the platform's own interface font (`system-ui`, then `"Segoe UI Variable", "Segoe UI"` on
  Windows). No webfonts.
- **Display:** Palatino (`--font-display`), only in the gallery: shelf titles, binder plates, the brand.
- **Numbers:** `font-variant-numeric: tabular-nums` for prices, counts and page numbers.

| Token | Size / line height | Weight | Use |
|---|---|---|---|
| `--text-title` | 20 / 26 | 600 | Window and modal titles |
| `--text-heading` | 15 / 20 | 600 | Sections in modals and panels |
| `--text-body` | 13 / 18 | 400 | Default UI text (desktop standard) |
| `--text-label` | 12 / 16 | 500 | Field labels, toolbar buttons |
| `--text-caption` | 11 / 14 | 400 | Metadata, hints. The minimum size. |

Labels are sentence case ("Page layout", not "LAYOUT PAGINA"). Nothing below 11 px, except badges
printed on a card or spine thumbnail (10 px), which scale with the object.

## 2. Palette

The colors follow the system appearance (`prefers-color-scheme`). The user can force light or dark from
Settings (System / Light / Dark).

| Role | Light ("paper") | Dark ("walnut at night") | Use |
|---|---|---|---|
| `--bg-app` | `#f3efe8` | `#17130f` | Window background, behind the binder |
| `--bg-surface` | `#fbf9f5` | `#211c17` | Sidebars, toolbar, modals |
| `--bg-raised` | `#ffffff` | `#2b251f` | Inputs, cards in lists, menus |
| `--bg-hover` | `#ebe5db` | `#352e27` | Hover and selected rows |
| `--line` | `rgba(60,40,20,.12)` | `rgba(255,240,220,.09)` | Separators, borders |
| `--line-strong` | `rgba(60,40,20,.24)` | `rgba(255,240,220,.18)` | Input borders, focus base |
| `--text-1` | `#2a2118` | `#f2ebe1` | Primary text |
| `--text-2` | `#6b5d4f` | `#b5a898` | Secondary text (AA on every bg) |
| `--text-3` | `#8a7b6b` | `#8f8273` | Captions only, ≥ 4.5:1 on `--bg-surface` |
| `--accent` | `#9a6a1f` | `#d4a248` | Brass: primary button, selection, focus ring |
| `--accent-text` | `#ffffff` | `#1d160d` | Text on the accent |
| `--danger` | `#b3261e` | `#f2867b` | Delete, errors |
| `--success` | `#2f7d4f` | `#7cc79a` | Price up, confirmations |

- One accent: brass. No blue, no purple, no decorative gradients on UI chrome.
- Glass has its own tokens, per theme:

| Token | Light | Dark | Use |
|---|---|---|---|
| `--glass-tint` | `rgba(255,252,247,.42)` | `rgba(28,22,16,.34)` | Persistent panels (sidebar, library, toolbar, page nav) |
| `--glass-tint-strong` | `rgba(253,251,247,.66)` | `rgba(30,24,18,.6)` | Transient surfaces (modals, menus, popovers, toasts) |
| `--glass-edge` / `--glass-edge-soft` | white / warm hairline | warm white `.34` / `.09` | The rim: top highlight and outline |
| `--glass-light` / `--glass-sheen` | white | warm white | The pointer light on the rim and inside the glass |
| `--glass-raised` / `--glass-hover` | white `.24` / warm `.07` | warm white `.04` / `.09` | Inputs, buttons and rows inside glass |

- Inside glass, `--text-3` becomes `--text-2`: over a backdrop that moves, a third grey cannot stay AA.
  Measured on screenshots of saturated spreads, secondary text stays above 4.7:1 in both themes.
- Binder covers and pocket colors are user data (`color`, `pocketColor`), and stay as they are. The one
  exception: the 3.1 maroon "red" sleeve is migrated once to the lighter red of real red sleeves (`#e8625c`).
- The pocket interior follows the pocket color, not the theme.

## 3. Spacing

A 4 px base: `--space-1` 4, `--space-2` 8, `--space-3` 12, `--space-4` 16, `--space-5` 24, `--space-6` 32,
`--space-7` 48. Padding and gaps use these steps only. Toolbar height: 44. Sidebar width: 260 (rail 56).

## 4. Corners and elevation

- **Radius:** `--radius-s` 4 (inputs, chips), `--radius-m` 8 (buttons, menus, cards in lists), `--radius-l` 12
  (modals, panels). Physical objects (binder, spine, cards) keep their own radii.
- **Glass radius:** `--radius-glass` 18 for floating panels and modals, 20 for the page-nav pill.
- **Materials,** from back to front:
  1. **The room** (`Ambient.jsx`): the open spread's thumbnails, blurred 56 px, over the cover color.
  2. **Glass** (`.glass` + `useGlass`): the binder screen's persistent panels, inset 10 px from
     the window and from each other. Backdrop blur 10 px and saturation, plus an SVG displacement map sized
     to the panel that bends the backdrop along a 22 px rim (`utils/lens.js`). A 1.5 px rim catches the
     pointer light (`usePointerLight`).
  3. **Frosted glass:** modals, menus, popovers and toasts. The same material without refraction and with
     more tint (blur 18 px), over a backdrop dimmed and blurred 6 px.
  4. **Glass controls:** buttons are clear pills (`--glass-raised`, blur 4 px) with a specular top edge; in
     Chromium the shared `#control-refract` filter in `index.html` bends what lies behind them. The main
     action is the same glass tinted with the accent.
- **Shadows:** `--shadow-1/2/3` for objects that are not glass (the binder, cards, badges). Glass carries its
  own soft shadow (`--glass-shadow`). No glows.

## 5. Iconography

- The existing line icons (`icons.jsx`): 24 grid, 1.75 stroke, `currentColor`, 16 px in toolbars, 20 px in
  rails.
- An icon is there only if it carries meaning or replaces text in a compact control. An icon-only button
  always has an `aria-label` and a tooltip.
- No emoji in labels. The folder tag on cards uses a plain text chip.

## 6. Motion

The only animation tool is CSS (transitions, keyframes and `linear()` springs). No new dependency.

| Token | Value | Use |
|---|---|---|
| `--dur-fast` | 120 ms | Hover, press, focus |
| `--dur-base` | 200 ms | Menus, toasts, panel toggles |
| `--dur-slow` | 320 ms | Modals, opening a binder |
| `--ease-out` | `cubic-bezier(.2,.8,.2,1)` | Exits, fades |
| `--spring` | `linear()` spring, light bounce | Entrances, press release, page turn |

- Every animation has a purpose: feedback, a change of state, or spatial continuity (spine → open binder,
  page → next page).
- Modals: scale from 0.98 and fade in with `--spring`. They close at once for now (an animated exit needs
  the modal to outlive its state, which is a logic change).
- Press: icon buttons and chips go to `scale(.94)` on `:active` and come back with the spring.
- Lists of cards rise in with a short stagger (18 ms a card, capped at 18 cards).
- Only `transform` and `opacity` are animated.
- Nothing loops forever, except a spinner shown while work is running and the ambient effects the user
  chose: the gallery lamps with their dust, and the drifting room. Both stop with reduced motion or the Animations setting.
- `prefers-reduced-motion: reduce` and the "Animations" setting both turn movement into a short fade or
  nothing.
- Signature moments, all physical, none on the UI chrome:
  - taking a binder off the shelf and opening it: the cover swings open onto its real first page, the same
    pockets, cards and crops the binder view then shows; the page turn stays as it is;
  - the gallery lamps: three spots follow the pointer, close in on the binder under it and sweep the wall
    when the pointer rests; dust drifts only inside their beams;
  - a holographic foil on filled pockets: the light and a thin rainbow sheen follow the pointer and the
    card tilts a few degrees, like turning a real foil card under a lamp;
  - the room behind the open binder: the spread's own cards drift slowly (46–70 s, alternate) and turning the
    page cross-fades the room to the new spread's colors in 1.6 s;
  - the glass rims catch a light that follows the pointer.

### Sound

Silent by default. The optional background piano (the speaker button on the shelf, or Settings) is generated
live with Web Audio from a fixed chord progression and a random-walk melody: no recordings, nothing
copyrighted. It fades in over 2 s and out over 0.8 s.

## 7. Do and don't

**Do**
- Let the cards be the color: chrome is warm neutral, the accent is used sparingly.
- Keep focus visible: a 2 px brass ring with a 2 px offset on `:focus-visible`, everywhere.
- Make targets at least 28 px tall on desktop (32 px in the toolbar), and space them out.
- Group the toolbar by task: page (add, delete), view (zoom), output (prices, share, PDF).
- Use native-feeling controls: switches for on/off settings, segmented controls for 2–4 choices, a select for
  longer lists.

**Don't**
- No decorative gradients, dot grids, glows or pulsing elements. The only gradients are physical: the room
  (made of the cards), the foil, the glass rim and the gallery's lamp light with its dust.
- No uppercase labels with wide tracking.
- No "Powered by" footer inside the app; credits live in About.
- No disabled pill that only says something is off; hide the value or show an action.
- No hardcoded colors or shadows in components: tokens only.

### Platform differences

| | macOS | Windows |
|---|---|---|
| Window | Standard frame for now. Open: `hiddenInset` with the traffic lights in the toolbar, once the collapsed rail can host them | Standard frame. Open: `titleBarOverlay` matching `--bg-surface` |
| Font | The system UI font | Segoe UI Variable |
| Primary button | Right of a dialog, after Cancel | Right of a dialog, after Cancel |
| Shortcuts | ⌘ | Ctrl |
| Corners | Radii as above | The same radii (Windows 11 uses rounded corners too) |
| Background color | `backgroundColor` follows `nativeTheme` | The same |
| Glass refraction | SVG filters inside `backdrop-filter` are Chromium-only, which Electron is on both systems (ADR 0007) | The same |
