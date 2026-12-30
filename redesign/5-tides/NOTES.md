# Tides — weekly and monthly macros

Start with `shots/02-week.png` (weekly) or `shots/03-month.png` (monthly). The energy arc answers “how much is left today?” The weekly wave shows day-to-day readings; the monthly view smooths them into one EMA line per macro so the under/over-target pattern is calm and readable.

`index.html` is self-contained. Five 390 × 844 panels: `01-today` (top of Today, This week), `02-week` (full week card), `03-month` (full month card, This month), `04-light` (week card in light), and `05-sparse` (two-day week). The native **This week / This month** select re-renders the card; tap, click, or use the keyboard. **Daily breakdown** opens with tap, Enter or Space. The surrounding Orbit controls are preview elements. The monthly state was chosen from `../10-month-quiet/` (shared EMA, option 1) with the not-tracked text removed.

## Reading the card

- **Completed tracked days only.** Today is in progress, so it is left out of both the averages and the plot. In the week it gets the shaded band and underlined label; in the month it is only the underlined “29” on the x-axis. Untracked days never enter the denominator. The note under the averages reads “Completed days only · today so far not plotted”; today’s grams remain under Daily breakdown as “today so far”.
- Each average is the mean of completed days, rounded to the nearest gram, shown against that macro’s daily target. Below/above/on-target counts are spelled out under it; a strict-majority count is bold. With one completed day (sparse), only “1 below” is shown.
- **Week wave:** each point is grams ÷ that macro’s daily target. Solid horizontal rule = 100% (`Target`); dotted guides at 85/90/95/105%. Protein solid/circles, fat dashed/squares, carbs dotted/diamonds; markers fan inside each day; curves stay within day runs. Today is highlighted but not plotted. Missing days break curves/fill and show one dash per gap plus “Not tracked” (or a key below the plot if space is tight).
- **Month view:** three smooth **EMA (α = 0.30)** lines over completed days, one per macro, with the same line/marker identity and end markers at day 28. Lines simply carry across untracked days — no columns, dots, ticks or not-tracked text on the plot. Date range under the key is just “1–29 December 2026”. The scale is tighter (85–107%, labelled 85/90/95/100/105%) because only EMA values are plotted (range 88.9–104.0% on this sample). Key: “Each line is a 0.30 EMA of daily % of target”. Untracked dates (6, 13, 14, 21) still appear as “Not tracked” inside Daily breakdown, and the top line keeps “25 of 29 days tracked”.
- No kcal average appears in this card.

## Data behind the panels

- **Sample A (week):** Mon 148 P / 71 F / 326 C; Tue 96 / 44 / 148 (today, partial); Wed 151 / 74 / 342; Thu 149 / 72 / 334; Fri 154 / 77 / 346; Sat–Sun not tracked. 5 of 7 days tracked, 4 completed. Averages: Protein **151 of 150 g** (2 below, 2 above); Fat **74 of 75 g** (3 below, 1 above); Carbs **337 of 356 g** (4 below, 0 above).
- **Sample B (sparse week):** Mon 146 / 69 / 315; Tue 58 / 24 / 79 (today, partial); Wed–Sun not tracked. 2 of 7 days tracked, 1 completed. Averages: Protein **146 of 150 g**; Fat **69 of 75 g**; Carbs **315 of 356 g**; each 1 below.
- **Sample C (month, 1–29 December 2026):** 25 of 29 days tracked, 24 completed. Untracked: 6, 13, 14, 21; today is 29 Dec (96 / 44 / 148, partial). Completed-day averages: Protein **150 of 150 g** (12 below, 11 above, 1 on target); Fat **73 of 75 g** (16 below, 7 above, 1 on target); Carbs **328 of 356 g** (22 below, 2 above, 0 on target). Values live in `sampleC` in `index.html`.

## Screen reader, keyboard and colour rules

- The SVG plot is `aria-hidden`; the summary is ordinary text. A polite live status updates on period change with the period name, completed-day count, and every macro’s average and below/above/on-target counts. In the week, a hidden note names today and every untracked day; in the month it only says today is in progress (per the chosen monthly treatment). Daily breakdown gives each day’s grams and difference in words, including “Not tracked” days.
- The select has a visible label via its heading and accessible name (“Macro averaging period”); select and disclosure are at least 44 px tall. Focus rings are 3 px blue at 3 px offset.
- Trace identity never relies on hue alone: line pattern, marker shape, a direct text key and named summary rows. In the week, missing days use dashes + words. The underlined day label repeats the Today highlight in the month without a band.

## Type and measured contrast

System sans, tabular figures. At default scale: 14 px annotations and frequencies, 15 px keys, 16 px body and actions, 17 px day headings, 20 px card headings and averages, 48 px energy balance. Log food alone uses yellow.

WCAG sRGB luminance ratios, measured against the lower-contrast end of each card gradient:

- Dark ink `#0f1317`, card `#242e38` to `#1a222a`. Text `#f4f5f2` 12.60:1, secondary `#b9c6d2` 7.93:1. Blue `#a8c8ff` 8.12:1, sand `#e0bd8a` 7.76:1, mint `#9ad7cb` 8.51:1. Edge `#748597` 3.64:1, target rule `#8194a8` 4.42:1.
- Light paper `#f2ede2`, card `#fbf8f1` to `#f4efe4`. Text `#161920` 15.34:1, secondary `#384050` 9.08:1. Blue `#1e3fa3` 7.98:1, sand `#8c6730` 4.47:1, mint `#145c4c` 6.87:1. Sand and mint are marks only. Edge and target rule `#73767d` 3.97:1; edge against paper 3.90:1.
- Highlighted day label: 7.30:1 dark and 7.31:1 light. The target rule on the band: 3.98:1 dark, 3.63:1 light.
- Blue focus rings: at least 8.12:1 dark and 7.84:1 light against card or page. Log food `#161a16` on `#f2ce45`: 11.47:1. Light mode adds a `#675920` edge, 4.52:1 against yellow.
- `audit.py 5-tides`: 853 text runs, zero failures; lowest text ratio 7.30:1 (highlighted day label).

## Checks

Rendered all five PNGs with `python3 redesign/render.py 5-tides`. `check_dashboard.py 5-tides` passed: five 390 × 844 screens, no external requests, no horizontal overflow. `audit.py 5-tides` flagged zero contrast failures.

Playwright Chromium checked 390 and 320 px wide, each at 100% and 130% root text: no horizontal or card overflow. Card heights at 390 default: week 554 px, month 597 px, sparse 534 px; at 390 with 130% text: 759 / 822 / 759 px; at 320 default: 688 / 730 / 688 px; at 320 with 130% text: 791 / 870 / 791 px. Select and disclosure are 44 px tall. Verified week/month switching updates heading, tracked line, averages, key, date range and chart (week 12 markers; month 3 EMA paths + 3 end markers; week summary names untracked days, month does not); confirmed the visible month card contains no “Not tracked” text while Daily breakdown still lists untracked days; typed and keyboard interaction, focus rings, live-status text and accessibility tree. Visually inspected the five PNGs and the 320/130% month card. No live screen-reader session was run.

## Next step

This remains a preview; nothing in `app/` was changed. For the real app, compute the EMA and scale from completed data with a margin (the preview uses a fixed 85–107% month scale that fits this sample), derive the month title/date range from real records, and check light mode for the month card when wiring it in.
