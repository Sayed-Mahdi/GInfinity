const { start, check, api, summary } = require('./lib');
(async () => {
  const { browser, page, errors, go, shot, text } = await start(process.argv[2]);
  // 1. Create two manual accounts through the Add-account dialog.
  for (const [name, opening] of [['E2E Checking', '1000'], ['E2E Savings', '250']]) {
    await go('/accounts');
    await page.getByRole('button', { name: /Add manually/ }).first().click();
    const dlg = page.locator('dialog[open]');
    await dlg.getByLabel('Account name').fill(name);
    await dlg.getByLabel('Opening balance (USD)').fill(opening);
    await dlg.locator('button[type=submit]').click();
    await page.waitForTimeout(1200);
  }
  let accounts = (await api('/api/accounts')).body;
  const checking = accounts.find(a => a.name === 'E2E Checking'), savings = accounts.find(a => a.name === 'E2E Savings');
  check('accounts created from the UI', !!checking && !!savings, accounts.map(a => `${a.name}=${a.balance}`).join(', '));
  check('Accounts page shows both accounts', /E2E Checking/.test(await text()) && /E2E Savings/.test(await text()));

  // 2. Add income and an expense on the Transactions page.
  for (const [kind, amount, category] of [['income', '500', 'Salary'], ['expense', '120.45', 'Groceries']]) {
    await go('/transactions');
    await page.getByRole('button', { name: /Add transaction|Record|Add/ }).first().click();
    const dlg = page.locator('dialog[open]');
    const kindSelect = dlg.locator('select').first();
    await kindSelect.selectOption(kind).catch(() => {});
    await dlg.locator('input[type=number]').first().fill(amount);
    await dlg.getByPlaceholder('Groceries, Salary...').fill(category);
    const accountSelect = dlg.locator('select').filter({ has: page.locator(`option:text("E2E Checking")`) });
    await accountSelect.selectOption({ label: /E2E Checking/ }).catch(async () => {
      const opt = await accountSelect.locator('option', { hasText: 'E2E Checking' }).getAttribute('value'); await accountSelect.selectOption(opt);
    });
    await dlg.locator('button[type=submit]').click();
    await page.waitForTimeout(1200);
  }
  accounts = (await api('/api/accounts')).body;
  const bal = accounts.find(a => a.name === 'E2E Checking').balance;
  check('Checking balance = 1000 + 500 − 120.45', bal === '1379.55', `balance ${bal}`);
  await go('/transactions'); await shot('flow_transactions');
  const tx = await text();
  check('Transactions page lists both entries', /Salary/.test(tx) && /Groceries/.test(tx));

  // 3. Transfer 200 from Checking to Savings.
  await go('/accounts');
  await page.getByRole('button', { name: /Record transfer/i }).first().click();
  const t = page.locator('dialog[open]');
  await t.getByLabel('From').selectOption({ label: (await t.getByLabel('From').locator('option', { hasText: 'E2E Checking' }).textContent()).trim() });
  await t.getByLabel('To').selectOption({ label: 'E2E Savings' });
  await t.getByLabel('Amount (USD)').fill('200');
  await t.locator('button[type=submit]').click();
  await page.waitForTimeout(1200);
  accounts = (await api('/api/accounts')).body;
  const c2 = accounts.find(a => a.name === 'E2E Checking').balance, s2 = accounts.find(a => a.name === 'E2E Savings').balance;
  check('transfer moves money between accounts', c2 === '1179.55' && s2 === '450.00', `checking ${c2}, savings ${s2}`);
  await go('/accounts'); await shot('flow_accounts');
  check('Accounts page shows updated balances', /1,179\.55/.test(await text()) && /450\.00/.test(await text()));

  // 4. Overview totals.
  await go('/'); await shot('flow_overview');
  const home = await text();
  check('Overview tracked balance = 1,629.55', /1,629\.55/.test(home));
  check('no page errors', errors.length === 0, errors.join(' | '));
  await browser.close(); process.exit(summary() ? 1 : 0);
})().catch(e => { console.error('SCRIPT ERROR', e.message.split('\n')[0]); process.exit(2); });
