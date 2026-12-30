# Akko Fakko — Ledger Direction (`2-ledger`)

## The idea

**Ledger** treats a day as a quiet page written down well. A vertical hairline time rail runs down the left margin with times set in small tabular numerals, meal rows hang cleanly off it with generous breathing room, and the day's numbers sit in one compact summary strip at the top rather than a busy dashboard. Sharp architectural corners (zero pills), strong horizontal ink rules, and calm editorial hierarchy make the app feel like a trusted paper notebook built for precision.

The default theme in this variation is warm cotton paper (`#f2ede2`) with near-black charcoal ink (`#161920`). Because the product supports both light and dark modes, `index.html` and `shots/10-today-dark.png` also include the full dark variant of the Today screen (`#101318` ink paper with warm `#f2ede2` type).

## Brand icon proposal

The launcher icon keeps the exact original shape: dark navy octagon (`#16204a`), three ascending bars, and one small dot above them. It is re-tinted in the user's visible palette: the two shorter bars in light blue (`#a8c8ff`), the tallest bar in royal blue (`#4169e1`), and the top dot in dandelion yellow (`#f2ce45`). The light-theme mark adds a `#161920` ink outline so the octagon stays crisp on warm paper; the dark-theme mark uses a `#a8c8ff` outline.

## Palette

### Warm Paper Light (default)
- Paper background: `#f2ede2`
- Recessed strip / table header: `#e8e1d1`
- Raised sheet / row surface: `#f8f4ec`
- Primary ink: `#161920`
- Secondary ink: `#384050`
- Structural rule / border: `#73767d` (decorative inner hairlines `#a7a093`)
- Royal blue text & active marks: `#1e3fa3` (darkened for 7:1+ text contrast on paper)
- Royal blue outline border: `#4169e1`
- Navy anchor / bar fill: `#16204a`
- Light blue active wash: `#dce7fb`
- Dandelion yellow primary button: `#f2ce45` with `#161920` ink, `2px solid #161920` border, and `0 2px 0 #16204a` hard shadow so it reads unmistakably as a tactile shape on paper
- Mint label stamp only: `#9ad7cb` with `#161920` ink and `1px solid #161920` border
- Sand weight chart line: `#8c6730` (darkened for chart legibility on `#f8f4ec`) with `#735322` dots

### Night Ledger Dark (secondary variant, shown on `today-dark`)
- Background paper: `#101318`
- Recessed strip: `#161c25`
- Raised surface: `#181f2a`
- Primary ink: `#f2ede2`
- Secondary ink: `#c2cde0`
- Structural rule / border: `#657899`
- Light blue text & accents: `#a8c8ff`
- Royal blue border / bar accent: `#4169e1`
- Active blue wash: `#1b2847`
- Dandelion yellow primary button: `#f2ce45` with `#101318` ink
- Mint label text & outline: `#9ad7cb`
- Sand weight chart line: `#e0bd8a`

## Type scale (system fonts only)

- Display serif stack: `Georgia, "Caladea", "Liberation Serif", "Times New Roman", serif`
- UI & tabular numeral sans stack: `system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`
- All numerals aligned with `font-variant-numeric: tabular-nums lining-nums`
- Hero headline figure: `50px`–`56px` / `0.96` (`1 240`, `69.4`, `46px` for `8 / 10`, `48px` for numpad `100`)
- Screen / sheet title: `21px`–`22px` / `1.15`
- Brand name: `19px` / `1.0`
- Journal prose: `18px` / `30px` (aligned to faint baseline rules)
- Body & row titles: `16px`–`17px` / `1.2`–`1.42`
- Buttons & controls: `15px`–`16px` bold, minimum `44px` tall
- Secondary metadata, time rail, nav labels, table captions: `14px` minimum everywhere (zero essential text below 14px)

## Measured WCAG contrast ratios

### Light Paper
- `#161920` on `#f2ede2` (body ink on paper): **15.06:1**
- `#161920` on `#f8f4ec` (body ink on card): **16.03:1**
- `#384050` on `#f2ede2` (secondary text on paper): **8.92:1**
- `#384050` on `#f8f4ec` (secondary text on card): **9.49:1**
- `#1e3fa3` on `#f2ede2` (royal blue text on paper): **7.84:1**
- `#1e3fa3` on `#f8f4ec` (royal blue text on card): **8.34:1**
- `#161920` on `#f2ce45` (yellow button label): **11.47:1**
- `#161920` on `#f2ede2` (yellow button outer outline): **15.06:1**
- `#4169e1` on `#f2ede2` (royal blue outline border): **4.15:1**
- `#73767d` on `#f2ede2` (structural border/rule): **3.90:1**
- `#161920` on `#9ad7cb` (mint label chip): **10.85:1**
- `#8c6730` on `#f8f4ec` (sand weight line on chart card): **4.67:1**

### Dark Ledger
- `#f2ede2` on `#101318` (body ink on paper): **15.94:1**
- `#c2cde0` on `#101318` (secondary text): **11.61:1**
- `#a8c8ff` on `#101318` (light blue text/accents): **10.96:1**
- `#101318` on `#f2ce45` (yellow button label): **12.13:1**
- `#9ad7cb` on `#101318` (mint label text): **11.48:1**
- `#657899` on `#101318` (structural border): **4.17:1**
- `#657899` on `#181f2a` (border on card): **3.71:1**
- `#e0bd8a` on `#101318` (sand weight line): **10.47:1**

## Accessibility rationale (LHON)

This layout is built around severe central vision loss, reduced contrast sensitivity, and dual blue-yellow and red-green colour deficiency. Every body and secondary text pairing exceeds **7:1** contrast (up to 16:1) against warm matte paper (`#f2ede2`) or deep slate (`#101318`) with zero pure black-on-white glare. Every functional border and icon clears **3.7:1**. Action and navigation signals rely strictly on blue and dandelion yellow paired with strong ink outlines, thick active indicator bars, and explicit words (`under target`, `over`, `down`, `Full`, `On`, `Saved`), so nothing ever depends on hue alone. Mint is never used as a large bright fill or as light text on paper—only as a dark-inked label stamp in light mode or a high-contrast text mark in dark mode. Tabular numerals align every time, calorie, gram, and kilogram column for steady scanning at high zoom, and all primary buttons and interactive rows preserve 44px+ hit targets.

## Design notes & decisions

- **Single bright button rule**: Every task screen uses one solid dandelion yellow button (`Log food`, `Scan a barcode`, `Log weight`, `Analyse this week`, `Mark today`, `Write a JSON backup`, `Log`, `Log it`). On **`log-food`**, both matching rows are equal choices and there is no finishing action until the user picks a food and lands on the numpad, so both `Log` buttons stay clean royal-blue outlines rather than arbitrarily promoting row one. On **`numpad`**, the folded footer is explicitly labelled `Folded state (second variant)` below a dashed separator to distinguish it from the open keypad above it.
- **No external requests**: Inline SVG icons and system fonts only.

## What I would do next

1. Stress-test all nine screens at **1.3× text scale** and **320px viewport width** inside Android WebView / Compose previews, wrapping the Today macro strip and action row cleanly to a single vertical column where needed.
2. Pair the **Dark Ledger** theme across the remaining eight screens so both themes are completely specified for handoff (the brief asked for at least Today in dark mode).
3. Add a subtle high-contrast focus-ring stylesheet (`3px solid #1e3fa3` / `#a8c8ff`, `2px` offset) and verify TalkBack reading order along the time rail (`07:20, Skyr with berries, 250 grams...`).
