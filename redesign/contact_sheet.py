#!/usr/bin/env python3
"""Build the review sheets for the redesign directions.

  python3 redesign/contact_sheet.py

For every `redesign/<direction>/shots/*.png` it writes:

  redesign/sheets/<direction>-all.png      that direction's nine screens in a row
  redesign/sheets/compare-<screen>.png     the same screen across all directions

Directions that have not finished yet are simply skipped, so it is safe to run
while the team is still working.
"""

import os
import sys

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.abspath(__file__))
SHEETS = os.path.join(ROOT, "sheets")

SCREENS = ["01-today", "02-foods", "03-weight", "04-review", "05-journal",
           "06-settings", "07-log-food", "08-numpad", "09-product-sheet"]


def font(size):
    for path in (
        "/usr/share/fonts/julietaula-montserrat-fonts/Montserrat-Bold.otf",
        "/usr/share/fonts/liberation-sans-fonts/LiberationSans-Bold.ttf",
        "/usr/share/fonts/dejavu-fonts/DejaVuSans-Bold.ttf",
    ):
        if os.path.exists(path):
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def directions():
    out = []
    for name in sorted(os.listdir(ROOT)):
        shots = os.path.join(ROOT, name, "shots")
        if os.path.isdir(shots) and name != "sheets":
            out.append(name)
    return out


def load(path, scale=0.42):
    with Image.open(path) as img:
        img = img.convert("RGB")
        return img.resize((int(img.width * scale), int(img.height * scale)))


def main():
    os.makedirs(SHEETS, exist_ok=True)
    names = directions()
    if not names:
        print("no directions with shots yet")
        return 0
    title_font = font(34)
    label_font = font(24)

    # one sheet per direction
    for name in names:
        tiles = []
        for screen in SCREENS:
            path = os.path.join(ROOT, name, "shots", screen + ".png")
            if os.path.exists(path):
                tiles.append((screen, load(path)))
        if not tiles:
            continue
        pad, head, gap = 26, 44, 18
        width = pad * 2 + sum(t.width for _, t in tiles) + gap * (len(tiles) - 1)
        height = pad + head + max(t.height for _, t in tiles) + pad
        sheet = Image.new("RGB", (width, height), (10, 13, 12))
        draw = ImageDraw.Draw(sheet)
        draw.text((pad, pad), "%s — %d screens" % (name, len(tiles)), font=title_font,
                  fill=(242, 245, 244))
        x = pad
        for screen, tile in tiles:
            draw.text((x + 4, pad + head - 30), screen, font=label_font, fill=(154, 215, 203))
            sheet.paste(tile, (x, pad + head))
            x += tile.width + gap
        out = os.path.join(SHEETS, name + "-all.png")
        sheet.save(out)
        print("wrote", out)

    # the same screen across every direction
    for screen in SCREENS:
        tiles = []
        for name in names:
            path = os.path.join(ROOT, name, "shots", screen + ".png")
            if os.path.exists(path):
                tiles.append((name, load(path, 0.55)))
        if len(tiles) < 2:
            continue
        pad, head, gap = 26, 44, 20
        width = pad * 2 + sum(t.width for _, t in tiles) + gap * (len(tiles) - 1)
        height = pad + head + max(t.height for _, t in tiles) + pad
        sheet = Image.new("RGB", (width, height), (10, 13, 12))
        draw = ImageDraw.Draw(sheet)
        draw.text((pad, pad), screen, font=title_font, fill=(242, 245, 244))
        x = pad
        for name, tile in tiles:
            draw.text((x + 4, pad + head - 30), name, font=label_font, fill=(154, 215, 203))
            sheet.paste(tile, (x, pad + head))
            x += tile.width + gap
        out = os.path.join(SHEETS, "compare-" + screen + ".png")
        sheet.save(out)
        print("wrote", out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
