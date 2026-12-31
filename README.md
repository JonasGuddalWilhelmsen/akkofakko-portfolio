# Akko Fakko

A macro and weight tracker for Android, built for **the LHON individual**:
central vision loss, reduced contrast sensitivity, and both colour axes affected.
The LHON individual reads at maximum zoom and often with TalkBack, so
accessibility is not a feature bolted on at the end: it is the constraint every
decision is measured against.

Food is logged in **grams**, body weight in **kilograms**, and every number is
typed on an in-app keypad so the system or braille keyboard never opens by itself.

**[Open the live demo →](https://jonasguddalwilhelmsen.github.io/akkofakko-portfolio/)**
— no install, it runs in the browser with sample data.

<img src="screenshots/01-today.png" width="300" alt="Today: a calorie arc with 2217 of 2400 kcal eaten, macro rails under it, and a yellow Log food button">

## Screens

Every screenshot is rendered from the app itself by `tools/shots.py`. To use the
app, open `preview/index.html` — the whole interface as one self-contained file,
no server needed.

| | |
|---|---|
| <img src="screenshots/01-today.png" width="220"> | **Today.** The day's energy as one arc with the calories left inside it, the three macros as rails, then the timeline with a time on every entry. |
| <img src="screenshots/02-foods.png" width="220"> | **Foods.** One library with three views — Favourites, Recipes, Foods — and the ways to add more pinned in a dock so they never sink below a long recipe list. |
| <img src="screenshots/05-weight.png" width="220"> | **Weight.** The trend first; tapping it opens the whole history full screen with one zoom slider. |
| <img src="screenshots/07-review.png" width="220"> | **Review.** Week picker, coverage, averages against targets, and an AI analysis that scores the week and reads it aloud. |
| <img src="screenshots/04-grams-keypad.png" width="220"> | **The keypad.** MacroFactor-style keys, so the on-screen or braille keyboard never has to open. Every key is a real `<button>`. |
| <img src="screenshots/09-light-theme.png" width="220"> | **Light theme.** Dark is the default; the cream theme exists for daylight, and the palette is checked in both. |

More: `screenshots/` — including the high-contrast theme and a desktop-width
layout.

## What makes it interesting

Most of the work is in the parts you cannot see in a screenshot.

**Contrast is measured, not asserted.** Every colour pair in all three themes is
checked by `tools/contrast.py`, which parses the real CSS and fails the build if a
pair drops under its target: body text 7:1, secondary text 4.5:1, borders and focus
rings 3:1. Adding a colour means adding its pairs to that file.

**Nothing means anything by hue alone.** Over and under target are written out in
words ("+0.78 kg", "1,016 kcal over target"), the over-target bar is striped as
well as sand-coloured, the trend line is solid while the scale readings are a thin
line of markers, and every chart's numbers also exist as text and as a table.

**The chrome is a measured height, not a guess.** The tab bar and the pinned action
dock are one fixed footer; JavaScript writes `--foot` from the real measured
height, so the last row of a screen lands just above it. The Android shell pads the
top and sides for the system bars and hands the page the bottom inset as a CSS
variable, so the footer paints to the bottom edge with its labels clear of the
gesture bar. Getting that wrong is how you end up with a strip of dead space under
the footer, which is exactly the bug this replaced.

**It is tested like a product.** `tools/test_ui.py` drives the real app in Chromium:
chart gestures, the week and month averages, favourites, the barcode scanner with a
fake camera and a mocked Open Food Facts, the AI photo paths against a mocked
OpenRouter, and the 320 px / 130 % text layouts.

## The palette, and why it is small

The two colours the LHON individual actually sees are **blues and dandelion yellow**, so the app is
built on those. Yellow means "this one finishes the job" and there is exactly one
per screen; supporting actions are a blue outline with a blue label and no fill.

- Ink `#0f1317`, cards `#242e38` → `#1a222a`, text `#f4f5f2` (12.6:1 on a card),
  secondary `#b9c6d2` (7.9:1), light blue `#a8c8ff` (8.1:1).
- **Lapis lazuli `#1e4285`** (Minecraft's block colour) is the selected and pressed
  surface, and the rim around the eaten part of the energy arc.
- Sand `#e0bd8a` is a brightness rather than a signal: it marks scale readings and
  always carries a word or a shape with it.
- Mint `#9ad7cb` is invisible to the LHON individual as a hue — it reads as "light" — so it is a
  mark or a label, never the only thing that carries meaning, and never a big fill.

The arc is a good example of the whole approach. It used to be a light blue band on
a grey track: a **2.6:1 step**, which read as a blur as the circle filled. It is now
that band inside a lapis rim — **5.7:1** against the fill — so the edge between eaten
and left is a dark line. The light theme inverts it (dark fill, paper rim, 7.8:1)
and the high-contrast theme uses black (16:1).

`redesign/` carries the design work behind it: fourteen directions, each in its
own folder with a `NOTES.md` recording what it was for and what was measured, plus
the tooling that renders them side by side.

## How it is built

```
app/www/            the whole interface — the only copy of the UI
  index.html
  css/app.css       tokens, three themes, every component
  js/ui.js          helpers, formats, overlays, live region
  js/store.js       the data model and every sum
  js/numpad.js      the calculator keypad
  js/chart.js       the weight trend chart
  js/ai.js          OpenRouter: photos, labels, lookups, review, voice
  js/barcode.js     ZXing in the page
  js/app.js         the five screens and the settings
app/android/        a WebView shell around app/www
  MainActivity.java WebView, insets, back, camera, file writes, bridge
  ScanActivity.java the camera screen that reads a barcode by itself
  FeedServer.java   the read-only HTTP feed
tools/              export, preview, screenshots, contrast, axe, the UI suite
redesign/           14 design directions, each with its own notes
theme/gnome/        the same palette applied to the desktop
preview/index.html  the whole app as one offline file
```

- **No framework, no build step.** The page is plain ES2019 and inline SVG, served
  from the APK's assets. `tools/build_preview.py` inlines it into one file, and
  Gradle packs the same directory into the APK, so there is never a second copy of
  the UI to keep in sync.
- **The shell is thin and honest.** One Activity for the WebView, one for the camera
  screen, and a foreground service that keeps the read-only feed answering. Insets,
  the Back button, the camera and file writes are the only things it does.
- **The data lives in `localStorage`.** `app/www/data/seed.json` is loaded on first
  run; the app never needs a server.

## Data

**The history in this repo is synthetic.** `tools/make_sample_data.py` generates six
months of invented days, weigh-ins, steps and recipes so the demo has something to
show and no real person's data is published. Re-run it (then
`tools/build_preview.py`) to refresh the demo to today's date.

The real pipeline read a MacroFactor workbook — `tools/export_data.py` parses the
`.xlsx` straight out of the zip, keeps each day's target as it was live back then,
and converts recipes to per-100 g so they can be logged in grams. MacroFactor
exports day totals rather than the foods behind them, so the backlog arrives as one
labelled "Imported day total" entry per day: calories and macros stay honest, and
the older days simply have no micronutrient breakdown, which the review says
plainly rather than pretending.

## Try it

```sh
xdg-open preview/index.html          # the whole app in one offline file
python3 tools/desktop_harness.py     # a phone-shaped window with the shell stubbed
```

Tabs, the keypad, editing and deleting entries, the chart zoom and pan, the theme
switch and the weekly review all work in the preview. The AI paths work with an
OpenRouter key in Settings; without one the review falls back to a built-in
arithmetic check.

## Build the APK

```sh
cd app/android
export ANDROID_HOME=$HOME/Android/Sdk
export JAVA_HOME=$HOME/.local/jdk          # any JDK 17+ with javac
./gradlew assembleDebug
# app/build/outputs/apk/debug/app-debug.apk
```

## The checks

```sh
python3 tools/contrast.py      # every colour pair in all three themes
python3 tools/a11y.py          # axe-core over 5 tabs × 3 themes
python3 tools/check_assets.py  # every URL the page asks for exists in the APK
python3 tools/shots.py         # renders every screen at 390×844 and 1440×900
python3 tools/test_ui.py       # the end-to-end Chromium suite
```

They catch different classes of bug, and each one has earned its place:

- `check_assets.py` exists because a URL and asset mismatch is invisible on the PC
  and shows up as an error page on the phone. That happened once.
- `contrast.py` is why the palette is small: a colour that cannot carry text on the
  dark surfaces does not get to be a text colour, however good it looks.
- `test_ui.py` is why the More sheet has a visible Close button, and why the footer
  height is measured rather than guessed.

What is *not* automated: TalkBack. The overlays are built so a screen reader reads
the title and the content before the buttons, and everything behind a modal is
`aria-hidden` and `inert` while it is open — but that is reasoning plus axe-core,
not a screen-reader session.

## Known gaps

- The Android shell is small but it is the part with the least automated cover: the
  camera permission prompt, the file picker and the system Back gesture are checked
  by hand on the phone, not in CI.
- The feed serves over plain HTTP on the local network with a bearer token. It is
  read-only and intended for a home network; it is not hardened for anything else.
- No release build is configured; the APK is signed with the standard debug key.

## The name

The name is the joke. MacroFactor is the app this one replaced, and the Piper
voice the LHON individual runs with TalkBack cannot say it — "MacroFactor" comes
out sounding close to "akko fakko". So the replacement is named after the
mispronunciation of the thing it replaced, which is also, in one word, the whole
reason the project exists: the voice that reads the screen decides how the world
sounds, and the tooling around it is theirs to fix.

## Licence

Released under the MIT licence — see `LICENSE`.
