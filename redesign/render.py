#!/usr/bin/env python3
"""Re-render a direction's nine screens after editing its index.html.

  python3 redesign/render.py 3-orbit
  python3 redesign/render.py            # every direction that has an index.html
"""

import os
import sys

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.abspath(__file__))
SCREENS = ["today", "foods", "weight", "review", "journal", "settings",
           "log-food", "numpad", "product-sheet"]


def render(page, name):
    folder = os.path.join(ROOT, name)
    page.goto("file://" + os.path.join(folder, "index.html"))
    page.wait_for_timeout(600)
    shots = os.path.join(folder, "shots")
    os.makedirs(shots, exist_ok=True)
    elements = page.locator(".screen[data-name]")
    count = elements.count()
    for i in range(count):
        el = elements.nth(i)
        screen = el.get_attribute("data-name")
        el.scroll_into_view_if_needed()
        page.wait_for_timeout(150)
        el.screenshot(path=os.path.join(shots, "%02d-%s.png" % (i + 1, screen)))
    print("wrote %d screens to %s" % (count, shots))


def main():
    wanted = sys.argv[1:]
    names = [n for n in sorted(os.listdir(ROOT))
             if os.path.isfile(os.path.join(ROOT, n, "index.html"))]
    if wanted:
        names = [n for n in names if n in wanted]
    if not names:
        print("nothing to render")
        return 1
    exe = os.path.expanduser("~/.cache/ms-playwright/chromium-1259/chrome-linux64/chrome")
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=exe if os.path.exists(exe) else None)
        page = browser.new_page(viewport={"width": 390, "height": 844},
                                device_scale_factor=2)
        for name in names:
            print("--", name)
            render(page, name)
        browser.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
