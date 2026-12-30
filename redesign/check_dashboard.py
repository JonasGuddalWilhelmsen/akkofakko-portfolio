#!/usr/bin/env python3
"""Check the weekly-overview previews: structure, overflow, small text, targets.

  python3 redesign/check_dashboard.py [direction ...]

Scans `redesign/<direction>/index.html` for the four required screens and
checks them in Chromium at 390 px and 320 px. Read-only; prints a report.
"""

import os
import sys

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.abspath(__file__))
REQUIRED = ["today", "week", "light", "sparse"]

CHECK = """
() => {
  function effBg(el) {
    let node = el;
    while (node && node.nodeType === 1) {
      const bg = getComputedStyle(node).backgroundColor;
      const m = bg.match(/rgba?\\(([^)]+)\\)/);
      if (m) {
        const p = m[1].split(',').map(Number);
        if ((p.length < 4 ? 1 : p[3]) > 0.5) return bg;
      }
      node = node.parentElement;
    }
    return 'transparent';
  }
  const out = { screens: [], overflow: [], small: [], targets: [], scrolls: [] };
  document.querySelectorAll('.screen').forEach(screen => {
    const name = screen.dataset.name || '?';
    const r = screen.getBoundingClientRect();
    out.screens.push({ name, width: Math.round(r.width), height: Math.round(r.height) });
    const scroller = screen.querySelector('.scroll');
    if (scroller) {
      out.scrolls.push({ name, top: Math.round(scroller.scrollTop),
                         scrollW: scroller.scrollWidth, clientW: scroller.clientWidth });
    }
    screen.querySelectorAll('*').forEach(el => {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const sr = screen.getBoundingClientRect();
      if (r.left < sr.left - 1 || r.right > sr.right + 1) {
        const cs = getComputedStyle(el);
        if (cs.position !== 'fixed' && cs.position !== 'absolute' && cs.visibility !== 'hidden') {
          out.overflow.push({ name, tag: el.tagName, cls: String(el.className).slice(0, 36),
                              left: Math.round(r.left - sr.left), right: Math.round(r.right - sr.right) });
        }
      }
      const own = Array.from(el.childNodes).filter(n => n.nodeType === 3)
        .map(n => n.textContent.trim()).join(' ').trim();
      if (own) {
        const cs = getComputedStyle(el);
        const size = parseFloat(cs.fontSize);
        if (size < 14 && cs.visibility !== 'hidden' && cs.display !== 'none') {
          out.small.push({ name, text: own.slice(0, 30), size: Math.round(size * 10) / 10,
                           color: cs.color, bg: effBg(el) });
        }
      }
      if (el.matches('button, a, input, [role="button"]')) {
        const cs = getComputedStyle(el);
        if (cs.visibility !== 'hidden' && cs.display !== 'none' && (r.width < 43.5 || r.height < 43.5)) {
          out.targets.push({ name, text: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 24),
                             w: Math.round(r.width), h: Math.round(r.height) });
        }
      }
    });
  });
  return out;
}
"""


def check(name, browser):
    url = "file://" + os.path.join(ROOT, name, "index.html")
    print("\n==", name)
    problems = 0
    with browser.new_page(viewport={"width": 390, "height": 844}) as page:
        external = []
        page.on("request", lambda req: external.append(req.url)
                if req.url.startswith(("http://", "https://")) else None)
        page.goto(url)
        page.wait_for_timeout(500)
        res = page.evaluate(CHECK)
        names = [s["name"] for s in res["screens"]]
        print("   screens:", ", ".join("%s (%dx%d)" % (s["name"], s["width"], s["height"]) for s in res["screens"]))
        missing = [r for r in REQUIRED if r not in names]
        if missing:
            print("   MISSING screens:", ", ".join(missing)); problems += 1
        if external:
            print("   EXTERNAL requests:", ", ".join(external)); problems += 1
        for sc in res["scrolls"]:
            if sc["scrollW"] > sc["clientW"] + 1:
                print("   HORIZONTAL overflow in", sc["name"], sc["scrollW"], ">", sc["clientW"]); problems += 1
        for o in res["overflow"]:
            print("   element outside screen:", o); problems += 1
        if res["small"]:
            print("   text under 14 px:", len(res["small"]), "runs (first 5)")
            for s in res["small"][:5]:
                print("     ", s)
        if res["targets"]:
            print("   targets under 44 px:", len(res["targets"]), "(first 5)")
            for t in res["targets"][:5]:
                print("     ", t)
        print("   scroll offsets at load:", ", ".join("%s:%d" % (s["name"], s["top"]) for s in res["scrolls"]))

    # 320 px wide: squeeze the screen and check horizontal overflow.
    with browser.new_page(viewport={"width": 320, "height": 844}) as page:
        page.goto(url)
        page.wait_for_timeout(300)
        page.add_style_tag(content=".screen{width:320px !important;max-width:320px !important}")
        page.wait_for_timeout(200)
        res2 = page.evaluate(CHECK)
        bad = [sc for sc in res2["scrolls"] if sc["scrollW"] > sc["clientW"] + 1]
        outside = [o for o in res2["overflow"] if o["name"] in REQUIRED]
        if bad:
            print("   320 px horizontal overflow:", ", ".join("%s %d>%d" % (s["name"], s["scrollW"], s["clientW"]) for s in bad)); problems += 1
        if outside:
            print("   320 px elements outside screen:", len(outside), "(first 3)")
            for o in outside[:3]:
                print("     ", o)
            problems += 1
    if not problems:
        print("   OK: no missing screens, external requests, or horizontal overflow found")
    return problems


def main():
    wanted = sys.argv[1:]
    names = []
    for n in sorted(os.listdir(ROOT)):
        if n in ("5-tides", "6-river", "7-steps", "8-wildcard") or (wanted and n in wanted):
            if os.path.isfile(os.path.join(ROOT, n, "index.html")):
                names.append(n)
    if wanted:
        names = [n for n in names if n in wanted]
    if not names:
        print("no new dashboard previews found")
        return 0
    exe = os.path.expanduser("~/.cache/ms-playwright/chromium-1259/chrome-linux64/chrome")
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=exe if os.path.exists(exe) else None)
        total = 0
        for n in names:
            total += check(n, browser)
        browser.close()
    print("\n%d check(s) flagged across %d previews" % (total, len(names)))
    return 1 if total else 0


if __name__ == "__main__":
    sys.exit(main())
