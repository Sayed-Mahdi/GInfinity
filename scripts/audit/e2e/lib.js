const { chromium } = require('playwright');
const BASE = 'http://127.0.0.1:3001';
const API = 'http://127.0.0.1:8003';
const results = [];
function check(name, ok, detail = '') { results.push([ok, name, detail]); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); }
async function api(path, opts = {}) {
  const r = await fetch(API + path, { ...opts, headers: { 'Authorization': 'Bearer user_e2e', 'X-GInfinity-Intent': '1', 'Content-Type': 'application/json', ...(opts.headers || {}) } });
  const text = await r.text(); try { return { status: r.status, body: JSON.parse(text) }; } catch { return { status: r.status, body: text }; }
}
async function start(shots) {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e).slice(0, 200)));
  page.on('response', r => { if (r.url().includes('/api/') && r.status() >= 500) errors.push(`api ${r.status()} ${new URL(r.url()).pathname}`); });
  page.on('dialog', d => d.accept());   // window.confirm prompts
  const go = async (path) => { await page.goto(BASE + path, { waitUntil: 'load' }); await page.waitForTimeout(1500); };
  const shot = async (name) => page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
  const text = async () => page.evaluate(() => document.body.innerText);
  return { browser, page, errors, go, shot, text };
}
function summary() { const failed = results.filter(r => !r[0]); console.log(`\n${results.length - failed.length}/${results.length} checks passed`); return failed.length; }
module.exports = { start, check, api, summary };
