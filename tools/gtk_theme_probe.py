#!/usr/bin/env python3
"""Render the GTK4 list, column and grid views with one item selected, as a PNG.

  python3 tools/gtk_theme_probe.py

This is how the theme gets checked without looking at the screen. It runs a real
GTK4 window — the same widgets a file manager uses — inside a headless compositor,
snapshots it, and writes `preview/shots/gtk-theme-probe.png`. Open that and the
selected rows should be light blue with ink text; if a rule in the theme is wrong,
they will be dark on dark, which is exactly the bug the theme fixes.

It needs `mutter` (for `--headless`) and PyGObject with GTK4. No display, no
session and no KVM required:

  dbus-run-session -- python3 tools/gtk_theme_probe.py

The script starts its own headless compositor and cleans it up afterwards.
"""

import os
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "preview", "shots", "gtk-theme-probe.png")

APP = r'''
import os, sys, gi
gi.require_version("Gtk", "4.0")
from gi.repository import Gtk, Gio, GLib, Graphene

NAMES = ["Toast.png", "Butter.jpg", "Skummet melk.png"]
KEEP = []

def model(selected):
    store = Gio.ListStore.new(Gtk.StringObject)
    for n in NAMES:
        store.append(Gtk.StringObject.new(n))
    sel = Gtk.SingleSelection.new(store)
    sel.set_selected(selected)
    return sel

def factory():
    f = Gtk.SignalListItemFactory()
    def setup(_f, item):
        box = Gtk.Box(orientation=Gtk.Orientation.HORIZONTAL, spacing=8)
        box.append(Gtk.Image.new_from_icon_name("image-x-generic-symbolic"))
        box.append(Gtk.Label(xalign=0))
        item.set_child(box)
    def bind(_f, item):
        item.get_child().get_last_child().set_label(item.get_item().get_string())
    f.connect("setup", setup)
    f.connect("bind", bind)
    return f

def section(title, widget):
    box = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=4)
    box.append(Gtk.Label(label=title, xalign=0, margin_start=10, margin_top=8))
    widget.set_size_request(-1, 90)
    box.append(widget)
    return box

def build(app, out):
    win = Gtk.ApplicationWindow(application=app, title="theme probe")
    win.set_default_size(460, 420)
    listview = Gtk.ListView.new(model(1), factory())
    listview.add_css_class("view")
    columnview = Gtk.ColumnView.new(model(1))
    col = Gtk.ColumnViewColumn.new("Name", factory())
    col.set_expand(True)
    columnview.append_column(col)
    columnview.add_css_class("view")
    gridview = Gtk.GridView.new(model(1), factory())
    gridview.add_css_class("view")
    root = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=0)
    root.append(section("ListView (row 2 selected)", listview))
    root.append(section("ColumnView (row 2 selected)", columnview))
    root.append(section("GridView (item 2 selected)", gridview))
    win.set_child(root)
    return win

def main():
    # the output path comes from the environment: Gtk.Application parses argv
    # itself and would try to open a path handed to it on the command line
    out = os.environ["AKKO_PROBE_OUT"]
    app = Gtk.Application(application_id="no.akkofakko.themeprobe")
    def on_activate(_app):
        win = build(_app, out)
        KEEP.append(win)
        win.present()
        def snap():
            paintable = Gtk.WidgetPaintable.new(win)
            w, h = win.get_width(), win.get_height()
            if w < 10 or h < 10:
                return True
            snapshot = Gtk.Snapshot.new()
            paintable.snapshot(snapshot, w, h)
            node = snapshot.to_node()
            renderer = win.get_native().get_renderer()
            try:
                texture = renderer.render_texture(node)
            except TypeError:
                texture = renderer.render_texture(node, Graphene.Rect().init(0, 0, w, h))
            if texture is None:
                return True
            texture.save_to_png(out)
            print("wrote %s (%dx%d)" % (out, texture.get_width(), texture.get_height()))
            app.quit()
            return False
        GLib.timeout_add(1500, snap)
    app.connect("activate", on_activate)
    return app.run(sys.argv)

sys.exit(main())
'''


def main():
    if not os.path.exists(OUT):
        os.makedirs(os.path.dirname(OUT), exist_ok=True)
    work = tempfile.mkdtemp(prefix="akko-gtk-probe-")
    os.chmod(work, 0o700)
    app_path = os.path.join(work, "probe.py")
    open(app_path, "w").write(APP)

    if not shutil_which("mutter"):
        print("mutter is not installed, so the probe cannot run", file=sys.stderr)
        return 1

    script = """
    export XDG_RUNTIME_DIR=%s GTK_A11Y=none
    mutter --headless --wayland --wayland-display=akko-probe --no-x11 \
        --virtual-monitor 1024x768 >%s/mutter.log 2>&1 &
    MPID=$!
    for i in $(seq 1 30); do [ -S "$XDG_RUNTIME_DIR/akko-probe" ] && break; sleep 0.5; done
    export WAYLAND_DISPLAY=akko-probe GDK_BACKEND=wayland AKKO_PROBE_OUT="%s"
    python3 -u %s 2>&1 | grep -vE "portal|dbus-daemon|GVFS|localsearch" | head -5
    kill $MPID 2>/dev/null
    """ % (work, work, OUT, app_path)

    try:
        subprocess.run(["dbus-run-session", "--", "bash", "-c", script], check=False)
    except FileNotFoundError:
        print("dbus-run-session is not installed", file=sys.stderr)
        return 1
    if not os.path.exists(OUT):
        print("the probe produced no image", file=sys.stderr)
        return 1
    return 0


def shutil_which(name):
    for p in os.environ.get("PATH", "").split(os.pathsep):
        cand = os.path.join(p, name)
        if os.path.isfile(cand) and os.access(cand, os.X_OK):
            return cand
    return None


if __name__ == "__main__":
    sys.exit(main())
