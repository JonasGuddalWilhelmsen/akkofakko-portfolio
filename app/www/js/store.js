/* Data model + all the sums. Persisted in localStorage; seeded once from
   the exported MacroFactor workbook. Grams for food, kilograms for body
   weight — no other units anywhere in the app. */
"use strict";

var Store = (function () {
  var KEY = "akkofakko.v1";

  /* Daily reference intakes used only to frame the weekly review. They are
     broad adult reference values, not personal medical targets. */
  var MICRO_REFERENCE = {
    fiber: { label: "Fibre", unit: "g", value: 30, dir: "at least" },
    sodium: { label: "Sodium", unit: "mg", value: 2300, dir: "no more than" },
    potassium: { label: "Potassium", unit: "mg", value: 3500, dir: "at least" },
    calcium: { label: "Calcium", unit: "mg", value: 1000, dir: "at least" },
    iron: { label: "Iron", unit: "mg", value: 8, dir: "at least" },
    magnesium: { label: "Magnesium", unit: "mg", value: 400, dir: "at least" },
    zinc: { label: "Zinc", unit: "mg", value: 11, dir: "at least" },
    vitC: { label: "Vitamin C", unit: "mg", value: 90, dir: "at least" },
    vitA: { label: "Vitamin A", unit: "mcg", value: 900, dir: "at least" },
    vitD: { label: "Vitamin D", unit: "mcg", value: 15, dir: "at least" },
    vitE: { label: "Vitamin E", unit: "mg", value: 15, dir: "at least" },
    vitK: { label: "Vitamin K", unit: "mcg", value: 120, dir: "at least" },
    b12: { label: "Vitamin B12", unit: "mcg", value: 2.4, dir: "at least" },
    folate: { label: "Folate", unit: "mcg", value: 400, dir: "at least" },
    omega3: { label: "Omega 3", unit: "g", value: 1.6, dir: "at least" },
    cholesterol: { label: "Cholesterol", unit: "mg", value: 300, dir: "watch" },
    satFat: { label: "Saturated fat", unit: "g", value: 25, dir: "no more than" },
    sugars: { label: "Sugars", unit: "g", value: 50, dir: "no more than" }
  };

  var MICRO_KEYS = ["fiber", "sugars", "satFat", "sodium", "potassium", "calcium",
    "iron", "magnesium", "zinc", "vitA", "vitC", "vitD", "vitE", "vitK", "b12",
    "folate", "omega3", "cholesterol"];

  var MACRO_KEYS = ["kcal", "protein", "fat", "carbs"];

  var state = null;

  function defaults() {
    return {
      version: 1,
      createdAt: new Date().toISOString(),
      settings: {
        theme: "dark",                 /* dark | light | contrast | system */
        textScale: 1,                  /* 1 | 1.15 | 1.3 */
        motion: "on",
        input: "numpad",               /* numpad | keyboard */
        goal: "maintain",              /* lose | maintain | gain */
        goalRateKgPerWeek: 0.25,
        targets: { kcal: 2700, protein: 150, fat: 75, carbs: 356 },
        targetsMode: "program",        /* program | manual */
        ai: {
          enabled: false,
          apiKey: "",
          baseUrl: "https://openrouter.ai/api/v1",
          visionModel: "google/gemini-3.1-flash-lite",
          reviewModel: "google/gemini-3.1-flash-lite",
          /* Speech defaults match the voice already used for OpenCode TTS. */
          speech: {
            enabled: true,
            auto: true,
            model: "google/gemini-3.8-flash-lite-tts",
            voice: "Leda",
            speed: 1.5
          }
        },
        supplements: "",
        /* One master supplement note, with the dates it changed, so a
           supplement that is deleted stops counting from that day on. */
        supplementsHistory: [],
        /* Read-only feed for the user's own tools. Off until switched on. */
        feed: { enabled: false, port: 8788, token: "", allowLan: true },
        /* Where bodyweight.md is written for the training app. */
        bodyweight: { fileName: "bodyweight.md", lastWrite: "", lines: 0 },
        microReference: MICRO_REFERENCE
      },
      programs: [],                    /* MacroFactor target history */
      foods: [],                       /* per-100 g foods from recipes/favourites */
      recipes: [],                     /* recipes built in the app: parts + portions */
      trend: [],                       /* {date, kg} smoothed trend */
      weighIns: [],                    /* {date, kg} */
      steps: [],                       /* {date, steps} */
      sleep: [],                       /* {date, hours} */
      days: {},                        /* date -> day record */
      reports: {}                      /* weekStart -> review */
    };
  }

  function load() {
    try {
      var raw = window.localStorage.getItem(KEY);
      state = raw ? JSON.parse(raw) : null;
    } catch (e) {
      state = null;
    }
    if (!state || !state.settings) state = defaults();
    /* tolerate older saves */
    var d = defaults();
    Object.keys(d).forEach(function (k) {
      if (state[k] === undefined || state[k] === null) state[k] = d[k];
    });
    state.settings = Object.assign({}, d.settings, state.settings || {});
    state.settings.ai = Object.assign({}, d.settings.ai, state.settings.ai || {});
    state.settings.ai.speech = Object.assign({}, d.settings.ai.speech, state.settings.ai.speech || {});
    state.settings.feed = Object.assign({}, d.settings.feed, state.settings.feed || {});
    state.settings.bodyweight = Object.assign({}, d.settings.bodyweight, state.settings.bodyweight || {});
    migrateSupplements();
    return state;
  }

  function save() {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      UI.toast("Could not save on this device: " + e.message, "warn");
      return false;
    }
  }

  function get() { return state || load(); }

  function today() { return UI.todayISO(); }

  function day(date, create) {
    var s = get();
    if (!s.days[date] && create) {
      s.days[date] = { items: [], note: "", supplements: "", weightKg: null, untracked: false, reason: "" };
    }
    return s.days[date] || null;
  }

  /* ---------------------------------------------------------------- foods */
  function foodPer100(name, src) {
    /* MF recipe rows carry totals for the whole recipe plus its cooked weight;
       normalise everything to 100 g, which is how this app logs food. */
    var total = src.totalWeightG;
    if (!total || total <= 0) return null;
    var per = { name: name, source: src.kind || "recipe", per100: {}, kcalPerG: 0 };
    var factor = 100 / total;
    MACRO_KEYS.forEach(function (k) {
      var v = src[k];
      per.per100[k] = v === null || v === undefined ? null : UI.round(v * factor, k === "kcal" ? 1 : 2);
    });
    MICRO_KEYS.forEach(function (k) {
      var v = src[k];
      per.per100[k] = v === null || v === undefined ? null : UI.round(v * factor, 3);
    });
    per.hasMicros = MICRO_KEYS.some(function (k) { return per.per100[k] !== null; });
    per.kcalPerG = (per.per100.kcal || 0) / 100;
    per.unitWeightG = total;
    per.servings = src.servings || null;
    per.ingredients = src.ingredients || "";
    return per;
  }

  function seed(data) {
    var s = get();
    s.programs = (data.programs || []).slice().sort(function (a, b) { return a.from < b.from ? -1 : 1; });
    if (s.programs.length) {
      var last = s.programs[s.programs.length - 1];
      s.settings.targets = {
        kcal: last.kcal, protein: last.protein, fat: last.fat, carbs: last.carbs
      };
    }
    s.trend = (data.trend || []).slice();
    s.weighIns = (data.weighIns || []).slice();
    s.steps = (data.steps || []).slice();

    var foods = [];
    (data.recipes || []).forEach(function (r) {
      var f = foodPer100(r.name, Object.assign({ kind: "recipe" }, r));
      if (f) foods.push(f);
      else foods.push({
        name: r.name, source: "recipe", hasMicros: false, per100: {}, kcalPerG: 0,
        servings: r.servings, ingredients: r.ingredients,
        /* no cooked weight recorded: keep the per-serving totals as a fallback */
        servingTotals: {
          kcal: r.kcal, protein: r.protein, fat: r.fat, carbs: r.carbs,
          fiber: r.fiber, sodium: r.sodium, vitC: r.vitC, potassium: r.potassium,
          calcium: r.calcium, iron: r.iron, magnesium: r.magnesium, zinc: r.zinc,
          vitA: r.vitA, vitD: r.vitD, vitE: r.vitE, vitK: r.vitK, b12: r.b12,
          folate: r.folate, omega3: r.omega3, sugars: r.sugars, satFat: r.satFat,
          cholesterol: r.cholesterol
        }
      });
    });
    (data.favorites || []).forEach(function (f) {
      var w = f.servingWeightG;
      if (!w) return;
      var fav = foodPer100(f.name, Object.assign({ kind: "favorite", totalWeightG: w }, f));
      /* these were the favourites in the export, so they arrive marked */
      if (fav) { fav.favourite = true; foods.push(fav); }
    });
    foods.sort(function (a, b) { return a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1; });
    s.foods = foods;

    /* Imported day totals: MacroFactor exports day sums, not the individual
       foods, so each old day becomes one labelled entry instead of inventing
       food lines that never happened. */
    (data.daily || []).forEach(function (d) {
      var rec = day(d.date, true);
      if (rec.items.length) return;
      rec.items.push({
        id: "import-" + d.date,
        name: "Imported day total",
        grams: null,
        kcal: d.kcal, protein: d.protein, fat: d.fat, carbs: d.carbs,
        micros: {},
        imported: true
      });
    });

    /* A day with a MacroFactor total counts as tracked; the days that are
       missing from the export are left untouched, so they read as
       "not tracked" rather than as a fast. */
    save();
    return s;
  }

  /* -------------------------------------------------------------- targets */
  function programAt(date) {
    var s = get();
    var found = null;
    for (var i = 0; i < s.programs.length; i++) {
      if (s.programs[i].from <= date) found = s.programs[i];
    }
    return found;
  }

  function targetsFor(date) {
    var s = get();
    if (s.settings.targetsMode === "manual") return s.settings.targets;
    var p = programAt(date);
    if (!p) return s.settings.targets;
    return { kcal: p.kcal, protein: p.protein, fat: p.fat, carbs: p.carbs, from: p.from, expenditure: p.expenditure };
  }

  /* ----------------------------------------------------------------- days */
  function sumItems(items) {
    var out = { kcal: 0, protein: 0, fat: 0, carbs: 0, grams: 0, micros: {}, unknownMicros: 0 };
    MICRO_KEYS.forEach(function (k) { out.micros[k] = 0; });
    items.forEach(function (it) {
      out.kcal += it.kcal || 0;
      out.protein += it.protein || 0;
      out.fat += it.fat || 0;
      out.carbs += it.carbs || 0;
      if (it.grams) out.grams += it.grams;
      var any = false;
      MICRO_KEYS.forEach(function (k) {
        var v = it.micros ? it.micros[k] : null;
        if (v === null || v === undefined) return;
        out.micros[k] += v;
        any = true;
      });
      if (!any) out.unknownMicros++;
    });
    return out;
  }

  function daySummary(date) {
    var rec = day(date, false);
    var items = rec ? rec.items : [];
    var totals = sumItems(items);
    var t = targetsFor(date);
    return {
      date: date,
      tracked: items.length > 0,
      markedUntracked: !!(rec && rec.untracked),
      reason: rec ? rec.reason : "",
      note: rec ? rec.note : "",
      supplements: rec ? rec.supplements : "",
      weightKg: rec ? rec.weightKg : null,
      itemCount: items.length,
      totals: totals,
      target: t,
      remaining: {
        kcal: (t.kcal || 0) - totals.kcal,
        protein: (t.protein || 0) - totals.protein,
        fat: (t.fat || 0) - totals.fat,
        carbs: (t.carbs || 0) - totals.carbs
      }
    };
  }

  function nowTime() {
    var d = new Date();
    return ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2);
  }

  /* the day's entries in clock order, which is what a timeline needs */
  function dayItems(date) {
    var rec = day(date, false);
    if (!rec) return [];
    return rec.items.slice().sort(function (a, b) {
      return (a.time || "23:59") < (b.time || "23:59") ? -1 : 1;
    });
  }

  /* foods logged before, newest first, for the top of the search screen */
  function recentFoods(limit) {
    var s = get();
    var seen = {}, out = [];
    var dates = Object.keys(s.days).sort().reverse();
    for (var i = 0; i < dates.length && out.length < (limit || 8); i++) {
      var items = dayItems(dates[i]);
      for (var j = items.length - 1; j >= 0; j--) {
        var it = items[j];
        var name = it.foodName || it.name;
        if (!name || it.imported || seen[name]) continue;
        seen[name] = true;
        out.push({ name: name, grams: it.grams, time: it.time, date: dates[i] });
        if (out.length >= (limit || 8)) break;
      }
    }
    return out;
  }

  function addItem(date, item) {
    var rec = day(date, true);
    item.id = item.id || "i" + Date.now() + Math.random().toString(36).slice(2, 6);
    if (item.time === undefined) item.time = nowTime();
    if (item.foodName === undefined) item.foodName = item.name;
    rec.items.push(item);
    rec.untracked = false;
    save();
    return item;
  }

  function updateItem(date, id, patch) {
    var rec = day(date, true);
    rec.items = rec.items.map(function (it) {
      if (it.id !== id) return it;
      var next = Object.assign({}, it, patch);
      return next;
    });
    save();
  }

  function removeItem(date, id) {
    var rec = day(date, false);
    if (!rec) return;
    rec.items = rec.items.filter(function (it) { return it.id !== id; });
    save();
  }

  function setDayFields(date, fields) {
    var rec = day(date, true);
    Object.assign(rec, fields);
    save();
  }

  function macroFromFood(food, grams) {
    var g = Number(grams) || 0;
    var per = food.per100 || {};
    var item = {
      name: food.name,
      foodName: food.name,
      grams: g,
      micros: {},
      source: food.source || "recipe"
    };
    MACRO_KEYS.forEach(function (k) {
      var per100 = per[k];
      item[k] = per100 === null || per100 === undefined ? null : UI.round(per100 * g / 100, k === "kcal" ? 1 : 2);
    });
    if (item.kcal === null && food.kcalPerG) item.kcal = UI.round(food.kcalPerG * g, 1);
    MICRO_KEYS.forEach(function (k) {
      var per100 = per[k];
      item.micros[k] = per100 === null || per100 === undefined ? null : UI.round(per100 * g / 100, 3);
    });
    /* foods with no recorded cooked weight fall back to whole-recipe totals */
    if (food.servingTotals) {
      var tot = food.servingTotals;
      MACRO_KEYS.forEach(function (k) {
        if (item[k] === null || item[k] === undefined) item[k] = tot[k] === null ? null : UI.round(tot[k], 1);
      });
      item.perRecipe = true;
    }
    return item;
  }

  /* ------------------------------------------------------------- weight -- */
  function latestWeight() {
    var s = get();
    var weigh = s.weighIns.length ? s.weighIns[s.weighIns.length - 1] : null;
    var trend = s.trend.length ? s.trend[s.trend.length - 1] : null;
    return { weigh: weigh, trend: trend };
  }

  function trendOn(date) {
    var s = get();
    var best = null;
    for (var i = 0; i < s.trend.length; i++) {
      if (s.trend[i].date <= date) best = s.trend[i].kg;
      else break;
    }
    return best;
  }

  function weightStats(days) {
    var span = days || 31;
    var s = get();
    var end = s.trend.length ? s.trend[s.trend.length - 1] : null;
    if (!end) return null;
    var startKg = trendOn(UI.addDays(end.date, -span));
    var weekKg = trendOn(UI.addDays(end.date, -7));
    var monthKg = trendOn(UI.addDays(end.date, -28));
    var weigh = null;
    for (var i = s.weighIns.length - 1; i >= 0; i--) {
      if (s.weighIns[i].date <= UI.addDays(end.date, 7)) { weigh = s.weighIns[i]; break; }
    }
    return {
      date: end.date,
      trendKg: end.kg,
      weigh: weigh,
      weekChangeKg: startKg === null || weekKg === null ? null : UI.round(end.kg - weekKg, 2),
      monthChangeKg: monthKg === null ? null : UI.round(end.kg - monthKg, 2),
      spanChangeKg: startKg === null ? null : UI.round(end.kg - startKg, 2),
      spanDays: span
    };
  }

  /* Energy expenditure from the data: intake minus the energy the weight
     change accounts for (about 7700 kcal per kg). */
  function expenditureEstimate(days) {
    var n = days || 21;
    var s = get();
    var end = UI.todayISO();
    var start = UI.addDays(end, -(n - 1));
    var intakes = [];
    Object.keys(s.days).forEach(function (d) {
      if (d < start || d > end) return;
      var sum = sumItems(s.days[d].items);
      if (sum.kcal > 0) intakes.push(sum.kcal);
    });
    if (intakes.length < 7) return null;
    var avgIntake = intakes.reduce(function (a, b) { return a + b; }, 0) / intakes.length;
    var kgNow = trendOn(end), kgThen = trendOn(start);
    if (kgNow === null || kgThen === null) return null;
    var kcalFromWeight = (kgNow - kgThen) * 7700;
    var perDay = kcalFromWeight / n;
    return {
      days: intakes.length,
      windowDays: n,
      avgIntake: UI.round(avgIntake, 0),
      weightDeltaKg: UI.round(kgNow - kgThen, 2),
      kcal: UI.round(avgIntake - perDay, 0)
    };
  }

  /* ---------------------------------------------------------------- week - */
  function weekDays(startISO) {
    var out = [];
    for (var i = 0; i < 7; i++) out.push(UI.addDays(startISO, i));
    return out;
  }

  function weekSummary(startISO) {
    var s = get();
    var days = weekDays(startISO);
    var summaries = days.map(daySummary);
    var tracked = summaries.filter(function (d) { return d.tracked && !d.markedUntracked; });
    var noted = summaries.filter(function (d) { return d.markedUntracked; });
    var sums = { kcal: 0, protein: 0, fat: 0, carbs: 0 };
    var micros = {};
    MICRO_KEYS.forEach(function (k) { micros[k] = { total: 0, known: 0 }; });
    var targets = { kcal: 0, protein: 0, fat: 0, carbs: 0 };
    var microCoverage = { entries: 0, entriesWithMicros: 0 };
    tracked.forEach(function (d) {
      MACRO_KEYS.forEach(function (k) { sums[k] += d.totals[k] || 0; });
      targets.kcal += d.target.kcal || 0;
      targets.protein += d.target.protein || 0;
      targets.fat += d.target.fat || 0;
      targets.carbs += d.target.carbs || 0;
      microCoverage.entries += d.itemCount;
      microCoverage.entriesWithMicros += d.itemCount - d.totals.unknownMicros;
      MICRO_KEYS.forEach(function (k) {
        var v = d.totals.micros[k];
        if (v !== null && v !== undefined && v > 0) {
          micros[k].total += v;
          micros[k].known++;
        }
      });
    });
    var n = tracked.length || 1;
    var weights = dayNamesWeights(days);
    return {
      start: startISO,
      end: UI.addDays(startISO, 6),
      days: summaries,
      trackedDays: tracked.length,
      untrackedDays: 7 - tracked.length - noted.length,
      markedUntrackedDays: noted.length,
      avg: {
        kcal: sums.kcal / n, protein: sums.protein / n, fat: sums.fat / n, carbs: sums.carbs / n,
        targetKcal: targets.kcal / n, targetProtein: targets.protein / n,
        targetFat: targets.fat / n, targetCarbs: targets.carbs / n
      },
      totals: sums,
      targetTotals: targets,
      micros: micros,
      microCoverage: microCoverage,
      weight: weights,
  
      expenditure: expenditureEstimate(30),
      cheapest: null
    };
  }

  function dayNamesWeights(days) {
    var s = get();
    var first = null, last = null;
    days.forEach(function (d) {
      var t = trendOn(d);
      if (t === null) return;
      if (first === null) first = { date: d, kg: t };
      last = { date: d, kg: t };
    });
    if (!first || !last) return null;
    return {
      first: first, last: last,
      changeKg: UI.round(last.kg - first.kg, 2)
    };
  }

  /* --------------------------------------------------------- supplements */
  /* One master note for every day. Each save is stamped with its date, so for
     any past day the app can say exactly what was in the note back then, and
     a supplement that is deleted simply stops counting from that day on. */
  function supplementLines(text) {
    return String(text || "")
      .split(/[\n,;]+/)
      .map(function (s) { return s.replace(/\s+/g, " ").trim(); })
      .filter(function (s) { return s.length > 0; });
  }

  function supplementsOn(date) {
    var s = get();
    var hist = (s.settings.supplementsHistory || []).slice().sort(function (a, b) {
      return a.from < b.from ? -1 : a.from > b.from ? 1 : 0;
    });
    var found = "";
    for (var i = 0; i < hist.length; i++) {
      if (hist[i].from <= date) found = hist[i].text || "";
      else break;
    }
    /* before the first note was written, fall back to today's note so an
       existing install does not suddenly claim to have taken nothing */
    if (!hist.length) return s.settings.supplements || "";
    return found;
  }

  function supplementHistory() {
    var s = get();
    return (s.settings.supplementsHistory || []).slice().sort(function (a, b) {
      return a.from < b.from ? 1 : -1;
    });
  }

  /* What changed between two versions of the note, as whole lines. */
  function supplementDiff(before, after) {
    var beforeLines = supplementLines(before);
    var afterLines = supplementLines(after);
    var lowerBefore = beforeLines.map(function (x) { return x.toLowerCase(); });
    var lowerAfter = afterLines.map(function (x) { return x.toLowerCase(); });
    return {
      added: afterLines.filter(function (line, i) { return lowerBefore.indexOf(lowerAfter[i]) === -1; }),
      removed: beforeLines.filter(function (line, i) { return lowerAfter.indexOf(lowerBefore[i]) === -1; })
    };
  }

  function saveSupplements(text, date) {
    date = date || UI.todayISO();
    var s = get();
    var before = supplementsOn(date);
    var changed = supplementLines(before).join("\n") !== supplementLines(text).join("\n");
    s.settings.supplements = text;
    if (!changed) {
      save();
      return { changed: false, added: [], removed: [] };
    }
    var diff = supplementDiff(before, text);
    s.settings.supplementsHistory = (s.settings.supplementsHistory || [])
      .filter(function (e) { return e.from !== date; });
    s.settings.supplementsHistory.push({
      from: date, text: text, at: new Date().toISOString(),
      added: diff.added, removed: diff.removed
    });
    s.settings.supplementsHistory.sort(function (a, b) { return a.from < b.from ? -1 : 1; });
    save();
    return { changed: true, added: diff.added, removed: diff.removed };
  }

  /* One-off tidy-up for a save that only had the plain note field. */
  function migrateSupplements() {
    var s = get();
    if ((s.settings.supplementsHistory || []).length) return;
    var text = s.settings.supplements || "";
    if (!text.trim()) return;
    var earliest = null;
    Object.keys(s.days).forEach(function (d) {
      if ((s.days[d].supplements || "").trim() && (earliest === null || d < earliest)) earliest = d;
    });
    s.settings.supplementsHistory = [{
      from: earliest || UI.todayISO(), text: text,
      at: new Date().toISOString(), added: supplementLines(text), removed: []
    }];
    save();
  }

  /* -------------------------------------------------- bodyweight file -- */
  /* Every weigh-in, one line, newest last, so a training app can read it:
       2026-12-28 bodyweight: 68.2kg */
  function bodyweightMarkdown() {
    var s = get();
    var seen = {};
    var rows = [];
    s.weighIns.forEach(function (w) {
      if (!w || !w.date || w.kg === null || w.kg === undefined) return;
      seen[w.date] = w.kg;
    });
    Object.keys(s.days).forEach(function (date) {
      var kg = s.days[date].weightKg;
      if (kg !== null && kg !== undefined) seen[date] = kg;
    });
    Object.keys(seen).sort().forEach(function (date) {
      rows.push(date + " bodyweight: " + Number(seen[date]).toFixed(1) + "kg");
    });
    return rows.join("\n") + (rows.length ? "\n" : "");
  }

  /* ------------------------------------------------------------- recipes */
  /* A recipe is what you cooked once: the ingredients you weighed, and how
     many portions it made. Logging it logs one portion. */
  function addRecipe(recipe) {
    var s = get();
    recipe.id = recipe.id || "r" + Date.now() + Math.random().toString(36).slice(2, 6);
    recipe.at = new Date().toISOString();
    s.recipes = (s.recipes || []).filter(function (r) { return r.id !== recipe.id; });
    s.recipes.unshift(recipe);
    save();
    return recipe;
  }

  /* --------------------------------------------------------- favourites -- */
  /* A favourite is just a mark on the food or the recipe itself, so it travels
     with the object and needs no second list to keep in step. */
  function toggleFavourite(item) {
    if (!item) return false;
    if (item.favourite) delete item.favourite;
    else item.favourite = true;
    save();
    return !!item.favourite;
  }

  function isFavourite(item) { return !!(item && item.favourite); }

  function favourites() {
    var s = get();
    return {
      foods: s.foods.filter(function (f) { return !!f.favourite; }),
      recipes: (s.recipes || []).filter(function (r) { return !!r.favourite; })
    };
  }

  function removeRecipe(id) {
    var s = get();
    s.recipes = (s.recipes || []).filter(function (r) { return r.id !== id; });
    save();
  }

  function recipeTotals(recipe) {
    var out = { grams: 0, kcal: 0, protein: 0, fat: 0, carbs: 0 };
    (recipe.parts || []).forEach(function (part) {
      out.grams += part.grams || 0;
      out.kcal += part.kcal || 0;
      out.protein += part.protein || 0;
      out.fat += part.fat || 0;
      out.carbs += part.carbs || 0;
    });
    return out;
  }

  function recipePortion(recipe) {
    var total = recipeTotals(recipe);
    var n = recipe.servings || 1;
    return { grams: total.grams / n, kcal: total.kcal / n, protein: total.protein / n,
      fat: total.fat / n, carbs: total.carbs / n };
  }

  /* The macros for one weighed ingredient, kept on the part so a recipe does
     not have to be recalculated from per-100 g values every time. */
  function partFromFood(food, grams) {
    var item = macroFromFood(food, grams);
    return { name: item.name, grams: grams, per100: food.per100 || {},
      kcal: item.kcal || 0, protein: item.protein || 0, fat: item.fat || 0, carbs: item.carbs || 0 };
  }

  function logRecipe(date, recipe, portions) {
    var n = portions && portions > 0 ? portions : 1;
    var one = recipePortion(recipe);
    var item = macroItemFrom(recipe, one, n);
    return addItem(date, item);
  }

  function macroItemFrom(recipe, one, n) {
    return {
      name: recipe.name + (n !== 1 ? " · " + n + " portions" : " · 1 portion"),
      foodName: recipe.name,
      grams: UI.round(one.grams * n, 0),
      kcal: UI.round(one.kcal * n, 1),
      protein: UI.round(one.protein * n, 2),
      fat: UI.round(one.fat * n, 2),
      carbs: UI.round(one.carbs * n, 2),
      micros: {},
      recipe: true,
      portions: n
    };
  }

  /* --------------------------------------------------------------- review */
  function proteinPerKg(startISO) {
    var w = trendOn(startISO);
    var week = weekSummary(startISO);
    if (!w || !week.trackedDays) return null;
    return UI.round(week.avg.protein / w, 1);
  }

  return {
    KEY: KEY,
    MICRO_KEYS: MICRO_KEYS,
    MACRO_KEYS: MACRO_KEYS,
    MICRO_REFERENCE: MICRO_REFERENCE,
    load: load, get: get, save: save, defaults: defaults, seed: seed,
    day: day, daySummary: daySummary, addItem: addItem, updateItem: updateItem,
    dayItems: dayItems, recentFoods: recentFoods, nowTime: nowTime,
    bodyweightMarkdown: bodyweightMarkdown,
    addRecipe: addRecipe, removeRecipe: removeRecipe, recipeTotals: recipeTotals,
    toggleFavourite: toggleFavourite, isFavourite: isFavourite, favourites: favourites,
    recipePortion: recipePortion, partFromFood: partFromFood, logRecipe: logRecipe,
    removeItem: removeItem, setDayFields: setDayFields,
    foodPer100: foodPer100, macroFromFood: macroFromFood,
    targetsFor: targetsFor, programAt: programAt, sumItems: sumItems,
    supplementsOn: supplementsOn, supplementHistory: supplementHistory,
    saveSupplements: saveSupplements, supplementLines: supplementLines,
    supplementDiff: supplementDiff, migrateSupplements: migrateSupplements,
    latestWeight: latestWeight, trendOn: trendOn, weightStats: weightStats,
    expenditureEstimate: expenditureEstimate,
    weekSummary: weekSummary, weekDays: weekDays, proteinPerKg: proteinPerKg,
    today: today
  };
})();
