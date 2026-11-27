// Linked-bank transactions in the real UI. Needs a test bank connection for user_e2e seeded with
// the transactions used in tests/test_bank_ledger.py (Sandbox, "Count in totals" off).
const { start, check, api, summary } = require('./lib');
(async () => {
  const { browser, page, errors, go, shot, text } = await start(process.argv[2]);
  global.__page = page;
  const nextPrompt = [];
  page.removeAllListeners('dialog');
  page.on('dialog', d => d.type() === 'prompt' ? d.accept(nextPrompt.shift() ?? '') : d.accept());

  // Off by default for a test bank: nothing counted yet.
  let s = (await api('/api/summary')).body;
  check('Test bank is not counted before switching it on', s.total_income === '0.00' && s.total_expenses === '0.00', JSON.stringify(s));
  await go('/accounts'); await shot('bank_accounts_before');
  check('Accounts card says "Not counted" and offers "Count in totals"', /Not counted in your totals/.test(await text()) && /Count in totals/.test(await text()));

  // Switch it on from the account card.
  await page.getByRole('button', { name: /Count in totals/ }).first().click(); await page.waitForTimeout(1500);
  check('Card now shows Counted', /Counted in your totals/.test(await text()));
  s = (await api('/api/summary')).body;
  check('Income counts the paycheck only (refund is not income)', s.total_income === '2000.00', s.total_income);
  check('Spending is net of the airline refund', s.total_expenses === (54.20 + 12.50 + 300 - 120 + 3 * 15.49).toFixed(2), s.total_expenses);

  // Transactions page: counted entries, refund tag, transfers and pending listed but not counted.
  await go('/transactions'); await shot('bank_transactions');
  const tx = await text();
  check('Bank entries listed with categories', /Whole Foods/.test(tx) && /Groceries/.test(tx) && /Chipotle/.test(tx) && /Dining/.test(tx));
  check('Refund shown as a Refund', /United Airlines[\s\S]{0,200}Refund/.test(tx));
  check('Transfer listed but not counted', /Transfer to savings[\s\S]{0,300}not income or spending/.test(tx));
  check('Pending listed and waiting', /Coffee shop[\s\S]{0,300}Pending/.test(tx));
  check('Old "Simulated bank" / "100 transactions" text is gone', !/Simulated bank/.test(tx) && !/Up to 100 manual/.test(tx));

  // Re-categorize Chipotle, then hide it.
  const chipotleRow = page.locator('tr', { hasText: 'Chipotle' }).first();
  nextPrompt.push('Lunch');
  await chipotleRow.getByRole('button', { name: /Change category/ }).click(); await page.waitForTimeout(1500);
  let rows = (await api('/api/transactions?limit=1000')).body;
  check('Category change saved', rows.some(r => r.description === 'Chipotle' && r.category === 'Lunch'));
  await page.locator('tr', { hasText: 'Chipotle' }).first().getByRole('button', { name: /^Hide/ }).click(); await page.waitForTimeout(1500);
  rows = (await api('/api/transactions?limit=1000')).body;
  check('Hidden transaction no longer counts', !rows.some(r => r.description === 'Chipotle'));
  check('Hidden transaction still listed with a Show action', /Chipotle[\s\S]{0,300}Hidden/.test(await text()));

  // Overview includes the counted bank account's balance.
  await go('/'); await shot('bank_overview');
  check('Overview tracked balance includes the linked account', /\$1,500\.00/.test(await text()) && /1 linked/.test(await text()));

  // Subscriptions: Netflix found in bank data; approving it makes it active.
  await go('/subscriptions'); await shot('bank_subscriptions');
  const subs = (await api('/api/subscriptions')).body.items;
  const netflix = subs.find(x => /NETFLIX/i.test(x.merchant));
  check('Netflix detected from bank data', !!netflix && netflix.source === 'bank', netflix ? `${netflix.status}, ${netflix.frequency}` : 'missing');
  check('Subscriptions page mentions bank data', /found in bank data/.test(await text()));

  // Switching off removes the bank entries again.
  await go('/accounts');
  await page.getByRole('button', { name: /^Counted/ }).first().click(); await page.waitForTimeout(1500);
  s = (await api('/api/summary')).body;
  check('Switching off removes bank entries from totals', s.total_income === '0.00' && s.total_expenses === '0.00');
  check('no page errors', errors.length === 0, errors.join(' | '));
  await browser.close(); process.exit(summary() ? 1 : 0);
})().catch(async e => { console.error('SCRIPT ERROR', e.message.split('\n')[0]); try { await global.__page.screenshot({ path: process.argv[2] + '/error.png' }); } catch {} process.exit(2); });
