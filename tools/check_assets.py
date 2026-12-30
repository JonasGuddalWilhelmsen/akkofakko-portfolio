#!/usr/bin/env python3
"""Check that every URL the page asks for maps onto a file that is really
inside the APK.

This is a regression test for a bug that only showed up on the phone: the
WebView is pointed at a URL under the path the AssetLoader serves, and Gradle
puts the contents of app/www at the root of the APK's assets/. If the two
disagree, the page loads as an error page and nothing else in the app works.

It reads the start URL and the registered path prefix out of MainActivity.java,
lists the assets in the built APK, then resolves every reference in index.html
(the stylesheet, the scripts, the icon) and everything app.js fetches.

Usage:  python3 tools/check_assets.py [path/to/app-debug.apk]
"""

import os
import re
import sys
import zipfile
from urllib.parse import urljoin

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MAIN = os.path.join(ROOT, "app/android/app/src/main/java/no/akkofakko/app/MainActivity.java")
DEFAULT_APK = os.path.join(ROOT, "app/android/app/build/outputs/apk/debug/app-debug.apk")
WWW = os.path.join(ROOT, "app", "www")

WEB_FILES = ["index.html", "js/ui.js", "js/store.js", "js/numpad.js",
             "js/chart.js", "js/ai.js", "js/app.js", "css/app.css"]


def read(path):
    with open(path, encoding="utf-8") as f:
        return f.read()


def main():
    apk_path = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_APK
    if not os.path.exists(apk_path):
        sys.exit("no APK at %s — build it first" % apk_path)
    if not os.path.exists(MAIN):
        sys.exit("cannot read %s" % MAIN)

    main_java = read(MAIN)
    start = re.search(r'START_URL\s*=\s*"([^"]+)"', main_java)
    prefixes = re.findall(r'addPathHandler\(\s*"([^"]+)"', main_java)
    if not start:
        sys.exit("no START_URL found in MainActivity.java")
    start_url = start.group(1)
    if not prefixes:
        sys.exit("no addPathHandler() found in MainActivity.java")

    with zipfile.ZipFile(apk_path) as z:
        assets = sorted(n[len("assets/"):] for n in z.namelist()
                        if n.startswith("assets/") and not n.endswith("/"))

    print("APK            %s" % os.path.relpath(apk_path, ROOT))
    print("start URL      %s" % start_url)
    print("served prefix  %s" % ", ".join(prefixes))
    print("assets in APK  %d files, e.g. %s" % (len(assets), ", ".join(assets[:4])))
    print()

    # every URL the page will ask for, relative to the start URL
    refs = []
    html = read(os.path.join(WWW, "index.html"))
    for m in re.finditer(r'(?:src|href)="([^"]+)"', html):
        ref = m.group(1)
        if ref.startswith(("data:", "#", "http://", "https://")):
            continue
        refs.append(ref)
    # anything the scripts fetch
    for js in ("js/app.js", "js/ai.js", "js/store.js"):
        for m in re.finditer(r"""(?:fetch|SEED_URL\s*=)\s*\(?\s*['"]([^'"]+)['"]""", read(os.path.join(WWW, js))):
            refs.append(m.group(1))

    problems = []
    checked = [(start_url, "the page itself")]
    checked += [(urljoin(start_url, r), r) for r in refs]

    for url, label in checked:
        path = "/" + url.split("://", 1)[1].split("/", 1)[1]
        matches = [p for p in prefixes if path.startswith(p)]
        if not matches:
            problems.append("%s -> %s does not start with any served prefix" % (label, path))
            print("FAIL  %-28s %s" % (label, path))
            continue
        # the AssetLoader hands the handler the path with the prefix stripped
        prefix = max(matches, key=len)
        name = path[len(prefix):]
        if name in assets:
            print("ok    %-28s %s -> assets/%s" % (label, path, name))
        else:
            problems.append("%s -> %s resolves to assets/%s, which is not in the APK" % (label, path, name))
            print("FAIL  %-28s %s -> assets/%s (missing)" % (label, path, name))

    if problems:
        print("\n%d problem(s):" % len(problems))
        for p in problems:
            print("  -", p)
        print("\nGradle puts the contents of app/www at the root of assets/, so the")
        print("start URL has to be  https://appassets.androidplatform.net/assets/index.html")
        print("and every reference has to be relative to that.")
        return 1

    print("\nall %d URLs resolve to files that exist in the APK" % len(checked))
    return 0


if __name__ == "__main__":
    sys.exit(main())
