// Biogas BD — Node unit tests for js/logic.js + js/i18n.js.
// Run from the project root:  node tests/test.js
// Exits non-zero if any check fails. All expected values hand-computed.
'use strict';
const L = require('../js/logic.js');
const I = require('../js/i18n.js');

let pass = 0, fail = 0;
function check(name, cond, extra) {
  if (cond) { pass++; console.log('  PASS ' + name); }
  else { fail++; console.log('  FAIL ' + name + (extra ? ' :: ' + extra : '')); }
}
function close(a, b, eps) { return Math.abs(a - b) <= (eps || 1e-9); }

function inp(feed, over) {
  return Object.assign({
    feed: Object.assign({ cattle: 0, buffalo: 0, goat: 0, poultry: 0, kitchen: 0 }, feed),
    householdSize: 5, cookingHoursNeeded: 4,
    plantCostBDT: 45000, lpgCylinderPriceBDT: 1450, firewoodPricePerKgBDT: 0
  }, over || {});
}

// ---- core math: 50 kg cattle dung/day (hand-computed) ----
// gas = 50 x 0.04 = 2.0 m3/day; slurry = 50 x 2 = 100 L/day;
// digester = 100 x 40 / 1000 = 4.0 m3 -> standard 4 m3;
// cooking = 2.0 / 0.45 = 4.444 h; coverage vs 4 h = 111.11%;
// LPG = 2.0 x 30 x 0.45 = 27 kg/mo = 2.25 cylinders;
// firewood = 2.0 x 30 x 3.5 = 210 kg/mo; slurry 50 kg/day = 1.5 t/mo;
// savings = 2.25 x 1450 = 3262.50 BDT/mo; payback = 45000 / 3262.5 = 13.793 mo.
var r50 = L.computePlan(inp({ cattle: 50 }));
check('gas 50kg cattle = 2.0 m3/day', close(r50.gasM3PerDay, 2.0));
check('total feed 50 kg/day', r50.totalFeedKgPerDay === 50);
check('slurry 100 L/day', close(r50.slurryLitresPerDay, 100));
check('digester 4.0 m3', close(r50.digesterM3, 4.0));
check('recommended size 4 m3', r50.recommendedM3 === 4);
check('cooking 4.444 h/day', close(r50.cookingHoursPerDay, 2.0 / 0.45));
check('coverage 111.11%', close(r50.coveragePct, 111.111111, 1e-4));
check('LPG 27 kg/month', close(r50.lpgKgPerMonth, 27));
check('cylinders 2.25/month', close(r50.cylindersPerMonth, 2.25));
check('firewood 210 kg/month', close(r50.firewoodKgPerMonth, 210));
check('slurry 50 kg/day', close(r50.slurryKgPerDay, 50));
check('slurry 1.5 t/month', close(r50.slurryTonnesPerMonth, 1.5));
check('LPG savings 3262.50', close(r50.lpgSavingsPerMonth, 3262.5));
check('firewood savings 0', r50.firewoodSavingsPerMonth === 0);
check('monthly savings 3262.50', close(r50.monthlySavingsBDT, 3262.5));
check('payback 13.79 months', close(r50.paybackMonths, 45000 / 3262.5, 1e-6));
check('gas per person 0.4', close(r50.gasPerPersonPerDay, 0.4));

// ---- mixed feed: 25 kg cattle + 10 kg kitchen ----
// gas = 25x0.04 + 10x0.10 = 1.0 + 1.0 = 2.0; feed 35 kg;
// slurry 70 L/day; digester 2.8 m3 -> standard 3 m3.
var rMix = L.computePlan(inp({ cattle: 25, kitchen: 10 }));
check('mixed gas = 2.0 m3/day', close(rMix.gasM3PerDay, 2.0));
check('mixed feed 35 kg/day', rMix.totalFeedKgPerDay === 35);
check('mixed digester 2.8 m3', close(rMix.digesterM3, 2.8));
check('mixed recommended 3 m3', rMix.recommendedM3 === 3);

// ---- size steps ----
var r51 = L.computePlan(inp({ cattle: 51 })); // digester 4.08 -> 6
check('digester 4.08 -> recommended 6', close(r51.digesterM3, 4.08) && r51.recommendedM3 === 6);
var rSmall = L.computePlan(inp({ cattle: 5 })); // digester 0.4 -> 1
check('digester 0.4 -> recommended 1', close(rSmall.digesterM3, 0.4) && rSmall.recommendedM3 === 1);
var rHuge = L.computePlan(inp({ cattle: 600 })); // digester 48 -> null
check('digester 48 -> recommended null', close(rHuge.digesterM3, 48) && rHuge.recommendedM3 === null);

// ---- zero feed ----
var r0 = L.computePlan(inp({}));
check('zero feed gas 0', r0.gasM3PerDay === 0);
check('zero feed coverage 0%', r0.coveragePct === 0);
check('zero feed payback null', r0.paybackMonths === null);

// ---- payback null cases ----
var rNoCost = L.computePlan(inp({ cattle: 50 }, { plantCostBDT: 0 }));
check('payback null when cost 0', rNoCost.paybackMonths === null);
var rNoPrice = L.computePlan(inp({ cattle: 50 }, { lpgCylinderPriceBDT: 0 }));
check('payback null when LPG price 0', rNoPrice.paybackMonths === null);

// ---- firewood savings: 50 kg cattle, firewood 10 BDT/kg ----
// firewood 210 kg/mo x 10 = 2100; total savings 3262.5 + 2100 = 5362.5;
// payback = 45000 / 5362.5 = 8.3916 mo.
var rWood = L.computePlan(inp({ cattle: 50 }, { firewoodPricePerKgBDT: 10 }));
check('firewood savings 2100', close(rWood.firewoodSavingsPerMonth, 2100));
check('total savings 5362.50', close(rWood.monthlySavingsBDT, 5362.5));
check('payback with firewood 8.39 mo', close(rWood.paybackMonths, 45000 / 5362.5, 1e-6));

// ---- per-feedstock yields ----
check('cattle yield 0.04', L.feedstockById('cattle').yieldM3PerKg === 0.04);
check('goat yield 0.05', L.feedstockById('goat').yieldM3PerKg === 0.05);
check('poultry yield 0.07', L.feedstockById('poultry').yieldM3PerKg === 0.07);
check('kitchen yield 0.10', L.feedstockById('kitchen').yieldM3PerKg === 0.10);
check('unknown feedstock null', L.feedstockById('straw') === null);
check('5 feedstocks defined', L.FEEDSTOCKS.length === 5);

// ---- validation ----
check('default inputs valid', L.validateInputs(L.defaultInputs()).length === 0);
check('valid inputs pass', L.validateInputs(inp({ cattle: 50 })).length === 0);
check('zero feed is valid (empty state, not an error)', L.validateInputs(inp({})).length === 0);
check('zero feed computePlan gas 0', L.computePlan(inp({})).gasM3PerDay === 0);
check('negative feed rejected', L.validateInputs(inp({ cattle: -1 })).length > 0);
check('goat 501 rejected', L.validateInputs(inp({ goat: 501 })).length > 0);
check('goat 500 accepted', L.validateInputs(inp({ goat: 500 })).length === 0);
check('cattle 1000 accepted', L.validateInputs(inp({ cattle: 1000 })).length === 0);
check('cattle 1001 rejected', L.validateInputs(inp({ cattle: 1001 })).length > 0);
check('household 0 rejected', L.validateInputs(inp({ cattle: 10 }, { householdSize: 0 })).includes('err-household'));
check('household 31 rejected', L.validateInputs(inp({ cattle: 10 }, { householdSize: 31 })).includes('err-household'));
check('household 2.5 rejected', L.validateInputs(inp({ cattle: 10 }, { householdSize: 2.5 })).includes('err-household'));
check('household 1 accepted', L.validateInputs(inp({ cattle: 10 }, { householdSize: 1 })).length === 0);
check('cooking 0 rejected', L.validateInputs(inp({ cattle: 10 }, { cookingHoursNeeded: 0 })).includes('err-cooking-hours'));
check('cooking 12 accepted', L.validateInputs(inp({ cattle: 10 }, { cookingHoursNeeded: 12 })).length === 0);
check('cooking 12.5 rejected', L.validateInputs(inp({ cattle: 10 }, { cookingHoursNeeded: 12.5 })).includes('err-cooking-hours'));
check('cost -1 rejected', L.validateInputs(inp({ cattle: 10 }, { plantCostBDT: -1 })).includes('err-plant-cost'));
check('cost 0 accepted', L.validateInputs(inp({ cattle: 10 }, { plantCostBDT: 0 })).length === 0);
check('LPG -1 rejected', L.validateInputs(inp({ cattle: 10 }, { lpgCylinderPriceBDT: -1 })).includes('err-lpg-price'));
check('firewood 201 rejected', L.validateInputs(inp({ cattle: 10 }, { firewoodPricePerKgBDT: 201 })).includes('err-firewood-price'));
check('firewood 200 accepted', L.validateInputs(inp({ cattle: 10 }, { firewoodPricePerKgBDT: 200 })).length === 0);
check('null input rejected', L.validateInputs(null).length > 0);
check('NaN feed rejected', L.validateInputs(inp({ cattle: NaN })).length > 0);

// ---- scenario names ----
check('scenario name ok', L.validateScenarioName('My village home'));
check('empty scenario name rejected', !L.validateScenarioName(''));
check('blank scenario name rejected', !L.validateScenarioName('   '));
check('61-char scenario name rejected', !L.validateScenarioName('x'.repeat(61)));
check('60-char scenario name ok', L.validateScenarioName('x'.repeat(60)));

// ---- checklist ----
check('8 checklist items', L.CHECKLIST_ITEMS.length === 8);
check('checklist freqs', ['daily', 'weekly', 'monthly'].every(function (f) {
  return L.CHECKLIST_ITEMS.some(function (it) { return it.freq === f; });
}));

// ---- formatting (Indian grouping) ----
check('formatBDT 3262.5 -> 3,262.50', L.formatBDT(3262.5, 2) === '3,262.50');
check('formatBDT 125000 -> 1,25,000.00', L.formatBDT(125000, 2) === '1,25,000.00');
check('formatBDT 45000 -> 45,000.00', L.formatBDT(45000, 2) === '45,000.00');
check('formatBDT 0 -> 0.00', L.formatBDT(0, 2) === '0.00');
check('formatNum 2.25', L.formatNum(2.25, 2) === '2.25');
check('round1 13.79 -> 13.8', L.round1(13.79) === 13.8);

// ---- export / import ----
var goodState = { lang: 'bn', inputs: L.defaultInputs(), checklist: { 'feed-daily': true }, scenarios: [] };
var exp = L.buildExport(goodState);
check('export app tag', exp.app === 'biogas-bd' && exp.version === 1);
check('export keeps lang', exp.lang === 'bn');
var imp = L.parseImport(JSON.parse(JSON.stringify(exp)));
check('good import ok', imp.ok === true);
check('good import keeps lang bn', imp.state.lang === 'bn');
check('good import keeps checklist', imp.state.checklist['feed-daily'] === true);
check('wrong app rejected', L.parseImport({ app: 'other', version: 1, inputs: L.defaultInputs() }).ok === false);
check('version 2 rejected', L.parseImport({ app: 'biogas-bd', version: 2, inputs: L.defaultInputs() }).ok === false);
check('bad inputs rejected', L.parseImport({ app: 'biogas-bd', version: 1, inputs: inp({ cattle: -5 }) }).ok === false);
check('null rejected', L.parseImport(null).ok === false);
check('bad scenario name rejected', L.parseImport({
  app: 'biogas-bd', version: 1, inputs: L.defaultInputs(),
  scenarios: [{ id: 'x', name: '', inputs: L.defaultInputs() }]
}).ok === false);
check('good scenario import ok', L.parseImport({
  app: 'biogas-bd', version: 1, inputs: L.defaultInputs(),
  scenarios: [{ id: 'x', name: 'Home', inputs: L.defaultInputs() }]
}).ok === true);

// ---- i18n ----
check('toBnDigits 2026', I.toBnDigits('2026') === '২০২৬');
check('toBnDigits 3262.50', I.toBnDigits('3262.50') === '৩২৬২.৫০');
check('localizeNum en passthrough', I.localizeNum('45', 'en') === '45');
check('localizeNum bn', I.localizeNum('45', 'bn') === '৪৫');
var enKeys = Object.keys(I.STRINGS.en).sort();
var bnKeys = Object.keys(I.STRINGS.bn).sort();
check('EN/BN key sets identical', JSON.stringify(enKeys) === JSON.stringify(bnKeys),
  'en-only: ' + enKeys.filter(function (k) { return bnKeys.indexOf(k) < 0; }).join(',') +
  ' | bn-only: ' + bnKeys.filter(function (k) { return enKeys.indexOf(k) < 0; }).join(','));
check('t() bn title', I.t('app.title', 'bn') === 'বায়োগ্যাস বিডি');
check('t() en title', I.t('app.title', 'en') === 'Biogas BD');
check('t() unknown key returns key', I.t('no.such.key', 'en') === 'no.such.key');

console.log('\nunit: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
