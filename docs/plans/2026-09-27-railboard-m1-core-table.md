# RailBoard Milestone 1 (Core Table) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A running Tauri desktop app. Dad can add, edit, delete and mark jobs done in one table, with filter chips, search, a big Days-in-Shop pill, and late levels, all stored in local SQLite.

**Architecture:** An Angular 22 single-screen app (standalone components, signals, zoneless) inside a Tauri 2 shell. All job rules (days in shop, levels, filtering, search) are pure TypeScript functions. A signal-based `JobsStore` composes them. `JobsRepository` is the only code that touches SQL, through the Tauri SQL plugin. `Desktop` is the only code that touches Tauri window and OS APIs. Both are injected, so every other file is testable without Tauri.

**Tech Stack:**
- Tauri 2.x with `tauri-plugin-sql` (sqlite) and `tauri-plugin-opener`
- Angular 22.x with Vitest (the CLI default)
- PrimeNG 22.x + `@primeuix/themes` (Aura) + `primeicons`
- `playwright-core` for the visual check over CDP

**Spec:** `docs/plans/2026-09-26-railboard-design.md` (§3 Data, §4 Main screen). Later milestones (import, backups, settings, report, custom fields, shipping) each get their own plan after this milestone's report.

## Global Constraints

- Node **24 LTS** (Angular 22 requires `^22.22.3 || ^24.15.0 || >=26`; the machine currently has 23.9, which is unsupported).
- Angular `22.x`, PrimeNG `22.x`, Tauri CLI/API `2.x`, `@tauri-apps/plugin-sql` `2.x` with the Rust feature `sqlite`.
- Tauri identifier `com.donovangamboa.railboard`, product name `RailBoard`, database URL `sqlite:railboard.db`.
- Dates are stored as `YYYY-MM-DD` text in **local** time and displayed as `MM/DD/YYYY`. Money is stored as integer cents and displayed as `$1,250.00`. Phone is stored as digits and displayed as `(908) 555-1234` when it has 10 digits.
- Level thresholds: Late = 21+ days (unless `no_limit`) or past `install_by`. Very late = 90+ days (any job). Due soon = `install_by` within 0–7 days. On track = otherwise. Done jobs have no level.
- Default filter is **Open**; default sort is **newest production date first**.
- Light theme only, English only. Visible text labels on every action; colour is never the only signal.
- No secrets, customer data or the boss's email in the repo (the repo will be public).
- Commands are run from the project root in Git Bash unless a step says otherwise.

## Review Focus

1. **Evening "today" bug.** Dad's laptop is always on Eastern time. After 8 pm EDT (7 pm EST), `new Date().toISOString()` is already tomorrow (UTC), which would bump every Days number and could flip levels. Expect: "today" is the laptop's local (Eastern) calendar date; no timezone library needed. Pinned in Task 2 (`todayIso` test with a 23:30 local time).
2. **Duplicate job numbers typed with different case or spaces** (`" j0042 "` vs `J0042`). Expect: saved trimmed; the DB rejects case-insensitive duplicates; the form shows "Job number J0042 is already used by another job." and nothing crashes. Pinned in Task 3 (repository maps the UNIQUE error) and Task 5 (form trims, panel shows the message).
3. **Losing unsaved edits** by clicking another row, pressing Cancel or X, or closing the window. Expect: "Discard your changes?" with Keep editing as the safe choice. Pinned in Task 5 (panel `canLeave` tests; window close guard wired in App).
4. **Odd dates.** A production date in the future, or an install-by before production. Expect: Days never negative (0), levels still sensible. Pinned in Task 2.
5. **App left open overnight.** Days and levels go stale. Expect: they refresh when the window regains focus. Pinned in Task 3 (`refreshToday` test) and wired in Task 4.

---

## Before Task 1 (Donovan, once, by hand)

1. ✅ Done 2026-09-27. **Node 24 without breaking the Angular 18 projects.** fnm has Node 24.21.0 installed, and its default stays `system` (23.9). A `.node-version` hook in `~/.bashrc` and the Windows PowerShell profile switches to 24 inside this project only. Shells must *start* inside the project folder, which VS Code terminals and Claude sessions opened there do.
2. **Create the project.** This installs Rust and the MSVC build tools if they're missing (large download), then turns on the Tauri, design, gate and Angular kits and makes the first commit:
   ```powershell
   powershell -ExecutionPolicy Bypass -File "C:/VibeCoding/_hub/scripts/new-project.ps1" -Name railboard -Type tauri -Kits angular
   ```
3. Open `C:\VibeCoding\projects\railboard` in VS Code and start a **new** Claude session there (kits only load at session start). Point it at this plan.

---

## File map (end of milestone)

```
railboard/
  .node-version                      24
  .claude/verify.json                tests + build gate
  docs/plans/                        spec + this plan (copied from playground)
  scripts/visual-check.mjs           Playwright-over-CDP screenshots
  src/styles.css                     tokens, base font, primeicons
  src/app/app.config.ts              PrimeNG provider
  src/app/app.ts|html|css|spec.ts    header, filter chips, search, layout, window-close guard
  src/app/desktop.ts                 the only Tauri window/opener wrapper
  src/app/jobs/job.ts                types
  src/app/jobs/dates.ts|spec.ts      local ISO date helpers
  src/app/jobs/levels.ts|spec.ts     days in shop + level rules
  src/app/jobs/format.ts|spec.ts     phone/price/date display
  src/app/jobs/filters.ts|spec.ts    rows, filter chips, search, counts
  src/app/jobs/testing.ts            makeJob() test helper
  src/app/jobs/job-db.ts|spec.ts     DB row mapping + duplicate error
  src/app/jobs/jobs.repository.ts|spec.ts   SQL (only place)
  src/app/jobs/jobs.store.ts|spec.ts        signals state
  src/app/job-table/job-table.ts|html|css|spec.ts
  src/app/job-panel/job-form.ts|spec.ts     form <-> draft mapping
  src/app/job-panel/job-panel.ts|html|css|spec.ts
  src-tauri/migrations/0001_create_jobs.sql
  src-tauri/src/lib.rs               plugins + migrations
  src-tauri/tauri.conf.json          identifier, window, sql preload, nsis
  src-tauri/capabilities/default.json
```

---

### Task 1: Scaffold Angular + Tauri + PrimeNG + SQLite

**Files:**
- Create: the whole Angular workspace (via `ng new`), `src-tauri/**` (via `tauri init`), `src-tauri/migrations/0001_create_jobs.sql`
- Modify: `.gitignore`, `.claude/verify.json`, `src/app/app.config.ts`, `src/styles.css`, `src/app/app.html`, `src/app/app.spec.ts`, `src-tauri/src/lib.rs`, `src-tauri/tauri.conf.json`, `src-tauri/capabilities/default.json`

**Interfaces:**
- Produces: an app window titled RailBoard. A SQLite file `railboard.db` in `%APPDATA%\com.donovangamboa.railboard\` with table `jobs` (columns below). PrimeNG is available to all components.

- [ ] **Step 1: Pin Node and check versions**

```bash
cat .node-version   # 24 (added at project creation)
node -v   # expect v24.x. If it says v23, the shell started outside the project: run `fnm use 24`, or restart the terminal in the project folder
cargo -V  # expect cargo 1.x
```

- [ ] **Step 2: Generate Angular next to the repo, then merge it in without overwriting the hub's files**

```bash
npx -y @angular/cli@22 new railboard --directory ../railboard-ng --style=css --ssr=false --routing=false --skip-git --skip-install --interactive=false
cp -rn ../railboard-ng/. .
cat ../railboard-ng/.gitignore >> .gitignore
rm -rf ../railboard-ng
npm install
```
`rm -rf` asks for approval; that's expected. `cp -n` keeps the hub's `CLAUDE.md`, `.gitignore` and `.vscode/*`. Angular's ignore rules are appended.

- [ ] **Step 3: Add PrimeNG and check that the default tests pass**

```bash
npm install primeng@22 @primeuix/themes primeicons
npx ng test --no-watch
```
Expected: the generated `app.spec.ts` passes (Vitest).

Replace `src/app/app.config.ts`:
```ts
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import Aura from '@primeuix/themes/aura';
import { providePrimeNG } from 'primeng/config';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    providePrimeNG({
      // Light only: the dark selector is a class we never add.
      theme: { preset: Aura, options: { darkModeSelector: '.rb-dark' } },
    }),
  ],
};
```
If the generated file has other providers (e.g. `provideZonelessChangeDetection()`), keep them.

Replace `src/styles.css`:
```css
@import 'primeicons/primeicons.css';

:root {
  --rb-bg: #f6f7f9;
  --rb-surface: #ffffff;
  --rb-text: #1f2937;
  --rb-muted: #6b7280;
  --rb-border: #d1d5db;
  --rb-accent: #1d4ed8;
  --rb-focus: #2563eb;
  --rb-very-late: #7f1d1d;
  --rb-late: #b91c1c;
  --rb-due-soon: #f59e0b;
  --rb-on-track: #15803d;
  --rb-done: #e5e7eb;
  font-size: 16px;
}

html,
body {
  margin: 0;
  height: 100%;
  background: var(--rb-bg);
  color: var(--rb-text);
  font-family: 'Segoe UI', system-ui, sans-serif;
}
```

Replace `src/app/app.html` with `<h1>RailBoard</h1>`. Replace `src/app/app.spec.ts`:
```ts
import { TestBed } from '@angular/core/testing';
import { App } from './app';

describe('App', () => {
  it('shows the app name', async () => {
    await TestBed.configureTestingModule({ imports: [App] }).compileComponents();
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('h1').textContent).toContain('RailBoard');
  });
});
```
If `app.ts` has a `title` signal that's now unused, delete it.

- [ ] **Step 4: Add Tauri**

```bash
npm install -D @tauri-apps/cli@^2
npm install @tauri-apps/api@^2 @tauri-apps/plugin-sql@^2
npm pkg set scripts.tauri=tauri
npx tauri init --ci -A railboard -W RailBoard -D ../dist/railboard/browser -P http://localhost:4200 --before-dev-command "npm run start" --before-build-command "npm run build"
cd src-tauri && cargo add tauri-plugin-sql --features sqlite && cd ..
```

In `src-tauri/tauri.conf.json`, set these keys and leave the rest as generated:
```json
{
  "productName": "RailBoard",
  "identifier": "com.donovangamboa.railboard",
  "app": {
    "windows": [
      { "title": "RailBoard", "width": 1400, "height": 900, "minWidth": 900, "minHeight": 600 }
    ]
  },
  "bundle": { "active": true, "targets": ["nsis"] },
  "plugins": { "sql": { "preload": ["sqlite:railboard.db"] } }
}
```

- [ ] **Step 5: First migration**

Create `src-tauri/migrations/0001_create_jobs.sql`:
```sql
CREATE TABLE jobs (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  job_number      TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  name            TEXT    NOT NULL,
  phone           TEXT    NOT NULL DEFAULT '',
  address         TEXT    NOT NULL DEFAULT '',
  sign_off_date   TEXT,
  production_date TEXT    NOT NULL,
  price_cents     INTEGER CHECK (price_cents IS NULL OR price_cents >= 0),
  notes           TEXT    NOT NULL DEFAULT '',
  status          TEXT    NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'done')),
  completed_at    TEXT,
  install_by      TEXT,
  no_limit        INTEGER NOT NULL DEFAULT 0 CHECK (no_limit IN (0, 1)),
  created_at      TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT    NOT NULL DEFAULT (datetime('now'))
);
```

In `src-tauri/src/lib.rs`, register the plugin on the existing `tauri::Builder::default()` chain (keep whatever `tauri init` generated, such as the debug-only log plugin), and add the `migrations` function:
```rust
use tauri_plugin_sql::{Migration, MigrationKind};

fn migrations() -> Vec<Migration> {
    vec![Migration {
        version: 1,
        description: "create_jobs",
        sql: include_str!("../migrations/0001_create_jobs.sql"),
        kind: MigrationKind::Up,
    }]
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations("sqlite:railboard.db", migrations())
                .build(),
        )
        // ...keep the generated .setup(...) block here if present...
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
```

Set `src-tauri/capabilities/default.json` permissions:
```json
"permissions": ["core:default", "sql:default", "sql:allow-execute"]
```

- [ ] **Step 6: Gate and run**

Write `.claude/verify.json`:
```json
{
  "command": "npx ng test --no-watch && npx ng build && cd src-tauri && cargo test",
  "whenExists": "src-tauri\\Cargo.toml",
  "maxRetries": 3
}
```
Run it:
```bash
npx ng test --no-watch && npx ng build && cd src-tauri && cargo test && cd ..
```
Expected: all green (the first `cargo test` compiles for several minutes).

```bash
npx tauri dev
```
Expected: a window titled "RailBoard" showing the heading. Close it, then:
```bash
ls "$APPDATA/com.donovangamboa.railboard/"
```
Expected: `railboard.db` exists (the migration ran through `preload`).

- [ ] **Step 7: Commit** (the spec and this plan were already copied into `docs/plans/` at project creation)

```bash
git add -A
git commit -m "chore: scaffold Angular 22 + Tauri 2 + PrimeNG + SQLite jobs table"
```

---

### Task 2: Job rules as pure functions (dates, levels, formatting, filters)

**Files:**
- Create: `src/app/jobs/job.ts`, `src/app/jobs/dates.ts`, `src/app/jobs/levels.ts`, `src/app/jobs/format.ts`, `src/app/jobs/filters.ts`, `src/app/jobs/testing.ts`
- Test: `src/app/jobs/dates.spec.ts`, `levels.spec.ts`, `format.spec.ts`, `filters.spec.ts`

**Interfaces:**
- Produces:
  - `Job`, `JobDraft`, `JobStatus`, `Level`, `JobRow`, `Filter` (types in `job.ts`)
  - `todayIso(now?: Date): string`, `toIso(d: Date): string`, `fromIso(iso: string): Date`, `daysBetween(a: string, b: string): number`
  - `daysInShop(job, today): number`, `levelOf(job: Job, today: string): Level | null`, `LEVEL_LABEL: Record<Level, string>`
  - `formatPrice(cents: number | null): string`, `formatPhone(phone: string): string`, `digitsOnly(s: string): string`, `formatDate(iso: string | null): string`
  - `toRows(jobs: Job[], today: string): JobRow[]`, `matchesFilter(row, f): boolean`, `matchesSearch(row, q): boolean`, `visibleRows(rows, f, q): JobRow[]`, `countByFilter(rows): Record<Filter, number>`, `FILTERS: Filter[]`, `FILTER_LABEL: Record<Filter, string>`
  - `makeJob(overrides?: Partial<Job>): Job` (tests only)

- [ ] **Step 1: Types and the test helper**

`src/app/jobs/job.ts`:
```ts
export type JobStatus = 'open' | 'done';

export interface Job {
  id: number;
  jobNumber: string;
  name: string;
  /** Digits only. */
  phone: string;
  address: string;
  /** YYYY-MM-DD, local date. */
  signOffDate: string | null;
  productionDate: string;
  priceCents: number | null;
  notes: string;
  status: JobStatus;
  completedAt: string | null;
  installBy: string | null;
  /** "No 3-week limit": builders and some custom jobs. */
  noLimit: boolean;
}

/** What the edit form produces; status is changed separately via the Done checkbox. */
export type JobDraft = Omit<Job, 'id' | 'status' | 'completedAt'>;

export type Level = 'very-late' | 'late' | 'due-soon' | 'on-track';

export interface JobRow extends Job {
  days: number;
  /** null for done jobs. */
  level: Level | null;
}

export type Filter = 'open' | 'late' | 'very-late' | 'due-soon' | 'done' | 'all';
```

`src/app/jobs/testing.ts`:
```ts
import { Job } from './job';

export function makeJob(overrides: Partial<Job> = {}): Job {
  return {
    id: 1,
    jobNumber: 'J0001',
    name: 'Alice Smith',
    phone: '9085551234',
    address: '1 Main St, Plainfield, NJ',
    signOffDate: '2026-09-01',
    productionDate: '2026-09-10',
    priceCents: 125000,
    notes: '',
    status: 'open',
    completedAt: null,
    installBy: null,
    noLimit: false,
    ...overrides,
  };
}
```

- [ ] **Step 2: Write failing tests for dates**

`src/app/jobs/dates.spec.ts`:
```ts
import { daysBetween, fromIso, todayIso, toIso } from './dates';

describe('dates', () => {
  it('uses the local calendar date late in the evening, not UTC', () => {
    expect(todayIso(new Date(2026, 8, 26, 23, 30))).toBe('2026-09-26');
  });

  it('round-trips ISO strings through local dates', () => {
    expect(toIso(fromIso('2026-01-05'))).toBe('2026-01-05');
  });

  it('rejects malformed dates', () => {
    expect(() => fromIso('09/26/2026')).toThrow();
  });

  it('counts whole days across a DST change and a leap day', () => {
    expect(daysBetween('2026-10-31', '2026-11-02')).toBe(2);
    expect(daysBetween('2028-02-28', '2028-03-01')).toBe(2);
    expect(daysBetween('2026-09-30', '2026-09-10')).toBe(-20);
  });
});
```

- [ ] **Step 3: Run it and watch it fail**

Run: `npx ng test --no-watch`
Expected: FAIL, because `./dates` can't be resolved.

- [ ] **Step 4: Implement dates**

`src/app/jobs/dates.ts`:
```ts
const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 86_400_000;

export function toIso(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Today's local calendar date. Never use toISOString() for this: it is UTC. */
export function todayIso(now: Date = new Date()): string {
  return toIso(now);
}

export function fromIso(iso: string): Date {
  const m = ISO.exec(iso);
  if (!m) throw new Error(`Not a YYYY-MM-DD date: ${iso}`);
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

/** Whole calendar days from a to b (b - a). */
export function daysBetween(a: string, b: string): number {
  const utc = (iso: string) => {
    const d = fromIso(iso);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  };
  return Math.round((utc(b) - utc(a)) / DAY_MS);
}
```
Run: `npx ng test --no-watch`. Expected: dates tests PASS.

- [ ] **Step 5: Write failing tests for levels**

`src/app/jobs/levels.spec.ts`:
```ts
import { daysInShop, levelOf } from './levels';
import { makeJob } from './testing';

const TODAY = '2026-09-30';

describe('daysInShop', () => {
  it('counts from production date to today', () => {
    expect(daysInShop(makeJob({ productionDate: '2026-09-10' }), TODAY)).toBe(20);
  });

  it('freezes at the completion date for done jobs', () => {
    const job = makeJob({ productionDate: '2026-09-01', status: 'done', completedAt: '2026-09-11' });
    expect(daysInShop(job, '2026-12-01')).toBe(10);
  });

  it('is never negative for a production date in the future', () => {
    expect(daysInShop(makeJob({ productionDate: '2026-10-05' }), TODAY)).toBe(0);
  });
});

describe('levelOf', () => {
  const at = (overrides: Parameters<typeof makeJob>[0]) => levelOf(makeJob(overrides), TODAY);

  it('is on track under 3 weeks', () => {
    expect(at({ productionDate: '2026-09-10' })).toBe('on-track'); // 20 days
  });

  it('is late at 21 days', () => {
    expect(at({ productionDate: '2026-09-09' })).toBe('late');
  });

  it('ignores the 3-week rule for no-limit jobs', () => {
    expect(at({ productionDate: '2026-07-03', noLimit: true })).toBe('on-track'); // 89 days
  });

  it('is very late at 90 days for every job, builders included', () => {
    expect(at({ productionDate: '2026-07-02' })).toBe('very-late');
    expect(at({ productionDate: '2026-07-02', noLimit: true })).toBe('very-late');
  });

  it('is late once install-by has passed, even when recent', () => {
    expect(at({ productionDate: '2026-09-25', installBy: '2026-09-29' })).toBe('late');
  });

  it('is due soon from install-by day back to 7 days before', () => {
    expect(at({ productionDate: '2026-09-25', installBy: '2026-09-30' })).toBe('due-soon');
    expect(at({ productionDate: '2026-09-25', installBy: '2026-10-07' })).toBe('due-soon');
    expect(at({ productionDate: '2026-09-25', installBy: '2026-10-08' })).toBe('on-track');
  });

  it('prefers late over due soon when both apply', () => {
    expect(at({ productionDate: '2026-09-01', installBy: '2026-10-03' })).toBe('late');
  });

  it('has no level once done', () => {
    expect(at({ productionDate: '2026-01-01', status: 'done', completedAt: '2026-02-01' })).toBeNull();
  });

  it('copes with install-by before the production date', () => {
    expect(at({ productionDate: '2026-09-28', installBy: '2026-09-20' })).toBe('late');
  });
});
```

- [ ] **Step 6: Run it and watch it fail**

Run: `npx ng test --no-watch`. Expected: FAIL, because `./levels` can't be resolved.

- [ ] **Step 7: Implement levels**

`src/app/jobs/levels.ts`:
```ts
import { daysBetween } from './dates';
import { Job, Level } from './job';

export const LATE_AFTER_DAYS = 21;
export const VERY_LATE_AFTER_DAYS = 90;
export const DUE_SOON_WITHIN_DAYS = 7;

export const LEVEL_LABEL: Record<Level, string> = {
  'very-late': 'Very late',
  late: 'Late',
  'due-soon': 'Due soon',
  'on-track': 'On track',
};

export function daysInShop(
  job: Pick<Job, 'status' | 'completedAt' | 'productionDate'>,
  today: string,
): number {
  const end = job.status === 'done' && job.completedAt ? job.completedAt : today;
  return Math.max(0, daysBetween(job.productionDate, end));
}

export function levelOf(job: Job, today: string): Level | null {
  if (job.status === 'done') return null;
  const days = daysInShop(job, today);
  if (days >= VERY_LATE_AFTER_DAYS) return 'very-late';
  // ISO dates compare correctly as strings.
  const pastInstallBy = job.installBy !== null && today > job.installBy;
  if ((days >= LATE_AFTER_DAYS && !job.noLimit) || pastInstallBy) return 'late';
  if (job.installBy !== null && daysBetween(today, job.installBy) <= DUE_SOON_WITHIN_DAYS) {
    return 'due-soon';
  }
  return 'on-track';
}
```
Run: `npx ng test --no-watch`. Expected: levels tests PASS.

- [ ] **Step 8: Write failing tests for formatting**

`src/app/jobs/format.spec.ts`:
```ts
import { digitsOnly, formatDate, formatPhone, formatPrice } from './format';

describe('format', () => {
  it('formats cents as US dollars', () => {
    expect(formatPrice(125000)).toBe('$1,250.00');
    expect(formatPrice(0)).toBe('$0.00');
    expect(formatPrice(null)).toBe('');
  });

  it('formats 10-digit phones and leaves others as typed', () => {
    expect(formatPhone('9085551234')).toBe('(908) 555-1234');
    expect(formatPhone('5555678')).toBe('5555678');
    expect(formatPhone('')).toBe('');
  });

  it('strips everything but digits', () => {
    expect(digitsOnly('(908) 555-1234')).toBe('9085551234');
  });

  it('shows dates US-style', () => {
    expect(formatDate('2026-09-26')).toBe('09/26/2026');
    expect(formatDate(null)).toBe('');
  });
});
```
Run: `npx ng test --no-watch`. Expected: FAIL, because `./format` is missing.

- [ ] **Step 9: Implement formatting**

`src/app/jobs/format.ts`:
```ts
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

export function formatPrice(cents: number | null): string {
  return cents === null ? '' : usd.format(cents / 100);
}

export function digitsOnly(s: string): string {
  return s.replace(/\D/g, '');
}

export function formatPhone(phone: string): string {
  const d = digitsOnly(phone);
  return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : phone;
}

export function formatDate(iso: string | null): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${m}/${d}/${y}`;
}
```
Run: `npx ng test --no-watch`. Expected: PASS.

- [ ] **Step 10: Write failing tests for filters and search**

`src/app/jobs/filters.spec.ts`:
```ts
import { countByFilter, matchesSearch, toRows, visibleRows } from './filters';
import { makeJob } from './testing';

const TODAY = '2026-09-30';
const rows = toRows(
  [
    makeJob({ id: 1, jobNumber: 'J1', name: 'Alice Smith', productionDate: '2026-09-25' }), // on track
    makeJob({ id: 2, jobNumber: 'J2', name: 'Bob Jones', productionDate: '2026-09-01', phone: '7325550000' }), // late
    makeJob({ id: 3, jobNumber: 'J3', name: 'Carol White', productionDate: '2026-06-01' }), // very late
    makeJob({ id: 4, jobNumber: 'J4', name: 'Dan Brown', productionDate: '2026-09-25', installBy: '2026-10-02' }), // due soon
    makeJob({ id: 5, jobNumber: 'J5', name: 'Eve Black', status: 'done', completedAt: '2026-09-20' }),
  ],
  TODAY,
);
const ids = (f: Parameters<typeof visibleRows>[1], q = '') => visibleRows(rows, f, q).map((r) => r.id);

describe('filters', () => {
  it('adds days and level to each row', () => {
    expect(rows[1]).toMatchObject({ days: 29, level: 'late' });
    expect(rows[4].level).toBeNull();
  });

  it('filters by chip', () => {
    expect(ids('open')).toEqual([1, 2, 3, 4]);
    expect(ids('late')).toEqual([2]);
    expect(ids('very-late')).toEqual([3]);
    expect(ids('due-soon')).toEqual([4]);
    expect(ids('done')).toEqual([5]);
    expect(ids('all')).toEqual([1, 2, 3, 4, 5]);
  });

  it('counts every chip over all jobs', () => {
    expect(countByFilter(rows)).toEqual({ open: 4, late: 1, 'very-late': 1, 'due-soon': 1, done: 1, all: 5 });
  });

  it('searches name and job number case-insensitively, within the chip', () => {
    expect(ids('all', 'carol')).toEqual([3]);
    expect(ids('all', 'j5')).toEqual([5]);
    expect(ids('open', 'eve')).toEqual([]);
  });

  it('finds phones however they are typed', () => {
    expect(matchesSearch(rows[1], '732-555')).toBe(true);
    expect(matchesSearch(rows[1], '(732) 555-0000')).toBe(true);
    expect(matchesSearch(rows[1], '7325550')).toBe(true);
  });

  it('does not match phones on one or two stray digits', () => {
    expect(matchesSearch(rows[0], '73')).toBe(false);
  });

  it('ignores surrounding spaces and empty searches', () => {
    expect(ids('all', '  bob ')).toEqual([2]);
    expect(ids('all', '   ')).toEqual([1, 2, 3, 4, 5]);
  });
});
```
Run: `npx ng test --no-watch`. Expected: FAIL, because `./filters` is missing.

- [ ] **Step 11: Implement filters**

`src/app/jobs/filters.ts`:
```ts
import { digitsOnly, formatPhone } from './format';
import { Filter, Job, JobRow } from './job';
import { daysInShop, levelOf } from './levels';

export const FILTERS: Filter[] = ['open', 'late', 'very-late', 'due-soon', 'done', 'all'];

export const FILTER_LABEL: Record<Filter, string> = {
  open: 'Open',
  late: 'Late',
  'very-late': 'Very late',
  'due-soon': 'Due soon',
  done: 'Done',
  all: 'All',
};

export function toRows(jobs: Job[], today: string): JobRow[] {
  return jobs.map((job) => ({ ...job, days: daysInShop(job, today), level: levelOf(job, today) }));
}

export function matchesFilter(row: JobRow, filter: Filter): boolean {
  switch (filter) {
    case 'open':
      return row.status === 'open';
    case 'done':
      return row.status === 'done';
    case 'all':
      return true;
    default:
      return row.level === filter;
  }
}

export function matchesSearch(row: JobRow, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const text = [row.jobNumber, row.name, row.address, row.notes, formatPhone(row.phone)].join(' ').toLowerCase();
  if (text.includes(q)) return true;
  const qDigits = digitsOnly(q);
  return qDigits.length >= 3 && row.phone.includes(qDigits);
}

export function visibleRows(rows: JobRow[], filter: Filter, query: string): JobRow[] {
  return rows.filter((r) => matchesFilter(r, filter) && matchesSearch(r, query));
}

export function countByFilter(rows: JobRow[]): Record<Filter, number> {
  return Object.fromEntries(
    FILTERS.map((f) => [f, rows.filter((r) => matchesFilter(r, f)).length]),
  ) as Record<Filter, number>;
}
```
Run: `npx ng test --no-watch`. Expected: all PASS.

- [ ] **Step 12: Commit**

```bash
git add src/app/jobs
git commit -m "feat: job rules for days in shop, levels, formatting, filters and search"
```

---

### Task 3: Repository (SQL) and store (signals)

**Files:**
- Create: `src/app/jobs/job-db.ts`, `src/app/jobs/jobs.repository.ts`, `src/app/jobs/jobs.store.ts`
- Test: `src/app/jobs/job-db.spec.ts`, `src/app/jobs/jobs.repository.spec.ts`, `src/app/jobs/jobs.store.spec.ts`

**Interfaces:**
- Consumes: `Job`, `JobDraft`, `Filter`, `JobRow` (Task 2); `todayIso`, `toRows`, `visibleRows`, `countByFilter` (Task 2); `makeJob` (tests).
- Produces:
  - `JobDbRow`, `fromDbRow(r: JobDbRow): Job`, `draftParams(d: JobDraft): unknown[]`, `DuplicateJobNumberError` (with `.jobNumber`), `isUniqueJobNumberError(e: unknown): boolean`
  - `SqlDb` interface, `DB_URL`, `DB_LOADER: InjectionToken<() => Promise<SqlDb>>`
  - `JobsRepository` with `list(): Promise<Job[]>`, `create(d: JobDraft): Promise<void>`, `update(id: number, d: JobDraft): Promise<void>`, `setDone(id: number, done: boolean, today: string): Promise<void>`, `remove(id: number): Promise<void>`
  - `JobsStore`:
    - signals: `jobs`, `filter: WritableSignal<Filter>`, `search: WritableSignal<string>`, `today`
    - computed: `rows`, `visible`, `counts`
    - methods: `load()`, `refreshToday()`, `save(draft: JobDraft, id: number | null)`, `setDone(job: Job, done: boolean)`, `remove(job: Job)`

- [ ] **Step 1: Write failing tests for row mapping**

`src/app/jobs/job-db.spec.ts`:
```ts
import { DuplicateJobNumberError, draftParams, fromDbRow, isUniqueJobNumberError } from './job-db';

describe('job-db', () => {
  it('maps a DB row to a Job', () => {
    const job = fromDbRow({
      id: 7, job_number: 'J7', name: 'Ann', phone: '9085551234', address: 'a', sign_off_date: null,
      production_date: '2026-09-01', price_cents: 500, notes: '', status: 'open', completed_at: null,
      install_by: '2026-10-01', no_limit: 1,
    });
    expect(job).toMatchObject({ id: 7, jobNumber: 'J7', installBy: '2026-10-01', noLimit: true, priceCents: 500 });
  });

  it('orders draft params to match the SQL column list', () => {
    expect(
      draftParams({
        jobNumber: 'J1', name: 'N', phone: '1', address: 'A', signOffDate: null, productionDate: '2026-09-01',
        priceCents: null, notes: '', installBy: null, noLimit: false,
      }),
    ).toEqual(['J1', 'N', '1', 'A', null, '2026-09-01', null, '', null, 0]);
  });

  it('recognises the SQLite unique error on job_number only', () => {
    expect(isUniqueJobNumberError('error returned from database: (code: 2067) UNIQUE constraint failed: jobs.job_number')).toBe(true);
    expect(isUniqueJobNumberError(new Error('database is locked'))).toBe(false);
  });

  it('has a message dad can act on', () => {
    expect(new DuplicateJobNumberError('J0042').message).toBe('Job number J0042 is already used by another job.');
  });
});
```
Run: `npx ng test --no-watch`. Expected: FAIL, because `./job-db` is missing.

- [ ] **Step 2: Implement row mapping**

`src/app/jobs/job-db.ts`:
```ts
import { Job, JobDraft, JobStatus } from './job';

export interface JobDbRow {
  id: number;
  job_number: string;
  name: string;
  phone: string;
  address: string;
  sign_off_date: string | null;
  production_date: string;
  price_cents: number | null;
  notes: string;
  status: JobStatus;
  completed_at: string | null;
  install_by: string | null;
  no_limit: number;
}

/** Column order used by INSERT/UPDATE; must match draftParams(). */
export const DRAFT_COLUMNS = [
  'job_number', 'name', 'phone', 'address', 'sign_off_date',
  'production_date', 'price_cents', 'notes', 'install_by', 'no_limit',
] as const;

export function fromDbRow(r: JobDbRow): Job {
  return {
    id: r.id,
    jobNumber: r.job_number,
    name: r.name,
    phone: r.phone,
    address: r.address,
    signOffDate: r.sign_off_date,
    productionDate: r.production_date,
    priceCents: r.price_cents,
    notes: r.notes,
    status: r.status,
    completedAt: r.completed_at,
    installBy: r.install_by,
    noLimit: r.no_limit === 1,
  };
}

export function draftParams(d: JobDraft): unknown[] {
  return [
    d.jobNumber, d.name, d.phone, d.address, d.signOffDate,
    d.productionDate, d.priceCents, d.notes, d.installBy, d.noLimit ? 1 : 0,
  ];
}

export class DuplicateJobNumberError extends Error {
  constructor(readonly jobNumber: string) {
    super(`Job number ${jobNumber} is already used by another job.`);
  }
}

export function isUniqueJobNumberError(e: unknown): boolean {
  return String(e).includes('UNIQUE constraint failed: jobs.job_number');
}
```
Run: `npx ng test --no-watch`. Expected: PASS.

- [ ] **Step 3: Write failing tests for the repository**

`src/app/jobs/jobs.repository.spec.ts`:
```ts
import { TestBed } from '@angular/core/testing';
import { DB_LOADER, JobsRepository, SqlDb } from './jobs.repository';
import { DuplicateJobNumberError } from './job-db';

const draft = {
  jobNumber: 'J0042', name: 'Ann', phone: '', address: '', signOffDate: null, productionDate: '2026-09-01',
  priceCents: null, notes: '', installBy: null, noLimit: false,
};

describe('JobsRepository', () => {
  let db: { select: ReturnType<typeof vi.fn>; execute: ReturnType<typeof vi.fn> };
  let repo: JobsRepository;

  beforeEach(() => {
    db = { select: vi.fn().mockResolvedValue([]), execute: vi.fn().mockResolvedValue({}) };
    TestBed.configureTestingModule({
      providers: [{ provide: DB_LOADER, useValue: () => Promise.resolve(db as unknown as SqlDb) }],
    });
    repo = TestBed.inject(JobsRepository);
  });

  it('inserts drafts with bound parameters', async () => {
    await repo.create(draft);
    const [sql, params] = db.execute.mock.calls[0];
    expect(sql).toMatch(/^INSERT INTO jobs \(job_number, name, .*no_limit\) VALUES \(\$1, .*\$10\)$/);
    expect(params[0]).toBe('J0042');
  });

  it('turns a duplicate job number into DuplicateJobNumberError', async () => {
    db.execute.mockRejectedValue('error returned from database: (code: 2067) UNIQUE constraint failed: jobs.job_number');
    await expect(repo.update(3, draft)).rejects.toBeInstanceOf(DuplicateJobNumberError);
  });

  it('passes other database errors through untouched', async () => {
    db.execute.mockRejectedValue(new Error('database is locked'));
    await expect(repo.create(draft)).rejects.toThrow('database is locked');
  });

  it('stamps and clears the completion date', async () => {
    await repo.setDone(5, true, '2026-09-30');
    await repo.setDone(5, false, '2026-09-30');
    expect(db.execute.mock.calls[0][1]).toEqual(['done', '2026-09-30', 5]);
    expect(db.execute.mock.calls[1][1]).toEqual(['open', null, 5]);
  });

  it('loads the database once', async () => {
    const loader = vi.fn(() => Promise.resolve(db as unknown as SqlDb));
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: DB_LOADER, useValue: loader }] });
    const fresh = TestBed.inject(JobsRepository);
    await fresh.list();
    await fresh.list();
    expect(loader).toHaveBeenCalledTimes(1);
  });
});
```
Run: `npx ng test --no-watch`. Expected: FAIL, because `./jobs.repository` is missing.

- [ ] **Step 4: Implement the repository**

`src/app/jobs/jobs.repository.ts`:
```ts
import { Injectable, InjectionToken, inject } from '@angular/core';
import Database from '@tauri-apps/plugin-sql';
import { Job, JobDraft } from './job';
import { DRAFT_COLUMNS, DuplicateJobNumberError, JobDbRow, draftParams, fromDbRow, isUniqueJobNumberError } from './job-db';

export interface SqlDb {
  select<T>(query: string, bindValues?: unknown[]): Promise<T>;
  execute(query: string, bindValues?: unknown[]): Promise<unknown>;
}

export const DB_URL = 'sqlite:railboard.db';

export const DB_LOADER = new InjectionToken<() => Promise<SqlDb>>('DB_LOADER', {
  providedIn: 'root',
  factory: () => () => Database.load(DB_URL),
});

const PLACEHOLDERS = DRAFT_COLUMNS.map((_, i) => `$${i + 1}`).join(', ');
const ASSIGNMENTS = DRAFT_COLUMNS.map((c, i) => `${c} = $${i + 1}`).join(', ');

/** The only place that runs SQL. */
@Injectable({ providedIn: 'root' })
export class JobsRepository {
  private readonly load = inject(DB_LOADER);
  private conn?: Promise<SqlDb>;

  async list(): Promise<Job[]> {
    const rows = await (await this.db()).select<JobDbRow[]>('SELECT * FROM jobs');
    return rows.map(fromDbRow);
  }

  create(d: JobDraft): Promise<void> {
    return this.write(d, `INSERT INTO jobs (${DRAFT_COLUMNS.join(', ')}) VALUES (${PLACEHOLDERS})`, draftParams(d));
  }

  update(id: number, d: JobDraft): Promise<void> {
    return this.write(
      d,
      `UPDATE jobs SET ${ASSIGNMENTS}, updated_at = datetime('now') WHERE id = $${DRAFT_COLUMNS.length + 1}`,
      [...draftParams(d), id],
    );
  }

  async setDone(id: number, done: boolean, today: string): Promise<void> {
    await (await this.db()).execute(
      `UPDATE jobs SET status = $1, completed_at = $2, updated_at = datetime('now') WHERE id = $3`,
      [done ? 'done' : 'open', done ? today : null, id],
    );
  }

  async remove(id: number): Promise<void> {
    await (await this.db()).execute('DELETE FROM jobs WHERE id = $1', [id]);
  }

  private db(): Promise<SqlDb> {
    return (this.conn ??= this.load());
  }

  private async write(d: JobDraft, sql: string, params: unknown[]): Promise<void> {
    try {
      await (await this.db()).execute(sql, params);
    } catch (e) {
      if (isUniqueJobNumberError(e)) throw new DuplicateJobNumberError(d.jobNumber);
      throw e;
    }
  }
}
```
Run: `npx ng test --no-watch`. Expected: PASS.

- [ ] **Step 5: Write failing tests for the store**

`src/app/jobs/jobs.store.spec.ts`:
```ts
import { TestBed } from '@angular/core/testing';
import { Job, JobDraft } from './job';
import { JobsRepository } from './jobs.repository';
import { JobsStore } from './jobs.store';
import { makeJob } from './testing';

class FakeRepo {
  jobs: Job[] = [];
  list = vi.fn(async () => this.jobs.map((j) => ({ ...j })));
  create = vi.fn(async (d: JobDraft) => {
    this.jobs.push({ ...d, id: this.jobs.length + 1, status: 'open', completedAt: null });
  });
  update = vi.fn(async () => {});
  setDone = vi.fn(async (id: number, done: boolean, today: string) => {
    const j = this.jobs.find((x) => x.id === id)!;
    j.status = done ? 'done' : 'open';
    j.completedAt = done ? today : null;
  });
  remove = vi.fn(async (id: number) => {
    this.jobs = this.jobs.filter((j) => j.id !== id);
  });
}

describe('JobsStore', () => {
  let repo: FakeRepo;
  let store: JobsStore;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 8, 30, 9, 0));
    repo = new FakeRepo();
    repo.jobs = [
      makeJob({ id: 1, name: 'Alice', productionDate: '2026-09-25' }),
      makeJob({ id: 2, name: 'Bob', productionDate: '2026-09-01' }),
    ];
    TestBed.configureTestingModule({ providers: [{ provide: JobsRepository, useValue: repo }] });
    store = TestBed.inject(JobsStore);
  });

  afterEach(() => vi.useRealTimers());

  it('loads jobs and shows open ones by default', async () => {
    await store.load();
    expect(store.visible().map((r) => r.id)).toEqual([1, 2]);
    expect(store.counts().late).toBe(1);
  });

  it('narrows by filter and search together', async () => {
    await store.load();
    store.filter.set('late');
    expect(store.visible().map((r) => r.name)).toEqual(['Bob']);
    store.search.set('alice');
    expect(store.visible()).toEqual([]);
  });

  it('marks done with today and reloads', async () => {
    await store.load();
    await store.setDone(store.jobs()[0], true);
    expect(repo.setDone).toHaveBeenCalledWith(1, true, '2026-09-30');
    expect(store.counts().done).toBe(1);
  });

  it('routes save to create or update', async () => {
    const draft = { ...makeJob(), id: undefined } as unknown as JobDraft;
    await store.save(draft, null);
    await store.save(draft, 2);
    expect(repo.create).toHaveBeenCalledTimes(1);
    expect(repo.update).toHaveBeenCalledWith(2, draft);
  });

  it('re-computes levels when the day changes', async () => {
    await store.load();
    expect(store.rows()[0].level).toBe('on-track'); // 5 days
    vi.setSystemTime(new Date(2026, 9, 16, 8, 0)); // 21 days after 09-25
    store.refreshToday();
    expect(store.rows()[0].level).toBe('late');
  });
});
```
Run: `npx ng test --no-watch`. Expected: FAIL, because `./jobs.store` is missing.

- [ ] **Step 6: Implement the store**

`src/app/jobs/jobs.store.ts`:
```ts
import { Injectable, computed, inject, signal } from '@angular/core';
import { todayIso } from './dates';
import { countByFilter, toRows, visibleRows } from './filters';
import { Filter, Job, JobDraft } from './job';
import { JobsRepository } from './jobs.repository';

@Injectable({ providedIn: 'root' })
export class JobsStore {
  private readonly repo = inject(JobsRepository);

  readonly jobs = signal<Job[]>([]);
  readonly filter = signal<Filter>('open');
  readonly search = signal('');
  readonly today = signal(todayIso());

  readonly rows = computed(() => toRows(this.jobs(), this.today()));
  readonly visible = computed(() => visibleRows(this.rows(), this.filter(), this.search()));
  readonly counts = computed(() => countByFilter(this.rows()));

  async load(): Promise<void> {
    this.jobs.set(await this.repo.list());
  }

  /** Call when the window regains focus so an app left open overnight stays correct. */
  refreshToday(): void {
    this.today.set(todayIso());
  }

  async save(draft: JobDraft, id: number | null): Promise<void> {
    if (id === null) await this.repo.create(draft);
    else await this.repo.update(id, draft);
    await this.load();
  }

  async setDone(job: Job, done: boolean): Promise<void> {
    await this.repo.setDone(job.id, done, this.today());
    await this.load();
  }

  async remove(job: Job): Promise<void> {
    await this.repo.remove(job.id);
    await this.load();
  }
}
```
Run: `npx ng test --no-watch`. Expected: all PASS.

- [ ] **Step 7: Commit**

```bash
git add src/app/jobs
git commit -m "feat: jobs repository over Tauri SQL and signal store"
```

---

### Task 4: Main screen: header, filter chips, search, table with Days pill and Done checkbox

**Files:**
- Create: `src/app/desktop.ts`, `src/app/job-table/job-table.ts`, `job-table.html`, `job-table.css`, `job-table.spec.ts`
- Modify: `src/app/app.ts`, `src/app/app.html`, `src/app/app.css`, `src/app/app.spec.ts`, `src-tauri/capabilities/default.json`, `src-tauri/src/lib.rs`
- Test: `src/app/app.spec.ts`, `src/app/job-table/job-table.spec.ts`

**Interfaces:**
- Consumes: `JobsStore` (Task 3); `JobRow`, `Job` (Task 2); `LEVEL_LABEL`, `FILTERS`, `FILTER_LABEL`, `formatPhone`, `formatPrice`, `formatDate` (Task 2).
- Produces:
  - `Desktop` service: `onCloseRequested(canClose: () => Promise<boolean>): Promise<void>`, `openUrl(url: string): Promise<void>`
  - `JobTable` (`app-job-table`): inputs `rows: JobRow[]` (required) and `selectedId: number | null`; outputs `rowOpen: Job` and `doneChange: { job: Job; done: boolean }`
  - `App`: `editing: signal<{ job: Job | null } | null>` (null = panel closed). Task 5 adds the panel into this slot.

- [ ] **Step 1: The Desktop wrapper and its plugin**

```bash
npm install @tauri-apps/plugin-opener@^2
cd src-tauri && cargo add tauri-plugin-opener && cd ..
```
In `src-tauri/src/lib.rs`, add `.plugin(tauri_plugin_opener::init())` to the builder chain. In `src-tauri/capabilities/default.json`:
```json
"permissions": ["core:default", "core:window:allow-destroy", "sql:default", "sql:allow-execute", "opener:default"]
```
(`core:window:allow-destroy` lets the window close after our close-guard handler runs.)

`src/app/desktop.ts`:
```ts
import { Injectable } from '@angular/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { openUrl } from '@tauri-apps/plugin-opener';

/** The only place that talks to Tauri window/OS APIs, so components stay testable without Tauri. */
@Injectable({ providedIn: 'root' })
export class Desktop {
  async onCloseRequested(canClose: () => Promise<boolean>): Promise<void> {
    await getCurrentWindow().onCloseRequested(async (event) => {
      if (!(await canClose())) event.preventDefault();
    });
  }

  openUrl(url: string): Promise<void> {
    return openUrl(url);
  }
}
```

- [ ] **Step 2: Write failing tests for the table**

`src/app/job-table/job-table.spec.ts`:
```ts
import { TestBed } from '@angular/core/testing';
import { toRows } from '../jobs/filters';
import { makeJob } from '../jobs/testing';
import { JobTable } from './job-table';

describe('JobTable', () => {
  async function render() {
    const fixture = TestBed.createComponent(JobTable);
    fixture.componentRef.setInput(
      'rows',
      toRows([makeJob({ id: 2, jobNumber: 'J2', productionDate: '2026-09-01' })], '2026-09-30'),
    );
    await fixture.whenStable();
    return fixture;
  }

  it('shows days as a big number with its level label', async () => {
    const el: HTMLElement = (await render()).nativeElement;
    const pill = el.querySelector('.days-pill')!;
    expect(pill.getAttribute('data-level')).toBe('late');
    expect(pill.querySelector('.days-num')!.textContent!.trim()).toBe('29');
    expect(pill.textContent).toContain('Late');
  });

  it('shows phone and price formatted', async () => {
    const text = (await render()).nativeElement.textContent;
    expect(text).toContain('(908) 555-1234');
    expect(text).toContain('$1,250.00');
  });

  it('asks to mark done without opening the row', async () => {
    const fixture = await render();
    const done = vi.fn();
    const open = vi.fn();
    fixture.componentInstance.doneChange.subscribe(done);
    fixture.componentInstance.rowOpen.subscribe(open);
    fixture.nativeElement.querySelector('input.done-box').click();
    expect(done).toHaveBeenCalledWith(expect.objectContaining({ done: true }));
    expect(open).not.toHaveBeenCalled();
  });

  it('opens a row on click and on Enter', async () => {
    const fixture = await render();
    const open = vi.fn();
    fixture.componentInstance.rowOpen.subscribe(open);
    const row: HTMLElement = fixture.nativeElement.querySelector('tr.job-row');
    row.click();
    row.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(open).toHaveBeenCalledTimes(2);
  });
});
```
Run: `npx ng test --no-watch`. Expected: FAIL, because `./job-table` is missing.

- [ ] **Step 3: Implement the table**

`src/app/job-table/job-table.ts`:
```ts
import { Component, input, output } from '@angular/core';
import { TableModule } from 'primeng/table';
import { formatDate, formatPhone, formatPrice } from '../jobs/format';
import { Job, JobRow } from '../jobs/job';
import { LEVEL_LABEL } from '../jobs/levels';

@Component({
  selector: 'app-job-table',
  imports: [TableModule],
  templateUrl: './job-table.html',
  styleUrl: './job-table.css',
})
export class JobTable {
  readonly rows = input.required<JobRow[]>();
  readonly selectedId = input<number | null>(null);
  readonly rowOpen = output<Job>();
  readonly doneChange = output<{ job: Job; done: boolean }>();

  protected readonly levelLabel = LEVEL_LABEL;
  protected readonly formatDate = formatDate;
  protected readonly formatPhone = formatPhone;
  protected readonly formatPrice = formatPrice;

  /** The checkbox only reflects saved state; it flips when the store reloads. */
  protected toggleDone(event: Event, job: JobRow): void {
    event.preventDefault();
    event.stopPropagation();
    this.doneChange.emit({ job, done: job.status !== 'done' });
  }
}
```

`src/app/job-table/job-table.html`:
```html
<p-table
  [value]="rows()"
  dataKey="id"
  sortField="productionDate"
  [sortOrder]="-1"
  [scrollable]="true"
  scrollHeight="flex"
  [rowHover]="true"
>
  <ng-template #header>
    <tr>
      <th scope="col" class="done-col">Done</th>
      <th scope="col" pSortableColumn="jobNumber">Job # <p-sortIcon field="jobNumber" /></th>
      <th scope="col" pSortableColumn="name">Name <p-sortIcon field="name" /></th>
      <th scope="col">Phone</th>
      <th scope="col" pSortableColumn="address">Address <p-sortIcon field="address" /></th>
      <th scope="col" pSortableColumn="productionDate">Production <p-sortIcon field="productionDate" /></th>
      <th scope="col" pSortableColumn="installBy">Install by <p-sortIcon field="installBy" /></th>
      <th scope="col" pSortableColumn="priceCents" class="num">Price <p-sortIcon field="priceCents" /></th>
      <th scope="col" pSortableColumn="days">Days in shop <p-sortIcon field="days" /></th>
    </tr>
  </ng-template>
  <ng-template #body let-row>
    <tr
      class="job-row"
      tabindex="0"
      [class.selected]="row.id === selectedId()"
      [class.done]="row.status === 'done'"
      (click)="rowOpen.emit(row)"
      (keydown.enter)="rowOpen.emit(row)"
    >
      <td class="done-col">
        <input
          type="checkbox"
          class="done-box"
          [checked]="row.status === 'done'"
          [attr.aria-label]="'Mark job ' + row.jobNumber + ' done'"
          (click)="toggleDone($event, row)"
        />
      </td>
      <td class="strong">{{ row.jobNumber }}</td>
      <td class="strong">{{ row.name }}</td>
      <td>{{ formatPhone(row.phone) }}</td>
      <td>{{ row.address }}</td>
      <td>{{ formatDate(row.productionDate) }}</td>
      <td>{{ formatDate(row.installBy) }}</td>
      <td class="num">{{ formatPrice(row.priceCents) }}</td>
      <td>
        <span class="days-pill" [attr.data-level]="row.level ?? 'done'">
          <strong class="days-num">{{ row.days }}</strong>
          <span class="days-label">{{ row.level ? levelLabel[row.level] : 'Done' }}</span>
        </span>
      </td>
    </tr>
  </ng-template>
  <ng-template #emptymessage>
    <tr>
      <td colspan="9" class="empty">No jobs here. Try another filter or clear the search.</td>
    </tr>
  </ng-template>
</p-table>
```

`src/app/job-table/job-table.css`:
```css
:host {
  display: flex;
  flex-direction: column;
  min-height: 0;
  padding: 0 1.25rem 1rem;
}
.job-row { cursor: pointer; }
.job-row:focus-visible { outline: 3px solid var(--rb-focus); outline-offset: -3px; }
.job-row.selected td { background: #eff6ff; }
.job-row.done td { color: var(--rb-muted); }
.strong { font-weight: 600; }
.num { text-align: right; font-variant-numeric: tabular-nums; }
.done-col { width: 4rem; text-align: center; }
.done-box { width: 1.25rem; height: 1.25rem; cursor: pointer; }
.days-pill {
  display: inline-flex;
  align-items: baseline;
  gap: 0.5rem;
  padding: 0.25rem 0.75rem;
  border-radius: 999px;
  color: #fff;
  white-space: nowrap;
}
.days-num { font-size: 1.5rem; line-height: 1.1; font-variant-numeric: tabular-nums; }
.days-label { font-size: 0.85rem; font-weight: 600; }
.days-pill[data-level='very-late'] { background: var(--rb-very-late); }
.days-pill[data-level='late'] { background: var(--rb-late); }
.days-pill[data-level='due-soon'] { background: var(--rb-due-soon); color: var(--rb-text); }
.days-pill[data-level='on-track'] { background: var(--rb-on-track); }
.days-pill[data-level='done'] { background: var(--rb-done); color: #374151; }
.empty { text-align: center; padding: 2rem; color: var(--rb-muted); }
```
Run: `npx ng test --no-watch`. Expected: JobTable tests PASS.

- [ ] **Step 4: Write failing tests for the App shell**

Replace `src/app/app.spec.ts`:
```ts
import { TestBed } from '@angular/core/testing';
import { App } from './app';
import { Desktop } from './desktop';
import { JobsRepository } from './jobs/jobs.repository';
import { makeJob } from './jobs/testing';

describe('App', () => {
  async function render() {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 8, 30, 9, 0));
    const repo = {
      list: vi.fn(async () => [
        makeJob({ id: 1, jobNumber: 'J1', name: 'Alice', productionDate: '2026-09-25' }),
        makeJob({ id: 2, jobNumber: 'J2', name: 'Bob', productionDate: '2026-09-01' }),
      ]),
      setDone: vi.fn(async () => {}),
    };
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        { provide: JobsRepository, useValue: repo },
        { provide: Desktop, useValue: { onCloseRequested: vi.fn(async () => {}), openUrl: vi.fn() } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement, repo };
  }

  afterEach(() => vi.useRealTimers());

  it('shows filter chips with counts', async () => {
    const { el } = await render();
    expect(el.querySelector('[data-filter="open"]')!.textContent).toContain('2');
    expect(el.querySelector('[data-filter="late"]')!.textContent).toContain('1');
  });

  it('filters the table when a chip is clicked', async () => {
    const { fixture, el } = await render();
    (el.querySelector('[data-filter="late"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    const names = [...el.querySelectorAll('tr.job-row')].map((r) => r.textContent);
    expect(names.length).toBe(1);
    expect(names[0]).toContain('Bob');
  });

  it('focuses search on Ctrl+F', async () => {
    const { el } = await render();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', ctrlKey: true }));
    expect(document.activeElement).toBe(el.querySelector('input[type="search"]'));
  });

  it('saves Done from the table', async () => {
    const { fixture, el, repo } = await render();
    (el.querySelector('input.done-box') as HTMLInputElement).click();
    await fixture.whenStable();
    expect(repo.setDone).toHaveBeenCalled();
  });
});
```
Run: `npx ng test --no-watch`. Expected: FAIL (no chips yet).

- [ ] **Step 5: Implement the App shell**

`src/app/app.ts`:
```ts
import { Component, ElementRef, OnInit, inject, signal, viewChild } from '@angular/core';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { InputTextModule } from 'primeng/inputtext';
import { ToastModule } from 'primeng/toast';
import { Desktop } from './desktop';
import { JobTable } from './job-table/job-table';
import { FILTER_LABEL, FILTERS } from './jobs/filters';
import { Job } from './jobs/job';
import { JobsStore } from './jobs/jobs.store';

@Component({
  selector: 'app-root',
  imports: [ButtonModule, ConfirmDialogModule, IconFieldModule, InputIconModule, InputTextModule, ToastModule, JobTable],
  providers: [ConfirmationService, MessageService],
  templateUrl: './app.html',
  styleUrl: './app.css',
  host: {
    '(document:keydown.control.f)': 'focusSearch($event)',
    '(window:focus)': 'store.refreshToday()',
  },
})
export class App implements OnInit {
  protected readonly store = inject(JobsStore);
  private readonly messages = inject(MessageService);
  private readonly desktop = inject(Desktop);

  protected readonly filters = FILTERS;
  protected readonly filterLabel = FILTER_LABEL;
  /** null = panel closed; { job: null } = adding a new job. */
  protected readonly editing = signal<{ job: Job | null } | null>(null);
  private readonly searchBox = viewChild.required<ElementRef<HTMLInputElement>>('searchBox');

  async ngOnInit(): Promise<void> {
    await this.run('Could not start the close guard', () => this.desktop.onCloseRequested(() => this.canLeavePanel()));
    await this.run('Could not load jobs', () => this.store.load());
  }

  protected focusSearch(event: Event): void {
    event.preventDefault();
    this.searchBox().nativeElement.focus();
  }

  protected async open(job: Job | null): Promise<void> {
    if (job && this.editing()?.job?.id === job.id) return;
    if (await this.canLeavePanel()) this.editing.set({ job });
  }

  protected close(): void {
    this.editing.set(null);
  }

  protected setDone(job: Job, done: boolean): Promise<void> {
    return this.run('Could not update the job', () => this.store.setDone(job, done));
  }

  /** Task 5 replaces this with the panel's unsaved-changes check. */
  protected canLeavePanel(): Promise<boolean> {
    return Promise.resolve(true);
  }

  protected async run(summary: string, action: () => Promise<void>): Promise<void> {
    try {
      await action();
    } catch (e) {
      this.messages.add({ severity: 'error', summary, detail: String(e), sticky: true });
    }
  }
}
```

`src/app/app.html`:
```html
<p-toast position="bottom-right" />
<p-confirmdialog />

<header class="topbar">
  <h1 class="brand">RailBoard</h1>
  <p-button label="Add Job" icon="pi pi-plus" (onClick)="open(null)" />
</header>

<nav class="toolbar" aria-label="Job filters and search">
  <div class="chips" role="group" aria-label="Show">
    @for (f of filters; track f) {
      <button
        type="button"
        class="chip"
        [attr.data-filter]="f"
        [class.active]="store.filter() === f"
        [attr.aria-pressed]="store.filter() === f"
        (click)="store.filter.set(f)"
      >
        {{ filterLabel[f] }} <span class="count">{{ store.counts()[f] }}</span>
      </button>
    }
  </div>
  <p-iconfield class="search">
    <p-inputicon styleClass="pi pi-search" />
    <input
      #searchBox
      pInputText
      type="search"
      placeholder="Search name, job #, phone, address…"
      aria-label="Search jobs"
      [value]="store.search()"
      (input)="store.search.set($any($event.target).value)"
    />
  </p-iconfield>
</nav>

<main class="workspace" [class.panel-open]="editing()">
  <app-job-table
    [rows]="store.visible()"
    [selectedId]="editing()?.job?.id ?? null"
    (rowOpen)="open($event)"
    (doneChange)="setDone($event.job, $event.done)"
  />
</main>
```

`src/app/app.css`:
```css
:host {
  display: grid;
  grid-template-rows: auto auto 1fr;
  height: 100vh;
}
.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.75rem 1.25rem;
  background: var(--rb-surface);
  border-bottom: 1px solid var(--rb-border);
}
.brand { margin: 0; font-size: 1.5rem; }
.toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  align-items: center;
  justify-content: space-between;
  padding: 0.75rem 1.25rem;
}
.chips { display: flex; flex-wrap: wrap; gap: 0.5rem; }
.chip {
  font: inherit;
  font-weight: 600;
  min-height: 2.5rem;
  padding: 0.4rem 0.9rem;
  border-radius: 999px;
  border: 1px solid var(--rb-border);
  background: var(--rb-surface);
  color: var(--rb-text);
  cursor: pointer;
}
.chip.active { background: var(--rb-accent); border-color: var(--rb-accent); color: #fff; }
.chip:focus-visible { outline: 3px solid var(--rb-focus); outline-offset: 2px; }
.count { margin-left: 0.35rem; font-variant-numeric: tabular-nums; }
.search { flex: 0 1 28rem; }
.search input { width: 100%; }
.workspace { display: grid; grid-template-columns: 1fr; min-height: 0; }
.workspace.panel-open { grid-template-columns: 1fr 26rem; }
```
Run: `npx ng test --no-watch`. Expected: all PASS. (If PrimeNG's `p-table` doesn't render body rows in jsdom, check that `rows` reaches the table before adding waits. Don't delete the test.)

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat: main screen with filter chips, search, job table and done checkbox"
```

---

### Task 5: Side panel (add/edit/delete, unsaved-changes guard) and the visual check

**Files:**
- Create: `src/app/job-panel/job-form.ts`, `job-panel.ts`, `job-panel.html`, `job-panel.css`, `scripts/visual-check.mjs`
- Modify: `src/app/app.ts`, `src/app/app.html`, `src/app/app.css`
- Test: `src/app/job-panel/job-form.spec.ts`, `src/app/job-panel/job-panel.spec.ts`

**Interfaces:**
- Consumes: `JobsStore.save/remove` (Task 3), `DuplicateJobNumberError` (Task 3), `Desktop.openUrl` (Task 4), `toIso`/`fromIso` (Task 2), `formatPhone`/`digitsOnly` (Task 2), `App.editing`/`open`/`close`/`run` (Task 4).
- Produces:
  - `JobFormValue`, `toFormValue(job: Job): JobFormValue`, `emptyFormValue(): JobFormValue`, `toDraft(v: JobFormValue): JobDraft`, `notBlank: ValidatorFn`
  - `JobPanel` (`app-job-panel`): input `job: Job | null`; outputs `saved: string` (job number), `deleted: string`, `closed: void`; public `canLeave(): Promise<boolean>`

- [ ] **Step 1: Write failing tests for form mapping**

`src/app/job-panel/job-form.spec.ts`:
```ts
import { FormControl } from '@angular/forms';
import { makeJob } from '../jobs/testing';
import { emptyFormValue, notBlank, toDraft, toFormValue } from './job-form';

describe('job-form', () => {
  it('round-trips a job through the form', () => {
    const job = makeJob({ installBy: '2026-10-01', noLimit: true });
    const { id, status, completedAt, ...draft } = job;
    expect(toDraft(toFormValue(job))).toEqual(draft);
  });

  it('shows phone formatted and price in dollars', () => {
    const v = toFormValue(makeJob({ phone: '9085551234', priceCents: 125050 }));
    expect(v.phone).toBe('(908) 555-1234');
    expect(v.price).toBe(1250.5);
  });

  it('trims text, keeps phone digits, and converts dollars to cents', () => {
    const d = toDraft({
      ...emptyFormValue(),
      jobNumber: '  j0042 ',
      name: ' Ann ',
      phone: '(908) 555-1234',
      productionDate: new Date(2026, 8, 1),
      price: 19.99,
    });
    expect(d).toMatchObject({ jobNumber: 'j0042', name: 'Ann', phone: '9085551234', productionDate: '2026-09-01', priceCents: 1999 });
    expect(d.signOffDate).toBeNull();
    expect(d.installBy).toBeNull();
  });

  it('refuses a draft with no production date', () => {
    expect(() => toDraft({ ...emptyFormValue(), jobNumber: 'J', name: 'N' })).toThrow();
  });

  it('treats whitespace-only as blank', () => {
    expect(notBlank(new FormControl('   '))).toEqual({ required: true });
    expect(notBlank(new FormControl('J1'))).toBeNull();
  });
});
```
Run: `npx ng test --no-watch`. Expected: FAIL, because `./job-form` is missing.

- [ ] **Step 2: Implement form mapping**

`src/app/job-panel/job-form.ts`:
```ts
import { ValidatorFn } from '@angular/forms';
import { fromIso, toIso } from '../jobs/dates';
import { digitsOnly, formatPhone } from '../jobs/format';
import { Job, JobDraft } from '../jobs/job';

export interface JobFormValue {
  jobNumber: string;
  name: string;
  phone: string;
  address: string;
  signOffDate: Date | null;
  productionDate: Date | null;
  installBy: Date | null;
  price: number | null;
  notes: string;
  noLimit: boolean;
}

export const notBlank: ValidatorFn = (c) => (String(c.value ?? '').trim() ? null : { required: true });

const toDate = (iso: string | null) => (iso ? fromIso(iso) : null);
const toIsoOrNull = (d: Date | null) => (d ? toIso(d) : null);

export function emptyFormValue(): JobFormValue {
  return {
    jobNumber: '', name: '', phone: '', address: '', signOffDate: null, productionDate: null,
    installBy: null, price: null, notes: '', noLimit: false,
  };
}

export function toFormValue(job: Job): JobFormValue {
  return {
    jobNumber: job.jobNumber,
    name: job.name,
    phone: formatPhone(job.phone),
    address: job.address,
    signOffDate: toDate(job.signOffDate),
    productionDate: toDate(job.productionDate),
    installBy: toDate(job.installBy),
    price: job.priceCents === null ? null : job.priceCents / 100,
    notes: job.notes,
    noLimit: job.noLimit,
  };
}

export function toDraft(v: JobFormValue): JobDraft {
  if (!v.productionDate) throw new Error('Production date is required');
  return {
    jobNumber: v.jobNumber.trim(),
    name: v.name.trim(),
    phone: digitsOnly(v.phone),
    address: v.address.trim(),
    signOffDate: toIsoOrNull(v.signOffDate),
    productionDate: toIso(v.productionDate),
    installBy: toIsoOrNull(v.installBy),
    priceCents: v.price === null ? null : Math.round(v.price * 100),
    notes: v.notes.trim(),
    noLimit: v.noLimit,
  };
}
```
Run: `npx ng test --no-watch`. Expected: PASS.

- [ ] **Step 3: Write failing tests for the panel**

`src/app/job-panel/job-panel.spec.ts`:
```ts
import { TestBed } from '@angular/core/testing';
import { ConfirmationService, MessageService } from 'primeng/api';
import { Desktop } from '../desktop';
import { DuplicateJobNumberError } from '../jobs/job-db';
import { JobsStore } from '../jobs/jobs.store';
import { makeJob } from '../jobs/testing';
import { JobPanel } from './job-panel';

describe('JobPanel', () => {
  let store: { save: ReturnType<typeof vi.fn>; remove: ReturnType<typeof vi.fn> };
  let confirmation: ConfirmationService;

  async function render(job = makeJob()) {
    store = { save: vi.fn(async () => {}), remove: vi.fn(async () => {}) };
    await TestBed.configureTestingModule({
      imports: [JobPanel],
      providers: [
        ConfirmationService,
        MessageService,
        { provide: JobsStore, useValue: store },
        { provide: Desktop, useValue: { openUrl: vi.fn() } },
      ],
    }).compileComponents();
    confirmation = TestBed.inject(ConfirmationService);
    const fixture = TestBed.createComponent(JobPanel);
    fixture.componentRef.setInput('job', job);
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  function type(el: HTMLElement, id: string, value: string) {
    const input = el.querySelector(`#${id}`) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  it('lets you leave without asking when nothing changed', async () => {
    const { fixture } = await render();
    const spy = vi.spyOn(confirmation, 'confirm');
    await expect(fixture.componentInstance.canLeave()).resolves.toBe(true);
    expect(spy).not.toHaveBeenCalled();
  });

  it('asks before throwing away edits, and Keep editing keeps them', async () => {
    const { fixture, el } = await render();
    type(el, 'name', 'Changed');
    vi.spyOn(confirmation, 'confirm').mockImplementation((c) => {
      c.reject?.();
      return confirmation;
    });
    await expect(fixture.componentInstance.canLeave()).resolves.toBe(false);
  });

  it('shows the duplicate job number message next to the field', async () => {
    const { fixture, el } = await render();
    store.save.mockRejectedValue(new DuplicateJobNumberError('J0001'));
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(el.querySelector('#jobNumber-error')!.textContent).toContain('Job number J0001 is already used by another job.');
  });

  it('does not save when required fields are blank', async () => {
    const { fixture, el } = await render(makeJob({ name: '' }));
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(store.save).not.toHaveBeenCalled();
    expect(el.querySelector('#name-error')).not.toBeNull();
  });

  it('saves the trimmed draft for an existing job', async () => {
    const { fixture, el } = await render();
    type(el, 'jobNumber', '  J0009 ');
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(store.save).toHaveBeenCalledWith(expect.objectContaining({ jobNumber: 'J0009' }), 1);
  });

  it('names the job and customer in the delete confirmation', async () => {
    const { el } = await render(makeJob({ jobNumber: 'J0042', name: 'Alice Smith' }));
    const spy = vi.spyOn(confirmation, 'confirm');
    (el.querySelector('.delete button') as HTMLButtonElement).click();
    expect(spy.mock.calls[0][0].message).toContain('J0042 – Alice Smith');
  });
});
```
Run: `npx ng test --no-watch`. Expected: FAIL, because `./job-panel` is missing.

- [ ] **Step 4: Implement the panel**

`src/app/job-panel/job-panel.ts`:
```ts
import { Component, effect, inject, input, output, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DatePickerModule } from 'primeng/datepicker';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { TextareaModule } from 'primeng/textarea';
import { Desktop } from '../desktop';
import { Job } from '../jobs/job';
import { DuplicateJobNumberError } from '../jobs/job-db';
import { JobsStore } from '../jobs/jobs.store';
import { emptyFormValue, notBlank, toDraft, toFormValue } from './job-form';

@Component({
  selector: 'app-job-panel',
  imports: [ReactiveFormsModule, ButtonModule, CheckboxModule, DatePickerModule, InputNumberModule, InputTextModule, TextareaModule],
  templateUrl: './job-panel.html',
  styleUrl: './job-panel.css',
})
export class JobPanel {
  private readonly store = inject(JobsStore);
  private readonly confirmation = inject(ConfirmationService);
  private readonly messages = inject(MessageService);
  private readonly desktop = inject(Desktop);

  readonly job = input<Job | null>(null);
  readonly saved = output<string>();
  readonly deleted = output<string>();
  readonly closed = output<void>();

  protected readonly saving = signal(false);
  protected readonly form = new FormGroup({
    jobNumber: new FormControl('', { nonNullable: true, validators: notBlank }),
    name: new FormControl('', { nonNullable: true, validators: notBlank }),
    phone: new FormControl('', { nonNullable: true }),
    address: new FormControl('', { nonNullable: true }),
    signOffDate: new FormControl<Date | null>(null),
    productionDate: new FormControl<Date | null>(null, Validators.required),
    installBy: new FormControl<Date | null>(null),
    price: new FormControl<number | null>(null, Validators.min(0)),
    notes: new FormControl('', { nonNullable: true }),
    noLimit: new FormControl(false, { nonNullable: true }),
  });

  constructor() {
    effect(() => {
      const job = this.job();
      this.form.reset(job ? toFormValue(job) : emptyFormValue());
    });
  }

  /** Resolves true when it's safe to close or switch jobs. */
  canLeave(): Promise<boolean> {
    if (!this.form.dirty) return Promise.resolve(true);
    return new Promise((resolve) =>
      this.confirmation.confirm({
        header: 'Unsaved changes',
        message: 'You changed this job but did not save. Discard your changes?',
        icon: 'pi pi-exclamation-triangle',
        acceptButtonProps: { label: 'Discard changes', severity: 'danger' },
        rejectButtonProps: { label: 'Keep editing', severity: 'secondary', outlined: true },
        accept: () => resolve(true),
        reject: () => resolve(false),
      }),
    );
  }

  protected invalid(name: 'jobNumber' | 'name' | 'productionDate'): boolean {
    const c = this.form.controls[name];
    return c.invalid && (c.touched || c.dirty);
  }

  protected async save(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid) return; // the submit event itself re-renders the error messages
    this.saving.set(true); // signal writes re-render after the await (zoneless)
    try {
      const draft = toDraft(this.form.getRawValue());
      await this.store.save(draft, this.job()?.id ?? null);
      this.form.markAsPristine();
      this.saved.emit(draft.jobNumber);
    } catch (e) {
      if (e instanceof DuplicateJobNumberError) this.form.controls.jobNumber.setErrors({ duplicate: e.message });
      else this.messages.add({ severity: 'error', summary: 'Could not save the job', detail: String(e), sticky: true });
    } finally {
      this.saving.set(false);
    }
  }

  protected async cancel(): Promise<void> {
    if (await this.canLeave()) {
      this.form.markAsPristine();
      this.closed.emit();
    }
  }

  protected askDelete(): void {
    const job = this.job();
    if (!job) return;
    this.confirmation.confirm({
      header: 'Delete job?',
      message: `Delete job ${job.jobNumber} – ${job.name}? This can't be undone.`,
      icon: 'pi pi-trash',
      acceptButtonProps: { label: 'Delete', severity: 'danger' },
      rejectButtonProps: { label: 'Keep', severity: 'secondary', outlined: true },
      accept: async () => {
        try {
          await this.store.remove(job);
          this.form.markAsPristine();
          this.deleted.emit(job.jobNumber);
        } catch (e) {
          this.messages.add({ severity: 'error', summary: 'Could not delete the job', detail: String(e), sticky: true });
        }
      },
    });
  }

  protected openMaps(): void {
    const address = this.form.controls.address.value.trim();
    if (address) void this.desktop.openUrl(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`);
  }
}
```

`src/app/job-panel/job-panel.html`:
```html
<aside class="panel" aria-labelledby="panel-title">
  <header class="panel-head">
    <h2 id="panel-title">{{ job() ? 'Job ' + job()!.jobNumber : 'New job' }}</h2>
    <p-button icon="pi pi-times" [text]="true" [rounded]="true" ariaLabel="Close" (onClick)="cancel()" />
  </header>

  <form [formGroup]="form" (ngSubmit)="save()" novalidate class="fields">
    <div class="field">
      <label for="jobNumber">Job # <span class="req" aria-hidden="true">*</span></label>
      <input pInputText id="jobNumber" formControlName="jobNumber" autocomplete="off" [attr.aria-invalid]="invalid('jobNumber')" aria-describedby="jobNumber-error" />
      @if (invalid('jobNumber')) {
        <small class="error" id="jobNumber-error">{{ form.controls.jobNumber.errors?.['duplicate'] ?? 'Job number is required.' }}</small>
      }
    </div>

    <div class="field">
      <label for="name">Customer name <span class="req" aria-hidden="true">*</span></label>
      <input pInputText id="name" formControlName="name" autocomplete="off" [attr.aria-invalid]="invalid('name')" aria-describedby="name-error" />
      @if (invalid('name')) {
        <small class="error" id="name-error">Customer name is required.</small>
      }
    </div>

    <div class="field">
      <label for="phone">Phone</label>
      <input pInputText id="phone" formControlName="phone" inputmode="tel" autocomplete="off" />
    </div>

    <div class="field">
      <label for="address">Address</label>
      <input pInputText id="address" formControlName="address" autocomplete="off" />
      <p-button label="Open in Maps" icon="pi pi-map-marker" [link]="true" size="small" (onClick)="openMaps()" [disabled]="!form.controls.address.value.trim()" />
    </div>

    <div class="row">
      <div class="field">
        <label for="signOffDate">Sign off date</label>
        <p-datepicker inputId="signOffDate" formControlName="signOffDate" dateFormat="mm/dd/yy" [showIcon]="true" [showButtonBar]="true" appendTo="body" />
      </div>
      <div class="field">
        <label for="productionDate">Production date <span class="req" aria-hidden="true">*</span></label>
        <p-datepicker inputId="productionDate" formControlName="productionDate" dateFormat="mm/dd/yy" [showIcon]="true" [showButtonBar]="true" appendTo="body" />
        @if (invalid('productionDate')) {
          <small class="error" id="productionDate-error">Production date is required.</small>
        }
      </div>
    </div>

    <div class="row">
      <div class="field">
        <label for="installBy">Install by</label>
        <p-datepicker inputId="installBy" formControlName="installBy" dateFormat="mm/dd/yy" [showIcon]="true" [showButtonBar]="true" appendTo="body" />
        <small class="hint">Only if the customer needs a set date (inspections).</small>
      </div>
      <div class="field">
        <label for="price">Price</label>
        <p-inputnumber inputId="price" formControlName="price" mode="currency" currency="USD" locale="en-US" [min]="0" />
      </div>
    </div>

    <div class="check">
      <p-checkbox inputId="noLimit" formControlName="noLimit" [binary]="true" />
      <label for="noLimit">No 3-week limit <span class="hint">(builders, some custom jobs)</span></label>
    </div>

    <div class="field">
      <label for="notes">Notes</label>
      <textarea pTextarea id="notes" formControlName="notes" rows="4"></textarea>
    </div>

    <div class="buttons">
      <p-button type="submit" label="Save" icon="pi pi-check" [loading]="saving()" />
      <p-button type="button" label="Cancel" severity="secondary" [outlined]="true" (onClick)="cancel()" />
      @if (job()) {
        <p-button type="button" class="delete" label="Delete" icon="pi pi-trash" severity="danger" [text]="true" (onClick)="askDelete()" />
      }
    </div>
  </form>
</aside>
```
`src/app/job-panel/job-panel.css`:
```css
:host { display: block; min-height: 0; }
.panel {
  height: 100%;
  overflow-y: auto;
  box-sizing: border-box;
  padding: 1rem 1.25rem 1.5rem;
  background: var(--rb-surface);
  border-left: 1px solid var(--rb-border);
}
.panel-head { display: flex; align-items: center; justify-content: space-between; }
.panel-head h2 { margin: 0; font-size: 1.25rem; }
.fields { display: flex; flex-direction: column; gap: 1rem; margin-top: 1rem; }
.field { display: flex; flex-direction: column; gap: 0.35rem; min-width: 0; }
.field input, .field textarea, .field p-datepicker, .field p-inputnumber { width: 100%; }
.row { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
.check { display: flex; align-items: center; gap: 0.5rem; }
label { font-weight: 600; }
.req { color: var(--rb-late); }
.error { color: var(--rb-late); font-weight: 600; }
.hint { color: var(--rb-muted); font-weight: 400; }
.buttons { display: flex; gap: 0.5rem; align-items: center; }
.delete { margin-left: auto; }
```
Run: `npx ng test --no-watch`. Expected: JobPanel and job-form tests PASS. Two notes: the `.delete button` selector assumes PrimeNG renders a native `<button>` inside `p-button`, so adjust the selector if it differs. If jsdom can't render `p-datepicker`, don't remove the tests; stub the date fields in the spec's providers.

- [ ] **Step 5: Wire the panel into App**

In `src/app/app.ts`:
- add `JobPanel` to `imports`
- add `private readonly panel = viewChild(JobPanel);`
- replace `canLeavePanel` and add the handlers:
```ts
  protected canLeavePanel(): Promise<boolean> {
    return this.panel()?.canLeave() ?? Promise.resolve(true);
  }

  protected onSaved(jobNumber: string): void {
    this.close();
    this.messages.add({ severity: 'success', summary: `Saved job ${jobNumber}` });
  }

  protected onDeleted(jobNumber: string): void {
    this.close();
    this.messages.add({ severity: 'success', summary: `Deleted job ${jobNumber}` });
  }
```
(Delete the "Task 5 replaces this" comment.) Add `import { JobPanel } from './job-panel/job-panel';`.

In `src/app/app.html`, inside `<main>` after the table:
```html
  @if (editing(); as e) {
    <app-job-panel [job]="e.job" (saved)="onSaved($event)" (deleted)="onDeleted($event)" (closed)="close()" />
  }
```

Append to `src/app/app.css`:
```css
@media (max-width: 1100px) {
  .workspace.panel-open { grid-template-columns: 1fr; }
  app-job-panel {
    position: fixed;
    inset: 0 0 0 auto;
    width: min(26rem, 100vw);
    z-index: 10;
    box-shadow: -8px 0 24px rgb(0 0 0 / 0.15);
  }
}
```

Add to `src/app/app.spec.ts`:
```ts
  it('opens the panel for a clicked job', async () => {
    const { fixture, el } = await render();
    (el.querySelector('tr.job-row') as HTMLElement).click();
    await fixture.whenStable();
    expect(el.querySelector('app-job-panel h2')!.textContent).toContain('Job J');
  });
```
Run: `npx ng test --no-watch`. Expected: all PASS.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat: job side panel with validation, delete confirm and unsaved-changes guard"
```

- [ ] **Step 7: Visual check script**

```bash
npm install -D playwright-core
```

`scripts/visual-check.mjs`:
```js
// Screenshots the running Tauri app through WebView2's DevTools port.
// Run `npm run tauri dev` with WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222 first.
import { mkdirSync } from 'node:fs';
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
  ['DEMO-1', 'Alice Smith (on track)', '9085551234', iso(5), null, 0],
  ['DEMO-2', 'Bob Jones (late)', '7325550000', iso(25), null, 0],
  ['DEMO-3', 'Carol White (very late)', '9085559999', iso(95), null, 0],
  ['DEMO-4', 'Dan Brown (due soon)', '9085551111', iso(3), iso(-4), 0],
  ['DEMO-5', 'Acme Builders (no limit)', '9085552222', iso(40), null, 1],
];

async function sql(query, values = []) {
  return page.evaluate(
    ([query, values]) => window.__TAURI_INTERNALS__.invoke('plugin:sql|execute', { db: 'sqlite:railboard.db', query, values }),
    [query, values],
  );
}

await sql("DELETE FROM jobs WHERE job_number LIKE 'DEMO-%'");
for (const [num, name, phone, prod, installBy, noLimit] of demo) {
  await sql(
    'INSERT INTO jobs (job_number, name, phone, address, production_date, install_by, no_limit, price_cents) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
    [num, name, phone, '123 Front St, Plainfield, NJ', prod, installBy, noLimit, 250000],
  );
}
await page.reload();
await page.waitForSelector('tr.job-row');

await page.setViewportSize({ width: 1400, height: 900 });
await page.screenshot({ path: `${OUT}/m1-open.png` });
await page.click('[data-filter="late"]');
await page.screenshot({ path: `${OUT}/m1-late-filter.png` });
await page.click('[data-filter="open"]');
await page.click('tr.job-row');
await page.waitForSelector('app-job-panel');
await page.screenshot({ path: `${OUT}/m1-panel.png` });
await page.setViewportSize({ width: 1000, height: 800 });
await page.screenshot({ path: `${OUT}/m1-panel-narrow.png` });

await sql("DELETE FROM jobs WHERE job_number LIKE 'DEMO-%'");
await browser.close();
console.log(`Screenshots in ${OUT}/`);
```
Add `docs/screenshots/` to `.gitignore`.

- [ ] **Step 8: Run the visual check and look at every screenshot**

```bash
WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222 npm run tauri dev
```
(run in the background; wait for the window)
```bash
node scripts/visual-check.mjs
```
Open each PNG with the Read tool and confirm:
- the Days pills show 5 green, 25 red "Late", 95 dark red "Very late", 3 amber "Due soon", and 40 green for the builder
- the chip counts are right
- the Late filter shows only Bob
- the panel sits beside the table at 1400px and overlays it at 1000px
- no text is clipped

Then check by hand in the app window:
- add a job with job number `j0001` while `J0001` exists → the duplicate message appears
- edit a field, click another row → "Discard your changes?" appears, and Keep editing keeps the edit
- edit a field, close the window → the same prompt appears
- delete → the confirm names the job number and customer

- [ ] **Step 9: Full gate and commit**

```bash
npx ng test --no-watch && npx ng build && cd src-tauri && cargo test && cd ..
git add -A
git commit -m "chore: visual check script for the Tauri window"
```

**Milestone 1 done when:** `.claude/verify.json` passes, the five screenshots match the checklist, and the four manual checks behave as described. Then stop and report to Donovan with what changed, how it was verified (with the screenshots described), and what's next (Milestone 2: import, backups, logging, settings).
