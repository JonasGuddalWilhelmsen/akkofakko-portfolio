/* Weight-trend chart, in the spirit of the MacroFactor trend box: it zooms
   and pans, but every gesture also has a button next to it, and the same
   numbers are printed in a table underneath so the chart is usable without
   seeing it at all. */
"use strict";

var WeightChart = (function () {
  var NS = "http://www.w3.org/2000/svg";

  function svgEl(name, attrs) {
    var n = document.createElementNS(NS, name);
    if (attrs) Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    return n;
  }

  function create(container, opts) {
    var trend = (opts.trend || []).filter(function (p) { return p.kg !== null; });
    var weigh = (opts.weighIns || []).filter(function (p) { return p.kg !== null; });
    var weighByDate = {};
    weigh.forEach(function (p) { weighByDate[p.date] = p.kg; });

    /* tall = the full-screen view: more height, no kg labels down the left
       (the readout carries the numbers instead) and almost no side margin, so
       the trend actually fills the screen. */
    var tall = !!opts.tall;
    var W = 480, H = tall ? 780 : 320;
    var pad = tall ? { l: 12, r: 18, t: 34, b: 52 } : { l: 88, r: 36, t: 30, b: 46 };
    var showAxis = !tall;
    var view = { i0: 0, i1: Math.max(1, trend.length - 1) };
    var marker = opts.marker || null;
    var selected = opts.selected || null;

    var root = UI.el("button", { type: "button", class: "chartbox",
      "aria-label": tall ? "Weight chart. Tap a line for its weight. Use left and right arrow keys to explore dates, up and down to switch lines." :
        "Weight chart. Open full screen." });
    var svg = svgEl("svg", {
      viewBox: "0 0 " + W + " " + H, role: "img", focusable: "false"
    });
    root.appendChild(svg);
    var caption = null;
    if (!opts.captionTarget) {
      caption = UI.el("span", { class: "card-note", style: "margin:.4rem 0 0" });
      root.appendChild(caption);
    }
    container.appendChild(root);

    var defaultDays = opts.days || 90;
    var end0 = trend.length - 1;
    view = { i0: Math.max(0, end0 - defaultDays), i1: end0 };

    function visibleIndexes() {
      var out = [];
      for (var i = view.i0; i <= view.i1 && i < trend.length; i++) out.push(i);
      return out;
    }

    function scale() {
      var idx = visibleIndexes();
      var kgs = idx.map(function (i) { return trend[i].kg; });
      idx.forEach(function (i) {
        var w = weighByDate[trend[i].date];
        if (w !== undefined) kgs.push(w);
      });
      var min = Math.min.apply(null, kgs), max = Math.max.apply(null, kgs);
      if (max - min < 1) { var mid = (max + min) / 2; min = mid - 0.6; max = mid + 0.6; }
      var padK = (max - min) * 0.12;
      min -= padK; max += padK;
      var x = function (i) {
        var f = (i - view.i0) / Math.max(1, view.i1 - view.i0);
        return pad.l + f * (W - pad.l - pad.r);
      };
      var y = function (kg) {
        return H - pad.b - ((kg - min) / (max - min)) * (H - pad.t - pad.b);
      };
      return { x: x, y: y, min: min, max: max, idx: idx };
    }

    function niceTicks(min, max) {
      var span = max - min;
      var candidates = [0.1, 0.2, 0.25, 0.5, 1, 2, 5];
      var step = candidates[candidates.length - 1];
      for (var i = 0; i < candidates.length; i++) {
        if (span / candidates[i] <= 6) { step = candidates[i]; break; }
      }
      var out = [];
      var start = Math.ceil(min / step) * step;
      for (var v = start; v <= max + 1e-9; v += step) out.push(UI.round(v, 2));
      return out;
    }

    function draw() {
      UI.clear(svg);
      var sc = scale();
      if (!sc.idx.length) { updateCaption(); updateSelection(); return; }

      /* horizontal grid + kg labels */
      niceTicks(sc.min, sc.max).forEach(function (v) {
        svg.appendChild(svgEl("line", {
          class: "gridline", x1: pad.l, x2: W - pad.r, y1: sc.y(v), y2: sc.y(v)
        }));
        if (showAxis) {
          var t = svgEl("text", { class: "axis-text", x: pad.l - 10, y: sc.y(v) + 7, "text-anchor": "end" });
          t.textContent = v.toFixed(1) + " kg";
          svg.appendChild(t);
        }
      });

      /* date labels: first, middle, last, anchored inwards so neither end is
         clipped when the chart runs to the edge of the screen */
      var first = sc.idx[0], last = sc.idx[sc.idx.length - 1], mid = sc.idx[Math.floor(sc.idx.length / 2)];
      [[first, "start", 2], [mid, "middle", 0], [last, "end", -2]].forEach(function (pair) {
        var t = svgEl("text", { class: "axis-text", x: sc.x(pair[0]) + pair[2], y: H - pad.b + 30,
          "text-anchor": pair[1] });
        t.textContent = UI.shortDate(trend[pair[0]].date);
        svg.appendChild(t);
      });

      /* a yellow line straight through the scale readings, so every weigh-in is
         joined up; the mint line below is the moving average */
      var raw = "";
      var rawPoints = 0;
      sc.idx.forEach(function (i) {
        var kg = weighByDate[trend[i].date];
        if (kg === undefined) return;
        raw += (rawPoints === 0 ? "M" : "L") + sc.x(i).toFixed(1) + " " + sc.y(kg).toFixed(1) + " ";
        rawPoints++;
      });
      if (rawPoints > 1) {
        svg.appendChild(svgEl("path", { class: "rawline", d: raw.trim() }));
      }

      /* the smoothed trend line */
      var d = sc.idx.map(function (i, n) {
        return (n === 0 ? "M" : "L") + sc.x(i).toFixed(1) + " " + sc.y(trend[i].kg).toFixed(1);
      }).join(" ");
      svg.appendChild(svgEl("path", { class: "trendline", d: d, "stroke-width": 3.5 }));

      /* dashed marker for the day being viewed elsewhere in the app */
      if (marker && marker >= trend[sc.idx[0]].date && marker <= trend[sc.idx[sc.idx.length - 1]].date) {
        for (var i = sc.idx[0]; i <= sc.idx[sc.idx.length - 1]; i++) {
          if (trend[i].date === marker) {
            svg.appendChild(svgEl("line", {
              class: "marker-line", x1: sc.x(i), x2: sc.x(i), y1: pad.t, y2: H - pad.b
            }));
            var mt = svgEl("text", {
              class: "axis-text", x: Math.min(sc.x(i) + 10, W - pad.r - 150), y: pad.t + 2
            });
            mt.textContent = "viewing " + UI.shortDate(marker);
            svg.appendChild(mt);
            break;
          }
        }
      }

      /* A persistent crosshair and point show exactly which line was picked. */
      var selectedIndex = selected ? trend.findIndex(function (p) { return p.date === selected.date; }) : -1;
      if (selectedIndex >= view.i0 && selectedIndex <= view.i1 && selectedIndex >= 0) {
        var selectedKg = selected.series === "reading" ? weighByDate[selected.date] : trend[selectedIndex].kg;
        if (selectedKg !== undefined) {
          svg.appendChild(svgEl("line", { class: "marker-line", x1: sc.x(selectedIndex), x2: sc.x(selectedIndex),
            y1: pad.t, y2: H - pad.b }));
          svg.appendChild(svgEl("circle", { class: selected.series === "reading" ? "dot-scale-sel" : "dot-trend-sel",
            cx: sc.x(selectedIndex), cy: sc.y(selectedKg), r: 7 }));
        }
      }

      /* last trend value labelled */
      var lastIdx = sc.idx[sc.idx.length - 1];
      var lt = svgEl("text", {
        class: "axis-text", x: Math.min(sc.x(lastIdx) - 96, W - pad.r - 136), y: sc.y(trend[lastIdx].kg) - 16
      });
      lt.textContent = trend[lastIdx].kg.toFixed(1) + " kg trend";
      svg.appendChild(lt);

      updateCaption();
      updateSelection();
    }

    function updateSelection() {
      if (!opts.selectionTarget) return;
      var p = selected && trend.find(function (p) { return p.date === selected.date; });
      var kg = p && (selected.series === "reading" ? weighByDate[p.date] : p.kg);
      UI.clear(opts.selectionTarget);
      if (!p || kg === undefined) {
        opts.selectionTarget.appendChild(UI.el("span", { class: "value", text: "Tap a line" }));
        opts.selectionTarget.appendChild(UI.el("span", { class: "detail", text: "See its weight and date" }));
        return;
      }
      opts.selectionTarget.appendChild(UI.el("span", { class: "value", text: kg.toFixed(1) + " kg" }));
      opts.selectionTarget.appendChild(UI.el("span", { class: "detail", text:
        (selected.series === "reading" ? "Scale reading" : "Trend") + " · " + UI.shortDate(p.date) + " " + p.date.slice(0, 4) }));
    }

    function windowStats() {
      var idx = visibleIndexes();
      if (!idx.length) return null;
      var kgs = idx.map(function (i) { return trend[i].kg; });
      var maxI = idx[kgs.indexOf(Math.max.apply(null, kgs))];
      var minI = idx[kgs.indexOf(Math.min.apply(null, kgs))];
      var first = trend[idx[0]], last = trend[idx[idx.length - 1]];
      var scales = idx.filter(function (i) { return weighByDate[trend[i].date] !== undefined; }).length;
      return {
        first: first, last: last,
        changeKg: UI.round(last.kg - first.kg, 2),
        max: { date: trend[maxI].date, kg: trend[maxI].kg },
        min: { date: trend[minI].date, kg: trend[minI].kg },
        days: idx.length,
        scales: scales,
        weeklyAvg: UI.round((last.kg - first.kg) / Math.max(1, idx.length - 1) * 7, 2)
      };
    }

    function setCaption(text) {
      if (caption) caption.textContent = text;
      if (opts.captionTarget) opts.captionTarget.textContent = text;
    }

    function updateCaption() {
      var st = windowStats();
      if (!st) {
        setCaption("No weight data in this window.");
        svg.setAttribute("aria-label", "Weight trend chart with no data in this window.");
        return;
      }
      /* the short line is what is on screen; the long sentence is what a
         screen reader reads, so nothing has to be said twice out loud */
      setCaption(UI.shortDate(st.first.date) + " – " + UI.shortDate(st.last.date) + " · " + st.days + " days · " +
        UI.signed(st.changeKg, 2, "kg") + " · " + st.scales + " readings");
      svg.setAttribute("aria-label", "Weight trend chart. The faint line joins the individual weigh-ins; " +
        "the brighter line is the moving average. Showing " + UI.longDate(st.first.date) + " to " +
        UI.longDate(st.last.date) + ", " + st.days + " " + UI.plural(st.days, "day", "days") + " and " + st.scales +
        " scale " + UI.plural(st.scales, "reading", "readings") + ". Trend moved " + UI.signed(st.changeKg, 2, "kilogrammes") +
        ", about " + UI.signed(st.weeklyAvg, 2, "kilogrammes") + " per week. Highest " + st.max.kg.toFixed(1) +
        " kilogrammes on " + UI.longDate(st.max.date) + ", lowest " + st.min.kg.toFixed(1) +
        " kilogrammes on " + UI.longDate(st.min.date) + ". The same numbers are in the weekly averages table below.");
    }

    function announce() {
      var st = windowStats();
      if (st) UI.say("Chart window " + UI.longDate(st.first.date) + " to " + UI.longDate(st.last.date) +
        ". " + st.days + " days. Trend " + UI.signed(st.changeKg, 2, "kilogrammes") + " over the window.");
    }

    /* ---- gestures ---------------------------------------------------- */
    var pointers = {};
    var lastPinch = null;
    var lastPanX = null;
    var gestureStart = null;
    var moved = false;
    var suppressClick = false;

    function zoom(factor, anchorIdx) {
      if (trend.length < 2) return;
      var span = view.i1 - view.i0;
      var next = Math.round(span * factor);
      next = Math.min(trend.length - 1, Math.max(4, next));
      var anchor = anchorIdx === undefined ? view.i0 + span / 2 : anchorIdx;
      var leftFrac = span === 0 ? 0.5 : (anchor - view.i0) / span;
      var i0 = Math.round(anchor - next * leftFrac);
      i0 = Math.max(0, Math.min(trend.length - 1 - next, i0));
      view = { i0: i0, i1: i0 + next };
      draw();
      announce();
      if (opts.onView) opts.onView(view.i1 - view.i0, trend.length);
    }

    function pan(delta) {
      if (!trend.length) return;
      var span = view.i1 - view.i0;
      var i0 = Math.max(0, Math.min(trend.length - 1 - span, view.i0 + delta));
      view = { i0: i0, i1: i0 + span };
      draw();
    }

    function idxFromPx(clientX) {
      var matrix = svg.getScreenCTM();
      if (!matrix) return view.i0;
      var vx = (clientX - matrix.e) / matrix.a;
      var f = (vx - pad.l) / (W - pad.l - pad.r);
      return Math.round(view.i0 + f * (view.i1 - view.i0));
    }

    /* Hit-test the actual rendered segments, including SVG letterboxing. Snap
       to a real sample, never invent a weigh-in between two readings. */
    function nearestPoint(clientX, clientY) {
      var sc = scale(), matrix = svg.getScreenCTM();
      if (!sc.idx.length || !matrix) return null;
      var best = null, distance = Infinity;
      ["trend", "reading"].forEach(function (series) {
        var points = sc.idx.filter(function (i) { return series === "trend" || weighByDate[trend[i].date] !== undefined; })
          .map(function (i) {
            var kg = series === "trend" ? trend[i].kg : weighByDate[trend[i].date];
            return { i: i, x: matrix.a * sc.x(i) + matrix.e, y: matrix.d * sc.y(kg) + matrix.f };
          });
        points.forEach(function (b, n) {
          var a = points[Math.max(0, n - 1)];
          var dx = b.x - a.x, dy = b.y - a.y;
          var length = dx * dx + dy * dy;
          var t = length ? Math.max(0, Math.min(1, ((clientX - a.x) * dx + (clientY - a.y) * dy) / length)) : 0;
          var d = Math.hypot(clientX - a.x - t * dx, clientY - a.y - t * dy);
          if (d < distance) {
            distance = d;
            best = { date: trend[t < 0.5 ? a.i : b.i].date, series: series };
          }
        });
      });
      return best;
    }

    root.addEventListener("click", function (ev) {
      if (suppressClick) { suppressClick = false; return; }
      var pick = ev.detail ? nearestPoint(ev.clientX, ev.clientY) : selected;
      if (!tall && opts.onOpen) { opts.onOpen(pick); return; }
      if (!pick && trend.length) pick = { date: trend[view.i1].date, series: "trend" };
      if (pick) { selected = pick; draw(); }
    });

    root.addEventListener("keydown", function (ev) {
      if (!tall || !trend.length || ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].indexOf(ev.key) < 0) return;
      ev.preventDefault();
      var i = selected ? trend.findIndex(function (p) { return p.date === selected.date; }) : view.i1;
      i = Math.max(view.i0, Math.min(view.i1, i));
      var series = selected ? selected.series : "trend";
      if (ev.key === "ArrowUp") series = "trend";
      else if (ev.key === "ArrowDown") series = "reading";
      else {
        var step = ev.key === "ArrowLeft" ? -1 : 1;
        var next = i + step;
        while (next >= view.i0 && next <= view.i1) {
          if (series === "trend" || weighByDate[trend[next].date] !== undefined) { i = next; break; }
          next += step;
        }
      }
      if (series === "reading" && weighByDate[trend[i].date] === undefined) {
        var readings = visibleIndexes().filter(function (j) { return weighByDate[trend[j].date] !== undefined; });
        if (!readings.length) return;
        i = readings.reduce(function (best, j) { return Math.abs(j - i) < Math.abs(best - i) ? j : best; });
      }
      selected = { date: trend[i].date, series: series };
      draw();
    });

    svg.addEventListener("pointerdown", function (ev) {
      if (!tall) return;
      svg.setPointerCapture(ev.pointerId);
      if (!Object.keys(pointers).length) {
        gestureStart = { x: ev.clientX, y: ev.clientY };
        moved = false;
        suppressClick = false;
      } else moved = true;
      pointers[ev.pointerId] = { x: ev.clientX, y: ev.clientY };
      lastPinch = null;
      lastPanX = ev.clientX;
    });

    svg.addEventListener("pointermove", function (ev) {
      if (!pointers[ev.pointerId]) return;
      pointers[ev.pointerId] = { x: ev.clientX, y: ev.clientY };
      var ids = Object.keys(pointers);
      if (gestureStart && Math.hypot(ev.clientX - gestureStart.x, ev.clientY - gestureStart.y) > 8) moved = true;
      if (ids.length >= 2) {
        moved = true;
        var a = pointers[ids[0]], b = pointers[ids[1]];
        var dist = Math.abs(a.x - b.x);
        if (lastPinch) {
          var factor = lastPinch / Math.max(1, dist);
          if (Math.abs(1 - factor) > 0.02) zoom(factor, idxFromPx((a.x + b.x) / 2));
        }
        lastPinch = dist;
        return;
      }
      if (moved && lastPanX !== null) {
        var matrix = svg.getScreenCTM();
        var span = view.i1 - view.i0;
        var perPx = span / (matrix.a * (W - pad.l - pad.r));
        var delta = Math.round((lastPanX - ev.clientX) * perPx);
        if (delta !== 0) { pan(delta); lastPanX = ev.clientX; }
      }
    });

    function endPointer(ev) {
      if (!pointers[ev.pointerId]) return;
      if (gestureStart && Math.hypot(ev.clientX - gestureStart.x, ev.clientY - gestureStart.y) > 8) moved = true;
      suppressClick = moved || ev.type === "pointercancel";
      delete pointers[ev.pointerId];
      if (Object.keys(pointers).length === 0) {
        gestureStart = null;
        lastPanX = null;
        lastPinch = null;
      } else lastPanX = null;
    }
    svg.addEventListener("pointerup", endPointer);
    svg.addEventListener("pointercancel", endPointer);
    svg.addEventListener("wheel", function (ev) {
      if (!tall) return;
      ev.preventDefault();
      zoom(ev.deltaY > 0 ? 1.2 : 0.83, idxFromPx(ev.clientX));
    }, { passive: false });

    draw();
    updateCaption();

    /* Match the full-screen plot to its available space rather than leaving
       wide gutters when controls or larger text change its aspect ratio. */
    var resize = tall && window.ResizeObserver ? new ResizeObserver(function () {
      var rect = svg.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      var height = Math.max(160, Math.round(W * rect.height / rect.width));
      if (height !== H) {
        H = height;
        svg.setAttribute("viewBox", "0 0 " + W + " " + H);
        draw();
      }
    }) : null;
    if (resize) resize.observe(svg);

    return {
      root: root,
      destroy: function () { if (resize) resize.disconnect(); },
      zoomIn: function () { zoom(0.7); },
      zoomOut: function () { zoom(1.4); },
      panLeft: function () { pan(-Math.round((view.i1 - view.i0) / 4)); draw(); },
      panRight: function () { pan(Math.round((view.i1 - view.i0) / 4)); draw(); },
      setRange: function (days) {
        var end = trend.length - 1;
        view = { i0: Math.max(0, end - days), i1: end };
        var picked = selected ? trend.findIndex(function (p) { return p.date === selected.date; }) : -1;
        if (trend.length && (picked < view.i0 || picked > view.i1 || picked < 0)) {
          selected = { date: trend[view.i1].date, series: "trend" };
        }
        draw(); announce();
      },
      visibleDays: function () { return view.i1 - view.i0; },
      totalDays: function () { return trend.length; },
      setMarker: function (date, selectedDate) {
        marker = date;
        if (selectedDate !== undefined) selected = selectedDate;
        draw();
      },
      windowStats: windowStats,
      trend: trend,
      weighByDate: weighByDate,
      firstDate: trend.length ? trend[0].date : null,
      lastDate: trend.length ? trend[trend.length - 1].date : null
    };
  }

  return { create: create };
})();
