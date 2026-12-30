# River — weekly balance

Start with `shots/02-week.png`. The energy arc answers “how much is left?”
The river answers “where did my energy come from?” Carbs account for about
half of a typical tracked day in Sample A. Tuesday's share is 43% so far.
The bands show the change in mix even though Tuesday is still incomplete.

## Using the preview

- `01-today` starts at the top of Orbit. The river follows the logging actions.
- `02-week` and `03-light` show the same five tracked days, dark and light.
- `04-sparse` uses Sample B for the weekly card. Only Monday and Tuesday have data.
- In `index.html`, open **Daily averages** to read any tracked day's exact grams
  and split. The chosen weekday gets a filled label. Return to Daily averages
  to see the week's summary. The other Orbit controls are mockups.

## Reading the river

From top to bottom: circles for protein, diamonds for fat, squares for carbs.
The same shapes label the numbers. A day's full height represents its logged
energy. Each band's thickness is its share. To calculate that share, multiply
grams by 4, 9 and 4 respectively, then divide each result by their sum.
The graph uses unrounded shares, with smooth boundaries through the weekday
centres. Each curve stays between its two measured endpoints.

Tuesday has an underline, larger hollow markers and a “Today so far” key.
Missing days have a dash and a “Not tracked” key. Each contiguous run has its
own path. There is no line or area connecting across missing days.

Daily averages give each tracked day equal weight, including Tuesday so far.
They average the daily shares and the grams separately. Percentages use largest
remainders so they add to 100. Grams round to the nearest whole gram.

- Sample A: 24%, 26%, 50%; 140, 68 and 299 grams per day.
- Sample B: 27%, 27%, 46%; 102, 47 and 197 grams per day.

The screen reader gets the inclusion rule, a native selector, a live summary
and a seven-day list with full day names, shares, grams and missing states.
The SVG and its visual key are hidden from the accessibility tree.

## Type and contrast

System sans with tabular numerals. At default scale the weekly title is 20 px,
percentages 28 px, body and gram values 16 px, day labels and key 14 px.
The energy number is 48 px. Buttons and the selector are at least 44 px.

WCAG relative luminance ratios calculated from the sRGB colors. Card figures
use the lower-contrast end of each gradient.

- Dark: ink `#0f1317`, card `#242e38` to `#1a222a`. Against `#242e38`,
  text `#f4f5f2` is 12.60:1, secondary `#b9c6d2` 7.93:1, blue and focus
  `#a8c8ff` 8.12:1, border `#8194a8` 4.42:1.
- Light: paper `#f2ede2`, card `#fbf8f1` to `#f4efe4`. Against `#f4efe4`,
  text `#161920` is 15.34:1, secondary `#384050` 9.08:1, blue and focus
  `#1e3fa3` 7.98:1, border `#73767d` 3.97:1. On paper the focus ring is
  7.84:1 and the border is 3.90:1.
- Dark river markers: navy `#152e59` on blue 7.89:1; sand `#e0bd8a` on
  `#263d78` 5.85:1; mint `#9ad7cb` on `#204153` 6.67:1. The outline against
  the middle band is 3.33:1. The mint separator against that band is 6.41:1.
- Light river markers: white on blue 9.15:1; sand `#8c6730` on `#fbf8f1`
  4.83:1; mint `#145c4c` on `#c9e6dc` 5.94:1. The outline on that lower
  band is 3.43:1. Sand and mint are data marks, never text.
- Log food: `#161a16` on `#f2ce45` is 11.47:1. The light-theme button edge
  `#735614` is 4.46:1 against yellow. The brand dot is white to reserve yellow
  for this action.

## Checks and next step

Rendered three passes with `python3 redesign/render.py 6-river` and reviewed
the PNGs. The first revision strengthened the partial-day shapes and made
scroll positioning respond to larger text. The second closed the lower edge
of the river, tightened spacing and added the selected weekday highlight.

Checked all four screens in Playwright Chromium at 390 and 320 px widths,
each at 100% and 130% root text size. No horizontal overflow or undersized
controls. The weekly card fit above the fixed nav in all scrolled previews.
At 320 px and 130% it had 110 px clear below. Weekdays shorten to two letters,
summary markers move above labels, and at the tightest size the nav wraps.
The last meal scrolls fully clear. Checked each picker choice, totals,
Tuesday grams, tracked averages, and the week card's accessibility snapshot.

Next: test the day picker with a screen reader on a phone, especially the
order and pacing of the spoken numbers after changing days.
