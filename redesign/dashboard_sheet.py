#!/usr/bin/env python3
"""Build the comparison sheets for the weekly-overview dashboard previews.

  python3 redesign/dashboard_sheet.py

Looks for `redesign/<direction>/shots/01-today.png` onward and writes, for each
direction, a strip of every numbered screen, plus the same screen across all
directions (so `5-tides` now contributes today, week, month, light and sparse;
the other directions contribute their original four):

  redesign/sheets/<direction>-dashboard.png
  redesign/sheets/dashboard-compare-<screen>.png
"""

import os
import sys

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.abspath(__file__))
SHEETS = os.path.join(ROOT, "sheets")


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
        if not os.path.isdir(shots):
            continue
        if all(os.path.exists(os.path.join(shots, s + ".png")) for s in ("01-today", "02-week")):
            out.append(name)
    return out


def screens_for(name):
    shots = os.path.join(ROOT, name, "shots")
    return sorted(os.path.splitext(f)[0] for f in os.listdir(shots)
                  if f.endswith(".png") and f[0].isdigit())


def load(path, scale=0.42):
    with Image.open(path) as img:
        img = img.convert("RGB")
        return img.resize((int(img.width * scale), int(img.height * scale)), Image.LANCZOS)


def strip(items, title, out, scale=0.42):
    tiles = [(label, load(path, scale)) for label, path in items]
    pad, head, gap = 24, 88, 18
    width = pad * 2 + sum(t.width for _, t in tiles) + gap * (len(tiles) - 1)
    height = pad + head + max(t.height for _, t in tiles) + pad
    sheet = Image.new("RGB", (width, height), (10, 13, 12))
    draw = ImageDraw.Draw(sheet)
    draw.text((pad, pad), title, font=font(34), fill=(242, 245, 244))
    x = pad
    for label, tile in tiles:
        draw.text((x + 4, pad + head - 30), label, font=font(22), fill=(168, 200, 255))
        sheet.paste(tile, (x, pad + head))
        x += tile.width + gap
    sheet.save(out)
    print("wrote", out)


def main():
    os.makedirs(SHEETS, exist_ok=True)
    names = directions()
    if not names:
        print("no dashboard previews with shots yet")
        return 0

    for name in names:
        items = []
        for screen in screens_for(name):
            path = os.path.join(ROOT, name, "shots", screen + ".png")
            if os.path.exists(path):
                items.append((screen[3:], path))
        if items:
            strip(items, "%s — weekly overview" % name,
                  os.path.join(SHEETS, name + "-dashboard.png"), 0.42)

    all_screens = sorted(set(s for name in names for s in screens_for(name)))
    for screen in all_screens:
        items = []
        for name in names:
            path = os.path.join(ROOT, name, "shots", screen + ".png")
            if os.path.exists(path):
                items.append((name, path))
        if len(items) >= 2:
            strip(items, "Weekly overview — " + screen[3:],
                  os.path.join(SHEETS, "dashboard-compare-" + screen[3:] + ".png"), 0.55)
    return 0


if __name__ == "__main__":
    sys.exit(main())
