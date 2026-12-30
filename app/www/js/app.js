/* Screens. Five tabs — Today, Foods, Weight, Review, Journal — and Settings
   behind the button in the top bar. Rules this file follows:

     - every button you can press is royal blue, so nothing has to be hunted for
     - numbers and short labels only; explanations live in Settings or nowhere
     - the weight trend is the first thing on the Weight tab, and tapping it
       opens it full screen with the whole history
     - a day's food is a timeline you can walk and edit
*/
"use strict";

var App = (function () {
  var SEED_URL = "data/seed.json";
  var view = {
    tab: "today", date: UI.todayISO(), week: null, chart: null, trendPeriod: "week",
    busy: false, focusLogged: false
  };

  /* --------------------------------------------------------------- sheet - */
  /* Sheets stack. Opening one over another keeps the one underneath, so
     cancelling a submenu — or coming back from the camera — returns to where
     you were instead of losing it. */
  var Sheet = (function () {
    var stack = [];
    var dialog = null;
    var scrim = null;
    var lastFocus = null;
    var registered = false;
    var closer = function () { close(); };

    /* tells the shell that something is covering the page, so Back closes it */
    function syncOverlay() {
      if (stack.length && !registered) { registered = true; UI.Overlays.push(closer); }
      else if (!stack.length && registered) { registered = false; UI.Overlays.remove(closer); }
    }

    function paint() {
      syncOverlay();
      var top = stack[stack.length - 1];
      if (!top) {
        if (dialog && dialog.parentNode) dialog.parentNode.removeChild(dialog);
        if (scrim && scrim.parentNode) scrim.parentNode.removeChild(scrim);
        dialog = null;
        scrim = null;
        UI.syncBehind();
        if (lastFocus && lastFocus.isConnected) UI.focus(lastFocus);
        return;
      }
      if (dialog && dialog.parentNode) dialog.parentNode.removeChild(dialog);
      /* A sheet that replaces another one must take the old dimming layer with
         it, or a scrim is left behind over the whole app. */
      if (scrim && scrim.parentNode) scrim.parentNode.removeChild(scrim);
      scrim = UI.el("div", { class: "scrim", "aria-hidden": "true" });
      dialog = UI.el("div", { class: "sheetwrap", role: "dialog", "aria-modal": "true",
        tabindex: "-1", "aria-labelledby": "sheet-title" }, [
        UI.el("div", { class: "sheet" }, [
          UI.el("h2", { id: "sheet-title", text: top.title }),
          top.help ? UI.el("p", { class: "card-note", text: top.help }) : null,
          top.body
        ])
      ]);
      UI.doc.body.appendChild(scrim);
      UI.doc.body.appendChild(dialog);
      dialog.addEventListener("keydown", trap);
      /* Focus the sheet itself unless it asks for a particular control, so a
         screen reader announces the title and then reads the sheet from the
         top: the content comes before the buttons, not after them. Focus moves
         first, then the page behind is hidden: hiding an element that still
         holds focus is what upsets a screen reader. */
      UI.focus(top.focusFirst || dialog);
      UI.syncBehind();
    }

    function trap(ev) {
      if (ev.key === "Escape") { ev.preventDefault(); close(); return; }
      if (ev.key !== "Tab") return;
      var nodes = UI.$$("button, input, textarea, select, a[href]", dialog);
      if (!nodes.length) return;
      var first = nodes[0], last = nodes[nodes.length - 1];
      if (ev.shiftKey && UI.doc.activeElement === first) { ev.preventDefault(); last.focus(); }
      else if (!ev.shiftKey && UI.doc.activeElement === last) { ev.preventDefault(); first.focus(); }
    }

    function show(title, body, opts) {
      opts = opts || {};
      if (!stack.length) lastFocus = opts.returnTo || UI.doc.activeElement;
      stack.push({ title: title, body: body, help: opts.help,
        focusFirst: opts.focusFirst, onClose: opts.onClose });
      paint();
      return dialog;
    }

    function runClose(entry) {
      if (!entry || typeof entry.onClose !== "function") return;
      try { entry.onClose(); } catch (e) { /* cleanup must not block closing */ }
    }

    /* Back, Cancel: drop the top sheet and reveal the one underneath. */
    function close() {
      if (!stack.length) return;
      var top = stack.pop();
      runClose(top);
      paint();
    }

    /* Moving on somewhere else: drop the lot. */
    function dismissAll() {
      if (!stack.length) return;
      var all = stack.slice().reverse();
      stack.length = 0;
      all.forEach(runClose);
      paint();
    }

    function depth() { return stack.length; }

    return { show: show, close: close, dismissAll: dismissAll, depth: depth };
  })();

  function confirmSheet(title, question, confirmLabel, onYes) {
    var body = UI.el("div", {}, [
      UI.el("p", { text: question }),
      UI.el("div", { class: "btns" }, [
        UI.el("button", { type: "button", class: "btn action", text: confirmLabel,
          onclick: function () { Sheet.close(); onYes(); } }),
        UI.el("button", { type: "button", class: "btn", text: "Cancel",
          onclick: function () { Sheet.close(); } })
      ])
    ]);
    Sheet.show(title, body);
  }

  /* ------------------------------------------------------- settings fx -- */
  /* The top bar shows the day's total, so it is refreshed wherever a number
     can change, not only when the tab changes. */
  function refreshHeader() {
    var node = UI.$("#topStatus");
    if (!node) return;
    var sum = Store.daySummary(view.date);
    node.textContent = sum.tracked
      ? UI.num(sum.totals.kcal, 0) + " / " + UI.num(sum.target.kcal, 0) + " kcal"
      : (sum.markedUntracked ? "not tracked" : "nothing logged");
  }

  function applySettings() {
    var s = Store.get().settings;
    var root = UI.doc.documentElement;
    var theme = s.theme;
    if (theme === "system") {
      theme = window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
    }
    root.setAttribute("data-theme", theme);
    root.style.setProperty("--text-scale", String(s.textScale || 1));
    root.setAttribute("data-motion", s.motion === "off" ? "off" : "on");
    refit();
  }

  /* ------------------------------------------------------ pinned footer -- */
  /* One fixed bar for a screen's main action. It lives inside the tab bar, so
     the two move together and the page only has to clear one measured height
     (--foot), which is what keeps the last row from leaving dead space. */
  function svgIcon(id, cls) {
    var ns = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    if (cls) svg.setAttribute("class", cls);
    var use = document.createElementNS(ns, "use");
    use.setAttribute("href", "#" + id);
    svg.appendChild(use);
    return svg;
  }

  function fitFooter() {
    var bar = UI.$(".tabbar");
    if (!bar) return;
    /* the tab bar already contains the dock, so its height is the whole footer */
    var h = Math.round(bar.getBoundingClientRect().height) + 12;
    UI.doc.documentElement.style.setProperty("--foot", h + "px");
  }

  /* a resize or a text-size change can make "Scan barcode" fit or not */
  function refit() {
    var row = UI.$(".dockrow.capsule");
    if (row) fitCapsule(row);
    fitFooter();
  }

  function clearDock() {
    var dock = UI.$("#dock");
    if (!dock) return;
    UI.clear(dock);
    dock.hidden = true;
  }

  function paintDock(nodes, opts) {
    var dock = UI.$("#dock");
    if (!dock) return;
    UI.clear(dock);
    opts = opts || {};
    if (!nodes || !nodes.length) { dock.hidden = true; fitFooter(); return; }
    var row = UI.el("div", { class: "dockrow" + (opts.capsule ? " capsule" : "") }, nodes);
    if (opts.label) {
      row.setAttribute("role", "group");
      row.setAttribute("aria-label", opts.label);
    }
    dock.appendChild(row);
    dock.hidden = false;
    if (opts.capsule) fitCapsule(row);
    fitFooter();
  }

  /* "Scan barcode" when it fits, "Scan" when it does not; the accessible name
     never changes. */
  function fitCapsule(row) {
    var lbl = row.querySelector(".lbl");
    var long = row.querySelector(".lbl-long");
    if (!lbl || !long) return;
    row.classList.remove("compact");
    if (long.getBoundingClientRect().width > lbl.clientWidth + 1) row.classList.add("compact");
  }

  /* The two ways to add that are not on the Foods dock. */
  function moreWaysSheet(date) {
    var body = UI.el("div", { class: "sheet-rows" });
    body.appendChild(sheetRow("i-lookup", "Look up a food by name",
      "The model estimates per 100 g", function () { Sheet.close(); lookUpFlow(date); }));
    body.appendChild(sheetRow("i-balance", "New food per 100 g",
      "Type the printed numbers", function () { Sheet.close(); customFoodFlow(date); }));
    body.appendChild(UI.el("button", { type: "button", class: "btn wide", text: "Close",
      onclick: function () { Sheet.close(); } }));
    Sheet.show("More ways to add", body, {
      help: "Scan a barcode, New recipe and New food from a photo are on the bar below."
    });
  }

  function sheetRow(iconId, title, detail, onclick) {
    return UI.el("button", { type: "button", class: "sheet-row", "aria-label": title, onclick: onclick }, [
      svgIcon(iconId),
      UI.el("span", {}, [UI.el("span", { text: title }), UI.el("small", { text: detail })]),
      svgIcon("i-chev", "chev")
    ]);
  }

  /* ------------------------------------------------------------- meta row -- */
  /* The kind word leads the meta line, so a list that mixes recipes and foods
     says which is which without leaning on an icon or a colour. */
  function kindMeta(kind, text) {
    var d = UI.el("div", { class: "rmeta" });
    d.appendChild(UI.el("span", { class: "kind", text: kind }));
    d.appendChild(document.createTextNode(" · " + text));
    return d;
  }

  function seedFromFile(done) {
    fetch(SEED_URL).then(function (r) {
      if (!r.ok) throw new Error("seed file not found");
      return r.json();
    }).then(function (data) {
      Store.seed(data);
      applySettings();
      done && done();
      UI.say("Imported " + Store.get().foods.length + " foods and " + Store.get().trend.length +
        " days of weight trend from the MacroFactor workbook.");
    }).catch(function (err) {
      UI.toast("Could not read the bundled MacroFactor data: " + err.message, "warn");
      done && done();
    });
  }

  function speechSupported() {
    return !!(window.AndroidApp && window.AndroidApp.speak && window.AndroidApp.canSpeak &&
      window.AndroidApp.canSpeak() === "ok");
  }

  /* ============================================== health + read-only feed == */
  function native(name) {
    return window.AndroidApp && typeof window.AndroidApp[name] === "function";
  }

  function healthReason(status) {
    if (status === "available") return "Health Connect is here.";
    if (status === "update-needed") return "Health Connect needs an update from the Play Store.";
    if (status === "not-installed") return "Health Connect is not installed on this phone.";
    return "Health Connect could not be reached: " + status;
  }

  /* Reads the last N days of steps and sleep, only filling days that are empty. */
  function readHealth(days, onDone) {
    var to = UI.todayISO();
    var from = UI.addDays(to, -(days || 60));
    var steps = [], sleep = [], problems = [];
    try {
      var rawSteps = window.AndroidApp.healthSteps(from, to);
      if (String(rawSteps).indexOf("error:") === 0) problems.push(rawSteps);
      else steps = JSON.parse(rawSteps) || [];
    } catch (e) { problems.push("steps: " + e.message); }
    try {
      var rawSleep = window.AndroidApp.healthSleep(from, to);
      if (String(rawSleep).indexOf("error:") === 0) problems.push(rawSleep);
      else sleep = JSON.parse(rawSleep) || [];
    } catch (e) { problems.push("sleep: " + e.message); }
    var a = Store.mergeHealth("steps", steps);
    var b = Store.mergeHealth("sleep", sleep);
    onDone && onDone({ steps: a, sleep: b, problems: problems });
  }

  /* Writes bodyweight.md into the folder chosen in Settings. Returns where. */
  function writeBodyweight() {
    if (!native("bodyweightWrite")) return "";
    var bw = Store.get().settings.bodyweight;
    try {
      var text = Store.bodyweightMarkdown();
      var where = window.AndroidApp.bodyweightWrite(bw.fileName, text);
      if (where) {
        bw.lastWrite = where;
        bw.lines = text.split("\n").filter(function (l) { return l.trim(); }).length;
        Store.save();
      }
      return where || "";
    } catch (e) {
      return "";
    }
  }

  function makeToken() {
    var bytes = new Uint8Array(16);
    (window.crypto || {}).getRandomValues ? window.crypto.getRandomValues(bytes) : null;
    var out = "";
    for (var i = 0; i < bytes.length; i++) out += ("0" + bytes[i].toString(16)).slice(-2);
    return out || "akkofakko" + Math.random().toString(36).slice(2);
  }

  function feedURL() {
    var st = Store.get().settings.feed;
    var host = native("feedLocalAddress") ? window.AndroidApp.feedLocalAddress() : "127.0.0.1";
    return "http://" + host + ":" + st.port + "/";
  }

  /* Snapshot of everything worth reading, handed to the shell to serve. */
  function publishFeed() {
    var st = Store.get().settings.feed;
    if (!native("feedPublish") || !st.enabled) return;
    var s = Store.get();
    var weight = {
      unit: "kg",
      readings: s.weighIns.slice(-500),
      trend: s.trend.slice(-500),
      latest: Store.latestWeight().trend
    };
    var days = Object.keys(s.days).sort().slice(-400).map(function (date) {
      var sum = Store.daySummary(date);
      return {
        date: date,
        tracked: sum.tracked && !sum.markedUntracked,
        notTracked: sum.markedUntracked || !sum.tracked,
        kcal: UI.round(sum.totals.kcal, 0),
        protein_g: UI.round(sum.totals.protein, 1),
        fat_g: UI.round(sum.totals.fat, 1),
        carbs_g: UI.round(sum.totals.carbs, 1),
        target_kcal: UI.round(sum.target.kcal, 0),
        target_protein_g: UI.round(sum.target.protein, 0),
        weigh_in_kg: sum.weightKg === null || sum.weightKg === undefined ? null : sum.weightKg
      };
    });
    var generated = new Date().toISOString();
    var meta = {
      app: "Akko Fakko", units: "grams for food, kilograms for weight, hours for sleep",
      goal: s.settings.goal, generated: generated,
      counts: { days: Object.keys(s.days).length, weighIns: s.weighIns.length, foods: s.foods.length }
    };
    window.AndroidApp.feedPublish("generated", generated);
    window.AndroidApp.feedPublish("weight", JSON.stringify(weight));
    window.AndroidApp.feedPublish("days", JSON.stringify(days));
    window.AndroidApp.feedPublish("meta", JSON.stringify(meta));
  }

  var feedTimer = null;
  function publishFeedSoon() {
    if (!native("feedPublish")) return;
    if (!Store.get().settings.feed.enabled) return;
    if (feedTimer) window.clearTimeout(feedTimer);
    feedTimer = window.setTimeout(publishFeed, 1500);
  }

  /* =============================================================== TODAY == */
  function renderToday() {
    var panel = UI.clear(UI.$("#panel-today"));
    var date = view.date;
    var sum = Store.daySummary(date);
    var isToday = date === UI.todayISO();
    var over = sum.remaining.kcal < 0;

    /* date line: small, out of the way */
    panel.appendChild(UI.el("div", { class: "card tight" }, [
      UI.el("div", { class: "seg date-row" }, [
        lineButton("◀", "previous day", function () { view.date = UI.addDays(date, -1); renderToday(); }),
        UI.el("span", { class: "daylabel", text: UI.longDate(date) }),
        lineButton("▶", "next day", function () { view.date = UI.addDays(date, 1); renderToday(); }),
        isToday ? null : lineButton("Today", "back to today", function () { view.date = UI.todayISO(); renderToday(); }),
      ])
    ]));

    /* the day's energy: one arc, one number, then the three macros */
    var main = UI.el("section", { class: "card orbit-card", "aria-labelledby": "t-kcal" });
    main.appendChild(UI.el("div", { class: "orbit-top" }, [
      UI.el("span", { class: "eyebrow", id: "t-kcal", text: "Today's energy" }),
      UI.el("strong", { text: UI.num(sum.totals.kcal, 0) + " / " + UI.num(sum.target.kcal, 0) + " kcal" })
    ]));
    main.appendChild(UI.el("div", { class: "orbit-wrap" }, [
      energyArc(sum.target.kcal ? sum.totals.kcal / sum.target.kcal * 100 : 0),
      UI.el("div", {
        class: "orbit-number",
        "aria-label": (over ? "Over target by " : "Remaining ") +
          Math.abs(Math.round(sum.remaining.kcal)) + " kilocalories"
      }, [
        UI.el("strong", { text: UI.num(Math.abs(sum.remaining.kcal), 0) }),
        UI.el("span", { text: over ? "over" : "left" })
      ]),
      UI.el("div", { class: "orbit-foot" + (over ? " over" : ""),
        text: UI.num(sum.totals.kcal, 0) + " of " + UI.num(sum.target.kcal, 0) + " kcal" +
          (sum.markedUntracked ? " · not tracked" : "") })
    ]));
    main.appendChild(UI.el("div", { class: "macros" }, [
      macroRow("Protein", sum.totals.protein, sum.target.protein),
      macroRow("Fat", sum.totals.fat, sum.target.fat),
      macroRow("Carbs", sum.totals.carbs, sum.target.carbs)
    ]));
    panel.appendChild(main);

    /* the ways to add food: three buttons in one row, then Quick kcal under
       them; the AI photo asks inside whether it is a meal or a label */
    var actions = UI.el("div", { class: "food-actions" });
    actions.appendChild(UI.el("div", { class: "btns three" }, [
      UI.el("button", { type: "button", class: "btn action", text: "Log food",
        onclick: function () { openFoodPicker(date); } }),
      UI.el("button", { type: "button", class: "btn soft", text: "Scan barcode",
        onclick: function () { scanBarcodeFlow(date); } }),
      UI.el("button", { type: "button", class: "btn soft", text: "AI",
        "aria-label": "AI photo of a meal or a nutrition label",
        onclick: function () { aiPhotoFlow(date); } })
    ]));
    actions.appendChild(UI.el("button", { type: "button", class: "btn line wide", text: "Quick kcal",
      onclick: function () { quickCalories(date); } }));
    panel.appendChild(actions);

    /* the week and the month at a glance, over completed tracked days only */
    renderTrends(panel);

    /* the timeline */
    var items = Store.dayItems(date);
    var card = UI.el("section", { class: "card", "aria-labelledby": "t-log" });
    card.appendChild(UI.el("h2", { id: "t-log", tabindex: "-1", text: "Timeline" }));
    if (!items.length) {
      card.appendChild(UI.el("p", { class: "card-note", text: sum.markedUntracked
        ? "Marked not tracked (" + (sum.reason || "unforeseen circumstances") + ")."
        : "Nothing logged." }));
    } else {
      var list = UI.el("ul", { class: "rows timeline" });
      items.forEach(function (it) {
        list.appendChild(UI.el("li", {}, [
          UI.el("span", { class: "t", text: it.time || "--:--" }),
          UI.el("div", {}, [
            UI.el("span", { class: "rname", text: it.name }),
            UI.el("div", { class: "macros" }, [
              UI.el("span", { text: UI.num(it.kcal, 0) + "k " + UI.num(it.protein, 0) + "p " +
                UI.num(it.fat, 0) + "f " + UI.num(it.carbs, 0) + "c" }),
              it.grams ? UI.el("s", { text: " · " + UI.num(it.grams, 0) + " g" }) : null
            ])
          ]),
          UI.el("button", { type: "button", class: "btn line small", text: "Edit",
            "aria-label": "edit " + it.name + " at " + (it.time || "unknown time"),
            onclick: function () { editItem(date, it); } })
        ]));
      });
      card.appendChild(list);
    }
    panel.appendChild(card);

    /* not-tracked control, small and at the bottom */
    panel.appendChild(UI.el("div", { class: "btns" }, [
      UI.el("button", {
        type: "button", class: "btn line small", "aria-pressed": sum.markedUntracked ? "true" : "false",
        text: sum.markedUntracked ? "Track this day again" : "Not tracked",
        onclick: function () {
          Store.setDayFields(date, { untracked: !sum.markedUntracked });
          renderToday();
          UI.say(sum.markedUntracked ? "Mark cleared." : "Marked not tracked. Not counted as a fast.");
        }
      })
    ]));

    if (view.focusLogged) {
      view.focusLogged = false;
      var h = UI.$("#t-log");
      if (h) UI.focus(h);
    }
    refreshHeader();
  }

  /* ============================================================== TRENDS == */
  /* The week and the month in one card, over completed tracked days only: a day
     with nothing logged is not a zero, so it never enters an average. The week
     draws one wave per macro from Monday to Sunday; the month smooths each one
     into an EMA (alpha 0.30) so the pattern of eating under or over target reads
     at a glance. Both charts are pictures — every number is also written out. */
  var TREND_MACROS = [["protein", "Protein"], ["fat", "Fat"], ["carbs", "Carbs"]];
  var TREND_NS = "http://www.w3.org/2000/svg";

  function trendSvg(name, attrs) {
    var n = document.createElementNS(TREND_NS, name);
    if (attrs) Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    return n;
  }

  /* the days the card is looking at: this week Monday to Sunday, or the first
     of the month up to today */
  function trendDates(period) {
    var today = UI.todayISO();
    var out = [];
    if (period === "month") {
      var first = view.date.slice(0, 8) + "01";
      var last = UI.parseISO(first);
      last.setMonth(last.getMonth() + 1);
      last.setDate(0);
      var end = UI.iso(last);
      if (end > today) end = today;
      for (var d = first; d <= end; d = UI.addDays(d, 1)) out.push(d);
      return out;
    }
    var start = UI.weekStart(view.date);
    for (var i = 0; i < 7; i++) out.push(UI.addDays(start, i));
    return out;
  }

  /* one reading per day, and whether that day counts towards an average */
  function trendReadings(dates) {
    var today = UI.todayISO();
    return dates.map(function (date) {
      var sum = Store.daySummary(date);
      var tracked = sum.tracked && !sum.markedUntracked;
      var future = date > today;
      var done = tracked && !future && date !== today;
      var ratios = done ? TREND_MACROS.map(function (m) {
        var target = (sum.target || {})[m[0]] || 0;
        return target ? (sum.totals[m[0]] || 0) / target * 100 : null;
      }) : null;
      return { date: date, sum: sum, tracked: tracked, future: future, done: done, ratios: ratios };
    });
  }

  /* a run of days that can be joined by a line: gaps break the line, so the
     curve never claims to know what happened on a day with nothing logged */
  function trendRuns(readings) {
    var runs = [];
    readings.forEach(function (r, i) {
      if (!r.done) return;
      var last = runs[runs.length - 1];
      if (!last || last[last.length - 1] !== i - 1) runs.push([]);
      runs[runs.length - 1].push(i);
    });
    return runs;
  }

  /* the smoothed line the month view draws. It carries across an untracked day
     rather than restarting, which is what makes the trend readable. */
  function trendEma(readings, k) {
    var out = [];
    var ema = null;
    readings.forEach(function (r, i) {
      if (!r.done || r.ratios[k] === null) return;
      ema = ema === null ? r.ratios[k] : 0.3 * r.ratios[k] + 0.7 * ema;
      out.push({ i: i, pct: ema });
    });
    return out;
  }

  function trendScale(values) {
    var lo = 100, hi = 100;
    values.forEach(function (v) { lo = Math.min(lo, v); hi = Math.max(hi, v); });
    lo = Math.max(0, Math.floor((lo - 4) / 5) * 5);
    hi = Math.ceil((hi + 4) / 5) * 5;
    if (hi - lo < 20) {
      lo = Math.max(0, Math.floor(((lo + hi) / 2 - 10) / 5) * 5);
      hi = lo + 20;
    }
    var ticks = [];
    var span = hi - lo;
    var step = span <= 30 ? 5 : span <= 60 ? 10 : 20;
    for (var t = lo; t <= hi; t += step) ticks.push(t);
    return { lo: lo, hi: hi, ticks: ticks };
  }

  function renderTrends(panel) {
    var period = view.trendPeriod === "month" ? "month" : "week";
    view.trendPeriod = period;
    var month = period === "month";
    var today = UI.todayISO();

    var card = UI.el("section", { class: "card trends", "aria-labelledby": "t-trends" });
    var title = UI.el("h2", { id: "t-trends", text: month ? "Monthly averages" : "Weekly averages" });
    var tracked = UI.el("p", { class: "card-note trend-tracked" });

    var select = UI.el("select", { id: "t-period", "aria-label": "Macro averaging period" }, [
      UI.el("option", { value: "week", text: "This week" }),
      UI.el("option", { value: "month", text: "This month" })
    ]);
    select.value = period;
    select.addEventListener("change", function () {
      view.trendPeriod = select.value;
      renderToday();
    });
    card.appendChild(UI.el("div", { class: "trend-head" }, [
      UI.el("div", { class: "trend-titleblock" }, [title, tracked]),
      UI.el("div", { class: "trend-period" }, [select])
    ]));

    var readings = trendReadings(trendDates(period));
    var completed = readings.filter(function (r) { return r.done; });
    var counted = readings.filter(function (r) { return !r.future; });
    var trackedCount = counted.filter(function (r) { return r.tracked; }).length;
    tracked.innerHTML = "";
    tracked.appendChild(document.createTextNode(trackedCount + " of " + counted.length +
      " days tracked"));
    tracked.appendChild(UI.el("span", { class: "sr-only", text: ". " + completed.length +
      " completed " + (completed.length === 1 ? "day" : "days") + "." }));

    /* the averages, one column per macro */
    var targetRef = completed.length ? completed[completed.length - 1]
      : (counted.length ? counted[counted.length - 1] : readings[0]);
    var avg = UI.el("div", { class: "trend-averages" });
    TREND_MACROS.forEach(function (m, k) {
      var values = completed.map(function (r) { return r.sum.totals[m[0]] || 0; });
      var mean = values.length ? Math.round(values.reduce(function (a, b) { return a + b; }, 0) / values.length) : null;
      var target = (targetRef.sum.target || {})[m[0]] || 0;
      var below = values.filter(function (v) { return v < target; }).length;
      var above = values.filter(function (v) { return v > target; }).length;
      var on = values.length - below - above;

      var counts = UI.el("div", { class: "counts" });
      if (!values.length) {
        counts.appendChild(UI.el("span", { text: "No completed days" }));
      } else {
        [[below, "below"], [above, "above"], [on, "on target"]].forEach(function (pair, i) {
          if (!pair[0] && (i === 2 || values.length === 1)) return;
          counts.appendChild(UI.el("span", { class: pair[0] > values.length / 2 ? "major" : "",
            text: pair[0] + " " + pair[1] }));
        });
      }

      /* the little line sample in the key: the same pattern the plot draws */
      var keySvg = trendSvg("svg", { viewBox: "0 0 30 14", "aria-hidden": "true", focusable: "false" });
      keySvg.appendChild(trendSvg("path", { class: "trend-series", d: "M1 7H29" }));
      keySvg.appendChild(trendMarker(trendSvg, k, 15, 7));

      avg.appendChild(UI.el("div", { class: "trend-avg trend-" + m[0] }, [
        UI.el("span", { class: "key" }, [keySvg, m[1]]),
        UI.el("span", { class: "reading" }, [
          UI.el("b", { text: mean === null ? "—" : UI.num(mean, 0) }),
          document.createTextNode(mean === null ? "" : " of " + UI.num(target, 0) + " g")
        ]),
        counts
      ]));
    });
    card.appendChild(avg);

    card.appendChild(UI.el("p", { class: "card-note trend-note",
      text: "Completed days only · today so far not plotted" }));

    var plot = UI.el("div", { class: "trend-plot", "aria-hidden": "true" });
    card.appendChild(plot);

    var key = UI.el("p", { class: "card-note trend-key",
      text: month ? "Each line is a 0.30 EMA of daily % of target" : "" });
    card.appendChild(key);

    var range = UI.el("p", { class: "card-note trend-range" });
    card.appendChild(range);

    var summary = UI.el("p", { class: "sr-only", role: "status", "aria-live": "polite" });
    card.appendChild(summary);

    /* every day, with the grams and the difference in words */
    var entries = UI.el("div", { class: "trend-entries" });
    card.appendChild(UI.el("details", {}, [
      UI.el("summary", { text: "Daily breakdown" }),
      entries
    ]));

    /* the numbers a screen reader hears on a period change */
    var spoken = (month ? "Monthly" : "Weekly") + " averages, completed days only. " +
      completed.length + " completed " + (completed.length === 1 ? "day" : "days") + ". " +
      TREND_MACROS.map(function (m, k) {
        var values = completed.map(function (r) { return r.sum.totals[m[0]] || 0; });
        if (!values.length) return m[1] + ": nothing logged.";
        var target = (targetRef.sum.target || {})[m[0]] || 0;
        var mean = Math.round(values.reduce(function (a, b) { return a + b; }, 0) / values.length);
        var below = values.filter(function (v) { return v < target; }).length;
        var above = values.filter(function (v) { return v > target; }).length;
        var on = values.length - below - above;
        var parts = [below + " below", above + " above"];
        if (on) parts.push(on + " on target");
        return m[1] + " averages " + mean + " of " + target + " grams: " + parts.join(", ") + ".";
      }).join(" ") +
      (month ? "" : " Today is in progress and not plotted.") +
      (month ? " Untracked days are left out of both the line and the averages." : "");
    summary.textContent = spoken;

    entries.appendChild(UI.el("p", { class: "card-note", text: month
      ? "1–" + UI.parseISO(readings[readings.length - 1].date).getDate() + " " +
        UI.MONTHS[UI.parseISO(readings[readings.length - 1].date).getMonth()] + " " +
        UI.parseISO(readings[readings.length - 1].date).getFullYear()
      : "Monday to Sunday, " + UI.shortDate(readings[0].date) + " – " +
        UI.shortDate(readings[readings.length - 1].date) }));
    var list = UI.el("ul", { class: "rows" });
    readings.forEach(function (r) {
      var day = UI.parseISO(r.date);
      var label = UI.DAY_NAMES[day.getDay()].slice(0, 3) + " " + day.getDate() + " " +
        UI.MONTHS[day.getMonth()].slice(0, 3) + (r.date === today ? " · today so far" : "");
      var head = UI.el("li", {}, [UI.el("div", {}, [
        UI.el("span", { class: "rname", text: label }),
        UI.el("div", { class: "rmeta", text: r.future ? "Not yet"
          : !r.tracked ? "Not tracked"
          : r.date === today ? "In progress, not plotted"
          : TREND_MACROS.map(function (m) {
              var target = (r.sum.target || {})[m[0]] || 0;
              var value = r.sum.totals[m[0]] || 0;
              return m[1] + " " + UI.num(value, 0) + (value === target ? " on target" :
                " (" + Math.abs(Math.round(value - target)) + " g " + (value > target ? "over" : "under") + ")");
            }).join(" · ") })
      ])]);
      list.appendChild(head);
    });
    entries.appendChild(list);

    panel.appendChild(card);
    drawTrends(plot, range, readings, period);

    /* a rotation or a text-size change re-draws the chart at its new width */
    if (window.ResizeObserver) {
      var last = 0;
      new ResizeObserver(function () {
        var w = plot.clientWidth;
        if (w === last) return;
        last = w;
        drawTrends(plot, range, readings, period);
      }).observe(plot);
    }
  }

  function trendMarker(svg, k, x, y, scale) {
    var shape = ["circle", "rect", "path"][k];
    var node = trendSvg(shape, { class: "trend-point" });
    if (k === 0) { node.setAttribute("cx", x); node.setAttribute("cy", y); node.setAttribute("r", 4.4); }
    else if (k === 1) {
      node.setAttribute("x", x - 4); node.setAttribute("y", y - 4);
      node.setAttribute("width", 8); node.setAttribute("height", 8);
      node.setAttribute("rx", 1.5);
    } else {
      node.setAttribute("d", "M" + x + " " + (y - 5.4) + "L" + (x + 5.4) + " " + y +
        "L" + x + " " + (y + 5.4) + "L" + (x - 5.4) + " " + y + "Z");
    }
    if (scale && scale !== 1) node.setAttribute("transform", "translate(" + x + " " + y + ") scale(" + scale + ") translate(" + (-x) + " " + (-y) + ")");
    return node;
  }

  function drawTrends(plot, range, readings, period) {
    var width = plot.clientWidth;
    if (!width) return;
    var month = period === "month";
    var height = month ? 200 : 208;
    var pad = 4;
    var step = (width - pad * 2) / Math.max(1, readings.length - 1);
    var x = function (i) { return pad + i * step; };

    /* the lines: raw daily percent for the week, the EMA for the month */
    var series = TREND_MACROS.map(function (m, k) {
      return month ? trendEma(readings, k) : null;
    });
    var values = [];
    if (month) {
      series.forEach(function (pts) { pts.forEach(function (p) { values.push(p.pct); }); });
    } else {
      readings.forEach(function (r) {
        if (!r.done) return;
        r.ratios.forEach(function (v) { if (v !== null) values.push(v); });
      });
    }
    var scale = trendScale(values);
    var y = function (pct) { return height * (scale.hi - pct) / (scale.hi - scale.lo); };

    var svg = trendSvg("svg", { viewBox: "0 0 " + width + " " + (height + 6), width: width,
      height: height + 6, role: "img" });
    var i, k;

    /* the target rule, then the dotted guides */
    scale.ticks.forEach(function (t) {
      svg.appendChild(trendSvg("line", {
        class: "grid" + (t === 100 ? " target" : ""),
        x1: 0, y1: y(t), x2: width, y2: y(t)
      }));
    });

    if (!month) {
      /* today sits in a band, so it is clear which day is still running */
      var todayIndex = readings.findIndex(function (r) { return r.date === UI.todayISO(); });
      if (todayIndex >= 0) {
        svg.appendChild(trendSvg("rect", { class: "band", x: x(todayIndex) - step / 2, y: 0,
          width: step, height: height, rx: 10 }));
      }
    }

    var runs = month ? [readings.map(function (r, i) { return i; })] : trendRuns(readings);
    TREND_MACROS.forEach(function (m, kk) {
      var group = trendSvg("g", { class: "trend-series-group trend-" + m[0] });
      if (month) {
        var pts = series[kk];
        var d = "";
        var prev = null;
        pts.forEach(function (p) {
          var cx = x(p.i), cy = y(p.pct);
          if (prev === null) d = "M" + cx + " " + cy;
          else {
            var dx = cx - prev.x;
            d += "C" + (prev.x + dx * 0.4) + " " + prev.y + " " + (cx - dx * 0.4) + " " + cy + " " + cx + " " + cy;
          }
          prev = { x: cx, y: cy };
        });
        if (d) group.appendChild(trendSvg("path", { class: "trend-series", d: d }));
        if (pts.length) {
          var last = pts[pts.length - 1];
          group.appendChild(trendMarker(trendSvg, kk, x(last.i), y(last.pct), 0.9));
        }
      } else {
        trendRuns(readings).forEach(function (run) {
          var d = "", prev = null, only = run.length === 1;
          run.forEach(function (i) {
            var v = readings[i].ratios[kk];
            if (v === null) return;
            var cx = x(i), cy = y(v);
            if (prev === null) d = "M" + cx + " " + cy;
            else {
              var dx = cx - prev.x;
              d += "C" + (prev.x + dx * 0.4) + " " + prev.y + " " + (cx - dx * 0.4) + " " + cy + " " + cx + " " + cy;
            }
            prev = { x: cx, y: cy };
            group.appendChild(trendMarker(trendSvg, kk, cx, cy, 1));
            if (only) group.appendChild(trendMarker(trendSvg, kk, cx, cy, 0.01));
          });
          if (!only && d) group.appendChild(trendSvg("path", { class: "trend-series", d: d }));
        });
      }
      svg.appendChild(group);
    });

    /* a day with nothing logged is marked with dashes and the words, never by
       a gap the reader has to guess at */
    var gaps = [];
    readings.forEach(function (r, i) {
      if (r.future || r.tracked) return;
      var last = gaps[gaps.length - 1];
      if (!last || last[last.length - 1] !== i - 1) gaps.push([]);
      gaps[gaps.length - 1].push(i);
    });

    plot.innerHTML = "";
    plot.appendChild(svg);

    /* the y axis, in the gutter the plot leaves on the left */
    scale.ticks.forEach(function (t) {
      var label = UI.el("span", { class: "axis" + (t === 100 ? " target" : ""),
        style: "top:" + y(t) + "px", text: t + "%" });
      plot.appendChild(label);
    });

    /* the x axis */
    if (month) {
      var dates = UI.el("div", { class: "trend-dates" });
      readings.forEach(function (r, i) {
        var day = UI.parseISO(r.date).getDate();
        if (day !== 1 && day % 7 !== 0 && i !== readings.length - 1) return;
        var edge = i === 0 ? "first" : i === readings.length - 1 ? "last" : "";
        dates.appendChild(UI.el("span", {
          class: (r.date === UI.todayISO() ? "partial " : "") + edge,
          style: edge === "first" ? "left:0" : edge === "last" ? "right:0" : "left:" + x(i) + "px",
          text: String(day)
        }));
      });
      plot.appendChild(dates);
    } else {
      var days = UI.el("div", { class: "trend-days" });
      readings.forEach(function (r) {
        days.appendChild(UI.el("span", { class: r.date === UI.todayISO() ? "partial" : "",
          text: UI.DAY_NAMES[UI.parseISO(r.date).getDay()].slice(0, 3) }));
      });
      plot.appendChild(days);
    }

    gaps.forEach(function (run) {
      var label = UI.el("div", { class: "trend-missing",
        style: "left:" + x(run[0]) + "px;width:" + (run.length * step) + "px;top:" +
          y(scale.lo + (scale.hi - scale.lo) * 0.3) + "px" }, [
        UI.el("span", { class: "dashes" }, run.map(function () {
          return UI.el("i", { "aria-hidden": "true" });
        })),
        run.length * step > 78 ? UI.el("span", { class: "gap-text", text: "Not tracked" }) : null
      ]);
      plot.appendChild(label);
    });

    /* the date range under the plot, and the key for the month's smoothing */
    var first = UI.parseISO(readings[0].date), lastDay = UI.parseISO(readings[readings.length - 1].date);
    range.textContent = (month
      ? "1–" + lastDay.getDate() + " " + UI.MONTHS[lastDay.getMonth()] + " " + lastDay.getFullYear()
      : UI.shortDate(readings[0].date) + " – " + UI.shortDate(readings[readings.length - 1].date)) +
      (gaps.length ? " · dashes are not tracked" : "");
  }


  function lineButton(text, label, onclick) {
    return UI.el("button", { type: "button", class: "btn small", text: text,
      "aria-label": label, onclick: onclick });
  }

  function macroRow(label, eaten, target) {
    var ratio = target ? eaten / target : 0;
    var state = ratio > 1.02 ? "over" : ratio < 0.6 ? "under" : "";
    var left = Math.round((target || 0) - eaten);
    var bar = UI.el("div", { class: "bar", role: "progressbar", "aria-label": label + " progress",
      "aria-valuemin": "0", "aria-valuemax": String(Math.round(target || 0)),
      "aria-valuenow": String(Math.round(eaten || 0)),
      "aria-valuetext": label + " " + Math.round(eaten) + " of " + Math.round(target || 0) + " grams, " +
        Math.abs(left) + " grams " + (left < 0 ? "over" : "left") });
    bar.appendChild(UI.el("span", { class: state, style: "width:" + Math.max(0, Math.min(100, ratio * 100)).toFixed(1) + "%" }));
    return UI.el("div", { class: "macro" }, [
      UI.el("span", { class: "mk", text: label }),
      UI.el("span", { class: "mv", text: UI.num(eaten, 0) + " / " + UI.num(target, 0) + " g" }),
      bar
    ]);
  }

  /* The day's energy as one arc, with the number inside it. The arc is how much
     of the target is eaten; the number is what is left. */
  function energyArc(percent) {
    var NS = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", "orbit");
    svg.setAttribute("viewBox", "0 0 230 188");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    var value = Math.max(0, Math.min(100, percent));
    /* The eaten part is a light blue band inside a deep lapis rim. Against the
       light fill the rim is 5.7:1 and against the grey track 2.2:1, so the edge
       between eaten and left is a dark line rather than a soft colour change —
       the old fill-to-track step was only 2.6:1 and read as a blur. */
    var parts = value > 0.4
      ? [["track", null, 12], ["rim", value, 17], ["value", value, 12]]
      : [["track", null, 12]];
    parts.forEach(function (part) {
      var path = document.createElementNS(NS, "path");
      path.setAttribute("d", "M 43 157 A 84 84 0 1 1 187 157");
      path.setAttribute("fill", "none");
      path.setAttribute("stroke-width", String(part[2]));
      path.setAttribute("stroke-linecap", part[0] === "rim" ? "butt" : "round");
      path.setAttribute("class", part[0]);
      if (part[1] !== null) {
        path.setAttribute("pathLength", "100");
        path.setAttribute("stroke-dasharray", part[1].toFixed(1) + " 100");
      }
      svg.appendChild(path);
    });
    return svg;
  }

  /* --------------------------------------------------- logging an entry - */
  function quickCalories(date) {
    Numpad.open({
      title: "Quick kcal", label: "Calories", unit: "kilocalories",
      unitLabel: "kcal", initial: "",
      onCommit: function (value) {
        if (!value) return;
        Store.addItem(date, { name: "Quick kcal", kcal: value, protein: 0, fat: 0, carbs: 0,
          grams: null, micros: {} });
        view.focusLogged = true;
        renderToday();
        UI.say(Math.round(value) + " kilocalories added.");
      }
    });
  }

  /* The heart on the number pad works on the food or recipe being weighed. */
  function favOf(item, onChange) {
    return {
      name: item.name,
      isOn: function () { return Store.isFavourite(item); },
      toggle: function () { return Store.toggleFavourite(item); },
      onChange: onChange
    };
  }

  function pickGrams(date, food, onDone, initialGrams) {
    Numpad.open({
      title: food.name,
      label: "grams", unit: "grams", unitLabel: "grams",
      fav: favOf(food),
      initial: initialGrams ? String(initialGrams) : "",
      quick: [{ label: "+50", add: 50 }, { label: "+100", add: 100 }],
      commitLabel: "Log",
      preview: function (grams) {
        if (!grams) return "";
        var it = Store.macroFromFood(food, grams);
        return UI.num(it.kcal, 0) + " kcal · " + UI.num(it.protein, 0) + "p " +
          UI.num(it.fat, 0) + "f " + UI.num(it.carbs, 0) + "c";
      },
      onCommit: function (grams) {
        if (!grams) return;
        var item = Store.macroFromFood(food, grams);
        Store.addItem(date, item);
        view.focusLogged = true;
        if (view.tab === "today") renderToday();
        var sum = Store.daySummary(date);
        UI.say(Math.round(grams) + " grams of " + food.name + ", " + Math.round(item.kcal) +
          " kilocalories. " + UI.num(Math.abs(sum.remaining.kcal), 0) + " kilocalories " +
          (sum.remaining.kcal < 0 ? "over." : "left."));
        /* the food or product sheet that stayed open under the pad goes now */
        Sheet.dismissAll();
        onDone && onDone(item);
      }
    });
  }

  function editItem(date, item) {
    var body = UI.el("div", {});
    body.appendChild(UI.el("p", { class: "card-note", text: UI.num(item.kcal, 0) + " kcal · P" +
      UI.num(item.protein, 0) + " F" + UI.num(item.fat, 0) + " C" + UI.num(item.carbs, 0) +
      (item.grams ? " · " + UI.num(item.grams, 0) + " g" : "") }));
    var btns = UI.el("div", { class: "btns stack" }, [
      UI.el("button", { type: "button", class: "btn action wide", text: "Change grams",
        onclick: function () { Sheet.dismissAll(); changeGrams(date, item); } }),
      UI.el("button", { type: "button", class: "btn action wide", text: "Change time",
        onclick: function () { Sheet.dismissAll(); changeTime(date, item); } }),
      UI.el("button", { type: "button", class: "btn wide", text: "Remove",
        onclick: function () {
          Store.removeItem(date, item.id);
          Sheet.dismissAll();
          view.focusLogged = true;
          renderToday();
          UI.say("Removed " + item.name + ".");
        } }),
      UI.el("button", { type: "button", class: "btn wide", text: "Close",
        onclick: function () { Sheet.close(); } })
    ]);
    body.appendChild(btns);
    Sheet.show(item.name, body);
  }

  function changeGrams(date, item) {
    if (!item.grams) {
      UI.toast("That entry has no gram weight to change.", "warn");
      return;
    }
    var per100 = {};
    Store.MACRO_KEYS.forEach(function (k) { per100[k] = (item[k] || 0) / item.grams * 100; });
    Numpad.open({
      title: "Grams of " + item.name, label: "grams", unit: "grams", unitLabel: "grams",
      initial: String(item.grams),
      onCommit: function (grams) {
        var patch = { grams: grams };
        Store.MACRO_KEYS.forEach(function (k) { patch[k] = UI.round(per100[k] * grams / 100, k === "kcal" ? 1 : 2); });
        Store.updateItem(date, item.id, patch);
        view.focusLogged = true;
        renderToday();
        UI.say("Updated to " + Math.round(grams) + " grams.");
      }
    });
  }

  /* times are typed on the same pad: 1230 means 12:30 */
  function changeTime(date, item) {
    Numpad.open({
      title: "Time for " + item.name,
      help: "Four digits, so 1230 is 12:30. Press 0 then Done to clear it.",
      label: "time", unit: "time", unitLabel: "HHMM", initial: (item.time || "").replace(":", ""),
      onCommit: function (value) {
        var digits = String(Math.round(value)).replace(/\D/g, "");
        var time = "";
        if (digits.length === 4) time = digits.slice(0, 2) + ":" + digits.slice(2);
        else if (digits.length === 3) time = "0" + digits.slice(0, 1) + ":" + digits.slice(1);
        else if (String(value) === "0" || digits === "") time = "";
        else { UI.toast("Use four digits, like 1230 for 12:30.", "warn"); return; }
        Store.updateItem(date, item.id, { time: time });
        view.focusLogged = true;
        renderToday();
        UI.say(time ? "Time set to " + time : "Time cleared.");
      }
    });
  }

  /* ------------------------------------------------------- food picker -- */
  function openFoodPicker(date, onChoose) {
    var s = Store.get();
    var body = UI.el("div", {});
    var search = UI.el("input", { type: "search", placeholder: "Search my foods",
      "aria-label": "search my foods" });
    var results = UI.el("ul", { class: "rows" });
    var count = UI.el("p", { class: "card-note", role: "status" });
    body.appendChild(search);
    body.appendChild(results);
    body.appendChild(count);

    function draw() {
      var q = search.value.trim().toLowerCase();
      UI.clear(results);
      var recipes = onChoose ? [] : (s.recipes || []).filter(function (r) {
        return !q || r.name.toLowerCase().indexOf(q) !== -1;
      });
      recipes.forEach(function (recipe) {
        var one = Store.recipePortion(recipe);
        results.appendChild(UI.el("li", {}, [
          UI.el("div", {}, [
            UI.el("span", { class: "rname", text: recipe.name }),
            UI.el("div", { class: "rmeta", text: "recipe · 1 of " + recipe.servings + " portions · " +
              UI.num(one.kcal, 0) + " kcal · P" + UI.num(one.protein, 0) + " F" + UI.num(one.fat, 0) +
              " C" + UI.num(one.carbs, 0) })
          ]),
          UI.el("button", { type: "button", class: "btn action small", text: "Log",
            "aria-label": "log a portion of " + recipe.name,
            onclick: function () { portionPicker(date, recipe); } })
        ]));
      });
      var list = s.foods.filter(function (f) { return !q || f.name.toLowerCase().indexOf(q) !== -1; });
      list.slice(0, 40).forEach(function (food) {
        results.appendChild(foodRow(food, function () {
          if (onChoose) useIngredient(food, onChoose);
          else pickGrams(date, food);
        }));
      });
      count.textContent = (list.length + recipes.length) + " foods" +
        (list.length > 40 ? ", first 40 shown" : "");
      if (!list.length && !recipes.length) {
        results.appendChild(UI.el("li", {}, [UI.el("div", {}, [
          UI.el("span", { class: "rname", text: "Nothing matched" }),
          UI.el("div", { class: "rmeta", text: "Try a shorter word, or use Look up by name on the Foods tab." })
        ])]));
      }
    }
    search.addEventListener("input", draw);
    draw();
    var dialog = Sheet.show(onChoose ? "Pick an ingredient" : "Log food", body, { focusFirst: search });
    dialog.appendChild(UI.el("div", { class: "btns", style: "margin-top:.5rem" }, [
      UI.el("button", { type: "button", class: "btn wide", text: "Close",
        onclick: function () { Sheet.close(); } })
    ]));
  }

  function foodRow(food, onLog, onChange) {
    var kcal = food.per100.kcal;
    var meta = kcal === null || kcal === undefined
      ? "whole-recipe totals, no cooked weight recorded"
      : UI.num(kcal, 0) + " kcal · P" + UI.num(food.per100.protein, 1) +
        " F" + UI.num(food.per100.fat, 1) + " C" + UI.num(food.per100.carbs, 1) + " / 100 g";
    /* a food that came in from a recipe says so: the list mixes both, and the
       word is what tells them apart */
    return UI.el("li", {}, [
      UI.el("div", {}, [
        UI.el("span", { class: "rname", text: food.name }),
        kindMeta(food.source === "recipe" ? "recipe" : "food", meta)
      ]),
      UI.el("div", { class: "btns" }, [
        favouriteButton(food, onChange),
        UI.el("button", { type: "button", class: "btn action small", text: "Log",
          "aria-label": "log " + food.name, onclick: onLog })
      ])
    ]);
  }

  /* Everything that came from a recipe: the ones built here, with portions, and
     the ones imported from an export, which carry per-100 g numbers instead. */
  function importedRecipes() {
    return Store.get().foods.filter(function (f) { return f.source === "recipe"; });
  }

  /* A recipe reads like a food in the lists, with Log and Delete beside it. */
  function recipeRow(recipe, date, onChange) {
    var one = Store.recipePortion(recipe);
    return UI.el("li", {}, [
      UI.el("div", {}, [
        UI.el("span", { class: "rname", text: recipe.name }),
        kindMeta("recipe", "1 of " + recipe.servings + " portions · " +
          UI.num(one.kcal, 0) + " kcal · P" + UI.num(one.protein, 0) + " F" +
          UI.num(one.fat, 0) + " C" + UI.num(one.carbs, 0))
      ]),
      UI.el("div", { class: "btns" }, [
        favouriteButton(recipe, onChange),
        UI.el("button", { type: "button", class: "btn action small", text: "Log",
          "aria-label": "log a portion of " + recipe.name,
          onclick: function () { portionPicker(date, recipe); } }),
        UI.el("button", { type: "button", class: "btn small", text: "Delete",
          "aria-label": "delete " + recipe.name,
          onclick: function () {
            Store.removeRecipe(recipe.id);
            renderFoods();
            UI.say(recipe.name + " deleted.");
          } })
      ])
    ]);
  }

  /* The heart in a box: a favourite is a mark on the food or recipe itself. */
  function favouriteButton(item, onChange) {
    var on = Store.isFavourite(item);
    function label(state) {
      return state ? "remove " + item.name + " from favourites"
        : "make " + item.name + " a favourite";
    }
    var btn = UI.el("button", { type: "button", class: "btn icon fav small",
      text: on ? "♥" : "♡", "aria-pressed": on ? "true" : "false", "aria-label": label(on) });
    btn.addEventListener("click", function () {
      var now = Store.toggleFavourite(item);
      btn.textContent = now ? "♥" : "♡";
      btn.setAttribute("aria-pressed", now ? "true" : "false");
      btn.setAttribute("aria-label", label(now));
      UI.say(now ? item.name + " is a favourite." : item.name + " is no longer a favourite.");
      if (onChange) onChange(now);
    });
    return btn;
  }

  /* ---------------------------------------------------------- ingredients - */
  /* Weigh one ingredient and hand it back: no logging happens here. */
  function useIngredient(food, cb, initialGrams) {
    Numpad.open({
      title: food.name, help: "The grams you weighed.",
      label: "grams", unit: "grams", unitLabel: "grams",
      fav: favOf(food),
      initial: initialGrams ? String(initialGrams) : "",
      quick: [{ label: "+50", add: 50 }, { label: "+100", add: 100 }],
      commitLabel: "Add",
      preview: function (grams) {
        if (!grams) return "";
        var part = Store.partFromFood(food, grams);
        return UI.num(part.kcal, 0) + " kcal · " + UI.num(part.protein, 0) + "p " +
          UI.num(part.fat, 0) + "f " + UI.num(part.carbs, 0) + "c";
      },
      onCommit: function (grams) {
        if (!grams) return;
        cb(Store.partFromFood(food, grams));
      }
    });
  }

  function addIngredientFlow(cb) {
    var body = UI.el("div", {});
    body.appendChild(UI.el("div", { class: "btns stack" }, [
      UI.el("button", { type: "button", class: "btn action wide", text: "Search my foods",
        onclick: function () { openFoodPicker(null, cb); } }),
      UI.el("button", { type: "button", class: "btn soft wide", text: "Scan its label",
        onclick: function () { cameraFlow(null, "label", cb); } }),
      UI.el("button", { type: "button", class: "btn soft wide", text: "Scan its barcode",
        onclick: function () { scanBarcodeFlow(null, cb); } }),
      UI.el("button", { type: "button", class: "btn soft wide", text: "Look up by name",
        onclick: function () { lookUpFlow(null, cb); } }),
      UI.el("button", { type: "button", class: "btn wide", text: "Cancel",
        onclick: function () { Sheet.close(); } })
    ]));
    Sheet.show("Add ingredient", body, { help: "Weighed once, used in the recipe." });
  }

  /* ------------------------------------------------------------- recipes - */
  function newRecipeFlow() {
    var body = UI.el("div", {});
    var name = UI.el("input", { type: "text", placeholder: "for example: pasta with pesto",
      "aria-label": "recipe name" });
    body.appendChild(UI.el("label", { class: "fld" }, [name]));
    var go = UI.el("button", { type: "button", class: "btn action", text: "Next" });
    go.addEventListener("click", function () {
      var title = name.value.trim();
      if (!title) { UI.toast("A name first.", "warn"); return; }
      Sheet.dismissAll();
      Numpad.open({
        title: "How many portions?", help: "How many dinners this makes. You can log a single portion later.",
        label: "portions", unit: "portions", unitLabel: "portions", initial: "",
        onCommit: function (servings) {
          if (!servings) return;
          recipeBuilder(title, Math.max(1, Math.round(servings)));
        }
      });
    });
    body.appendChild(UI.el("div", { class: "btns", style: "margin-top:.5rem" }, [go,
      UI.el("button", { type: "button", class: "btn", text: "Cancel", onclick: function () { Sheet.close(); } })]));
    Sheet.show("New recipe", body, { focusFirst: name, help: "Name it, then add what you weighed." });
  }

  function recipeBuilder(title, servings) {
    var parts = [];
    var body = UI.el("div", {});
    var totalsLine = UI.el("p", { class: "card-note" });
    var list = UI.el("ul", { class: "rows" });
    var add = UI.el("button", { type: "button", class: "btn soft wide", text: "+ Add ingredient" });
    var save = UI.el("button", { type: "button", class: "btn action wide", text: "Save recipe" });

    function redraw() {
      var recipe = { name: title, servings: servings, parts: parts };
      var total = Store.recipeTotals(recipe);
      var one = Store.recipePortion(recipe);
      totalsLine.textContent = "Total " + UI.num(total.kcal, 0) + " kcal · " + UI.num(total.grams, 0) +
        " g · " + servings + " portions · " + UI.num(one.kcal, 0) + " kcal per portion";
      UI.clear(list);
      parts.forEach(function (part, i) {
        list.appendChild(UI.el("li", {}, [
          UI.el("div", {}, [
            UI.el("span", { class: "rname", text: part.name }),
            UI.el("div", { class: "rmeta", text: UI.num(part.grams, 0) + " g · " + UI.num(part.kcal, 0) +
              " kcal · P" + UI.num(part.protein, 0) + " F" + UI.num(part.fat, 0) + " C" + UI.num(part.carbs, 0) })
          ]),
          UI.el("button", { type: "button", class: "btn line small", text: "Remove",
            "aria-label": "remove " + part.name,
            onclick: function () { parts.splice(i, 1); redraw(); } })
        ]));
      });
      if (!parts.length) {
        list.appendChild(UI.el("li", {}, [UI.el("div", {}, [
          UI.el("span", { class: "rname", text: "No ingredients yet" }),
          UI.el("div", { class: "rmeta", text: "Press + Add ingredient" })
        ])]));
      }
    }

    add.addEventListener("click", function () {
      addIngredientFlow(function (part) {
        parts.push(part);
        UI.say(part.name + " added, " + Math.round(part.grams) + " grams.");
        Sheet.dismissAll();
        recipeBuilderAgain();
      });
    });
    save.addEventListener("click", function () {
      if (!parts.length) { UI.toast("Add at least one ingredient.", "warn"); return; }
      var recipe = Store.addRecipe({ name: title, servings: servings, parts: parts });
      var one = Store.recipePortion(recipe);
      Sheet.dismissAll();
      render();
      UI.say(recipe.name + " saved, " + UI.num(one.kcal, 0) + " kilocalories per portion.");
      UI.toast("Saved " + recipe.name);
    });

    function build() {
      UI.clear(body);
      body.appendChild(totalsLine);
      body.appendChild(list);
      body.appendChild(UI.el("div", { class: "btns stack", style: "margin-top:.4rem" }, [
        add, save,
        UI.el("button", { type: "button", class: "btn wide", text: "Cancel", onclick: function () { Sheet.close(); } })
      ]));
      redraw();
    }
    var reopen = function () {
      build();
      Sheet.show(title, body, { help: servings + " portions. Add every ingredient you weighed." });
    };
    function recipeBuilderAgain() { reopen(); }
    reopen();
  }

  /* Logging a recipe logs one portion unless you say otherwise. */
  function portionPicker(date, recipe) {
    var one = Store.recipePortion(recipe);
    Numpad.open({
      title: recipe.name,
      help: "Portions. " + UI.num(one.kcal, 0) + " kcal each.",
      label: "portions", unit: "portions", unitLabel: "portions", initial: "",
      fav: favOf(recipe),
      commitLabel: "Log",
      preview: function (n) {
        var count = Math.max(1, Math.round(n || 1));
        return UI.num(one.kcal * count, 0) + " kcal · " + UI.num(one.protein * count, 0) + "p " +
          UI.num(one.fat * count, 0) + "f " + UI.num(one.carbs * count, 0) + "c";
      },
      onCommit: function (portions) {
        var n = Math.max(1, Math.round(portions || 1));
        Store.logRecipe(date, recipe, n);
        view.focusLogged = true;
        Sheet.dismissAll();
        if (view.tab === "today") renderToday(); else render();
        var sum = Store.daySummary(date);
        UI.say(recipe.name + ", " + n + (n === 1 ? " portion, " : " portions, ") +
          Math.round(one.kcal * n) + " kilocalories. " + UI.num(Math.abs(sum.remaining.kcal), 0) +
          " kilocalories " + (sum.remaining.kcal < 0 ? "over." : "left."));
      }
    });
  }

  /* =============================================================== FOODS == */
  /* One library, three views — Favourites, Recipes, Foods — with the ways to
     add more pinned in the dock, so they never sink below a long list. A
     favourite can be a recipe or a food, and each row says which it is. */
  function renderFoods() {
    var panel = UI.clear(UI.$("#panel-foods"));
    var date = view.date;
    var s = Store.get();
    var kind = view.libraryKind === "recipes" ? "recipes"
      : view.libraryKind === "foods" ? "foods" : "favourites";
    view.libraryKind = kind;

    panel.appendChild(UI.el("div", { class: "library-head" }, [
      UI.el("p", { class: "eyebrow", text: "Your library" }),
      UI.el("h2", { class: "library-title", text: "Foods" }),
      UI.el("p", { class: "card-note", text: (s.foods.length - importedRecipes().length) + " foods · " +
        ((s.recipes || []).length + importedRecipes().length) + " recipes" })
    ]));

    var search = UI.el("input", { type: "search", placeholder: "Search foods and recipes",
      "aria-label": "search foods and recipes", value: view.foodsQuery || "" });
    panel.appendChild(UI.el("div", { class: "library-search" }, [search]));

    /* the three views, Favourites first because that is what gets logged most */
    var seg = UI.el("div", { class: "library-seg", role: "group", "aria-label": "Library view" });
    [["favourites", "Favourites"], ["recipes", "Recipes"], ["foods", "Foods"]].forEach(function (pair) {
      var b = UI.el("button", { type: "button", class: "btn", text: pair[1],
        "aria-pressed": kind === pair[0] ? "true" : "false" });
      b.addEventListener("click", function () {
        view.libraryKind = pair[0];
        renderFoods();
        UI.say("Showing " + pair[1].toLowerCase() + ".");
      });
      seg.appendChild(b);
    });
    panel.appendChild(seg);

    var results = UI.el("ul", { class: "rows" });
    var count = UI.el("p", { class: "card-note", role: "status" });
    panel.appendChild(results);
    panel.appendChild(count);

    /* a heart pressed in any list redraws the lists, not the whole tab */
    function redraw() { draw(); }

    function empty(name, note) {
      results.appendChild(UI.el("li", {}, [UI.el("div", {}, [
        UI.el("span", { class: "rname", text: name }),
        UI.el("div", { class: "rmeta", text: note })
      ])]));
    }

    function draw() {
      var q = search.value.trim().toLowerCase();
      view.foodsQuery = search.value;
      UI.clear(results);

      if (kind === "favourites") {
        var f = Store.favourites();
        var saved = f.recipes.length + f.foods.length;
        f.recipes.forEach(function (recipe) {
          if (!q || recipe.name.toLowerCase().indexOf(q) !== -1) {
            results.appendChild(recipeRow(recipe, date, redraw));
          }
        });
        f.foods.forEach(function (food) {
          if (!q || food.name.toLowerCase().indexOf(q) !== -1) {
            results.appendChild(foodRow(food, function () { pickGrams(date, food); }, redraw));
          }
        });
        count.textContent = saved + " saved · recipes and foods";
        if (!saved) {
          empty("Nothing saved yet",
            "Press the heart beside a food or a recipe, and it waits here.");
        } else if (!results.children.length) {
          empty("Nothing matched", "No favourite matches “" + search.value.trim() + "”.");
        }
        return;
      }

      if (kind === "recipes") {
        var built = (s.recipes || []).filter(function (r) {
          return !q || r.name.toLowerCase().indexOf(q) !== -1;
        });
        var imported = importedRecipes().filter(function (f) {
          return !q || f.name.toLowerCase().indexOf(q) !== -1;
        });
        var total = built.length + imported.length;
        built.forEach(function (recipe) { results.appendChild(recipeRow(recipe, date, redraw)); });
        imported.slice(0, 120).forEach(function (food) {
          results.appendChild(foodRow(food, function () { pickGrams(date, food); }, redraw));
        });
        count.textContent = total === 1 ? "1 recipe" : total + " recipes";
        if (!total) {
          empty("No recipes yet",
            "Weigh what you cooked once, then log a portion whenever you eat it.");
        }
        return;
      }

      /* Foods: the ones logged recently when there is no query, matches when
         there is. */
      if (!q) {
        var recent = Store.recentFoods(8);
        count.textContent = recent.length ? "Recently logged"
          : "Start typing to search";
        recent.forEach(function (r) {
          var food = findFood(r.name);
          var li = UI.el("li", {}, [
            UI.el("div", {}, [
              UI.el("span", { class: "rname", text: r.name }),
              kindMeta("food", UI.num(r.grams, 0) + " g last time · " + UI.shortDate(r.date))
            ])
          ]);
          if (food) {
            li.appendChild(UI.el("button", { type: "button", class: "btn action small", text: "Log",
              "aria-label": "log " + r.name, onclick: function () { pickGrams(date, food); } }));
          }
          results.appendChild(li);
        });
        if (!recent.length) {
          if (!s.foods.length) {
            empty("No foods saved yet",
              "Scan a barcode, look one up by name, or add it per 100 g from the bar below.");
          } else {
            empty("Nothing logged recently",
              "Start typing to search the " + s.foods.length +
              " saved foods, or pick from Favourites and Recipes.");
          }
        }
        return;
      }
      var list = s.foods.filter(function (f) { return f.name.toLowerCase().indexOf(q) !== -1; });
      list.slice(0, 60).forEach(function (food) {
        results.appendChild(foodRow(food, function () { pickGrams(date, food); }, redraw));
      });
      count.textContent = list.length + " of " + s.foods.length + " foods match";
      if (!list.length) {
        empty("Nothing matched",
          "Try Scan a barcode, or New food per 100 g from the bar below.");
      }
    }
    search.addEventListener("input", draw);
    draw();

    /* the pinned dock: the yellow scan action, then the round extras */
    var scan = UI.el("button", { type: "button", class: "scan", "aria-label": "Scan a barcode",
      onclick: function () { scanBarcodeFlow(date); } }, [
      svgIcon("i-scan"),
      UI.el("span", { class: "lbl" }, [
        UI.el("span", { class: "lbl-long", text: "Scan barcode" }),
        UI.el("span", { class: "lbl-short", text: "Scan" })
      ])
    ]);
    paintDock([
      scan,
      UI.el("button", { type: "button", class: "round", "aria-label": "New recipe",
        onclick: function () { newRecipeFlow(); } }, [svgIcon("i-recipe")]),
      UI.el("button", { type: "button", class: "round soft",
        "aria-label": "New food from a photo, a meal or a nutrition label",
        onclick: function () { aiPhotoFlow(date); } }, [svgIcon("i-camera")]),
      UI.el("button", { type: "button", class: "round", "aria-label": "More ways to add",
        "aria-haspopup": "dialog", onclick: function () { moreWaysSheet(date); } }, [svgIcon("i-more")])
    ], { capsule: true, label: "Add to library" });

    refreshHeader();
  }

  function findFood(name) {
    var found = null;
    Store.get().foods.forEach(function (f) {
      if (!found && f.name.toLowerCase() === String(name).toLowerCase()) found = f;
    });
    return found;
  }

  function lookUpFlow(date, onChoose) {
    var s = Store.get();
    var body = UI.el("div", {});
    var name = UI.el("input", { type: "text", placeholder: "for example: skyr 4% fat",
      "aria-label": "food name to look up" });
    var status = UI.el("p", { class: "card-note", role: "status",
      text: AI.ready() ? "The model estimates per 100 g. Check the numbers before saving."
        : "Needs an OpenRouter key in Settings." });
    var go = UI.el("button", { type: "button", class: "btn action", text: "Look up" });
    body.appendChild(UI.el("label", { class: "fld" }, [name]));
    body.appendChild(UI.el("div", { class: "btns" }, [go,
      UI.el("button", { type: "button", class: "btn", text: "Close", onclick: function () { Sheet.close(); } })]));
    body.appendChild(status);
    go.addEventListener("click", function () {
      if (!name.value.trim()) return;
      status.textContent = "Asking…";
      UI.say("Looking up " + name.value);
      AI.lookUpFood(name.value).then(function (found) {
        var food = {
          name: found.name, source: "lookup", per100: found.per100,
          hasMicros: found.per100.fiber !== null,
          kcalPerG: (found.per100.kcal || 0) / 100,
          note: found.note, confidence: found.confidence
        };
        s.foods.push(food);
        Store.save();
        Sheet.dismissAll();
        UI.say(found.name + ", " + Math.round(found.per100.kcal) + " kilocalories per 100 grams, confidence " +
          found.confidence + ".");
        if (onChoose) useIngredient(food, onChoose);
        else pickGrams(date, food);
      }).catch(function (err) {
        status.textContent = "Failed: " + err.message;
        UI.say("That lookup failed. " + err.message);
      });
    });
    Sheet.show("Look up a food", body, { focusFirst: name });
  }

  function customFoodFlow(date) {
    var s = Store.get();
    var fields = { kcal: "", protein: "", fat: "", carbs: "" };
    var body = UI.el("div", {});
    var name = UI.el("input", { type: "text", placeholder: "name", "aria-label": "food name" });
    body.appendChild(UI.el("label", { class: "fld" }, [name]));
    var grid = UI.el("div", { class: "btns" });
    ["kcal", "protein", "fat", "carbs"].forEach(function (k) {
      var b = UI.el("button", { type: "button", class: "btn line",
        text: k === "kcal" ? "kcal: not set" : k + " g: not set", "aria-label": "set " + k });
      b.addEventListener("click", function () {
        Numpad.open({
          title: k + " per 100 g", label: k, unit: k === "kcal" ? "kilocalories" : "grams",
          unitLabel: k === "kcal" ? "kcal" : "g", initial: String(fields[k] || ""),
          onCommit: function (v) {
            fields[k] = v;
            b.textContent = (k === "kcal" ? "kcal: " + v : k + " g: " + v);
            b.setAttribute("aria-label", "set " + k + ", currently " + v);
          }
        });
      });
      grid.appendChild(b);
    });
    body.appendChild(grid);
    var save = UI.el("button", { type: "button", class: "btn action", text: "Save food" });
    save.addEventListener("click", function () {
      if (!name.value.trim() || !fields.kcal) { UI.toast("A name and kcal are needed.", "warn"); return; }
      var food = {
        name: name.value.trim(), source: "custom",
        per100: { kcal: Number(fields.kcal), protein: Number(fields.protein) || 0,
          fat: Number(fields.fat) || 0, carbs: Number(fields.carbs) || 0, fiber: null },
        hasMicros: false, kcalPerG: Number(fields.kcal) / 100
      };
      s.foods.push(food);
      Store.save();
      Sheet.dismissAll();
      UI.say(food.name + " saved.");
      pickGrams(date, food);
    });
    body.appendChild(UI.el("div", { class: "btns", style: "margin-top:.5rem" }, [save,
      UI.el("button", { type: "button", class: "btn", text: "Close", onclick: function () { Sheet.close(); } })]));
    Sheet.show("New food per 100 g", body, { focusFirst: name });
  }

  /* --------------------------------------------------------------- photo - */
  /* One pill for the model's eye. A meal and a nutrition label are read by
     different instructions, so the sheet asks which one the photo shows before
     the camera opens. */
  function aiPhotoFlow(date) {
    var ready = AI.ready();
    var body = UI.el("div", {});
    body.appendChild(UI.el("p", { class: "card-note", role: "status",
      text: ready ? "Which is in the photo?" : "Needs an OpenRouter key in Settings." }));
    var meal = UI.el("button", { type: "button", class: "btn action wide", text: "A meal",
      "aria-label": "photo of a meal",
      onclick: function () { Sheet.close(); cameraFlow(date, "food"); } });
    var label = UI.el("button", { type: "button", class: "btn soft wide", text: "A nutrition label",
      "aria-label": "photo of a nutrition label",
      onclick: function () { Sheet.close(); cameraFlow(date, "label"); } });
    body.appendChild(UI.el("div", { class: "btns stack" }, [
      meal, label,
      UI.el("button", { type: "button", class: "btn wide", text: "Cancel",
        onclick: function () { Sheet.close(); } })
    ]));
    Sheet.show("AI photo", body, {
      focusFirst: ready ? meal : label,
      help: "A meal gives foods and their grams; a label gives the printed numbers per 100 g."
    });
  }

  /* Opening the camera directly: a file input that asks for capture makes the
     WebView launch the camera app, and the shell gives it a file to write to. */
  function cameraFlow(date, kind, onChoose) {
    var input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.setAttribute("capture", "environment");
    input.style.display = "none";
    UI.doc.body.appendChild(input);
    var done = false;
    input.addEventListener("change", function () {
      done = true;
      var file = input.files && input.files[0];
      if (input.parentNode) input.parentNode.removeChild(input);
      if (!file) return;
      if (kind === "barcode") { handleBarcodePhoto(file, date, onChoose); return; }
      sendPhoto(file, date, kind, onChoose);
    });
    /* if the shot is cancelled nothing fires, so tidy up on the next focus */
    window.addEventListener("focus", function once() {
      window.removeEventListener("focus", once);
      window.setTimeout(function () {
        if (done) return;
        if (input.parentNode) input.parentNode.removeChild(input);
        if (kind === "barcode") {
          showBarcodeEntry(date, "No photo taken. Try again, or type the number under the barcode.", onChoose);
        } else {
          UI.say("No photo taken.");
        }
      }, 1200);
    });
    input.click();
  }

  /* Resize, then hand the picture to the model and show what came back. */
  function sendPhoto(file, date, kind, onChoose) {
    var status = UI.toast("Reading the photo…");
    shrinkImage(file, 1280).then(function (dataUrl) {
      var p = kind === "label" ? AI.readLabel(dataUrl) : AI.analyseFoodPhoto(dataUrl);
      return p.then(function (result) {
        if (kind === "label") labelResult(date, result, onChoose);
        else foodPhotoResult(date, result);
      });
    }).catch(function (err) {
      UI.toast("AI request failed: " + err.message, "warn");
      UI.say("The A I request failed. " + err.message);
    });
  }

  function photoFlow(date, kind, onChoose) {
    var body = UI.el("div", {});
    var status = UI.el("p", { class: "card-note", role: "status", text: "Nothing sent yet." });
    var input = UI.el("input", { type: "file", accept: "image/*", capture: "environment",
      "aria-label": kind === "label" ? "choose a photo of the nutrition label" : "choose a photo of the meal" });
    var preview = UI.el("div", {});
    var analyse = UI.el("button", { type: "button", class: "btn action", text: "Analyse", disabled: true });
    body.appendChild(UI.el("label", { class: "fld" }, [input]));
    body.appendChild(UI.el("div", { class: "btns" }, [analyse,
      UI.el("button", { type: "button", class: "btn", text: "Close", onclick: function () { Sheet.close(); } })]));
    body.appendChild(status);
    body.appendChild(preview);
    Sheet.show(kind === "label" ? "Nutrition label" : "Photo of the meal", body, {
      help: AI.ready() ? "Model: " + Store.get().settings.ai.visionModel : "Needs an OpenRouter key in Settings.",
      focusFirst: input
    });

    var dataUrl = null;
    input.addEventListener("change", function () {
      var file = input.files && input.files[0];
      if (!file) return;
      status.textContent = "Preparing…";
      shrinkImage(file, 1280).then(function (url) {
        dataUrl = url;
        UI.clear(preview);
        preview.appendChild(UI.el("img", { src: url, alt: "the photo you chose",
          style: "max-width:100%;border-radius:8px;border:2px solid var(--border)" }));
        analyse.disabled = false;
        status.textContent = "Ready. Press Analyse.";
        UI.say("Photo ready.");
      }).catch(function (e) { status.textContent = "Could not read that image: " + e.message; });
    });

    analyse.addEventListener("click", function () {
      if (!dataUrl) return;
      analyse.disabled = true;
      status.textContent = "Sending…";
      var p = kind === "label" ? AI.readLabel(dataUrl) : AI.analyseFoodPhoto(dataUrl);
      p.then(function (result) {
        status.textContent = "Answer received.";
        if (kind === "label") labelResult(date, result, onChoose);
        else foodPhotoResult(date, result);
      }).catch(function (err) {
        status.textContent = "Failed: " + err.message;
        UI.toast("AI request failed: " + err.message, "warn");
        UI.say("The A I request failed. " + err.message);
        analyse.disabled = false;
      });
    });
  }

  function shrinkImage(file, maxEdge) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error("could not read the file")); };
      reader.onload = function () {
        var img = new Image();
        img.onerror = function () { reject(new Error("not an image")); };
        img.onload = function () {
          var scale = Math.min(1, maxEdge / Math.max(img.width, img.height));
          var canvas = document.createElement("canvas");
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
          try { resolve(canvas.toDataURL("image/jpeg", 0.82)); } catch (e) { reject(e); }
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function foodPhotoResult(date, items) {
    var body = UI.el("div", {});
    var fromScale = items.some(function (it) { return it.fromScale; });
    if (fromScale) {
      body.appendChild(UI.el("p", { class: "card-note", role: "status",
        text: "The weight came from the scale in the photo, not from an estimate." }));
    }
    var rows = UI.el("ul", { class: "rows" });
    var chosen = items.slice();
    function draw() {
      UI.clear(rows);
      chosen.forEach(function (it, i) {
        var kcal = it.per100.kcal === null ? null : it.per100.kcal * it.grams / 100;
        rows.appendChild(UI.el("li", {}, [
          UI.el("div", {}, [
            UI.el("span", { class: "rname", text: it.name }),
            UI.el("div", { class: "rmeta", text: UI.num(it.grams, 0) + " g" +
              (it.fromScale ? " from the scale" : "") + " · " +
              (kcal === null ? "kcal unknown" : UI.num(kcal, 0) + " kcal") + " · " + it.confidence })
          ]),
          UI.el("div", { class: "btns" }, [
            UI.el("button", { type: "button", class: "btn line small", text: "Grams",
              "aria-label": "change grams for " + it.name,
              onclick: function () {
                Numpad.open({ title: it.name, label: "grams", unit: "grams", unitLabel: "grams",
                  initial: String(it.grams),
                  onCommit: function (g) { chosen[i].grams = g; chosen[i].fromScale = false; draw(); } });
              } }),
            UI.el("button", { type: "button", class: "btn small", text: "Drop",
              "aria-label": "drop " + it.name,
              onclick: function () { chosen.splice(i, 1); draw(); } })
          ])
        ]));
      });
    }
    draw();
    body.appendChild(rows);
    var addAll = UI.el("button", { type: "button", class: "btn action", text: "Add all" });
    addAll.addEventListener("click", function () {
      chosen.forEach(function (it) {
        Store.addItem(date, Store.macroFromFood({
          name: it.name, source: "photo", kcalPerG: (it.per100.kcal || 0) / 100, per100: it.per100
        }, it.grams));
      });
      Sheet.close();
      view.focusLogged = true;
      render();
      UI.say("Added " + chosen.length + (chosen.length === 1 ? " item" : " items") +
        " from the photo, " + UI.num(chosen.reduce(function (a, it) { return a + it.grams; }, 0), 0) +
        " grams" + (fromScale ? ", weighed on the scale in the picture." : "."));
    });
    body.appendChild(UI.el("div", { class: "btns", style: "margin-top:.5rem" }, [addAll,
      UI.el("button", { type: "button", class: "btn", text: "Cancel", onclick: function () { Sheet.close(); } })]));
    Sheet.dismissAll();
    Sheet.show("Found in the photo", body);
  }

  var NUTRIENT_LABELS = {
    kcal: "Energy (kcal)", protein: "Protein (g)", fat: "Fat (g)", carbs: "Carbs (g)",
    fiber: "Fibre (g)", sugars: "Sugars (g)", satFat: "Saturated fat (g)", sodium: "Sodium (mg)",
    potassium: "Potassium (mg)", calcium: "Calcium (mg)", iron: "Iron (mg)",
    magnesium: "Magnesium (mg)", zinc: "Zinc (mg)", vitA: "Vitamin A (mcg)",
    vitC: "Vitamin C (mg)", vitD: "Vitamin D (mcg)", vitE: "Vitamin E (mg)",
    vitK: "Vitamin K (mcg)", b12: "Vitamin B12 (mcg)", folate: "Folate (mcg)",
    omega3: "Omega 3 (g)", cholesterol: "Cholesterol (mg)"
  };
  var NUTRIENT_ORDER = ["kcal", "protein", "fat", "carbs", "fiber", "sugars", "satFat",
    "sodium", "potassium", "calcium", "iron", "magnesium", "zinc", "vitA", "vitC",
    "vitD", "vitE", "vitK", "b12", "folate", "omega3", "cholesterol"];

  function nutrientTable(per100) {
    var table = UI.el("table", { class: "data" }, [UI.el("caption", { text: "Per 100 g" })]);
    table.appendChild(UI.el("thead", {}, [UI.el("tr", {}, [UI.el("th", { text: "Nutrient" }),
      UI.el("th", { class: "num", text: "Per 100 g" })])]));
    var tbody = UI.el("tbody");
    NUTRIENT_ORDER.forEach(function (k) {
      var v = per100[k];
      if (v === null || v === undefined) return;
      tbody.appendChild(UI.el("tr", {}, [UI.el("th", { text: NUTRIENT_LABELS[k] }),
        UI.el("td", { class: "num", text: String(v) })]));
    });
    table.appendChild(tbody);
    return table;
  }

  function labelResult(date, result, onChoose) {
    var per100 = result.per100;
    var body = UI.el("div", {});
    var nameInput = UI.el("input", { type: "text", value: result.name, "aria-label": "product name" });
    body.appendChild(UI.el("label", { class: "fld" }, [nameInput]));
    body.appendChild(nutrientTable(per100));
    function makeFood() {
      return { name: nameInput.value.trim() || result.name, source: "label", per100: per100,
        hasMicros: Store.MICRO_KEYS.some(function (k) { return per100[k] !== null && per100[k] !== undefined; }),
        kcalPerG: (per100.kcal || 0) / 100 };
    }
    var logNow = UI.el("button", { type: "button", class: "btn action",
      text: onChoose ? "Use in the recipe" : "Save and log" });
    logNow.addEventListener("click", function () {
      var food = makeFood();
      Store.get().foods.push(food);
      Store.save();
      if (onChoose) useIngredient(food, onChoose);
      else pickGrams(date, food);
    });
    var saveOnly = UI.el("button", { type: "button", class: "btn line", text: "Save only" });
    saveOnly.addEventListener("click", function () {
      var food = makeFood();
      Store.get().foods.push(food);
      Store.save();
      Sheet.close();
      UI.say(food.name + " saved.");
    });
    body.appendChild(UI.el("div", { class: "btns", style: "margin-top:.5rem" }, [logNow, saveOnly,
      UI.el("button", { type: "button", class: "btn", text: "Cancel", onclick: function () { Sheet.close(); } })]));
    Sheet.dismissAll();
    Sheet.show("Label read", body);
  }

  /* ------------------------------------------------------------- barcode -- */
  var pendingScan = null;

  /* The system camera app is the fallback when a live preview cannot start. */
  function barcodePhotoFlow(date, onChoose) {
    cameraFlow(date, "barcode", onChoose);
  }

  function scanBarcodeFlow(date, onChoose) {
    /* On the phone the shell owns a camera screen that reads the code from the
       live preview and answers through onScanResult(); the browser falls back
       to the camera this page can drive itself. */
    if (native("startScan")) {
      pendingScan = { date: date, onChoose: onChoose || null };
      var started = false;
      try { started = String(window.AndroidApp.startScan()) === "ok"; } catch (e) { started = false; }
      if (started) {
        UI.say("Camera open. Point it at the barcode or QR code.");
        return;
      }
      pendingScan = null;
    }
    liveOrPhotoScan(date, onChoose);
  }

  /* The camera this page can drive itself: a live preview where the browser
     allows one, otherwise the system camera and a photo. On the phone this is
     the fallback for a camera screen that would not open. */
  function liveOrPhotoScan(date, onChoose) {
    var canDecode = !!(window.AndroidApp && typeof window.AndroidApp.decodeImageBase64 === "function") ||
      Barcode.canDetect();
    var canStream = !!(navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === "function");
    if (!canDecode || !canStream) {
      barcodePhotoFlow(date, onChoose);
      return;
    }
    startLiveScanner(date, onChoose);
  }

  /* The shell's camera screen sends its raw payload back here. */
  function onScanResult(raw, missingPermission, failed) {
    var ctx = pendingScan;
    pendingScan = null;
    var date = ctx && ctx.date ? ctx.date : (view.date || UI.todayISO());
    var onChoose = ctx ? ctx.onChoose : null;
    if (failed) {
      /* The camera screen never opened: use the one the page can drive. */
      UI.say("The camera screen did not open.");
      liveOrPhotoScan(date, onChoose);
      return;
    }
    var text = String(raw === null || raw === undefined ? "" : raw).trim();
    var code = text ? Barcode.extractCode(text) : "";
    if (code) {
      beginBarcodeLookup(code, date, onChoose, false);
      return;
    }
    var message;
    if (missingPermission) {
      message = "Camera access was refused. Allow Camera for Akko Fakko in Android settings, or type the number under the barcode.";
    } else if (text) {
      message = "That QR code holds a web link or text, not a product number. Try the barcode on the package, or type the number under it.";
    } else {
      message = "No barcode or product QR code was read. Try again, or type the number under the barcode.";
    }
    showBarcodeEntry(date, message, onChoose);
  }

  /* Live preview: frames are decoded about three times a second and the code
     is accepted without pressing a shutter button. */
  function startLiveScanner(date, onChoose) {
    var DEFAULT = "Point the camera at the barcode or QR code. It reads automatically.";
    var stream = null;
    var timer = null;
    var closed = false;
    var lastRaw = "";
    var lastWarn = "";
    var video = UI.el("video", { class: "scanner-video", autoplay: true, muted: true,
      playsinline: true, "aria-hidden": "true" });
    try { video.muted = true; video.playsInline = true; } catch (e) { }
    var status = UI.el("p", { class: "card-note scanner-status", role: "status", tabindex: "-1",
      text: DEFAULT });
    var canvas = document.createElement("canvas");
    var ctx = canvas.getContext("2d");

    function stopStream(s) {
      if (!s) return;
      try { s.getTracks().forEach(function (t) { t.stop(); }); } catch (e) { }
    }
    function cleanup() {
      closed = true;
      if (timer) { window.clearTimeout(timer); timer = null; }
      stopStream(stream);
      stream = null;
      try { video.pause(); video.srcObject = null; } catch (e) { }
    }
    function setStatus(text) {
      if (status.textContent !== text) status.textContent = text;
    }
    function schedule(ms) {
      if (closed) return;
      timer = window.setTimeout(tick, ms === undefined ? 320 : ms);
    }
    function found(code) {
      if (closed) return;
      Sheet.close();
      if (!closed) cleanup();
      beginBarcodeLookup(code, date, onChoose, false);
    }
    function handleRaw(raw) {
      if (closed) return false;
      raw = String(raw === null || raw === undefined ? "" : raw).trim();
      if (!raw) return false;
      var code = Barcode.extractCode(raw);
      if (code) { found(code); return true; }
      if (raw !== lastRaw) {
        lastRaw = raw;
        var warn = "That QR code is a web link or has no product number. Try the barcode on the package.";
        setStatus(warn);
        if (lastWarn !== warn) lastWarn = warn;
      }
      return false;
    }
    function tick() {
      timer = null;
      if (closed) return;
      if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
        schedule(300);
        return;
      }
      var vw = video.videoWidth, vh = video.videoHeight;
      var scale = Math.min(1, 1024 / Math.max(vw, vh));
      var w = Math.max(1, Math.round(vw * scale)), h = Math.max(1, Math.round(vh * scale));
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      try { ctx.drawImage(video, 0, 0, w, h); } catch (e) { schedule(400); return; }
      if (window.AndroidApp && typeof window.AndroidApp.decodeImageBase64 === "function") {
        var raw = "";
        try {
          raw = String(window.AndroidApp.decodeImageBase64(
            canvas.toDataURL("image/jpeg", 0.75)) || "");
        } catch (e) { raw = ""; }
        if (!handleRaw(raw)) schedule(300);
        return;
      }
      if (Barcode.canDetect()) {
        Barcode.detectSource(canvas).then(function (res) {
          if (closed) return;
          if (!handleRaw(res && res.text ? res.text : "")) schedule(300);
        }, function () {
          if (!closed) schedule(400);
        });
        return;
      }
      schedule(400);
    }

    var body = UI.el("div", { class: "scanner" });
    body.appendChild(video);
    body.appendChild(status);
    var typeBtn = UI.el("button", { type: "button", class: "btn action wide", text: "Type the number",
      onclick: function () {
        Sheet.close();
        showBarcodeEntry(date, "Type the digits under the barcode.", onChoose);
      } });
    var photoBtn = UI.el("button", { type: "button", class: "btn soft wide",
      text: "Take a photo instead", onclick: function () {
        Sheet.close();
        barcodePhotoFlow(date, onChoose);
      } });
    body.appendChild(UI.el("div", { class: "btns stack", style: "margin-top:.75rem" }, [
      typeBtn, photoBtn,
      UI.el("button", { type: "button", class: "btn wide", text: "Cancel",
        onclick: function () { Sheet.close(); } })
    ]));
    Sheet.show("Scan barcode", body, {
      focusFirst: status,
      onClose: cleanup,
      help: "No shutter button needed: hold the code in view and it reads by itself."
    });
    var media = navigator.mediaDevices;
    if (!media || typeof media.getUserMedia !== "function") {
      setStatus("The live camera is not available. Take a photo instead, or type the number.");
      return;
    }
    media.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false })
      .then(function (s) {
        stream = s;
        if (closed) {
          stopStream(s);
          stream = null;
          return;
        }
        try { video.srcObject = s; } catch (e) {
          try { video.webkitSrcObject = s; } catch (e2) { }
        }
        try {
          var playing = video.play();
          if (playing && typeof playing.catch === "function") playing.catch(function () { });
        } catch (e) { }
        schedule(300);
      })
      .catch(function (err) {
        if (closed) return;
        var name = err && err.name ? err.name : "";
        var msg = (name === "NotAllowedError" || name === "SecurityError")
          ? "Camera access was declined. Allow Camera for Akko Fakko in Android settings, or take a photo instead."
          : "The live camera could not start. Take a photo instead, or type the number.";
        setStatus(msg);
      });
  }

  function handleBarcodePhoto(file, date, onChoose) {
    UI.say("Reading the barcode or QR code.");
    Barcode.decodeFile(file).then(function (res) {
      if (!res || !res.code) {
        var message = res && res.text
          ? "That QR code holds a web link or text, not a product number. Try the barcode on the package, or type the number under it."
          : "No barcode or product QR code could be read from that photo. Try again, or type the number under the barcode.";
        showBarcodeEntry(date, message, onChoose);
        return;
      }
      beginBarcodeLookup(res.code, date, onChoose, false);
    });
  }

  var barcodeLookupSeq = 0;

  function localBarcodeFood(code) {
    var wanted = Barcode.candidateCodes(code);
    var found = null;
    Store.get().foods.forEach(function (f) {
      if (!found && f.barcode && wanted.indexOf(f.barcode) !== -1) found = f;
    });
    return found;
  }

  function foodFromProduct(product) {
    return {
      name: product.name,
      source: "openfoodfacts",
      barcode: product.code,
      per100: product.per100,
      hasMicros: product.hasMicros,
      kcalPerG: (product.per100.kcal || 0) / 100,
      quantity: product.quantity || "",
      productUrl: product.url || ""
    };
  }

  function beginBarcodeLookup(rawCode, date, onChoose, fromEntry) {
    var code = Barcode.normalize(rawCode);
    if (!Barcode.valid(code)) {
      if (fromEntry) Sheet.close();
      showBarcodeEntry(date, "Barcode numbers are 8 to 14 digits.", onChoose, code);
      return;
    }
    var existing = localBarcodeFood(code);
    if (existing) {
      Sheet.dismissAll();
      UI.say("Found " + existing.name + " in your saved foods.");
      /* Show it the same way a fresh scan is shown, table and all: a screen
         reader then reads the food's numbers before the grams keypad. */
      showBarcodeResult(date, {
        code: existing.barcode || code,
        name: existing.name,
        quantity: existing.quantity || "",
        per100: existing.per100,
        missing: [],
        hasMicros: existing.hasMicros,
        saved: true,
        url: existing.productUrl ||
          ("https://world.openfoodfacts.org/product/" + encodeURIComponent(existing.barcode || code))
      }, onChoose);
      return;
    }
    var seq = ++barcodeLookupSeq;
    var body = UI.el("div", {});
    body.appendChild(UI.el("p", { class: "card-note", role: "status",
      text: "Looking up barcode " + code + " in Open Food Facts." }));
    body.appendChild(UI.el("div", { class: "btns", style: "margin-top:.5rem" }, [
      UI.el("button", { type: "button", class: "btn", text: "Cancel",
        onclick: function () {
          if (barcodeLookupSeq === seq) barcodeLookupSeq++;
          Sheet.close();
          UI.say("Lookup cancelled.");
        } })
    ]));
    if (fromEntry) Sheet.close();
    var dialog = Sheet.show("Looking up barcode", body, {
      help: "Open Food Facts covers Norwegian and international packaged foods."
    });
    UI.say("Looking up the barcode in Open Food Facts.");
    /* Back closes the sheet without touching the request, so ignore any answer
       that arrives after the sheet has gone. */
    function stale() { return barcodeLookupSeq !== seq || !dialog || !dialog.isConnected; }
    Barcode.lookup(code).then(function (product) {
      if (stale()) return;
      showBarcodeResult(date, product, onChoose);
    }).catch(function (err) {
      if (stale()) return;
      var message = (err && err.message) || "Lookup failed. Check the connection and try again.";
      if (err && (err.code === "not_found" || err.code === "incomplete")) {
        message += " Try the nutrition label instead, look it up by name, or type another barcode.";
      }
      Sheet.close();
      showBarcodeEntry(date, message, onChoose, code);
    });
  }

  function showBarcodeEntry(date, message, onChoose, code) {
    var body = UI.el("div", {});
    var status = UI.el("p", { class: "card-note", role: "status",
      text: message || "Scan the barcode or product QR code with the camera, or type the number under the barcode." });
    body.appendChild(status);
    var input = UI.el("input", { type: "text", inputmode: "numeric", autocomplete: "off",
      placeholder: "for example 7038010002151", "aria-label": "barcode number", value: code || "" });
    body.appendChild(UI.el("label", { class: "fld", style: "margin-top:.5rem" }, [
      UI.el("span", { class: "fl", text: "Barcode number" }),
      input
    ]));
    var camera = UI.el("button", { type: "button", class: "btn action wide", text: "Scan with camera",
      onclick: function () { Sheet.close(); scanBarcodeFlow(date, onChoose); } });
    var lookup = UI.el("button", { type: "button", class: "btn soft", text: "Look up number",
      onclick: function () {
        var clean = Barcode.normalize(input.value);
        if (!Barcode.valid(clean)) {
          status.textContent = "Barcode numbers are 8 to 14 digits.";
          UI.say("That is not a barcode number. Use eight to fourteen digits.");
          return;
        }
        beginBarcodeLookup(clean, date, onChoose, true);
      } });
    var label = UI.el("button", { type: "button", class: "btn line", text: "Scan the label instead",
      onclick: function () { Sheet.close(); cameraFlow(date, "label", onChoose); } });
    input.addEventListener("keydown", function (ev) {
      if (ev.key === "Enter") { ev.preventDefault(); lookup.click(); }
    });
    body.appendChild(camera);
    body.appendChild(UI.el("div", { class: "btns", style: "margin-top:.5rem" }, [lookup, label]));
    body.appendChild(UI.el("div", { class: "btns", style: "margin-top:.5rem" }, [
      UI.el("button", { type: "button", class: "btn wide", text: "Close",
        onclick: function () { Sheet.close(); } })
    ]));
    Sheet.show("Scan barcode", body, {
      focusFirst: camera,
      help: "Open Food Facts covers Norwegian and international packaged foods."
    });
  }

  function showBarcodeResult(date, product, onChoose) {
    var food = foodFromProduct(product);
    var body = UI.el("div", {});
    var nameInput = UI.el("input", { type: "text", value: food.name, "aria-label": "product name" });
    body.appendChild(UI.el("label", { class: "fld" }, [nameInput]));
    var bits = [];
    if (product.quantity) bits.push(product.quantity);
    bits.push("Barcode " + product.code);
    body.appendChild(UI.el("p", { class: "card-note", text: bits.join(" · ") }));
    if (product.missing && product.missing.length) {
      body.appendChild(UI.el("p", { class: "inline-note warn-note",
        text: "Open Food Facts has no " + product.missing.join(", ") +
          " for this product, so those values stay blank." }));
    }
    body.appendChild(nutrientTable(food.per100));
    if (product.saved) {
      body.appendChild(UI.el("p", { class: "card-note",
        text: "From your saved foods · barcode " + product.code + " · per 100 g" }));
    } else {
      body.appendChild(UI.el("p", { class: "card-note" }, [
        "Source: ",
        UI.el("a", { href: product.url, rel: "noopener", text: "Open Food Facts" }),
        " · per 100 g"
      ]));
    }
    var logBtn = UI.el("button", { type: "button", class: "btn action",
      text: onChoose ? "Use in the recipe" : (product.saved ? "Log it" : "Save and log") });
    var saveBtn = UI.el("button", { type: "button", class: "btn line",
      text: product.saved ? "Close" : "Save only" });
    function saveFood() {
      food.name = nameInput.value.trim() || product.name;
      var s = Store.get();
      var existing = localBarcodeFood(food.barcode);
      if (existing) {
        existing.name = food.name;
        existing.per100 = food.per100;
        existing.hasMicros = food.hasMicros;
        existing.kcalPerG = food.kcalPerG;
        food = existing;
      } else {
        s.foods.push(food);
      }
      Store.save();
      return food;
    }
    logBtn.addEventListener("click", function () {
      var saved = saveFood();
      UI.say(saved.name + " saved. " + Math.round(saved.per100.kcal || 0) +
        " kilocalories per 100 grams.");
      if (onChoose) useIngredient(saved, onChoose, 100);
      else pickGrams(date, saved, null, 100);
    });
    if (product.saved) {
      /* nothing to save: it is already in the list, so this just steps back */
      saveBtn.addEventListener("click", function () { Sheet.close(); });
    } else {
      saveBtn.addEventListener("click", function () {
        var saved = saveFood();
        Sheet.dismissAll();
        render();
        UI.toast("Saved " + saved.name);
        UI.say(saved.name + " saved.");
      });
    }
    body.appendChild(UI.el("div", { class: "btns", style: "margin-top:.5rem" }, [
      logBtn, saveBtn,
      UI.el("button", { type: "button", class: "btn", text: "Cancel",
        onclick: function () { Sheet.close(); } })
    ]));
    Sheet.dismissAll();
    Sheet.show("Product found", body);
  }

  /* ============================================================== WEIGHT == */
  function renderWeight() {
    var panel = UI.clear(UI.$("#panel-weight"));
    var s = Store.get();
    var stats = Store.weightStats(31);
    var latest = Store.latestWeight();

    /* the chart, first, and openable full screen */
    var chartCard = UI.el("section", { class: "card", "aria-labelledby": "w-chart" });
    chartCard.appendChild(UI.el("h2", { id: "w-chart", text: "Weight trend" }));
    var host = UI.el("div");
    chartCard.appendChild(host);
    panel.appendChild(chartCard);

    var card = UI.el("section", { class: "card", "aria-labelledby": "w-now" });
    card.appendChild(UI.el("h2", { id: "w-now", text: "Scale weight" }));
    card.appendChild(UI.el("p", {
      class: "bignum",
      "aria-label": latest.trend ? "trend " + latest.trend.kg.toFixed(1) + " kilograms" : "no weight data",
      text: latest.trend ? latest.trend.kg.toFixed(1) : "—"
    }, [UI.el("small", { text: "kg trend" })]));
    if (stats) {
      card.appendChild(UI.el("div", { class: "statgrid" }, [
        statTile("This week", stats.weekChangeKg === null ? "—" : UI.signed(stats.weekChangeKg, 2, "kg"), "7 days"),
        statTile("This month", stats.monthChangeKg === null ? "—" : UI.signed(stats.monthChangeKg, 2, "kg"), "28 days")
      ]));
    }
    card.appendChild(UI.el("p", { class: "card-note", text: latest.weigh ?
      "Last reading " + latest.weigh.kg.toFixed(1) + " kg, " + UI.shortDate(latest.weigh.date) : "No readings yet." }));
    panel.appendChild(card);

    var exp = Store.expenditureEstimate(30);
    if (exp) {
      panel.appendChild(UI.el("p", { class: "card-note", text: "Expenditure ≈ " + exp.kcal.toLocaleString("en-GB") +
        " kcal/day · goal " + s.settings.goal + (s.settings.goal === "maintain" ? "" : ", " + s.settings.goalRateKgPerWeek + " kg/week") }));
    }

    var tableCard = UI.el("section", { class: "card flush" });
    var details = UI.el("details", {}, [UI.el("summary", { text: "Weekly averages" })]);
    var table = UI.el("table", { class: "data" }, [UI.el("caption", { text: "Trend at the end of each week" })]);
    table.appendChild(UI.el("thead", {}, [UI.el("tr", {}, [UI.el("th", { text: "Week" }),
      UI.el("th", { class: "num", text: "kg" }), UI.el("th", { class: "num", text: "Change" })])]));
    var tbody = UI.el("tbody");
    for (var i = 0; i < 10; i++) {
      var w = UI.addDays(UI.weekStart(UI.todayISO()), -7 * i);
      var end = UI.addDays(w, 6);
      var a = Store.trendOn(w), b = Store.trendOn(end);
      if (b === null) continue;
      tbody.appendChild(UI.el("tr", {}, [
        UI.el("th", { text: UI.shortDate(w) + " – " + UI.shortDate(end) }),
        UI.el("td", { class: "num", text: b.toFixed(1) }),
        UI.el("td", { class: "num", text: a === null ? "—" : UI.signed(b - a, 2, "") })
      ]));
    }
    table.appendChild(tbody);
    details.appendChild(table);
    tableCard.appendChild(details);
    panel.appendChild(tableCard);

    /* the small chart on this screen: last 3 months, markers for readings */
    view.chart = WeightChart.create(host, {
      trend: s.trend, weighIns: s.weighIns, marker: view.date, days: 90,
      onOpen: function (selected) { openFullChart(selected); }
    });

    /* Log weight is pinned in the footer, so it is always one tap away */
    paintDock([
      UI.el("button", { type: "button", class: "log-weight", "aria-label": "Log weight",
        onclick: function () { logWeight(); } }, [svgIcon("i-plus"), UI.el("span", { text: "Log weight" })])
    ]);

    refreshHeader();
  }

  var chartCloser = null;

  /* full screen: the chart fills the screen, the picked weight sits large at
     the top, and only zoom sits below it. No month buttons and no scrolling. */
  function openFullChart(selected) {
    var s = Store.get();
    if (!selected && s.trend.length) {
      selected = { date: s.trend[s.trend.length - 1].date, series: "trend" };
    }
    var host = UI.el("div", { class: "fs-chart" });
    var readout = UI.el("p", { class: "card-note fs-caption", id: "fs-readout" });
    var selection = UI.el("div", { class: "chart-selection fs-readout", role: "status", "aria-atomic": "true" });

    var zoomIn = UI.el("button", { type: "button", class: "btn soft", text: "+",
      "aria-label": "zoom in" });
    var zoomOut = UI.el("button", { type: "button", class: "btn soft", text: "−",
      "aria-label": "zoom out" });
    var slider = UI.el("input", { type: "range", min: "0", max: "100", value: "0",
      "aria-label": "zoom, more is closer in", step: "1" });
    var strip = UI.el("div", { class: "fs-zoom" }, [zoomOut, slider, zoomIn]);

    var overlay = UI.el("div", { class: "fullscreen", role: "dialog", "aria-modal": "true",
      "aria-labelledby": "fs-title" }, [
      UI.el("div", { class: "fs-head" }, [
        UI.el("div", { class: "fs-titleblock" }, [
          UI.el("h2", { id: "fs-title", text: "Weight trend", class: "fs-title" }),
          selection
        ]),
        UI.el("button", { type: "button", class: "btn small", text: "Close",
          onclick: function () { close(); } })
      ]),
      host,
      UI.el("div", { class: "fs-foot" }, [
        strip,
        readout
      ])
    ]);

    /* slider 0 = everything, 100 = about a fortnight */
    function sliderToDays(v) {
      var all = chart.totalDays();
      var closest = Math.max(10, Math.min(all, 14));
      return Math.round(closest + (all - closest) * Math.pow(1 - v / 100, 1.6));
    }
    function daysToSlider(days) {
      var all = chart.totalDays();
      var closest = Math.max(10, Math.min(all, 14));
      if (all <= closest) return 0;
      var frac = (days - closest) / (all - closest);
      return Math.round(100 * (1 - Math.pow(Math.max(0, Math.min(1, frac)), 1 / 1.6)));
    }
    function syncSlider() { slider.value = String(daysToSlider(chart.visibleDays())); }

    slider.addEventListener("input", function () {
      chart.setRange(sliderToDays(Number(slider.value)));
    });
    zoomIn.addEventListener("click", function () { chart.zoomIn(); syncSlider(); });
    zoomOut.addEventListener("click", function () { chart.zoomOut(); syncSlider(); });

    var fsScrim = UI.el("div", { class: "scrim", "aria-hidden": "true" });
    UI.doc.body.appendChild(fsScrim);
    UI.doc.body.appendChild(overlay);
    chartCloser = function () { close(); };
    UI.Overlays.push(chartCloser);

    var chart = WeightChart.create(host, {
      trend: s.trend, weighIns: s.weighIns, tall: true, days: 4000,
      captionTarget: readout, selectionTarget: selection, selected: selected,
      onView: function () { syncSlider(); }
    });

    function close() {
      chart.destroy();
      if (fsScrim.parentNode) fsScrim.parentNode.removeChild(fsScrim);
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      UI.syncBehind();
      UI.Overlays.remove(chartCloser);
      chartCloser = null;
      view.chart = null;
      renderWeight();
      UI.focus(UI.$("#panel-weight .chartbox"));
    }
    overlay.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape") { ev.preventDefault(); close(); }
      if (ev.key === "Tab") {
        var nodes = UI.$$("button, input", overlay);
        var first = nodes[0], last = nodes[nodes.length - 1];
        if (ev.shiftKey && UI.doc.activeElement === first) { ev.preventDefault(); last.focus(); }
        else if (!ev.shiftKey && UI.doc.activeElement === last) { ev.preventDefault(); first.focus(); }
      }
    });
    syncSlider();
    UI.focus(overlay.querySelector("button"));
    UI.syncBehind();
    UI.say("Weight trend full screen. Tap either line for its weight and date. Drag to pan and use the slider to zoom.");
  }

  function statTile(k, v, d) {
    return UI.el("div", { class: "stat" }, [
      UI.el("span", { class: "k", text: k }),
      UI.el("span", { class: "v", text: v }),
      UI.el("span", { class: "d", text: d })
    ]);
  }

  function logWeight() {
    var date = view.date;
    var rec = Store.day(date, true);
    Numpad.open({
      title: "Weight in kg", label: "kilograms", unit: "kilograms", unitLabel: "kg",
      decimal: true,
      initial: rec.weightKg ? String(rec.weightKg)
        : (Store.latestWeight().weigh ? String(Store.latestWeight().weigh.kg) : ""),
      onCommit: function (kg) {
        if (!kg) return;
        Store.setDayFields(date, { weightKg: kg });
        var s = Store.get();
        s.weighIns = s.weighIns.filter(function (w) { return w.date !== date; });
        s.weighIns.push({ date: date, kg: kg });
        s.weighIns.sort(function (a, b) { return a.date < b.date ? -1 : 1; });
        Store.save();
        renderWeight();
        var wrote = writeBodyweight();
        UI.say(kg.toFixed(1) + " kilograms saved for " + UI.longDate(date) + "." +
          (wrote ? " Bodyweight file updated." : ""));
      }
    });
  }

  /* ============================================================== REVIEW == */
  function latestTrackedWeek() {
    var s = Store.get();
    var dates = Object.keys(s.days).filter(function (d) { return s.days[d].items.length > 0; }).sort();
    return UI.weekStart(dates.length ? dates[dates.length - 1] : UI.todayISO());
  }

  function renderReview() {
    var panel = UI.clear(UI.$("#panel-review"));
    var weekStartISO = view.week || latestTrackedWeek();
    var week = Store.weekSummary(weekStartISO);
    var s = Store.get();
    var saved = s.reports[weekStartISO];
    var hasData = week.trackedDays > 0;

    var head = UI.el("section", { class: "card", "aria-labelledby": "r-head" });
    head.appendChild(UI.el("h2", { id: "r-head", text: "Weekly review" }));
    head.appendChild(UI.el("div", { class: "seg date-row" }, [
      lineButton("◀", "earlier week", function () { view.week = UI.addDays(weekStartISO, -7); renderReview(); }),
      UI.el("span", { class: "daylabel", text: UI.shortDate(week.start) + " – " + UI.shortDate(week.end) }),
      lineButton("▶", "later week", function () { view.week = UI.addDays(weekStartISO, 7); renderReview(); }),
      lineButton("Latest", "latest week with data", function () { view.week = latestTrackedWeek(); renderReview(); })
    ]));
    head.appendChild(UI.el("p", { class: "card-note", text: week.trackedDays + "/7 tracked" +
      (week.markedUntrackedDays ? " · " + week.markedUntrackedDays + " not tracked" : "") +
      (week.untrackedDays ? " · " + week.untrackedDays + " no data" : "") }));
    head.appendChild(UI.el("div", { class: "statgrid" }, [
      statTile("kcal/day", hasData ? UI.num(week.avg.kcal, 0) : "—", hasData ? "target " + UI.num(week.avg.targetKcal, 0) : ""),
      statTile("Protein", hasData ? UI.num(week.avg.protein, 0) + " g" : "—",
        hasData ? "target " + UI.num(week.avg.targetProtein, 0) + " g" : ""),
      statTile("Fat", hasData ? UI.num(week.avg.fat, 0) + " g" : "—", hasData ? "target " + UI.num(week.avg.targetFat, 0) + " g" : ""),
      statTile("Carbs", hasData ? UI.num(week.avg.carbs, 0) + " g" : "—", hasData ? "target " + UI.num(week.avg.targetCarbs, 0) + " g" : "")
    ]));
    panel.appendChild(head);

    var run = UI.el("section", { class: "card", "aria-labelledby": "r-run" });
    run.appendChild(UI.el("h2", { id: "r-run", text: "Analysis" }));
    var status = UI.el("p", { class: "card-note", role: "status", text: AI.ready() ? "" : "Built-in check (no API key)." });
    var go = UI.el("button", { type: "button", class: "btn action wide", text: saved ? "Analyse again" : "Analyse this week" });
    go.addEventListener("click", function () {
      if (view.busy) return;
      view.busy = true;
      go.disabled = true;
      status.textContent = "Working…";
      UI.say("Analysing the week.");
      AI.weeklyReview(week).then(function (report) {
        Store.get().reports[weekStartISO] = report;
        Store.save();
        view.busy = false;
        renderReview();
        UI.say("Score " + report.score + " out of 10. " + report.headline);
        if (Store.get().settings.ai.speech.auto) AI.speak(AI.speechText(report, weekStartISO));
      }).catch(function (err) {
        view.busy = false;
        status.textContent = "Failed: " + err.message;
        go.disabled = false;
        UI.say("The analysis failed. " + err.message);
      });
    });
    run.appendChild(go);
    if (saved) {
      run.appendChild(UI.el("div", { class: "btns", style: "margin-top:.4rem" }, [
        UI.el("button", { type: "button", class: "btn soft", text: "Speak it",
          onclick: function () { AI.speak(AI.speechText(saved, weekStartISO)); } }),
        UI.el("button", { type: "button", class: "btn", text: "Stop",
          onclick: function () { AI.stopSpeaking(); } }),
        saved.source === "local" ? null : null
      ]));
      run.appendChild(UI.el("div", { class: "score" }, [
        UI.el("div", { class: "ring", style: "--val:" + (saved.score * 10), role: "img",
          "aria-label": "score " + saved.score + " out of 10" }, [UI.el("b", { text: String(saved.score) })]),
        UI.el("div", {}, [UI.el("p", { text: saved.headline })])
      ]));
      run.appendChild(UI.el("p", { class: "card-note", text: saved.summary }));
      run.appendChild(bullets("Improve", saved.improve));
      run.appendChild(bullets("Went well", saved.wins));
      run.appendChild(bullets("Keep in mind", saved.caveats));
      run.appendChild(UI.el("div", { class: "btns", style: "margin-top:.4rem" }, [
        UI.el("button", { type: "button", class: "btn line small", text: "Save to the journal",
          onclick: function () {
            var text = "Review " + saved.score + "/10. " + saved.headline + " " +
              (saved.improve.length ? "To improve: " + saved.improve.join(" ") : "");
            var rec = Store.day(week.end, true);
            rec.note = (rec.note ? rec.note + "\n" : "") + text;
            Store.save();
            UI.toast("Saved into the note for " + UI.shortDate(week.end) + ".");
          } }),
        UI.el("button", { type: "button", class: "btn line small", text: "Numbers",
          onclick: function () { renderMicroSheet(week); } })
      ]));
    }
    run.appendChild(status);
    panel.appendChild(run);
    refreshHeader();
  }

  function bullets(title, items) {
    var wrap = UI.el("div", {});
    wrap.appendChild(UI.el("h3", { text: title }));
    if (!items || !items.length) {
      wrap.appendChild(UI.el("p", { class: "card-note", text: "Nothing flagged." }));
      return wrap;
    }
    wrap.appendChild(UI.el("ul", { class: "rows" }, items.map(function (t) {
      return UI.el("li", {}, [UI.el("div", {}, [UI.el("span", { class: "rname", text: t })])]);
    })));
    return wrap;
  }

  function renderMicroSheet(week) {
    var body = UI.el("div", {});
    var coverage = week.microCoverage.entries
      ? Math.round(week.microCoverage.entriesWithMicros / week.microCoverage.entries * 100) : 0;
    body.appendChild(UI.el("p", { class: "card-note", text: "Averages per tracked day. " +
      coverage + "% of entries carried micronutrients, so gaps are missing data, not deficiency." }));
    var table = UI.el("table", { class: "data" });
    var tbody = UI.el("tbody");
    Store.MICRO_KEYS.forEach(function (k) {
      var ref = Store.MICRO_REFERENCE[k];
      var avg = week.micros[k].total / Math.max(1, week.trackedDays);
      var known = week.micros[k].known;
      var state = "no data";
      if (known > 0) {
        var lowerIsBetter = ["sodium", "sugars", "satFat", "cholesterol"].indexOf(k) !== -1;
        state = lowerIsBetter ? (avg <= ref.value ? "ok" : "above") : (avg >= ref.value ? "met" : "below");
      }
      tbody.appendChild(UI.el("tr", {}, [
        UI.el("th", { text: ref.label }),
        UI.el("td", { class: "num", text: known ? UI.num(avg, 1) + " " + ref.unit : "—" }),
        UI.el("td", { class: "num", text: ref.dir.replace("at least", "≥").replace("no more than", "≤").replace("watch", "≤") + " " + ref.value }),
        UI.el("td", { text: state })
      ]));
    });
    table.appendChild(tbody);
    body.appendChild(table);
    body.appendChild(UI.el("div", { class: "btns", style: "margin-top:.5rem" }, [
      UI.el("button", { type: "button", class: "btn wide", text: "Close", onclick: function () { Sheet.close(); } })
    ]));
    Sheet.show("Micronutrients", body);
  }

  /* ============================================================= JOURNAL == */
  function renderJournal() {
    var panel = UI.clear(UI.$("#panel-journal"));
    var date = view.date;
    var rec = Store.day(date, true);
    var sum = Store.daySummary(date);

    var noteCard = UI.el("section", { class: "card", "aria-labelledby": "j-note" });
    noteCard.appendChild(UI.el("h2", { id: "j-note", text: "Note · " + UI.longDate(date) }));
    var note = UI.el("textarea", { "aria-label": "note for this day", placeholder: "optional" });
    note.value = rec.note || "";
    noteCard.appendChild(note);
    var noteStatus = UI.el("p", { class: "card-note", role: "status" });
    noteCard.appendChild(UI.el("div", { class: "btns" }, [
      UI.el("button", { type: "button", class: "btn action", text: "Save",
        onclick: function () {
          Store.setDayFields(date, { note: note.value });
          noteStatus.textContent = "Saved.";
          UI.say("Note saved.");
        } })
    ]));
    noteCard.appendChild(noteStatus);
    panel.appendChild(noteCard);

    var supCard = UI.el("section", { class: "card", "aria-labelledby": "j-sup" });
    supCard.appendChild(UI.el("h2", { id: "j-sup", text: "Supplements (one note for every day)" }));
    var sup = UI.el("textarea", { "aria-label": "my supplement note, one per line",
      placeholder: "one per line, for example:\nvitamin D 20 mcg\ncreatine 5 g" });
    sup.value = Store.get().settings.supplements || "";
    supCard.appendChild(sup);
    var supStatus = UI.el("p", { class: "card-note", role: "status" });
    supCard.appendChild(UI.el("div", { class: "btns" }, [
      UI.el("button", { type: "button", class: "btn action", text: "Save note",
        onclick: function () {
          var result = Store.saveSupplements(sup.value, UI.todayISO());
          var words = result.changed
            ? "Saved." + (result.added.length ? " Added " + result.added.join(", ") + "." : "") +
              (result.removed.length ? " Removed from today on: " + result.removed.join(", ") + "." : "")
            : "Saved, unchanged.";
          Store.setDayFields(date, { supplements: "" });
          supStatus.textContent = words;
          UI.say(words);
          renderJournal();
        } })
    ]));
    supCard.appendChild(supStatus);
    var effective = Store.supplementsOn(date);
    supCard.appendChild(UI.el("p", { class: "card-note", text: "On " + UI.shortDate(date) + ": " +
      (effective ? Store.supplementLines(effective).join(", ") : "nothing") }));
    var hist = Store.supplementHistory();
    if (hist.length) {
      var details = UI.el("details", {}, [UI.el("summary", { text: "History (" + hist.length + ")" })]);
      details.appendChild(UI.el("ul", { class: "rows" }, hist.map(function (entry) {
        var bits = [];
        if (entry.removed && entry.removed.length) bits.push("−" + entry.removed.join(", "));
        if (entry.added && entry.added.length) bits.push("+" + entry.added.join(", "));
        return UI.el("li", {}, [UI.el("div", {}, [
          UI.el("span", { class: "rname", text: UI.shortDate(entry.from) }),
          UI.el("div", { class: "rmeta", text: bits.join(" · ") || "empty" })
        ])]);
      })));
      supCard.appendChild(details);
    }
    panel.appendChild(supCard);

    var mark = UI.el("section", { class: "card" });
    mark.appendChild(UI.el("div", { class: "btns" }, [
      UI.el("button", { type: "button", class: "btn line", "aria-pressed": sum.markedUntracked ? "true" : "false",
        text: sum.markedUntracked ? "Track this day again" : "Mark not tracked (unforeseen)",
        onclick: function () {
          Store.setDayFields(date, { untracked: !sum.markedUntracked });
          renderJournal();
          UI.say(sum.markedUntracked ? "Mark cleared." : "Marked not tracked, not a fast.");
        } })
    ]));
    panel.appendChild(mark);

    var past = UI.el("section", { class: "card", "aria-labelledby": "j-past" });
    past.appendChild(UI.el("h2", { id: "j-past", text: "Recent notes" }));
    var s = Store.get();
    var entries = Object.keys(s.days).filter(function (d) {
      return (s.days[d].note && s.days[d].note.trim()) || s.days[d].untracked;
    }).sort().reverse().slice(0, 10);
    if (!entries.length) past.appendChild(UI.el("p", { class: "card-note", text: "None yet." }));
    entries.forEach(function (d) {
      past.appendChild(UI.el("div", { class: "btns", style: "margin:.2rem 0" }, [
        UI.el("button", { type: "button", class: "btn line small", text: UI.shortDate(d),
          "aria-label": "open " + UI.longDate(d), onclick: function () { view.date = d; renderJournal(); } })
      ]));
    });
    panel.appendChild(past);
  }

  /* ============================================================ SETTINGS == */
  function renderSettings() {
    var panel = UI.clear(UI.$("#panel-settings"));
    var s = Store.get();
    var st = s.settings;

    var tCard = UI.el("section", { class: "card", "aria-labelledby": "s-targets" });
    tCard.appendChild(UI.el("h2", { id: "s-targets", text: "Daily targets" }));
    var seg = UI.el("div", { class: "seg" });
    [["program", "From my program"], ["manual", "Set them myself"]].forEach(function (pair) {
      var b = UI.el("button", { type: "button", class: "btn", text: pair[1],
        "aria-pressed": st.targetsMode === pair[0] ? "true" : "false" });
      b.addEventListener("click", function () { st.targetsMode = pair[0]; Store.save(); renderSettings(); });
      seg.appendChild(b);
    });
    tCard.appendChild(seg);
    var fields = UI.el("div", { class: "btns", style: "margin-top:.4rem" });
    [["kcal", "kcal"], ["protein", "protein g"], ["fat", "fat g"], ["carbs", "carbs g"]].forEach(function (row) {
      var v = st.targets[row[0]] || "";
      var b = UI.el("button", { type: "button", class: "btn line", text: row[1] + " " + v,
        "aria-label": "set " + row[1] + ", currently " + v });
      b.addEventListener("click", function () {
        Numpad.open({ title: row[1] + " target", label: row[1], unit: row[1],
          unitLabel: row[1], initial: String(v),
          onCommit: function (value) {
            st.targetsMode = "manual";
            st.targets[row[0]] = value;
            Store.save();
            renderSettings();
            UI.say(row[1] + " set to " + value);
          } });
      });
      fields.appendChild(b);
    });
    tCard.appendChild(fields);
    panel.appendChild(tCard);

    var gCard = UI.el("section", { class: "card", "aria-labelledby": "s-goal" });
    gCard.appendChild(UI.el("h2", { id: "s-goal", text: "Goal" }));
    var gseg = UI.el("div", { class: "seg" });
    [["lose", "Lose"], ["maintain", "Maintain"], ["gain", "Gain"]].forEach(function (pair) {
      var b = UI.el("button", { type: "button", class: "btn", text: pair[1],
        "aria-pressed": st.goal === pair[0] ? "true" : "false" });
      b.addEventListener("click", function () { st.goal = pair[0]; Store.save(); renderSettings(); });
      gseg.appendChild(b);
    });
    gCard.appendChild(gseg);
    var rate = UI.el("button", { type: "button", class: "btn line wide", style: "margin-top:.4rem",
      text: st.goalRateKgPerWeek + " kg per week" });
    rate.addEventListener("click", function () {
      Numpad.open({ title: "kg per week", label: "kg/week", unit: "kg/week", unitLabel: "kg/week",
        decimal: true, initial: String(st.goalRateKgPerWeek),
        onCommit: function (v) { st.goalRateKgPerWeek = UI.round(v, 2); Store.save(); renderSettings(); } });
    });
    gCard.appendChild(rate);
    panel.appendChild(gCard);

    var aCard = UI.el("section", { class: "card", "aria-labelledby": "s-ai" });
    aCard.appendChild(UI.el("h2", { id: "s-ai", text: "AI (OpenRouter)" }));
    var keyInput = UI.el("input", { type: "password", value: st.ai.apiKey || "",
      "aria-label": "OpenRouter API key", autocomplete: "off" });
    aCard.appendChild(UI.el("label", { class: "fld" }, [
      UI.el("span", { class: "fl", text: "API key" }), keyInput ]));
    var models = [
      ["google/gemini-3.1-flash-lite", "Gemini 3.1 Flash Lite"],
      ["google/gemini-3-flash-preview", "Gemini 3 Flash"],
      ["qwen/qwen3-vl-30b-a3b-instruct", "Qwen3 VL 30B"],
      ["openai/gpt-5.4-nano", "GPT-5.4 nano"],
      ["anthropic/claude-haiku-5.5", "Claude Haiku 5.5"]
    ];
    var modelSel = UI.el("select", { "aria-label": "model" });
    models.forEach(function (m) {
      modelSel.appendChild(UI.el("option", { value: m[0], text: m[1],
        selected: st.ai.visionModel === m[0] ? true : null }));
    });
    aCard.appendChild(UI.el("label", { class: "fld" }, [UI.el("span", { class: "fl", text: "Model" }), modelSel]));
    var aiStatus = UI.el("p", { class: "card-note", role: "status", text: AI.ready() ? "AI is on." : "AI is off." });
    var save = UI.el("button", { type: "button", class: "btn action", text: "Save" });
    save.addEventListener("click", function () {
      st.ai.apiKey = keyInput.value.trim();
      st.ai.visionModel = modelSel.value;
      st.ai.reviewModel = modelSel.value;
      st.ai.enabled = !!st.ai.apiKey;
      Store.save();
      aiStatus.textContent = st.ai.enabled ? "Saved, AI is on." : "Saved, AI is off.";
      UI.say(aiStatus.textContent);
    });
    var test = UI.el("button", { type: "button", class: "btn line", text: "Test" });
    test.addEventListener("click", function () {
      aiStatus.textContent = "Testing…";
      AI.test().then(function (r) { aiStatus.textContent = "Replied: " + r; UI.say("Model replied " + r); })
        .catch(function (e) { aiStatus.textContent = "Failed: " + e.message; });
    });
    aCard.appendChild(UI.el("div", { class: "btns" }, [save, test]));
    aCard.appendChild(aiStatus);
    panel.appendChild(aCard);

    var spCard = UI.el("section", { class: "card", "aria-labelledby": "s-speech" });
    spCard.appendChild(UI.el("h2", { id: "s-speech", text: "Voice" }));
    var speech = st.ai.speech;
    spCard.appendChild(UI.el("div", { class: "seg" }, [
      toggleButton("Speak", speech.enabled, function (on) { speech.enabled = on; Store.save(); }),
      toggleButton("Auto", speech.auto, function (on) { speech.auto = on; Store.save(); })
    ]));
    var voiceSel = UI.el("select", { "aria-label": "voice" });
    AI.speechOptions().forEach(function (v) {
      voiceSel.appendChild(UI.el("option", { value: v, text: v, selected: speech.voice === v ? true : null }));
    });
    if (AI.speechOptions().indexOf(speech.voice) === -1) {
      voiceSel.appendChild(UI.el("option", { value: speech.voice, text: speech.voice, selected: true }));
    }
    spCard.appendChild(UI.el("label", { class: "fld" }, [UI.el("span", { class: "fl", text: "Voice" }), voiceSel]));
    var speedSeg = UI.el("div", { class: "seg" });
    [1, 1.25, 1.5, 1.75, 2].forEach(function (v) {
      var b = UI.el("button", { type: "button", class: "btn", text: v + "×",
        "aria-pressed": Number(speech.speed) === v ? "true" : "false" });
      b.addEventListener("click", function () { speech.speed = v; Store.save(); renderSettings(); });
      speedSeg.appendChild(b);
    });
    spCard.appendChild(speedSeg);
    var spStatus = UI.el("p", { class: "card-note", role: "status" });
    spCard.appendChild(UI.el("div", { class: "btns" }, [
      UI.el("button", { type: "button", class: "btn action", text: "Save voice",
        onclick: function () {
          speech.voice = voiceSel.value;
          Store.save();
          spStatus.textContent = "Saved.";
        } }),
      UI.el("button", { type: "button", class: "btn line", text: "Test",
        onclick: function () {
          speech.voice = voiceSel.value;
          Store.save();
          spStatus.textContent = "Speaking…";
          AI.speak("This is the voice your weekly review is read in.");
        } }),
      UI.el("button", { type: "button", class: "btn", text: "Stop",
        onclick: function () { AI.stopSpeaking(); spStatus.textContent = "Stopped."; } })
    ]));
    spCard.appendChild(spStatus);
    panel.appendChild(spCard);

    /* ---- bodyweight file for the training app ---- */
    var bCard = UI.el("section", { class: "card", "aria-labelledby": "s-bw" });
    bCard.appendChild(UI.el("h2", { id: "s-bw", text: "Bodyweight file" }));
    var bw = st.bodyweight;
    bCard.appendChild(UI.el("p", { class: "card-note", text: "Writes every weigh-in to " + bw.fileName +
      " as lines like 2026-12-28 bodyweight: 68.2kg, newest last, so another app can read them." }));
    var bwStatus = UI.el("p", { class: "card-note", role: "status" });
    var bwFolder = UI.el("p", { class: "card-note", text: "Folder: " + (bw.lastWrite || "not chosen yet") });
    var bwPick = UI.el("button", { type: "button", class: "btn action", text: "Choose folder" });
    bwPick.addEventListener("click", function () {
      if (!native("bodyweightPickFolder")) { bwStatus.textContent = "Only in the Android app."; return; }
      window.AndroidApp.bodyweightPickFolder();
      bwStatus.textContent = "Pick a folder in the system dialog, then come back and press Write it now.";
      UI.say("Pick a folder for the bodyweight file.");
    });
    var bwWrite = UI.el("button", { type: "button", class: "btn action", text: "Write it now" });
    bwWrite.addEventListener("click", function () {
      var where = writeBodyweight();
      bwStatus.textContent = where ? "Written to " + where : "No folder chosen yet, or it could not be written.";
      UI.say(bwStatus.textContent);
      renderSettings();
    });
    bCard.appendChild(UI.el("div", { class: "btns" }, [bwPick, bwWrite]));
    bCard.appendChild(bwFolder);
    bCard.appendChild(bwStatus);
    panel.appendChild(bCard);

    /* ---- read-only feed for the user's own tools ---- */
    var fCard = UI.el("section", { class: "card", "aria-labelledby": "s-feed" });
    fCard.appendChild(UI.el("h2", { id: "s-feed", text: "Read-only feed" }));
    var feed = st.feed;
    if (!feed.token) { feed.token = makeToken(); Store.save(); }
    fCard.appendChild(UI.el("p", { class: "card-note", text: "Serves your weight, days, steps and sleep as JSON to your own tools. Read-only: nothing can be written through it, and every request needs the token." }));
    var fStatus = UI.el("p", { class: "card-note", role: "status" });
    var fToggle = UI.el("button", { type: "button", class: "btn action", text: feed.enabled ? "Turn off" : "Turn on" });
    fToggle.addEventListener("click", function () {
      feed.enabled = !feed.enabled;
      if (feed.enabled) {
        if (native("feedStart")) window.AndroidApp.feedStart(feed.port, feed.token, feed.allowLan);
        publishFeed();
        fStatus.textContent = "On at " + feedURL();
        UI.say("Feed on at " + feedURL());
      } else {
        if (native("feedStop")) window.AndroidApp.feedStop();
        fStatus.textContent = "Off.";
        UI.say("Feed off.");
      }
      Store.save();
      renderSettings();
    });
    var fPort = UI.el("button", { type: "button", class: "btn line", text: "port " + feed.port });
    fPort.addEventListener("click", function () {
      Numpad.open({
        title: "Feed port", label: "port", unit: "port", unitLabel: "port",
        initial: String(feed.port),
        onCommit: function (v) {
          if (v >= 1025 && v <= 65535) {
            feed.port = Math.round(v);
            Store.save();
            if (feed.enabled && native("feedStart")) window.AndroidApp.feedStart(feed.port, feed.token, feed.allowLan);
            renderSettings();
            UI.say("Port " + feed.port);
          } else UI.toast("Use a port between 1025 and 65535.", "warn");
        }
      });
    });
    var fToken = UI.el("button", { type: "button", class: "btn line", text: "show token" });
    var fTokenValue = UI.el("p", { class: "card-note", text: "token: hidden" });
    fToken.addEventListener("click", function () {
      fTokenValue.textContent = "token: " + feed.token;
      fToken.setAttribute("aria-label", "the token is " + feed.token.split("").join(" "));
      UI.say("Token " + feed.token);
    });
    var fNew = UI.el("button", { type: "button", class: "btn line", text: "new token" });
    fNew.addEventListener("click", function () {
      feed.token = makeToken();
      Store.save();
      if (feed.enabled && native("feedStart")) window.AndroidApp.feedStart(feed.port, feed.token, feed.allowLan);
      fTokenValue.textContent = "token: " + feed.token;
      UI.say("New token made.");
      renderSettings();
    });
    var fLan = toggleButton("local network", feed.allowLan, function (on) {
      feed.allowLan = on;
      Store.save();
      if (feed.enabled && native("feedStart")) window.AndroidApp.feedStart(feed.port, feed.token, feed.allowLan);
      UI.say(on ? "Reachable on your network." : "This device only.");
    });
    fCard.appendChild(UI.el("div", { class: "btns" }, [fToggle, fPort, fLan]));
    fCard.appendChild(UI.el("div", { class: "btns" }, [fToken, fNew]));
    fCard.appendChild(fTokenValue);
    fCard.appendChild(UI.el("p", { class: "card-note", text: "Address: " + feedURL() +
      " · endpoints /weight, /days, /meta, /all · for example: curl -H \"Authorization: Bearer <token>\" " + feedURL() + "weight" }));
    if (native("feedStatus")) {
      try {
        var live = JSON.parse(window.AndroidApp.feedStatus());
        fStatus.textContent = live.running ? "Running on port " + live.port + "." : "Not running.";
      } catch (e) { /* ignore */ }
    }
    fCard.appendChild(fStatus);
    panel.appendChild(fCard);

    var dCard = UI.el("section", { class: "card", "aria-labelledby": "s-look" });
    dCard.appendChild(UI.el("h2", { id: "s-look", text: "Look and input" }));
    var tseg = UI.el("div", { class: "seg", "aria-label": "theme" });
    [["system", "Auto"], ["dark", "Dark"], ["light", "Light"], ["contrast", "Contrast"]].forEach(function (pair) {
      var b = UI.el("button", { type: "button", class: "btn", text: pair[1],
        "aria-pressed": st.theme === pair[0] ? "true" : "false" });
      b.addEventListener("click", function () { st.theme = pair[0]; Store.save(); applySettings(); renderSettings(); });
      tseg.appendChild(b);
    });
    dCard.appendChild(tseg);
    var sseg = UI.el("div", { class: "seg", style: "margin-top:.4rem", "aria-label": "text size" });
    [[1, "Normal"], [1.15, "Large"], [1.3, "Largest"]].forEach(function (pair) {
      var b = UI.el("button", { type: "button", class: "btn", text: pair[1],
        "aria-pressed": Number(st.textScale) === pair[0] ? "true" : "false" });
      b.addEventListener("click", function () { st.textScale = pair[0]; Store.save(); applySettings(); renderSettings(); });
      sseg.appendChild(b);
    });
    dCard.appendChild(sseg);
    var iseg = UI.el("div", { class: "seg", style: "margin-top:.4rem", "aria-label": "number input" });
    [["numpad", "Built-in pad only"], ["keyboard", "Also my keyboard"]].forEach(function (pair) {
      var b = UI.el("button", { type: "button", class: "btn", text: pair[1],
        "aria-pressed": st.input === pair[0] ? "true" : "false" });
      b.addEventListener("click", function () { st.input = pair[0]; Store.save(); renderSettings(); });
      iseg.appendChild(b);
    });
    dCard.appendChild(iseg);
    panel.appendChild(dCard);

    var dataCard = UI.el("section", { class: "card", "aria-labelledby": "s-data" });
    dataCard.appendChild(UI.el("h2", { id: "s-data", text: "Data" }));
    dataCard.appendChild(UI.el("p", { class: "card-note", text: s.foods.length + " foods · " +
      Object.keys(s.days).length + " days · " + s.weighIns.length + " weigh-ins" }));
    var dump = UI.el("textarea", { "aria-label": "exported data", placeholder: "Press Export for a copy" });
    var exportStatus = UI.el("p", { class: "card-note", role: "status" });
    var onPhone = !!(window.AndroidApp && window.AndroidApp.platform && window.AndroidApp.platform() === "android");
    dataCard.appendChild(UI.el("div", { class: "btns" }, [
      UI.el("button", { type: "button", class: "btn action", text: "Export",
        onclick: function () {
          var text = JSON.stringify(Store.get(), null, 1);
          dump.value = text;
          var where = "";
          if (onPhone) { try { where = window.AndroidApp.saveFile("akkofakko-export-" + UI.todayISO() + ".json", text) || ""; } catch (e) { where = ""; } }
          exportStatus.textContent = Math.round(text.length / 1024) + " kB" + (where ? " → " + where : " in the box");
          UI.say("Exported " + Math.round(text.length / 1024) + " kilobytes.");
        } }),
      UI.el("button", { type: "button", class: "btn line", text: "Import",
        onclick: function () {
          try {
            var data = JSON.parse(dump.value);
            if (!data.foods || !data.days) throw new Error("not an Akko Fakko export");
            window.localStorage.setItem(Store.KEY, JSON.stringify(data));
            Store.load();
            applySettings();
            renderSettings();
            UI.say("Imported.");
          } catch (e) { UI.toast("Import failed: " + e.message, "warn"); }
        } }),
      UI.el("button", { type: "button", class: "btn line", text: "Re-import workbook",
        onclick: function () { seedFromFile(function () { renderSettings(); }); } }),
      UI.el("button", { type: "button", class: "btn", text: "Erase everything",
        onclick: function () {
          confirmSheet("Erase everything?", "Deletes every entry, note and report on this device.", "Erase", function () {
            window.localStorage.removeItem(Store.KEY);
            Store.load();
            applySettings();
            renderSettings();
            UI.say("Everything erased.");
          });
        } })
    ]));
    dataCard.appendChild(exportStatus);
    dataCard.appendChild(dump);
    panel.appendChild(dataCard);
    refreshHeader();
  }

  function toggleButton(label, on, onchange) {
    var b = UI.el("button", { type: "button", class: "btn", text: label,
      "aria-pressed": on ? "true" : "false", "aria-label": label + (on ? ", on" : ", off") });
    b.addEventListener("click", function () {
      var next = b.getAttribute("aria-pressed") !== "true";
      b.setAttribute("aria-pressed", next ? "true" : "false");
      b.setAttribute("aria-label", label + (next ? ", on" : ", off"));
      onchange(next);
      UI.say(label + (next ? " on." : " off."));
    });
    return b;
  }

  /* ================================================================= tabs - */
  var TABS = [
    ["today", "Today", "i-today"],
    ["foods", "Foods", "i-foods"],
    ["weight", "Weight", "i-weight"],
    ["review", "Review", "i-review"],
    ["journal", "Journal", "i-journal"]
  ];

  function selectTab(name) {
    view.tab = name;
    UI.$$(".tabbar [role=tab]").forEach(function (t) {
      var on = t.dataset.tab === name;
      t.setAttribute("aria-selected", on ? "true" : "false");
      t.tabIndex = on ? 0 : -1;
    });
    UI.$$("[role=tabpanel]").forEach(function (p) { p.hidden = p.id !== "panel-" + name; });
    render();
    var tab = UI.$('.tabbar [role=tab][data-tab="' + name + '"]');
    UI.say((tab ? tab.textContent.trim() : name) + " tab");
  }

  function render() {
    if (view.tab === "today") renderToday();
    else if (view.tab === "foods") renderFoods();
    else if (view.tab === "weight") renderWeight();
    else if (view.tab === "review") renderReview();
    else if (view.tab === "journal") renderJournal();
    else if (view.tab === "settings") renderSettings();
    /* only Foods and Weight have a pinned action */
    if (view.tab !== "foods" && view.tab !== "weight") clearDock();
    fitFooter();
    refreshHeader();
  }

  function boot() {
    Store.load();
    UI.initLive();
    applySettings();

    /* Every write goes out to the feed as well, debounced, but only when the
       feed is switched on. */
    var realSave = Store.save;
    Store.save = function () {
      var ok = realSave.apply(Store, arguments);
      publishFeedSoon();
      return ok;
    };

    if (native("bodyweightRestoreFolder") && Store.get().settings.bodyweight.lastWrite) {
      /* the shell keeps the folder URI itself; nothing to do here but offer the call */
      window.AndroidApp.bodyweightRestoreFolder("");
    }
    var feed = Store.get().settings.feed;
    if (feed && feed.enabled && native("feedStart")) {
      window.AndroidApp.feedStart(feed.port, feed.token, feed.allowLan);
      publishFeed();
    }

    var bar = UI.$(".tabbar .inner");
    TABS.forEach(function (t, i) {
      var b = UI.el("button", { type: "button", role: "tab", id: "tab-" + t[0],
        "aria-controls": "panel-" + t[0], "aria-selected": i === 0 ? "true" : "false",
        tabindex: i === 0 ? "0" : "-1", dataset: { tab: t[0] } }, [
        svgIcon(t[2], "ic"),
        UI.el("span", { text: t[1] })
      ]);
      b.addEventListener("click", function () { selectTab(t[0]); });
      b.addEventListener("keydown", function (ev) {
        var idx = TABS.findIndex(function (x) { return x[0] === view.tab; });
        if (ev.key === "ArrowRight") { ev.preventDefault(); selectTab(TABS[(idx + 1) % TABS.length][0]); UI.focus(UI.$('.tabbar [data-tab="' + view.tab + '"]')); }
        if (ev.key === "ArrowLeft") { ev.preventDefault(); selectTab(TABS[(idx - 1 + TABS.length) % TABS.length][0]); UI.focus(UI.$('.tabbar [data-tab="' + view.tab + '"]')); }
      });
      bar.appendChild(b);
    });

    var settingsBtn = UI.$("#settingsBtn");
    if (settingsBtn) {
      settingsBtn.addEventListener("click", function () {
        if (view.tab === "settings") { selectTab("today"); return; }
        UI.$$("[role=tabpanel]").forEach(function (p) { p.hidden = p.id !== "panel-settings"; });
        view.tab = "settings";
        UI.$$(".tabbar [role=tab]").forEach(function (t) { t.setAttribute("aria-selected", "false"); });
        renderSettings();
        UI.say("Settings");
      });
    }

    AI.speech.setListener(function (state) {
      var node = UI.$("#speak-status");
      if (node) node.textContent = state.speaking ? "Speaking…" : "";
    });

    render();
    if (!Store.get().foods.length) seedFromFile(function () { render(); });

    /* the footer height is measured, not guessed, so the last row of a screen
       lands just above the tab bar and its dock */
    window.addEventListener("resize", refit);
    window.addEventListener("orientationchange", refit);
    if (window.ResizeObserver) new ResizeObserver(fitFooter).observe(UI.$(".tabbar"));
  }

  /* The phone's Back button calls this. Returns true if it closed something. */
  function back() {
    return UI.Overlays.closeTop();
  }

  return { boot: boot, render: render, selectTab: selectTab, view: view, back: back,
    onScanResult: onScanResult };
})();

document.addEventListener("DOMContentLoaded", function () { App.boot(); });
