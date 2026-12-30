# The app

```
app/
├── www/                     the whole interface — shared with the preview
│   ├── index.html
│   ├── css/app.css          LHON theme, three variants
│   ├── js/ui.js             formatting, live-region announcements, toasts
│   ├── js/store.js          the data model and every sum
│   ├── js/numpad.js         the in-app keypad (grams, kilograms)
│   ├── js/chart.js          weight trend chart: zoom, pan, and a text summary
│   ├── js/ai.js             OpenRouter: photo, label, weekly review
│   ├── js/barcode.js        Open Food Facts lookup and per-100 g conversion
│   ├── js/app.js            the five screens
│   └── data/seed.json       your MacroFactor history, for the first run
└── android/                 a WebView shell around www/
    └── app/src/main/java/no/akkofakko/app/
        ├── MainActivity.java  bridge, file picker, camera screen, feed
        ├── ScanActivity.java  the camera screen that reads a code by itself
        └── BarcodeReader.java ZXing barcode/QR decoding of photos and fallback frames
```

`app/www` is the only place interface code lives. `tools/build_preview.py` inlines
that same folder into `preview/index.html`, and Gradle packs it into the APK, so
there is never a second copy to keep in sync.

## Build

Needs a JDK 17+ (the Android Gradle Plugin compiles Java 17 bytecode) and the
Android SDK. Nothing else: the Gradle wrapper fetches Gradle itself.

```sh
cd app/android
export ANDROID_HOME=$HOME/Android/Sdk
export JAVA_HOME=/path/to/jdk          # must contain javac, a JRE is not enough
./gradlew assembleDebug
```

Result: `app/build/outputs/apk/debug/app-debug.apk`.

Install:

```sh
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

or copy the file to the phone and tap it, allowing installs from unknown sources.

The debug APK is signed with the standard Android debug key (`~/.android/debug.keystore`),
which is fine for your own device. For a build signed with a key you control:

```sh
keytool -genkeypair -v -keystore akkofakko.jks -alias akkofakko \
        -keyalg RSA -keysize 4096 -validity 10000
```

then add a `signingConfigs.release` block to `app/android/app/build.gradle` and run
`./gradlew assembleRelease`. Keep that keystore somewhere safe: Android will refuse
to update the app without it.

## What the shell does, and only that

- Serves `app/www` through `WebViewAssetLoader`, so the page's origin is
  `https://appassets.androidplatform.net/assets/www/`. That is what makes
  `localStorage`, `fetch()` and the OpenRouter requests behave exactly as they do
  in a browser. Loading from `file://` would break all three.
- Asks the system file picker for photos (`onShowFileChooser`), with a `<queries>`
  entry so the camera app can be resolved. That path needs no storage or camera
  permission.
- Opens the camera screen for barcode and QR scanning (`AndroidApp.startScan()`).
  That is its own activity over the bundled `com.journeyapps:zxing-android-embedded`
  capture screen with our layout: the preview, a large hint and a large Cancel.
  The decoder runs on every preview frame (EAN-8/13, UPC-A/E, QR, Data Matrix,
  Aztec), the screen finishes on the first readable code, and the raw text goes
  back to the page through `App.onScanResult(text, missingPermission, failed)`.
  A refused camera, a cancelled scan and a screen that never opened are all told
  apart, and the page's own preview or the system camera takes over when the
  screen cannot open.
- Grants the local page's live camera request (`onPermissionRequest`) only for
  `RESOURCE_VIDEO_CAPTURE` from `https://appassets.androidplatform.net`, asking
  Android for `CAMERA` the first time the live scanner opens. That preview is the
  fallback when the camera screen above is unavailable.
- Saves an export into the app's own folder when the page asks
  (`AndroidApp.saveFile`), which needs no permission.
- Speaks through the phone's own text-to-speech engine when OpenRouter cannot be
  reached (`AndroidApp.speak` / `stopSpeak` / `setSpeechRate`). The normal path is
  the Gemini voice described below.
- Decodes a barcode or QR-style code from a camera photo
  (`AndroidApp.decodeBarcode()`) or a live preview frame
  (`AndroidApp.decodeImageBase64(dataUrl)`), offline on the Java bridge thread,
  using ZXing core. EAN-8, EAN-13, UPC-A and UPC-E are tried first, then QR
  Code, Data Matrix and Aztec. It tries the photo's EXIF orientation, a quarter
  turn, and light-on-dark codes.
- Handles the back button by going back in the page.

## Overlays and the screen reader

The sheet, the keypad and the full screen chart are all `role="dialog"` elements
appended to `<body>`, so the page and the tab bar sit *beside* them rather than
inside. `UI.syncBehind()` hides everything behind an open overlay — `#app`, the
tab bar and the skip link get `aria-hidden` and `inert`, and both are removed when
the last overlay closes. Without that, a screen reader swiping forward from a
sheet's last button walks into the tabs behind it.

Focus goes to the overlay itself (each dialog is `tabindex="-1"`) unless a sheet
asks for a particular control with `focusFirst`. That way the title is announced
and the content reads top to bottom; focusing the first *button* used to land past
the table, so the numbers were never read. Focus moves before the background is
hidden, and anything still focused outside the overlay is blurred first: hiding an
element that holds focus is what makes a screen reader jump.

A keypad opened over a sheet is not modal: it adds no dimming of its own, the
sheet keeps enough room underneath, and the first scroll of the sheet folds the
keys away (`Numpad.open` measures the sheet and adds the `collapsed` class). The
footer that replaces them carries the grams — which unfold the keys — and the
commit button, so a weighed amount can still be logged without opening them.

Favourites are a `favourite` flag on the food or the recipe object itself
(`Store.toggleFavourite`, `Store.favourites`), so there is no second list to keep
in step; the heart in a box is drawn by `favouriteButton()` in `app.js` for the
lists and by `favouriteButton()` in `numpad.js` for the pad.

Announcements go through one live region (`#live`), and it is written once per
message: a clear-then-set pair makes a screen reader queue two announcements for
every line. The keypad's readout is a live region of its own, so the keypad does
not also say the value on every key — that used to speak each digit twice.

Coming back to the app tidies the overlay state (`visibilitychange` and `focus`):
if a dimming layer somehow outlived its dialog it is swept then, so a stuck
overlay cannot survive a screen lock.

Each overlay owns its dimming layer (`.scrim`) and removes only that one. A sheet
that replaces another takes the old scrim with it, a keypad opened over a sheet
leaves the sheet's alone, and `UI.syncBehind()` sweeps any scrim that outlives its
dialog — a stray one would sit over the whole app, dimmed and swallowing every
tap, which is exactly the "app went dark and stopped responding" bug.

Everything else, including the theme, the numbers and the AI prompts, is in
`app/www`.

## Barcode lookup

`app/www/js/barcode.js` turns the decoded payload into a product number and asks
Open Food Facts: `https://world.openfoodfacts.org/api/v2/product/{code}.json`.
CORS is open and there is no key. Accepted payloads are plain EAN/UPC digits, GS1
element strings (`01` + GTIN-14, `(01)…`, optional `]Q3`/`]d2` prefix), GS1
Digital Link URLs (`/01/GTIN…`), product URLs with a GTIN, or free text holding a
valid GTIN. The GS1 check digit is verified, so a marketing QR link with no
product number returns `""` and the page says so. The browser `BarcodeDetector`
fallback runs the same parser.

GTIN-8/12/13/14 forms are zero-padded or trimmed as needed until Open Food Facts
finds the record. Nutrients arrive in grams per 100 g and are converted to the
app's units (kcal, g, mg for sodium and minerals, mcg for vitamins). Looked-up
foods are stored with `source: "openfoodfacts"` and `barcode`, so a repeat scan
hits the local list instead of the network. Unknown products (HTTP 404 or status
0) and products without an energy value are reported plainly and return to the
barcode entry sheet with the number kept. After a scan, the grams keypad opens
pre-filled with 100 g; typing a new number replaces it and the quick keys add to
it.

Inside a recipe the same ends up in the ingredient's grams; nothing is logged
there.

The fallback scan, when the shell has no camera screen to offer (a plain browser,
or a screen that would not open), opens a `<video>` fed by `getUserMedia`, draws
a frame onto a canvas of at most 1024 px on its long edge about three times a
second, and sends it to `AndroidApp.decodeImageBase64` (or the browser
`BarcodeDetector`). A recognized GTIN stops the camera tracks, closes the scanner
and continues to the lookup; a QR with no GTIN updates the status and keeps
scanning. Closing the sheet or choosing photo/typing also stops the stream. If a
live preview cannot start at all, **Take a photo instead** uses the system camera
through `<input type=file capture>` and `BarcodeReader` reads the JPEG the shell
receives.

## The AI photo pill

`aiPhotoFlow()` in `app.js` is the one button behind **AI** on Today and **New
food from a photo** on Foods. It asks whether the photo is a meal or a nutrition
label, then calls `AI.analyseFoodPhoto(dataUrl)` or `AI.readLabel(dataUrl)`
(`app/www/js/ai.js`). A meal answer is a list of foods with grams and macros per
100 g (each line can be re-weighed or dropped, then **Add all** logs them); a
label answer is the printed numbers converted to per 100 g, shown as a table
before **Save and log** or **Save only**. Both use the vision model from Settings
and only send the photo when a button is pressed.

**A kitchen scale in the photo wins over the estimate.** The meal prompt asks for
`scale_grams` — the number on the display, or null — and `analyseFoodPhoto()` does
the arithmetic itself rather than trusting the model with it: one food gets the
reading as its weight, several foods share it in the proportions the model
proposed, and items with no weight at all split it evenly. Every row is then
marked `fromScale`, which the sheet prints as "from the scale" and a typed weight
clears. That way the printed number is used exactly, whatever the model returned
per item.

## The look

The interface is the "Orbit" direction from `redesign/3-orbit`, chosen on
29 December 2026: layered dark surfaces (`#1b2229` over `#0f1317`, with a soft
gradient and a lighter top edge), 22px cards, one arc for the day's energy with
the remaining calories inside it, blue uppercase labels above each value, a bottom
bar carrying an icon and a word per section, and sheets that slide up with a grab
handle. One yellow button per screen finishes that screen's job; everything
supporting it is a blue outline with no fill.

The whole palette lives in the token block at the top of `app/www/css/app.css`,
one block per theme (dark, paper, high contrast). `tools/contrast.py` checks the
pairs those tokens make; `redesign/audit.py` measures the mockups the look came
from. The energy arc is drawn by `energyArc()` in `app.js`: a 240° path with
`pathLength="100"` and a dash array, so the arc is the fraction of the target
eaten and the number inside it is what is left.

## Android details worth knowing

- `minSdk 24`, `targetSdk 36`, `compileSdk 36`.
- The activity handles `configChanges` for orientation, keyboard and font scale so
  the WebView keeps its state instead of reloading, and `windowSoftInputMode=adjustResize`
  so the keypad never lands under the system keyboard.
- The window background is `#0f1312`, so launching the app does not flash white
  (a bright flash is the worst case for photophobia).
- Page zoom is left enabled, and the app's own text size control is independent of
  Android's font scale, because WebView does not pass that scale to the page.
- Data lives in the WebView's own storage; the backup rules include it, so a Google
  backup or a device transfer carries the log across.

## Permissions

Only what is used: `INTERNET` for OpenRouter and Open Food Facts, `CAMERA` for
the barcode camera screen and the fallback preview (asked for the first time one
of them opens; a photo through the system file picker needs no camera
permission), and `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_DATA_SYNC` plus
`POST_NOTIFICATIONS` for the read-only feed. There is no storage, location or
body-sensor permission.

## Where the extra size comes from

FileProvider and the AndroidX libraries pull in the Kotlin runtime, so the debug
APK is about 4 MB. `minifyEnabled` with keep rules would shrink it if size ever
matters.

## The review voice

The Review tab reads the verdict out loud through OpenRouter's `/audio/speech`
endpoint, using the same settings as the OpenCode TTS setup: model
`google/gemini-3.8-flash-lite-tts`, voice **Leda**, 1.5× speed. Text is split at
sentence boundaries so the first words arrive in about two seconds rather than
after the whole report, and each piece is cached so "Speak again" is instant and
free. Measure from a real call: 560 characters, 32 seconds of audio, **$0.005**.

Settings → Voice holds the on/off switch, whether it starts by itself when the
analysis finishes, the voice, the speed and the model. If OpenRouter is
unreachable, the phone's own TTS engine takes over so the review is never silent.
