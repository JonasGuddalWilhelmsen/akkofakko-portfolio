# The redesign team's folder

**Orbit was chosen and is now built into the app** (29 December 2026): its tokens,
cards, arc, bottom bar and sheets are in `app/www/css/app.css` and `app.js`. The
mockups below stay as the record of what was compared, and `render.py` still
re-renders any of them after an edit.

## Weekly-overview previews (30 December 2026)

Four follow-up designers worked from `DASHBOARD-BRIEF.md` to replace only the
old "Weekly nutrition" column grid on Today. Each folder holds a self-contained
`index.html`, 390 × 844 renders and `NOTES.md`. Most have four renders
(`01-today`, `02-week`, `03-light`, `04-sparse`); the chosen `5-tides` has five
after its 30 December refinement, adding `03-month` (its week/month dropdown,
tight scale and completed-day averages):

- **`5-tides/`** — three overlapping waves from Mon to Sun, plotted as percent
  of each macro's daily target; solid/dashed/dotted lines and circle/square/
  diamond points. Chosen path: the user's immediate wave idea. Refined with a
  **This week / This month** select, a tighter 100%-centred scale, and averages
  over completed tracked days only, with below/above/on-target counts in words.
  Week keeps the daily waves and not-tracked gaps; month (chosen from
  `10-month-quiet`, option 1) uses one 0.30 EMA curve per macro with no gap
  columns or not-tracked text.
- **`6-river/`** — a stacked river of each day's energy split between protein,
  fat and carbs, with shaped markers and average energy shares.
- **`7-steps/`** — three small multiples, one per macro, each with its own
  target guide, weekly average, over-target triangles and shared day axis.
- **`8-wildcard/`** — "Within reach": seven day dials counting how many macros
  landed within 5% of target, with selectable day detail and weekly averages.

A second follow-up folder **`10-month-quiet/`** removes the hatched columns and
daily dots entirely: EMA lines only (shared plot or three lanes; two panels).
Option 1 (shared EMA) was chosen and folded into `5-tides`’ month state, with
the not-tracked text and gap ticks removed per feedback.

A follow-up folder **`9-month-ideas/`** explores decluttering the monthly view
with a 0.30 EMA and a choice of shared plot vs three lanes, plus slate, rust
and plum hatched columns for not-tracked days (four panels; its own `NOTES.md`).

Reviewing tools for these four:

```sh
python3 redesign/render.py 5-tides 6-river 7-steps 8-wildcard
python3 redesign/dashboard_sheet.py   # per-direction strips + compare by screen
python3 redesign/check_dashboard.py   # screens, overflow (390/320), text, targets
python3 redesign/audit.py 5-tides 6-river 7-steps 8-wildcard
```

`sheets/<direction>-dashboard.png` is the screen strip for one direction (five
panels for Tides now); `sheets/dashboard-compare-<screen>.png` lines the
directions up on the same screen. Nothing in `app/` was touched.

## Foods-tab previews (30 December 2026)

Three designers worked in parallel on a redesign of the **Foods** tab, after
feedback that the row of five full-width add buttons sits at the bottom of a
long scroll once the recipe list grows. All three keep the fixed five-tab nav
and add a **fixed action dock** above it, using round icon buttons with full
TalkBack labels, and move the less-used actions into a **More** sheet:

- **`11-food-dock/`** — "Quiet dock": the familiar Favourites / Food library
  layout, decluttered, with four 52 px circles and a permanent one-word cue
  under each (Barcode, Recipe, Photo, More).
- **`12-food-shelf/`** — "Recipe shelf": recipes become first-class bold cards
  (portions chip, kcal per portion, P/F/C, heart, Log), with a three-button dock.
- **`13-food-command/`** — "Command bar": one floating capsule above the nav
  (yellow "Scan barcode" pill plus three circles), header subline and tidy rows.
  **Chosen direction.** Favourites, Recipes and Foods are three peer views, and
  Favourites holds recipes and foods in one list with each row labelled. Its
  footer was then taken from `11-food-dock` (calendar, bowl, scale, bar-chart and
  notebook icons) with the current tab marked by a raised neutral surface and bold
  white text — no blue highlight.

Each folder has five renders (`01-library`, `02-recipes`, `03-search`,
`04-light`, `05-more`) and a `NOTES.md`. Review them with:

```sh
python3 redesign/render.py 11-food-dock 12-food-shelf 13-food-command
python3 redesign/preview_sheet.py      # per-folder strips + overview + compare
python3 redesign/audit.py 11-food-dock 12-food-shelf 13-food-command
```

`sheets/foods-overview.png` puts the three directions side by side;
`sheets/compare-<screen>.png` compares one screen across all three.

## Weight-tab preview (30 December 2026)

- **`14-weight-command/`** — the `13-food-command` shell applied to Weight, with
  **Log weight pinned to the footer** so it never falls below the fold. Five
  renders: `01-weight`, `02-scrolled` (content at its end, footer still pinned),
  `03-light`, `04-log` (keypad sheet) and `05-chart` (full screen with zoom). The
  notes record the old 44 px of dead space between the last card and the tab bar,
  and how the three-row grid removes it.

**Both were built into the app on 30 December 2026** (`app/www/index.html`,
`css/app.css`, `js/app.js`): the three-view Foods tab with the pinned dock, the
pinned Log weight button, the measured `--foot` height, the neutral tab-bar
highlight and the inline icon sprite. The mockups stay as the record of what was
compared.

```sh
python3 redesign/render.py 14-weight-command
python3 redesign/preview_sheet.py 14-weight-command
python3 redesign/audit.py 14-weight-command
```

`sheets/14-weight-command.png` is the five-screen strip.

---

Four design directions for Akko Fakko, built in parallel on 29 December 2026, each
by its own designer working from one shared brief. Everything here is a **mockup**:
nothing in `app/` was touched, and none of it is wired to the real data.

```
redesign/
  BRIEF.md              the shared brief: the product, the LHON rules, the real
                        copy for all nine screens, the render recipe
  audit.py              measures the contrast of every text run in every mockup
  contact_sheet.py      builds the comparison sheets from the shots
  sheets/               <direction>-all.png, and compare-<screen>.png across all four
  1-signal/             index.html + shots/01…09 + NOTES.md
  2-ledger/
  3-orbit/
  4-terminal/
```

Each direction folder holds `index.html` (self-contained, no network requests, all
nine screens as 390 × 844 sections), the nine rendered PNGs, and `NOTES.md` with
its palette, type scale and reasoning.

## The four directions

**1-signal — one enormous number.** The remaining calories is the biggest thing on
the screen, like the readout on a laboratory scale. Macro rails are thin
tick-marked rails in a single blue, the timeline hangs off a time rail, and there
is exactly one yellow button per screen. Precision instrument.

**2-ledger — a day written down well.** Warm paper, editorial serif numerals, a
time rail down the left margin, generous ruled rows, and a real week table. The
calmest and the best crafted type; a dark Today variant is included.

**3-orbit — arcs and rings, done calmly.** A 240° calorie arc with the number
inside, macro rails each labelled with a number and a word, layered dark cards and
a floating log button. The best keypad of the four.

**4-terminal — mission control.** Monospaced tabular numerals, aligned columns,
hairlines, and the whole day on one screen with no taps. The most information per
screen and the highest contrast.

## What the audit found

`python3 redesign/audit.py` loads each mockup in Chromium and measures every
visible run of text against the background it actually sits on, alpha-blending up
the ancestors. Across the four directions: **1 510 text runs, zero below 3:1, and
zero body-text runs below 4.5:1.**

- 1-signal: 293 runs, worst 8.79:1 (the `+50` key)
- 2-ledger: 357 runs, worst 7.02:1 (the paper's `Edit the note`)
- 3-orbit: 579 runs, worst 8.38:1 (the review's small labels)
- 4-terminal: 281 runs, two at 3.62:1 — both are the *dimmed page behind a modal*,
  which is meant to be dim, so they are not defects. Its real floor is 4.85:1.

## The verdict

**Build Signal, and borrow three things.**

Signal is the one that answers this user's actual difficulty. He reads at maximum
zoom with a screen reader, so the screen's job is to put one number where his eye
already is and keep everything else quiet. Signal does that, it spends yellow
exactly once per screen, and it draws all three macro rails in one blue with the
meaning in the words and numbers — which matters, because a rail coloured mint is
a rail he cannot see as a colour.

The three borrowings:

1. **Orbit's keypad.** Its bottom sheet with a grab handle, a quiet empty heart and
   a compact readout is the best of the four, and the keypad is the screen he uses
   most.
2. **Ledger's week table.** Seven day columns with the numbers written in the
   cells and today marked by an outline, rather than bars whose length is the only
   signal. Bars stay as a second layer under the numbers.
3. **Ledger's serif display numerals** for the one hero number on each screen. It
   is the single detail that makes a page look set rather than generated, and a
   serif holds its shape better than a sans at large sizes.

Terminal's "everything on one screen" is the wrong trade here: it needs 14px rows
and it spends yellow on the week column, the hearts and the header at once. Keep
its status strip idea, leave the density.

**One thing to fix in Signal before building:** the bottom tab bar overlaps the
timeline's last row, so the scroll area needs bottom padding for it.

## Small follow-ups worth deciding

- **The icon.** Every direction echoes the three-bars-and-a-dot motif. The bars are
  mint today, which reads to him as light bars rather than a colour; re-tinting
  them royal blue with the dot in yellow would match the app's own buttons.
- **The tab bar.** Signal and Orbit both put words under the icons. Worth keeping:
  an icon alone is not a label.
