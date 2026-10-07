// Fills the running app with fictional jobs for a demo, spread across every list.
// Run `npm run tauri dev` with WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222 first.
// Re-running replaces only these job numbers (dates are relative to today). `--clear` just removes them.
import { chromium } from 'playwright-core';

const iso = (daysAgo) => {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

// [job #, name, phone, address, sign off (days ago), production (days ago), price $, notes, done (days ago)]
const jobs = [
  ['2401', 'Maria Lopez', '9085550142', '14 Birch Ln, Westfield, NJ', 12, 6, 3850, 'Black aluminum, 32 ft front porch.', null],
  ['2402', 'Tom Kowalski', '7325550188', '221 Oak Ave, Edison, NJ', 9, 4, 2400, '', null],
  ['2403', 'Priya Shah', '9085550117', '9 Maple Ct, Scotch Plains, NJ', 20, 14, 5200, 'Glass panels on deck. Customer wants a call before install.', null],
  ['2404', 'Frank Russo', '9085550163', '47 Elm St, Cranford, NJ', 8, 2, 1750, '', null],
  ['2405', 'Linda Chen', '7325550129', '300 River Rd, Piscataway, NJ', 16, 10, 4100, 'Town inspection booked, rail must be in by then.', null],
  ['2406', 'James Carter', '9085550174', '18 Hillside Ave, Plainfield, NJ', 11, 5, 2900, 'Inspection date set by the township.', null],
  ['2407', 'Angela Rossi', '9085550135', '62 Park Pl, Fanwood, NJ', 34, 28, 3300, 'Waiting on powder coat.', null],
  ['2408', "Kevin O'Brien", '7325550151', '5 Summit Dr, Metuchen, NJ', 44, 37, 6150, '', null],
  ['2409', 'Diane Walsh', '', '130 Central Ave, Clark, NJ', 60, 52, null, 'No phone yet, get it from the office.', null],
  ['2410', 'Robert Nguyen', '9085550196', '77 Mountain Ave, Berkeley Heights, NJ', 25, 18, 2650, 'Customer called asking for a date.', null],
  ['2411', 'Susan Patel', '7325550108', '8 Lake Dr, South Plainfield, NJ', 105, 98, 4400, 'Customer on vacation, call before scheduling.', null],
  ['2412', 'George Miller', '9085550181', '250 South Ave, Garwood, NJ', 130, 121, 1900, '', null],
  ['2413', 'Hudson Ridge Builders', '9085550100', 'Lot 14, Hudson Ridge, Warren, NJ', 50, 45, 18500, 'Builder job, 6 units.', null],
  ['2414', 'Summit Home Builders', '9735550122', '12 Division Ave, Summit, NJ', 70, 63, 12750, 'Builder, installs when framing is done.', null],
  ['2415', 'Nancy Brooks', '9085550159', '3 Willow Way, Mountainside, NJ', 40, 33, 3100, '', 12],
  ['2416', 'Paul Schneider', '7325550147', '91 Grove St, Rahway, NJ', 30, 26, 2200, '', 8],
  ['2417', 'Carmen Diaz', '9085550170', '16 Sunset Blvd, Kenilworth, NJ', 22, 19, 4750, 'Stairs plus landing.', 3],
  ['2418', 'Michael Grant', '9085550138', '400 North Ave, Dunellen, NJ', 15, 13, 1600, '', 1],
  ['2419', 'Helen Park', '7325550193', '27 Chestnut St, Colonia, NJ', 7, 3, 2850, '', null],
  ['2420', 'Anthony Lombardi', '9085550112', '55 Prospect St, Westfield, NJ', 18, 12, 3600, '', null],
];

const browser = await chromium.connectOverCDP('http://127.0.0.1:9222');
const page = browser.contexts()[0].pages()[0];
await page.waitForSelector('app-job-table');

async function sql(query, values = []) {
  return page.evaluate(
    ([query, values]) => window.__TAURI_INTERNALS__.invoke('plugin:sql|execute', { db: 'sqlite:railboard.db', query, values }),
    [query, values],
  );
}

const numbers = jobs.map((j) => j[0]);
const marks = numbers.map((_, i) => `$${i + 1}`).join(',');
// A real job could have one of these numbers one day: stop before touching a job this script did not add.
const there = await page.evaluate(
  ([query, values]) => window.__TAURI_INTERNALS__.invoke('plugin:sql|select', { db: 'sqlite:railboard.db', query, values }),
  [`SELECT job_number, name FROM jobs WHERE job_number IN (${marks})`, numbers],
);
const notOurs = there.filter((r) => !jobs.some(([num, name]) => num === r.job_number && name === r.name)).map((r) => r.job_number);
if (notOurs.length) {
  console.error(`Nothing was changed: job ${notOurs.join(', ')} is in the list and is not a demo job (or its name was changed). Delete it in the app, or change the numbers in this script.`);
  await browser.close();
  process.exit(1);
}
await sql(`DELETE FROM jobs WHERE job_number IN (${marks})`, numbers);
if (!process.argv.includes('--clear')) {
  for (const [num, name, phone, address, signOff, prod, price, notes, done] of jobs) {
    await sql(
      `INSERT INTO jobs (job_number, name, phone, address, sign_off_date, production_date, price_cents, notes, status, completed_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [num, name, phone, address, signOff === null ? null : iso(signOff), iso(prod),
        price === null ? null : price * 100, notes, done === null ? 'open' : 'done', done === null ? null : iso(done)],
    );
  }
}
await page.reload();
await page.waitForSelector('app-job-table');
console.log(process.argv.includes('--clear') ? `Removed ${jobs.length} demo jobs.` : `Seeded ${jobs.length} demo jobs.`);
await browser.close();
