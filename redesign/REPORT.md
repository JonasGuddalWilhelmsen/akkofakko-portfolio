# Redesign report — 29 December 2026

## What happened

Four designers worked in parallel from one shared brief (`redesign/BRIEF.md`),
each in its own folder, each delivering a self-contained `index.html`, nine
rendered screens at 390 × 844, and notes. Every direction had the same copy, the
same LHON rules and the same icon, so the four differ in design only. Then I
reviewed all four myself, measured them, and picked one.

The brief carried the hard rules: blues and dandelion yellow are the colours he
sees, mint is invisible as a hue and may never carry meaning, body text at 7:1,
targets at 44px, no auto-opening keyboard, and the layout must survive 1.3× text
on a 320px screen.

## The team, and what it cost

Measured from this machine's own session database, not estimated:

- **1-signal** — `openai/gpt-6.1-terra`, 33 turns, **$0.300**
- **2-ledger** — `google/gemini-helium`, 20 turns, **$0.666**
- **3-orbit** — `openai/gpt-6.1-terra`, 26 turns, **$0.255**
- **4-terminal** — `meta/muse-glimmer-1.5`, 31 turns, **$0.114**

**Four designers: $1.34.** My own orchestration (recon, the brief, the review, the
fixes) runs inside this session, which also holds all of today's app work, so it
cannot be split out cleanly; the whole session stands at $4.42. The redesign came
in well under the five dollar budget.

## What was checked, not assumed

`redesign/audit.py` loads each mockup in Chromium and measures every visible run
of text against the background it actually sits on, blending alpha up the
ancestors. Across the four directions: **1 510 text runs, none below 3:1, no body
text below 4.5:1.** `redesign/contact_sheet.py` builds a sheet per direction and a
side-by-side sheet for each of the nine screens, which is how I compared them.

## The choice: Orbit

Orbit is the one to build. Its Today reads at a glance, the macro rails each carry
a number and a word, the keypad is the best of the four (a proper bottom sheet
with a grab handle and a quiet heart), and it looks like a product rather than a
dashboard. Signal was the runner-up and its restraint is worth stealing: one
number, one yellow button, everything else quiet. Ledger has the best typography
and the only week table that survives without colour. Terminal's everything-on-one-
screen needs 14px rows and spends yellow three ways, which is the wrong trade here.

**Fixed on the way through:** the hero number sat 33px above the arc's centre. It
is now centred on the arc — measured at 0.0px horizontally and 0.3px vertically.

## Before Orbit is built into the app

- The three macro rails are blue, sand and mint. Make all three blue: the colours
  imply a difference he cannot see, and the words already carry the meaning.
- The bottom tab bar overlaps the timeline's last row; the scroll area needs
  bottom padding for it.
- The week view should keep a number in every cell, with the bars as a second
  layer underneath, the way Ledger does it.
- Re-check every screen at 1.3× text on a 320px-wide screen. The mockups were
  drawn at 1×.
- The icon: re-tint the three bars royal blue and keep the dot yellow, so the
  launcher matches the buttons.

## Where things are

`redesign/sheets/` holds the comparisons; `redesign/3-orbit/` holds the chosen
direction; `redesign/render.py` re-renders any direction after an edit;
`redesign/audit.py` re-measures the contrast; `redesign/README.md` has the longer
review. Nothing in `app/` was touched: every mockup is a picture, not code the app
runs.
