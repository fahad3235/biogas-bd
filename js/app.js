// Biogas BD — UI. Depends on js/logic.js (global `BiogasLogic` fallback) and
// js/i18n.js (global `BGI18n`). Node `require` is used by tests only for logic.
// In the browser, logic.js exposes `window.BiogasLogic` via the UMD shim below.
(function () {
  'use strict';

  var L = (typeof require === 'function')
    ? require('./logic.js')
    : window.BiogasLogic;
  var I = (typeof require === 'function')
    ? require('./i18n.js')
    : window.BGI18n;

  var STORE_KEY = 'biogasBD.v1';

  function defaultState() {
    return {
      lang: 'en',
      inputs: L.defaultInputs(),
      checklist: {},
      scenarios: []
    };
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return defaultState();
      var data = JSON.parse(raw);
      if (!data || typeof data !== 'object') return defaultState();
      var parsed = L.parseImport({
        app: 'biogas-bd', version: 1,
        lang: data.lang, inputs: data.inputs,
        checklist: data.checklist, scenarios: data.scenarios
      });
      if (!parsed.ok) return defaultState();
      return parsed.state;
    } catch (e) {
      return defaultState();
    }
  }

  function saveState() {
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
  }

  var state = loadState();

  function t(key) { return I.t(key, state.lang); }

  function $(id) { return document.getElementById(id); }

  function loc(s) { return I.localizeNum(String(s), state.lang); }

  function fmtMoney(n) { return '৳' + loc(L.formatBDT(n, 2)); }
  function fmtNum(n, d) { return loc(L.formatNum(n, d === undefined ? 2 : d)); }

  var toastTimer = null;
  function toast(msg) {
    var el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2600);
  }

  // ---- tabs ----
  function showTab(name) {
    document.querySelectorAll('.tab-btn').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-tab') === name);
    });
    document.querySelectorAll('.tab-panel').forEach(function (p) {
      p.classList.toggle('active', p.id === 'tab-' + name);
    });
  }

  // ---- inputs ----
  function readInputs() {
    var feed = {};
    L.FEEDSTOCKS.forEach(function (fs) {
      feed[fs.id] = parseFloat($( 'feed-' + fs.id).value);
    });
    return {
      feed: feed,
      householdSize: parseInt($('household').value, 10),
      cookingHoursNeeded: parseFloat($('cooking-hours').value),
      plantCostBDT: parseFloat($('plant-cost').value),
      lpgCylinderPriceBDT: parseFloat($('lpg-price').value),
      firewoodPricePerKgBDT: parseFloat($('firewood-price').value)
    };
  }

  function writeInputs(inp) {
    L.FEEDSTOCKS.forEach(function (fs) {
      $('feed-' + fs.id).value = inp.feed[fs.id];
    });
    $('household').value = inp.householdSize;
    $('cooking-hours').value = inp.cookingHoursNeeded;
    $('plant-cost').value = inp.plantCostBDT;
    $('lpg-price').value = inp.lpgCylinderPriceBDT;
    $('firewood-price').value = inp.firewoodPricePerKgBDT;
  }

  function renderResults() {
    var inp = readInputs();
    var errs = L.validateInputs(inp);
    var errEl = $('calc-error');
    if (errs.length > 0) {
      errEl.textContent = errs.map(function (k) { return t(k); }).join(' ');
      $('res-empty').style.display = 'none';
      $('res-grid').style.display = 'none';
      return;
    }
    errEl.textContent = '';
    var r = L.computePlan(inp);
    state.inputs = inp;
    saveState();
    if (r.totalFeedKgPerDay <= 0) {
      $('res-empty').style.display = 'block';
      $('res-grid').style.display = 'none';
      return;
    }
    $('res-empty').style.display = 'none';
    $('res-grid').style.display = 'grid';
    $('res-gas').textContent = fmtNum(r.gasM3PerDay, 2) + ' ' + t('unit.m3day');
    $('res-digester').textContent = fmtNum(r.digesterM3, 2) + ' ' + t('unit.m3');
    $('res-recommended').textContent = r.recommendedM3 === null
      ? t('res.custom')
      : fmtNum(r.recommendedM3, 0) + ' ' + t('unit.m3');
    $('res-cooking').textContent = fmtNum(r.cookingHoursPerDay, 2) + ' ' + t('unit.hours');
    $('res-coverage').textContent = fmtNum(r.coveragePct, 0) + '%';
    $('res-lpg').textContent = fmtNum(r.cylindersPerMonth, 2) + ' ' + t('unit.cylmonth');
    $('res-firewood').textContent = fmtNum(r.firewoodKgPerMonth, 0) + ' ' + t('unit.kgmonth');
    $('res-slurry').textContent = fmtNum(r.slurryKgPerDay, 0) + ' ' + t('unit.kgday') +
      ' (' + fmtNum(r.slurryTonnesPerMonth, 2) + ' ' + t('unit.tmonth') + ')';
    $('res-savings').textContent = fmtMoney(r.monthlySavingsBDT) + ' ' + t('res.savings.unit');
    $('res-payback').textContent = r.paybackMonths === null
      ? t('res.payback.na')
      : fmtNum(r.paybackMonths, 1) + ' ' + t('unit.months');
    $('res-perperson').textContent = fmtNum(r.gasPerPersonPerDay, 3) + ' ' + t('unit.m3day');
  }

  // ---- feedstock table ----
  function renderFeedstock() {
    var body = $('feedstock-body');
    body.innerHTML = '';
    L.FEEDSTOCKS.forEach(function (fs) {
      var tr = document.createElement('tr');
      var tdName = document.createElement('td');
      tdName.textContent = t('feed.' + fs.id);
      var tdYield = document.createElement('td');
      tdYield.textContent = loc(fs.yieldM3PerKg.toFixed(2)) + ' m³/kg';
      var tdNote = document.createElement('td');
      tdNote.textContent = t('feedstock.note.' + fs.id);
      tr.appendChild(tdName);
      tr.appendChild(tdYield);
      tr.appendChild(tdNote);
      body.appendChild(tr);
    });
  }

  // ---- checklist ----
  function renderChecklist() {
    ['daily', 'weekly', 'monthly'].forEach(function (freq) {
      var list = $('checklist-' + freq);
      list.innerHTML = '';
      L.CHECKLIST_ITEMS.filter(function (it) { return it.freq === freq; })
        .forEach(function (it) {
          var li = document.createElement('li');
          var label = document.createElement('label');
          var cb = document.createElement('input');
          cb.type = 'checkbox';
          cb.checked = !!state.checklist[it.id];
          cb.setAttribute('data-check', it.id);
          cb.addEventListener('change', function () {
            state.checklist[it.id] = cb.checked;
            saveState();
            renderChecklistCount();
          });
          var span = document.createElement('span');
          span.textContent = t('checklist.' + it.id);
          label.appendChild(cb);
          label.appendChild(span);
          li.appendChild(label);
          list.appendChild(li);
        });
    });
    renderChecklistCount();
  }

  function renderChecklistCount() {
    var done = Object.keys(state.checklist).filter(function (k) { return state.checklist[k]; }).length;
    $('checklist-count').textContent = loc(done) + ' / ' + loc(L.CHECKLIST_ITEMS.length) + ' ' + t('checklist.done');
  }

  // ---- scenarios ----
  function renderScenarios() {
    var list = $('scenario-list');
    list.innerHTML = '';
    if (state.scenarios.length === 0) {
      var p = document.createElement('p');
      p.className = 'empty';
      p.textContent = t('scenarios.empty');
      list.appendChild(p);
      return;
    }
    state.scenarios.forEach(function (sc) {
      var div = document.createElement('div');
      div.className = 'scenario-row';
      var name = document.createElement('span');
      name.className = 'scenario-name';
      name.textContent = sc.name;
      var meta = document.createElement('span');
      meta.className = 'scenario-meta';
      var r = L.computePlan(sc.inputs);
      meta.textContent = fmtNum(r.gasM3PerDay, 2) + ' ' + t('unit.m3day') + ' · ' +
        fmtNum(r.recommendedM3 === null ? r.digesterM3 : r.recommendedM3, 0) + ' ' + t('unit.m3');
      var loadBtn = document.createElement('button');
      loadBtn.type = 'button';
      loadBtn.className = 'btn small';
      loadBtn.textContent = t('scenarios.load');
      loadBtn.addEventListener('click', function () {
        writeInputs(sc.inputs);
        renderResults();
        showTab('calc');
        toast(t('scenarios.loaded'));
      });
      var delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn small danger';
      delBtn.textContent = t('scenarios.delete');
      delBtn.setAttribute('data-del-scenario', sc.id);
      delBtn.addEventListener('click', function () {
        state.scenarios = state.scenarios.filter(function (s) { return s.id !== sc.id; });
        saveState();
        renderScenarios();
        toast(t('scenarios.deleted'));
      });
      div.appendChild(name);
      div.appendChild(meta);
      div.appendChild(loadBtn);
      div.appendChild(delBtn);
      list.appendChild(div);
    });
  }

  // ---- i18n apply ----
  function applyLang() {
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      el.textContent = t(el.getAttribute('data-i18n'));
    });
    document.querySelectorAll('[data-i18n-ph]').forEach(function (el) {
      el.setAttribute('placeholder', t(el.getAttribute('data-i18n-ph')));
    });
    document.documentElement.lang = state.lang === 'bn' ? 'bn' : 'en';
    renderFeedstock();
    renderChecklist();
    renderScenarios();
    renderResults();
  }

  // ---- wire up ----
  function init() {
    writeInputs(state.inputs);
    document.querySelectorAll('.tab-btn').forEach(function (b) {
      b.addEventListener('click', function () { showTab(b.getAttribute('data-tab')); });
    });
    $('lang-btn').addEventListener('click', function () {
      state.lang = state.lang === 'bn' ? 'en' : 'bn';
      saveState();
      applyLang();
    });
    ['feed-cattle', 'feed-buffalo', 'feed-goat', 'feed-poultry', 'feed-kitchen',
     'household', 'cooking-hours', 'plant-cost', 'lpg-price', 'firewood-price'
    ].forEach(function (id) {
      $(id).addEventListener('input', renderResults);
    });
    $('calc-btn').addEventListener('click', renderResults);
    $('scenario-save-btn').addEventListener('click', function () {
      var name = $('scenario-name').value.trim();
      var errEl = $('scenario-error');
      if (!L.validateScenarioName(name)) {
        errEl.textContent = t('err-scenario-name');
        return;
      }
      errEl.textContent = '';
      var inp = readInputs();
      if (L.validateInputs(inp).length > 0) {
        errEl.textContent = t('err-bad-input');
        return;
      }
      state.scenarios.push({
        id: 'sc-' + Date.now().toString(36) + Math.floor(Math.random() * 1000),
        name: name, inputs: inp
      });
      $('scenario-name').value = '';
      saveState();
      renderScenarios();
      toast(t('scenarios.saved'));
    });
    $('export-btn').addEventListener('click', function () {
      var blob = new Blob([JSON.stringify(L.buildExport(state), null, 2)],
        { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'biogas-bd-backup.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast(t('data.exported'));
    });
    $('import-btn').addEventListener('click', function () { $('import-file').click(); });
    $('import-file').addEventListener('change', function () {
      var file = $('import-file').files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        var parsed;
        try { parsed = JSON.parse(reader.result); } catch (e) { parsed = null; }
        var res = L.parseImport(parsed);
        if (!res.ok) { toast(t(res.error)); $('import-file').value = ''; return; }
        state = res.state;
        saveState();
        writeInputs(state.inputs);
        applyLang();
        $('import-file').value = '';
        toast(t('data.imported'));
      };
      reader.readAsText(file);
    });
    $('erase-btn').addEventListener('click', function () {
      var word = window.prompt(t('err-erase-word'));
      if (word !== 'DELETE') { toast(t('err-erase-word')); return; }
      state = defaultState(); // erase resets everything, including language
      localStorage.removeItem(STORE_KEY);
      writeInputs(state.inputs);
      applyLang();
      toast(t('data.erased'));
    });
    applyLang();
    showTab('calc');
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init);
    } else {
      init();
    }
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { STORE_KEY: STORE_KEY, defaultState: defaultState };
  }
})();
