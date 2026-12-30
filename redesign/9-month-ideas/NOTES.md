# Monthly view options — EMA and not-tracked columns

Follow-up to `5-tides` after feedback that the 25-day connected-line month is too cluttered. Four 390 × 844 panels; start with `shots/01-shared-slate.png`, or view all four on `sheets/9-month-ideas.png`. Each panel reuses the Orbit shell and the same month summary above the chart (25 of 29 days tracked; 24 completed; averages and below/above counts unchanged). The period control is a static “This month” pill in these explorations.

## Options

- **A — shared EMA, slate columns (`01-shared-slate.png`).** One plot, three 0.30 EMA lines (solid/circles, dashed/squares, dotted/diamonds) with small daily dots behind them. Recommended baseline: compact, smooth, and reads as one monthly tide. Same 80–112% scale as the lanes option, labelled grid at 80/90/100/110%.
- **B — shared EMA, dark-rust columns (`02-shared-rust.png`).** Identical chart to A with the rust column treatment, to judge the colour the user floated.
- **C — three lanes, slate columns (`03-lanes-slate.png`).** One 66 px lane per macro on a shared 80–112% scale; each lane has its own 100% target rule, daily dots and EMA. Missing-day columns run through all three lanes as full-height strips. Least crossing clutter; the cleanest read of “protein near target, fat drifting down, carbs mostly under”.
- **D — three lanes, plum columns (`04-lanes-plum.png`).** Identical to C with a muted plum column treatment.

Colours can be mixed with either layout. **Slate** `#2c343e` fill / `#95a3b3` hatch is the recommendation: neutral, not an alert, and clearly not one of the three trace hues. **Rust** `#332124` fill / `#d18f82` hatch is a true dark red, but red usually reads as error and can look muddy with red-green colour-vision deficiency (the hatch, column shape and “Not tracked” key keep the meaning from depending on colour alone). **Plum** `#2c2434` fill / `#bda0d2` hatch is a warmer alternative that stays distinct from blue protein, sand fat and mint carbs.

## How the EMA is defined

- α = 0.30, starting at the first completed day: `ema = 0.30 × today's % + 0.70 × previous ema`, where % = grams ÷ that macro's target × 100. It is updated only on completed tracked days (24 days); today (29 Dec, partial) is excluded from both dots and EMA, same as in `5-tides`.
- The EMA line connects consecutive observations even across an untracked day, so it flows through the hatched columns; no marker is placed in an untracked column and the line is a trend, not a reading there. The raw daily dots exist only on completed tracked days.
- Missing-day runs: 6 Dec (one column), 13–14 Dec (one two-day column), 21 Dec (one column). 72 daily dots (24 days × 3 macros), 3 end markers.
- Final EMA values (% of target): Protein 99.4, Fat 95.7, Carbs 90.6; daily range 82.0–109.3% fits the 80–112% tight scale. Titles/counts are identical to the `5-tides` month sample: Protein 150 of 150 g (12 below, 11 above, 1 on target); Fat 73 of 75 g (16 below, 7 above, 1 on target); Carbs 328 of 356 g (22 below, 2 above).
- Chart key below the plot: “Dots are daily % · lines are EMA (α 0.30)”. Lanes add “Shared scale 80–112% · solid rule is 100% target”. Date range and a hatch swatch key sit underneath: “1–29 December 2026 / Not tracked: 6, 13, 14, 21”.

## Contrast and accessibility

- Reused Orbit tokens: text `#f4f5f2` 12.60:1, secondary `#b9c6d2` 7.93:1 against the lower-contrast end of the card gradient; trace blue 8.12:1, sand 7.76:1, mint 8.51:1; target rule `#8194a8` 4.42:1; edge `#748597` 3.64:1.
- Hatch strokes vs card `#242e38`: slate 5.36:1, rust 5.23:1, plum 5.99:1; vs their fills 4.90/5.75/6.47:1. The fills are only a subtle tint (about 1.1:1) and the diagonal hatch plus the labelled swatch carry the meaning, so the columns do not depend on hue. Daily dots at 62% opacity stay at least 3.66:1 against the card.
- Plot is `aria-hidden`; daily breakdown remains ordinary text with tap/Enter/Space. A hidden monthly summary spells out averages, counts, the EMA rule, untracked dates and the in-progress day. Trace meaning uses line pattern + marker shape + text key, never hue alone.
- `audit.py 9-month-ideas`: 1,344 text runs, zero failures; lowest text ratio 7.30:1 (underlined “29” on the today band).

## Checks

Rendered with `python3 redesign/render.py 9-month-ideas` (four shots) and inspected all four PNGs plus the contact sheet. Playwright Chromium at 390 and 320 px wide, each at 100% and 130% root text: no horizontal or card overflow, no missing elements. Card heights at 390 default: shared options 621 px, lanes options 646 px; at 320 default: 735 / 778 px; at 390 with 130% text: 827 / 882 px. At 320 px the averages stack and the chart still fits; at 130% the card scrolls inside the panel. Summary disclosure is 44 px tall. No live screen-reader session was run.

## Next step

Pick one layout and one column treatment (any layout/colour pairing works), or ask for a version without the daily dots. Then fold it into `5-tides`’ month state with the real week/month dropdown and light-mode contrast pass; only after approval, build into `app/`.
