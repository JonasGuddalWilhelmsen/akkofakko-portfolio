# Dashboard polish brief — the weekly overview (30 December 2026)

Four designers work in parallel, each in their own folder. The point is to
replace **one card** on the Today screen: the old "Weekly nutrition" four-row
column grid. Everything else about Today stays Orbit.

## What the user said

> I love the circle with the overview of the kcal, but I don't think the weekly
> overview with the columns underneath it is strictly necessary, feels slightly
> bloated, it's kinda the same thing twice. Make a better weekly overview. eg.
> wave chart from monday to sunday for each macro overlapping each other, don't
> need the kcal reading on the right side of it. or think of something different,
> that's just an immediate idea. Give me previews in folders like yesterday.

Read that literally:

- **Keep the energy arc and everything around it.** Same top bar, date row,
  hero arc, macro rails, yellow Log food action, supporting actions, timeline,
  bottom bar.
- **Remove the old weekly card completely** (no four macro rows, no columns of
  bars, no Consumed/Remaining toggle, no kcal reading on the right).
- **Design a new weekly overview for the three macros across Monday–Sunday.**
  The circle already shows today's energy; the weekly card must add something
  new, not repeat kcal.
- It should work in the real app, not only as a pretty picture: real values,
  not-tracked days, today's partial day, light theme, 320 px width and large text.

## Read this first (read only, do not edit)

- `redesign/DASHBOARD-BRIEF.md` — this file.
- `redesign/3-orbit/index.html` and `redesign/3-orbit/shots/01-today.png` —
  the look and the Today screen that was chosen yesterday. Copy its visual
  language: ink, layered cards, light-blue accent, yellow only for Log food,
  system sans, tabular numerals, big readable type, 44 px targets.
- `preview/shots/mobile-01-today.png` — the current app's Today as built.
- `redesign/render.py` — renders every `.screen[data-name]` in your folder.

Do not read or edit `app/`. Do not edit anything outside your own folder.

## Non-negotiable LHON rules

The user has LHON: central vision loss, reduced contrast sensitivity, and both
colour axes affected. He reads at maximum zoom and often with a screen reader.

1. **Blues and dandelion yellow are the colours he sees.** Light blue `#a8c8ff`,
   royal blue `#4169e1`, dark blue `#263d78`, yellow `#f2ce45`. Mint/teal reads
   as "light", not as a hue; sand is a brightness too. Mint and sand may be data
   marks or labels, never the only carrier of meaning, never a big bright fill.
2. **One yellow per screen.** Log food is the one yellow button. Yellow is never
   text. Supporting controls are blue outline or quiet dark.
3. **Contrast:** primary text at least 7:1 on its surface, secondary at least
   4.5:1, borders and focus rings at least 3:1. Measure the real colours and put
   the numbers in NOTES.md.
4. **Never encode meaning by hue alone.** Every series and state needs a second
   cue: a label, a line style (solid/dashed/dotted), a point shape, a number, or
   a word. Over/under target and "not tracked" must be readable in words/shape.
5. **Nothing essential below 14 px at 1×.** Body text 16 px or larger. Tap
   targets 44 px or more. Numerals tabular.
6. **A day with nothing logged is not a zero and not a fast.** In any chart,
   not-tracked days are gaps or explicit missing markers, never zero values,
   never a line dropping to the baseline, never averaged in. Show them as
   "not tracked" in visible or screen-reader text.
7. **Today is in progress.** Tuesday's values are "so far". If your chart joins
   or marks today, make it visibly distinct (hollow point, small "today" word,
   partial style) rather than pretending it is a finished day.
8. **No hover-only information, no external requests, no web fonts, no network.**
   Everything is a self-contained HTML file with inline CSS/SVG/JS.

## Exact content to use in every mockup

Use this copy so the designs compare fairly. System sans only; tabular numerals.

Top bar: brandmark + **Akko Fakko**; settings button.

Date row: **Tuesday 29 December 2026**, previous and next arrows, no Today
button when already on today.

Hero card (unchanged from Orbit):
- eyebrow **TODAY'S ENERGY**; right **1 460 / 2 700 kcal**
- arc showing 54% (solid light blue on a dark steel track)
- big **1 240** with **left**
- below **1 460 of 2 700 kcal**
- Protein **96 / 150 g**; Fat **44 / 75 g**; Carbs **148 / 356 g**; rails at
  64%, 59%, 42%
- Mark "today so far" or partial-day subtly if you need to; do not redesign
  this card.

Actions (unchanged):
- **+ Log food** — the one yellow filled button
- **Scan barcode**, **AI**, **Quick kcal** — blue outline / quiet buttons

Timeline (unchanged, newest last):
- **Skyr with berries** · 07:20 · 250 g · 168 k 22p 2f 16c · Edit
- **Chicken salad** · 12:10 · 380 g · 430 k 38p 21f 19c · Edit
- **Protein shake** · 15:05 · 400 g · 210 k 30p 3f 12c · Edit
- **Overnight oats** · 19:40 · 420 g · 652 k 44p 18f 101c · Edit

Bottom nav: Today (active), Foods, Weight, Review, Journal. Fixed at the bottom
of the 844 px screen. Make sure content can scroll clear of it.

### Weekly data — Sample A (the default week)

Monday to Sunday. Targets are 150 g protein, 75 g fat, 356 g carbs per day
(2 700 kcal). Only macros belong in the new card; **no kcal average, kcal
axis, or kcal legend**.

| Day | Protein (g) | Fat (g) | Carbs (g) | State |
|---|---:|---:|---:|---|
| Mon | 148 | 71 | 326 | tracked |
| Tue | 96 | 44 | 148 | today, in progress (so far) |
| Wed | 151 | 74 | 342 | tracked |
| Thu | 149 | 72 | 334 | tracked |
| Fri | 154 | 77 | 346 | tracked |
| Sat | — | — | — | not tracked |
| Sun | — | — | — | not tracked |

- **5 of 7 days tracked.**
- Tracked-day averages (include today so far): Protein **140 of 150 g/day**;
  Fat **68 of 75 g/day**; Carbs **299 of 356 g/day**.
- As share of target, the tracked daily points are roughly:
  - Protein: Mon 99%, Tue 64%, Wed 101%, Thu 99%, Fri 103%
  - Fat: Mon 95%, Tue 59%, Wed 99%, Thu 96%, Fri 103%
  - Carbs: Mon 92%, Tue 42%, Wed 96%, Thu 94%, Fri 97%
- Sat and Sun are past/future gaps in the preview only. They must appear as
  **not tracked**, never as zeros.

### Weekly data — Sample B (the sparse state, only for the 4th screen)

- Mon tracked: Protein 146, Fat 69, Carbs 315.
- Tue (today, in progress): Protein 58, Fat 24, Carbs 79.
- Wed–Sun: not tracked.
- **2 of 7 days tracked.**
- Use this only in the `sparse` screen so we can see how the card degrades
  when most of the week is missing.

## What every folder must contain

Your folder is named below. Work **only** inside it.

```
redesign/<your-folder>/
  index.html      self-contained, inline CSS/SVG/JS, no external requests
  NOTES.md        idea, why it is not more of the same, palette/type, measured
                  contrast, how missing days and today are handled, what you
                  would do next, and any phone-width/text-scale checks you ran
  shots/          rendered by python3 redesign/render.py <your-folder>
```

`index.html` has a neutral grey backdrop, stacked captions and **four**
390 × 844 sections, in this order on load:

1. `data-name="today"` — dark theme, top of Today at scroll 0. The new weekly
   card sits in the old slot: after the actions, before Timeline. It can be
   partly below the fold here, as in the real app.
2. `data-name="week"` — dark theme, same Today scrolled so the **whole new
   weekly overview card is visible** (show some surrounding context above and
   below; hide scrollbars). This is the main screenshot we will compare.
3. `data-name="light"` — light theme, same layout, scrolled to the weekly card.
   Use Orbit's light tokens: paper `#f2ede2`, card `#fbf8f1`–`#f4efe4`,
   primary ink `#161920`, secondary `#384050`, label/blue `#1e3fa3`, borders
   `#73767d`, sand `#8c6730`, mint `#145c4c`, yellow stays `#f2ce45` with dark
   text. Check contrast again on light — do not just swap colours blindly.
4. `data-name="sparse"` — dark theme, Sample B, scrolled to the weekly card.
   Show how the design handles a mostly empty week without looking broken.

Give each section a visible caption above it (e.g. "Today — dark", "Week
overview", "Week overview — light", "Mostly empty week"). Use an inline script
to set the scroll position for sections 2–4 before screenshots. Sections are
390 × 844 with overlay scroll hidden; the fixed bottom nav must be visible in
each shot. Test 320 px width and 1.3× text as a check, even though the four
shots are 390 px.

Render your own screenshots and **look at them** with the read tool:

```bash
python3 redesign/render.py <your-folder>
```

Iterate at least twice: check that the week card is fully inside shots 02–04,
nothing overlaps the bottom nav or screen edge, numbers don't wrap awkwardly,
lines/areas are not misleading at the gaps, and the light theme is readable.
You can run small Playwright checks for 320 px and 1.3× text; report them in
NOTES.md. If a Playwright script is needed, put it in your own folder or use
an inline python heredoc — do not edit `tools/` or `redesign/render.py`.

## The four assignments

### `redesign/5-tides` — overlapping wave chart

The user's immediate idea, done with care. A smooth or stepped wave/area chart
of **protein, fat and carbs from Monday to Sunday, overlapping on one plot**.
Because the three macros have very different gram targets (150 / 75 / 356 g),
do not plot raw grams on one axis without solving that. Plot **percent of daily
target** (all three share the 100% guide), or use another clearly explained
scale. Use the three Palette data marks (light blue, sand, mint/light) plus
line styles / point shapes / direct labels so meaning never depends on hue.
Show the 100% target guide, make today distinct, and break the lines at Sat–Sun
(do not connect Sat as zero). Weekly averages or a compact legend must carry
real gram values. No kcal axis, kcal average or kcal value in the card. No
generic neon dashboard look: it should feel like Orbit — calm, precise, dark
layered card. Avoid huge empty plot area; it will sit on a 390 px phone.

### `redesign/6-river` — a river of the week's macro balance

A different chart idea: seven days as **stacked macro composition**, a calm
river / stacked band showing each tracked day's share of energy from protein,
fat and carbs (protein and carbs 4 kcal/g, fat 9 kcal/g), Monday to Sunday.
Do not print kcal numbers; the shape is about **balance**, not energy total.
Missing days are gaps / breaks in the river, not zero-width drops or fake
interpolation. Make the three bands distinguishable without hue (labels inside
or beside bands, patterns/edges, direct legend). Show something concrete that
the old card did not: e.g. the weekly average split, or target share guidance,
and actual gram averages. Keep it legible at 390 px with big type and no
micro-labels. If a stacked river cannot be made accessible and clear, you may
solve the same "weekly balance" brief with a related non-wave form, but keep
it clearly distinct from a multi-line wave chart.

### `redesign/7-steps` — small multiples with target marks

Three compact aligned **small multiples**, one per macro (Protein, Fat, Carbs),
each across Mon–Sun on its *own* scale with a target tick/guide and the weekly
average written out ("140 of 150 g/day"). This trades the overlapping wave for
maximum legibility. Keep the three rows visually calm and clearly grouped in
one card (not three separate cards). Use the shortest honest chart form —
points and line segments over tracked days, target ticks, today hollow, missing
days as gaps with a dash, not zero. No kcal anywhere in the weekly card. Show
day initials once under the shared week axis so the card stays compact. Think
about how the three mini charts read with a screen reader and at 1.3× text.

### `redesign/8-wildcard` — your own idea

Free rein, with one job: replace the old weekly columns with something that
adds insight instead of repeating the day. It must still cover the three
macros across Monday–Sunday (Sample A and B), handle today and not-tracked
days honestly, and follow every rule above. It can be chart-free, spatial,
typographic, a weekly report, a set of seven-day patterns, whatever you can
defend. Do **not** just re-skin a line chart or the old four-row grid. Put it
in `redesign/8-wildcard/`; we may rename the folder afterwards.

## Report back (under 250 words, plain text)

- Which folder you built.
- The concept in one or two sentences.
- How the four required screens are laid out and anything we should know
  before looking at the shots.
- The palette and type sizes used, and measured contrast numbers.
- Width / text-scale checks you actually ran.
- The one thing you would fix next.
