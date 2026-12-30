#!/usr/bin/env python3
"""Generate the synthetic sample history the demo runs on.

  python3 tools/make_sample_data.py

Writes `app/www/data/seed.json` and `preview/data.json`. Every number here is
invented: a plausible six months of eating, weighing and stepping, ending on the
day this is run, so a fresh clone has a full app to look at and no real person's
history in it. The shapes match what `Store.seed` expects and what
`tools/export_data.py` produces from a MacroFactor workbook.
"""

import json
import os
import random
from datetime import date, timedelta

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_PREVIEW = os.path.join(ROOT, "preview", "data.json")
OUT_APP = os.path.join(ROOT, "app", "www", "data", "seed.json")

DAYS = 190
SEED = 20261230          # fixed, so the same run always produces the same file

# name, servings, cooked weight, kcal, protein, fat, carbs per portion
RECIPES = [
    ("Chicken and rice bowl", 3, 1180, 620, 45, 16, 68),
    ("Overnight oats", 2, 620, 380, 21, 11, 52),
    ("Salmon with potatoes", 2, 780, 560, 38, 24, 42),
    ("Lentil curry", 4, 1560, 430, 22, 12, 58),
    ("Beef tacos", 3, 900, 610, 41, 26, 48),
    ("Greek yoghurt and berries", 1, 320, 240, 19, 4, 30),
    ("Pasta bolognese", 4, 1720, 590, 33, 18, 72),
    ("Tofu stir-fry", 2, 760, 420, 26, 17, 44),
    ("Egg and avocado toast", 1, 290, 460, 22, 28, 33),
    ("Turkey wrap", 2, 560, 430, 34, 14, 40),
    ("Vegetable soup", 4, 1400, 210, 9, 6, 31),
    ("Protein shake", 1, 450, 210, 30, 3, 12),
]

# name, kind, per 100 g kcal, protein, fat, carbs. Two are recipes, so the
# Favourites view in the demo shows both kinds side by side, the way the real
# list does.
FAVOURITES = [
    ("Breakfast bowl", "recipe", 152, 9.5, 4.2, 19.0),
    ("Chicken wrap", "recipe", 186, 14.0, 6.1, 17.5),
    ("Whole milk", "favorite", 62, 3.4, 3.5, 4.7),
    ("Cooked rice", "favorite", 130, 2.7, 0.3, 28.0),
    ("Rye bread", "favorite", 230, 6.5, 2.0, 44.0),
]

PROGRAMS = [
    {"from": "2026-01-05", "kcal": 2500, "protein": 165, "fat": 80, "carbs": 280},
    {"from": "2026-09-07", "kcal": 2400, "protein": 160, "fat": 78, "carbs": 265},
]


def iso(day):
    return day.isoformat()


def main():
    rng = random.Random(SEED)
    today = date.today()
    start = today - timedelta(days=DAYS - 1)

    days = [start + timedelta(days=i) for i in range(DAYS)]

    # Targets that were live on each day, from the program rows.
    def target(day):
        live = PROGRAMS[0]
        for row in PROGRAMS:
            if row["from"] <= iso(day):
                live = row
        return live

    daily = []
    weigh_ins = []
    trend = []
    steps = []

    kg = 82.4
    missing = set()
    for i, day in enumerate(days):
        # a handful of days with nothing logged, and a couple marked not tracked
        roll = rng.random()
        if roll < 0.055:
            missing.add(iso(day))

        t = target(day)
        if iso(day) not in missing:
            drift = rng.gauss(0, 190)
            weekend = 120 if day.weekday() >= 5 else 0
            kcal = round(t["kcal"] + drift + weekend)
            # macros roughly follow the energy, with a little noise
            scale = kcal / t["kcal"]
            daily.append({
                "date": iso(day),
                "kcal": float(kcal),
                "protein": float(round(t["protein"] * scale + rng.gauss(0, 9))),
                "fat": float(round(t["fat"] * scale + rng.gauss(0, 6))),
                "carbs": float(round(t["carbs"] * scale + rng.gauss(0, 18))),
            })

        # a slow downward trend with noisy scale readings three or four times a week
        kg -= rng.gauss(0.021, 0.05)
        kg = max(72.0, min(84.0, kg))
        trend.append({"date": iso(day), "kg": round(kg + rng.gauss(0, 0.05), 2)})
        if i % 2 == 0 or rng.random() < 0.4:
            weigh_ins.append({"date": iso(day), "kg": round(kg + rng.gauss(0, 0.35), 1)})
        steps.append({"date": iso(day), "steps": int(max(1200, rng.gauss(8200, 2600)))})

    recipes = []
    for name, servings, weight, kcal, protein, fat, carbs in RECIPES:
        total = {"kcal": kcal * servings, "protein": protein * servings,
                 "fat": fat * servings, "carbs": carbs * servings}
        recipes.append({
            "name": name,
            "servings": float(servings),
            "totalWeightG": float(weight),
            "ingredients": "sample ingredients for the demo",
            "kcal": float(total["kcal"]), "protein": float(total["protein"]),
            "fat": float(total["fat"]), "carbs": float(total["carbs"]),
            "fiber": float(round(carbs * servings * 0.11, 1)),
            "sodium": float(round(kcal * servings * 1.4, 1)),
            "sugars": float(round(carbs * servings * 0.28, 1)),
            "satFat": float(round(fat * servings * 0.32, 1)),
        })

    favorites = []
    for name, kind, kcal, protein, fat, carbs in FAVOURITES:
        favorites.append({
            "name": name, "kind": kind, "servingSize": "serving", "servingQty": 1.0,
            "servingWeightG": 100.0, "kcal": float(kcal), "protein": float(protein),
            "fat": float(fat), "carbs": float(carbs),
        })

    data = {
        "daily": daily,
        "weighIns": weigh_ins,
        "trend": trend,
        "steps": steps,
        "programs": PROGRAMS,
        "programDays": [{"date": iso(d), "program": target(d)["from"]} for d in days],
        "recipes": recipes,
        "favorites": favorites,
    }

    payload = json.dumps(data, separators=(",", ":"))
    for path in (OUT_PREVIEW, OUT_APP):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w") as f:
            f.write(payload)

    print("sample data: %d days, %d weigh-ins, %d trend points, %d steps, %d recipes, %d favourites, %d bytes"
          % (len(daily), len(weigh_ins), len(trend), len(steps), len(recipes),
             len(favorites), len(payload)))
    print("  %s to %s" % (iso(start), iso(today)))
    print("wrote", OUT_PREVIEW)
    print("wrote", OUT_APP)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
