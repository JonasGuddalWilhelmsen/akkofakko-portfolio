#!/usr/bin/env python3
"""Install the Akko Fakko GTK theme and check its contrast.

  python3 tools/gnome_theme.py            # check the colours only
  python3 tools/gnome_theme.py --install  # install into ~/.config, then check

The theme lives in `theme/gnome/` so it is versioned with the app that defines
the palette. Installing copies it to:

  ~/.config/gtk-4.0/gtk.css      (and gtk-dark.css)   libadwaita apps
  ~/.config/gtk-3.0/gtk.css      (and gtk-dark.css)   GTK3 apps

Any file it overwrites is backed up next to itself with a `.bak-<timestamp>`
suffix, once per run.

The check reads the colours out of the stylesheet and measures the pairs the
theme actually uses, so editing a colour without thinking about its partner
fails here rather than on the screen. Selection is checked as a pair on purpose:
a background without its matching foreground is what leaves dark text on a dark
selected row.
"""

import os
import re
import shutil
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
THEME = os.path.join(ROOT, "theme", "gnome")
HOME = os.path.expanduser("~")

INSTALL = [
    ("gtk-4.0/gtk.css", "~/.config/gtk-4.0/gtk.css"),
    ("gtk-4.0/gtk.css", "~/.config/gtk-4.0/gtk-dark.css"),
    ("gtk-3.0/gtk.css", "~/.config/gtk-3.0/gtk.css"),
    ("gtk-3.0/gtk.css", "~/.config/gtk-3.0/gtk-dark.css"),
]

# (foreground, background, minimum, what it is)
PAIRS = [
    ("window-fg-color", "window-bg-color", 7.0, "text on the window"),
    ("view-fg-color", "view-bg-color", 7.0, "text in a view"),
    ("headerbar-fg-color", "headerbar-bg-color", 7.0, "text on the headerbar"),
    ("sidebar-fg-color", "sidebar-bg-color", 7.0, "text in the sidebar"),
    ("card-fg-color", "card-bg-color", 7.0, "text on a card"),
    ("dialog-fg-color", "dialog-bg-color", 7.0, "text in a dialog"),
    ("popover-fg-color", "popover-bg-color", 7.0, "text in a popover"),
    ("akko-selected-fg", "akko-selected-bg", 7.0, "off-white on the selection fill"),
    ("akko-selected-edge", "window-bg-color", 3.0, "the edge that makes a selection a shape"),
    ("akko-selected-edge", "view-bg-color", 3.0, "the edge on a view"),
    ("akko-action-fg", "akko-action-bg", 4.5, "label on the yellow action"),
    ("akko-destructive-fg", "akko-destructive-bg", 4.5, "label on a destructive action"),
    ("accent-color", "window-bg-color", 4.5, "links and accent text on the window"),
    ("accent-color", "card-bg-color", 4.5, "accent text on a card"),
    ("success-fg-color", "success-bg-color", 4.5, "label on a success fill"),
    ("warning-fg-color", "warning-bg-color", 4.5, "label on a warning fill"),
    ("error-fg-color", "error-bg-color", 4.5, "label on an error fill"),
    ("akko-focus", "window-bg-color", 3.0, "focus ring on the window"),
    ("akko-focus", "card-bg-color", 3.0, "focus ring on a card"),
    ("akko-border", "card-bg-color", 3.0, "borders on a card"),
    ("akko-border", "window-bg-color", 3.0, "borders on the window"),
]


def hex_rgb(value):
    value = value.strip()
    m = re.match(r"#([0-9a-fA-F]{6})$", value)
    if not m:
        return None
    v = int(m.group(1), 16)
    return ((v >> 16) & 255, (v >> 8) & 255, v & 255)


def luminance(rgb):
    out = []
    for c in rgb:
        s = c / 255
        out.append(s / 12.92 if s <= 0.04045 else ((s + 0.055) / 1.055) ** 2.4)
    return 0.2126 * out[0] + 0.7152 * out[1] + 0.0722 * out[2]


def ratio(a, b):
    la, lb = luminance(a), luminance(b)
    hi, lo = max(la, lb), min(la, lb)
    return (hi + 0.05) / (lo + 0.05)


def colours(css):
    out = {}
    for name, value in re.findall(r"@define-color\s+([a-z0-9_-]+)\s+(#[0-9a-fA-F]{6})", css):
        out[name] = hex_rgb(value)
    for name, value in re.findall(r"--([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})", css):
        out[name] = hex_rgb(value)
    return out


def check():
    css = open(os.path.join(THEME, "gtk-4.0", "gtk.css")).read()
    tokens = colours(css)
    failed = 0
    print("Akko Fakko GTK theme — contrast")
    for fg, bg, minimum, what in PAIRS:
        if fg not in tokens or bg not in tokens:
            print("  ??   %-34s %s or %s is not defined" % (what, fg, bg))
            failed += 1
            continue
        r = ratio(tokens[fg], tokens[bg])
        mark = "ok  " if r >= minimum else "FAIL"
        if r < minimum:
            failed += 1
        print("  %s %6.2f:1  (min %.1f)  %s" % (mark, r, minimum, what))
    if failed:
        print("\n%d problem(s)" % failed)
    else:
        print("\nall pairs pass")
    return failed


def install():
    stamp = time.strftime("%Y%m%d-%H%M%S")
    for src, dest in INSTALL:
        src_path = os.path.join(THEME, src)
        dest_path = os.path.expanduser(dest)
        os.makedirs(os.path.dirname(dest_path), exist_ok=True)
        if os.path.exists(dest_path):
            same = open(dest_path).read() == open(src_path).read()
            if same:
                print("  unchanged  %s" % dest)
                continue
            backup = dest_path + ".bak-" + stamp
            shutil.copy2(dest_path, backup)
            print("  backed up  %s" % os.path.relpath(backup, HOME))
        shutil.copy2(src_path, dest_path)
        print("  installed  %s" % os.path.relpath(dest_path, HOME))
    print()


def main():
    args = sys.argv[1:]
    if "--install" in args:
        install()
    return 1 if check() else 0


if __name__ == "__main__":
    sys.exit(main())
