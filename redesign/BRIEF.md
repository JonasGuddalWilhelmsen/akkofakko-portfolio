# Redesign brief — Akko Fakko (UI team, 29 December 2026)

Everything a designer agent needs. **Do not read the app source and do not touch
anything outside your own folder.** The content below is the real app's copy: use
it verbatim so the variations differ in *design*, never in content.

## The product

Akko Fakko is a **macro and weight tracker for one person, used on an Android
phone**. Food is logged in **grams**, body weight in **kilograms**, and the numbers
are typed on an **in-app keypad** so the system keyboard never opens on its own.
One user, one device, no accounts, no social, no ads. It should feel like a
**premium instrument**: calm, precise, trustworthy, and quick to log with.

The current app has five tabs — **Today, Foods, Weight, Review, Journal** — plus a
**Settings** screen behind a button in the top bar. Its palette is ink `#0f1312`,
mint `#9ad7cb` and sand `#e0bd8a`, with a dandelion yellow `#f2ce45` for the one
primary action. You are free to rearrange tabs, merge screens, rename things, and
rethink the navigation, as long as every screen below still exists in some form.

## Non-negotiable accessibility rules

The user has **LHON**: central vision loss, reduced contrast sensitivity, and both
colour axes affected. These rules come from his own profile, not a checklist:

1. **Blues and dandelion yellow are the colours he sees.** Royal blue `#4169e1`,
   light blue `#a8c8ff`, navy `#16204a`, and yellow `#f2ce45` with a near-black
   label. Light/cream surfaces are fine as a second theme, but dark is the default.
2. **Mint/teal is invisible to him as a hue.** It reads as "light". Mint may be a
   label or a data mark, **never the only thing that carries meaning**, and never a
   big bright fill (that is glare). Same for sand: it is a brightness, not a signal.
3. **Contrast**: body text at least **7:1** against its surface, secondary text
   **4.5:1**, borders, focus rings and icons **3:1**. State the numbers in your notes.
4. **One bright button per screen.** Yellow marks the action that finishes that
   screen's job. Everything supporting it is an outline (blue border, mint label,
   no fill) or a quiet dark surface. Yellow is never used for text.
5. **Never encode meaning with hue alone** — always add a word, a number, an icon
   or a shape. Over/under target is written out, not just coloured.
6. **Big targets and big text.** Body text 16px or larger at 1x, tap targets 44px
   or more, and the layout must survive a 1.3x text scale and a 320px-wide screen
   without horizontal scrolling.
7. **No auto-opening keyboard**, no auto-advancing carousels, no essential text
   under 14px, no bright flashes, no pure black on pure white.
8. Numerals are **tabular** everywhere numbers line up.

## The brand

The launcher icon is the app's visual signature: a dark octagon with **three
ascending bars** and **one small dot** above them. Any direction may build a chart
language out of that motif (bars, steps, a dot marking "now"). Feel free to
propose a re-tinted icon in your notes — the bars in blue, the dot in yellow — but
do not redraw the shape.

## What to deliver

Work only inside your folder `redesign/<your-direction>/`:

```
redesign/<direction>/
  index.html      one self-contained file, inline CSS, no CDN, no web fonts
  shots/01-today.png … shots/09-product-sheet.png    (nine screens)
  NOTES.md        the idea, the palette, the type scale, the contrast numbers,
                  what you would do next, and one paragraph on why it is
                  accessible for this user
```

Rules for `index.html`:

- All nine screens live in the one file, each in `<section class="screen" data-name="today">…`,
  each **390 × 844 px**, stacked vertically with 40px between them on a neutral
  backdrop so the file can also be opened in a browser.
- **No external requests at all**: no fonts, images, icons or scripts from the
  network. Inline SVG is fine. System font stacks only (`system-ui`,
  `-apple-system`, `Segoe UI`, `Roboto`, `Helvetica Neue`, `Arial`).
- Give each screen a caption above it (`<h2 class="caption">`) for the browser view.
- Use the real copy below. No lorem ipsum, no invented features.

## How to render the PNGs

```bash
python3 - <<'PY'
import os
from playwright.sync_api import sync_playwright
DIR = os.path.abspath("redesign/<your-direction>")
NAMES = ["today","foods","weight","review","journal","settings","log-food","numpad","product-sheet"]
exe = os.path.expanduser("~/.cache/ms-playwright/chromium-1259/chrome-linux64/chrome")
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=exe if os.path.exists(exe) else None)
    page = b.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    page.goto("file://" + os.path.join(DIR, "index.html"))
    page.wait_for_timeout(600)
    os.makedirs(os.path.join(DIR, "shots"), exist_ok=True)
    for i, name in enumerate(NAMES, 1):
        el = page.locator('.screen[data-name="%s"]' % name)
        el.screenshot(path=os.path.join(DIR, "shots", "%02d-%s.png" % (i, name)))
    b.close()
print("done")
PY
```

Run it, then **look at your own PNGs** with the read tool and fix what looks wrong
(a caption bleeding into a screen, a bar with no label, a number that overflows).
Iterate at least twice. A screen that does not render is a failed deliverable.

## The nine screens, with the exact copy

### 1. Today (`data-name="today"`)
Top: app name **Akko Fakko**, the day's total **1 460 / 2 700 kcal**.
Date line: **Tuesday 29 December 2026** with previous/next arrows and a **Today**
button when off today.
Hero: **1 240** with the word **left** (the remaining calories). Under it:
**1 460 of 2 700 kcal**.
Three macro rails: **Protein 96 / 150 g**, **Fat 44 / 75 g**, **Carbs 148 / 356 g**.
Actions: **Log food** (the one yellow), **Scan barcode**, **AI**, and **Quick kcal**.
Timeline (today's entries, newest last):
- 07:20 **Skyr with berries** · 250 g · 168 k 22p 2f 16c
- 12:10 **Chicken salad** · 380 g · 430 k 38p 21f 19c
- 15:05 **Protein shake** · 400 g · 210 k 30p 3f 12c
- 19:40 **Overnight oats** · 420 g · 652 k 44p 18f 101c
Each row has an **Edit** button. The week at a glance: seven day columns
Mon–Sun with four rows (kcal, protein, fat, carbs), today outlined, and the note
**5 of 7 days tracked · daily averages**.

### 2. Foods (`data-name="foods"`)
**Favourites** card first: **Tine sa Fettfri Skummet Melk** (34 kcal · P3.6 F0.1
C4.7 / 100 g) and **Overnight oats** (recipe · 1 of 4 portions · 200 kcal), each with a
**heart** and a **Log** button.
Then the **Food library**: a search field holding **skummet**, two sub menus
**Foods** and **Recipes** (both in the blue outline, the live one filled), the
result row **Tine sa Fettfri Skummet Melk** (34 kcal · P3.6 F0.1 C4.7 / 100 g)
with a heart and **Log**, and the count **1 of 669 foods match**.
Then the ways to add more: **Scan a barcode** (yellow), **Look up a food by name**,
**+ New recipe**, **New food from a photo**, **New food per 100 g**.

### 3. Weight (`data-name="weight"`)
A trend chart with the whole history from **13 July 2024** to **29 December 2026**,
a sand line of every scale reading and a blue line for the trend. Latest reading
**78.4 kg** on **29 December**, trend **78.9 kg**, 7-day change **−0.3 kg**,
this week **78.6 kg** average, this month **79.2 kg**. One **Log weight** button.
The chart opens full screen in the real app: mention it, no need to draw it.

### 4. Review (`data-name="review"`)
Week picker showing **22–28 December 2026**, coverage **7 of 7 days tracked**,
a score of **8 / 10**, a headline **"A steady week, protein carried it"**, and a
two-sentence summary: *"You averaged 2 640 kcal against a 2 700 target and hit
protein every day. Fat ran a little high on the weekend, which is worth watching,
not worrying about."*
Averages: **2 640 kcal** (target 2 700), **Protein 152 g** (150), **Fat 71 g**
(75), **Carbs 322 g** (356), **Fibre 31 g**, weight trend **−0.4 kg**.
Micronutrients: **22 of 22 nutrients have data this week**.
Buttons: **Analyse this week** (yellow) and **Read it aloud**.

### 5. Journal (`data-name="journal"`)
A note for the day, already typed: *"Slept badly, hungry all afternoon. The stew
portion was bigger than I logged — check the grams next time."*
Then the single master **supplements** note: **Creatine 5 g**, **Vitamin D3 20 µg**,
**Omega-3 2 g**, with a line **Changed 12 December: added Vitamin D3** and a
button **Edit the note**.
Then the day mark: **Not tracked for unforeseen circumstances** with a **Mark
today** button.

### 6. Settings (`data-name="settings"`)
Sections: **Targets** (2 700 kcal · 150 g protein · 75 g fat · 356 g carbs, with
**Follow the program** / **Set by hand**), **Goal** (maintain · 0.25 kg/week),
**AI** (OpenRouter key set, model `google/gemini-3.1-flash-lite`, voice Leda at
1.5×), **Look** (theme **Dark** / **Light** / **High contrast**, text size
**Normal** / **Large** / **Largest**, motion on), **Input** (**Keypad** /
**System keyboard**), and **Export** (**Write a JSON backup**, **Bodyweight file:
bodyweight.md**).

### 7. Log food (`data-name="log-food"`)
The sheet that opens from **Log food**: a search field, the row
**Tine sa Fettfri Skummet Melk** (34 kcal · P3.6 F0.1 C4.7 / 100 g) with a heart
and **Log**, the row **Overnight oats** (recipe · 1 of 4 portions · 200 kcal) with a
heart and **Log**, the count **2 foods**, and a **Close** button. It sits over the
dimmed Today screen.

### 8. Numpad (`data-name="numpad"`)
The grams keypad, over the dimmed Today screen: title **Tine sa Fettfri Skummet
Melk** with the **heart** in a box beside it, a readout showing **100** and the
unit **grams**, the preview line **34 kcal · 4p 0f 5c**, then the keys
**1 2 3 +50 / 4 5 6 +100 / 7 8 9 ⌫ / . 0 Cancel Log**, where **Log** is the yellow
one. Below it, show the **folded** state as a second variant in the same screen
if you like: a slim footer with **100 grams** (blue outline) and **Log** (yellow).

### 9. Product sheet (`data-name="product-sheet"`)
The result of a barcode scan: **Product found**, a product name field holding
**Tine sa Fettfri Skummet Melk**, the line **1000 ml · Barcode 7038010002151**,
a **Per 100 g** table: Energy 34 kcal, Protein 3.6 g, Fat 0.1 g, Carbs 4.7 g,
Sugars 4.7 g, Saturated fat 0.1 g, Sodium 39 mg, Calcium 120 mg, Vitamin B12 0.44 µg;
the source line **From your saved foods · barcode 7038010002151 · per 100 g**;
buttons **Log it** (yellow), **Close**, **Cancel**. Show the grams keypad over it
if that reads better, or leave the sheet alone.

## Report back

Finish with a short report (under 200 words) containing: the direction in one
sentence, the palette hexes, the type scale, the contrast numbers you measured,
the folder path, and the one thing you would fix next. Keep it plain: the user
reads replies at maximum zoom with a screen reader, so no tables and no symbol
soup.
