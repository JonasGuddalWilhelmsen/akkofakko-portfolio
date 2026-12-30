# Command bar — the Weight tab

The same shell as `13-food-command`, applied to Weight. The one change the user
asked for: **Log weight is pinned to the footer**, so it is always one tap away and
never sits below a chart you have to scroll past. Five 390 × 844 panels,
self-contained `index.html`, inline SVG only, no network requests.

Start with `shots/01-weight.png`, then `shots/02-scrolled.png` to see the pinned
footer with the list scrolled to its end.

## Screens

- **01 weight** — dark, top of scroll. Brand bar, page header "Weight" with the
  subline "78.5 kg · last reading 28 December", the trend chart card, the Scale
  weight card, the expenditure line, and the Weekly averages disclosure. The yellow
  **Log weight** button is pinned at the bottom, above the five-tab nav.
- **02 scrolled** — the same screen scrolled to the very bottom with Weekly averages
  open. The last table row sits 14 px above the pinned footer; there is no dead
  space, and the footer never moves.
- **03 light** — the light palette; chart, tiles, footer and nav all hold up.
- **04 log** — the keypad sheet over the dimmed Weight screen: title "Weight in kg",
  a 78.5 kg readout, the trend preview line, then the keys `1 2 3 C / 4 5 6 ⌫ /
  7 8 9 (blank) / . 0 Cancel Add`, with **Add** the one yellow control.
- **05 chart** — the trend opened full screen: title, the picked reading large, the
  whole history, and a zoom slider with − and +.

## Why the footer, and what changed

- In the app today the Log weight button lives inside the "Scale weight" card, and
  the page carries `padding-bottom: 6.2rem` under a tab bar that is about 4.1rem
  tall. That is roughly **44 px of dead space** between the last card and the tab
  bar once the content ends (measured in Chromium at 390 × 844), and the button can
  drift below the fold as soon as the disclosure is open.
- Here the screen is a three-row grid — scroll, action bar, nav — so the footer is
  its own row rather than something the content has to clear. The scroll region
  needs only 12–14 px of bottom padding, and the last row of content lands that
  distance above the button at every size, so the gap is deliberate, not slack.
- The footer is 56 px of yellow plus 8 px above and 10 px below; the nav keeps its
  75 px. No safe-area padding is drawn inside the mockup, so on the phone the shell
  adds the gesture-bar inset below the nav, not between the button and the nav.

## Palette and measured contrast

Orbit tokens, unchanged. WCAG sRGB ratios against the lower-contrast end of the card
gradient (dark card end `#1a222a`):

- Text `#f4f5f2` 12.60:1 on the card; secondary `#b9c6d2` 7.93:1.
- Blue `#a8c8ff` 8.12:1 on the card — eyebrow, "90 DAYS", the open-chart hint, the
  trend line and the disclosure chevron.
- Sand `#e0bd8a` 7.76:1 on the card — the scale readings line, always paired with a
  "Scale readings" legend entry and a solid/dashed difference from the trend.
- Yellow: `#161a16` on `#f2ce45` 11.47:1 for the Log weight button and the Add key.
- Grid lines `#566570` 2.2:1 — decorative only; every value they separate is written
  as text (the kg labels, the trend bubble, the caption).
- Nav: active item is a raised `#232d38` surface with an `#8194a8` border and
  `#f4f5f2` text (12.60:1), plus `aria-current="page"` — no blue highlight.
- `audit.py 14-weight-command`: 261 text runs, zero failures; lowest 7.84:1.

## Checks

Rendered with `python3 redesign/render.py 14-weight-command`; inspected every PNG.

Playwright, Chromium, at 390 and 320 px wide, each at 100 % and 130 % root font:

- No horizontal overflow in any screen; no element leaves its screen.
- Every control ≥ 44 px. The Log weight button is 56 px tall and full width; keypad
  keys 54 px (50 px at ≤ 352 px); nav buttons ≥ 58 px tall.
- Scrolled to the end, the last content row is 12–15 px above the pinned footer at
  every size, and the scroll region reaches its end (`scrollSlack 0`).
- The nav stays one row at 320 px with 130 % text (labels shrink to 0.74 rem).
- No external requests (file: only). Decorative SVGs are `aria-hidden="true"
  focusable="false"`; the chart has a text `aria-label` describing the span and the
  trend; every button and key has an accessible name.
- A 320 px 130 % screenshot was saved to `/tmp/opencode/weight-320-130.png` and
  inspected.

## Accessibility

The footer button is a real `<button>` with the name "Log weight", so it is the
first thing TalkBack can reach without scrolling. The chart is a single labelled
`role="img"` rather than a scatter of unlabelled points, and the same numbers exist
as text in the Scale weight card and the Weekly averages table. The trend is a solid
blue line and the readings a thin sand line, named in the legend, so the two never
depend on colour alone. The disclosure is a real `<details>`/`<summary>` at 52 px,
keyboard-openable. No keyboard opens on load, and the keypad in the log sheet is a
labelled `role="dialog"` with the readout as a live region.

## Next step

Wire the footer button to the real `logWeight()` flow and let the page scroll under
it. Then fold the same pinned-footer treatment into the Foods tab's chosen
direction and into Today, so all three screens share one footer rhythm.
