# Steps — weekly macros

Start with `shots/02-week.png`. The weekly card answers a different question from the energy arc: which days reached each macro target? For example, protein went over on Wednesday and Friday, fat only on Friday, and carbs stayed below target on every recorded day.

## Reading the card

- Each row labels one macro and gives its tracked-day average against its daily target. Each plot uses a linear gram scale from zero to the higher of the target and the largest measured value. Unused space below the lowest point is cropped. The seven day positions align across all three rows.
- The dashed guide is the target. A triangle flags even a small excess that would be hard to see from position alone. A filled dot marks a completed day at or below target. Tuesday has a hollow point, a highlighted initial and a “Today so far” key.
- A dash means not tracked. Only adjacent recorded days are joined. Missing values are excluded before averaging; a recorded zero would count. The target guide continues across gaps because the target still applies.
- Tuesday counts once at its current amount. The five-day averages are 140, 68 and 299 grams. The two-day example averages 102, 47 and 197 grams, rounded to whole grams. Its chart stops at Tuesday and the unused triangle key disappears.
- Tap a macro row or use Enter or Space to reveal the daily grams. Screen readers get the average and target first, then an expandable seven-item list with day names, grams, target status, partial-day wording and explicit “not tracked” entries. The plots and duplicate visual labels are hidden from the accessibility tree.

## Appearance and contrast

System sans, tabular figures. Weekly labels and legend are 14 px, day initials and body 16 px, macro names 18 px, averages and section headings 20 px. The hero number is 48 px. Log food is the only yellow element.

Ratios calculated from the CSS hex colours using WCAG relative luminance, rounded to two decimals. For gradients these are the lower-contrast ends.

- Dark ink `#0f1317`, card `#242e38` to `#1a222a`. Against `#242e38`: primary `#f4f5f2` 12.60:1, secondary `#b9c6d2` 7.93:1, blue and focus `#a8c8ff` 8.12:1, sand `#e0bd8a` 7.76:1, mint `#9ad7cb` 8.51:1. Target guide `#8194a8` 4.42:1, card edge `#687989` 3.08:1.
- Light paper `#f2ede2`, card `#fbf8f1` to `#f4efe4`. Against `#f4efe4`: primary `#161920` 15.34:1, secondary `#384050` 9.08:1, blue and focus `#1e3fa3` 7.98:1, sand `#8c6730` 4.47:1, mint `#145c4c` 6.87:1. Sand and mint are marks only. Guide and edge `#73767d` 3.97:1.
- On the light paper outside the card: primary 15.06:1, secondary 8.92:1, blue focus 7.84:1, borders 3.90:1. Log food text `#161920` on `#f2ce45` is 11.47:1. Its dark outline on paper is 8.92:1.

## Checks

Rendered four times with `python3 redesign/render.py 7-steps` and inspected the PNGs. Moved daily figures behind row disclosures, tightened the spacing, spelled out “Over target”, stacked row labels consistently at large text and kept the sparse plots proportional to their targets.

Playwright Chromium, 844 px high, both 390 and 320 px wide at 100% and 130% root text size. Checked all four screens. The full weekly section fits above the fixed navigation in all three scrolled previews. At 320 px and 130%, the five-day section spans y=34–685 and navigation starts at 719. Navigation wraps to two lines there. No horizontal overflow with all rows open; all buttons and disclosures measure at least 44 by 44 px. The last meal scrolls clear of navigation.

Checked keyboard expansion and the accessibility tree for the protein row, including Tuesday and the two gaps. Next I would test the row disclosures with TalkBack on a phone, especially whether the user can find the daily values on first use.
