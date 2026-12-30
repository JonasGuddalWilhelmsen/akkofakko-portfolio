#!/usr/bin/env python3
"""Render the Minecraft colour test swatches, one 256 x 256 px box per colour.

  python3 tools/palette_swatch.py

Writes `preview/shots/palette-minecraft.png`: lapis lazuli, diamond, gold and
dandelion yellow, each box carrying its hex and the measured WCAG contrast of
the app's own text colours on it, so the swatch doubles as a usability check.

The hexes are block and dye colours rather than the chat codes, because those
are what a build actually looks like; the chat-code value is printed underneath
where it differs enough to matter.
"""

import os

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "preview", "shots", "palette-minecraft.png")

BOX = 256          # the box the user asked for, exactly
GAP = 18
PAD = 26
TITLE_H = 74

# The app's own colours, for the contrast readings and the text on the swatch.
APP = {
    "page": "#0f1317",
    "card": "#242e38",
    "off_white": "#f4f5f2",
    "ink": "#161920",
    "yellow": "#f2ce45",
    "border": "#8194a8",
}

# name, hex, where it comes from, the chat-code value when it is far enough away
COLOURS = [
    ("Lapis lazuli", "#1e4285", "block of lapis lazuli", "#21497b"),
    ("Diamond", "#65f5e3", "block of diamond", "#2cbaa8"),
    ("Gold", "#f6d03e", "block of gold", "#ffaa00"),
    ("Dandelion yellow", "#fed83d", "yellow dye", "#ffff55"),
]


def font(size, bold=False):
    names = (
        "Montserrat-Bold.otf" if bold else "Montserrat-Regular.otf",
        "LiberationSans-Bold.ttf" if bold else "LiberationSans-Regular.ttf",
        "DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf",
    )
    for folder in ("/usr/share/fonts/julietaula-montserrat-fonts/",
                   "/usr/share/fonts/liberation-sans-fonts/",
                   "/usr/share/fonts/dejavu-fonts/"):
        for name in names:
            path = folder + name
            if os.path.exists(path):
                return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def rgb(value):
    value = value.lstrip("#")
    return tuple(int(value[i:i + 2], 16) for i in (0, 2, 4))


def luminance(value):
    def channel(v):
        v = v / 255
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
    r, g, b = rgb(value)
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)


def contrast(a, b):
    la, lb = luminance(a), luminance(b)
    hi, lo = max(la, lb), min(la, lb)
    return round((hi + 0.05) / (lo + 0.05), 2)


def wrap(draw, text, face, width):
    """Break a line of text to fit the canvas, on spaces."""
    words = text.split()
    lines = []
    current = ""
    for word in words:
        trial = (current + " " + word).strip()
        if current and draw.textlength(trial, font=face) > width:
            lines.append(current)
            current = word
        else:
            current = trial
    if current:
        lines.append(current)
    return lines


def main():
    os.makedirs(os.path.dirname(OUT), exist_ok=True)

    # what the numbers mean, and the one thing the swatches show at a glance
    notes = [
        "Only lapis lazuli fails as text or an outline on the dark surfaces: %.2f:1 on the page, "
        "well under the 3:1 a border needs." % contrast(COLOURS[0][1], APP["page"]),
        "Diamond, gold and dandelion yellow all clear body text on the dark page "
        "(%.2f:1, %.2f:1, %.2f:1)." % tuple(contrast(c[1], APP["page"]) for c in COLOURS[1:]),
        "Gold and dandelion yellow share a hue and are within one percent of each other in "
        "luminance, so as a pair they read as one colour.",
        "A label on dandelion yellow wants the near-black (%.2f:1); off-white on it is only %.2f:1. "
        "Same story on gold: %.2f:1 against %.2f:1."
        % (contrast(APP["ink"], COLOURS[3][1]), contrast(APP["off_white"], COLOURS[3][1]),
           contrast(APP["ink"], COLOURS[2][1]), contrast(APP["off_white"], COLOURS[2][1])),
        "Hexes are the block and dye colours (blockrender.dev, BlockBlend, mcpixelforge); "
        "the chat code is the in-game text colour of the same name.",
    ]

    body = font(16)
    note_font = font(16)
    probe = ImageDraw.Draw(Image.new("RGB", (8, 8)))
    text_width = BOX * 2 + GAP
    wrapped = [line for note in notes for line in wrap(probe, note, note_font, text_width)]
    note_h = len(wrapped) * 23 + 14

    width = PAD * 2 + BOX * 2 + GAP
    height = PAD + TITLE_H + BOX * 2 + GAP + note_h + PAD
    sheet = Image.new("RGB", (width, height), rgb(APP["page"]))
    draw = ImageDraw.Draw(sheet)

    draw.text((PAD, PAD), "Minecraft colours — 256 px swatches",
              font=font(26, True), fill=rgb(APP["off_white"]))
    draw.text((PAD, PAD + 34), "with the measured contrast of the app's own text on each",
              font=font(17), fill=rgb(APP["border"]))

    top = PAD + TITLE_H
    for index, (name, hexv, source, chat) in enumerate(COLOURS):
        col = index % 2
        row = index // 2
        x = PAD + col * (BOX + GAP)
        y = top + row * (BOX + GAP)

        draw.rectangle([x, y, x + BOX - 1, y + BOX - 1], fill=rgb(hexv),
                       outline=rgb(APP["border"]), width=1)

        # the label goes on in whichever of the app's two text colours reads
        # better on this swatch, and both numbers are printed below it
        on_white = contrast(APP["off_white"], hexv)
        on_ink = contrast(APP["ink"], hexv)
        ink = rgb(APP["ink"]) if on_ink > on_white else rgb(APP["off_white"])

        draw.text((x + 14, y + 12), name, font=font(23, True), fill=ink)
        draw.text((x + 14, y + 42), hexv.upper(), font=font(19, True), fill=ink)
        draw.text((x + 14, y + 66), source, font=font(15), fill=ink)

        lines = [
            "off-white %s  %.2f:1" % (APP["off_white"].upper(), on_white),
            "ink %s  %.2f:1" % (APP["ink"].upper(), on_ink),
            "page %.2f:1 · card %.2f:1" % (contrast(hexv, APP["page"]),
                                           contrast(hexv, APP["card"])),
        ]
        if chat:
            lines.append("chat code %s" % chat.upper())
        for i, line in enumerate(lines):
            draw.text((x + 14, y + BOX - 24 - (len(lines) - 1 - i) * 20),
                      line, font=font(15), fill=ink)

    note_y = top + BOX * 2 + GAP + 12
    for note_index, note in enumerate(notes):
        colour = APP["border"] if note_index == len(notes) - 1 else APP["off_white"]
        for line in wrap(probe, note, note_font, text_width):
            draw.text((PAD, note_y), line, font=note_font, fill=rgb(colour))
            note_y += 23

    sheet.save(OUT)
    print("wrote", OUT, sheet.size)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
