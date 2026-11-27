const { start, check, api, summary } = require('./lib');
(async () => {
  const { browser, page, errors, go, shot, text } = await start(process.argv[2]);
  global.__page = page;
  const savings = (await api('/api/accounts')).body.find(a => a.name === 'E2E Savings');
  await go('/accounts');
  await page.getByRole('button', { name: 'Edit E2E Savings' }).click();
  await page.getByRole('button', { name: /Archive or delete/ }).click(); await page.waitForTimeout(800);
  await page.getByRole('button', { name: /Archive account/ }).click(); await page.waitForTimeout(1500);
  const acct = (await api('/api/accounts')).body.find(a => a.id === savings.id);
  check('Archive: account marked archived, balance kept', acct.archived === true && acct.balance === savings.balance, `archived=${acct.archived}, balance ${acct.balance}`);
  // Backend refuses new activity.
  const tx = await api('/api/transactions', { method: 'POST', body: JSON.stringify({ kind: 'expense', amount: '5', category: 'Test', description: null, transaction_date: '2026-11-20', account_id: savings.id }) });
  check('Archive: API refuses a new transaction (409)', tx.status === 409, `status ${tx.status}`);
  // Overview no longer counts it; Imports does not offer it.
  await go('/'); await shot('flow_archive_overview');
  const home = await text();
  const checking = (await api('/api/accounts')).body.find(a => a.name === 'E2E Checking');
  const money = Number(checking.balance).toLocaleString('en-US', { minimumFractionDigits: 2 });
  check('Archive: Overview tracked balance = Checking only', home.includes('$' + money) && /Across 1 account/.test(home), `expected $${money}`);
  await go('/imports');
  await page.getByRole('button', { name: /Upload Statement/ }).first().click(); await page.waitForTimeout(500);
  const options = await page.getByLabel('Bank account').locator('option').allTextContents();
  check('Archive: Imports does not offer the archived account', !options.some(o => /E2E Savings/.test(o)), options.join(' | '));
  // Restoring brings it back.
  await go('/accounts');
  await page.getByRole('button', { name: /Archived/ }).first().click(); await page.waitForTimeout(500);
  await page.getByRole('button', { name: /Restore/ }).first().click(); await page.waitForTimeout(1500);
  const back = (await api('/api/accounts')).body.find(a => a.id === savings.id);
  check('Archive: restore makes the account active again', back.archived === false);
  check('no page errors', errors.length === 0, errors.join(' | '));
  await browser.close(); process.exit(summary() ? 1 : 0);
})().catch(async e => { console.error('SCRIPT ERROR', e.message.split('\n')[0]); try { await global.__page.screenshot({ path: process.argv[2] + '/error.png' }); } catch {} process.exit(2); });
