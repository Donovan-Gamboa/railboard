# RailBoard M3: Clean-up and Report Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dad clicks **Email Report** and gets a polished PDF of the open jobs (late ones first) plus a ready-to-send email to the boss; before that, the small slips left over from M2 are fixed.

**Architecture:** The report is pure data first (`buildReport` over the rows the table already shows), then two renderings of it: plain email text for a `mailto:` link, and a pdfmake document definition. pdfmake renders in the window (loaded on first use); one small Rust command writes the bytes to `Documents\RailBoard Reports`. `Desktop` stays the only OS wrapper.

**Tech Stack:** Angular 22 (standalone, signals, zoneless), Optimus UI, Tauri 2, pdfmake 0.3.11 (new), tauri-plugin-single-instance 2 (new), Vitest, cargo test.

**Spec:** `docs/plans/2026-09-26-railboard-design.md` (§3 levels, §6 report, §9 log rules).

## Milestones

| Milestone | Tasks | Stops for Donovan with |
| --- | --- | --- |
| M3a Clean-up | 1–5 | the M2 leftovers fixed, one window only |
| M3b Report | 6–9 | a real PDF and a real email draft to look at |

## Global Constraints

- Gate after every task: `npx ng test --no-watch && npx ng build && cd src-tauri && cargo test`. Baseline before Task 1: 260 Angular tests, 18 Rust tests.
- Every behaviour change starts with a failing test. Never weaken or delete a test to get green.
- Branch off `main` (`feat/m3-report`). One commit per task, conventional commits, ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Never push.
- "Today" is the local date (`todayIso()`), never `toISOString()`.
- **No price** anywhere in the report: not in the PDF, not in the email.
- The log never holds customer data: no names, phones, addresses, or attachment file names. Counts and error text only.
- Public repo: tests use made-up data only. Never copy rows from `private/` or the dev database into tests, docs, or a report to Donovan. The boss's email is a setting, never in the repo.
- Levels (spec §3): Very late = 90 days or more, Late = 21 to 89, On track = under 21. Colour is always paired with the level's words.
- UI rules: visible labelled buttons; changes are checked in the real app (`npm run tauri dev` in the background, CDP on :9222), at Normal and Extra large text.
- `Desktop` (`src/app/desktop.ts`) is the only file that talks to Tauri.

## Decisions made in this plan (say no to any of them when you review)

1. **Report counts are by level.** "6 late" means 21 to 89 days, matching the Late section of the report. (On screen the Late chip also counts the very late ones; the boss only ever sees the report, so the report agrees with itself.)
2. **Email lines** read `J0042  Alice Smith  120 days`. No phone, no address, no price.
3. **The 1,500 cap is measured on the encoded body**, so the whole `mailto:` link stays under about 2,000 characters, the length Windows passes on safely.
4. **No boss email saved:** the report is still made and the email opens with an empty To line; the message says where to add the address.
5. **File name** `Job status 2026-10-01 1432.pdf` (date and time). Reports are kept, never overwritten; nothing prunes the folder.
6. **PDF columns:** Job #, Customer, Address, Production date, Days in shop, Notes. On track drops Notes and uses smaller type.
7. **No logo yet.** The header says "Job status" and "F&C Professional" in text; the logo arrives with the M5 branding.
8. **One window:** starting RailBoard a second time brings the first window to the front.

### PDF layout (landscape Letter)

```
Job status                                                October 1, 2026
F&C Professional

┌───────────┐ ┌───────────┐ ┌───────────┐
│    39     │ │     3     │ │     6     │      grey / red / amber boxes
│ Open jobs │ │ Very late │ │   Late    │
└───────────┘ └───────────┘ └───────────┘

█ VERY LATE · 90 days or more · 3 jobs █████████████████████  (red band)
┌───────┬──────────┬───────────┬────────────┬──────────────────────┬────────┐
│ Job # │ Customer │ Address   │ Production │ Days in shop         │ Notes  │
├───────┼──────────┼───────────┼────────────┼──────────────────────┼────────┤
│ J0042 │ A. Smith │ 1 Main St │ 06/03/2026 │ 120 days · Very late │ ...    │  (days cell red)
└───────┴──────────┴───────────┴────────────┴──────────────────────┴────────┘
█ LATE · 21 to 89 days · 6 jobs ██████████████████████████  (amber band, dark text)
  ...same table, days cell amber...
█ ON TRACK · under 21 days · 30 jobs █████████████████████  (green band)
  ...compact table, no Notes, days cell green...

RailBoard · 10/01/2026                                         Page 1 of 2
```

Grid lines on every table; the header row repeats on each page; a row never splits across pages; an empty section says "None."

## Review Focus

1. A customer name with `&`, `#`, `?`, `%`, an accent or a line break must not cut or corrupt the email (Task 6 test).
2. Sixty late jobs must still open an email: body capped, ending "…see attached PDF for the full list." (Task 6 test).
3. Zero open jobs, or an empty Very late / Late section, still produces a report that reads sensibly (Tasks 6 and 7 tests).
4. An error while opening the email can carry the whole `mailto:` link, names included: it must not reach the log (Task 9 test).
5. A name the window sends for the PDF must not be able to write anywhere but the reports folder, and only a PDF (Task 8 test).

## Left for later (not in this plan)

- Before M4 (it adds migrations): migrations run before the launch backup.
- Deferred: `paths_exist` is a sync command; a rejected `Database.load` stays cached until relaunch; `JobsRepository` keeps a redundant connection cache; "1 repeated rows were combined"; CR-2, CR-3, CR-4, CR-8, CR-9, CR-10.

---

# M3a Clean-up

### Task 1: Say "1 job", and give the email hint an example

**Files:**
- Modify: `src/app/settings/settings-dialog.ts`, `src/app/settings/settings-dialog.html`
- Test: `src/app/settings/settings-dialog.spec.ts`

- [ ] **Step 1: Write the failing tests** (inside `describe('SettingsDialog')`, next to 'goes back to Settings on Cancel without importing')

```ts
  it('says "1 job" when the file adds exactly one', async () => {
    const { click, choose, body, add } = await render();
    await choose(xlsx([HEAD, GOOD[1]]));
    expect(body()).toContain('1 job to add.');
    await click('Import 1 job');
    expect(add).toHaveBeenLastCalledWith(expect.objectContaining({ summary: 'Imported 1 job' }));
  });

  it('shows what an email address looks like, and does not call the report weekly', async () => {
    const { body } = await render();
    expect(body()).toContain('Email Report is addressed to this email, for example name@example.com.');
    expect(body()).not.toContain('weekly');
  });
```

- [ ] **Step 2: Run and watch them fail**

Run: `npx ng test --no-watch`
Expected: 2 failed (`1 jobs to add.` found instead; hint text not found), 260 passed.

- [ ] **Step 3: Implement**

`settings-dialog.ts`, above `runImport`:

```ts
  /** "1 job", "2 jobs". */
  protected jobsWord(n: number): string {
    return n === 1 ? '1 job' : `${n} jobs`;
  }
```

and in `runImport` replace the success message:

```ts
      this.messages.add({ severity: 'success', summary: `Imported ${this.jobsWord(p.toAdd.length)}` });
```

`settings-dialog.html`:
- `{{ p.toAdd.length }} jobs to add.` → `{{ jobsWord(p.toAdd.length) }} to add.`
- `[label]="'Import ' + p.toAdd.length + ' jobs'"` → `[label]="'Import ' + jobsWord(p.toAdd.length)"`
- `<p class="hint" id="boss-email-hint">The weekly report is addressed to this email.</p>` → `<p class="hint" id="boss-email-hint">Email Report is addressed to this email, for example name&#64;example.com.</p>`

- [ ] **Step 4: Run the gate.** Expected: 262 Angular tests pass, build OK, 18 Rust tests pass.

- [ ] **Step 5: Commit**

```bash
git checkout -b feat/m3-report
git add src/app/settings
git commit -m "fix: say 1 job, and show an example email address"
```

### Task 2: Backup leftovers: stray temp file, orphaned Excel copy, user name in the log

**Files:**
- Modify: `src-tauri/src/backup.rs` (`backup`, `prune`), `src-tauri/src/lib.rs` (`backup_database`)
- Test: `src-tauri/src/backup.rs` (tests module)

- [ ] **Step 1: Write the failing tests** (in `mod tests`, after `the_backup_stands_when_an_old_one_cannot_be_cleared`)

```rust
  #[tokio::test]
  async fn a_backup_that_cannot_take_its_place_leaves_no_temp_file() {
    let dir = temp_dir("rename-fails");
    let db = dir.join("railboard.db");
    let out = dir.join("backups");
    add_row(&db).await;
    std::fs::create_dir_all(out.join("railboard-2026-09-30.db")).unwrap(); // a folder sits where the backup goes
    assert!(backup(&db, &out, "railboard-2026-09-30.db", KEEP).await.is_err());
    assert!(!out.join("railboard-2026-09-30.db.tmp").exists());
  }

  #[tokio::test]
  async fn an_excel_copy_whose_backup_is_gone_is_cleared_and_other_csv_files_stay() {
    let dir = temp_dir("csv-orphan");
    let db = dir.join("railboard.db");
    let out = dir.join("backups");
    jobs_db(&db).await;
    std::fs::create_dir_all(&out).unwrap();
    for name in ["railboard-2026-08-01.csv", "prices.csv"] {
      std::fs::write(out.join(name), "x").unwrap();
    }
    backup(&db, &out, "railboard-2026-09-03.db", KEEP).await.unwrap();
    assert_eq!(names(&out), ["prices.csv", "railboard-2026-09-03.csv", "railboard-2026-09-03.db"]);
  }
```

- [ ] **Step 2: Run and watch them fail**

Run: `cd src-tauri && cargo test`
Expected: 2 failed (the `.tmp` exists; `railboard-2026-08-01.csv` still listed), 18 passed.

- [ ] **Step 3: Implement**

In `backup()` replace `std::fs::rename(&tmp, &target).map_err(|e| e.to_string())?;` with:

```rust
  if let Err(e) = std::fs::rename(&tmp, &target) {
    let _ = std::fs::remove_file(&tmp);
    return Err(e.to_string());
  }
```

In `prune()`, before `Ok(())`:

```rust
  // An Excel copy whose backup is gone (its own delete failed earlier) goes too. Other .csv files are not ours.
  for path in std::fs::read_dir(dir)?.filter_map(|e| Some(e.ok()?.path())) {
    let db = path.with_extension("db");
    let ours = path.extension().is_some_and(|e| e == "csv") && db.file_name().and_then(|n| n.to_str()).is_some_and(is_backup_name);
    if ours && !db.exists() {
      let _ = std::fs::remove_file(&path);
    }
  }
```

In `lib.rs` `backup_database`, the log line must not hold the full path (it contains the Windows user name):

```rust
    Ok(Some(_)) => log::info!("backup written: {file_name}"),
```

- [ ] **Step 4: Run the gate.** Expected: 20 Rust tests pass; Angular unchanged.

- [ ] **Step 5: Commit**

```bash
git add src-tauri/src/backup.rs src-tauri/src/lib.rs
git commit -m "fix: backups leave no temp file or orphaned Excel copy, and log no user name"
```

### Task 3: Attachment button names, the missing-file edge, focus after cancelling an import

**Files:**
- Modify: `src/app/job-panel/attachments.html`, `src/app/job-panel/attachments.css`, `src/app/settings/settings-dialog.ts`, `src/app/settings/settings-dialog.html`
- Test: `src/app/job-panel/attachments.spec.ts`, `src/app/settings/settings-dialog.spec.ts`

- [ ] **Step 1: Write the failing tests**

`attachments.spec.ts`: change the expectation in 'names the file on each button for screen readers' (a spoken name must contain the words on the button) and add the missing-file case:

```ts
  it('names the file on each button for screen readers', async () => {
    const { el } = await render();
    expect([...el.querySelectorAll('li button')].map((b) => b.getAttribute('aria-label'))).toEqual([
      'Open contract.pdf', 'Show in folder: contract.pdf', 'Remove the shortcut to contract.pdf',
    ]);
  });

  it('names a missing file on its Find it again button', async () => {
    const { el } = await render(7, [{ id: 1, jobId: 7, path: CONTRACT }], [CONTRACT]);
    expect(el.querySelector('li button')!.getAttribute('aria-label')).toBe('Find it again… contract.pdf');
  });
```

`settings-dialog.spec.ts`: extend 'goes back to Settings on Cancel without importing' with one more line at the end:

```ts
    await vi.waitFor(() => expect(document.activeElement?.textContent).toContain('Import from Excel'));
```

- [ ] **Step 2: Run and watch them fail**

Run: `npx ng test --no-watch`
Expected: 3 failed ('Show contract.pdf in its folder' received; 'Find contract.pdf again' received; active element is not the Import button).

- [ ] **Step 3: Implement**

`attachments.html`:
- `[ariaLabel]="'Show ' + file.name + ' in its folder'"` → `[ariaLabel]="'Show in folder: ' + file.name"`
- `[ariaLabel]="'Find ' + file.name + ' again'"` → `[ariaLabel]="'Find it again… ' + file.name"`

`attachments.css` (amber `--rb-late` is about 2:1 on white; an edge that carries meaning needs 3:1):

```css
/* Missing: a thicker edge AND the words "File not found", never colour alone. #b45309 is 5:1 on white. */
li.missing { border-left: 0.4rem solid #b45309; }
```

`settings-dialog.ts`: add `ElementRef` and `viewChild` to the `@angular/core` import, then:

```ts
  private readonly importButton = viewChild<unknown, ElementRef<HTMLElement>>('importButton', { read: ElementRef });

  /** Back to Settings, with the keyboard on the button that opened the preview. */
  protected cancelPreview(): void {
    this.preview.set(null);
    afterNextRender(() => this.importButton()?.nativeElement.querySelector('button')?.focus(), { injector: this.injector });
  }
```

`settings-dialog.html`:
- preview Cancel: `(onClick)="preview.set(null)"` → `(onClick)="cancelPreview()"`
- `<p-button label="Import from Excel…"` → `<p-button #importButton label="Import from Excel…"`

- [ ] **Step 4: Run the gate.** Expected: 263 Angular tests pass.

- [ ] **Step 5: Look at it in the real app.** Start the dev app; open a job that has a missing attachment (or rename a test file on disk to make one) and confirm the darker edge is plainly visible at Normal and Extra large; cancel an import preview with the keyboard and confirm the focus ring is on Import from Excel….

- [ ] **Step 6: Commit**

```bash
git add src/app/job-panel src/app/settings
git commit -m "fix: attachment button names, a visible missing-file edge, focus after cancelling an import"
```

### Task 4: Only one RailBoard window

Two windows on one jobs file show stale lists. There is no unit seam for this: it is three lines of plugin wiring, proven in the real app.

**Files:**
- Modify: `src-tauri/Cargo.toml`, `src-tauri/src/lib.rs`

- [ ] **Step 1: Reproduce.** Run `npm run tauri build`, start `src-tauri/target/release/app.exe` twice. Expected today: two windows.

- [ ] **Step 2: Add the plugin**

Run: `cd src-tauri && cargo add tauri-plugin-single-instance@2`

In `lib.rs` `run()`, as the **first** plugin (it must be registered before the others):

```rust
    // A second start brings this window forward instead: two windows on one jobs file would show stale lists.
    .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
      if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.set_focus();
      }
    }))
```

- [ ] **Step 3: Verify.** `npm run tauri build`, start `app.exe`, minimise it, start `app.exe` again. Expected: one window, restored and in front; Task Manager shows one `app.exe`.

- [ ] **Step 4: Run the gate, then commit**

```bash
git add src-tauri/Cargo.toml src-tauri/Cargo.lock src-tauri/src/lib.rs
git commit -m "feat: a second start brings the open RailBoard window forward"
```

Note for the report to Donovan: the dev app and an installed RailBoard share one identifier, so `npm run tauri dev` while the installed app is open just focuses the installed one.

### Task 5: Bring the spec and project notes up to date

**Files:**
- Modify: `docs/plans/2026-09-26-railboard-design.md`, `CLAUDE.md`

- [ ] **Step 1: Spec edits** (line numbers as of `e42a422`)

| Line | Change |
| --- | --- |
| 91 | Chip row becomes `│ [Open 23] [Late 6] [Very late 3] [Done] [All]                  🔍 │` (no "Due soon") |
| 158 | `(install-by dates, settings, attachment shortcuts)` → `(settings, attachment shortcuts)` |
| 193 | Delete the `install_by` / `no_limit` bullet |
| 217, 221 | Replace "`install_by` added (§3)" and "Optional `install_by`" with "Not built: `install_by` was dropped (migration 0002)" |
| 248 | Remove ", including `no_limit` and `install_by` edge days" |
| §6 | After the "No table shows the price" paragraph add: "Settled in the M3 plan (2026-10-01): counts are by level; the 1,500 cap is measured on the encoded body; the file is `Job status <date> <time>.pdf` and reports are kept; the logo comes with M5 branding." |
| §2 Libraries | Add a row: `One window only` · `tauri-plugin-single-instance` |

- [ ] **Step 2: `CLAUDE.md`**: "Current plan" → `docs/plans/2026-10-01-railboard-m3-report.md`.

- [ ] **Step 3: Check and commit**

Run: `grep -n "install_by\|no_limit\|Due soon" docs/plans/2026-09-26-railboard-design.md`
Expected: only the two "was dropped" lines.

```bash
git add docs/plans/2026-09-26-railboard-design.md CLAUDE.md
git commit -m "docs: spec matches what was built; M3 is the current plan"
```

**M3a stop:** report to Donovan what changed, the gate result, and the two real-app checks (Tasks 3 and 4).

---

# M3b Report

### Task 6: The report's numbers and the email text

**Files:**
- Create: `src/app/report/report.ts`
- Test: `src/app/report/report.spec.ts`

**Interfaces:**
- Consumes: `JobRow`, `Level` (`src/app/jobs/job.ts`), `toRows` (`src/app/jobs/filters.ts`), `formatDate` (`src/app/jobs/format.ts`), `toIso` (`src/app/jobs/dates.ts`), `makeJob` (`src/app/jobs/testing.ts`).
- Produces:
  - `interface Report { date: string; open: number; veryLate: JobRow[]; late: JobRow[]; onTrack: JobRow[] }`
  - `buildReport(rows: readonly JobRow[], date: string): Report`
  - `summaryLine(report: Report): string`
  - `reportEmail(report: Report): { subject: string; body: string }`
  - `reportMailto(to: string, report: Report): string`
  - `reportFileName(now: Date): string`
  - `MAX_BODY = 1500`

- [ ] **Step 1: Write the failing tests** (`src/app/report/report.spec.ts`)

```ts
import { toIso } from '../jobs/dates';
import { toRows } from '../jobs/filters';
import { makeJob } from '../jobs/testing';
import { MAX_BODY, buildReport, reportEmail, reportFileName, reportMailto, summaryLine } from './report';

const TODAY = '2026-10-01';
/** A made-up open job that has been in the shop for `days`. */
function job(id: number, days: number, name = `Customer ${id}`) {
  return makeJob({ id, jobNumber: `J${id}`, name, productionDate: toIso(new Date(2026, 9, 1 - days)) });
}
const report = (...jobs: ReturnType<typeof job>[]) => buildReport(toRows(jobs, TODAY), TODAY);

describe('buildReport', () => {
  it('puts each open job in its level, worst first, and leaves done jobs out', () => {
    const r = report(job(1, 5), job(2, 21), job(3, 89), job(4, 90), job(5, 200), job(6, 20), { ...job(7, 300), status: 'done', completedAt: TODAY });
    expect(r.veryLate.map((j) => j.jobNumber)).toEqual(['J5', 'J4']);
    expect(r.late.map((j) => j.jobNumber)).toEqual(['J3', 'J2']);
    expect(r.onTrack.map((j) => j.jobNumber)).toEqual(['J6', 'J1']);
    expect(r.open).toBe(6);
  });

  it('orders jobs with the same days by job number, 2 before 10', () => {
    expect(report(job(10, 30), job(2, 30)).late.map((j) => j.jobNumber)).toEqual(['J2', 'J10']);
  });
});

describe('summaryLine', () => {
  it('counts open, very late and late', () => {
    expect(summaryLine(report(job(1, 5), job(2, 30), job(3, 95)))).toBe('3 open jobs · 1 very late · 1 late');
  });

  it('says "1 open job" and still reads with nothing open', () => {
    expect(summaryLine(report(job(1, 5)))).toBe('1 open job · 0 very late · 0 late');
    expect(summaryLine(report())).toBe('0 open jobs · 0 very late · 0 late');
  });
});

describe('reportEmail', () => {
  it('has the dated subject, the summary, then the very late and late jobs', () => {
    const { subject, body } = reportEmail(report(job(1, 5), job(2, 30, 'Bob Jones'), job(3, 95, 'Carol White')));
    expect(subject).toBe('Job status – 10/01/2026');
    expect(body.split('\r\n')).toEqual([
      '3 open jobs · 1 very late · 1 late',
      '',
      'Very late (90 days or more)',
      'J3  Carol White  95 days',
      '',
      'Late (21 to 89 days)',
      'J2  Bob Jones  30 days',
      '',
      'The full list is in the attached PDF.',
    ]);
  });

  it('leaves out a section with no jobs, and never shows a price', () => {
    const { body } = reportEmail(report(job(1, 5), job(2, 30)));
    expect(body).not.toContain('Very late (');
    expect(body).not.toContain('$');
    expect(reportEmail(report()).body).toBe('0 open jobs · 0 very late · 0 late\r\n\r\nThe full list is in the attached PDF.');
  });

  it('stops at the cap with whole lines and points to the PDF', () => {
    const many = Array.from({ length: 60 }, (_, i) => job(i + 1, 100 + i, `Customer Number ${i + 1}`));
    const { body } = reportEmail(report(...many));
    expect(encodeURIComponent(body).length).toBeLessThanOrEqual(MAX_BODY);
    const lines = body.split('\r\n');
    expect(lines.at(-1)).toBe('…see attached PDF for the full list.');
    expect(lines.at(-3)).toMatch(/^J\d+ {2}Customer Number \d+ {2}\d+ days$/); // a whole job line, not a title or half a name
  });
});

describe('reportMailto', () => {
  it('addresses the boss and survives awkward names', () => {
    const url = reportMailto(' boss@example.com ', report(job(1, 30, 'Smith & Sons #2 (José)?'), job(2, 31, 'Line\nBreak 50%')));
    expect(url.startsWith('mailto:boss@example.com?subject=Job%20status%20%E2%80%93%2010%2F01%2F2026&body=')).toBe(true);
    const body = new URL(url).searchParams.get('body')!;
    expect(body).toContain('J1  Smith & Sons #2 (José)?  30 days');
    expect(body).toContain('J2  Line Break 50%  31 days');
    expect(url.split('?')).toHaveLength(2); // nothing in a name starts a second query
  });

  it('opens an email with no address when none is saved', () => {
    expect(reportMailto('', report()).startsWith('mailto:?subject=')).toBe(true);
  });
});

describe('reportFileName', () => {
  it('carries the local date and time', () => {
    expect(reportFileName(new Date(2026, 9, 1, 9, 5))).toBe('Job status 2026-10-01 0905.pdf');
  });
});
```

- [ ] **Step 2: Run and watch them fail**

Run: `npx ng test --no-watch`
Expected: the new file fails to compile (`./report` not found); nothing else changes.

- [ ] **Step 3: Implement** (`src/app/report/report.ts`)

```ts
import { toIso } from '../jobs/dates';
import { formatDate } from '../jobs/format';
import { JobRow, Level } from '../jobs/job';

/** The open jobs on one day, split by level (spec §6). Done jobs are not in a report. */
export interface Report {
  /** YYYY-MM-DD, local. */
  date: string;
  open: number;
  veryLate: JobRow[];
  late: JobRow[];
  onTrack: JobRow[];
}

/** Longest in the shop first; the same number of days reads in job-number order (J2 before J10). */
function worstFirst(a: JobRow, b: JobRow): number {
  return (b.days ?? 0) - (a.days ?? 0) || a.jobNumber.localeCompare(b.jobNumber, 'en', { numeric: true });
}

export function buildReport(rows: readonly JobRow[], date: string): Report {
  const at = (level: Level) => rows.filter((r) => r.level === level).sort(worstFirst);
  const [veryLate, late, onTrack] = [at('very-late'), at('late'), at('on-track')];
  return { date, open: veryLate.length + late.length + onTrack.length, veryLate, late, onTrack };
}

export function summaryLine(r: Report): string {
  return `${r.open} open ${r.open === 1 ? 'job' : 'jobs'} · ${r.veryLate.length} very late · ${r.late.length} late`;
}

/** Measured on the encoded body: the whole mailto link then stays under about 2,000 characters, which Windows passes on safely. */
export const MAX_BODY = 1500;
const NL = '\r\n';
const FULL = 'The full list is in the attached PDF.';
const MORE = '…see attached PDF for the full list.';
const VERY_LATE = 'Very late (90 days or more)';
const LATE = 'Late (21 to 89 days)';

function fits(lines: string[], ending: string): boolean {
  return encodeURIComponent([...lines, '', ending].join(NL)).length <= MAX_BODY;
}

export function reportEmail(r: Report): { subject: string; body: string } {
  const lines = [summaryLine(r)];
  for (const [title, jobs] of [[VERY_LATE, r.veryLate], [LATE, r.late]] as const) {
    // A name is one line: a line break typed into it must not break the list.
    if (jobs.length) lines.push('', title, ...jobs.map((j) => `${j.jobNumber}  ${j.name.replace(/\s+/g, ' ')}  ${j.days} days`));
  }
  let ending = FULL;
  if (!fits(lines, FULL)) {
    ending = MORE;
    while (lines.length > 1 && !fits(lines, MORE)) lines.pop();
    // Never end on a section's title with no job under it.
    while (lines.length > 1 && ['', VERY_LATE, LATE].includes(lines.at(-1)!)) lines.pop();
  }
  return { subject: `Job status – ${formatDate(r.date)}`, body: [...lines, '', ending].join(NL) };
}

/** A new email in Dad's mail app. mailto cannot attach files: the PDF is dragged in by hand (spec §6). */
export function reportMailto(to: string, r: Report): string {
  const { subject, body } = reportEmail(r);
  // Mail apps want the @ as it is; everything else that could end the address is encoded.
  const address = encodeURIComponent(to.trim()).replace(/%40/g, '@');
  return `mailto:${address}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/** Job status 2026-10-01 1432.pdf: date and time, so an earlier report (perhaps still open) is never overwritten. */
export function reportFileName(now: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `Job status ${toIso(now)} ${p(now.getHours())}${p(now.getMinutes())}.pdf`;
}
```

- [ ] **Step 4: Run the gate.** Expected: 274 Angular tests pass (263 + 11).

- [ ] **Step 5: Commit**

```bash
git add src/app/report
git commit -m "feat: report numbers and the email text for the boss"
```

### Task 7: The PDF document

**Files:**
- Create: `src/app/report/report-pdf.ts`, `src/pdfmake.d.ts`
- Modify: `package.json`, `package-lock.json` (and `angular.json` only if the build warns about a CommonJS dependency: add `"allowedCommonJsDependencies": ["pdfmake"]` to the build options)
- Test: `src/app/report/report-pdf.spec.ts`

**Interfaces:**
- Consumes: `Report`, `buildReport` (Task 6); `LEVEL_LABEL` (`src/app/jobs/levels.ts`).
- Produces: `type PdfDocument = Record<string, unknown>`; `reportDocument(report: Report): PdfDocument`; `@Injectable ReportPdf { render(doc: PdfDocument): Promise<Uint8Array> }`.

Checked on 2026-10-01 against the pdfmake 0.3.11 package: the browser build is `pdfmake/build/pdfmake`; `vfs_fonts` exports the font files as one map for `addVirtualFileSystem`; `createPdf(doc).getBuffer()` returns a Promise; its only `new Function` calls sit inside try/catch, so the app's `script-src 'self'` rule stays as it is. **If the real app still reports a Content-Security-Policy error in Task 9, stop and tell Donovan; do not loosen the CSP.**

- [ ] **Step 1: Install**

Run: `npm install pdfmake@^0.3.11`
Then read `node_modules/pdfmake/package.json` (version 0.3.x, `"browser": "build/pdfmake.js"`).

- [ ] **Step 2: Write the failing tests** (`src/app/report/report-pdf.spec.ts`)

```ts
import { toRows } from '../jobs/filters';
import { makeJob } from '../jobs/testing';
import { buildReport } from './report';
import { reportDocument } from './report-pdf';

const TODAY = '2026-10-01';
const jobs = [
  makeJob({ id: 1, jobNumber: 'J1', name: 'Alice Smith', productionDate: '2026-09-26', notes: 'paint' }), // 5 days
  makeJob({ id: 2, jobNumber: 'J2', name: 'Bob Jones', productionDate: '2026-09-01', notes: 'waiting on glass' }), // 30
  makeJob({ id: 3, jobNumber: 'J3', name: 'Carol White', productionDate: '2026-06-01', address: '9 Oak Ave' }), // 122
];
const doc = (list = jobs) => reportDocument(buildReport(toRows(list, TODAY), TODAY));
/** Every piece of text in the document, in reading order. */
function texts(node: unknown): string[] {
  if (typeof node === 'string') return [node];
  if (Array.isArray(node)) return node.flatMap(texts);
  if (node && typeof node === 'object') return Object.entries(node).flatMap(([k, v]) => (['text', 'stack', 'columns', 'table', 'body', 'content'].includes(k) ? texts(v) : []));
  return [];
}

describe('reportDocument', () => {
  it('is a landscape Letter page with the title and the long date', () => {
    const d = doc();
    expect(d).toMatchObject({ pageSize: 'LETTER', pageOrientation: 'landscape' });
    expect(texts(d.content)).toEqual(expect.arrayContaining(['Job status', 'F&C Professional', 'October 1, 2026']));
  });

  it('shows the three counts, then Very late, Late and On track in that order', () => {
    const all = texts(doc().content);
    expect(all).toEqual(expect.arrayContaining(['3', 'Open jobs', '1', 'Very late', 'Late']));
    const bands = all.filter((t) => / · \d+ jobs?$/.test(t));
    expect(bands).toEqual(['VERY LATE · 90 days or more · 1 job', 'LATE · 21 to 89 days · 1 job', 'ON TRACK · under 21 days · 1 job']);
  });

  it('pairs every days cell with its level in words', () => {
    expect(texts(doc().content)).toEqual(expect.arrayContaining(['122 days · Very late', '30 days · Late', '5 days · On track']));
  });

  it('gives late jobs their address and notes, and never a price', () => {
    const all = texts(doc().content);
    expect(all).toEqual(expect.arrayContaining(['9 Oak Ave', 'waiting on glass', '09/01/2026']));
    expect(all).not.toContain('paint'); // On track is the compact table: no Notes
    expect(all.join(' ')).not.toMatch(/\$|1,250|Price/);
  });

  it('says None. for a level with no jobs', () => {
    expect(texts(doc([jobs[0]]).content).filter((t) => t === 'None.')).toHaveLength(2);
    expect(texts(doc([]).content).filter((t) => t === 'None.')).toHaveLength(3);
  });
});
```

- [ ] **Step 3: Run and watch them fail**

Run: `npx ng test --no-watch`
Expected: the new file fails to compile (`./report-pdf` not found).

- [ ] **Step 4: Implement**

`src/pdfmake.d.ts`:

```ts
// pdfmake 0.3 ships no types. This is the part RailBoard uses.
declare module 'pdfmake/build/pdfmake' {
  const pdfMake: {
    addVirtualFileSystem(files: Record<string, string>): void;
    createPdf(document: Record<string, unknown>): { getBuffer(): Promise<Uint8Array> };
  };
  export default pdfMake;
}
declare module 'pdfmake/build/vfs_fonts' {
  const files: Record<string, string>;
  export default files;
}
```

`src/app/report/report-pdf.ts`:

```ts
import { Injectable } from '@angular/core';
import { fromIso } from '../jobs/dates';
import { formatDate } from '../jobs/format';
import { JobRow, Level } from '../jobs/job';
import { LEVEL_LABEL } from '../jobs/levels';
import { Report } from './report';

/** A pdfmake document definition. */
export type PdfDocument = Record<string, unknown>;

// The screen's level colours (styles.css). White text is too faint on amber, so Late uses dark text.
const FILL: Record<Level, string> = { 'very-late': '#b91c1c', late: '#f59e0b', 'on-track': '#15803d' };
const INK: Record<Level, string> = { 'very-late': '#ffffff', late: '#1f2937', 'on-track': '#ffffff' };
const RANGE: Record<Level, string> = { 'very-late': '90 days or more', late: '21 to 89 days', 'on-track': 'under 21 days' };
const MUTED = '#6b7280';
const HEAD = '#f3f4f6';
const GRID = { hLineWidth: () => 0.5, vLineWidth: () => 0.5, hLineColor: () => '#9ca3af', vLineColor: () => '#9ca3af', paddingTop: () => 4, paddingBottom: () => 4 };

function box(count: number, label: string, fill: string, color: string): object {
  return { fillColor: fill, color, alignment: 'center', margin: [0, 6, 0, 6], stack: [{ text: String(count), fontSize: 26, bold: true }, { text: label, fontSize: 11 }] };
}

/** A coloured band that names the level in words, then its jobs. compact = On track: no Notes, smaller type. */
function section(level: Level, jobs: JobRow[], compact: boolean): object[] {
  const band = {
    table: { widths: ['*'], body: [[{ text: `${LEVEL_LABEL[level].toUpperCase()} · ${RANGE[level]} · ${jobs.length} ${jobs.length === 1 ? 'job' : 'jobs'}`, bold: true, fontSize: 12, color: INK[level], fillColor: FILL[level], margin: [4, 3, 4, 3] }]] },
    layout: 'noBorders',
    margin: [0, 10, 0, 6],
  };
  if (!jobs.length) return [band, { text: 'None.', color: MUTED }];
  const titles = ['Job #', 'Customer', 'Address', 'Production date', 'Days in shop', ...(compact ? [] : ['Notes'])];
  const rows = jobs.map((j) => [
    j.jobNumber,
    j.name,
    j.address,
    formatDate(j.productionDate),
    { text: `${j.days} days · ${LEVEL_LABEL[level]}`, bold: true, color: INK[level], fillColor: FILL[level], alignment: 'center' },
    ...(compact ? [] : [j.notes]),
  ]);
  return [
    band,
    {
      // The header row repeats on every page, and a job is never split across two pages.
      table: { headerRows: 1, dontBreakRows: true, widths: compact ? [60, 170, '*', 80, 120] : [60, 120, '*', 75, 120, '*'], body: [titles.map((text) => ({ text, bold: true, fillColor: HEAD })), ...rows] },
      layout: GRID,
      fontSize: compact ? 8 : 10,
    },
  ];
}

/** The boss's page (spec §6): counts, then Very late, Late and On track. No price anywhere. */
export function reportDocument(r: Report): PdfDocument {
  return {
    pageSize: 'LETTER',
    pageOrientation: 'landscape',
    pageMargins: [36, 36, 36, 40],
    info: { title: `Job status ${r.date}` },
    defaultStyle: { fontSize: 10, color: '#1f2937' },
    footer: (page: number, pages: number) => ({
      columns: [{ text: `RailBoard · ${formatDate(r.date)}` }, { text: `Page ${page} of ${pages}`, alignment: 'right' }],
      margin: [36, 12, 36, 0],
      fontSize: 8,
      color: MUTED,
    }),
    content: [
      {
        columns: [
          { stack: [{ text: 'Job status', fontSize: 22, bold: true }, { text: 'F&C Professional', color: MUTED }] },
          { text: fromIso(r.date).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }), alignment: 'right', fontSize: 12, margin: [0, 8, 0, 0] },
        ],
      },
      {
        table: {
          widths: [130, 8, 130, 8, 130],
          body: [[box(r.open, 'Open jobs', HEAD, '#1f2937'), '', box(r.veryLate.length, 'Very late', FILL['very-late'], INK['very-late']), '', box(r.late.length, 'Late', FILL.late, INK.late)]],
        },
        layout: 'noBorders',
        margin: [0, 12, 0, 4],
      },
      ...section('very-late', r.veryLate, false),
      ...section('late', r.late, false),
      ...section('on-track', r.onTrack, true),
    ],
  };
}

@Injectable({ providedIn: 'root' })
export class ReportPdf {
  /** pdfmake and its fonts are about 3 MB: loaded for the first report, not when the app starts. */
  async render(document: PdfDocument): Promise<Uint8Array> {
    const [{ default: pdfMake }, { default: fonts }] = await Promise.all([import('pdfmake/build/pdfmake'), import('pdfmake/build/vfs_fonts')]);
    pdfMake.addVirtualFileSystem(fonts);
    return pdfMake.createPdf(document).getBuffer();
  }
}
```

- [ ] **Step 5: Run the gate.** Expected: 279 Angular tests pass (274 + 5); `npx ng build` succeeds with pdfmake in lazy chunks and the initial bundle still under its budget (if the build only warns about a CommonJS dependency, add the `allowedCommonJsDependencies` entry and rebuild).

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json angular.json src/pdfmake.d.ts src/app/report
git commit -m "feat: the report as a PDF document"
```

### Task 8: Save the PDF in Documents\RailBoard Reports

**Files:**
- Modify: `src-tauri/src/lib.rs`, `src/app/desktop.ts`
- Test: `src-tauri/src/lib.rs` (tests module)

**Interfaces:**
- Consumes: `reportFileName` output format `Job status YYYY-MM-DD HHMM.pdf` (Task 6).
- Produces: Rust command `save_report(file_name: String, bytes: Vec<u8>) -> Result<String, String>` (the full path); `Desktop.saveReport(fileName: string, pdf: Uint8Array): Promise<string>`.

- [ ] **Step 1: Write the failing tests** (in `lib.rs` `mod tests`; change its first `use` to `use super::{paths_exist, write_report};`)

```rust
  fn reports_dir(name: &str) -> std::path::PathBuf {
    let dir = std::env::temp_dir().join(format!("railboard-test-{name}-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    dir
  }

  #[test]
  fn saves_a_report_and_makes_the_folder() {
    let dir = reports_dir("report");
    let path = write_report(&dir, "Job status 2026-10-01 1432.pdf", b"%PDF-1.3 made up").unwrap();
    assert_eq!(path, dir.join("Job status 2026-10-01 1432.pdf"));
    assert_eq!(std::fs::read(path).unwrap(), b"%PDF-1.3 made up");
  }

  #[test]
  fn refuses_a_name_or_content_that_is_not_a_report() {
    let dir = reports_dir("report-bad");
    for name in ["..\\..\\evil.pdf", "Job status 2026-10-01 1432.exe", "Job status ..\\x 1432.pdf", "report.pdf", "Job status 2026-10-01 1432.pdf\\x.pdf"] {
      assert!(write_report(&dir, name, b"%PDF-1.3").is_err(), "{name}");
    }
    assert!(write_report(&dir, "Job status 2026-10-01 1432.pdf", b"MZ not a pdf").is_err());
    assert!(!dir.exists()); // nothing was written, not even the folder
  }

  #[test]
  fn says_so_when_the_file_cannot_be_written() {
    let dir = reports_dir("report-locked");
    std::fs::create_dir_all(dir.join("Job status 2026-10-01 1432.pdf")).unwrap(); // stands in for a file another program holds
    assert!(write_report(&dir, "Job status 2026-10-01 1432.pdf", b"%PDF-1.3").is_err());
  }
```

- [ ] **Step 2: Run and watch them fail**

Run: `cd src-tauri && cargo test`
Expected: does not compile, `write_report` not found.

- [ ] **Step 3: Implement**

`lib.rs`, after `paths_exist`:

```rust
/// `Job status YYYY-MM-DD HHMM.pdf` and nothing else: the name comes from the window and becomes a file in Documents.
fn is_report_name(name: &str) -> bool {
  name.strip_prefix("Job status ").and_then(|rest| rest.strip_suffix(".pdf")).is_some_and(|stamp| {
    stamp.len() == 15
      && stamp.bytes().enumerate().all(|(i, b)| match i {
        4 | 7 => b == b'-',
        10 => b == b' ',
        _ => b.is_ascii_digit(),
      })
  })
}

fn write_report(dir: &std::path::Path, file_name: &str, bytes: &[u8]) -> Result<std::path::PathBuf, String> {
  if !is_report_name(file_name) {
    return Err(format!("not a report file name: {file_name}"));
  }
  if !bytes.starts_with(b"%PDF") {
    return Err("not a PDF".into());
  }
  std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
  let path = dir.join(file_name);
  std::fs::write(&path, bytes).map_err(|e| e.to_string())?;
  Ok(path)
}

/// Writes the report to Documents\RailBoard Reports and gives its full path (spec §6).
#[tauri::command]
async fn save_report(app: tauri::AppHandle, file_name: String, bytes: Vec<u8>) -> Result<String, String> {
  let dir = app.path().document_dir().map_err(|e| e.to_string())?.join("RailBoard Reports");
  let result = write_report(&dir, &file_name, &bytes);
  match &result {
    Ok(_) => log::info!("report saved: {file_name}"),
    Err(e) => log::error!("report not saved: {e}"),
  }
  result.map(|path| path.display().to_string())
}
```

Add `save_report` to `tauri::generate_handler![…]`.

`desktop.ts`, after `pathsExist`:

```ts
  /** Writes the report PDF to Documents\RailBoard Reports and gives its full path. */
  saveReport(fileName: string, pdf: Uint8Array): Promise<string> {
    return invoke<string>('save_report', { fileName, bytes: Array.from(pdf) });
  }
```

- [ ] **Step 4: Run the gate.** Expected: 23 Rust tests pass (20 + 3); Angular unchanged.

- [ ] **Step 5: Commit**

```bash
git add src-tauri/src/lib.rs src/app/desktop.ts
git commit -m "feat: save the report PDF in Documents\RailBoard Reports"
```

### Task 9: The Email Report button

**Files:**
- Modify: `src/app/app.ts`, `src/app/app.html`
- Test: `src/app/app.spec.ts`

**Interfaces:**
- Consumes: `buildReport`, `reportMailto`, `reportFileName`, `Report` (Task 6); `reportDocument`, `ReportPdf.render` (Task 7); `Desktop.saveReport` (Task 8); existing `Desktop.openUrl`, `Desktop.showInFolder`, `Desktop.log`; `JobsStore.rows`, `.today`, `.refreshToday()`; `SettingsStore.bossEmail`.

- [ ] **Step 1: Extend the test set-up** in `app.spec.ts` `render()`:

Add to the `desktop` mock:

```ts
      saveReport: vi.fn(async (fileName: string, _pdf: Uint8Array) => `C:\\Users\\Dad\\Documents\\RailBoard Reports\\${fileName}`),
      showInFolder: vi.fn(async (_path: string) => {}),
```

Add `import { ReportPdf } from './report/report-pdf';`, create the fake before `arrange`, pass it to `arrange` and return it:

```ts
    const pdf = { render: vi.fn(async (_doc: Record<string, unknown>) => new Uint8Array([0x25, 0x50, 0x44, 0x46])) };
```

(`arrange({ desktop, repo, settingsRepo, pdf })`, the `arrange` parameter type gains `pdf: Mocks['pdf']`, the providers gain `{ provide: ReportPdf, useValue: pdf }`, and the returned object gains `pdf`.)

- [ ] **Step 2: Write the failing tests** (the default jobs are J1 at 5 days and J2 at 29 days on 2026-09-30, 9:00)

```ts
  describe('Email Report', () => {
    const clickReport = async (fixture: Mocks['fixture'], el: HTMLElement) => {
      [...el.querySelectorAll<HTMLButtonElement>('.topbar button')].find((b) => b.textContent!.includes('Email Report'))!.click();
      await fixture.whenStable();
    };
    const summaries = (el: HTMLElement) => [...el.querySelectorAll('.p-toast-summary')].map((s) => s.textContent!.trim());

    it('sits between Add Job and Settings', async () => {
      const { el } = await render();
      expect([...el.querySelectorAll('.topbar button')].map((b) => b.textContent!.trim())).toEqual(['Add Job', 'Email Report', 'Settings']);
    });

    it('saves the PDF, opens an email to the boss, shows the file, and says what to do next', async () => {
      const { fixture, el, desktop, pdf } = await render(undefined, ({ settingsRepo }) => settingsRepo.all.mockResolvedValue({ bossEmail: 'boss@example.com' }));
      await clickReport(fixture, el);
      expect(pdf.render).toHaveBeenCalledWith(expect.objectContaining({ pageOrientation: 'landscape' }));
      expect(desktop.saveReport).toHaveBeenCalledWith('Job status 2026-09-30 0900.pdf', expect.any(Uint8Array));
      const url = desktop.openUrl.mock.calls[0][0] as string;
      expect(url.startsWith('mailto:boss@example.com?subject=Job%20status%20%E2%80%93%2009%2F30%2F2026&body=2%20open%20jobs')).toBe(true);
      expect(desktop.showInFolder).toHaveBeenCalledWith('C:\\Users\\Dad\\Documents\\RailBoard Reports\\Job status 2026-09-30 0900.pdf');
      await vi.waitFor(() => expect(summaries(el)).toEqual(['Report ready']));
      expect(el.querySelector('.p-toast-detail')!.textContent).toContain('Drag the selected PDF into the email, then press Send.');
      // Counts only in the log: no names.
      expect(desktop.log).toHaveBeenCalledWith('info', 'report: 2 open, 0 very late, 1 late');
    });

    it('still makes the report with no boss email saved, and says where to add it', async () => {
      const { fixture, el, desktop } = await render();
      await clickReport(fixture, el);
      expect((desktop.openUrl.mock.calls[0][0] as string).startsWith('mailto:?subject=')).toBe(true);
      await vi.waitFor(() => expect(el.querySelector('.p-toast-detail')!.textContent).toContain("Add the boss's email in Settings"));
    });

    it('opens no email when the PDF cannot be saved, and says so', async () => {
      const { fixture, el, desktop } = await render(undefined, ({ desktop }) => desktop.saveReport.mockRejectedValue('Access is denied.'));
      await clickReport(fixture, el);
      expect(desktop.openUrl).not.toHaveBeenCalled();
      expect(desktop.showInFolder).not.toHaveBeenCalled();
      await vi.waitFor(() => expect(summaries(el)).toEqual(['Could not make the report']));
    });

    it('keeps customer names out of the log when the email cannot be opened', async () => {
      const { fixture, el, desktop } = await render(undefined, ({ desktop }) =>
        desktop.openUrl.mockImplementation(async (url: string) => {
          throw new Error(`cannot open ${url}`);
        }),
      );
      await clickReport(fixture, el);
      await vi.waitFor(() => expect(summaries(el)).toEqual(['Could not make the report']));
      expect(desktop.log).toHaveBeenCalledWith('error', 'Could not make the report');
      expect(desktop.log.mock.calls.flat().join(' ')).not.toContain('Bob');
    });

    it('makes one report when the button is clicked twice', async () => {
      const { fixture, el, desktop } = await render();
      const button = [...el.querySelectorAll<HTMLButtonElement>('.topbar button')].find((b) => b.textContent!.includes('Email Report'))!;
      button.click();
      button.click();
      await fixture.whenStable();
      expect(desktop.saveReport).toHaveBeenCalledTimes(1);
    });

    it('is not offered while the jobs cannot be opened', async () => {
      const { el } = await render(undefined, ({ desktop }) => desktop.databaseStatus.mockResolvedValue({ state: 'damaged', latestBackup: null }));
      expect(el.querySelector('.topbar')!.textContent).not.toContain('Email Report');
    });
  });
```

- [ ] **Step 3: Run and watch them fail**

Run: `npx ng test --no-watch`
Expected: 6 of the 7 new tests fail (no Email Report button); 'is not offered while the jobs cannot be opened' passes already, which is fine: it pins the existing `@if (!dbProblem())`.

- [ ] **Step 4: Implement**

`app.html`, between Add Job and Settings:

```html
      <p-button label="Email Report" icon="pi pi-envelope" [outlined]="true" [loading]="reporting()" (onClick)="emailReport()" />
```

`app.ts`: add imports

```ts
import { buildReport, reportFileName, reportMailto } from './report/report';
import { ReportPdf, reportDocument } from './report/report-pdf';
```

inject `private readonly reportPdf = inject(ReportPdf);`, and add after `onSettingsClosed()`:

```ts
  protected readonly reporting = signal(false);

  /** Spec §6: the PDF first (no email without its attachment), then the email, then the folder with the PDF selected. */
  protected async emailReport(): Promise<void> {
    if (this.reporting()) return;
    this.reporting.set(true);
    try {
      this.store.refreshToday(); // the window may have kept focus overnight
      const report = buildReport(this.store.rows(), this.store.today());
      const path = await this.desktop.saveReport(reportFileName(new Date()), await this.reportPdf.render(reportDocument(report)));
      await this.desktop.openUrl(reportMailto(this.settings.bossEmail(), report));
      await this.desktop.showInFolder(path);
      this.desktop.log('info', `report: ${report.open} open, ${report.veryLate.length} very late, ${report.late.length} late`);
      this.messages.add({
        severity: 'success',
        summary: 'Report ready',
        detail: `Drag the selected PDF into the email, then press Send.${this.settings.bossEmail() ? '' : " Add the boss's email in Settings to fill in the address next time."}`,
        life: 20000,
      });
    } catch (e) {
      // false: the error can carry the email link, which holds customer names.
      this.messages.add(errorToast('Could not make the report', e, false));
    } finally {
      this.reporting.set(false);
    }
  }
```

- [ ] **Step 5: Run the gate.** Expected: 286 Angular tests pass (279 + 7), build OK, 23 Rust tests pass.

- [ ] **Step 6: Check it in the real app** (this opens an email draft and a folder window on this machine; nothing is sent)

1. Start the dev app with the CDP port. Screenshot the top bar at Normal and Extra large: three labelled buttons, nothing wrapped or clipped, also with the window at 1100px.
2. Click **Email Report**. Expected: the mail app opens a draft with the dated subject and the summary; File Explorer opens `Documents\RailBoard Reports` with the new PDF selected; the "Report ready" message shows. No Content-Security-Policy error in the console (if there is one: stop, see Task 7).
3. Open the PDF. Check against the layout above: landscape, three count boxes, bands in red / amber / green with the level in words, grid lines, header row repeated on page 2, no price column, footer page numbers. Compare the three counts with the chips on screen (Very late equal; Late on screen = Late + Very late on the report).
4. Read `railboard.log`: one `report: …` line with counts, one `report saved: Job status ….pdf`, no customer names.
5. Close the draft without sending. Report the result to Donovan in counts and shapes only; the PDF itself is his to open.

- [ ] **Step 7: Commit**

```bash
git add src/app/app.ts src/app/app.html src/app/app.spec.ts
git commit -m "feat: Email Report makes the PDF and opens the email to the boss"
```

**M3b stop:** report to Donovan: what was built, the gate result, the real-app check, and the PDF's location so he can judge the look. Layout changes he asks for are edits to `reportDocument` only. Then a fresh-context review of the branch before merging to `main`.
