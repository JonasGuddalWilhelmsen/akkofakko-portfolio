# Command bar — the Foods tab

The Foods tab keeps one job: get food into the day. Instead of three stacked cards
and five full-width buttons at the bottom of a long scroll, everything you can add
lives in a single floating pill-shaped command bar that never moves. The page above
it is just the header, one search field, one compact three-way switch —
**Favourites / Recipes / Foods** — and rows.

`index.html` is self-contained: five 390 × 844 panels, no network requests, inline
SVG only, system sans, tabular numerals. `shots/01…05` are the renders.

## Favourites holds recipes and foods together

The switch has three peers, and **Favourites is the default view**. A favourite can
be either a recipe or a plain food, and they sit in one list, because the things
eaten most are a mix — a breakfast bowl is a recipe, a portion of rice is a food.
Every row says which it is, in a bold word before the numbers, so the type never
rests on an icon or a colour:

- **Breakfast bowl** — `recipe · 1 of 2 portions · 320 kcal · P18 F12 C34`
- **Rice** — `food · 130 kcal · P2.7 F0.3 C28 / 100 g`
- **Overnight oats** — `recipe · 1 of 4 portions · 200 kcal · P20 F10 C0`
- **Tine sa Fettfri Skummet Melk** — `food · 34 kcal · P3.6 F0.1 C4.7 / 100 g`

Each row keeps a heart (add or remove from favourites) and a Log button, so a
favourite is one tap to log. Recipe rows carry portions and per-portion kcal; food
rows carry per-100 g numbers, which is how the app stores them.

## Screens

- **01 library** — default Foods tab, dark, top of scroll. Brand bar, page header
  "Foods" with the subline "668 foods · 664 recipes", search field, the
  Favourites/Recipes/Foods switch, then the mixed Favourites list (two recipes, two
  foods, each with heart + Log). Command bar and nav pinned.
- **02 recipes** — Recipes selected, ten real recipe rows, list visibly running
  under the dock, which stays put. Proves the bar is fixed and always reachable.
- **03 search** — Foods selected, query "skummet", one result with "1 of 669 foods
  match" and a clear button.
- **04 light** — the Favourites view in the light palette; dock, capsule and nav are
  identical in shape and legibility.
- **05 more** — the More sheet open over the dimmed Foods screen and dock. Two
  big labelled rows (the actions not already on the bar) plus a close button,
  each 56 px tall with a 24 px icon.

## The command bar

A capsule, not a card: 64 px tall, fully rounded, 1 px border, soft shadow, sitting
on a solid strip above the 75 px nav. Inside, left to right:

- Yellow primary pill, 50 px tall, barcode icon + "Scan barcode"
  (`aria-label="Scan a barcode"`). It is the only yellow control on every screen.
- Circular icon button, document-plus, `aria-label="New recipe"`.
- Circular icon button, camera, `aria-label="New food from a photo"`.
- Circular icon button, three dots, `aria-label="More ways to add"`,
  `aria-haspopup="dialog"`.

The capsule is its own query container, so when the button's own em shrinks — narrow
phone or larger text — "Scan barcode" becomes "Scan" rather than clipping. The
accessible name never changes.

Icon shapes: barcode bars inside viewfinder brackets (scan); a document with a
folded corner and a plus (new recipe); a camera body with a lens circle (photo);
three dots (more). In the sheet, the name lookup is a magnifier over lines, and
"New food per 100 g" is a balance scale. The sheet only lists the two actions not
already on the bar, so nothing appears twice.

**Footer (chosen from `11-food-dock`).** The five-tab bar was taken from the Quiet
dock direction: calendar, bowl, scale, bar chart and notebook icons over 14 px
labels, 75 px tall. The current tab is marked by a raised neutral surface
(`--nav-active`, `#232d38` dark / `#e9e2d4` light) with a 1 px steel border
(`--line`), a white bold label and a white icon — no blue fill, no blue border, so
nothing in the footer is blue. The surface, border, bold weight and
`aria-current="page"` all carry the state, so it does not rest on colour.

## What moved, what was dropped

Nothing was dropped — all five actions from the old button card are still one tap
away, with the same names:

- **Scan a barcode** — yellow pill in the bar.
- **New recipe** — round icon button in the bar.
- **New food from a photo** — round icon button in the bar.
- **Look up a food by name** — moved into the More sheet, big labelled row.
- **New food per 100 g** — moved into the More sheet, big labelled row.

The old "Add more" card of five full-width buttons is gone, along with the
separate "Food library" card. Favourites stayed as one compact block; the search
field and the Favourites/Recipes/Foods switch now sit directly on the page instead
of inside a card. Every row (favourites, results, recipes) is name + meta on the
left, heart and Log on the right, separated by a 1 px divider rather than by a card.

## Palette and measured contrast

Orbit tokens, unchanged. WCAG sRGB ratios measured against the lower-contrast end
of each surface.

Dark — page `#0f1317`, card gradient `#242e38 → #1a222a`, capsule gradient
`#2b3845 → #1c2630`, nav `#151c23`, field `#111920`:

- Text `#f4f5f2` 12.60:1 on the card start, 14.69:1 on the card end, 17.04:1 on page.
- Secondary `#b9c6d2` 7.93:1 on the card, 10.72:1 on page, 9.88:1 on the nav.
- Blue `#a8c8ff` 8.12:1 on the card, 10.99:1 on page.
- Yellow: `#161a16` on `#f2ce45` 11.47:1; the pill itself 10.00:1 against the capsule.
- Borders: `#8194a8` 5.16:1 on the card end, 4.92:1 on the capsule; `#748597`
  4.24:1; quiet divider `#6b7b8b` 3.70:1, which is also the footer top edge.
- Selected surfaces: white on `#263d78` 10.39:1 (segmented control and filled
  heart). The active footer item is a raised `#232d38` surface with a `#8194a8`
  border and `#f4f5f2` text — 12.60:1 — not the blue surface. In light it is
  `#e9e2d4` with the `#73767d` border and `#161920` text — 13.55:1.

Light — page `#f2ede2`, card `#fbf8f1 → #f4efe4`, nav `#fbf8f1`, field `#fffdf8`:

- Text `#161920` 15.34:1 on the card, 15.06:1 on page.
- Secondary `#384050` 9.08:1 on the card, 8.92:1 on page.
- Blue `#1e3fa3` 7.98:1 on the card, 7.84:1 on page.
- Borders `#73767d` 3.97:1 on the card, 3.90:1 on page, 4.47:1 on the field.
- Selected surface white on `#1e3fa3` 9.15:1. Yellow keeps its `#675920` edge,
  4.52:1 against the yellow.

Yellow appears exactly once per screen and is never text. Mint is not used for
meaning anywhere in this direction.

## Type scale

System sans, tabular figures. Page heading 30 px/800, page eyebrow 14 px/750
uppercase in blue, page subline and body 16 px, card heading 20 px/760, row title
17 px/700, row meta and counts 14 px, nav label 14 px, scan label 16 px/780, sheet
row 17 px/700. Nothing below 14 px; annotations are 14 px.

## Checks

`python3 redesign/audit.py 13-food-command`: 153 text runs, **0 below 3:1, 0 runs
between 3 and 4.5:1, 0 body runs between 4.5 and 7:1**. Lowest text ratio 7.84:1
(the light eyebrow).

`python3 redesign/render.py 13-food-command` wrote the five PNGs, which were
inspected at 2× and iterated on (scan label threshold, nav wrapping, empty state).

Playwright, Chromium, at 390 and 320 px wide, each at 100 % and 130 % root font:

- No horizontal overflow in the document, in any screen, or in any `.scroll`.
- No text element leaves its scroll region; no button leaves the screen.
- Every control ≥ 44 px. Dock buttons 50 × 50 px (48 × 48 px at ≤ 352 px) with 8 px
  gaps, all inside the capsule and the screen. Nav buttons ≥ 58 px tall.
- The last content row is reachable above the dock when scrolled to the bottom
  (recipes overflow: 594 px at 390/100 %, 1 092 px at 390/130 %, 809 px at
  320/100 %, 1 234 px at 320/130 %).
- At 320 px with 130 % text the nav stays one row: the labels shrink slightly
  (0.74 rem) rather than wrapping or clipping, so the bar holds at 75 px.
- No external requests (file: only). One `.scan` per screen. All decorative SVGs
  are `aria-hidden="true" focusable="false"`. Every button and input has an
  accessible name.
- A 320 px 130 % screenshot was saved to `/tmp/opencode/food-command-320-130.png`
  and inspected.

## Accessibility

Every control is a real `<button>` or `<input type="search">` with a visible label
or an `aria-label` that carries the item name ("Add Overnight oats to favourites",
"Log Tine sa Fettfri Skummet Melk", "Scan barcode"). The heart is a real
`aria-pressed` toggle — outline heart means not saved, filled heart means saved, and
the label swaps between "Add … to favourites" and "Remove … from favourites", so
the state never rests on colour. The current tab uses `aria-current="page"` plus a
raised neutral surface, a steel border and bold white text — no blue — so the
footer highlight is shape and weight, not hue. Focus is a 3 px blue ring at 2 px
offset on the page and a 3 px blue ring at −3 px on the scroll region. Yellow is
spent once per screen. The search field is not focused on load, so no keyboard
opens. The More sheet is `role="dialog" aria-modal="true"` with a labelled close
button, and the Foods screen behind it is a dimmed `inert`, `aria-hidden` clone.
Nothing here was tested on the user's device or with TalkBack.

## Next step

Wire the bar to the real add flows and make the More sheet a proper modal with
focus trapping and focus restore. Then replace the static search with a live filter
over the 668 foods and 664 recipes, and check the dock on the Android build at the
user's largest text size before committing to the "Scan barcode" → "Scan" swap.
