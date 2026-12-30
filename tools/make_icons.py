#!/usr/bin/env python3
"""Draw the launcher icons (the PNGs needed below API 26, plus a 512 px copy
for the README and any store listing) with Pillow only.

Usage:  python3 tools/make_icons.py
"""

import os

from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, "app", "android", "app", "src", "main", "res")
PUBLIC = os.path.join(ROOT, "preview")

INK = (15, 19, 18, 255)
MINT = (154, 215, 203, 255)
SAND = (224, 189, 138, 255)

SIZES = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}


def draw_icon(px, round_icon=False):
    img = Image.new("RGBA", (px, px), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    r = int(px * 0.22)
    if round_icon:
        d.ellipse((0, 0, px - 1, px - 1), fill=INK)
    else:
        d.rounded_rectangle((0, 0, px - 1, px - 1), radius=r, fill=INK)

    # three bars, scaled from the 108dp adaptive design (safe zone 40..68)
    def bar(x0, y0, x1, y1):
        d.rounded_rectangle((px * x0, px * y0, px * x1, px * y1),
                            radius=max(1, int(px * 0.015)), fill=MINT)

    bar(0.30, 0.555, 0.40, 0.775)
    bar(0.45, 0.425, 0.55, 0.775)
    bar(0.60, 0.315, 0.70, 0.775)

    # scale-reading dot
    cx, cy, dot = px * 0.35, px * 0.315, px * 0.055
    d.ellipse((cx - dot, cy - dot, cx + dot, cy + dot), fill=SAND)
    return img


def main():
    for name, px in SIZES.items():
        folder = os.path.join(RES, "mipmap-" + name)
        os.makedirs(folder, exist_ok=True)
        for suffix, rounded in (("", False), ("_round", True)):
            icon = draw_icon(px, round_icon=rounded)
            icon.save(os.path.join(folder, "ic_launcher%s.png" % suffix))
            print("wrote", os.path.join(folder, "ic_launcher%s.png" % suffix))

    os.makedirs(PUBLIC, exist_ok=True)
    draw_icon(512).save(os.path.join(PUBLIC, "icon-512.png"))
    draw_icon(192).save(os.path.join(PUBLIC, "icon-192.png"))
    print("wrote", os.path.join(PUBLIC, "icon-512.png"))


if __name__ == "__main__":
    main()
