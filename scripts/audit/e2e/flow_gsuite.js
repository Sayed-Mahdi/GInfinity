const { start, check, api, summary } = require('./lib');
const path = require('path');
(async () => {
  const { browser, page, errors, go, shot, text } = await start(process.argv[2]);
  global.__page = page; global.__step = 'start';
  const step = (name) => { global.__step = name; };
  const dlg = () => page.locator('dialog[open], [role=dialog]').last();

  step('split'); // ---- Split Bills: group of 3, $10.00 equal split, settle one debt.
  await go('/g-suite/split');
  if (!(await page.getByLabel('Group name').isVisible().catch(() => false)))
    await page.getByRole('button', { name: 'Create group' }).first().click();
  await page.getByLabel('Group name').fill('Weekend trip');
  await page.getByLabel('Your display name').fill('Me');
  await page.getByPlaceholder('Alex, Jamie, Taylor').fill('Alex, Jamie');
  await page.getByRole('button', { name: 'Create group' }).last().click();
  await page.waitForTimeout(1500);
  step('split: add expenses');
  const groups = (await api('/api/split/groups')).body;
  const gid = (groups.groups || groups)[0].id;
  const extraCent = [];
  for (const title of ['Dinner', 'Taxi', 'Museum']) {
    await page.getByRole('button', { name: 'Add expense' }).first().click();
    await page.waitForTimeout(500);
    await page.getByLabel('What was this for?').fill(title);
    await page.getByLabel('Total amount ($)').fill('10.00');
    await page.waitForTimeout(300);
    const form = page.locator('form').filter({ has: page.getByLabel('What was this for?') });
    const formText = await form.innerText();
    const preview = formText.match(/\$3\.3[34]/g) || [];
    const previewExtra = ['Me', 'Alex', 'Jamie'].find(n => new RegExp(`${n}[^$]*\\$3\\.34`).test(formText));
    await page.getByRole('button', { name: /Save expense/ }).click();
    await page.waitForTimeout(1500);
    const g = (await api(`/api/split/groups/${gid}`)).body;
    const exp = g.expenses.find(e => e.title === title);
    const byName = Object.fromEntries(exp.shares.map(x => [g.members.find(m => m.id === x.member_id).name.replace(' (you)', ''), x.amount]));
    const savedExtra = Object.keys(byName).find(n => byName[n] === '3.34');
    extraCent.push(savedExtra);
    check(`Split: "${title}" preview matches saved split`, preview.length === 3 && previewExtra === savedExtra, `preview extra cent: ${previewExtra}, saved: ${JSON.stringify(byName)}`);
  }
  check('Split: the extra cent goes to a different person on each bill', new Set(extraCent).size === 3, extraCent.join(' → '));
  let grp = (await api(`/api/split/groups/${gid}`)).body;
  const bal = grp.members.map(m => `${m.name}:${m.balance}`).join(' ');
  check('Split: balances sum to zero', grp.members.reduce((s, m) => s + Math.round(Number(m.balance) * 100), 0) === 0, bal);
  step('split: settle');
  await page.getByRole('tab', { name: /Settle/ }).click(); await page.waitForTimeout(600);
  await shot('flow_split_settle');
  await page.getByRole('button', { name: 'Mark paid' }).first().click(); await page.waitForTimeout(1500);
  grp = (await api(`/api/split/groups/${gid}`)).body;
  check('Split: "Mark paid" records a repayment', grp.settlements.length === 1, grp.members.map(m => `${m.name}:${m.balance}`).join(' '));

  step('reimbursements'); // ---- Reimbursements: $300 claim, $100 repaid -> partial, $200 outstanding.
  await go('/g-suite/reimbursements');
  await page.getByRole('button', { name: /New claim/ }).first().click();
  const claimForm = page.locator('form').filter({ has: page.getByLabel('Person or organization') });
  await claimForm.getByLabel('Title').fill('Conference hotel');
  await claimForm.getByLabel('Person or organization').fill('Acme Corp');
  await claimForm.getByLabel('Amount ($)').fill('300');
  await claimForm.getByRole('button', { name: /Create claim/ }).click(); await page.waitForTimeout(1500);
  await page.getByRole('button', { name: /Record repayment/ }).first().click().catch(() => {});
  await page.waitForTimeout(500);
  const pay = page.locator('form').filter({ has: page.getByLabel('Payment date') });
  await pay.getByLabel('Amount ($)').fill('100');
  await pay.locator('button[type=submit]').click(); await page.waitForTimeout(1500);
  const claims = (await api('/api/reimbursements')).body;
  const c = claims.claims[0];
  check('Reimbursement: $100 of $300 repaid → partial, $200 outstanding', c.status === 'partial' && c.outstanding === '200.00' && claims.summary.owed_to_you === '200.00', `${c.status}, outstanding ${c.outstanding}`);
  await go('/g-suite/reimbursements'); await shot('flow_reimbursements');

  step('subscriptions'); // ---- Subscriptions: manual Netflix $15.49 monthly.
  await go('/subscriptions');
  await page.getByRole('button', { name: /Add subscription/ }).first().click();
  await page.getByLabel('Service name').fill('Netflix');
  await page.getByLabel('Amount (USD)').fill('15.49');
  await page.locator('form').filter({ has: page.getByLabel('Service name') }).locator('button[type=submit]').click();
  await page.waitForTimeout(1500);
  check('Subscriptions: manual Netflix saved', (await api('/api/manual-subscriptions')).body.some?.(s => s.name === 'Netflix') ?? JSON.stringify((await api('/api/manual-subscriptions')).body).includes('Netflix'));
  await go('/subscriptions'); await shot('flow_subscriptions');
  check('Subscriptions: monthly total shows $15.49', /15\.49/.test(await text()));

  step('imports'); // ---- Imports: CSV with zero-filled Debit/Credit columns into E2E Checking.
  await go('/imports');
  await page.getByRole('button', { name: /Upload Statement/ }).first().click();
  const up = dlg();
  const acct = up.getByLabel('Bank account');
  await acct.selectOption({ label: (await acct.locator('option', { hasText: 'E2E Checking' }).textContent()).trim() });
  await up.getByLabel('Bank statement (CSV or PDF)').setInputFiles(path.join(__dirname, 'statement.csv'));
  await up.getByRole('button', { name: /Preview statement/ }).click(); await page.waitForTimeout(2000);
  await shot('flow_import_preview');
  const pv = await text();
  check('Imports: preview reads all 4 rows (zero-filled columns accepted)', /WHOLE FOODS/.test(pv) && /PAYROLL ACME/.test(pv) && /NETFLIX/.test(pv) && !/Exactly one Debit/.test(pv));
  check('Imports: transfer row held for review', /Possible transfer/.test(pv));
  await page.getByRole('button', { name: /^Import/ }).last().click(); await page.waitForTimeout(2000);
  const txs = (await api('/api/transactions?month=2026-11&limit=1000')).body;
  const imported = txs.filter(t => /WHOLE FOODS|PAYROLL ACME|NETFLIX/.test(t.description || ''));
  check('Imports: 3 rows imported, transfer skipped', imported.length === 3 && !txs.some(t => /TRANSFER TO SAVINGS/.test(t.description || '')), imported.map(t => `${t.kind} ${t.amount}`).join(', '));
  await page.getByRole('button', { name: /Upload Statement/ }).first().click();
  await dlg().getByLabel('Bank account').selectOption({ label: (await dlg().getByLabel('Bank account').locator('option', { hasText: 'E2E Checking' }).textContent()).trim() });
  await dlg().getByLabel('Bank statement (CSV or PDF)').setInputFiles(path.join(__dirname, 'statement.csv'));
  await dlg().getByRole('button', { name: /Preview statement/ }).click(); await page.waitForTimeout(2000);
  check('Imports: re-uploading the same statement flags duplicates', ((await text()).match(/Duplicate/g) || []).length >= 3);

  step('vault'); // ---- Vault: upload a PDF document, then find it by search.
  await go('/g-suite/vault');
  await page.getByRole('button', { name: /Add document/ }).first().click();
  const v = dlg();
  await v.locator('input[type=file]').setInputFiles(path.join(__dirname, 'warranty.pdf'));
  await v.getByLabel(/^(Document title|Title)$/).first().fill('Laptop warranty');
  await v.getByLabel(/Tags/).first().fill('Warranty, Electronics');
  await v.locator('button[type=submit]').click(); await page.waitForTimeout(1500);
  const vs = (await api('/api/vault?q=warranty')).body;
  check('Vault: uploaded document found by search', vs.entries.some(e => /Laptop warranty/.test(e.title || '')), vs.entries.map(e => e.title || e.merchant).join(', '));
  await go('/g-suite/vault'); await shot('flow_vault');
  check('no page errors', errors.length === 0, errors.join(' | '));
  await browser.close(); process.exit(summary() ? 1 : 0);
})().catch(async e => { console.error('SCRIPT ERROR at', global.__step, '-', e.message.split('\n')[0]); try { await global.__page.screenshot({ path: process.argv[2] + '/error.png', fullPage: true }); } catch {} process.exit(2); });
