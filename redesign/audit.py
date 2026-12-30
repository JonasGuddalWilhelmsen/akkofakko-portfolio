#!/usr/bin/env python3
"""Measure the contrast of every visible text node in the redesign mockups.

  python3 redesign/audit.py [direction ...]

It loads each `redesign/<direction>/index.html` in Chromium, walks the text in
every screen, works out the effective background behind each run of text (alpha
blending up the ancestors), and prints the worst offenders. That is the one thing
a mockup can claim wrongly: a palette that looks fine on paper but fails against
the surface it actually sits on.

Targets from the brief: body text 7:1, secondary 4.5:1, anything below 3:1 is a
hard failure whatever its size.
"""

import os
import sys

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.abspath(__file__))

WALK = """
() => {
  function parse(c) {
    const m = c.match(/rgba?\\(([^)]+)\\)/);
    if (!m) return null;
    const p = m[1].split(',').map(v => parseFloat(v));
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  }
  function over(fg, bg) {
    const a = fg.a + bg.a * (1 - fg.a);
    return {
      r: (fg.r * fg.a + bg.r * bg.a * (1 - fg.a)) / (a || 1),
      g: (fg.g * fg.a + bg.g * bg.a * (1 - fg.a)) / (a || 1),
      b: (fg.b * fg.a + bg.b * bg.a * (1 - fg.a)) / (a || 1),
      a: a
    };
  }
  function effectiveBg(el) {
    let stack = [];
    let node = el;
    while (node && node.nodeType === 1) {
      const c = parse(getComputedStyle(node).backgroundColor);
      if (c && c.a > 0) { stack.push(c); if (c.a === 1) break; }
      node = node.parentElement;
    }
    let base = { r: 255, g: 255, b: 255, a: 1 };
    for (let i = stack.length - 1; i >= 0; i--) base = over(stack[i], base);
    return base;
  }
  function lum(c) {
    const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  }
  function ratio(a, b) {
    const la = lum(a), lb = lum(b);
    const hi = Math.max(la, lb), lo = Math.min(la, lb);
    return (hi + 0.05) / (lo + 0.05);
  }
  const out = [];
  document.querySelectorAll('.screen').forEach(screen => {
    screen.querySelectorAll('*').forEach(el => {
      const text = Array.from(el.childNodes)
        .filter(n => n.nodeType === 3)
        .map(n => n.textContent.trim())
        .join(' ')
        .trim();
      if (!text) return;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none' || parseFloat(cs.opacity) === 0) return;
      const fg = parse(cs.color);
      if (!fg) return;
      const bg = effectiveBg(el);
      const size = parseFloat(cs.fontSize);
      const weight = parseInt(cs.fontWeight, 10) || 400;
      out.push({
        screen: screen.dataset.name,
        text: text.slice(0, 42),
        ratio: Math.round(ratio(fg, bg) * 100) / 100,
        size: Math.round(size * 10) / 10,
        weight: weight,
        large: size >= 18.66 || (size >= 14 && weight >= 700)
      });
    });
  });
  return out;
}
"""


def audit(name, page, url):
    page.goto(url)
    page.wait_for_timeout(400)
    rows = page.evaluate(WALK)
    worst = sorted(rows, key=lambda r: r["ratio"])
    hard = [r for r in worst if r["ratio"] < 3]
    warn = [r for r in worst if 3 <= r["ratio"] < 4.5]
    soft = [r for r in worst if 4.5 <= r["ratio"] < 7 and not r["large"]]
    print("\n== %s — %d text runs" % (name, len(rows)))
    print("   below 3:1 (hard failure): %d · 3-4.5:1: %d · 4.5-7:1 on body text: %d"
          % (len(hard), len(warn), len(soft)))
    for r in worst[:6]:
        print("   %5.2f:1  %5.1fpx %3d  %-9s  %s" % (r["ratio"], r["size"], r["weight"],
                                                     r["screen"], r["text"]))
    return {"hard": hard, "warn": warn, "soft": soft, "all": rows}


def main():
    wanted = sys.argv[1:]
    names = [n for n in sorted(os.listdir(ROOT))
             if os.path.isfile(os.path.join(ROOT, n, "index.html"))]
    if wanted:
        names = [n for n in names if n in wanted]
    if not names:
        print("no directions with index.html yet")
        return 0
    exe = os.path.expanduser("~/.cache/ms-playwright/chromium-1259/chrome-linux64/chrome")
    total_hard = 0
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=exe if os.path.exists(exe) else None)
        page = browser.new_page(viewport={"width": 390, "height": 844})
        for name in names:
            res = audit(name, page, "file://" + os.path.join(ROOT, name, "index.html"))
            total_hard += len(res["hard"])
        browser.close()
    print("\n%d hard failures across %d directions" % (total_hard, len(names)))
    return 1 if total_hard else 0


if __name__ == "__main__":
    sys.exit(main())
