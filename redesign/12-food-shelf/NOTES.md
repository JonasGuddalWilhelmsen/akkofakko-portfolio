# 12 · Recipe shelf — Foods tab redesign

## Concept

Recipes are treated as a growing collection, not an afterthought. The whole tab is
now one scrollable column: a compact brand header, a pinned search field, a
Foods / Recipes pill switch, then shelves. The Recipes shelf is a vertical stack of
bold cards — name, a "2 portions" chip, kcal per portion, a P / F / C macro line,
a heart and a Log pill. It is a shelf, not a table: each card has a rounded bowl
badge, its own surface gradient and a 20px radius.

Every action that used to live in the five full-width buttons at the bottom of a
long scroll now lives in a **fixed footer dock** of round icon buttons, sitting
directly above the five-tab bar. The dock and nav never scroll, so they are
available from anywhere in a long recipe list. Nothing was lost — three of the five
actions moved into a real bottom sheet behind a "More" circle.

## Screens (shots/ in DOM order)

1. `01-library.png` — dark, default Foods tab at the top of the scroll: header,
   search, Foods/Recipes switch, Favourites (Overnight oats, Tine sa Fettfri Skummet
   Melk) and the compact Food library card ("668 foods saved. Start typing to
   search."). Dock visible.
2. `02-recipes.png` — Recipes selected: 10 recipes, the list runs off the bottom
   behind the fixed dock, which stays put. Heart + Log on every card.
3. `03-search.png` — query "skummet": one result, "1 of 669 foods match", clear
   button, dock visible.
4. `04-light.png` — the Recipes shelf in the light theme; dock and nav fully
   legible on the light surfaces.
5. `05-more.png` — the More bottom sheet open over a dimmed Foods screen: three
   secondary actions, each a full-width row with icon, label and one-line help,
   plus a close button. The dimmed dock and nav stay visible below the sheet.

## The dock

Fixed footer, three round buttons in a raised pill cluster, 14px apart, centred.

- **Scan a barcode** — yellow 52px circle, the one yellow control on the screen.
- **New recipe** — 48px blue-outlined circle.
- **More actions** — 48px neutral circle, `aria-haspopup="dialog"`,
  `aria-expanded` true on the sheet screen.

Inside the More sheet, each row is a real button, 64px tall:

- "Look up a food by name" — search icon, "Search the food library"
- "New food from a photo" — camera icon, "Add a food by taking a photo"
- "New food per 100 g" — scale icon, "Enter nutrition per 100 g"

Other exact accessible names used: "Add Overnight oats to favourites" /
"Remove Overnight oats from favourites" (and the same for Tine sa Fettfri Skummet Melk),
"Log Overnight oats", "Log Tine sa Fettfri Skummet Melk", "Log Chicken and rice bowl" (and the
other eight recipes), "Clear search", "Settings", "Search foods and recipes",
"More actions", "Close more actions".

**What moved / what dropped.** The old "Add more" card of five full-width buttons is
gone. Scan a barcode was promoted to the yellow dock circle; New recipe got its own
dock circle; Look up a food by name, New food from a photo and New food per 100 g
moved into the More sheet. Nothing was dropped, and the Favourites / library
controls are no longer behind a scroll. The dock button text was dropped from the
visible UI (icons only) — TalkBack still reads the full action name.

## Icon shapes

Crisp inline SVG, 2px round strokes, no emoji: a viewfinder with four bars
(barcode), a bowl with a plus above it (new recipe), three dots (more), a
magnifier, a heart, a camera, a bathroom scale, a chevron, a gear, and five tab
icons (sun for Today, bowl for Foods, scale for Weight, clipboard-check for Review,
notebook for Journal). Every decorative SVG is `aria-hidden="true"
focusable="false"`.

## Palette and measured contrast

Orbit tokens, dark: page `#0f1317`, card `#242e38 → #1a222a`, dish tile
`#293540 → #1e2832`, nav `#151c23`, text `#f4f5f2`, secondary `#b9c6d2`, blue
`#a8c8ff`, yellow `#f2ce45` on `#161a16`, sand `#e0bd8a`, mint `#9ad7cb` (mark
only), borders `#8194a8` / `#748597`.

Light: page `#f2ede2`, card `#fbf8f1 → #f4efe4`, tile `#fffdf8 → #f4efe4`, text
`#161920`, secondary `#384050`, blue `#1e3fa3`, border `#73767d`, yellow edge
`#675920`.

Measured on the actual surfaces (Python relative-luminance, then confirmed by
`audit.py`): text 12.6:1 on card and 17.0:1 on page (dark), 15.3:1 on card (light);
secondary 7.9:1 dark / 9.1:1 light; blue 8.1:1 dark / 8.0:1 light; blue on the
selected pill 10.4:1 dark / 9.2:1 light; yellow ink on yellow 11.5:1. Borders and
dividers sit at 3.3–4.5:1 against the surfaces they bound, so the 3:1 non-text
floor holds. The mint token is kept as a decorative mark colour only and never
carries meaning; macro letters are blue on the dish tile (7.4:1 on the lighter end
of the gradient, 8.8:1 on the darker end).

## Type scale

System sans stack, tabular numerals throughout. Page title 30px/750, card and
section headings 20px/750, dish and row names 17–18px/750, body 16px, secondary
16px, annotations and chips 14px, nav labels 13px. Tap targets: hearts, Log pills,
dock circles, nav items and sheet rows are all ≥44px (dock circles 48–52px,
sheet rows 64px).

## Checks

`python3 redesign/audit.py 12-food-shelf` — 292 text runs, **0** below 3:1, **0**
between 3 and 4.5:1, **0** between 4.5 and 7:1 on body text. The lowest ratio in
the whole mockup is 7.84:1.

Playwright layout check at 390 and 320 wide × 100% and 130% root font size
(`/tmp/opencode/check_food_shelf.py`), zero issues in all four configurations:

- document scrollWidth never exceeds clientWidth (390/390, 320/320); no horizontal
  overflow inside any screen or scroll region.
- dock circles 52/48/48px with 14px gaps, always inside the screen and inside the
  dock row; dock and nav do not move when the content scrolls (delta 0.0px).
- nav 75px tall in every configuration, labels never overflow their item.
- the last content row is fully visible above the dock when scrolled to the
  bottom in every screen and configuration.
- 110 buttons, 0 without an accessible name; 115 SVGs, 0 missing
  `aria-hidden`/`focusable`; 5 search inputs, 0 without an accessible name; exactly
  one `aria-current="page"` per screen; the More sheet exposes 3 rows.
- search placeholders measured against the input's real content width at every
  size (longest is "Search recipes"), none clipped.

`/tmp/opencode/food-shelf-320-130.png` is the 320px / 130% screenshot of the
Recipes screen scrolled to the bottom; the last recipe card sits clear of the dock.

## Accessibility

The dock is three icon-only buttons, so the accessible name is the only thing
carrying the action: each one has an exact, descriptive `aria-label` ("Scan a
barcode", "New recipe", "More actions") and the decorative icon is hidden from
assistive tech. Hearts are real `aria-pressed` toggles whose label names the food
("Add Overnight oats to favourites" / "Remove …"), the Foods/Recipes switch is a
two-button group with `aria-pressed` plus a visible check mark, and the current tab
is marked with `aria-current="page"`, a filled surface, a border and bold weight —
never hue alone. The More sheet is a real `role="dialog" aria-modal="true"`
labelled by its heading, opened from a button that carries `aria-haspopup` and
`aria-expanded`; its rows keep the full action names. Focus is a 3px blue ring at
2px offset everywhere. Nothing depends on the mint hue, nothing is smaller than
44px, and the layout survives 320px at 130% text with no clipping and no horizontal
scrolling.

## Next step

Take this into the app as the real Foods tab: wire the dock to the existing scan,
recipe and photo flows, make the More sheet a real modal with focus trapping and a
Escape close, and let the search field filter the library live as the user types.
