# Within reach — weekly macros

Wednesday and Friday came within 5% of all three targets. Thursday was close on protein and fat. The seven-day strip puts that pattern above the fold on Today. Each completed day gets one number: how many macros were close? It counts targets, not grams, calories, or a percentage of the day completed.

## Reading the strip

- A solid sector identifies a macro within 5% of its own gram target, in either direction. Protein is upper right, fat at the bottom, carbs upper left. The same positions appear next to their names below. Dots mark the other sectors. The number works without colour or reading small marks.
- The comparison uses exact grams, before rounding. For instance, Monday's 71 g of fat is a little more than 5% below 75 g. The five-percent window is a design choice, not a prescribed goal.
- Tuesday is a clock, not a score. Its partial intake counts in the averages, as labelled. Missing days have a dash and the words “Not tracked” in the key, button name and detail view. A real day with zero close macros would show a zero surrounded by dots.
- Select any day for the exact grams and the distance over or under each target. Choose it again or use “Daily averages” to return. Native buttons expose the day, count, names of close macros or tracking state, and selection. An atomic live region announces the detail change. The rest of Orbit is preview context.
- Averages omit missing days. Round once to whole grams, then compare the displayed amount with 150 g protein, 75 g fat and 356 g carbs. Sample A: 140, 68 and 299 g. Sample B: 102, 47 and 197 g. The sparse screen uses Sample B for the weekly card; the surrounding hero and timeline are the fixed brief fixtures.

## Visual checks

System sans, tabular figures. The card uses 20 px for the title, 19 px for counts and amounts, 17 px for the detail heading, 16 px for body, 15 px for weekdays and key, and 14 px for secondary labels. Orbit ink `#0f1317` and paper `#f2ede2` frame the gradients. Log food alone uses yellow `#f2ce45` (11.47:1 with `#161a16`).

Measured using WCAG relative luminance. Ratios below use the least favourable end of each card gradient.

- Dark, `#242e38` to `#1a222a`: primary `#f4f5f2` 12.60:1, secondary `#b9c6d2` 7.93:1, blue text and focus `#a8c8ff` 8.12:1, border and dots `#8194a8` 4.42:1. Sand `#e0bd8a` 7.76:1 and mint `#9ad7cb` 8.51:1 are marks only.
- Light, `#fbf8f1` to `#f4efe4`: primary `#161920` 15.34:1, secondary `#384050` 9.08:1, blue text and focus `#1e3fa3` 7.98:1, border and dots `#73767d` 3.97:1. Sand `#8c6730` 4.47:1 and mint `#145c4c` 6.87:1 are marks only. The outer border against paper is 3.90:1.
- On selected dark blue `#263d78` and pale blue `#dce7ff`, respectively: primary 9.49:1 and 14.17:1; secondary 5.97:1 and 8.39:1; blue outline 6.12:1 and 7.37:1; dots 3.33:1 and 3.66:1.

## Verification

Rendered all four previews with `python3 redesign/render.py 8-wildcard` and inspected the PNGs after each pass. The first pass only counted macros. The second gave each one its own fixed sector and added the matching key. The third moved the partial-day qualification beside the averages, increased day type, and kept selected details in view. A final spacing adjustment keeps the next timeline item clear of the screenshot edge.

Playwright Chromium: checked 320 and 390 px widths, both at 100% and 130% root text size. The strip wraps into four then three days when seven 44 px targets or enlarged labels would not fit. At 320 px and 130%, day buttons are 66 px wide and the full card fits between y=29 and y=739, above the fixed nav at y=769. No horizontal overflow or buttons below 44 by 44 px. Checked all seven selections on each screen at each size, including missing days, exact gram values, returning to averages, focus restoration and scrolling the last entry above the nav.

Next: test the five-percent window with the user. If “close” means something different for fat than for protein, use their preferred ranges and name those explicitly.
