/* OpenRouter calls: food photos, nutrition labels, and the weekly review.
   Nothing leaves the phone until a request is made, and the API key lives in
   this app's own storage. The weekly review also has a local mode that needs
   no network at all. */
"use strict";

var AI = (function () {

  function settings() { return Store.get().settings.ai; }

  function ready() {
    var a = settings();
    return !!(a.enabled && a.apiKey);
  }

  function chat(opts) {
    var a = settings();
    if (!a.apiKey) return Promise.reject(new Error("No OpenRouter API key saved yet."));
    var body = {
      model: opts.model || a.visionModel,
      messages: opts.messages,
      temperature: opts.temperature === undefined ? 0.2 : opts.temperature,
      max_tokens: opts.maxTokens || 1200
    };
    if (opts.json) body.response_format = { type: "json_object" };
    return fetch(a.baseUrl.replace(/\/$/, "") + "/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + a.apiKey,
        "HTTP-Referer": "https://localhost/akkofakko",
        "X-Title": "Akko Fakko"
      },
      body: JSON.stringify(body)
    }).then(function (res) {
      if (!res.ok) {
        return res.text().then(function (t) {
          throw new Error("OpenRouter said " + res.status + ": " + t.slice(0, 300));
        });
      }
      return res.json();
    }).then(function (json) {
      var choice = json.choices && json.choices[0];
      if (!choice) throw new Error("The model returned no answer.");
      var content = choice.message && choice.message.content;
      if (Array.isArray(content)) {
        content = content.map(function (c) { return c.text || ""; }).join("");
      }
      return { text: content || "", raw: json };
    });
  }

  function parseJSON(text) {
    var t = String(text || "").trim();
    t = t.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
    var start = t.indexOf("{");
    var end = t.lastIndexOf("}");
    if (start !== -1 && end > start) t = t.slice(start, end + 1);
    return JSON.parse(t);
  }

  /* ------------------------------------------------------------ photos -- */
  var FOOD_PROMPT = [
    "You estimate the nutrition of a meal from one photo.",
    "If a kitchen scale is in the photo and its display can be read, that number is the",
    "weight: read the digits and use them. The scale is the truth about weight and your",
    "estimate is not, so never guess a weight that is printed in the picture.",
    "The reading is the total weight of everything on the scale: with one food that",
    "number is its weight, and with several you divide the total between them so the",
    "parts add up to it.",
    "If the display is in ounces or pounds, convert to grams (1 oz = 28.35 g).",
    "List each distinct food you can see. Estimate the cooked weight of each in grams",
    "only when no scale reading is visible.",
    "Give energy and macronutrients per 100 grams of that food as eaten.",
    "Return JSON only, no commentary, in this shape:",
    '{"scale_grams":number|null,"items":[{"name":"string","grams":number,',
    '"kcal_per_100g":number,"protein_per_100g":number,"fat_per_100g":number,',
    '"carbs_per_100g":number,"fiber_per_100g":number,"confidence":"low|medium|high",',
    '"note":"string"}]}',
    "scale_grams is the number on the display, or null when there is no readable scale.",
    "Put the scale reading in grams in scale_grams and in the grams of each item, and say",
    "in the note that the weight came from the scale.",
    "If a portion is hard to judge, still give your best estimate and set confidence to low.",
    "Never describe the plate, crockery or background. Food only."
  ].join(" ");

  function analyseFoodPhoto(dataUrl) {
    return chat({
      model: settings().visionModel,
      json: true,
      temperature: 0.1,
      messages: [
        { role: "system", content: FOOD_PROMPT },
        {
          role: "user", content: [
            { type: "text", text: "Identify the foods and estimate the macros." },
            { type: "image_url", image_url: { url: dataUrl } }
          ]
        }
      ]
    }).then(function (out) {
      var data = parseJSON(out.text);
      var items = (data.items || data.foods || []).map(function (it) {
        return {
          name: String(it.name || "Food").trim(),
          grams: Number(it.grams) || 0,
          per100: {
            kcal: num(it.kcal_per_100g), protein: num(it.protein_per_100g),
            fat: num(it.fat_per_100g), carbs: num(it.carbs_per_100g),
            fiber: num(it.fiber_per_100g)
          },
          confidence: String(it.confidence || "low"),
          note: String(it.note || ""),
          fromScale: false
        };
      });
      if (!items.length) throw new Error("No food was recognised in that photo.");
      /* A reading on a scale beats an estimate, so the weights are made to add
         up to it here rather than trusted to the model's arithmetic: one food
         gets the number itself, several share it in the proportions the model
         proposed, and nothing to share it by splits it evenly. */
      var scale = num(data.scale_grams);
      if (scale !== null && scale > 0) {
        var sum = 0;
        items.forEach(function (it) { sum += it.grams > 0 ? it.grams : 0; });
        items.forEach(function (it) {
          it.grams = UI.round(sum > 0 ? scale * (it.grams / sum)
            : scale / items.length, 1);
          it.fromScale = true;
        });
      }
      return items;
    });
  }

  var LABEL_PROMPT = [
    "Read the nutrition label in this photo.",
    "Copy the printed numbers exactly. Do not convert between bases.",
    "Return JSON only:",
    '{"product_name":"string","basis":"per_100g or per_serving","serving_grams":number|null,',
    '"kcal":number|null,"protein_g":number|null,"fat_g":number|null,"carbs_g":number|null,',
    '"fiber_g":number|null,"sugars_g":number|null,"sat_fat_g":number|null,',
    '"sodium_mg":number|null,"potassium_mg":number|null,"calcium_mg":number|null,',
    '"iron_mg":number|null,"magnesium_mg":number|null,"zinc_mg":number|null,',
    '"vitamin_a_mcg":number|null,"vitamin_c_mg":number|null,"vitamin_d_mcg":number|null,',
    '"vitamin_e_mg":number|null,"vitamin_k_mcg":number|null,"vitamin_b12_mcg":number|null,',
    '"folate_mcg":number|null,"omega3_g":number|null,"cholesterol_mg":number|null}',
    "Use null for anything the label does not show. Grams and milligrams only."
  ].join(" ");

  function readLabel(dataUrl) {
    return chat({
      model: settings().visionModel,
      json: true,
      temperature: 0,
      messages: [
        { role: "system", content: LABEL_PROMPT },
        {
          role: "user", content: [
            { type: "text", text: "Read this label." },
            { type: "image_url", image_url: { url: dataUrl } }
          ]
        }
      ]
    }).then(function (out) {
      var d = parseJSON(out.text);
      var factor = 1;
      if (d.basis === "per_serving" && d.serving_grams) factor = 100 / Number(d.serving_grams);
      /* everything is stored per 100 g so it can be logged in grams later */
      var per100 = {};
      function put(key, value, divisor) {
        var v = num(value);
        per100[key] = v === null ? null : UI.round(v * factor, 3);
      }
      put("kcal", d.kcal); put("protein", d.protein_g); put("fat", d.fat_g);
      put("carbs", d.carbs_g); put("fiber", d.fiber_g); put("sugars", d.sugars_g);
      put("satFat", d.sat_fat_g); put("sodium", d.sodium_mg); put("potassium", d.potassium_mg);
      put("calcium", d.calcium_mg); put("iron", d.iron_mg); put("magnesium", d.magnesium_mg);
      put("zinc", d.zinc_mg); put("vitA", d.vitamin_a_mcg); put("vitC", d.vitamin_c_mg);
      put("vitD", d.vitamin_d_mcg); put("vitE", d.vitamin_e_mg); put("vitK", d.vitamin_k_mcg);
      put("b12", d.vitamin_b12_mcg); put("folate", d.folate_mcg); put("omega3", d.omega3_g);
      put("cholesterol", d.cholesterol_mg);
      return {
        name: String(d.product_name || "Scanned label").trim(),
        basis: d.basis || "per_100g",
        servingGrams: num(d.serving_grams),
        per100: per100,
        raw: d
      };
    });
  }

  /* "what is in 100 g of this?" — for foods that are not in the local list */
  var LOOKUP_SYSTEM = [
    "You are a nutrition reference.",
    "Given a food name, return its energy and macronutrients per 100 grams as eaten.",
    "Return JSON only, no commentary:",
    '{"name":"string","kcal_per_100g":number,"protein_per_100g":number,"fat_per_100g":number,',
    '"carbs_per_100g":number,"fiber_per_100g":number,"confidence":"low|medium|high","note":"string"}',
    "If the name is ambiguous, choose the most common meaning and say which in note.",
    "If the name includes an amount, ignore the amount and answer per 100 grams.",
    "Never invent a brand-specific product you do not know; say so in note and set confidence low."
  ].join(" ");

  function lookUpFood(name) {
    return chat({
      model: settings().reviewModel,
      json: true,
      temperature: 0,
      maxTokens: 300,
      messages: [
        { role: "system", content: LOOKUP_SYSTEM },
        { role: "user", content: "Food: " + String(name).slice(0, 120) }
      ]
    }).then(function (out) {
      var d = parseJSON(out.text);
      var per100 = {
        kcal: num(d.kcal_per_100g), protein: num(d.protein_per_100g),
        fat: num(d.fat_per_100g), carbs: num(d.carbs_per_100g), fiber: num(d.fiber_per_100g)
      };
      if (per100.kcal === null) throw new Error("no numbers came back for that food");
      return {
        name: String(d.name || name).trim(),
        per100: per100,
        confidence: String(d.confidence || "low"),
        note: String(d.note || "")
      };
    });
  }

  function num(v) {
    if (v === null || v === undefined || v === "") return null;
    var n = Number(String(v).replace(",", "."));
    return isNaN(n) ? null : n;
  }

  /* ---------------------------------------------------------- review ---- */
  function reviewPayload(week) {
    var s = Store.get();
    var days = week.days.map(function (d) {
      if (d.markedUntracked) {
        return { date: d.date, state: "not tracked (" + (d.reason || "unforeseen circumstances") + ")" };
      }
      if (!d.tracked) return { date: d.date, state: "not tracked" };
      return {
        date: d.date,
        kcal: Math.round(d.totals.kcal), kcal_target: Math.round(d.target.kcal),
        protein_g: Math.round(d.totals.protein), protein_target_g: Math.round(d.target.protein),
        fat_g: Math.round(d.totals.fat), fat_target_g: Math.round(d.target.fat),
        carbs_g: Math.round(d.totals.carbs), carbs_target_g: Math.round(d.target.carbs),
        entries: d.itemCount
      };
    });
    var micros = {};
    Store.MICRO_KEYS.forEach(function (k) {
      var ref = Store.MICRO_REFERENCE[k];
      micros[k] = {
        label: ref.label, unit: ref.unit, reference_per_day: ref.value, direction: ref.dir,
        average_per_day: UI.round(week.micros[k].total / Math.max(1, week.trackedDays), 2),
        days_with_data: week.micros[k].known
      };
    });
    return {
      week_start: week.start,
      week_end: week.end,
      tracked_days: week.trackedDays,
      not_tracked_days: week.untrackedDays,
      marked_untracked_days: week.markedUntrackedDays,
      averages_per_day: {
        kcal: Math.round(week.avg.kcal), kcal_target: Math.round(week.avg.targetKcal),
        protein_g: UI.round(week.avg.protein, 1), protein_target_g: Math.round(week.avg.targetProtein),
        fat_g: UI.round(week.avg.fat, 1), fat_target_g: Math.round(week.avg.targetFat),
        carbs_g: UI.round(week.avg.carbs, 1), carbs_target_g: Math.round(week.avg.targetCarbs)
      },
      protein_per_kg: Store.proteinPerKg(week.start),
      weight: week.weight,
      expenditure_kcal_per_day: week.expenditure ? week.expenditure.kcal : null,
      steps: week.steps,
      goal: s.settings.goal,
      goal_rate_kg_per_week: s.settings.goalRateKgPerWeek,
      supplements: {
        note: "One master note the user writes once; it applies to every day. " +
              "A supplement that disappears from the note on a date was taken up to that date and not after.",
        note_now: s.settings.supplements || "",
        note_in_effect_from: (function () {
          var hist = (s.settings.supplementsHistory || []).slice().sort(function (a, b) {
            return a.from < b.from ? -1 : 1;
          });
          return hist.length ? hist[hist.length - 1].from : null;
        })(),
        by_day: week.days.map(function (d) {
          return { date: d.date, items: Store.supplementLines(Store.supplementsOn(d.date)) };
        }),
        changes: Store.supplementHistory().filter(function (e) {
          return e.from >= UI.addDays(week.start, -21) && e.from <= week.end;
        }).map(function (e) {
          return { date: e.from, added: e.added || [], removed: e.removed || [] };
        })
      },
      micronutrients: micros,
      micronutrient_coverage_entries: week.microCoverage,
      notes: week.days.filter(function (d) { return d.note; }).map(function (d) {
        return { date: d.date, note: d.note.slice(0, 300) };
      }),
      units: "grams for food, kilograms for body weight"
    };
  }

  var REVIEW_SYSTEM = [
    "You are a blunt, supportive nutrition coach reviewing one week of food and weight tracking.",
    "Score the week from 0 to 10, using half points, where 10 means every target hit and good habits throughout.",
    "Weigh these things: how many days were tracked, average energy versus target, protein per kilogram of body weight,",
    "fibre, how the weight trend moved against the goal, and how complete the micronutrient data was.",
    "Days that are not tracked are NOT fasts and NOT zeros: they are simply missing data. Never count them as fasting,",
    "and never claim the user ate nothing. Say how many days were missing.",
    "Micronutrients only exist for the foods that carried them, so treat a low number as unknown, not as deficient.",
    "Return JSON only, in this shape:",
    '{"score":number,"headline":"one short sentence","wins":["",""],"improve":["",""],',
    '"summary":"2-4 sentences","caveats":[""]}',
    "Every bullet must be under 20 words and mention a real number from the data.",
    "Use grams and kilograms only. Do not suggest supplements or doses; the user logs those separately.",
    "The supplements section is a single note that applies to every day: a supplement removed from it on a date was",
    "taken up to that date and not after, so never tell the user to stop or start one — only report it if it is",
    "relevant to a nutrient, without naming a dose."
  ].join(" ");

  function weeklyReview(week) {
    var payload = reviewPayload(week);
    if (!ready()) {
      return Promise.resolve(localReview(week, "No API key saved, so this is the built-in check."));
    }
    return chat({
      model: settings().reviewModel,
      json: true,
      temperature: 0.3,
      maxTokens: 900,
      messages: [
        { role: "system", content: REVIEW_SYSTEM },
        { role: "user", content: "Here is the week: " + JSON.stringify(payload) }
      ]
    }).then(function (out) {
      var d = parseJSON(out.text);
      return {
        at: new Date().toISOString(),
        model: settings().reviewModel,
        source: "ai",
        score: clampScore(d.score),
        headline: String(d.headline || ""),
        wins: asList(d.wins),
        improve: asList(d.improve),
        summary: String(d.summary || ""),
        caveats: asList(d.caveats),
        payload: payload
      };
    });
  }

  function clampScore(v) {
    var n = Number(v);
    if (isNaN(n)) return null;
    return Math.max(0, Math.min(10, Math.round(n * 2) / 2));
  }
  function asList(v) {
    if (!v) return [];
    if (Array.isArray(v)) return v.map(function (x) { return String(x).trim(); }).filter(Boolean);
    return [String(v).trim()];
  }

  /* A rule-based review so the Review tab still works offline. */
  function localReview(week, note) {
    var wins = [], improve = [], caveats = [];
    var score = 5;
    var tracked = week.trackedDays;
    var avg = week.avg;
    var proteinPerKg = Store.proteinPerKg(week.start);
    var goal = Store.get().settings.goal;

    if (tracked >= 7) { score += 1; wins.push("All 7 days tracked."); }
    else if (tracked >= 5) { score += 0.5; wins.push(tracked + " of 7 days tracked."); }
    else if (tracked >= 1) { improve.push("Only " + tracked + " of 7 days tracked, so the averages lean on few days."); score -= 0.5; }
    else { score -= 2; improve.push("No days tracked this week, so nothing can be scored."); }

    if (tracked) {
      var dev = avg.kcal - avg.targetKcal;
      var devPct = avg.targetKcal ? dev / avg.targetKcal * 100 : 0;
      if (Math.abs(devPct) <= 5) { score += 1; wins.push("Average " + Math.round(avg.kcal) + " kcal was within 5% of the " + Math.round(avg.targetKcal) + " kcal target."); }
      else if (Math.abs(devPct) <= 10) { score += 0.5; wins.push("Average " + Math.round(avg.kcal) + " kcal sat within 10% of target."); }
      else {
        improve.push("Average " + Math.round(avg.kcal) + " kcal was " + Math.round(Math.abs(devPct)) + "% " + (dev > 0 ? "above" : "below") + " the target.");
        score -= 0.5;
      }

      if (proteinPerKg === null) {
        caveats.push("No weight trend for this week, so protein per kilogram could not be worked out.");
      } else if (proteinPerKg >= 1.8) { score += 1; wins.push("Protein " + proteinPerKg + " g per kg of body weight."); }
      else if (proteinPerKg >= 1.4) { score += 0.5; wins.push("Protein " + proteinPerKg + " g per kg, a solid range."); }
      else { improve.push("Protein was " + proteinPerKg + " g per kg. More protein would protect muscle."); score -= 0.5; }

      var fibre = week.micros.fiber.total / tracked;
      if (fibre >= 25) { score += 0.5; wins.push("Fibre averaged " + Math.round(fibre) + " g per day."); }
      else if (fibre > 0) { improve.push("Fibre averaged " + Math.round(fibre) + " g per day, under the usual 30 g."); }

      var sodium = week.micros.sodium.total / tracked;
      if (sodium > 3500) improve.push("Sodium averaged " + Math.round(sodium) + " mg per day.");

      var coverage = week.microCoverage.entries
        ? week.microCoverage.entriesWithMicros / week.microCoverage.entries : 0;
      if (coverage < 0.6) {
        caveats.push(Math.round(coverage * 100) + "% of logged entries carried micronutrients, so the vitamin and mineral numbers are partial.");
      }
    }

    if (week.weight) {
      var change = week.weight.changeKg;
      caveats.push("Weight trend moved " + UI.signed(change, 2, "kg") + " over the week.");
      if (goal === "lose" && change < -0.05) { score += 1; wins.push("Trend moved down " + Math.abs(change) + " kg."); }
      else if (goal === "gain" && change > 0.05) { score += 1; wins.push("Trend moved up " + change + " kg."); }
      else if (goal === "maintain" && Math.abs(change) <= 0.3) { score += 1; wins.push("Trend held within " + Math.abs(change) + " kg of where it started."); }
      else if (goal === "lose" && change > 0.3) { improve.push("Trend rose " + change + " kg while the goal is to lose weight."); }
      else if (goal === "gain" && change < -0.3) { improve.push("Trend fell " + Math.abs(change) + " kg while the goal is to gain."); }
    }

    if (week.markedUntrackedDays) {
      caveats.push(week.markedUntrackedDays + " " + UI.plural(week.markedUntrackedDays, "day was", "days were") + " marked not tracked for unforeseen circumstances. Not counted as fasting.");
    }
    if (week.untrackedDays) {
      caveats.push(week.untrackedDays + " " + UI.plural(week.untrackedDays, "day has", "days have") + " no data at all. Treated as missing, not as a fast.");
    }
    if (week.steps) caveats.push("Steps averaged " + week.steps.avg.toLocaleString("en-GB") + " per day.");
    if (week.expenditure) caveats.push("Estimated expenditure " + week.expenditure.kcal.toLocaleString("en-GB") + " kcal per day over the last 30 days.");

    return {
      at: new Date().toISOString(),
      model: "built-in check",
      source: "local",
      note: note || "",
      score: clampScore(score),
      headline: tracked ? "Scored from your own numbers, without the AI model." : "Not enough data to score this week.",
      wins: wins, improve: improve, caveats: caveats,
      summary: "This is the built-in arithmetic check: it compares your averages with your targets, your protein per kilogram, fibre, and the direction of the weight trend. Add an OpenRouter key in Settings for a written analysis.",
      payload: null
    };
  }

  function test() {
    return chat({
      model: settings().reviewModel,
      maxTokens: 20,
      messages: [
        { role: "system", content: "Reply with the single word ready." },
        { role: "user", content: "Are you there?" }
      ]
    }).then(function (out) { return out.text.trim(); });
  }

  /* ============================================================ speech === */
  /* Speaks the review with the same OpenRouter voice already used for the
     OpenCode TTS setup: google/gemini-3.8-flash-lite-tts, voice Leda, at 1.5×.
     Text is split into sentence-sized pieces so the first words start in about
     two seconds instead of after the whole report, and every piece is cached so
     "repeat" is instant and free. If OpenRouter cannot be reached, the shell's
     own text-to-speech engine takes over. */
  var Speech = (function () {
    var cache = {};              /* text -> object URL */
    var order = [];              /* cache keys, oldest first */
    var audio = null;
    var generation = 0;
    var state = { speaking: false, part: 0, parts: 0, via: "", lastText: "" };
    var listener = null;

    function cfg() { return Store.get().settings.ai.speech; }

    function available() {
      return !!(Store.get().settings.ai.enabled && cfg() && cfg().enabled);
    }

    function setListener(fn) { listener = fn; }
    function report() { if (listener) listener(state); }

    function platformBridge() {
      return window.AndroidApp && window.AndroidApp.speak ? window.AndroidApp : null;
    }

    /* Spoken-friendly text: no symbols, units written out. */
    function speechify(text) {
      return String(text || "")
        .replace(/[\u2190-\u21FF\u2300-\u27BF\u2B00-\u2BFF\uFE0F\u200B-\u200D]/g, " ")
        .replace(/\u2212/g, " minus ")
        .replace(/(\d)\s*\/\s*10\b/g, "$1 out of 10")
        .replace(/\bkcal\b/gi, "kilocalories")
        .replace(/\bg\/kg\b/gi, "grams per kilogram")
        .replace(/\bkg\b/gi, "kilograms")
        .replace(/(\d)\s*g\b/g, "$1 grams")
        .replace(/(\d)\s*mg\b/g, "$1 milligrams")
        .replace(/(\d)\s*mcg\b/g, "$1 micrograms")
        .replace(/https?:\/\/\S+/g, "")
        .replace(/[#*_`>|]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
    }

    function chunk(text, max) {
      var parts = text.split(/(?<=[.!?;:])\s+/);
      var out = [], buf = "";
      parts.forEach(function (sentence) {
        if (!sentence) return;
        if ((buf + " " + sentence).trim().length > max && buf) {
          out.push(buf.trim());
          buf = sentence;
        } else {
          buf = (buf + " " + sentence).trim();
        }
      });
      if (buf) out.push(buf.trim());
      return out.length ? out : [text];
    }

    function synth(text) {
      if (cache[text]) return Promise.resolve(cache[text]);
      var a = Store.get().settings.ai;
      return fetch(a.baseUrl.replace(/\/$/, "") + "/audio/speech", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": "Bearer " + a.apiKey,
          "HTTP-Referer": "https://localhost/akkofakko",
          "X-Title": "Akko Fakko"
        },
        body: JSON.stringify({
          model: cfg().model, voice: cfg().voice, input: text, response_format: "wav"
        })
      }).then(function (res) {
        if (!res.ok) {
          return res.text().then(function (t) {
            throw new Error("speech " + res.status + ": " + t.slice(0, 200));
          });
        }
        return res.blob();
      }).then(function (blob) {
        var url = URL.createObjectURL(blob);
        cache[text] = url;
        order.push(text);
        while (order.length > 24) {
          var old = order.shift();
          try { URL.revokeObjectURL(cache[old]); } catch (e) { /* ignore */ }
          delete cache[old];
        }
        return url;
      });
    }

    function playUrl(url, rate) {
      return new Promise(function (resolve, reject) {
        audio = new Audio(url);
        audio.preservesPitch = true;
        try { audio.playbackRate = rate || 1; } catch (e) { /* ignore */ }
        audio.onended = function () { resolve(); };
        audio.onerror = function () { reject(new Error("the audio could not be played")); };
        var p = audio.play();
        if (p && p.catch) p.catch(reject);
      });
    }

    /* Speak through the phone's own engine when the API path is not usable. */
    function speakWithEngine(text) {
      var bridge = platformBridge();
      if (!bridge) return false;
      try {
        if (bridge.setSpeechRate) bridge.setSpeechRate(cfg().speed || 1);
        var result = bridge.speak(speechify(text));
        if (result === "ok") {
          state = { speaking: true, part: 1, parts: 1, via: "phone voice", lastText: text };
          report();
          return true;
        }
      } catch (e) { /* ignore */ }
      return false;
    }

    function say(text) {
      var spoken = speechify(text);
      state.lastText = text;
      if (!spoken) {
        UI.say("There is nothing to read out.");
        return Promise.resolve();
      }
      var mine = ++generation;
      state.speaking = true;
      state.via = "OpenRouter";
      report();

      if (!available() || !Store.get().settings.ai.apiKey) {
        if (!speakWithEngine(text)) {
          state.speaking = false;
          report();
          UI.toast("No voice available: add an OpenRouter key, or open the app on the phone.", "warn");
          UI.say("No voice available.");
        }
        return Promise.resolve();
      }

      var parts = chunk(spoken, 320);
      state.parts = parts.length;
      state.part = 0;
      report();

      var failed = false;
      var chain = parts.reduce(function (prev, part) {
        return prev.then(function () {
          if (generation !== mine) return null;      /* stopped */
          state.part++;
          report();
          return synth(part).then(function (url) {
            if (generation !== mine) return null;
            return playUrl(url, cfg().speed);
          }).catch(function (err) {
            failed = true;
            throw err;
          });
        });
      }, Promise.resolve());

      return chain.then(function () {
        if (generation !== mine) return;
        state.speaking = false;
        report();
      }).catch(function (err) {
        if (generation !== mine) return;
        state.speaking = false;
        report();
        if (failed && !speakWithEngine(text)) {
          UI.toast("Speaking failed: " + err.message, "warn");
          UI.say("Speaking failed. " + err.message);
        }
      });
    }

    function stop() {
      generation++;
      if (audio) { try { audio.pause(); } catch (e) { /* ignore */ } audio = null; }
      var bridge = platformBridge();
      if (bridge && bridge.stopSpeak) { try { bridge.stopSpeak(); } catch (e) { /* ignore */ } }
      if (state.speaking) UI.say("Stopped.");
      state.speaking = false;
      state.part = 0;
      report();
      /* a fresh generation so the next say() starts cleanly */
      generation++;
    }

    function repeat() {
      if (state.lastText) say(state.lastText);
    }

    return {
      say: say, stop: stop, repeat: repeat, speechify: speechify, chunk: chunk,
      available: available, setListener: setListener,
      status: function () { return state; }
    };
  })();

  /* The review as spoken words: the score first, then the lists in order. */
  function speechText(report, weekStartISO) {
    if (!report) return "";
    var bits = [];
    bits.push("Weekly review, week of " + UI.longDate(weekStartISO) + ".");
    bits.push("Score " + report.score + " out of 10.");
    if (report.headline) bits.push(report.headline);
    if (report.summary) bits.push(report.summary);
    if (report.wins && report.wins.length) {
      bits.push("What went well.");
      report.wins.forEach(function (w) { bits.push(w); });
    }
    if (report.improve && report.improve.length) {
      bits.push("What could improve.");
      report.improve.forEach(function (w) { bits.push(w); });
    }
    if (report.caveats && report.caveats.length) {
      bits.push("What to keep in mind.");
      report.caveats.forEach(function (w) { bits.push(w); });
    }
    return bits.join(" ");
  }

  function speak(text) { return Speech.say(text); }
  function speechOptions() {
    return ["Zephyr", "Puck", "Charon", "Kore", "Fenrir", "Leda", "Orus", "Aoede",
      "Callirrhoe", "Umbriel", "Algieba", "Despina", "Erinome", "Algenib",
      "Laomedeia", "Achernar", "Schedar", "Gacrux", "Achird", "Sadachbia"];
  }

  return {
    ready: ready, chat: chat, test: test,
    analyseFoodPhoto: analyseFoodPhoto,
    lookUpFood: lookUpFood,
    readLabel: readLabel,
    weeklyReview: weeklyReview,
    localReview: localReview,
    reviewPayload: reviewPayload,
    speak: speak, stopSpeaking: Speech.stop, repeatSpeech: Speech.repeat,
    speech: Speech, speechText: speechText, speechOptions: speechOptions,
    parseJSON: parseJSON
  };
})();
