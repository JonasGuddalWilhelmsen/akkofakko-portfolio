/* In-app number pad. MacroFactor-style keys, so the on-screen / braille
   keyboard never has to open. Every key is a real button, so TalkBack reads
   it and a braille display can move through them like any other control.
   The system keyboard is only offered when it is switched on in Settings. */
"use strict";

var Numpad = (function () {
  var current = null;      /* {opts, value} */
  var returnFocus = null;  /* where focus goes back to when the pad closes */

  function build(opts) {
    var wrap = UI.el("div", { class: "numpad-wrap" });

    /* the readout row: the number on the left, the unit on the right */
    var readout = UI.el("output", {
      id: "numpad-value",
      "aria-live": "polite",
      "aria-atomic": "true",
      "aria-label": "amount in " + (opts.unitLabel || opts.unit || "grams")
    }, [opts.initial !== undefined && opts.initial !== null && opts.initial !== "" ? String(opts.initial) : "0"]);
    var row = UI.el("div", { class: "readout-row active" }, [
      readout,
      UI.el("span", { class: "unit", text: opts.unitLabel || opts.unit || "grams" })
    ]);
    wrap.appendChild(row);

    var preview = UI.el("p", { class: "numpad-preview", role: "status" });
    wrap.appendChild(preview);

    /* calculator grid: digits in a three by three block with a fourth column for
       the extra keys, and the actions in the bottom right corner */
    var grid = UI.el("div", { class: "numpad" });
    var quicks = (opts.quick || []).slice(0, 2);
    function key(label, value, className, aria) {
      var b = UI.el("button", {
        type: "button", class: "key " + (className || ""), text: label,
        "aria-label": aria || label
      });
      b.addEventListener("click", function () { press(value); });
      return b;
    }
    var back = key("⌫", "back", "act", "delete last digit");
    /* first three rows: one to nine in a block, with the fourth column for the
       quick adds (or clear and delete when there are none) */
    ["1", "2", "3"].forEach(function (d) { grid.appendChild(key(d, d)); });
    grid.appendChild(quicks[0]
      ? key(quicks[0].label, "q0", "quick", "add " + quicks[0].add + " " + (opts.unit || "grams"))
      : key("C", "clear", "act", "clear"));
    ["4", "5", "6"].forEach(function (d) { grid.appendChild(key(d, d)); });
    grid.appendChild(quicks[1]
      ? key(quicks[1].label, "q1", "quick", "add " + quicks[1].add + " " + (opts.unit || "grams"))
      : back);
    ["7", "8", "9"].forEach(function (d) { grid.appendChild(key(d, d)); });
    grid.appendChild(quicks[1] ? back : UI.el("span", {}));
    /* bottom row: decimal, zero, then the two actions */
    grid.appendChild(key(".", ".", "", "decimal point"));
    grid.appendChild(key("0", "0"));
    var cancel = key("Cancel", "cancel", "act", "cancel and go back");
    var ok = key(opts.commitLabel || "Add", "commit", "ok", "save and close number pad");
    grid.appendChild(cancel);
    grid.appendChild(ok);
    wrap.appendChild(grid);

    function handleKeys(ev) {
      if (ev.key === "Escape") { ev.preventDefault(); close(); }
      if (ev.key === "Enter" && !ev.target.classList.contains("key")) {
        ev.preventDefault();
        commit();
      }
      if (ev.key >= "0" && ev.key <= "9") { ev.preventDefault(); press(ev.key); }
      if (ev.key === "." || ev.key === ",") { ev.preventDefault(); press("."); }
      if (ev.key === "Backspace") { ev.preventDefault(); press("back"); }
    }

    if (!opts.hideKeyboard && Numpad.allowSystemKeyboard) {
      var kb = UI.el("div", { class: "fieldrow", style: "margin-top:.5rem" }, [
        UI.el("button", {
          type: "button", class: "btn small wide", text: "Type with my own keyboard",
          "aria-label": "use the system keyboard instead"
        })
      ]);
      kb.firstChild.addEventListener("click", function () {
        var inp = UI.el("input", {
          type: "text", inputmode: "decimal", value: readout.textContent,
          "aria-label": "amount in " + (opts.unitLabel || opts.unit || "grams")
        });
        wrap.insertBefore(inp, readout);
        inp.focus();
        inp.addEventListener("input", function () {
          var v = inp.value.replace(/[^0-9.,]/g, "").replace(",", ".");
          readout.textContent = v;
        });
        inp.addEventListener("change", function () { setValue(inp.value); inp.focus(); });
      });
      wrap.appendChild(kb);
    }

    var fresh = readout.textContent !== "0";

    function refreshPreview() {
      if (!opts.preview) return;
      preview.textContent = opts.preview(Number(String(readout.textContent).replace(",", ".")) || 0) || "";
    }

    function press(v) {
      if (v === "commit") { commit(); return; }
      if (v === "cancel") { close(); return; }
      if (v === "clear") { fresh = false; setValue("0"); return; }
      if (v === "q0" || v === "q1") {
        var q = quicks[v === "q0" ? 0 : 1];
        if (q) { fresh = false; setValue(String(UI.round((Number(readout.textContent) || 0) + q.add, 1))); }
        return;
      }
      /* A pad that opens with a value already in it (this morning's weight,
         the grams of an entry) replaces that value on the first key press
         instead of appending to it. */
      if (fresh) {
        fresh = false;
        if (v === "back") { setValue("0"); return; }
        if (v === ".") { if (opts.decimal) setValue("0."); return; }
        setValue(v);
        return;
      }
      if (v === "back") {
        var t = readout.textContent;
        setValue(t.length <= 1 ? "0" : t.slice(0, -1));
        return;
      }
      var t = readout.textContent;
      if (v === ".") {
        if (!opts.decimal || t.indexOf(".") !== -1) return;
        setValue(t + ".");
        return;
      }
      if (t === "0") setValue(v);
      else if (t.replace(".", "").length < 7) setValue(t + v);
    }

    function setValue(v) {
      readout.textContent = v;
      if (minBar) minBar.firstChild.textContent = v + " " + (opts.unitLabel || opts.unit || "grams");
      refreshPreview();
      if (current) current.value = v;
      /* The readout is a live region of its own, so the value is announced once
         by the browser; saying it as well made every key speak twice. */
    }

    /* The footer shown when the pad is minimized: the grams, and the way to
       log them without opening the keys again. */
    var minBar = UI.el("div", { class: "numpad-min" }, [
      UI.el("button", { type: "button", class: "btn soft min-open",
        "aria-label": "change the grams, opens the number pad" }),
      UI.el("button", { type: "button", class: "btn action min-log",
        text: opts.commitLabel || "Add", onclick: function () { commit(); } })
    ]);

    refreshPreview();
    minBar.firstChild.textContent = readout.textContent + " " +
      (opts.unitLabel || opts.unit || "grams");
    return { wrap: wrap, readout: readout, handleKeys: handleKeys, minBar: minBar,
      minOpen: minBar.firstChild };
  }

  var closer = null;

  function open(opts) {
    close(true);
    closer = function () { close(); };
    returnFocus = UI.doc.activeElement;
    Numpad.allowSystemKeyboard = Store.get().settings.input === "keyboard";
    var built = build(opts);

    /* A pad opened over a sheet is not modal: the sheet underneath stays
       readable and scrollable, and scrolling it folds the keys away. */
    var sheet = UI.$(".sheetwrap");
    var overSheet = !!sheet;

    var title = UI.el("h2", { id: "numpad-title", text: opts.title || "Enter a number" });
    var head = UI.el("div", { class: "numpad-head" }, [title]);
    if (opts.fav) head.appendChild(favouriteButton(opts.fav));

    var dialog = UI.el("div", {
      class: "sheet numpad-sheet", role: "dialog", tabindex: "-1",
      "aria-labelledby": "numpad-title"
    }, [
      head,
      opts.help ? UI.el("p", { class: "card-note", text: opts.help }) : null,
      built.wrap,
      built.minBar
    ]);
    if (!overSheet) dialog.setAttribute("aria-modal", "true");
    dialog.style.cssText = "position:fixed;left:0;right:0;bottom:0;z-index:60;" +
      "background:var(--surface-1);border-top:3px solid var(--accent);" +
      "padding:.8rem .8rem calc(.8rem + var(--inset-bottom, 0px));" +
      "max-height:" + (overSheet ? "62vh" : "92vh") + ";overflow:auto;" +
      "box-shadow:0 -10px 30px rgba(0,0,0,.5)";
    dialog.style.maxWidth = "34rem";
    dialog.style.margin = "0 auto";
    if (overSheet) dialog.style.zIndex = "70";

    current = { opts: opts, value: built.readout.textContent, dialog: dialog };

    if (!overSheet) {
      var scrim = UI.el("div", { class: "scrim", "aria-hidden": "true" });
      scrim.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:55";
      UI.doc.body.appendChild(scrim);
      current.scrim = scrim;
    }
    UI.doc.body.appendChild(dialog);
    if (closer) UI.Overlays.push(closer);

    dialog.addEventListener("keydown", trap);
    dialog.addEventListener("keydown", built.handleKeys);

    /* Folding and unfolding: the sheet keeps enough room underneath for the pad,
       and the first scroll folds the keys down to the footer. */
    var collapsed = false;
    var restorePad = sheet ? sheet.style.paddingBottom : "";
    function roomForBar() {
      if (!sheet) return;
      var h = dialog.getBoundingClientRect().height;
      sheet.style.paddingBottom = (h + 14) + "px";
    }
    function fold(on) {
      if (collapsed === on) return;
      collapsed = on;
      dialog.classList.toggle("collapsed", on);
      if (on) {
        built.minOpen.focus();
        UI.say("Number pad folded away. " + built.readout.textContent + " " +
          (opts.unitLabel || opts.unit || "grams") + " so far. Press the grams to open it again.");
      } else {
        UI.say("Number pad open.");
      }
      roomForBar();
    }
    current.fold = fold;
    if (sheet) {
      roomForBar();
      var lastTop = sheet.scrollTop;
      sheet.addEventListener("scroll", function () {
        if (sheet.scrollTop !== lastTop) {
          lastTop = sheet.scrollTop;
          fold(true);
        }
      });
      built.minOpen.addEventListener("click", function () { fold(false); });
    } else {
      built.minBar.parentNode.removeChild(built.minBar);
    }
    current.restorePad = restorePad;

    UI.say((opts.title || "Enter a number") + ". Current value " + current.value + " " + (opts.unit || "grams"));
    /* Focus the pad itself: a screen reader announces the title and the value
       first, then reads the keys, instead of starting halfway down them. Focus
       moves before the page behind is hidden. */
    UI.focus(dialog);
    UI.syncBehind();
  }

  /* A heart in a box for the food or recipe the pad is weighing. */
  function favouriteButton(fav) {
    var on = !!fav.isOn();
    var btn = UI.el("button", {
      type: "button", class: "btn icon fav", "aria-pressed": on ? "true" : "false",
      text: on ? "♥" : "♡",
      "aria-label": on ? "remove " + fav.name + " from favourites"
        : "make " + fav.name + " a favourite"
    });
    btn.addEventListener("click", function () {
      var now = !!fav.toggle();
      btn.textContent = now ? "♥" : "♡";
      btn.setAttribute("aria-pressed", now ? "true" : "false");
      btn.setAttribute("aria-label", now ? "remove " + fav.name + " from favourites"
        : "make " + fav.name + " a favourite");
      UI.say(now ? fav.name + " is a favourite." : fav.name + " is no longer a favourite.");
      if (fav.onChange) fav.onChange(now);
    });
    return btn;
  }

  function trap(ev) {
    if (ev.key !== "Tab" || !current) return;
    var nodes = UI.$$("button, input, [tabindex]:not([tabindex='-1'])", current.dialog)
      .filter(function (n) { return !n.disabled; });
    if (!nodes.length) return;
    var first = nodes[0], last = nodes[nodes.length - 1];
    if (ev.shiftKey && UI.doc.activeElement === first) { ev.preventDefault(); last.focus(); }
    else if (!ev.shiftKey && UI.doc.activeElement === last) { ev.preventDefault(); first.focus(); }
  }

  function commit() {
    if (!current) return;
    var opts = current.opts;
    var value = Number(String(current.value).replace(",", ".")) || 0;
    close(true);
    if (opts.onCommit) opts.onCommit(value);
  }

  function close(quiet) {
    if (!current) return;
    var c = current;
    current = null;
    UI.Overlays.remove(closer);
    closer = null;
    if (c.scrim && c.scrim.parentNode) c.scrim.parentNode.removeChild(c.scrim);
    if (c.dialog && c.dialog.parentNode) c.dialog.parentNode.removeChild(c.dialog);
    var sheet = UI.$(".sheetwrap");
    if (sheet && c.restorePad !== undefined) sheet.style.paddingBottom = c.restorePad;
    UI.syncBehind();
    if (returnFocus && returnFocus.isConnected) UI.focus(returnFocus);
    returnFocus = null;
    if (!quiet && c.opts.onCancel) c.opts.onCancel();
  }

  return { open: open, close: close, allowSystemKeyboard: false };
})();
