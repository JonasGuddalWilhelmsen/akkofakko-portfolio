#!/usr/bin/env python3
"""Run axe-core over every tab of the app and save a report.

axe-core is loaded from a CDN, so this needs network access. It checks
structure and semantics (names, roles, landmarks, contrast as Chromium
computes it), which is exactly the part a screen reader depends on.

Usage:  python3 tools/a11y.py [--out preview/a11y-report.json]
"""

import argparse
import functools
import http.server
import json
import os
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WWW = os.path.join(ROOT, "app", "www")
AXE = "https://cdn.jsdelivr.net/npm/axe-core@4.11.0/axe.min.js"
TABS = ["today", "foods", "weight", "journal", "review", "settings", "chart"]
THEMES = ["dark", "light", "contrast"]


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def serve(directory, port):
    handler = functools.partial(QuietHandler, directory=directory)
    httpd = socketserver.TCPServer(("127.0.0.1", port), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def run(cfg, url, port):
    out = []
    with sync_playwright() as p:
        exe = os.path.join(os.path.expanduser("~/.cache/ms-playwright"),
                           "chromium-1259", "chrome-linux64", "chrome")
        browser = p.chromium.launch(executable_path=exe if os.path.exists(exe) else None)
        ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale="en-GB")
        page = ctx.new_page()
        page.goto(url, wait_until="networkidle")
        page.wait_for_timeout(800)
        page.add_script_tag(url=AXE)
        page.wait_for_timeout(300)
        for theme in THEMES:
            for tab in TABS:
                page.evaluate(
                    """(args) => {
                        const s = Store.get().settings;
                        s.theme = args[1];
                        document.documentElement.setAttribute('data-theme', args[1]);
                        Store.save();
                        App.selectTab(args[0] === 'chart' ? 'weight' : args[0]);
                    }""", [tab, theme])
                if tab == "chart":
                    page.click('#panel-weight .chartbox')
                page.wait_for_timeout(250)
                result = page.evaluate(
                    """async () => {
                        return await axe.run(document, {
                          runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] }
                        });
                    }""")
                for v in result["violations"]:
                    out.append({
                        "theme": theme, "tab": tab, "id": v["id"], "impact": v["impact"],
                        "help": v["help"], "nodes": [
                            (n.get("html") or "")[:180] for n in v["nodes"][:3]
                        ],
                    })
                if tab == "chart":
                    page.get_by_role("button", name="Close", exact=True).click()
        ctx.close()
        browser.close()
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=os.path.join(ROOT, "preview", "a11y-report.json"))
    ap.add_argument("--port", type=int, default=8831)
    args = ap.parse_args()

    httpd = serve(WWW, args.port)
    url = "http://127.0.0.1:%d/index.html" % args.port
    violations = run([], url, args.port)
    httpd.shutdown()

    with open(args.out, "w") as f:
        json.dump(violations, f, indent=1)

    if not violations:
        print("axe-core found no violations on any tab, in any theme.")
        return 0
    seen = {}
    for v in violations:
        seen.setdefault(v["id"], []).append("%s/%s" % (v["theme"], v["tab"]))
    print("axe-core violations (%d across %d rules):" % (len(violations), len(seen)))
    for rule, where in seen.items():
        print("  %-28s %s" % (rule, ", ".join(sorted(set(where)))))
    print("report:", args.out)
    return 1


if __name__ == "__main__":
    sys.exit(main())
