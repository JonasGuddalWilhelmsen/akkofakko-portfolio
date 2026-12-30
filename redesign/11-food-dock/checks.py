#!/usr/bin/env python3
"""Check the Quiet dock mockup at 390/320 wide and 100/130% root font size."""
import os
from playwright.sync_api import sync_playwright

URL = "file://" + os.path.abspath(os.path.join(os.path.dirname(__file__), "index.html"))
EXE = os.path.expanduser("~/.cache/ms-playwright/chromium-1259/chrome-linux64/chrome")
SHOT = "/tmp/opencode/food-dock-320-130.png"

PROBE = """
() => {
  const doc = document.documentElement;
  const out = { docOverflow: doc.scrollWidth - doc.clientWidth, screens: [] };
  document.querySelectorAll('.screen').forEach(screen => {
    const s = screen.getBoundingClientRect();
    const rec = { name: screen.dataset.name, overflow: screen.scrollWidth - screen.clientWidth, dock: [], nav: [], clipped: [], lastRow: null };
    const dock = screen.querySelector('.dock');
    dock.querySelectorAll('.dock-btn').forEach(b => {
      const r = b.getBoundingClientRect();
      rec.dock.push([Math.round(r.width), Math.round(r.height),
                     r.left >= s.left - 0.5 && r.right <= s.right + 0.5]);
    });
    // gap between neighbouring dock circles
    const btns = [...dock.querySelectorAll('.dock-btn')].map(b => b.getBoundingClientRect());
    rec.dockGap = btns.length > 1 ? Math.round(btns[1].left - btns[0].right) : null;
    // dock fully inside the screen, nav fully inside
    const dr = dock.getBoundingClientRect();
    rec.dockInside = dr.left >= s.left - 0.5 && dr.right <= s.right + 0.5 && dr.bottom <= s.bottom + 0.5;
    screen.querySelectorAll('.nav button').forEach(b => {
      const r = b.getBoundingClientRect();
      rec.nav.push([Math.round(r.width), Math.round(r.height),
                    r.left >= s.left - 0.5 && r.right <= s.right + 0.5]);
    });
    // text runs clipped by their own box (label wider than the button it sits in)
    screen.querySelectorAll('button, .dock-cue, .nav-label, .action-label, .meta, h3').forEach(el => {
      if (el.scrollWidth - el.clientWidth > 1) rec.clipped.push(el.className + ' :: ' + el.textContent.trim().slice(0, 28));
    });
    // horizontal overflow inside the scroll region
    const sc = screen.querySelector('.scroll');
    rec.scrollOverflow = sc.scrollWidth - sc.clientWidth;
    rec.scroll = { h: sc.clientHeight, sh: sc.scrollHeight, top: sc.scrollTop };
    sc.scrollTop = sc.scrollHeight;
    const rows = sc.querySelectorAll('li, .empty-state');
    const last = rows.length ? rows[rows.length - 1] : null;
    rec.scrollReachedBottom = Math.abs(sc.scrollTop - (sc.scrollHeight - sc.clientHeight)) <= 1;
    if (last) {
      const r = last.getBoundingClientRect();
      const scR = sc.getBoundingClientRect();
      const dr2 = dock.getBoundingClientRect();
      rec.lastRow = { bottom: Math.round(r.bottom), scrollBottom: Math.round(scR.bottom),
                      dockTop: Math.round(dr2.top),
                      reachable: r.bottom <= scR.bottom + 0.5 && r.bottom <= dr2.top + 0.5 };
    }
    out.screens.push(rec);
  });
  return out;
}
"""


def run(pw, width, pct, shot=None):
    browser = pw.chromium.launch(executable_path=EXE if os.path.exists(EXE) else None)
    page = browser.new_page(viewport={"width": width, "height": 844}, device_scale_factor=2)
    page.goto(URL)
    page.add_style_tag(content="html{font-size:%d%%}" % pct)
    page.wait_for_timeout(400)
    res = page.evaluate(PROBE)
    if shot:
        page.evaluate("() => document.querySelectorAll('.scroll').forEach(s => s.scrollTop = 0)")
        page.wait_for_timeout(150)
        page.locator('.screen[data-name="library"]').screenshot(path=shot)
        page.locator('.screen[data-name="recipes"]').screenshot(path=shot.replace(".png", "-recipes.png"))
    browser.close()

    label = "%dpx / %d%%" % (width, pct)
    ok = True
    msgs = []
    if res["docOverflow"] > 0:
        ok = False
        msgs.append("document overflow %dpx" % res["docOverflow"])
    for s in res["screens"]:
        if s["overflow"] > 0:
            ok = False
            msgs.append("%s: screen overflow %dpx" % (s["name"], s["overflow"]))
        if s["scrollOverflow"] > 0:
            ok = False
            msgs.append("%s: scroll overflow %dpx" % (s["name"], s["scrollOverflow"]))
        if s["clipped"]:
            ok = False
            msgs.append("%s: clipped text %s" % (s["name"], s["clipped"]))
        bad = [d for d in s["dock"] if d[0] < 44 or d[1] < 44 or not d[2]]
        if bad:
            ok = False
            msgs.append("%s: dock buttons bad %s" % (s["name"], bad))
        if s["dockGap"] is not None and s["dockGap"] < 8:
            ok = False
            msgs.append("%s: dock gap %s" % (s["name"], s["dockGap"]))
        if not s["dockInside"]:
            ok = False
            msgs.append("%s: dock outside screen" % s["name"])
        badn = [n for n in s["nav"] if n[0] < 44 or n[1] < 44 or not n[2]]
        if badn:
            ok = False
            msgs.append("%s: nav targets bad %s" % (s["name"], badn))
        if s["lastRow"] and not s["lastRow"]["reachable"]:
            ok = False
            msgs.append("%s: last row not reachable %s" % (s["name"], s["lastRow"]))
        if not s["scrollReachedBottom"]:
            ok = False
            msgs.append("%s: scroll could not reach bottom" % s["name"])

    sizes = res["screens"][0]["dock"]
    print("%-14s %s  dock=%s gap=%s nav=%s lastRow=%s" % (
        label, "OK  " if ok else "FAIL",
        sizes[0][:2] if sizes else "-",
        res["screens"][0]["dockGap"],
        res["screens"][0]["nav"][0][:2] if res["screens"][0]["nav"] else "-",
        res["screens"][1]["lastRow"]))
    for m in msgs:
        print("    !", m)
    return ok


def main():
    allok = True
    with sync_playwright() as pw:
        for width in (390, 320):
            for pct in (100, 130):
                shot = SHOT if (width == 320 and pct == 130) else None
                allok = run(pw, width, pct, shot) and allok
    print("\n%s" % ("ALL CHECKS PASSED" if allok else "SOME CHECKS FAILED"))
    return 0 if allok else 1


if __name__ == "__main__":
    raise SystemExit(main())
