// Settings > Your data: download the export, then delete the account (run last; it erases user_e2e).
const { start, check, api, summary } = require('./lib');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
(async () => {
  const { browser, page, errors, go, shot, text } = await start(process.argv[2]);
  global.__page = page;
  page.removeAllListeners('dialog');
  page.on('dialog', d => d.accept());
  await go('/settings');
  check('Settings shows the Your data panel', /Download your data/.test(await text()) && /Delete your account/.test(await text()));

  // Export.
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Download my data/ }).click()]);
  const zipPath = path.join(process.argv[2], 'export.zip');
  await download.saveAs(zipPath);
  const listing = execFileSync('python3', ['-c', 'import sys,zipfile; print("\\n".join(zipfile.ZipFile(sys.argv[1]).namelist()))', zipPath]).toString();
  check('Export downloads a ZIP with data, files and a manifest', /data\/transactions\.json/.test(listing) && /manifest\.json/.test(listing) && /files\/vault\//.test(listing),
        listing.split('\n').length + ' entries, ' + download.suggestedFilename());
  check('Export success message shown', /export has been downloaded/i.test(await text()));

  // Deletion: preview, guarded button, then confirm.
  const before = (await api('/api/accounts')).body.length;
  await page.getByRole('button', { name: /Delete my account/ }).click(); await page.waitForTimeout(1200);
  await shot('privacy_delete_preview');
  const pv = await text();
  check('Deletion preview lists records and shared-group outcomes', /This will permanently delete/.test(pv) && /accounts/.test(pv) && /Weekend trip/.test(pv), `accounts before: ${before}`);
  const confirmButton = page.getByRole('button', { name: /Permanently delete my account/ });
  check('Delete button stays disabled until phrase and email match', await confirmButton.isDisabled());
  await page.getByLabel(/Type DELETE MY ACCOUNT/).fill('DELETE MY ACCOUNT');
  check('...still disabled with only the phrase', await confirmButton.isDisabled());
  await page.getByLabel('Your account email').fill('user_e2e@example.test');
  check('...enabled once both match', await confirmButton.isEnabled());
  await Promise.all([page.waitForURL(/\/login/, { timeout: 20000 }), confirmButton.click()]);
  check('After deletion the user is signed out to /login', /\/login/.test(page.url()));
  const after = await api('/api/accounts');  // the stand-in token signs in again -> fresh empty workspace
  check('All of the user\'s accounts are gone', after.status === 200 && after.body.length === 0, `accounts after: ${after.body.length}`);
  check('no page errors', errors.length === 0, errors.join(' | '));
  await browser.close(); process.exit(summary() ? 1 : 0);
})().catch(async e => { console.error('SCRIPT ERROR', e.message.split('\n')[0]); try { await global.__page.screenshot({ path: process.argv[2] + '/error.png' }); } catch {} process.exit(2); });
