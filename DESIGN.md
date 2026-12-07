# Grideko — Design direction

**The collector's workbench.** Grideko is where someone lays out the cards they own, page by page, before
putting them in a real binder. The shelf already sets the world: walnut, paper, a brass plate. The rest of
the app becomes the desk under that shelf: quiet, warm, material, and out of the way of the cards. The cards
are the only saturated thing on screen.

The app is a desktop app (Electron, macOS and Windows). It should feel like a native tool, not a website in a
window.

## 1. Typography

- **UI:** the system font (`-apple-system, "SF Pro Text"` on macOS, `"Segoe UI Variable", "Segoe UI"` on
  Windows). No webfonts.
- **Engraved:** Georgia, only on the brass shelf plates and the binder spines. These are physical engravings,
  the one place where small caps and letter-spacing are allowed.
- **Numbers:** `font-variant-numeric: tabular-nums` for prices, counts and page numbers.

| Token | Size / line height | Weight | Use |
|---|---|---|---|
| `--text-title` | 20 / 26 | 600 | Window and modal titles |
| `--text-heading` | 15 / 20 | 600 | Sections in modals and panels |
| `--text-body` | 13 / 18 | 400 | Default UI text (macOS standard) |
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

- One accent: brass. No blue, no purple, no gradients on UI chrome.
- Binder covers and pocket colors are user data (`color`, `pocketColor`), and stay as they are.
- The pocket interior follows the pocket color, not the theme.

## 3. Spacing

A 4 px base: `--space-1` 4, `--space-2` 8, `--space-3` 12, `--space-4` 16, `--space-5` 24, `--space-6` 32,
`--space-7` 48. Padding and gaps use these steps only. Toolbar height: 44. Sidebar width: 260 (rail 56).

## 4. Corners and elevation

- **Radius:** `--radius-s` 4 (inputs, chips), `--radius-m` 8 (buttons, menus, cards in lists), `--radius-l` 12
  (modals, panels). Physical objects (binder, spine, cards) keep their own radii.
- **Elevation:** three levels and nothing else.
  - `--shadow-1`: `0 1px 2px rgba(30,20,10,.12)`. Raised inputs and buttons.
  - `--shadow-2`: `0 4px 12px rgba(30,20,10,.16)`. Menus, popovers, toasts.
  - `--shadow-3`: `0 16px 40px rgba(20,12,5,.28)`. Modals and the open binder.
- Surfaces are separated by a 1 px line first, a shadow second. No glows.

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
- Nothing loops forever, except a spinner shown while work is running and the shelf dust (a chosen ambient
  effect, off with reduced motion or the Animations setting).
- `prefers-reduced-motion: reduce` and the "Animations" setting both turn movement into a short fade or
  nothing.
- Signature moments, all physical, none on the UI chrome:
  - taking a binder off the shelf and opening it; the page turn stays as it is;
  - dust drifting in the shelf's lamp light, with the room shifting slightly under the pointer;
  - a holographic foil on filled pockets: the light and a thin rainbow sheen follow the pointer and the
    card tilts a few degrees, like turning a real foil card under a lamp. It is the one gradient allowed,
    because it sits on the card, not on the interface.

## 7. Do and don't

**Do**
- Let the cards be the color: chrome is warm neutral, the accent is used sparingly.
- Keep focus visible: a 2 px brass ring with a 2 px offset on `:focus-visible`, everywhere.
- Make targets at least 28 px tall on desktop (32 px in the toolbar), and space them out.
- Group the toolbar by task: page (add, delete), view (zoom), output (prices, share, PDF).
- Use native-feeling controls: switches for on/off settings, segmented controls for 2–4 choices, a select for
  longer lists.

**Don't**
- No gradient blobs, dot grids, glows or pulsing elements. Dust lives only in the shelf's lamp light.
- No uppercase labels with wide tracking (except the engraved plates and spines).
- No "Powered by" footer inside the app; credits live in About.
- No disabled pill that only says something is off; hide the value or show an action.
- No hardcoded colors or shadows in components: tokens only.

### Platform differences

| | macOS | Windows |
|---|---|---|
| Window | Standard frame for now. Open: `hiddenInset` with the traffic lights in the toolbar, once the collapsed rail can host them | Standard frame. Open: `titleBarOverlay` matching `--bg-surface` |
| Font | SF Pro (system) | Segoe UI Variable |
| Primary button | Right of a dialog, after Cancel | Right of a dialog, after Cancel |
| Shortcuts | ⌘ | Ctrl |
| Corners | Radii as above | The same radii (Windows 11 uses rounded corners too) |
| Background color | `backgroundColor` follows `nativeTheme` | The same |
