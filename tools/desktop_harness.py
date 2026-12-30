#!/usr/bin/env python3
"""Run the app in a desktop Chromium window shaped like a phone, for testing on
the PC with nothing to install.

It serves app/www, stubs the Android shell (`window.AndroidApp`) so the paths
that only exist on the phone — saving an export, the phone's own voice as a
speech fallback — can be exercised too, and opens a window with no browser
chrome at 412×915 (a Pixel-sized viewport).

Usage:  python3 tools/desktop_harness.py [--port 8790] [--size 412x915]

Escape hatch: --no-stub leaves window.AndroidApp undefined, which is exactly
how the page behaves in Firefox or a plain browser.
"""

import argparse
import functools
import http.server
import os
import socketserver
import threading

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WWW = os.path.join(ROOT, "app", "www")

BRIDGE_STUB = """
window.AndroidApp = {
  platform: function () { return "android"; },
  canSpeak: function () { return "ok"; },
  setSpeechRate: function (rate) { window.__lastRate = rate; },
  speak: function (text) {
    window.__spoken = text;
    /* the harness prints what the phone would have said */
    console.info("[AndroidApp.speak] " + text);
    return "ok";
  },
  stopSpeak: function () { window.__spokenStopped = true; },
  saveFile: function (name, content) {
    console.info("[AndroidApp.saveFile] " + name + " (" + content.length + " bytes)");
    window.__saved = { name: name, bytes: content.length };
    return "/home/" + name;
  }
};
"""


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8790)
    ap.add_argument("--size", default="412x915")
    ap.add_argument("--no-stub", action="store_true")
    ap.add_argument("--seconds", type=int, default=0,
                    help="close after this many seconds (0 = run until Ctrl+C)")
    args = ap.parse_args()

    width, height = (int(x) for x in args.size.lower().split("x"))
    handler = functools.partial(QuietHandler, directory=WWW)
    httpd = socketserver.TCPServer(("127.0.0.1", args.port), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()

    exe = os.path.join(os.path.expanduser("~/.cache/ms-playwright"),
                       "chromium-1259", "chrome-linux64", "chrome")
    url = "http://127.0.0.1:%d/index.html" % args.port
    print("serving %s at %s" % (WWW, url))
    print("window %dx%d, Android shell %s" % (width, height, "stubbed" if not args.no_stub else "not stubbed"))
    print("Ctrl+C here to stop.")

    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=exe if os.path.exists(exe) else None,
            headless=False,
            args=["--force-color-profile=srgb", "--app=" + url,
                  "--window-size=%d,%d" % (width, height)],
        )
        page = browser.contexts[0].pages[0] if browser.contexts and browser.contexts[0].pages else browser.new_page()
        if not args.no_stub:
            page.add_init_script(BRIDGE_STUB)
            page.reload(wait_until="networkidle")
        page.on("console", lambda m: print("[page %s] %s" % (m.type, m.text))
                if m.type in ("error", "warning", "info") else None)
        page.wait_for_timeout(600)
        if args.seconds:
            print("closing after %d seconds." % args.seconds)
            page.wait_for_timeout(args.seconds * 1000)
            page.screenshot(path=os.path.join(ROOT, "preview", "shots", "desktop-harness.png"))
        else:
            print("tab bar should be at the bottom of the window; press Ctrl+C to finish.")
            page.wait_for_timeout(24 * 60 * 60 * 1000)
        browser.close()
    httpd.shutdown()


if __name__ == "__main__":
    main()
