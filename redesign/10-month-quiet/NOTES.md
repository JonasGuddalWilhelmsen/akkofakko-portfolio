# Quiet monthly options — EMA only

Second monthly pass after “the blocking bars take too much attention”. Two 390 × 844 panels; see both together on `../sheets/10-month-quiet.png`, or individually in `shots/01-shared.png` and `shots/02-lanes.png`. Same Orbit shell and month summary as before (25 of 29 days tracked; 24 completed; averages and below/above counts unchanged; static “This month” chip).

**Chosen:** Option 1 (shared EMA) has been folded into `../5-tides/` as its `03-month` state, with the week/month dropdown. Per the next round of feedback, the visible “Not tracked” line and the four small gap ticks below the plot were then removed from both quiet panels — the month card now only carries the date range “1–29 December 2026” and the EMA key.

## What changed from `9-month-ideas`

- Removed every full-height not-tracked column and the daily raw dots. Also removed the gap ticks and “Not tracked: …” text from the quiet panels; untracked days now only show up as the top count (“25 of 29 days tracked”) and inside Daily breakdown.
- Removed the Today column band. Today (29 Dec) is only the underlined, lightly backed day label, as in the weekly card, and stays out of the plot and averages.
- Tightened the scale to 85–107% (labelled grid 85, 90, 95, 100, 105) now that raw daily dots no longer set the outer range. EMA values span 88.9–104.0%, so the three curves and their divergence are easier to read. All three use α = 0.30 over completed days; lines carry across untracked days without markers there.

## Options

- **Option 1 — shared EMA (`01-shared.png`).** One plot, three smooth lines, end shapes and the 100% target rule. Closest to the weekly Tides look and the most compact card (592 px at 390). Chosen and folded into `5-tides`.
- **Option 2 — three lanes (`02-lanes.png`).** One 68 px lane per macro on a shared 85–107% scale, each with its own solid 100% rule, left text label and end shape. Least crossing; caption states the shared scale. Card is 631 px at 390.

## Contrast and checks

- Same Orbit tokens as `5-tides`; all text passes. `audit.py 10-month-quiet`: 673 text runs, zero failures; lowest 7.30:1 on the underlined 29. Target rule 4.42:1, gridlines 4.42:1 at reduced opacity for secondary guides.
- Plot is `aria-hidden`; averages and below/above counts are ordinary text; hidden summary says the lines are a 0.30 EMA and carries across untracked days (no gap dates on the monthly card). Details disclosure remains 44 px and keyboard-openable.
- Playwright Chromium at 390 and 320 px, 100% and 130% root text: no horizontal or card overflow. Card heights: shared 592 / lanes 631 at 390; shared 817 / lanes 886 at 390 with 130%; shared 725 / lanes 782 at 320; shared 865 / lanes 934 at 320 with 130%. No live screen-reader session.
