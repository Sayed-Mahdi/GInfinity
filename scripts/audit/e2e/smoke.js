const { chromium } = require('playwright');
const pages = ['/', '/accounts', '/transactions', '/analytics', '/budgets', '/goals', '/investments', '/g-suite',
  '/imports', '/subscriptions', '/g-suite/receipts', '/g-suite/split', '/g-suite/vault', '/g-suite/reimbursements',
  '/settings', '/admin', '/admin/classic', '/developer', '/developer/classic', '/staff', '/staff/developer'];
(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  let log = [];
  page.on('console', m => { if (m.type() === 'error') log.push('console: ' + m.text().slice(0, 200)); });
  page.on('pageerror', e => log.push('pageerror: ' + String(e).slice(0, 200)));
  page.on('response', r => { if (r.url().includes('/api/') && r.status() >= 400) log.push(`api ${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`); });
  for (const path of pages) {
    log = [];
    await page.goto('http://127.0.0.1:3001' + path, { waitUntil: 'load', timeout: 20000 }).catch(e => log.push('goto: ' + e.message));
    await page.waitForTimeout(2500);
    const text = await page.evaluate(() => document.body.innerText);
    const banners = [...new Set((text.match(/[^\n]*(could not|failed|error|unavailable|something went wrong)[^\n]*/gi) || []).map(s => s.trim().slice(0, 120)))];
    const h = await page.evaluate(() => (document.querySelector('h1,h2')?.textContent || '').trim().slice(0, 40));
    await page.screenshot({ path: `${process.argv[2]}/shots/${path === '/' ? 'home' : path.slice(1).replace(/\//g, '_')}.png` });
    console.log(`${log.length || banners.length ? 'CHECK' : 'ok   '} ${path.padEnd(24)} "${h}"`);
    for (const l of [...new Set(log)]) console.log('       ' + l);
    for (const b of banners) console.log('       text: ' + b);
  }
  await browser.close();
})();
