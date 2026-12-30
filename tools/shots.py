#!/usr/bin/env python3
"""Render the app in Chromium and save screenshots per tab, phone and desktop.

Serves app/www on 127.0.0.1:8766, walks the five tabs with real clicks, and
fails loudly on any console error or page exception.

Usage:  python3 tools/shots.py [--out preview/shots] [--url http://...]
"""

import argparse
import functools
import http.server
import os
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WWW = os.path.join(ROOT, "app", "www")

TABS = ["foods", "weight", "review", "journal"]


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def serve(directory, port):
    handler = functools.partial(QuietHandler, directory=directory)
    httpd = socketserver.TCPServer(("127.0.0.1", port), handler)
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    return httpd


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=os.path.join(ROOT, "preview", "shots"))
    ap.add_argument("--port", type=int, default=8830)
    args = ap.parse_args()
    os.makedirs(args.out, exist_ok=True)

    httpd = serve(WWW, args.port)
    url = "http://127.0.0.1:%d/index.html" % args.port
    problems = []

    with sync_playwright() as p:
        exe = os.path.join(os.path.expanduser("~/.cache/ms-playwright"),
                           "chromium-1259", "chrome-linux64", "chrome")
        browser = p.chromium.launch(
            executable_path=exe if os.path.exists(exe) else None,
            args=["--force-color-profile=srgb"])
        sizes = [("mobile", 390, 844, 2), ("desktop", 1440, 900, 1)]
        for label, w, h, scale in sizes:
            ctx = browser.new_context(viewport={"width": w, "height": h},
                                      device_scale_factor=scale, locale="en-GB")
            page = ctx.new_page()
            page.on("console", lambda m: problems.append("console %s: %s" % (m.type, m.text))
                    if m.type in ("error", "warning") else None)
            page.on("pageerror", lambda e: problems.append("pageerror: %s" % e))
            page.goto(url, wait_until="networkidle")
            page.wait_for_timeout(700)
            # this headless build focuses the first link on load; a real phone
            # does not, so clear it before the first shot
            page.evaluate("document.activeElement && document.activeElement.blur()")
            page.screenshot(path=os.path.join(args.out, "%s-01-today.png" % label))
            for i, tab in enumerate(TABS, start=2):
                page.click('#tab-%s' % tab)
                page.wait_for_timeout(450)
                page.screenshot(path=os.path.join(args.out, "%s-%02d-%s.png" % (label, i, tab)))
                if tab in ("weight", "settings"):
                    page.screenshot(path=os.path.join(args.out, "%s-%02d-%s-full.png" % (label, i, tab)),
                                    full_page=True)
            # the number pad on top of the Today tab
            page.click("#tab-today")
            page.wait_for_timeout(300)
            page.click("text=Log food")
            page.wait_for_timeout(400)
            page.screenshot(path=os.path.join(args.out, "%s-06-foodpicker.png" % label))
            page.fill('.sheet input[type="search"]', "chicken")
            page.wait_for_timeout(350)
            page.screenshot(path=os.path.join(args.out, "%s-07-foodsearch.png" % label))
            page.click('.sheet button[aria-label^="log"]')
            page.wait_for_timeout(450)
            for digit in ["1", "5", "0"]:
                page.click('.numpad .key:text-is("%s")' % digit)
            page.screenshot(path=os.path.join(args.out, "%s-08-numpad.png" % label))
            page.click('button[aria-label="save and close number pad"]')
            page.wait_for_timeout(600)
            page.screenshot(path=os.path.join(args.out, "%s-09-after-log.png" % label))
            # the full screen trend view
            page.click("#tab-weight")
            page.wait_for_timeout(300)
            page.click('#panel-weight .chartbox')
            page.wait_for_timeout(500)
            page.screenshot(path=os.path.join(args.out, "%s-12-chart-fullscreen.png" % label))
            page.click("text=Close")
            page.wait_for_timeout(300)

            # light and high-contrast themes
            page.click("#settingsBtn")
            page.wait_for_timeout(300)
            page.click("text=Light")
            page.wait_for_timeout(300)
            page.click("#tab-today")
            page.wait_for_timeout(300)
            page.screenshot(path=os.path.join(args.out, "%s-10-light.png" % label))
            page.click("#settingsBtn")
            page.wait_for_timeout(300)
            page.click("text=Contrast")
            page.wait_for_timeout(300)
            page.click("#tab-today")
            page.wait_for_timeout(300)
            page.screenshot(path=os.path.join(args.out, "%s-11-contrast.png" % label))
            ctx.close()
        browser.close()

    httpd.shutdown()

    # keep only real errors, not noise from the harness
    problems = [x for x in problems if "favicon" not in x]
    if problems:
        print("problems seen in the browser:")
        for line in problems:
            print("  ", line)
        return 1
    print("no console errors; screenshots in", args.out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
