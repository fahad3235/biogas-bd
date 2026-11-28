// Biogas BD — pure logic (no DOM). Usable from Node (require) and the browser.
// All biogas figures are TYPICAL PLANNING VALUES from standard biogas
// literature, not measured values for any real plant. The UI and README say so.
'use strict';

var FEEDSTOCKS = [
  { id: 'cattle',   yieldM3PerKg: 0.04, maxKgPerDay: 1000 },
  { id: 'buffalo',  yieldM3PerKg: 0.04, maxKgPerDay: 1000 },
  { id: 'goat',     yieldM3PerKg: 0.05, maxKgPerDay: 500 },
  { id: 'poultry',  yieldM3PerKg: 0.07, maxKgPerDay: 500 },
  { id: 'kitchen',  yieldM3PerKg: 0.10, maxKgPerDay: 500 }
];

var HRT_DAYS = 40;               // hydraulic retention time, fixed-dome plant
var WATER_RATIO = 1;             // 1 kg water per 1 kg dung (1:1 slurry)
var BURNER_M3_PER_H = 0.45;     // standard biogas burner consumption
var LPG_KG_PER_M3 = 0.45;        // 1 m3 biogas ~= 0.45 kg LPG (calorific)
var CYLINDER_KG = 12;            // standard LPG cylinder size in Bangladesh
var FIREWOOD_KG_PER_M3 = 3.5;    // 1 m3 biogas ~= 3.5 kg firewood
var STANDARD_SIZES_M3 = [1, 2, 3, 4, 6, 8, 10, 15, 20];
var DAYS_PER_MONTH = 30;

var LIMITS = {
  feedKgPerDay: { min: 0, max: 1000 },
  householdSize: { min: 1, max: 30 },
  cookingHoursNeeded: { min: 0.5, max: 12 },
  plantCostBDT: { min: 0, max: 2000000 },
  lpgCylinderPriceBDT: { min: 0, max: 10000 },
  firewoodPricePerKgBDT: { min: 0, max: 200 },
  scenarioName: { min: 1, max: 60 }
};

var CHECKLIST_ITEMS = [
  { id: 'feed-daily',    freq: 'daily' },
  { id: 'water-ratio',   freq: 'daily' },
  { id: 'gas-check',     freq: 'daily' },
  { id: 'slurry-out',    freq: 'daily' },
  { id: 'pipeline-week', freq: 'weekly' },
  { id: 'burner-week',   freq: 'weekly' },
  { id: 'dome-month',    freq: 'monthly' },
  { id: 'slurry-use',    freq: 'monthly' }
];

function feedstockById(id) {
  for (var i = 0; i < FEEDSTOCKS.length; i++) {
    if (FEEDSTOCKS[i].id === id) return FEEDSTOCKS[i];
  }
  return null;
}

function isFiniteNumber(x) {
  return typeof x === 'number' && isFinite(x);
}

// ---- validation ----
// inputs: { feed: {cattle, buffalo, goat, poultry, kitchen} (kg/day),
//           householdSize, cookingHoursNeeded, plantCostBDT,
//           lpgCylinderPriceBDT, firewoodPricePerKgBDT }
// Returns an array of error keys (empty = valid).
function validateInputs(inp) {
  var errs = [];
  if (!inp || typeof inp !== 'object') return ['err-bad-input'];
  var feed = inp.feed || {};
  FEEDSTOCKS.forEach(function (fs) {
    var v = feed[fs.id];
    if (!isFiniteNumber(v)) { errs.push('err-feed-number'); return; }
    if (v < 0 || v > fs.maxKgPerDay) { errs.push('err-feed-range'); return; }
  });
  // Zero feed is NOT an error: the app shows its empty state instead.
  if (!isFiniteNumber(inp.householdSize) || inp.householdSize < LIMITS.householdSize.min ||
      inp.householdSize > LIMITS.householdSize.max || Math.floor(inp.householdSize) !== inp.householdSize) {
    errs.push('err-household');
  }
  if (!isFiniteNumber(inp.cookingHoursNeeded) || inp.cookingHoursNeeded < LIMITS.cookingHoursNeeded.min ||
      inp.cookingHoursNeeded > LIMITS.cookingHoursNeeded.max) {
    errs.push('err-cooking-hours');
  }
  if (!isFiniteNumber(inp.plantCostBDT) || inp.plantCostBDT < 0 || inp.plantCostBDT > LIMITS.plantCostBDT.max) {
    errs.push('err-plant-cost');
  }
  if (!isFiniteNumber(inp.lpgCylinderPriceBDT) || inp.lpgCylinderPriceBDT < 0 ||
      inp.lpgCylinderPriceBDT > LIMITS.lpgCylinderPriceBDT.max) {
    errs.push('err-lpg-price');
  }
  if (!isFiniteNumber(inp.firewoodPricePerKgBDT) || inp.firewoodPricePerKgBDT < 0 ||
      inp.firewoodPricePerKgBDT > LIMITS.firewoodPricePerKgBDT.max) {
    errs.push('err-firewood-price');
  }
  return errs;
}

// ---- core calculation ----
// Assumes validated inputs. Returns a plain result object (rounded for display
// only at the formatting layer; raw numbers kept here).
function computePlan(inp) {
  var feed = inp.feed;
  var totalFeedKg = 0;
  var gasM3PerDay = 0;
  FEEDSTOCKS.forEach(function (fs) {
    var kg = feed[fs.id] || 0;
    totalFeedKg += kg;
    gasM3PerDay += kg * fs.yieldM3PerKg;
  });
  // Slurry: dung + equal water, litres/day (1 kg ~= 1 litre).
  var slurryLitresPerDay = totalFeedKg * (1 + WATER_RATIO);
  var digesterM3 = slurryLitresPerDay * HRT_DAYS / 1000;
  var recommendedM3 = null;
  for (var i = 0; i < STANDARD_SIZES_M3.length; i++) {
    if (STANDARD_SIZES_M3[i] >= digesterM3) { recommendedM3 = STANDARD_SIZES_M3[i]; break; }
  }
  var cookingHoursPerDay = gasM3PerDay / BURNER_M3_PER_H;
  var coveragePct = inp.cookingHoursNeeded > 0
    ? (cookingHoursPerDay / inp.cookingHoursNeeded) * 100 : null;
  var lpgKgPerMonth = gasM3PerDay * DAYS_PER_MONTH * LPG_KG_PER_M3;
  var cylindersPerMonth = lpgKgPerMonth / CYLINDER_KG;
  var firewoodKgPerMonth = gasM3PerDay * DAYS_PER_MONTH * FIREWOOD_KG_PER_M3;
  var slurryKgPerDay = totalFeedKg; // mass out ~= mass in (gas mass is small)
  var slurryTonnesPerMonth = slurryKgPerDay * DAYS_PER_MONTH / 1000;
  var lpgSavingsPerMonth = cylindersPerMonth * (inp.lpgCylinderPriceBDT || 0);
  var firewoodSavingsPerMonth = firewoodKgPerMonth * (inp.firewoodPricePerKgBDT || 0);
  var monthlySavingsBDT = lpgSavingsPerMonth + firewoodSavingsPerMonth;
  var paybackMonths = monthlySavingsBDT > 0 && inp.plantCostBDT > 0
    ? inp.plantCostBDT / monthlySavingsBDT : null;
  var gasPerPersonPerDay = inp.householdSize > 0 ? gasM3PerDay / inp.householdSize : null;
  return {
    totalFeedKgPerDay: totalFeedKg,
    gasM3PerDay: gasM3PerDay,
    slurryLitresPerDay: slurryLitresPerDay,
    digesterM3: digesterM3,
    recommendedM3: recommendedM3,
    cookingHoursPerDay: cookingHoursPerDay,
    coveragePct: coveragePct,
    lpgKgPerMonth: lpgKgPerMonth,
    cylindersPerMonth: cylindersPerMonth,
    firewoodKgPerMonth: firewoodKgPerMonth,
    slurryKgPerDay: slurryKgPerDay,
    slurryTonnesPerMonth: slurryTonnesPerMonth,
    lpgSavingsPerMonth: lpgSavingsPerMonth,
    firewoodSavingsPerMonth: firewoodSavingsPerMonth,
    monthlySavingsBDT: monthlySavingsBDT,
    paybackMonths: paybackMonths,
    gasPerPersonPerDay: gasPerPersonPerDay
  };
}

function defaultInputs() {
  return {
    feed: { cattle: 50, buffalo: 0, goat: 0, poultry: 0, kitchen: 0 },
    householdSize: 5,
    cookingHoursNeeded: 4,
    plantCostBDT: 45000,
    lpgCylinderPriceBDT: 1450,
    firewoodPricePerKgBDT: 0
  };
}

// ---- scenarios ----
function validateScenarioName(name) {
  return typeof name === 'string' && name.trim().length >= LIMITS.scenarioName.min &&
    name.trim().length <= LIMITS.scenarioName.max;
}

// ---- export / import ----
function buildExport(state) {
  return {
    app: 'biogas-bd',
    version: 1,
    lang: state.lang || 'en',
    inputs: state.inputs,
    checklist: state.checklist || {},
    scenarios: state.scenarios || []
  };
}

function parseImport(data) {
  if (!data || typeof data !== 'object') return { ok: false, error: 'err-import-shape' };
  if (data.app !== 'biogas-bd') return { ok: false, error: 'err-import-app' };
  if (data.version !== 1) return { ok: false, error: 'err-import-version' };
  if (validateInputs(data.inputs).length > 0) return { ok: false, error: 'err-import-inputs' };
  if (data.checklist && typeof data.checklist !== 'object') return { ok: false, error: 'err-import-shape' };
  if (data.scenarios !== undefined) {
    if (!Array.isArray(data.scenarios)) return { ok: false, error: 'err-import-shape' };
    for (var i = 0; i < data.scenarios.length; i++) {
      var s = data.scenarios[i];
      if (!s || typeof s !== 'object' || !validateScenarioName(s.name) ||
          validateInputs(s.inputs).length > 0) {
        return { ok: false, error: 'err-import-inputs' };
      }
    }
  }
  return {
    ok: true,
    state: {
      lang: data.lang === 'bn' ? 'bn' : 'en',
      inputs: data.inputs,
      checklist: data.checklist || {},
      scenarios: data.scenarios || []
    }
  };
}

// ---- formatting ----
function formatBDT(n, decimals) {
  // Indian grouping (1,25,000.00) as used in Bangladesh.
  var d = (decimals === undefined) ? 2 : decimals;
  var parts = Number(n).toFixed(d).split('.');
  var intPart = parts[0];
  var last3 = intPart.slice(-3);
  var rest = intPart.slice(0, -3);
  if (rest) last3 = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + last3;
  return parts.length > 1 ? last3 + '.' + parts[1] : last3;
}

function formatNum(n, decimals) {
  return Number(n).toFixed(decimals === undefined ? 2 : decimals);
}

function round1(n) { return Math.round(n * 10) / 10; }

var BiogasLogic = {
  FEEDSTOCKS: FEEDSTOCKS, HRT_DAYS: HRT_DAYS, WATER_RATIO: WATER_RATIO,
  BURNER_M3_PER_H: BURNER_M3_PER_H, LPG_KG_PER_M3: LPG_KG_PER_M3,
  CYLINDER_KG: CYLINDER_KG, FIREWOOD_KG_PER_M3: FIREWOOD_KG_PER_M3,
  STANDARD_SIZES_M3: STANDARD_SIZES_M3, DAYS_PER_MONTH: DAYS_PER_MONTH,
  LIMITS: LIMITS, CHECKLIST_ITEMS: CHECKLIST_ITEMS,
  feedstockById: feedstockById, isFiniteNumber: isFiniteNumber,
  validateInputs: validateInputs, computePlan: computePlan,
  defaultInputs: defaultInputs, validateScenarioName: validateScenarioName,
  buildExport: buildExport, parseImport: parseImport,
  formatBDT: formatBDT, formatNum: formatNum, round1: round1
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = BiogasLogic;
}
if (typeof window !== 'undefined') window.BiogasLogic = BiogasLogic;
