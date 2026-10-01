// Screenshots the running Tauri app through WebView2's DevTools port.
// Run `npm run tauri dev` with WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222 first.
// `node scripts/visual-check.mjs --seed` only adds the demo jobs and leaves them.
import { existsSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const OUT = 'docs/screenshots';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.connectOverCDP('http://127.0.0.1:9222');
const page = browser.contexts()[0].pages()[0];
await page.waitForSelector('app-job-table');

const iso = (daysAgo) => {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
const demo = [
  ['DEMO-1', 'Alice Smith (on track)', '9085551234', iso(5)],
  ['DEMO-2', 'Bob Jones (late)', '7325550000', iso(25)],
  ['DEMO-3', 'Carol White (very late)', '9085559999', iso(95)],
];

async function sql(query, values = []) {
  return page.evaluate(
    ([query, values]) => window.__TAURI_INTERNALS__.invoke('plugin:sql|execute', { db: 'sqlite:railboard.db', query, values }),
    [query, values],
  );
}

await sql("DELETE FROM jobs WHERE job_number LIKE 'DEMO-%'");
for (const [num, name, phone, prod] of demo) {
  await sql(
    'INSERT INTO jobs (job_number, name, phone, address, production_date, price_cents) VALUES ($1,$2,$3,$4,$5,$6)',
    [num, name, phone, '123 Front St, Plainfield, NJ', prod, 250000],
  );
}
await page.reload();
await page.waitForSelector('tr.job-row');
// Only the table's rows scroll; the window itself never does.
const overflow = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
if (overflow > 0) throw new Error(`The whole window scrolls by ${overflow}px; only the table should.`);
// Days in shop is the last column, so the table must never scroll sideways.
const sideways = await page.evaluate(() => { const c = document.querySelector('.p-datatable-table-container'); return c.scrollWidth - c.clientWidth; });
if (sideways > 0) throw new Error(`The table scrolls sideways by ${sideways}px, pushing Days in shop off-screen.`);

// --seed: leave the demo jobs in place for manual testing and skip the screenshots.
if (process.argv.includes('--seed')) {
  await browser.close();
  console.log('Demo jobs added (DEMO-1..DEMO-3).');
  process.exit(0);
}

await page.setViewportSize({ width: 1400, height: 900 });
await page.screenshot({ path: `${OUT}/m1-open.png` });
await page.click('[data-filter="late"]');
await page.screenshot({ path: `${OUT}/m1-late-filter.png` });
await page.click('[data-filter="open"]');
await page.click('tr.job-row:has-text("DEMO-1") td.done-col');
await page.waitForSelector('.p-toast-message');
await page.screenshot({ path: `${OUT}/ux-done-toast.png` });
await page.click('.p-toast-message button:has-text("Undo")');
await page.waitForTimeout(500);
await page.click('tr.job-row');
await page.waitForSelector('app-job-panel');
await page.screenshot({ path: `${OUT}/m1-panel.png` });
await page.setViewportSize({ width: 1000, height: 800 });
await page.screenshot({ path: `${OUT}/m1-panel-narrow.png` });

// M2: Settings and the import preview. Uses Dad's real file when it is on this machine; never imports.
// The narrow panel makes the top bar inert, so start from a fresh page at 900px wide.
await page.reload();
await page.setViewportSize({ width: 900, height: 800 });
await page.waitForSelector('tr.job-row');
await page.click('.topbar button:has-text("Settings")');
await page.waitForSelector('.p-dialog');
await page.screenshot({ path: `${OUT}/m2-settings.png` });
if (existsSync('private/jobs.xlsx')) {
  await page.setInputFiles('.p-dialog input[type="file"]', 'private/jobs.xlsx');
  await page.waitForSelector('#import-preview-title');
  await page.screenshot({ path: `${OUT}/m2-import-preview.png` });
  await page.click('.p-dialog button:has-text("Cancel")');
}
await page.click('.p-dialog-close-button');

await sql("DELETE FROM jobs WHERE job_number LIKE 'DEMO-%'");
// setViewportSize outlives the CDP connection. A plain clear from a new session is a no-op,
// so take the override over (0 = native size) and then clear it to refill the real window.
const cdp = await page.context().newCDPSession(page);
await cdp.send('Emulation.setDeviceMetricsOverride', { width: 0, height: 0, deviceScaleFactor: 0, mobile: false });
await cdp.send('Emulation.clearDeviceMetricsOverride');
await page.reload();
await browser.close();
console.log(`Screenshots in ${OUT}/`);
