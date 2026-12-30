# Preview

Everything here is generated, so nothing in this folder is edited by hand.

| File | What it is |
|---|---|
| `index.html` | The whole interface as one offline file: stylesheet, scripts and the sample history inlined. No server needed — open it in a browser. |
| `data.json` | The sample history, written by `tools/make_sample_data.py` and used by the preview and by the app's first run. |
| `shots/` | Renders of every screen, from `tools/shots.py`. Not committed: regenerate them. |
| `icon-512.png`, `icon-192.png` | Launcher icon artwork. |
| `a11y-report.json` | axe-core output from `tools/a11y.py`. An empty list means zero violations. |

## Regenerate

```sh
python3 tools/make_sample_data.py  # -> preview/data.json + app/www/data/seed.json
python3 tools/build_preview.py     # app/www -> preview/index.html
python3 tools/shots.py             # -> preview/shots/*.png
python3 tools/make_icons.py        # -> mipmap PNGs + preview/icon-*.png
```

`tools/export_data.py` does the same job from a real MacroFactor workbook, if you
have one: drop it in `Data/` as `MacroFactor.xlsx` and run it instead of
`make_sample_data.py`.

## Shots

| Name | Screen |
|---|---|
| `mobile-01-today` | Today, with the arc, the macro rails and the trends card |
| `mobile-02-foods` | Foods: the three views and the pinned dock |
| `mobile-03-weight` / `-full` | Weight: the chart, and the same screen full page |
| `mobile-04-review` | Weekly review: coverage, averages, the AI analysis |
| `mobile-05-journal` | Journal: the day note, the master supplements note, the not-tracked mark |
| `mobile-06..09` | Food picker, search, the grams keypad, after logging |
| `mobile-10-light`, `-11-contrast` | The cream and high-contrast themes |
| `mobile-12-chart-fullscreen` | The weight chart opened full screen |
| `desktop-*` | The same screens at 1440×900 |

`desktop-03-weight-full.png` is a full-page render, so the fixed tab bar appears in
the middle of the chart — that is the bar in a tall screenshot, not a layout fault.

## A note on the palette

The tokens live in `app/www/css/app.css` and are checked by `tools/contrast.py`.
Dark surfaces `#0f1317` / `#242e38` → `#1a222a`, text `#f4f5f2` (12.6:1 on a card),
secondary `#b9c6d2` (7.9:1), light blue `#a8c8ff` (8.1:1), lapis `#1e4285` for
selected and pressed surfaces and for the rim round the energy arc, dandelion yellow
`#f2ce45` for the one primary action per screen.

Base text size is 15 px against the usual 16, and Settings offers two larger sizes
on top of that; the layout is checked at 320 px wide and 130 % text.
