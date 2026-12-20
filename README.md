# CSV Data Cleaner

A zero-dependency web tool that cleans messy CSV files **entirely in the
browser**. Drop in a file, see the problems it finds, toggle the cleaning
actions and download a clean CSV. No upload, no server, no libraries — your
data never leaves the page.

**Live demo:** https://jinyf2004.github.io/csv-cleaner/  
(Sample data: https://jinyf2004.github.io/csv-cleaner/?sample=1)

> Personal project (portfolio demo) · plain HTML + CSS + JavaScript, no build step.

![Screenshot](docs-img/screenshot.png)

## Features

- **Issue detection** — duplicate rows, empty rows, empty columns, stray
  whitespace, messy headers, missing cells.
- **One-click cleaning** (each action optional, live preview updates):
  - Trim whitespace
  - Remove empty rows
  - Remove duplicate rows
  - Drop empty columns
  - Normalize headers (`"Order ID"` → `order_id`, deduplicated)
- **Column profile** — inferred type, missing count, unique count, min / max /
  average for numeric columns.
- **Robust CSV parsing** — quoted fields, escaped quotes, embedded newlines,
  CRLF, BOM, and automatic delimiter detection (comma, semicolon, tab).
- **Download cleaned CSV** — proper quoting on export.
- **100% client-side** — no network requests, works offline.

## Try it locally

```bash
python -m http.server 8000
# then open http://127.0.0.1:8000/?sample=1
```

Or just open `index.html` through any static server (ES modules require HTTP).

## Tests

The CSV engine (`js/csv.js`) is pure functions and is covered by 14 Node
tests (no browser needed):

```bash
node --test
```

## Project structure

```
03-csv-cleaner/
├── index.html          # page structure
├── styles.css          # styling
├── js/
│   ├── csv.js          # pure engine: parse / profile / clean / serialize
│   └── app.js          # UI wiring: upload, preview, options, download
├── sample/sales.csv    # messy sample dataset
├── tests/csv.test.mjs  # 14 unit tests (node:test + assert)
└── docs-img/screenshot.png
```

## Design notes

- **Zero dependencies** — the CSV parser is hand-written (~90 lines) instead of
  pulling in Papaparse; the whole page is ~30 KB.
- **Deployment** — static files on GitHub Pages; no backend, no build step.
- **Immutable cleaning pipeline** — `applyCleaning()` never mutates its input
  rows; every action returns new arrays and a `stats` report.
- **Accessible cells** — all dynamic content is inserted with `textContent`
  (no `innerHTML` for data), so a malicious CSV cannot inject markup.
