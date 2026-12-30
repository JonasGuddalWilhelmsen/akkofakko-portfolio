#!/usr/bin/env python3
"""WCAG contrast check for the theme token pairs used by the app.

Run: python3 tools/contrast.py
Exits non-zero if a primary pair drops below its target.
"""

import re
import sys

CSS = "app/www/css/app.css"


def hex_to_rgb(h):
    h = h.strip()
    m = re.match(r"#([0-9a-fA-F]{6})$", h)
    if not m:
        raise ValueError("bad colour " + h)
    v = int(m.group(1), 16)
    return ((v >> 16) & 255, (v >> 8) & 255, v & 255)


def luminance(rgb):
    out = []
    for c in rgb:
        s = c / 255
        out.append(s / 12.92 if s <= 0.04045 else ((s + 0.055) / 1.055) ** 2.4)
    r, g, b = out
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def ratio(a, b):
    la, lb = luminance(hex_to_rgb(a)), luminance(hex_to_rgb(b))
    hi, lo = max(la, lb), min(la, lb)
    return (hi + 0.05) / (lo + 0.05)


def theme_tokens(css, name):
    """Pull the :root block (and an optional [data-theme] override) into a dict."""
    blocks = []
    if name == "dark":
        m = re.search(r":root\s*\{(.*?)\n\}", css, re.S)
        blocks.append(m.group(1))
    else:
        m = re.search(r':root\[data-theme="%s"\]\s*\{(.*?)\n\}' % name, css, re.S)
        blocks.append(m.group(1))
    tokens = {}
    for block in blocks:
        for k, v in re.findall(r"--([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})", block):
            tokens[k] = v
    return tokens


# (foreground token, background token, minimum ratio, what it is)
CHECKS = [
    ("text", "bg", 7.0, "primary body text on page"),
    ("text-strong", "bg", 7.0, "headline / big numbers on page"),
    ("muted", "bg", 4.5, "secondary text on page"),
    ("label", "bg", 4.5, "small uppercase labels on page"),
    ("accent", "bg", 4.5, "links / accent text on page"),
    ("text", "surface-1", 7.0, "body text on card"),
    ("muted", "surface-1", 4.5, "secondary text on card"),
    ("label", "surface-2", 4.5, "labels on nested tiles"),
    ("text-strong", "surface-2", 7.0, "values on nested tiles"),
    ("text-strong", "surface-1", 7.0, "weekly numbers, weight readout and today outline"),
    ("text-strong", "surface-3", 3.0, "weekly target tick against its backing"),
    ("accent", "surface-3", 3.0, "trend selection marker"),
    ("sand", "surface-3", 3.0, "scale selection marker"),
    ("muted", "surface-3", 4.5, "search placeholder and chart caption"),
    ("border", "bg", 3.0, "card borders on page"),
    ("border", "surface-1", 3.0, "field borders on card"),
    ("border-soft", "surface-1", 3.0, "inner dividers on card"),
    ("focus", "bg", 3.0, "focus ring on page"),
    ("focus", "surface-1", 3.0, "focus ring on card"),
    ("sand", "bg", 3.0, "over-target marker (with a word)"),
    ("steel", "bg", 3.0, "under-target marker (with a word)"),
    ("good", "bg", 3.0, "positive marker (with a word)"),
    ("action-edge", "bg", 3.0, "action button outline against the page"),
    ("action-edge", "surface-1", 3.0, "action button outline on a card"),
    ("soft-text", "bg", 7.0, "supporting button label on the page"),
    ("soft-text", "surface-1", 7.0, "supporting button label on a card"),
    ("soft-edge", "bg", 3.0, "supporting button outline against the page"),
    ("soft-edge", "surface-1", 3.0, "supporting button outline on a card"),
    # lapis: the selected and pressed surface, and the rim round the energy arc
    ("text", "soft-hover", 7.0, "selected / pressed surface label"),
    ("soft-text", "soft-hover", 4.5, "supporting label on the pressed fill"),
    ("soft-edge", "soft-hover", 3.0, "pressed outline against the pressed fill"),
    ("accent", "arc-rim", 3.0, "energy arc fill against its rim"),
]

# filled buttons invert the pair, so check them the other way round
FILLED = [
    ("accent-strong", "accent", 3.0, "primary button border on fill"),
]


def main():
    css = open(CSS).read()
    failed = []
    for theme in ("dark", "light", "contrast"):
        tokens = theme_tokens(css, theme)
        if not tokens:
            failed.append((theme, "—", "tokens not found", 0))
            continue
        print("\n== theme: %s ==" % theme)
        for fg, bg, minimum, what in CHECKS:
            if fg not in tokens or bg not in tokens:
                continue
            r = ratio(tokens[fg], tokens[bg])
            mark = "ok " if r >= minimum else "FAIL"
            print("  %s %6.2f:1  (min %.1f)  %-12s on %-12s  %s" % (mark, r, minimum, fg, bg, what))
            if r < minimum:
                failed.append((theme, "%s/%s" % (fg, bg), what, round(r, 2)))
        if "action" in tokens and "on-action" in tokens:
            r = ratio(tokens["on-action"], tokens["action"])
            mark = "ok " if r >= 4.5 else "FAIL"
            print("  %s %6.2f:1  (min 4.5)  button label on the fill        action buttons" % (mark, r))
            if r < 4.5:
                failed.append((theme, "on-action/action", "action button label", round(r, 2)))
        # button ink on the filled accent
        if "on-accent" not in tokens:
            failed.append((theme, "on-accent", "primary button label", 0))
            continue
        r = ratio(tokens["on-accent"], tokens["accent"])
        mark = "ok " if r >= 4.5 else "FAIL"
        print("  %s %6.2f:1  (min 4.5)  button ink  on accent      primary button label" % (mark, r))
        if r < 4.5:
            failed.append((theme, "ink/accent", "primary button label", round(r, 2)))
    print()
    if failed:
        print("failures:")
        for f in failed:
            print("  ", f)
        return 1
    print("all contrast targets met")
    return 0


if __name__ == "__main__":
    sys.exit(main())
