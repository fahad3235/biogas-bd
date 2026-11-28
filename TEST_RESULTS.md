# TEST_RESULTS.md — Biogas BD (factory run #472, 2026-11-28 16:00)

## Unit tests — 93/93 passed

`node tests/test.js` — pure-logic tests for `js/logic.js` + `js/i18n.js`.
All expected values hand-computed; nothing asserted from the app's own output.

- Core math (50 kg cattle dung/day): gas 2.00 m³/day, slurry 100 L/day,
  digester 4.00 m³ → standard 4 m³, cooking 4.44 h/day, coverage 111.11%,
  LPG 27 kg/month = 2.25 cylinders, firewood 210 kg/month, slurry 50 kg/day =
  1.5 t/month, savings ৳3,262.50/month, payback 13.79 months, 0.4 m³/person/day.
- Mixed feed (25 kg cattle + 10 kg kitchen): gas 2.00, digester 2.80 m³ →
  standard 3 m³.
- Size steps: digester 4.08 → 6 m³; 0.40 → 1 m³; 48 m³ → null (custom design).
- Zero feed: gas 0, coverage 0%, payback null; zero feed is valid (empty state).
- Payback null when plant cost is 0 or LPG price is 0.
- Firewood savings (10 ৳/kg): 2,100 ৳/month; total 5,362.50; payback 8.39 months.
- Per-feedstock yields: cattle 0.04, goat 0.05, poultry 0.07, kitchen 0.10 m³/kg;
  unknown feedstock null; 5 feedstocks defined.
- Validation: negative feed, goat 501, cattle 1001 rejected; goat 500, cattle
  1000 accepted; household 0/31/2.5 rejected, 1 accepted; cooking 0/12.5
  rejected, 12 accepted; cost −1 rejected, 0 accepted; LPG −1 rejected;
  firewood 201 rejected, 200 accepted; null and NaN rejected.
- Scenario names: empty/blank/61-char rejected, 60-char accepted.
- Checklist: 8 items across daily/weekly/monthly.
- Formatting: `formatBDT(3262.5)` = `3,262.50`; `125000` = `1,25,000.00`
  (Indian grouping); `round1(13.79)` = 13.8.
- Export/import: good round-trip keeps lang + checklist; wrong app, version 2,
  bad inputs, null, bad scenario name all rejected; good scenario import ok.
- i18n: `toBnDigits('2026')` = `২০২৬`; EN/BN key sets identical; `t()` fallback
  returns the key.

One fix during testing: zero feed was first rejected as `err-no-feed`, which
hid the app's empty state behind an error message. Validation was changed so
zero feed is valid and the app shows its empty state; unit test updated to
assert that (93 tests after the change, all green).

## Headless-Chrome smoke — 61/61 passed at 1280px AND 61/61 at 390px

`node tests/smoke.mjs 1280` / `node tests/smoke.mjs 390` (headless_shell-1187,
raw CDP, file://). 0 console/page errors, 0 failed requests, no horizontal
overflow at either width. Screenshots: `tests/smoke-1280.png`,
`tests/smoke-390.png` (both visually checked — Data tab after erase, toast
visible, clean layout).

Hand-verified flows: default 50 kg cattle results (gas 2.00, digester 4.00,
recommended 4 m³, cooking 4.44 h, coverage 111%, LPG 2.25 cyl/mo, firewood
210 kg/mo, slurry 50 kg/day, savings ৳3,262.50, payback 13.8 mo, per-person
0.400); negative feed → error + results hidden; zero feed → empty state;
mixed feed 25 + 10 → gas 2.00, digester 2.80, recommended 3 m³; firewood
10 ৳/kg → savings ৳5,362.50, payback 8.4 mo; feedstock table 5 rows
(0.04 / 0.10 m³/kg); checklist 8 boxes, tick → `1 / 8 done`, persisted;
scenario save (empty name rejected), load restores inputs, delete removes;
export toast; bad import rejected, inputs kept; good import (100 kg cattle)
→ gas 4.00; reload persistence (inputs + checklist tick); BN toggle
(বায়োগ্যাস tagline, ক্যালকুলেটর tab, gas ৪.০০, lang persisted), back to EN;
erase with wrong word keeps data, DELETE erases everything.

## Notes

- No network requests: the app is fully offline; smoke runs report 0 failed
  requests and 0 http(s) requests.
- All gas yields, retention time and fuel equivalents are labelled planning
  estimates in the UI and README, not guaranteed values.
