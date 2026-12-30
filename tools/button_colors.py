#!/usr/bin/env python3
"""Render the Today action buttons in several colour treatments.

Two colours are used: the dandelion yellow the app already has for its one
primary action, and blues around royal #4169e1. Mint is only in the first panel,
as the reference for what ships now — the user cannot see that hue at all, it
just reads as brightness.

  python3 tools/button_colors.py

Writes preview/shots/button-colors/: one PNG per variant plus
all-variants.png, a sheet with a caption and the measured contrast of each.
Nothing in app/www or the APK changes: the styles are injected into the browser
for the pictures only.
"""

import os
import sys

from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright

from shots import ROOT, WWW, serve

WIDTH = 390
OUT = os.path.join(ROOT, "preview/shots/button-colors")

INK = "#0f1312"          # the page
DEEP = "#121716"         # the darkest surface
RAISED = "#212926"       # a raised surface
NAVY = "#16204a"         # the darkest blue
BLUE = "#4169e1"         # royal blue: an edge, not a fill behind text
BLUE_MID = "#5b83ff"
BLUE_LIGHT = "#7fa4ff"
BLUE_PALE = "#a8c8ff"
BLUE_FILL = "#27419f"    # dark enough for a near-white label
MINT = "#9ad7cb"
STEEL = "#a9c3da"
TEXT = "#e8edeb"
STRONG = "#f2f5f4"
ON_FILL = "#14181a"

# Each variant: the CSS injected over the app's own, and the pairs whose
# contrast is measured and printed with the picture. Quick kcal keeps the steel
# outline it ships with, so only the two supporting buttons change.
VARIANTS = [
    {
        "id": "00-solid-now",
        "title": "Solid — what ships now",
        "note": "The pale mint fill is the one that reads as bright: mint is invisible to him as a colour.",
        "css": "",
        "pairs": [("label on the mint fill", "#0f1a18", MINT),
                  ("mint fill against the page", MINT, INK),
                  ("label on the yellow fill", ON_FILL, "#f2ce45")],
    },
    {
        "id": "01-blue-outline",
        "title": "Yellow plus blue outlines",
        "note": "The blue is the edge and the label; the fill is the darkest navy, so nothing is bright.",
        "css": """
        .food-actions .btn.soft {
          background: %(navy)s; color: %(pale)s; border-color: %(blue)s;
        }
        """ % {"navy": NAVY, "pale": BLUE_PALE, "blue": BLUE},
        "pairs": [("pale blue label on the navy fill", BLUE_PALE, NAVY),
                  ("royal blue edge against the page", BLUE, INK),
                  ("label on the yellow fill", ON_FILL, "#f2ce45")],
    },
    {
        "id": "02-blue-fills",
        "title": "Yellow plus blue fills",
        "note": "The supporting buttons are filled, but in a deep blue that a near-white label still clears.",
        "css": """
        .food-actions .btn.soft {
          background: %(fill)s; color: %(strong)s; border-color: %(mid)s;
        }
        """ % {"fill": BLUE_FILL, "strong": STRONG, "mid": BLUE_MID},
        "pairs": [("label on the blue fill", STRONG, BLUE_FILL),
                  ("the blue fill against the page", BLUE_FILL, INK),
                  ("label on the yellow fill", ON_FILL, "#f2ce45")],
    },
    {
        "id": "03-light-blue-fill",
        "title": "Yellow plus a light blue fill",
        "note": "A bright blue, with an ink label on it — the counterpart to the yellow button.",
        "css": """
        .food-actions .btn.soft {
          background: %(pale)s; color: %(on)s; border-color: %(pale)s;
        }
        """ % {"pale": BLUE_PALE, "on": ON_FILL},
        "pairs": [("ink label on the light blue fill", ON_FILL, BLUE_PALE),
                  ("light blue fill against the page", BLUE_PALE, INK),
                  ("label on the yellow fill", ON_FILL, "#f2ce45")],
    },
    {
        "id": "04-all-blue-dark",
        "title": "All blue, one yellow mark",
        "note": "Everything is navy with a blue edge and blue text; only the primary action is marked in yellow.",
        "css": """
        .food-actions .btn.action {
          background: %(navy)s; color: #f2ce45; border-color: #f2ce45;
        }
        .food-actions .btn.soft {
          background: %(navy)s; color: %(pale)s; border-color: %(blue)s;
        }
        """ % {"navy": NAVY, "pale": BLUE_PALE, "blue": BLUE},
        "pairs": [("yellow label on the navy fill", "#f2ce45", NAVY),
                  ("pale blue label on the navy fill", BLUE_PALE, NAVY),
                  ("royal blue edge against the page", BLUE, INK)],
    },
    {
        "id": "05-blue-wash",
        "title": "Blue wash",
        "note": "A low wash of royal blue over navy, with the bright edge holding the shape.",
        "css": """
        .food-actions .btn.soft {
          background: #21326e; color: %(strong)s; border-color: %(blue)s;
        }
        """ % {"strong": STRONG, "blue": BLUE},
        "pairs": [("label on the blue wash", STRONG, "#21326e"),
                  ("royal blue edge against the page", BLUE, INK),
                  ("label on the yellow fill", ON_FILL, "#f2ce45")],
    },
    {
        "id": "06-blue-left-bar",
        "title": "Left bar in blue",
        "note": "Flat navy fill, the colour as a bar down the left edge and in the text.",
        "css": """
        .food-actions .btn {
          position: relative; background: %(navy)s; border-color: #2b3a6b;
          border-radius: 16px; overflow: hidden; padding-left: 1.5rem;
        }
        .food-actions .btn::before {
          content: ""; position: absolute; left: 0; top: 0; bottom: 0; width: 11px;
          background: %(blue)s;
        }
        .food-actions .btn.action { color: #f2ce45; }
        .food-actions .btn.action::before { background: #f2ce45; }
        .food-actions .btn.soft { color: %(pale)s; }
        .food-actions .btn.line { color: %(text)s; }
        .food-actions .btn.line::before { background: %(steel)s; }
        """ % {"navy": NAVY, "blue": BLUE, "pale": BLUE_PALE, "text": TEXT,
               "steel": STEEL},
        "pairs": [("pale blue label on the navy fill", BLUE_PALE, NAVY),
                  ("yellow label on the navy fill", "#f2ce45", NAVY),
                  ("navy fill against the page", NAVY, INK)],
    },
]


def hex_rgb(value):
    value = value.lstrip("#")
    return tuple(int(value[i:i + 2], 16) for i in (0, 2, 4))


def luminance(rgb):
    out = []
    for c in rgb:
        s = c / 255
        out.append(s / 12.92 if s <= 0.04045 else ((s + 0.055) / 1.055) ** 2.4)
    return 0.2126 * out[0] + 0.7152 * out[1] + 0.0722 * out[2]


def contrast(a, b):
    la, lb = luminance(hex_rgb(a)), luminance(hex_rgb(b))
    hi, lo = max(la, lb), min(la, lb)
    return (hi + 0.05) / (lo + 0.05)


def caption_font(size):
    for path in (
        "/usr/share/fonts/julietaula-montserrat-fonts/Montserrat-Bold.otf",
        "/usr/share/fonts/liberation-sans-fonts/LiberationSans-Bold.ttf",
        "/usr/share/fonts/dejavu-fonts/DejaVuSans-Bold.ttf",
    ):
        if os.path.exists(path):
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def main():
    os.makedirs(OUT, exist_ok=True)
    for stale in os.listdir(OUT):
        if stale.endswith(".png"):
            os.remove(os.path.join(OUT, stale))
    server = serve(WWW, 0)
    url = "http://127.0.0.1:%s/index.html" % server.server_address[1]
    panels = []
    try:
        with sync_playwright() as p:
            exe = os.path.expanduser("~/.cache/ms-playwright/chromium-1259/chrome-linux64/chrome")
            browser = p.chromium.launch(executable_path=exe if os.path.exists(exe) else None)
            page = browser.new_page(viewport={"width": WIDTH, "height": 900},
                                    device_scale_factor=2)
            for variant in VARIANTS:
                page.goto(url, wait_until="networkidle")
                page.wait_for_function("Store.get().trend.length > 0")
                page.evaluate("App.selectTab('today')")
                if variant["css"]:
                    page.add_style_tag(content=variant["css"])
                page.mouse.move(2, 2)
                page.wait_for_timeout(250)
                path = os.path.join(OUT, "%s.png" % variant["id"])
                page.locator(".food-actions").screenshot(path=path)
                measured = " · ".join(
                    "%s %.1f:1" % (what, contrast(fg, bg))
                    for what, fg, bg in variant["pairs"])
                panels.append((variant["title"], variant["note"], measured, path))
            browser.close()
    finally:
        server.shutdown()
        server.server_close()

    # one sheet with every variant, each with what it measures
    images = []
    for title, note, measured, path in panels:
        with Image.open(path) as img:
            images.append(img.convert("RGB"))
    pad, head1, head2, gap = 26, 40, 32, 26
    font_title = caption_font(34)
    font_body = caption_font(26)
    probe = ImageDraw.Draw(Image.new("RGB", (8, 8)))
    texts = [t for t, _, _, _ in panels] + [n for _, n, _, _ in panels] + \
            [m for _, _, m, _ in panels]
    width = max([i.width for i in images] +
                [int(probe.textlength(t, font=font_title)) for t in texts]) + pad * 2
    height = pad + sum(head1 + head2 + i.height + gap for i in images)
    sheet = Image.new("RGB", (width, height), (10, 13, 12))
    draw = ImageDraw.Draw(sheet)
    y = pad
    for (title, note, measured, _), img in zip(panels, images):
        draw.text((pad, y), title, font=font_title, fill=(242, 245, 244))
        y += head1
        draw.text((pad, y), note, font=font_body, fill=(183, 196, 192))
        y += head2
        sheet.paste(img, (pad, y))
        y += img.height
        draw.text((pad, y + 4), measured, font=font_body, fill=(224, 189, 138))
        y += gap
    sheet_path = os.path.join(OUT, "all-variants.png")
    sheet.save(sheet_path)
    for title, note, measured, path in panels:
        print("%-22s %s" % (os.path.basename(path), measured))
    print("wrote %s" % sheet_path)
    print("wrote %s" % OUT)


if __name__ == "__main__":
    sys.exit(main())
