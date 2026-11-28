// Headless-Chrome smoke test for Biogas BD.
// Drives the Playwright-cached headless_shell over CDP with Node's built-in
// WebSocket (no npm deps). Run from the project root:
//   node tests/smoke.mjs [1280|390]
// Exits 0 only if all pass.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = path.join(process.env.HOME, '.cache/ms-playwright/chromium_headless_shell-1187/chrome-linux/headless_shell');
const PORT = 9239;
const WIDTH = parseInt(process.argv[2] || '1280', 10);
const HEIGHT = WIDTH <= 480 ? 844 : 800;
const URL = 'file://' + path.join(ROOT, 'index.html');

let pass = 0, fail = 0;
function check(name, cond, extra) {
  if (cond) { pass++; console.log('  PASS ' + name); }
  else { fail++; console.log('  FAIL ' + name + (extra ? ' :: ' + extra : '')); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(fn, timeout = 15000, label = 'condition') {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    try { if (await fn()) return true; } catch { /* retry */ }
    await sleep(150);
  }
  throw new Error('timeout waiting for ' + label);
}

const chrome = spawn(CHROME, [
  '--headless=new', '--no-sandbox', '--disable-gpu',
  '--remote-debugging-port=' + PORT,
  '--window-size=' + WIDTH + ',' + HEIGHT,
  'about:blank',
], { stdio: 'ignore' });

let ws;
let dialogText = 'DELETE';
try {
  let targets = null;
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      targets = await res.json();
      break;
    } catch { await sleep(250); }
  }
  if (!targets) throw new Error('DevTools endpoint never came up');

  const pageTarget = targets.find((t) => t.type === 'page');
  ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

  let id = 0;
  const pending = new Map();
  const consoleErrors = [];
  const failedReqs = [];
  const send = (method, params = {}) => new Promise((resolve) => {
    const mid = ++id;
    pending.set(mid, resolve);
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    if (msg.method === 'Runtime.exceptionThrown') {
      consoleErrors.push(msg.params.exceptionDetails.text + ' ' + (msg.params.exceptionDetails.exception?.description || ''));
    }
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      consoleErrors.push(msg.params.args.map((a) => a.value || a.description || '').join(' '));
    }
    if (msg.method === 'Network.loadingFailed') {
      failedReqs.push(msg.params.errorText);
    }
    if (msg.method === 'Page.javascriptDialogOpening') {
      send('Page.handleJavaScriptDialog', { accept: true, promptText: dialogText });
    }
  };
  const evalJs = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.result?.exceptionDetails) throw new Error('page JS error: ' + JSON.stringify(r.result.exceptionDetails));
    return r.result?.result?.value;
  };
  const setVal = async (elId, value) => {
    await evalJs(`document.getElementById("${elId}").value = ${JSON.stringify(value)}`);
    await evalJs(`document.getElementById("${elId}").dispatchEvent(new Event("input", { bubbles: true }))`);
  };
  const clickTab = async (tab) => {
    await evalJs(`document.querySelector('[data-tab="${tab}"]').click()`);
    await sleep(300);
  };
  const getStore = () => evalJs('JSON.parse(localStorage.getItem("biogasBD.v1") || "{}")');

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: WIDTH <= 480 });
  await send('Page.navigate', { url: URL });
  await waitFor(async () => (await evalJs('document.readyState')) === 'complete', 15000, 'page load');
  await sleep(500);
  await evalJs('localStorage.clear()');
  await send('Page.navigate', { url: URL });
  await waitFor(async () => (await evalJs('document.readyState')) === 'complete', 15000, 'reload');
  await sleep(500);

  console.log(`smoke @ ${WIDTH}x${HEIGHT}: ${URL}`);
  check('page title', (await evalJs('document.title')).includes('Biogas BD'));
  check('app heading rendered', (await evalJs('document.querySelector("h1").textContent')).includes('Biogas BD'));
  check('tagline EN', (await evalJs('document.querySelector(".tagline").textContent')).includes('biogas plant'));
  check('4 tabs', (await evalJs('document.querySelectorAll(".tab-btn").length')) === 4);
  check('11 result stats', (await evalJs('document.querySelectorAll(".stat").length')) === 11);
  check('no console errors on load', consoleErrors.length === 0, consoleErrors.join(' | '));
  check('no failed requests on load', failedReqs.length === 0, failedReqs.join(' | '));

  // ---- Default inputs (50 kg cattle): hand-verified results ----
  check('default gas 2.00 m³/day', (await evalJs('document.getElementById("res-gas").textContent')).includes('2.00'));
  check('default digester 4.00 m³', (await evalJs('document.getElementById("res-digester").textContent')).includes('4.00'));
  check('default recommended 4 m³', (await evalJs('document.getElementById("res-recommended").textContent')).includes('4'));
  check('default cooking 4.44 hours/day', (await evalJs('document.getElementById("res-cooking").textContent')).includes('4.44'));
  check('default coverage 111%', (await evalJs('document.getElementById("res-coverage").textContent')).includes('111%'));
  check('default LPG 2.25 cylinders/month', (await evalJs('document.getElementById("res-lpg").textContent')).includes('2.25'));
  check('default firewood 210 kg/month', (await evalJs('document.getElementById("res-firewood").textContent')).includes('210'));
  check('default slurry 50 kg/day', (await evalJs('document.getElementById("res-slurry").textContent')).includes('50'));
  check('default savings ৳3,262.50', (await evalJs('document.getElementById("res-savings").textContent')).includes('3,262.50'));
  check('default payback 13.8 months', (await evalJs('document.getElementById("res-payback").textContent')).includes('13.8'));
  check('default gas per person 0.400', (await evalJs('document.getElementById("res-perperson").textContent')).includes('0.400'));

  // ---- Validation: negative feed ----
  await setVal('feed-cattle', '-1');
  await sleep(300);
  check('negative feed shows error', (await evalJs('document.getElementById("calc-error").textContent')).length > 0);
  check('results hidden on error', (await evalJs('document.getElementById("res-grid").style.display')) === 'none');

  // ---- Zero feed: empty state ----
  await setVal('feed-cattle', '0');
  await sleep(300);
  check('zero feed shows empty state', (await evalJs('document.getElementById("res-empty").style.display')) !== 'none');
  check('zero feed empty text', (await evalJs('document.getElementById("res-empty").textContent')).includes('at least one feedstock'));

  // ---- Mixed feed: 25 cattle + 10 kitchen -> gas 2.00, recommended 3 m³ ----
  await setVal('feed-cattle', '25');
  await setVal('feed-kitchen', '10');
  await sleep(300);
  check('mixed gas still 2.00', (await evalJs('document.getElementById("res-gas").textContent')).includes('2.00'));
  check('mixed digester 2.80', (await evalJs('document.getElementById("res-digester").textContent')).includes('2.80'));
  check('mixed recommended 3 m³', (await evalJs('document.getElementById("res-recommended").textContent')).includes('3'));
  check('mixed inputs persisted', (await getStore()).inputs.feed.cattle === 25 && (await getStore()).inputs.feed.kitchen === 10);

  // ---- Firewood price changes savings: 10 BDT/kg -> 3262.50 + 2100 = 5362.50 ----
  await setVal('firewood-price', '10');
  await sleep(300);
  check('firewood savings total 5,362.50', (await evalJs('document.getElementById("res-savings").textContent')).includes('5,362.50'));
  check('firewood payback 8.4 months', (await evalJs('document.getElementById("res-payback").textContent')).includes('8.4'));
  await setVal('firewood-price', '0');
  await sleep(300);

  // ---- Feedstock guide tab ----
  await clickTab('feedstock');
  check('feedstock table 5 rows', (await evalJs('document.querySelectorAll("#feedstock-body tr").length')) === 5);
  check('cattle yield 0.04 m³/kg shown', (await evalJs('document.getElementById("feedstock-body").textContent')).includes('0.04'));
  check('kitchen yield 0.10 m³/kg shown', (await evalJs('document.getElementById("feedstock-body").textContent')).includes('0.10'));

  // ---- Checklist tab ----
  await clickTab('checklist');
  check('8 checklist checkboxes', (await evalJs('document.querySelectorAll("#tab-checklist input[type=checkbox]").length')) === 8);
  check('checklist count 0 / 8', (await evalJs('document.getElementById("checklist-count").textContent')).includes('0 / 8'));
  await evalJs('document.querySelector("[data-check=feed-daily]").click()');
  await sleep(300);
  check('checklist count 1 / 8 after tick', (await evalJs('document.getElementById("checklist-count").textContent')).includes('1 / 8'));
  check('checklist tick persisted', (await getStore()).checklist['feed-daily'] === true);

  // ---- Scenarios (Data tab) ----
  await clickTab('data');
  check('scenarios empty state', (await evalJs('document.getElementById("scenario-list").textContent')).includes('No saved scenarios'));
  await evalJs('document.getElementById("scenario-save-btn").click()');
  await sleep(300);
  check('empty scenario name shows error', (await evalJs('document.getElementById("scenario-error").textContent')).length > 0);
  await setVal('scenario-name', 'My village home');
  await evalJs('document.getElementById("scenario-save-btn").click()');
  await sleep(400);
  check('scenario row appears', (await evalJs('document.getElementById("scenario-list").textContent')).includes('My village home'));
  check('scenario meta shows 2.00 m³/day', (await evalJs('document.getElementById("scenario-list").textContent')).includes('2.00'));
  check('scenario stored', (await getStore()).scenarios.length === 1);

  // Change inputs, then load the scenario back
  await clickTab('calc');
  await setVal('feed-cattle', '0');
  await setVal('feed-kitchen', '0');
  await sleep(300);
  check('cleared inputs show empty state', (await evalJs('document.getElementById("res-empty").style.display')) !== 'none');
  await clickTab('data');
  await evalJs('document.querySelector("#scenario-list .scenario-row .btn").click()');
  await sleep(400);
  check('scenario load restores gas 2.00', (await evalJs('document.getElementById("res-gas").textContent')).includes('2.00'));
  check('load toast shown', (await evalJs('document.getElementById("toast").textContent')).length > 0);
  await clickTab('data');
  await evalJs('document.querySelector("[data-del-scenario]").click()');
  await sleep(400);
  check('scenario deleted', (await getStore()).scenarios.length === 0);

  // ---- Export / import ----
  await evalJs('document.getElementById("export-btn").click()');
  await sleep(300);
  check('export toast shown', (await evalJs('document.getElementById("toast").textContent')).includes('exported'));
  await evalJs(`(() => {
    const f = new File([JSON.stringify({ app: 'wrong' })], 'bad.json', { type: 'application/json' });
    const dt = new DataTransfer(); dt.items.add(f);
    const input = document.getElementById('import-file');
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await sleep(500);
  check('bad import rejected, inputs kept', (await getStore()).inputs.feed.cattle === 25);
  await evalJs(`(() => {
    const payload = { app: 'biogas-bd', version: 1, lang: 'en',
      inputs: { feed: { cattle: 100, buffalo: 0, goat: 0, poultry: 0, kitchen: 0 },
        householdSize: 8, cookingHoursNeeded: 6, plantCostBDT: 60000,
        lpgCylinderPriceBDT: 1500, firewoodPricePerKgBDT: 0 },
      checklist: { 'feed-daily': true }, scenarios: [] };
    const f = new File([JSON.stringify(payload)], 'good.json', { type: 'application/json' });
    const dt = new DataTransfer(); dt.items.add(f);
    const input = document.getElementById('import-file');
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await sleep(500);
  check('good import replaces inputs', (await getStore()).inputs.feed.cattle === 100);
  check('good import gas 4.00 m³/day', (await evalJs('document.getElementById("res-gas").textContent')).includes('4.00'));

  // ---- Reload persistence ----
  await send('Page.navigate', { url: URL });
  await waitFor(async () => (await evalJs('document.readyState')) === 'complete', 15000, 'reload 2');
  await sleep(500);
  check('imported inputs survive reload', (await getStore()).inputs.feed.cattle === 100);
  check('checklist tick survives reload', (await getStore()).checklist['feed-daily'] === true);

  // ---- Language toggle ----
  await evalJs('document.getElementById("lang-btn").click()');
  await sleep(400);
  check('BN tagline after toggle', (await evalJs('document.querySelector(".tagline").textContent')).includes('বায়োগ্যাস'));
  check('BN tab label', (await evalJs('document.querySelector(\'[data-tab="calc"]\').textContent')) === 'ক্যালকুলেটর');
  check('BN gas uses Bengali digits', (await evalJs('document.getElementById("res-gas").textContent')).includes('৪.০০'));
  check('language persisted', (await getStore()).lang === 'bn');
  await evalJs('document.getElementById("lang-btn").click()');
  await sleep(400);
  check('back to EN tagline', (await evalJs('document.querySelector(".tagline").textContent')).includes('biogas plant'));

  // ---- Erase (window.prompt via CDP dialog handler) ----
  await clickTab('data');
  dialogText = 'nope';
  await evalJs('document.getElementById("erase-btn").click()');
  await sleep(400);
  check('wrong erase word keeps data', (await getStore()).inputs.feed.cattle === 100);
  dialogText = 'DELETE';
  await evalJs('document.getElementById("erase-btn").click()');
  await sleep(400);
  check('DELETE erases inputs to defaults', (await getStore()).inputs === undefined || (await evalJs('JSON.parse(localStorage.getItem("biogasBD.v1") || "null")')) === null || (await getStore()).inputs.feed.cattle === 50);
  check('DELETE resets checklist', ((await getStore()).checklist || {})['feed-daily'] !== true);

  // ---- Layout / errors ----
  const overflow = await evalJs('document.documentElement.scrollWidth - document.documentElement.clientWidth');
  check('no horizontal overflow', overflow === 0, 'overflow=' + overflow);
  check('no console errors during whole run', consoleErrors.length === 0, consoleErrors.join(' | '));
  check('no failed requests during whole run', failedReqs.length === 0, failedReqs.join(' | '));

  const shot = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(ROOT, 'tests', `smoke-${WIDTH}.png`), Buffer.from(shot.result.data, 'base64'));
  console.log(`screenshot saved: tests/smoke-${WIDTH}.png`);
} catch (e) {
  console.log('  FAIL smoke harness error :: ' + (e && e.message ? e.message : e));
  fail++;
} finally {
  try { if (ws) ws.close(); } catch { /* ignore */ }
  chrome.kill();
}

console.log(`\nsmoke @ ${WIDTH}: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
