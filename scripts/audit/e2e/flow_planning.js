const { start, check, api, summary } = require('./lib');
(async () => {
  const { browser, page, errors, go, shot, text } = await start(process.argv[2]);
  const dlg = () => page.locator('dialog[open], [role=dialog]').last();
  const submit = async () => { await dlg().locator('button[type=submit]').click(); await page.waitForTimeout(1300); };

  // Budget: $100 Groceries vs $120.45 spent this month.
  await go('/budgets');
  await page.getByRole('button', { name: /Add Budget|Add your first budget/ }).first().click();
  await dlg().getByLabel('Category').fill('groceries ');
  await dlg().getByLabel('Monthly spending limit (USD)').fill('100');
  await submit();
  const b = (await api('/api/planning/budgets?month=2026-11')).body;
  const g = b.budgets && b.budgets[0];
  check('budget matches "groceries " to Groceries spending', g && g.spent === '120.45' && g.status === 'over', g ? `spent ${g.spent}, ${g.status}` : JSON.stringify(b).slice(0, 120));
  await go('/budgets'); await shot('flow_budgets');
  check('Budgets page shows the over-budget amount', /120\.45/.test(await text()) && /-?\$?20\.45|over/i.test(await text()));

  // Goal: $1000 target, $250 contribution.
  await go('/goals');
  await page.getByRole('button', { name: /New Goal|Create your first goal/ }).first().click();
  await dlg().getByLabel('Goal name').fill('Emergency fund');
  await dlg().getByLabel('Target amount ($)').fill('1000');
  await submit();
  await page.getByRole('button', { name: /Add Contribution/ }).first().click();
  await dlg().getByLabel('Amount ($)').fill('250');
  await submit();
  const goal = (await api('/api/planning/goals')).body.goals[0];
  check('goal progress 25% with $750 remaining', goal.saved === '250.00' && goal.remaining === '750.00' && goal.progress === '25', `saved ${goal.saved}, remaining ${goal.remaining}, progress ${goal.progress}`);
  await go('/goals'); await shot('flow_goals');
  check('Goals page shows the contribution', /250/.test(await text()) && /Emergency fund/.test(await text()));

  // Investments: buy 10 @100 (+$1 fee), price 120, sell 4 @150.
  await go('/investments');
  await page.getByRole('button', { name: /Add Asset|Add first asset/ }).first().click();
  await dlg().getByLabel('Symbol').fill('NVDA');
  await dlg().getByLabel('Asset / Company name').fill('NVIDIA Corporation');
  await submit();
  for (const [side, qty, price, fee] of [['buy', '10', '100', '1'], ['sell', '4', '150', '0']]) {
    await page.getByRole('button', { name: /Record Trade/ }).first().click();
    await dlg().getByLabel('Trade type').selectOption(side).catch(async () => dlg().getByRole('button', { name: side === 'buy' ? 'Buy' : 'Sell' }).click());
    await dlg().getByLabel('Quantity').fill(qty);
    await dlg().getByLabel('Price per unit ($)').fill(price);
    await dlg().getByLabel('Fee ($)').fill(fee);
    await submit();
    if (side === 'buy') {
      await page.getByRole('button', { name: /Update Price/ }).first().click();
      await dlg().getByLabel('Recorded price ($)').fill('120');
      await submit();
    }
  }
  const inv = (await api('/api/planning/investments')).body;
  const a = inv.assets[0];
  check('cost basis after partial sale = $600.60 for 6 shares', a.quantity === '6' && a.cost_basis === '600.60', `qty ${a.quantity}, basis ${a.cost_basis}`);
  check('realized P/L = $199.60', a.realized === '199.60', `realized ${a.realized}`);
  check('unrealized P/L at $120 = $119.40', a.unrealized === '119.40' && a.marked_value === '720.00', `value ${a.marked_value}, unrealized ${a.unrealized}`);
  await go('/investments'); await shot('flow_investments');
  const it = await text();
  check('Investments page shows value, invested and realized P/L', /\$720\.00/.test(it) && /600\.60/.test(it) && /199\.60/.test(it));
  check('no page errors', errors.length === 0, errors.join(' | '));
  await browser.close(); process.exit(summary() ? 1 : 0);
})().catch(e => { console.error('SCRIPT ERROR', e.message.split('\n')[0]); process.exit(2); });
