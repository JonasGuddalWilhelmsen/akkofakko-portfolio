#!/usr/bin/env python3
"""Build comparison sheets for a preview folder (or several).

  python3 redesign/preview_sheet.py 14-weight-command
  python3 redesign/preview_sheet.py 11-food-dock 12-food-shelf 13-food-command
  python3 redesign/preview_sheet.py            # every folder with shots/

Writes:

  redesign/sheets/<folder>.png                  that folder's screens in a row
  redesign/sheets/compare-<screen>.png          the same screen across folders
  redesign/sheets/overview-<folders>.png        one row per folder (2+ folders)

With no arguments it falls back to the Foods-tab trio and names the overview
`foods-overview.png`, which is what the Foods review used.
"""

import os
import sys

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.abspath(__file__))
SHEETS = os.path.join(ROOT, "sheets")

FOODS = ["11-food-dock", "12-food-shelf", "13-food-command"]
LABELS = {
    "11-food-dock": "Quiet dock",
    "12-food-shelf": "Recipe shelf",
    "13-food-command": "Command bar",
    "14-weight-command": "Command bar",
}


def font(size):
    for path in (
        "/usr/share/fonts/julietaula-montserrat-fonts/Montserrat-Bold.otf",
        "/usr/share/fonts/liberation-sans-fonts/LiberationSans-Bold.ttf",
        "/usr/share/fonts/dejavu-fonts/DejaVuSans-Bold.ttf",
    ):
        if os.path.exists(path):
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def shots(name):
    folder = os.path.join(ROOT, name, "shots")
    if not os.path.isdir(folder):
        return []
    return sorted(
        os.path.splitext(f)[0]
        for f in os.listdir(folder)
        if f.endswith(".png") and f[0].isdigit()
    )


def load(path, scale):
    with Image.open(path) as img:
        img = img.convert("RGB")
        return img.resize((int(img.width * scale), int(img.height * scale)), Image.LANCZOS)


def screen_label(stem):
    if len(stem) > 3 and stem[2:3] == "-" and stem[:2].isdigit():
        return stem[3:]
    return stem


def strip(items, title, out, scale=0.42):
    if not items:
        return
    tiles = [(label, load(path, scale)) for label, path in items]
    pad, head, gap = 24, 86, 18
    width = pad * 2 + sum(t.width for _, t in tiles) + gap * (len(tiles) - 1)
    height = pad + head + max(t.height for _, t in tiles) + pad
    sheet = Image.new("RGB", (width, height), (10, 13, 12))
    draw = ImageDraw.Draw(sheet)
    draw.text((pad, pad), title, font=font(32), fill=(242, 245, 244))
    x = pad
    for label, tile in tiles:
        draw.text((x + 4, pad + head - 30), label, font=font(21), fill=(168, 200, 255))
        sheet.paste(tile, (x, pad + head))
        x += tile.width + gap
    sheet.save(out)
    print("wrote", out)


def overview(present, title, out, scale=0.42):
    pad, head, row_label_w, col_head, gap = 26, 76, 150, 34, 16
    cols = present[0][2]
    tile_w = int(390 * scale)
    tile_h = int(844 * scale)
    width = pad * 2 + row_label_w + len(cols) * tile_w + max(0, len(cols) - 1) * gap
    height = pad + head + len(present) * (col_head + tile_h + gap) + pad
    sheet = Image.new("RGB", (width, height), (10, 13, 12))
    draw = ImageDraw.Draw(sheet)
    draw.text((pad, pad), title, font=font(32), fill=(242, 245, 244))
    x0 = pad + row_label_w
    for c, screen in enumerate(cols):
        draw.text((x0 + c * (tile_w + gap) + 4, pad + head - 26), screen_label(screen),
                  font=font(20), fill=(168, 200, 255))
    y = pad + head
    for name, label, names in present:
        draw.text((pad, y + 8), label, font=font(23), fill=(242, 245, 244))
        draw.text((pad, y + 38), name, font=font(15), fill=(185, 198, 210))
        for c, screen in enumerate(cols):
            if screen not in names:
                continue
            tile = load(os.path.join(ROOT, name, "shots", screen + ".png"), scale)
            sheet.paste(tile, (x0 + c * (tile_w + gap), y + col_head))
        y += col_head + tile_h + gap
    sheet.save(out)
    print("wrote", out)


def main():
    os.makedirs(SHEETS, exist_ok=True)
    wanted = sys.argv[1:]
    default = not wanted
    names = wanted if wanted else FOODS

    present = []
    for name in names:
        found = shots(name)
        if not found:
            continue
        label = LABELS.get(name, name)
        present.append((name, label, found))
        items = [(screen_label(s), os.path.join(ROOT, name, "shots", s + ".png")) for s in found]
        strip(items, "%s — %s" % (label, name), os.path.join(SHEETS, name + ".png"))

    if not present:
        print("no previews with shots yet")
        return 0

    all_screens = sorted(set(s for _, _, found in present for s in found))
    for screen in all_screens:
        items = [(label, os.path.join(ROOT, name, "shots", screen + ".png"))
                 for name, label, found in present if screen in found]
        if len(items) >= 2:
            strip(items, "— " + screen_label(screen),
                  os.path.join(SHEETS, "compare-" + screen_label(screen) + ".png"), 0.55)

    if len(present) >= 2:
        if default:
            out = os.path.join(SHEETS, "foods-overview.png")
            title = "Foods tab — three directions"
        else:
            stem = "-".join(n.split("-", 1)[0] for n, _, _ in present)
            out = os.path.join(SHEETS, "overview-%s.png" % stem)
            title = " — ".join(label for _, label, _ in present)
        overview(present, title, out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
