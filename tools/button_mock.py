#!/usr/bin/env python3
"""Render the Today action buttons as PNGs, so a design can be compared.

Three panels are stacked into preview/shots/buttons-compare.png:

  1. Solid — the buttons as the app really draws them today.
  2. Glass — the same markup with a frosted-glass style injected, on the app's
     own flat background (nothing behind to blur, so it reads as a tint, a
     bright edge and a highlight).
  3. Glass over a busy background — the same style with a soft gradient behind
     it, which is what frosting looks like when there is something to blur.

The single glass panel is also written to preview/shots/buttons-glass.png.
The styles here are a mock-up only: nothing in app/www or the APK changes.
"""

import os
import sys

from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright

from shots import ROOT, WWW, serve

WIDTH = 390
SHOTS = os.path.join(ROOT, "preview/shots")

# Injected only into the browser for the pictures below.
GLASS_CSS = """
.food-actions .btn {
  background: linear-gradient(160deg, rgba(255,255,255,.18), rgba(255,255,255,.06));
  border: 2px solid rgba(255,255,255,.40);
  color: #f2f5f4;
  border-radius: 16px;
  backdrop-filter: blur(16px) saturate(140%);
  -webkit-backdrop-filter: blur(16px) saturate(140%);
  box-shadow: inset 0 1px 0 rgba(255,255,255,.45), 0 8px 22px rgba(0,0,0,.45);
}
.food-actions .btn.action {
  background: linear-gradient(160deg, rgba(255,226,122,.62), rgba(242,206,69,.26));
  border-color: rgba(255,226,122,.80);
  color: #14181a;
}
.food-actions .btn.soft {
  background: linear-gradient(160deg, rgba(154,215,203,.45), rgba(154,215,203,.16));
  border-color: rgba(194,235,225,.65);
}
.food-actions .btn.line {
  background: linear-gradient(160deg, rgba(169,195,218,.30), rgba(169,195,218,.08));
  border-color: rgba(169,195,218,.55);
}
"""

BUSY_BACKDROP = """
html, body {
  background:
    radial-gradient(60% 45% at 18% 8%, #7a6236 0%, rgba(122,98,54,0) 62%),
    radial-gradient(55% 45% at 82% 26%, #2f6f66 0%, rgba(47,111,102,0) 62%),
    radial-gradient(75% 60% at 40% 92%, #2b3d5e 0%, rgba(43,61,94,0) 62%),
    #0f1312 !important;
}
"""

CAPTIONS = [
    ("Solid buttons — what ships now", None, None),
    ("Glass buttons — on the app's own background", GLASS_CSS, None),
    ("Glass buttons — over a busy background", GLASS_CSS, BUSY_BACKDROP),
]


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
    os.makedirs(SHOTS, exist_ok=True)
    server = serve(WWW, 0)
    url = "http://127.0.0.1:%s/index.html" % server.server_address[1]
    panels = []
    try:
        with sync_playwright() as p:
            exe = os.path.expanduser("~/.cache/ms-playwright/chromium-1259/chrome-linux64/chrome")
            browser = p.chromium.launch(executable_path=exe if os.path.exists(exe) else None)
            page = browser.new_page(viewport={"width": WIDTH, "height": 900},
                                    device_scale_factor=2)
            for i, (caption, css, backdrop) in enumerate(CAPTIONS):
                page.goto(url, wait_until="networkidle")
                page.wait_for_function("Store.get().trend.length > 0")
                page.evaluate("App.selectTab('today')")
                if backdrop:
                    page.add_style_tag(content=backdrop)
                if css:
                    page.add_style_tag(content=css)
                page.wait_for_timeout(400)
                path = os.path.join(SHOTS, "buttons-panel-%d.png" % (i + 1))
                page.locator(".food-actions").screenshot(path=path)
                panels.append((caption, path))
            browser.close()
    finally:
        server.shutdown()
        server.server_close()

    # one glass panel on its own, as asked for
    with Image.open(panels[1][1]) as img:
        img.convert("RGB").save(os.path.join(SHOTS, "buttons-glass.png"))

    images = []
    for caption, path in panels:
        with Image.open(path) as img:
            images.append(img.convert("RGB"))
    pad, header, gap = 24, 54, 20
    font = caption_font(max(i.width for i in images) // 24)
    probe = ImageDraw.Draw(Image.new("RGB", (8, 8)))
    width = max([i.width for i in images] +
                [int(probe.textlength(c, font=font)) for c, _, _ in CAPTIONS]) + pad * 2
    height = pad + sum(header + i.height + gap for i in images)
    sheet = Image.new("RGB", (width, height), (12, 15, 15))
    draw = ImageDraw.Draw(sheet)
    y = pad
    for (caption, _), img in zip(panels, images):
        draw.text((pad, y + 8), caption, font=font, fill=(232, 237, 235))
        y += header
        sheet.paste(img, (pad, y))
        y += img.height + gap
    out = os.path.join(SHOTS, "buttons-compare.png")
    sheet.save(out)
    for caption, path in panels:
        os.remove(path)
    print("wrote %s" % out)
    print("wrote %s" % os.path.join(SHOTS, "buttons-glass.png"))


if __name__ == "__main__":
    sys.exit(main())
