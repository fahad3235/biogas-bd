# Biogas BD — Plant Sizer & Savings Calculator

An offline, bilingual (English / বাংলা) web app that sizes a household biogas
plant for Bangladesh: enter your daily feedstock, and it works out the
digester size, how much gas you get, how much cooking it covers, how much LPG
and firewood it replaces, how much slurry fertiliser comes out, and when the
plant pays for itself.

## Problem

A rural household that owns cattle (or poultry, or kitchen waste) often does
not know whether a biogas plant is worth building, what size it needs, or how
much LPG money it would save. Sizing rules live in manuals and NGO leaflets;
this app puts the arithmetic in one place, in Bangla and English, with no
account and no internet.

## Features

1. **Plant sizer** — daily feedstock (cattle / buffalo / goat dung, poultry
   litter, kitchen waste, kg per day) → gas output (m³/day), slurry volume,
   digester volume at 40-day retention, and the nearest standard plant size
   (1–20 m³).
2. **Cooking coverage** — gas converted to cooking hours at a standard burner
   (0.45 m³/h) and shown as a percentage of the household's daily need.
3. **Fuel & money saved** — LPG replaced (12 kg cylinders/month) and firewood
   replaced (kg/month), monthly savings in ৳ at your own LPG/firewood prices,
   and simple payback in months.
4. **Feedstock guide** — typical biogas yield per kilogram for each feedstock,
   with handling notes (mixing, nitrogen, what not to feed).
5. **Maintenance checklist** — daily / weekly / monthly plant-care items with
   ticks saved on the device.
6. **Saved scenarios** — save named input sets, reload them, delete them.
7. **Data controls** — JSON export / import of everything, and a typed-DELETE
   erase. All data lives in `localStorage`; nothing leaves the browser.

## Stack

- Vanilla HTML + CSS + JavaScript — no framework, no build step, no network
  requests at runtime.
- Pure-logic module (`js/logic.js`, also loadable from Node) with unit tests.
- Headless-Chrome smoke tests over raw CDP (`tests/smoke.mjs`).

## Prerequisites

Any modern browser. For the tests: Node.js 18+ and the Playwright-cached
`headless_shell` (already present in the factory VM).

## Install & run

```bash
# just open it — no install, no server needed
open index.html
# or serve it locally
python3 -m http.server 8000
# then visit http://localhost:8000
```

## Development commands

```bash
node tests/test.js        # unit tests (logic + i18n)
node tests/smoke.mjs 1280 # headless-Chrome smoke test, desktop width
node tests/smoke.mjs 390  # headless-Chrome smoke test, mobile width
```

## How the numbers are calculated

All figures below are **typical planning values from standard biogas
literature** (fixed-dome family-size plants), not measurements of any real
plant. Your actual gas output depends on feedstock quality, temperature,
retention time and how steadily the plant is fed.

| Quantity | Value used |
| --- | --- |
| Biogas yield, cattle dung | 0.04 m³ per kg fresh dung |
| Biogas yield, buffalo dung | 0.04 m³ per kg |
| Biogas yield, goat dung | 0.05 m³ per kg |
| Biogas yield, poultry litter | 0.07 m³ per kg |
| Biogas yield, kitchen waste | 0.10 m³ per kg |
| Water mixed with dung | 1:1 (equal weight) |
| Hydraulic retention time | 40 days |
| Standard burner consumption | 0.45 m³ per hour |
| 1 m³ biogas ≈ LPG | 0.45 kg |
| 1 m³ biogas ≈ firewood | 3.5 kg |
| LPG cylinder | 12 kg |

Worked example (the app's defaults): 50 kg cattle dung/day → 2.00 m³ gas/day
→ 100 L slurry/day × 40 days = 4.00 m³ digester → standard 4 m³ plant →
4.44 cooking hours/day → 2.25 LPG cylinders/month → at ৳1,450/cylinder,
৳3,262.50/month saved → a ৳45,000 plant pays back in ≈ 13.8 months.

The default plant cost (৳45,000) and LPG price (৳1,450/cylinder) are editable
planning figures — enter your own local quote and current cylinder price.

## Testing

- `node tests/test.js`: **93/93 passed** — hand-computed gas/digester/savings
  cases, size-step boundaries, validation limits, export/import rejection,
  EN/BN string parity.
- `node tests/smoke.mjs 1280` and `390`: **61/61 passed each** — real
  headless-Chrome run: default results, validation errors, empty state, mixed
  feed, firewood savings, feedstock table, checklist ticks, scenario
  save/load/delete, export/import, reload persistence, BN toggle with Bengali
  digits, typed-DELETE erase, no console errors, no failed requests, no
  horizontal overflow. Screenshots in `tests/smoke-1280.png` and
  `tests/smoke-390.png`.

## Deployment

Static site — copy the files to any static host, or enable GitHub Pages on the
`main` branch (root). No server, no environment variables, no secrets.

## Limitations

- Planning estimates only — real gas output varies with feedstock, weather
  and feeding discipline; the app never claims a guaranteed yield.
- No live prices: LPG and firewood prices are user-entered, not fetched.
- Standard sizes stop at 20 m³; larger plants need a custom design.
- Data lives in one browser's `localStorage`; export a JSON backup before
  clearing browser data.

## Status

Complete MVP — factory run #472, 2026-11-28 16:00 (Asia/Dhaka). Built, tested
and published. See `TEST_RESULTS.md` for the full test record.
