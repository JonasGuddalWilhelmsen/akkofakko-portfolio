#!/usr/bin/env python3
"""Export the MacroFactor workbook in Data/ to JSON for the app and the LHON preview.

Reads the .xlsx directly (zip + XML, no third-party deps) so it keeps working on a
plain Python install. Writes:

  preview/data.json   - full history for the preview render
  app/www/data/seed.json - same data, copied into the app for first-run seeding

Usage:  python3 tools/export_data.py
"""

import csv
import datetime as dt
import io
import json
import os
import re
import sys
import zipfile
from xml.etree import ElementTree as ET

NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
RNS = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# The real pipeline read a MacroFactor workbook out of Data/. This copy ships
# synthetic sample data instead (see tools/make_sample_data.py), so the workbook
# is optional: point XLSX at your own export to regenerate from real history.
XLSX = os.path.join(ROOT, "Data", "MacroFactor.xlsx")
OUT_PREVIEW = os.path.join(ROOT, "preview", "data.json")
OUT_APP = os.path.join(ROOT, "app", "www", "data", "seed.json")

EPOCH = dt.date(1899, 12, 30)


def col_index(ref):
    letters = re.match(r"([A-Z]+)", ref).group(1)
    n = 0
    for ch in letters:
        n = n * 26 + ord(ch) - 64
    return n - 1


def read_workbook(path):
    """Return {sheet name: [[cell, ...], ...]} with shared strings resolved."""
    with zipfile.ZipFile(path) as z:
        shared = []
        root = ET.fromstring(z.read("xl/sharedStrings.xml"))
        for si in root.findall(NS + "si"):
            shared.append("".join(t.text or "" for t in si.iter(NS + "t")))

        wb = ET.fromstring(z.read("xl/workbook.xml"))
        rels = ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))
        relmap = {r.get("Id"): r.get("Target") for r in rels}

        sheets = {}
        for s in wb.find(NS + "sheets"):
            name = s.get("name")
            target = relmap[s.get(RNS + "id")]
            root = ET.fromstring(z.read("xl/" + target))
            rows = []
            for row in root.iter(NS + "row"):
                cells = {}
                for c in row.findall(NS + "c"):
                    value = ""
                    v = c.find(NS + "v")
                    if v is not None:
                        value = v.text
                        if c.get("t") == "s":
                            value = shared[int(value)]
                    elif c.find(NS + "is") is not None:
                        value = "".join(
                            t.text or "" for t in c.find(NS + "is").iter(NS + "t")
                        )
                    cells[col_index(c.get("r"))] = value
                if cells:
                    width = max(cells) + 1
                    rows.append([cells.get(i, "") for i in range(width)])
            sheets[name] = rows
        return sheets


def rows_as_dicts(rows):
    if not rows:
        return []
    header = rows[0]
    out = []
    for r in rows[1:]:
        out.append({header[i]: (r[i] if i < len(r) else "") for i in range(len(header))})
    return out


def num(value):
    if value is None:
        return None
    value = str(value).strip()
    if value == "":
        return None
    try:
        return float(value)
    except ValueError:
        return None


def day(serial):
    v = num(serial)
    if v is None:
        return None
    return EPOCH + dt.timedelta(days=v)


def iso(d):
    return d.isoformat()


def parse_us_date(text):
    m = re.match(r"(\d+)/(\d+)/(\d+)", str(text).strip())
    if not m:
        return None
    month, day_, year = (int(x) for x in m.groups())
    return dt.date(year, month, day_)


def build(sheets):
    data = {}

    # ---- daily macro log -------------------------------------------------
    daily = []
    for r in rows_as_dicts(sheets.get("Calories & Macros", [])):
        d = day(r.get("Date"))
        if d is None:
            continue
        daily.append(
            {
                "date": iso(d),
                "kcal": num(r.get("Calories (kcal)")),
                "fat": num(r.get("Fat (g)")),
                "carbs": num(r.get("Carbs (g)")),
                "protein": num(r.get("Protein (g)")),
            }
        )
    daily.sort(key=lambda x: x["date"])
    data["daily"] = daily

    # ---- scale weigh-ins and the smoothed trend --------------------------
    weigh = []
    for r in rows_as_dicts(sheets.get("Scale Weight", [])):
        d = day(r.get("Date"))
        w = num(r.get("Weight (kg)"))
        if d is None or w is None:
            continue
        weigh.append({"date": iso(d), "kg": w, "fatPct": num(r.get("Fat Percent"))})
    weigh.sort(key=lambda x: x["date"])
    data["weighIns"] = weigh

    trend = []
    for r in rows_as_dicts(sheets.get("Weight Trend", [])):
        d = day(r.get("Date"))
        v = num(r.get("Trend Weight (kg)"))
        if d is None or v is None:
            continue
        trend.append({"date": iso(d), "kg": v})
    trend.sort(key=lambda x: x["date"])
    data["trend"] = trend

    # ---- steps -----------------------------------------------------------
    steps = []
    for r in rows_as_dicts(sheets.get("Steps", [])):
        d = day(r.get("Date"))
        v = num(r.get("Steps"))
        if d is None or v is None:
            continue
        steps.append({"date": iso(d), "steps": int(v)})
    steps.sort(key=lambda x: x["date"])
    data["steps"] = steps

    # ---- program settings: a new target every time the plan was updated --
    programs = []
    for r in rows_as_dicts(sheets.get("Nutrition Program Settings", [])):
        d = parse_us_date(r.get("Program Update Date"))
        if d is None:
            continue
        programs.append(
            {
                "from": iso(d),
                "weekday": (r.get("Program Weekday") or "").strip(),
                "kcal": num(r.get("Calories (kcal)")),
                "fat": num(r.get("Fat (g)")),
                "protein": num(r.get("Protein (g)")),
                "carbs": num(r.get("Carbs (g)")),
                "expenditure": num(r.get("Expenditure (kcal)")),
                "weightKg": num(r.get("Weight (kg)")),
            }
        )
    # one entry per update date: MacroFactor repeats the same row per weekday
    by_date = {}
    for p in programs:
        by_date.setdefault(p["from"], p)
    data["programs"] = [by_date[k] for k in sorted(by_date)]
    data["programDays"] = programs

    # ---- recipes / foods ------------------------------------------------
    recipes = []
    for r in rows_as_dicts(sheets.get("Recipes", [])):
        name = (r.get("Recipe Name") or "").strip()
        if not name:
            continue
        recipes.append(
            {
                "name": name,
                "servings": num(r.get("Serving Qty")),
                "totalWeightG": num(r.get("Total Weight (g)")),
                "ingredients": (r.get("Ingredients") or "").strip(),
                "kcal": num(r.get("Calories (kcal)")),
                "protein": num(r.get("Protein (g)")),
                "fat": num(r.get("Fat (g)")),
                "carbs": num(r.get("Carbs (g)")),
                "fiber": num(r.get("Fiber (g)")),
                "sugars": num(r.get("Sugars (g)")),
                "satFat": num(r.get("Saturated Fat (g)")),
                "sodium": num(r.get("Sodium (mg)")),
                "potassium": num(r.get("Potassium (mg)")),
                "calcium": num(r.get("Calcium (mg)")),
                "iron": num(r.get("Iron (mg)")),
                "magnesium": num(r.get("Magnesium (mg)")),
                "zinc": num(r.get("Zinc (mg)")),
                "vitA": num(r.get("Vitamin A (mcg)")),
                "vitC": num(r.get("Vitamin C (mg)")),
                "vitD": num(r.get("Vitamin D (mcg)")),
                "vitE": num(r.get("Vitamin E (mg)")),
                "vitK": num(r.get("Vitamin K (mcg)")),
                "b12": num(r.get("B12, Cobalamin (mcg)")),
                "folate": num(r.get("Folate (mcg)")),
                "omega3": num(r.get("Omega-3 (g)")),
                "cholesterol": num(r.get("Cholesterol (mg)")),
            }
        )
    data["recipes"] = recipes

    favorites = []
    for r in rows_as_dicts(sheets.get("Favorites", [])):
        name = (r.get("Food Name") or "").strip()
        if not name:
            continue
        favorites.append(
            {
                "name": name,
                "servingSize": (r.get("Serving Size") or "").strip(),
                "servingQty": num(r.get("Serving Qty")),
                "servingWeightG": num(r.get("Serving Weight (g)")),
                "kcal": num(r.get("Calories (kcal)")),
                "protein": num(r.get("Protein (g)")),
                "fat": num(r.get("Fat (g)")),
                "carbs": num(r.get("Carbs (g)")),
                "fiber": num(r.get("Fiber (g)")),
                "sodium": num(r.get("Sodium (mg)")),
                "vitC": num(r.get("Vitamin C (mg)")),
                "potassium": num(r.get("Potassium (mg)")),
                "calcium": num(r.get("Calcium (mg)")),
                "iron": num(r.get("Iron (mg)")),
            }
        )
    data["favorites"] = favorites

    return data


def main():
    if not os.path.exists(XLSX):
        sys.exit("workbook not found: " + XLSX)
    data = build(read_workbook(XLSX))
    payload = json.dumps(data, separators=(",", ":"), sort_keys=False)
    summary = {
        "daily": len(data["daily"]),
        "weighIns": len(data["weighIns"]),
        "trend": len(data["trend"]),
        "steps": len(data["steps"]),
        "programs": len(data["programs"]),
        "recipes": len(data["recipes"]),
        "favorites": len(data["favorites"]),
        "bytes": len(payload),
    }
    for path in (OUT_PREVIEW, OUT_APP):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w") as f:
            f.write(payload)
    print(json.dumps(summary, indent=1))
    print("wrote", OUT_PREVIEW)
    print("wrote", OUT_APP)


if __name__ == "__main__":
    main()
