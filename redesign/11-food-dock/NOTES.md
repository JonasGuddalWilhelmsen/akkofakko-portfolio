# 11 · Quiet dock — Foods tab

**Direction in one line:** keep the Foods tab you already know (Favourites, Food
library, results) but declutter it, and move every add-an-action off the end of
the scroll into a fixed four-circle dock that sits directly above the bottom nav.

Folder: `redesign/11-food-dock/` — `index.html`, `shots/01-library … 05-more.png`,
`checks.py` (the Playwright check, safe to re-run).

## Concept

The old tab ended in a card of five full-width buttons. With many recipes that
card is a long scroll away, so the actions are not there when you want them. The
dock is a fixed row in the screen's own grid — content row, dock row, nav row —
so the library scrolls on its own and never hides under it. Four circles, one
yellow primary, one blue outline, two quiet dark, each with a permanent short
label under it.

Nothing was removed. The five real actions are split four in the dock plus two
in a **More** sheet (one action is in the dock *and* not in the sheet, so the
counts are 4 + 2 = 5).

## Screens

1. **library** — dark, top of scroll. Favourites (Overnight oats, Tine sa Fettfri
   Skummet Melk, each with a heart toggle and Log), Food library with search,
   Foods/Recipes segmented pills, and the empty state "668 foods saved. Start
   typing to search." Dock fixed below.
2. **recipes** — Recipes selected, ten real recipe names scrolling, the list
   continues past the fold while the dock stays put (scripted `scrollTop` so the
   cut lands between rows, never through a line of text).
3. **search** — query "skummet", one result, "1 of 669 foods match".
4. **light** — light theme of the library, dock unchanged in shape and legible.
5. **more** — bottom sheet over a dimmed Foods screen, with the two secondary
   actions, a 44px close button, and the dock still visible behind the scrim.

## Dock actions (exact accessible names)

Dock, 52px circles, 40px apart at 390 wide (24px at 320):

- **Scan barcode** — yellow disc, dark barcode-brackets icon, label "Barcode".
- **New recipe** — blue-outline disc, book-with-plus icon, label "Recipe".
- **New food from a photo** — quiet dark disc, camera icon, label "Photo".
- **More ways to add food** — quiet dark disc, three dots, label "More";
  `aria-haspopup="dialog"`, `aria-expanded` false (true on the sheet screen).

More sheet rows (60px tall, icon in a circle, full label, chevron):

- **Look up a food by name**
- **New food per 100 g**
- **Close more actions**

Moved: "Look up a food by name" and "New food per 100 g" left the tab body for
the sheet. Dropped: nothing — the old "Add more" card of five stacked buttons is
gone, its five actions all still reachable. "Scan barcode" is the single yellow
control on every screen; the sheet has no yellow.

## Icons

All hand-drawn inline SVG in one sprite, `stroke-width` 2–2.2, round caps and
joins, no emoji, `aria-hidden="true" focusable="false"` on every one. Barcode =
four viewfinder corners plus four bars; recipe = open book with a plus; photo =
camera with a lens ring; more = three filled dots; plus gear, magnifier, heart
(outline and filled), chevron, close, price tag, and the five tab icons (calendar,
bowl, scale, bar chart, notepad). The brand mark is the octagon with three blue
bars and the yellow dot.

## Palette and measured contrast

Dark: page `#0f1317`, card gradient `#242e38 → #1a222a`, raised `#232d38`,
nav/dock `#151c23`, text `#f4f5f2`, secondary `#b9c6d2`, blue `#a8c8ff`,
yellow `#f2ce45` with ink `#161a16`, borders `#8194a8` and edge `#748597`,
divider `#6b7b8b`, field `#111920`. Mint is unused, so no meaning rides on hue.

Measured (WCAG ratio, computed on the real surface):

- text on card 12.60:1 (darkest gradient stop) to 14.69:1; on nav/dock 15.70:1
- secondary on card 7.93:1 to 9.24:1; on dock 9.88:1
- blue on card 8.12:1 to 9.47:1; on dock 10.12:1; on the field 10.45:1
- yellow disc against the dock 11.20:1; `#161a16` on yellow 11.47:1
- borders: `#8194a8` 4.42:1 on card, 4.48:1 on raised; card edge `#748597`
  3.64:1; divider `#6b7b8b` 3.70:1 — all above the 3:1 non-text floor

Light: page `#f2ede2`, card `#fbf8f1 → #f4efe4`, nav/dock `#fbf8f1`, active nav
`#e9e2d4`, text `#161920`, secondary `#384050`, blue `#1e3fa3`, border and
divider `#73767d`, field `#fffdf8`, yellow edge `#675920`.

- text on card 15.34:1 to 16.58:1; secondary 9.08:1 to 9.81:1
- blue on card 7.98:1 to 8.63:1; `#fbf8f1` on blue 8.63:1; blue on active nav 7.10:1
- border `#73767d` 3.97:1 on card, 4.47:1 on the field; yellow edge `#675920`
  against yellow 4.52:1

The More sheet keeps the dark surfaces in both themes (text 14.69:1, blue
9.47:1, borders 5.16:1), so it reads the same whichever theme is on.

## Type scale

Page title 30px, card heading 20px, item name 17px, body 16px, meta and all
small annotations 14px — nothing below 14px. Dock and nav labels 14px, dropping
to 12.5px only inside a container narrower than 340px so five tab labels still
fit at 320 wide. System sans stack, tabular numerals throughout. 22px card
radius, 1px borders, pill shapes, soft shadows.

## Checks

`python3 redesign/audit.py 11-food-dock` (from the repo root): **159 text runs,
0 below 3:1, 0 in 3–4.5:1, 0 body runs in 4.5–7:1.** Worst run 7.84:1 (the light
theme's "Your library" eyebrow).

`python3 redesign/11-food-dock/checks.py` at 390 and 320 wide, 100% and 130%
root font size — all four pass:

- document, screen and scroll-region horizontal overflow: 0 in every combination
- dock circles 52×52 everywhere, fully inside the screen; gaps 40px (390) / 24px (320)
- nav targets 75×58 (390) and 63×58 (320) — both dimensions above 44px
- no clipped text runs; scrolling to the bottom puts the last row's bottom above
  the dock top in all four (e.g. 320/130%: row bottom 1627, dock top 1668)
- 320px 130% screenshot: `/tmp/opencode/food-dock-320-130.png` (plus a recipes
  variant) — read and confirmed clean

## Accessibility

Every control is a real `<button>` or a real `<input type="search">` with an
`sr-only` label. Icon-only buttons carry the full action name, and where an item
is involved the name is in the label ("Log Overnight oats", "Add Tofu stir-fry to favourites",
"Remove Overnight oats from favourites"). Toggles use `aria-pressed`, the current tab
uses `aria-current="page"` and is marked by a filled surface plus bold plus a blue
outline, never by hue alone. Focus is a 3px blue ring at 2px offset on every
control, and the scroll region takes the same ring inset. Behind the sheet the
page, dock and nav are marked `inert` so TalkBack cannot wander into them. The
dock is a grid row, not an overlay, so nothing can hide under it; the scroll
region has 26px of trailing padding. No keyboard is opened automatically, and the
page makes no external requests — one inline SVG sprite, system fonts only.

## The tradeoff on the labels

An icon alone is not a label for this user, and a long-press or swipe to reveal
one is not discoverable with central vision loss. So the dock keeps a permanent
"Add food" heading and a permanent one-word cue under each circle: roughly 30px
of footer height and a slightly busier bottom edge, in exchange for a dock that
can be read at a glance or ignored entirely. TalkBack still reads the full action
name, and the sheet repeats the secondary actions in full words.

## Next step

Show the dock in the other tabs' empty states (a "Log food" primary on Today,
for example) so the footer reads as one system, and decide whether the dock
should hide when the on-screen keyboard is up — the current mockup never opens
the keyboard, so that case is still untested.
