# Signal

A precision instrument: one dominant remaining-calorie readout, measured macro rails, quiet rules, and a compact action dock.

## Palette

- Ink: `#0f1312`; raised sheet: `#171d1c`; keypad: `#202927`.
- Text: `#f2f5f2`; secondary text: `#b8c6c2`.
- Dandelion action: `#f2ce45`, with ink `#111713`.
- Blue outline: `#617dca`; light blue: `#a8c8ff`; selected navy: `#243768`.
- Mint label: `#b9e5dc`; chart sand: `#e0bd8a`; rule: `#6d8881`.

## Type

System UI with tabular figures. The main calorie readout is 76 px, body text is 16 px, and secondary labels are 14 px. Screen headings are 22 px. Other numerical readouts use 48–60 px to fit their context.

## Contrast measurements

Calculated using WCAG relative luminance, foreground against its actual surface:

- Primary text on ink: 17.04:1; on sheet: 15.56:1.
- Secondary text on ink: 10.60:1; on sheet: 9.68:1.
- Dark label on yellow: 11.84:1.
- Blue outline on ink: 4.72:1; on sheet: 4.31:1; on keypad: 3.76:1.
- Rule on ink: 4.89:1; on sheet: 4.47:1.
- Light blue on keypad: 8.79:1; mint label on ink: 13.64:1.

The deliberately dimmed background behind a sheet is inactive and hidden from assistive technology; the foreground sheet uses the normal contrast values.

## Accessibility

The high-contrast readout gives central information the most space without glare from a large bright fill. Yellow appears only on the primary action, never as text. Blue outlines, labels, numerals and shapes work together instead of relying on hue alone. Controls have at least 44 px targets, and no keyboard opens automatically. Content scrolls vertically when needed. A browser layout check at 320 px and 1.3 times the text size found no horizontal text overflow; this is not a substitute for testing with the user on Android.

## Prototype limits and next step

This is a static design study, not a working tracker: buttons and settings are illustrative. The chart is illustrative because the brief did not provide historical readings; the weekly grid uses dashes where daily details were not supplied. The week is below the timeline in Today and can be reached by scrolling. Next, connect the design to real history and test the readout, chart, and keypad with the user on their phone.
