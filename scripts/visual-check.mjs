// Screenshots the running Tauri app through WebView2's DevTools port.
// Run `npm run tauri dev` with WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222 first.
// `node scripts/visual-check.mjs --seed` only adds the demo jobs and leaves them.
import { existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';

const OUT = 'docs/screenshots';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.connectOverCDP('http://127.0.0.1:9222');
const page = browser.contexts()[0].pages()[0];
await page.waitForSelector('app-job-table, main.problem');
if (await page.$('main.problem')) {
  await page.screenshot({ path: `${OUT}/m2-cant-open.png` });
  console.log('The restore screen is showing; nothing else to check until the jobs are restored.');
  await browser.close();
  process.exit(0);
}
if (await page.$('.restored')) await page.screenshot({ path: `${OUT}/m2-restored-banner.png` });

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

async function addDemoJobs() {
  await sql("DELETE FROM jobs WHERE job_number LIKE 'DEMO-%'");
  for (const [num, name, phone, prod] of demo) {
    await sql(
      'INSERT INTO jobs (job_number, name, phone, address, production_date, price_cents) VALUES ($1,$2,$3,$4,$5,$6)',
      [num, name, phone, '123 Front St, Plainfield, NJ', prod, 250000],
    );
  }
  // M2: two shortcuts on DEMO-1, one to a file that is there and one, with a long path, to a file that isn't.
  const [{ id: demoId }] = await page.evaluate(() => window.__TAURI_INTERNALS__.invoke('plugin:sql|select', { db: 'sqlite:railboard.db', query: "SELECT id FROM jobs WHERE job_number = 'DEMO-1'", values: [] }));
  for (const path of [resolve('scripts/visual-check.mjs'), String.raw`C:\Users\Dad\Documents\Railing Contracts 2026\Plainfield\a-very-long-folder-name-to-check-wrapping\signed-contract-front-porch-railing.pdf`]) {
    await sql('INSERT INTO attachments (job_id, path) VALUES ($1, $2)', [demoId, path]);
  }
  await page.reload();
  await page.waitForSelector('tr.job-row');
}

// --seed: leave the demo jobs in place for manual testing and skip the checks and screenshots.
if (process.argv.includes('--seed')) {
  await addDemoJobs();
  await browser.close();
  console.log('Demo jobs added (DEMO-1..DEMO-3).');
  process.exit(0);
}

// What this run changes in the settings. Put back in the finally below, whatever happens.
const saved = await page.evaluate(() => window.__TAURI_INTERNALS__.invoke('plugin:sql|select', { db: 'sqlite:railboard.db', query: "SELECT value FROM settings WHERE key = 'textSize'", values: [] }));
const savedColumns = await page.evaluate(() => window.__TAURI_INTERNALS__.invoke('plugin:sql|select', { db: 'sqlite:railboard.db', query: "SELECT value FROM settings WHERE key = 'columns'", values: [] }));
async function restoreSettings() {
  await sql("DELETE FROM settings WHERE key IN ('columns', 'textSize')");
  if (savedColumns.length) await sql("INSERT INTO settings (key, value) VALUES ('columns', $1)", [savedColumns[0].value]);
  if (saved.length) await sql("INSERT INTO settings (key, value) VALUES ('textSize', $1)", [saved[0].value]);
}

try {
  // Inside the try: whatever fails from here on, the finally takes the demo jobs out again.
  await addDemoJobs();
  // Only the table's rows scroll; the window itself never does.
  const overflow = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  if (overflow > 0) throw new Error(`The whole window scrolls by ${overflow}px; only the table should.`);
  // Days in shop is the last column, so the table must never scroll sideways.
  const sideways = await page.evaluate(() => { const c = document.querySelector('.p-datatable-table-container'); return c.scrollWidth - c.clientWidth; });
  if (sideways > 0) throw new Error(`The table scrolls sideways by ${sideways}px, pushing Days in shop off-screen.`);
  // So nothing is under the pinned Days column and it has no shadow: the usual layout looks as it always did.
  const usualShadow = await page.evaluate(() => getComputedStyle(document.querySelector('tr.job-row td:last-child')).boxShadow);
  if (usualShadow !== 'none') throw new Error('Days in shop has a shadow in the usual layout.');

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
  await page.waitForTimeout(400); // the dialog fades in
  await page.screenshot({ path: `${OUT}/m2-settings.png` });
  if (existsSync('private/jobs.xlsx')) {
    await page.setInputFiles('.p-dialog input[type="file"]', 'private/jobs.xlsx');
    await page.waitForSelector('#import-preview-title');
    await page.screenshot({ path: `${OUT}/m2-import-preview.png` });
    await page.click('.p-dialog button:has-text("Cancel")');
  }
  await page.click('.p-dialog-close-button');

  // M4: one custom field of each type, filled in on DEMO-1. Removed again at the end.
  await sql("INSERT OR IGNORE INTO custom_fields (label, type) VALUES ('(check) colour', 'text'), ('(check) posts', 'number'), ('(check) inspection', 'date'), ('(check) gate', 'yesno')");
  const checkFields = await page.evaluate(() => window.__TAURI_INTERNALS__.invoke('plugin:sql|select', { db: 'sqlite:railboard.db', query: "SELECT id, type FROM custom_fields WHERE label LIKE '(check) %'", values: [] }));
  const checkValues = { text: 'Matte black', number: 12, date: iso(3), yesno: true };
  await sql("UPDATE jobs SET custom = $1 WHERE job_number = 'DEMO-1'", [JSON.stringify(Object.fromEntries(checkFields.map((f) => [f.id, checkValues[f.type]])))]);

  // M2: every text size, at the default window and at a 1366px laptop. Restores the saved size afterwards.
  // M4: the loop runs with the usual columns except where it sets its own.
  await sql("DELETE FROM settings WHERE key = 'columns'");
  for (const size of ['normal', 'extra-large']) {
    await sql("INSERT INTO settings (key, value) VALUES ('textSize', $1) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [size]);
    await page.reload();
    await page.waitForSelector('tr.job-row');
    for (const width of [1400, 1366, 900]) {
      await page.setViewportSize({ width, height: 800 });
      await page.screenshot({ path: `${OUT}/m2-${size}-${width}.png` });
      await page.click('tr.job-row .name-btn');
      await page.waitForSelector('app-job-panel');
      await page.screenshot({ path: `${OUT}/m2-${size}-${width}-panel.png` });
      const daysRight = await page.evaluate(() => document.querySelector('tr.job-row td:last-child')?.getBoundingClientRect().right ?? null);
      console.log(`${size} @ ${width}: Days column right edge = ${daysRight}`);
      await page.click('app-job-panel button[aria-label="Close"]');
    }
    // M2: Attachments under Notes, beside the table and as the narrow drawer.
    const suffix = size === 'normal' ? '' : '-xl';
    await page.setViewportSize({ width: 1400, height: 900 });
    await page.click('tr.job-row:has-text("DEMO-1") .name-btn');
    await page.waitForSelector('app-attachments li');
    await page.locator('app-attachments').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${OUT}/m2-attachments${suffix}.png` });
    // M4: the custom fields sit between Notes and Attachments and never push the panel sideways.
    await page.locator('app-job-panel .check').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${OUT}/panel-custom-${size}.png` });
    const fits = await page.evaluate(() => { const p = document.querySelector('app-job-panel .fields'); return p.scrollWidth <= p.clientWidth; });
    if (!fits) throw new Error(`${size}: the custom fields make the panel scroll sideways.`);
    await page.setViewportSize({ width: 900, height: 800 });
    await page.locator('app-attachments').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${OUT}/m2-attachments-narrow${suffix}.png` });
    const wide = await page.evaluate(() => { const f = document.querySelector('app-job-panel .fields'); return f.scrollWidth - f.clientWidth; });
    console.log(`${size}: attachments push the panel sideways by ${wide}px`);
    await page.click('app-job-panel button[aria-label="Close"]');
    await page.click('.topbar button:has-text("Settings")');
    await page.waitForSelector('.p-dialog');
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${OUT}/m2-settings-${size}.png` });
    // M4: Columns and fields fits the dialog, and the Reset question opens above it.
    await page.click('.p-dialog button:has-text("Change columns")');
    await page.waitForSelector('#columns-title');
    const dialogWide = await page.evaluate(() => { const c = document.querySelector('.p-dialog-content'); return c.scrollWidth - c.clientWidth; });
    if (dialogWide > 1) throw new Error(`Columns and fields scrolls sideways at ${size}`);
    await page.screenshot({ path: `${OUT}/m4-columns-${size}.png` });
    await page.click('.p-dialog button:has-text("Reset to the usual layout")');
    await page.waitForSelector('.p-confirmdialog');
    await page.waitForTimeout(400);
    const onTop = await page.evaluate(() => { const b = [...document.querySelectorAll('.p-confirmdialog button')].find((x) => x.textContent.includes('Keep my layout')); const r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); });
    if (!onTop) throw new Error(`The Reset question is behind the Settings dialog at ${size}`);
    await page.screenshot({ path: `${OUT}/m4-columns-reset-${size}.png` });
    await page.click('.p-confirmdialog button:has-text("Keep my layout")');
    await page.waitForSelector('.p-confirmdialog', { state: 'detached' });
    await page.click('.p-dialog button:has-text("Back to Settings")');
    await page.click('.p-dialog-close-button');
    await page.waitForSelector('.p-dialog', { state: 'detached' });
    // M4: many columns ticked. The table may scroll sideways now; Days in shop must stay in view.
    await page.setViewportSize({ width: 1400, height: 900 });
    const many = ['done', 'jobNumber', 'name', 'phone', 'address', 'productionDate', 'priceCents', 'signOffDate', 'notes'].map((key) => ({ key, shown: true }));
    await sql("INSERT INTO settings (key, value) VALUES ('columns', $1) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [JSON.stringify(many)]);
    await page.reload();
    await page.waitForSelector('tr.job-row');
    const pinned = await page.evaluate(async () => {
      const box = document.querySelector('.p-datatable-table-container').getBoundingClientRect();
      const days = document.querySelector('tr.job-row td.pin-right').getBoundingClientRect();
      const num = document.querySelector('tr.job-row .days-num');
      const scroller = document.querySelector('.p-datatable-table-container');
      // 'none', or what a shadow fades to: a see-through one of no size.
      const shadow = () => getComputedStyle(document.querySelector('tr.job-row td.pin-right')).boxShadow.replace('rgba(0, 0, 0, 0) 0px 0px 0px 0px', 'none');
      const hidden = scroller.scrollWidth - scroller.clientWidth;
      const shadowAtStart = shadow();
      scroller.scrollLeft = scroller.scrollWidth; // as far as it goes
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); // the shadow follows the scroll a frame later
      const shadowAtEnd = shadow();
      scroller.scrollLeft = 0;
      return { hidden, shadowAtStart, shadowAtEnd, inView: days.right <= box.right + 1 && days.left >= box.left, numPx: parseFloat(getComputedStyle(num).fontSize), bodyPx: parseFloat(getComputedStyle(document.body).fontSize) };
    });
    if (!pinned.inView) throw new Error(`Days in shop is not in view with many columns at ${size}`);
    // Columns that do not fit sit under the pinned Days column. A shadow on its left edge says so, until the table is scrolled to the end.
    console.log(`${size}: ${pinned.hidden}px of columns under Days in shop, shadow = ${pinned.shadowAtStart === 'none' ? 'none' : 'yes'}, at the end = ${pinned.shadowAtEnd === 'none' ? 'none' : 'yes'}`);
    if (pinned.hidden > 1 && pinned.shadowAtStart === 'none') throw new Error(`Columns are hidden under Days in shop at ${size} and nothing shows it`);
    if (pinned.shadowAtEnd !== 'none') throw new Error(`Days in shop still has its shadow at ${size} with nothing left under it`);
    if (pinned.numPx < pinned.bodyPx * 1.4) throw new Error(`The Days number is no longer big at ${size}`);
    await page.hover('tr.job-row');
    const hover = await page.evaluate(() => { const tds = document.querySelectorAll('tr.job-row:hover td'); return [getComputedStyle(tds[1]).backgroundColor, getComputedStyle(tds[tds.length - 1]).backgroundColor]; });
    console.log(`${size}: hovered row cell = ${hover[0]}, pinned Days cell = ${hover[1]}`);
    await page.screenshot({ path: `${OUT}/m4-many-columns-${size}.png` });
    await sql("DELETE FROM settings WHERE key = 'columns'");
  }
  await restoreSettings();
  await page.reload();

  // M2 / P3-a: every focusable control shows a 3px ring.
  async function ring(selector, label) {
    await page.keyboard.press('Shift'); // after a mouse click, focus() alone is not :focus-visible
    const [width, want] = await page.evaluate((s) => {
      const el = document.querySelector(s);
      el.focus({ focusVisible: true });
      const cs = getComputedStyle(el);
      // A display scaled to 125% draws 3px as 3 whole screen pixels and reports 2.4px, so ask it what a plain 3px outline reads as.
      const plain = document.createElement('i');
      plain.style.outline = '3px solid';
      document.body.append(plain);
      const want = getComputedStyle(plain).outlineWidth;
      plain.remove();
      return [cs.outlineStyle === 'none' ? '0px' : cs.outlineWidth, want];
    }, selector);
    console.log(`focus ring ${width === want ? 'OK  ' : 'FAIL'} ${width}  ${label}`);
  }
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.waitForSelector('tr.job-row');
  await ring('.topbar button', 'Add Job (Optimus button)');
  await page.screenshot({ path: `${OUT}/m2-focus-ring.png`, clip: { x: 1000, y: 0, width: 400, height: 80 } });
  await ring('.chip', 'filter chip');
  await ring('tr.job-row .name-btn', 'job name');
  await page.click('tr.job-row .name-btn');
  await page.waitForSelector('app-job-panel');
  await ring('#panel-title', 'panel title');
  await ring('app-job-panel button[aria-label="Close"]', 'panel Close');
  await page.click('app-job-panel button[aria-label="Close"]');
  await page.click('tr.job-row:has-text("DEMO-1") td.done-col');
  await page.waitForSelector('.p-toast-message');
  await ring('.p-toast-close-button', 'toast X');
  await page.click('.p-toast-message button:has-text("Undo")');
  await page.waitForTimeout(500);
} finally {
  await restoreSettings();
  await sql("DELETE FROM jobs WHERE job_number LIKE 'DEMO-%'");
  await sql("DELETE FROM custom_fields WHERE label LIKE '(check) %'");
  // setViewportSize outlives the CDP connection. A plain clear from a new session is a no-op,
  // so take the override over (0 = native size) and then clear it to refill the real window.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 0, height: 0, deviceScaleFactor: 0, mobile: false });
  await cdp.send('Emulation.clearDeviceMetricsOverride');
  await page.reload();
  await browser.close();
}
console.log(`Screenshots in ${OUT}/`);
