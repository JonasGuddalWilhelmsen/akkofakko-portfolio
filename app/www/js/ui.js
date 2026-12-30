/* Small DOM + formatting helpers. Everything is plain ES2019 so it runs
   unmodified inside the Android WebView. */
"use strict";

var UI = (function () {
  var doc = document;

  function el(tag, props, children) {
    var node = doc.createElement(tag);
    if (props) {
      Object.keys(props).forEach(function (k) {
        var v = props[k];
        if (v === null || v === undefined || v === false) return;
        if (k === "class") node.className = v;
        else if (k === "text") node.textContent = v;
        else if (k === "html") node.innerHTML = v;
        else if (k === "dataset") Object.keys(v).forEach(function (d) { node.dataset[d] = v[d]; });
        else if (k.slice(0, 2) === "on") node.addEventListener(k.slice(2), v);
        else node.setAttribute(k, v === true ? "" : String(v));
      });
    }
    (children || []).forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      node.appendChild(typeof c === "string" ? doc.createTextNode(c) : c);
    });
    return node;
  }

  function $(sel, root) { return (root || doc).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || doc).querySelectorAll(sel)); }

  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); return node; }

  /* ---- dates -------------------------------------------------------- */
  var DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July",
    "August", "September", "October", "November", "December"];

  function iso(date) {
    return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate());
  }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function parseISO(str) {
    var p = String(str).split("-");
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }
  function todayISO() { return iso(new Date()); }
  function addDays(isoStr, n) {
    var d = parseISO(isoStr);
    d.setDate(d.getDate() + n);
    return iso(d);
  }
  function dayDiff(a, b) {
    return Math.round((parseISO(b) - parseISO(a)) / 86400000);
  }
  /* Spoken-friendly date: "Monday 28 December 2026" */
  function longDate(isoStr) {
    var d = parseISO(isoStr);
    return DAY_NAMES[d.getDay()] + " " + d.getDate() + " " + MONTHS[d.getMonth()] + " " + d.getFullYear();
  }
  function shortDate(isoStr) {
    var d = parseISO(isoStr);
    return d.getDate() + " " + MONTHS[d.getMonth()].slice(0, 3);
  }
  function weekdayShort(isoStr) { return DAY_NAMES[parseISO(isoStr).getDay()].slice(0, 3); }

  /* Monday-based week start. */
  function weekStart(isoStr) {
    var d = parseISO(isoStr);
    var shift = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - shift);
    return iso(d);
  }

  /* ---- numbers ------------------------------------------------------ */
  function round(n, places) {
    var f = Math.pow(10, places || 0);
    return Math.round((Number(n) || 0) * f) / f;
  }
  function num(n, places) {
    if (n === null || n === undefined || isNaN(n)) return "—";
    var v = round(n, places === undefined ? 0 : places);
    return String(v);
  }
  /* Grams and kg only — no ounces, no pounds, no millilitres of food. */
  function grams(n) { return n === null || n === undefined || isNaN(n) ? "—" : round(n, n < 10 ? 1 : 0) + " g"; }
  function kg(n) { return n === null || n === undefined || isNaN(n) ? "—" : round(n, 1).toFixed(1) + " kg"; }
  function kcal(n) { return n === null || n === undefined || isNaN(n) ? "—" : Math.round(n).toLocaleString("en-GB") + " kcal"; }
  function pct(n) { return round(n, 0) + "%"; }
  function signed(n, places, unit) {
    var v = round(n, places === undefined ? 1 : places);
    var sign = v > 0 ? "+" : v < 0 ? "−" : "";
    return sign + Math.abs(v).toFixed(places === undefined ? 1 : places) + (unit ? " " + unit : "");
  }
  function plural(n, one, many) { return n === 1 ? one : many; }

  /* ---- announcements ------------------------------------------------ */
  var live = null;
  function initLive() {
    live = $("#live");
  }
  function say(message) {
    if (!live) return;
    if (live.textContent === message) {
      /* the same sentence again: clear and re-set so it is announced twice */
      live.textContent = "";
      window.setTimeout(function () { live.textContent = message; }, 30);
    } else {
      /* otherwise one write, one event: a clear-then-set pair makes a screen
         reader queue two announcements for every line */
      live.textContent = message;
    }
  }

  var toaster = null;
  function toast(message, kind) {
    if (!toaster) toaster = $(".toaster");
    if (!toaster) return;
    var node = el("div", { class: "toast", role: "status", text: message });
    if (kind === "warn") node.style.borderColor = "var(--sand)";
    toaster.appendChild(node);
    window.setTimeout(function () {
      if (node.parentNode) node.parentNode.removeChild(node);
    }, kind === "warn" ? 7000 : 4000);
  }

  function focus(node) {
    if (!node) return;
    node.focus({ preventScroll: false });
    if (typeof node.scrollIntoView === "function") {
      var r = node.getBoundingClientRect();
      if (r.top < 0 || r.bottom > window.innerHeight) node.scrollIntoView({ block: "center" });
    }
  }

  /* Anything that covers the page — a sheet, the keypad, the full screen chart —
     registers its own close function here. The phone's Back button asks the page
     to close the top one instead of closing the app. */
  var Overlays = (function () {
    var stack = [];
    function sync() {
      if (window.AndroidApp && window.AndroidApp.setOverlayOpen) {
        try { window.AndroidApp.setOverlayOpen(stack.length > 0); } catch (e) { /* ignore */ }
      }
    }
    return {
      push: function (close) { stack.push(close); sync(); },
      remove: function (close) {
        var i = stack.indexOf(close);
        if (i !== -1) stack.splice(i, 1);
        sync();
      },
      closeTop: function () {
        var top = stack[stack.length - 1];
        if (!top) return false;
        top();
        return true;
      },
      count: function () { return stack.length; }
    };
  })();

  /* ---------------------------------------------------- behind an overlay -- */
  /* A sheet, the keypad or the full screen chart covers the page. Everything
     behind it — the page and the tab bar — is hidden from assistive tech and
     made inert while an overlay is open, so a screen reader swiping forward
     cannot land on the tabs or on the page underneath. The live regions are
     left alone: they are how the app speaks. */
  var BEHIND = ["#app", ".tabbar", "a.skip"];

  function syncBehind() {
    var open = false;
    $$('[role="dialog"]').forEach(function (node) {
      if (node.parentNode === doc.body) open = true;
    });
    if (!open) {
      /* A dimming layer only makes sense under a dialog. Any left behind would
         sit over the whole app, dimmed and swallowing every tap, so sweep. */
      $$(".scrim").forEach(function (node) {
        if (node.parentNode) node.parentNode.removeChild(node);
      });
    } else {
      /* Hiding an element that still holds focus is what makes a screen reader
         jump or lose its place, so let go of anything outside the overlay
         before the page behind it goes inert. */
      var active = doc.activeElement;
      if (active && active !== doc.body && !active.closest('[role="dialog"]')) {
        active.blur();
      }
    }
    BEHIND.forEach(function (sel) {
      $$(sel).forEach(function (node) {
        if (open) {
          node.setAttribute("aria-hidden", "true");
          node.setAttribute("inert", "");
        } else {
          node.removeAttribute("aria-hidden");
          node.removeAttribute("inert");
        }
      });
    });
  }

  /* Coming back to the app: tidy the overlay state whenever the page becomes
     visible again, so a stuck dimming layer or a background left hidden cannot
     outlive a screen lock. */
  doc.addEventListener("visibilitychange", function () {
    if (doc.visibilityState === "visible") syncBehind();
  });
  window.addEventListener("focus", function () { syncBehind(); });

  return {
    el: el, $: $, $$: $$, clear: clear, doc: doc,
    Overlays: Overlays, syncBehind: syncBehind,
    iso: iso, parseISO: parseISO, todayISO: todayISO, addDays: addDays, dayDiff: dayDiff,
    longDate: longDate, shortDate: shortDate, weekdayShort: weekdayShort, weekStart: weekStart,
    DAY_NAMES: DAY_NAMES, MONTHS: MONTHS,
    round: round, num: num, grams: grams, kg: kg, kcal: kcal, pct: pct, signed: signed, plural: plural,
    initLive: initLive, say: say, toast: toast, focus: focus
  };
})();
