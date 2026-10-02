# RailBoard M4: Flexibility Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dad can add his own fields to a job and choose which columns the table shows and in what order, and RailBoard remembers it.

**Architecture:** Custom field definitions live in a new `custom_fields` table; each job keeps its values in one JSON column, `jobs.custom`, keyed by field id. The column layout is one setting (`columns`), an ordered list of `{ key, shown }`. Pure rules sit in `src/app/jobs/custom-fields.ts` and `src/app/jobs/columns.ts`; a small `FieldsStore` holds the definitions and the resolved column list; the table, the side panel and the Settings dialog read from it.

**Tech Stack:** Tauri 2, Angular 22 (standalone, signals, zoneless), Optimus UI, SQLite through `tauri-plugin-sql`, Rust `sqlx`, Vitest, `cargo test`.

**Spec:** `docs/plans/2026-09-26-railboard-design.md` (amended 2026-10-02: §3 data, §4 table, columns and side panel, §5 Columns and fields, §6, §7, §12).

## Milestones

| Milestone | Tasks | Stops for Donovan with |
|---|---|---|
| M4a: fields and their data | 1–5 | Launch backup runs first; a field added by SQL shows in the side panel, saves, and is found by search. Screenshots of the panel at Normal and Extra large. |
| M4b: columns and the Settings screen | 6–10 | Columns and fields screen works end to end; table follows it; CSV has the fields. Screenshots at Normal and Extra large with extra columns ticked. |
| M4c: folded minors (only the ones Donovan says yes to) | 11–12 | Each minor fixed with its test, then the whole-branch review. |

## Global Constraints

- Gate (`.claude/verify.json`): `npx ng test --no-watch && npx ng build && cd src-tauri && cargo test`. Baseline on main: **290 Angular tests (24 files), 23 Rust tests**, build without warnings.
- Failing test first in every task. Never weaken, skip or delete a test to get green. Where this plan changes a pinned expectation it says so and why.
- Branch `feat/m4-flexibility` off main. One commit per task, conventional commits, ending `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Never push or merge without Donovan's say.
- "Today" is the local date: `todayIso()`, never `toISOString()`.
- The log never holds customer data, and in M4 never a field's label or a field's value (a label can be a customer's name). Counts and kinds only.
- Public repo: no customer data, boss's email or signing keys in commits, tests, fixtures or output. `private/` and `docs/screenshots` are never added.
- UI: visible labelled buttons, colour always paired with text, everything must fit at Extra large. Spec §11 wishes are fixed: the big Days number stays.
- `Desktop` is the only file that talks to Tauri. Repositories (`*.repository.ts`) are the only SQL in the Angular app.
- Visual checks: `npm run tauri dev` in the background with `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222`, then `node scripts/visual-check.mjs`. Afterwards kill the process tree.

## Decisions made in this plan (say no to any of them when you review)

1. **Width.** Phone, Address and Price keep folding away on a narrow window as they do today. Any other ticked column never hides by itself; the table scrolls sideways instead.
2. **A second launch copy.** When the database is behind the app (an update brought a migration), launch also writes `railboard-<date>-before-update.db`, so the daily copy made later that day cannot overwrite the last copy from before the update.
3. **Days stays last.** The usual layout ends with Days in shop. A column that is new (a field just added, or one the saved layout does not know) goes just before Days.
4. **Days stays in view.** When Days in shop is the last shown column, it is pinned to the right edge while the table scrolls sideways. Checked by a probe in the visual check.
5. **Yes or No** shows as the words "Yes" and "No" in the table and the Excel copy. An unticked box is stored as nothing, and reads "No". Search does not look in Yes or No fields.
6. **The small phone and address lines under the name** appear only when that column is ticked (and folded away by a narrow window). Unticking Phone hides the phone everywhere in the table.
7. **Removing a field that has values** makes a backup first, under the daily name `railboard-<date>.db`. If the backup fails, nothing is removed. No backup when no job has a value.
8. **If the before-update copy fails**, RailBoard says "Could not back up the jobs" and still opens (migration 0005 only adds things).
9. **A field name is at most 40 characters.**
10. **Move up / Move down buttons, no dragging** (Intent `include`: motor and keyboard access). Locked rows show a ticked, disabled box and the words "Always shown" (`include`: perceivable). After a move, focus stays on the pressed button and a polite announcement says where the column now is (`include`: state communication). One list holds every field (`organize`: mental model). The screen opens from a "Change columns…" button in Settings and has "Back to Settings", like the import preview (`organize`: scannable at Extra large).
11. **Custom fields are not in the boss's report** and the old-app import does not fill them.

## Review Focus

Each of these is pinned by a test in the named task.

1. **A field was removed, or `custom` holds a key nobody knows.** The app does not crash, the value is not shown, and it is dropped the next time that job is saved. (Task 4, `drops a value whose field is gone when the job is saved`.)
2. **The `columns` setting or a job's `custom` text is not readable JSON.** The usual layout is used, the job shows no custom values, and the app still opens. (Task 3 `reads custom values, and unreadable ones as none`; Task 6 `falls back to the usual layout when the saved one cannot be read`.)
3. **Extra large text with many columns ticked.** The table scrolls sideways and the Days number is still on screen and still big. (Task 7, visual-check probe.)
4. **A field name that looks like a formula, repeats another ignoring case, or is a built-in name.** The first is made plain text in the Excel copy; the other two are refused with a sentence. (Task 10 CSV test; Task 2 and Task 6 `labelProblem` tests.)
5. **A date typed wrong in a custom date field.** Save is blocked, the text stays, and the message says how to type it. (Task 4, `keeps a custom date it cannot read and says how to type it`.)

## Left for later (not in this plan)

- Changing a field's kind after it is made; required custom fields; custom fields in the report or the import.
- Dragging to reorder; column widths the user sets.
- The backlog items listed as "leave" in the hand-over message.

---

# M4a: fields and their data

### Task 1: The launch backup runs before anything opens the database

Today `start()` loads the settings first, and that first database call runs the migrations. So the launch backup is taken after the migration it was meant to protect against.

**Files:**
- Modify: `src-tauri/src/backup.rs` (`is_backup_name`, new `behind`, tests)
- Modify: `src-tauri/src/lib.rs` (new command, handler list)
- Modify: `src/app/desktop.ts`, `src/app/desktop.spec.ts`
- Modify: `src/app/app.ts` (`start()`), `src/app/app.spec.ts`

**Interfaces:**
- Produces (Rust): `backup::behind(db: &Path, latest: i64) -> bool`; command `backup_before_update(app, file_name: String) -> Result<Option<String>, String>`.
- Produces (TS): `Desktop.backupBeforeUpdate(fileName: string): Promise<string | null>`.

- [ ] **Step 1: Write the failing tests**

`src-tauri/src/backup.rs`, in `mod tests`. Extend the existing name test and add two:

```rust
  #[test]
  fn only_railboard_backup_names_count() {
    assert!(is_backup_name("railboard-2026-09-30.db"));
    assert!(is_backup_name("railboard-2026-09-30-before-import.db"));
    assert!(is_backup_name("railboard-2026-09-30-before-update.db"));
    for other in ["railboard.db", "notes.txt", "railboard-2026-9-30.db", "railboard-2026-09-30.db.tmp", "../railboard-2026-09-30.db", "railboard-2026-09-30.db\\..\\x.db", "railboard-2026-09-30-before-updates.db"] {
      assert!(!is_backup_name(other), "{other}");
    }
  }

  #[tokio::test]
  async fn a_database_is_behind_until_every_migration_is_applied() {
    let dir = temp_dir("behind");
    let db = dir.join("railboard.db");
    assert!(!behind(&db, 5).await, "no database yet: nothing to copy");
    let mut conn = open(&db).await;
    sqlx::raw_sql("CREATE TABLE _sqlx_migrations (version BIGINT PRIMARY KEY); INSERT INTO _sqlx_migrations VALUES (1), (2), (3), (4)")
      .execute(&mut conn)
      .await
      .unwrap();
    conn.close().await.unwrap();
    assert!(behind(&db, 5).await);
    assert!(!behind(&db, 4).await);
  }

  #[tokio::test]
  async fn a_database_never_migrated_is_behind() {
    let dir = temp_dir("behind-none");
    let db = dir.join("railboard.db");
    add_row(&db).await;
    assert!(behind(&db, 1).await);
  }
```

`src/app/desktop.spec.ts`, beside the existing `backup_database` test (same `mockIPC` pattern, around L27–36):

```ts
  it('asks for a copy before an update and gives back where it went', async () => {
    const seen: unknown[] = [];
    mockIPC((cmd, args) => {
      if (cmd === 'backup_before_update') {
        seen.push(args);
        return 'C:\\Users\\dad\\Documents\\RailBoard Backups\\railboard-2026-09-30-before-update.db';
      }
      return null;
    });
    const path = await TestBed.inject(Desktop).backupBeforeUpdate('railboard-2026-09-30-before-update.db');
    expect(seen).toEqual([{ fileName: 'railboard-2026-09-30-before-update.db' }]);
    expect(path).toContain('before-update');
  });
```

`src/app/app.spec.ts`: add to the `desktop` mock object `backupBeforeUpdate: vi.fn(async (_fileName: string): Promise<string | null> => null),` and add beside the existing backup tests (L99–115):

```ts
  it('backs up before anything opens the database', async () => {
    await render([makeJob()]);
    expect(desktop.backupBeforeUpdate).toHaveBeenCalledWith('railboard-2026-09-30-before-update.db');
    const firstRead = Math.min(settingsRepo.all.mock.invocationCallOrder[0], repo.list.mock.invocationCallOrder[0]);
    expect(desktop.backupBeforeUpdate.mock.invocationCallOrder[0]).toBeLessThan(desktop.backup.mock.invocationCallOrder[0]);
    expect(desktop.backup.mock.invocationCallOrder[0]).toBeLessThan(firstRead);
  });

  it('still shows the jobs when the copy before an update fails, and says so', async () => {
    const { el } = await render([makeJob(), makeJob({ id: 2, jobNumber: 'J0002' })], () => {
      desktop.backupBeforeUpdate.mockRejectedValue('disk full');
    });
    expect(el.querySelectorAll('tr.job-row').length).toBe(2);
    await vi.waitFor(() => expect(document.querySelector('.p-toast-summary')!.textContent).toContain('Could not back up the jobs'));
  });
```

Use the same toast selector and `render` return shape as the existing test at L111–115; copy them from there if they differ from the above.

- [ ] **Step 2: Run and watch them fail**

Run: `npx ng test --no-watch` — Expected: fails to compile (`backupBeforeUpdate` does not exist on `Desktop`).
Run: `cd src-tauri && cargo test` — Expected: does not compile (`behind` not found).

- [ ] **Step 3: Implement**

`src-tauri/src/backup.rs`:

```rust
/// `railboard-YYYY-MM-DD.db`, or the same with `-before-import` or `-before-update`. Rotation only ever touches these.
pub fn is_backup_name(name: &str) -> bool {
  let Some(rest) = name.strip_prefix("railboard-").and_then(|r| r.strip_suffix(".db")) else {
    return false;
  };
  let date = rest.strip_suffix("-before-import").or_else(|| rest.strip_suffix("-before-update")).unwrap_or(rest);
  date.len() == 10 && date.bytes().enumerate().all(|(i, b)| if i == 4 || i == 7 { b == b'-' } else { b.is_ascii_digit() })
}

/// True when the database file exists and has fewer migrations applied than this build ships.
pub async fn behind(db: &Path, latest: i64) -> bool {
  if !db.exists() {
    return false;
  }
  let Ok(mut conn) = SqliteConnection::connect_with(&SqliteConnectOptions::new().filename(db).read_only(true)).await else {
    return false;
  };
  // No migrations table yet reads as 0 applied.
  let applied: i64 = sqlx::query_scalar("SELECT COALESCE(MAX(version), 0) FROM _sqlx_migrations").fetch_one(&mut conn).await.unwrap_or(0);
  applied < latest
}
```

`src-tauri/src/lib.rs`, after `backup_database`:

```rust
/// A copy taken at launch only when an update is about to change the database (spec §7). `None` = nothing to do.
#[tauri::command]
async fn backup_before_update(app: tauri::AppHandle, file_name: String) -> Result<Option<String>, String> {
  let db = db_path(&app)?;
  let latest = migrations().iter().map(|m| m.version).max().unwrap_or(0);
  if !backup::behind(&db, latest).await {
    return Ok(None);
  }
  let result = backup::backup(&db, &backups_dir(&app)?, &file_name, backup::KEEP).await;
  match &result {
    Ok(_) => log::info!("backup written: {file_name}"),
    Err(e) => log::error!("backup before update failed: {e}"),
  }
  result.map(|path| path.map(|p| p.display().to_string()))
}
```

and add `backup_before_update` to `tauri::generate_handler![…]`.

`src/app/desktop.ts`, beside `backup`:

```ts
  /** Copies the jobs before an update changes the database. null = no update is waiting. */
  backupBeforeUpdate(fileName: string): Promise<string | null> {
    return invoke<string | null>('backup_before_update', { fileName });
  }
```

`src/app/app.ts`:

```ts
  /** The backups first: the first thing that opens the database also updates it. Then settings and jobs. */
  private async start(): Promise<void> {
    const today = todayIso();
    await this.run('Could not back up the jobs', async () => {
      await this.desktop.backupBeforeUpdate(`railboard-${today}-before-update.db`);
      await this.desktop.backup(`railboard-${today}.db`);
    });
    await this.run('Could not load your settings', () => this.settings.load());
    await this.run('Could not load jobs', () => this.store.load());
  }
```

- [ ] **Step 4: Run the gate**

Run: `npx ng test --no-watch && npx ng build && cd src-tauri && cargo test`
Expected: 293 Angular tests pass, 25 Rust tests pass, build without warnings.

**Done when:** the gate is green and the order test passes. (The real-window check, a launch that writes `railboard-<today>-before-update.db`, is done at the end of Task 2, when there is a migration to be behind on.)

- [ ] **Step 5: Commit**

```bash
git add src-tauri/src/backup.rs src-tauri/src/lib.rs src/app/desktop.ts src/app/desktop.spec.ts src/app/app.ts src/app/app.spec.ts
git commit -m "fix: the launch backup runs before the database is opened and updated"
```

### Task 2: Migration 0005, the custom fields repository and store

**Files:**
- Create: `src-tauri/migrations/0005_custom_fields.sql`
- Modify: `src-tauri/src/lib.rs` (`migrations()`, test)
- Create: `src/app/jobs/custom-fields.ts`, `src/app/jobs/custom-fields.spec.ts`
- Create: `src/app/jobs/custom-fields.repository.ts`, `src/app/jobs/custom-fields.repository.spec.ts`
- Create: `src/app/jobs/fields.store.ts`, `src/app/jobs/fields.store.spec.ts`
- Modify: `src/app/app.ts` (`start()`), `src/app/app.spec.ts`

**Interfaces:**
- Produces: `FieldType`, `CustomField`, `CustomValue`, `FIELD_TYPES`, `BUILT_IN_LABELS`, `labelProblem(label, fields, exceptId?)`, `customText(field, value)` from `custom-fields.ts`; `CustomFieldsRepository` (`list`, `add`, `rename`, `countUsed`, `remove`); `FieldsStore` (`fields` signal, `load`, `add`, `rename`, `countUsed`, `remove`).

- [ ] **Step 1: Write the failing tests**

`src-tauri/src/lib.rs`, in `mod tests`:

```rust
  #[tokio::test]
  async fn custom_fields_are_added_without_touching_the_jobs_already_there() {
    let mut db = SqliteConnection::connect("sqlite::memory:").await.unwrap();
    let all = super::migrations();
    for m in all.iter().filter(|m| m.version < 5) {
      sqlx::raw_sql(m.sql).execute(&mut db).await.unwrap();
    }
    sqlx::query("INSERT INTO jobs (job_number, name, production_date) VALUES ('J1', 'Ann', '2026-09-01')").execute(&mut db).await.unwrap();
    for m in all.iter().filter(|m| m.version == 5) {
      sqlx::raw_sql(m.sql).execute(&mut db).await.unwrap();
    }
    let custom: String = sqlx::query_scalar("SELECT custom FROM jobs").fetch_one(&mut db).await.unwrap();
    assert_eq!(custom, "{}");

    let add = "INSERT INTO custom_fields (label, type) VALUES ($1, $2)";
    sqlx::query(add).bind("Colour").bind("text").execute(&mut db).await.unwrap();
    assert!(sqlx::query(add).bind("colour").bind("text").execute(&mut db).await.is_err(), "same name ignoring case");
    assert!(sqlx::query(add).bind("Style").bind("list").execute(&mut db).await.is_err(), "not one of the four kinds");

    // The same path text the repository builds.
    let path = "'$.\"' || $1 || '\"'";
    sqlx::query("UPDATE jobs SET custom = '{\"1\":\"Black\",\"9\":true}'").execute(&mut db).await.unwrap();
    let used: i64 = sqlx::query_scalar(&format!("SELECT COUNT(*) FROM jobs WHERE json_extract(custom, {path}) IS NOT NULL")).bind("1").fetch_one(&mut db).await.unwrap();
    assert_eq!(used, 1);
    sqlx::query(&format!("UPDATE jobs SET custom = json_remove(custom, {path})")).bind("1").execute(&mut db).await.unwrap();
    let left: String = sqlx::query_scalar("SELECT custom FROM jobs").fetch_one(&mut db).await.unwrap();
    assert_eq!(left, "{\"9\":true}");

    // An id is never handed out twice, so an old value can never show up under a new field.
    sqlx::query("DELETE FROM custom_fields").execute(&mut db).await.unwrap();
    sqlx::query(add).bind("Posts").bind("number").execute(&mut db).await.unwrap();
    let id: i64 = sqlx::query_scalar("SELECT id FROM custom_fields").fetch_one(&mut db).await.unwrap();
    assert_eq!(id, 2);
  }
```

`src/app/jobs/custom-fields.spec.ts`:

```ts
import { CustomField, customText, labelProblem } from './custom-fields';

const colour: CustomField = { id: 1, label: 'Colour', type: 'text' };

describe('custom fields', () => {
  it('refuses a name that is empty, already used, or a built-in field', () => {
    expect(labelProblem('  ', [])).toBe('Type a name for the field.');
    expect(labelProblem(' colour ', [colour])).toBe('You already have a field called Colour.');
    expect(labelProblem('phone', [])).toBe('RailBoard already has a field called Phone.');
    expect(labelProblem('Gate code', [colour])).toBeNull();
    // Renaming a field to its own name (or only changing its capitals) is fine.
    expect(labelProblem('COLOUR', [colour], 1)).toBeNull();
  });

  it('shows each kind of value in words', () => {
    expect(customText(colour, 'Black')).toBe('Black');
    expect(customText({ id: 2, label: 'Posts', type: 'number' }, 12.5)).toBe('12.5');
    expect(customText({ id: 3, label: 'Inspection', type: 'date' }, '2026-09-20')).toBe('09/20/2026');
    expect(customText({ id: 4, label: 'Gate', type: 'yesno' }, true)).toBe('Yes');
    expect(customText({ id: 4, label: 'Gate', type: 'yesno' }, undefined)).toBe('No');
    expect(customText(colour, undefined)).toBe('');
  });
});
```

(If `formatDate('2026-09-20')` in `format.ts` gives a different shape than `09/20/2026`, use what `format.spec.ts` pins: the table must show custom dates exactly like the Production date.)

`src/app/jobs/custom-fields.repository.spec.ts`:

```ts
import { TestBed } from '@angular/core/testing';
import { CustomFieldsRepository } from './custom-fields.repository';
import { DB_LOADER, SqlDb } from './jobs.repository';

describe('CustomFieldsRepository', () => {
  function setup(rows: unknown[] = []) {
    const db = { select: vi.fn(async () => rows), execute: vi.fn(async () => ({})) };
    TestBed.configureTestingModule({ providers: [{ provide: DB_LOADER, useValue: () => Promise.resolve(db as unknown as SqlDb) }] });
    return { db, repo: TestBed.inject(CustomFieldsRepository) };
  }

  it('lists, adds and renames fields', async () => {
    const { db, repo } = setup([{ id: 1, label: 'Colour', type: 'text' }]);
    expect(await repo.list()).toEqual([{ id: 1, label: 'Colour', type: 'text' }]);
    expect(db.select).toHaveBeenCalledWith('SELECT id, label, type FROM custom_fields ORDER BY id');
    await repo.add('Posts', 'number');
    expect(db.execute).toHaveBeenCalledWith('INSERT INTO custom_fields (label, type) VALUES ($1, $2)', ['Posts', 'number']);
    await repo.rename(1, 'Color');
    expect(db.execute).toHaveBeenCalledWith('UPDATE custom_fields SET label = $1 WHERE id = $2', ['Color', 1]);
  });

  it('counts the jobs that use a field, and removes the values before the field', async () => {
    const { db, repo } = setup([{ n: 3 }]);
    expect(await repo.countUsed(7)).toBe(3);
    expect(db.select).toHaveBeenCalledWith(expect.stringContaining('json_extract(custom,'), ['7']);
    await repo.remove(7);
    const calls = db.execute.mock.calls as unknown as [string, unknown[]][];
    expect(calls[0][0]).toMatch(/^UPDATE jobs SET custom = json_remove\(custom,/);
    expect(calls[0][1]).toEqual(['7']);
    expect(calls[1]).toEqual(['DELETE FROM custom_fields WHERE id = $1', [7]]);
  });
});
```

`src/app/jobs/fields.store.spec.ts`:

```ts
import { TestBed } from '@angular/core/testing';
import { CustomFieldsRepository } from './custom-fields.repository';
import { FieldsStore } from './fields.store';

describe('FieldsStore', () => {
  function setup() {
    const repo = {
      list: vi.fn(async () => [{ id: 1, label: 'Colour', type: 'text' as const }]),
      add: vi.fn(async () => {}),
      rename: vi.fn(async () => {}),
      countUsed: vi.fn(async () => 2),
      remove: vi.fn(async () => {}),
    };
    TestBed.configureTestingModule({ providers: [{ provide: CustomFieldsRepository, useValue: repo }] });
    return { repo, store: TestBed.inject(FieldsStore) };
  }

  it('loads the fields, and reloads after adding or renaming one', async () => {
    const { repo, store } = setup();
    expect(store.fields()).toEqual([]);
    await store.load();
    expect(store.fields().map((f) => f.label)).toEqual(['Colour']);
    await store.add('Posts', 'number');
    await store.rename(1, 'Color');
    expect(repo.add).toHaveBeenCalledWith('Posts', 'number');
    expect(repo.rename).toHaveBeenCalledWith(1, 'Color');
    expect(repo.list).toHaveBeenCalledTimes(3);
  });

  it('says how many jobs use a field, and reloads after removing it', async () => {
    const { repo, store } = setup();
    expect(await store.countUsed(1)).toBe(2);
    await store.remove(1);
    expect(repo.remove).toHaveBeenCalledWith(1);
    expect(repo.list).toHaveBeenCalledTimes(1);
  });
});
```

`src/app/app.spec.ts`: add a `fieldsRepo = { list: vi.fn(async () => []) }` mock beside the others, provide it as `{ provide: CustomFieldsRepository, useValue: fieldsRepo }`, and add:

```ts
  it('still shows the jobs when the fields cannot be loaded, and says so', async () => {
    const { el } = await render([makeJob()], () => {
      fieldsRepo.list.mockRejectedValue('no such table');
    });
    expect(el.querySelectorAll('tr.job-row').length).toBe(1);
    await vi.waitFor(() => expect(document.querySelector('.p-toast-summary')!.textContent).toContain('Could not load your fields'));
  });
```

- [ ] **Step 2: Run and watch them fail**

Run: `npx ng test --no-watch` — Expected: the three new spec files fail to compile (modules do not exist).
Run: `cd src-tauri && cargo test` — Expected: 1 failed (`no such table: custom_fields` or no version 5), 25 passed.

- [ ] **Step 3: Implement**

`src-tauri/migrations/0005_custom_fields.sql`:

```sql
-- Dad's own fields (spec §3). Values live in jobs.custom as { "<field id>": value }; an empty value has no key.
ALTER TABLE jobs ADD COLUMN custom TEXT NOT NULL DEFAULT '{}';

-- AUTOINCREMENT: an id is never reused, so a removed field's leftovers can never show under a new one.
CREATE TABLE custom_fields (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  label TEXT NOT NULL UNIQUE COLLATE NOCASE,
  type TEXT NOT NULL CHECK (type IN ('text', 'number', 'date', 'yesno'))
);
```

`src-tauri/src/lib.rs`, at the end of `migrations()`:

```rust
    Migration {
      version: 5,
      description: "custom_fields",
      sql: include_str!("../migrations/0005_custom_fields.sql"),
      kind: MigrationKind::Up,
    },
```

`src/app/jobs/custom-fields.ts`:

```ts
import { formatDate } from './format';

export type FieldType = 'text' | 'number' | 'date' | 'yesno';

export interface CustomField {
  id: number;
  label: string;
  type: FieldType;
}

/** What a job stores for one field: text, a number, a date as YYYY-MM-DD, or true. Empty and "No" are not stored. */
export type CustomValue = string | number | boolean;

export const FIELD_TYPES: Record<FieldType, string> = { text: 'Text', number: 'Number', date: 'Date', yesno: 'Yes or No' };

/** Names RailBoard already uses; a field of Dad's with the same name would show twice in the list. */
export const BUILT_IN_LABELS = [
  'Done', 'Job #', 'Name', 'Customer name', 'Phone', 'Address', 'Sign-off date', 'Sign off date',
  'Production', 'Production date', 'Price', 'Notes', 'Days in shop', 'Attachments',
];

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Why this name can't be used, in Dad's words; null when it can. exceptId = the field being renamed. */
export function labelProblem(label: string, fields: CustomField[], exceptId: number | null = null): string | null {
  const name = label.trim();
  if (!name) return 'Type a name for the field.';
  const builtIn = BUILT_IN_LABELS.find((b) => same(b, name));
  if (builtIn) return `RailBoard already has a field called ${builtIn}.`;
  const taken = fields.find((f) => f.id !== exceptId && same(f.label, name));
  if (taken) return `You already have a field called ${taken.label}.`;
  return null;
}

/** A value as the table, search and panel hints show it. */
export function customText(field: CustomField, value: CustomValue | undefined): string {
  if (field.type === 'yesno') return value === true ? 'Yes' : 'No';
  if (value === undefined || value === '') return '';
  return field.type === 'date' ? formatDate(String(value)) : String(value);
}
```

`src/app/jobs/custom-fields.repository.ts`:

```ts
import { Injectable, inject } from '@angular/core';
import { CustomField, FieldType } from './custom-fields';
import { DB_LOADER } from './jobs.repository';

/** The JSON path of one field's value: $."<id>". The id is bound, never pasted into the SQL. */
const PATH = `'$."' || $1 || '"'`;

@Injectable({ providedIn: 'root' })
export class CustomFieldsRepository {
  private readonly db = inject(DB_LOADER);

  async list(): Promise<CustomField[]> {
    return (await this.db()).select<CustomField[]>('SELECT id, label, type FROM custom_fields ORDER BY id');
  }

  async add(label: string, type: FieldType): Promise<void> {
    await (await this.db()).execute('INSERT INTO custom_fields (label, type) VALUES ($1, $2)', [label, type]);
  }

  async rename(id: number, label: string): Promise<void> {
    await (await this.db()).execute('UPDATE custom_fields SET label = $1 WHERE id = $2', [label, id]);
  }

  /** How many jobs have something in this field. */
  async countUsed(id: number): Promise<number> {
    const rows = await (await this.db()).select<{ n: number }[]>(
      `SELECT COUNT(*) AS n FROM jobs WHERE json_extract(custom, ${PATH}) IS NOT NULL`,
      [String(id)],
    );
    return rows[0]?.n ?? 0;
  }

  /** Values first: if the second step fails the field is still listed and Remove can be pressed again. */
  async remove(id: number): Promise<void> {
    const db = await this.db();
    await db.execute(`UPDATE jobs SET custom = json_remove(custom, ${PATH})`, [String(id)]);
    await db.execute('DELETE FROM custom_fields WHERE id = $1', [id]);
  }
}
```

`src/app/jobs/fields.store.ts`:

```ts
import { Injectable, inject, signal } from '@angular/core';
import { CustomField, FieldType } from './custom-fields';
import { CustomFieldsRepository } from './custom-fields.repository';

/** Dad's own fields. Does not know about jobs: JobsStore reads from here, never the other way round. */
@Injectable({ providedIn: 'root' })
export class FieldsStore {
  private readonly repo = inject(CustomFieldsRepository);

  readonly fields = signal<CustomField[]>([]);

  async load(): Promise<void> {
    this.fields.set(await this.repo.list());
  }

  async add(label: string, type: FieldType): Promise<void> {
    await this.repo.add(label, type);
    await this.load();
  }

  async rename(id: number, label: string): Promise<void> {
    await this.repo.rename(id, label);
    await this.load();
  }

  countUsed(id: number): Promise<number> {
    return this.repo.countUsed(id);
  }

  async remove(id: number): Promise<void> {
    await this.repo.remove(id);
    await this.load();
  }
}
```

`src/app/app.ts`: inject `protected readonly fields = inject(FieldsStore);` and add to `start()`, between settings and jobs:

```ts
    await this.run('Could not load your fields', () => this.fields.load());
```

- [ ] **Step 4: Run the gate, then the hand check**

Run: `npx ng test --no-watch && npx ng build && cd src-tauri && cargo test`
Expected: 300 Angular tests pass, 26 Rust tests pass.

Hand check (once): `npm run tauri dev`. Then: `Documents\RailBoard Backups` holds `railboard-<today>-before-update.db` and its `.csv`; the log has `backup written: railboard-<today>-before-update.db` before any other database line; `SELECT MAX(version) FROM _sqlx_migrations` is 5 (run it through `scripts/visual-check.mjs`'s select helper or any SQLite tool). Launch again: no second before-update copy is written (the file's time does not change). Kill the process tree.

**Done when:** the gate is green and the hand check shows the copy was taken before the update, once.

- [ ] **Step 5: Commit**

```bash
git add src-tauri/migrations/0005_custom_fields.sql src-tauri/src/lib.rs src/app/jobs/custom-fields.ts src/app/jobs/custom-fields.spec.ts src/app/jobs/custom-fields.repository.ts src/app/jobs/custom-fields.repository.spec.ts src/app/jobs/fields.store.ts src/app/jobs/fields.store.spec.ts src/app/app.ts src/app/app.spec.ts
git commit -m "feat: custom fields table, the jobs.custom column, and their repository and store"
```

### Task 3: A job carries its custom values

**Files:**
- Modify: `src/app/jobs/job.ts`, `src/app/jobs/job-db.ts`, `src/app/jobs/job-db.spec.ts`
- Modify: `src/app/jobs/jobs.repository.spec.ts`, `src/app/jobs/testing.ts`
- Modify: `src/app/job-panel/job-form.ts`, `src/app/job-panel/job-form.spec.ts`
- Modify: `src/app/job-panel/job-panel.ts` (one line), `src/app/job-panel/job-panel.spec.ts`
- Modify: `src/app/import/old-jobs.ts` (L150), `src/app/import/old-jobs.spec.ts`, `src/app/jobs/jobs.import.spec.ts` (draft literals)

**Interfaces:**
- Consumes: `CustomValue` (Task 2).
- Produces: `Job.custom: Record<string, CustomValue>` (so `JobDraft.custom` too); `JobDbRow.custom: string`; `toDraft(v: JobFormValue, custom: Record<string, CustomValue>): JobDraft`.

**Pinned expectations that change, and why (this is the contract moving, not a test being weakened):** `jobs.repository.spec.ts` pins the INSERT text ending `notes\) VALUES \(\$1, .*\$8\)`; a ninth column is the point of this task, so it becomes `notes, custom\) VALUES \(\$1, .*\$9\)`. `job-db.spec.ts` pins `draftParams` as eight values; it gains `'{}'` as the ninth. Nothing else in those tests changes.

- [ ] **Step 1: Write the failing tests**

`src/app/jobs/job-db.spec.ts`: add `custom: '{}'` to the existing `fromDbRow` input row and `custom: {}` to its expected job and to the draft literal; the `draftParams` expectation becomes `['J1', 'N', '1', 'A', null, '2026-09-01', null, '', '{}']`. Add:

```ts
  it('reads custom values, and unreadable ones as none', () => {
    const row = { id: 1, job_number: 'J1', name: 'N', phone: '', address: '', sign_off_date: null, production_date: '2026-09-01', price_cents: null, notes: '', status: 'open' as const, completed_at: null };
    expect(fromDbRow({ ...row, custom: '{"1":"Black","2":12,"4":true}' }).custom).toEqual({ '1': 'Black', '2': 12, '4': true });
    for (const bad of ['', 'not json', '[1,2]', 'null', '"text"']) {
      expect(fromDbRow({ ...row, custom: bad }).custom).toEqual({});
    }
  });

  it('writes custom values as JSON, last', () => {
    const d = { jobNumber: 'J1', name: 'N', phone: '', address: '', signOffDate: null, productionDate: '2026-09-01', priceCents: null, notes: '', custom: { '1': 'Black' } };
    expect(draftParams(d).at(-1)).toBe('{"1":"Black"}');
    expect(DRAFT_COLUMNS.at(-1)).toBe('custom');
    expect(DRAFT_COLUMNS.length).toBe(draftParams(d).length);
  });
```

`src/app/jobs/jobs.repository.spec.ts`: the `draft` literal (L5–8) gains `custom: {}`; the INSERT regex (L25) becomes `/^INSERT INTO jobs \(job_number, name, .*notes, custom\) VALUES \(\$1, .*\$9\)$/`.

`src/app/job-panel/job-form.spec.ts`: the round trip (L9) becomes `expect(toDraft(toFormValue(job), job.custom)).toEqual(draft);` with `custom: {}` in `draft`; the other `toDraft(...)` calls get `, {}` as second argument. Add:

```ts
  it('passes the custom values through', () => {
    const job = makeJob({ custom: { '1': 'Black' } });
    expect(toDraft(toFormValue(job), job.custom).custom).toEqual({ '1': 'Black' });
  });
```

`src/app/job-panel/job-panel.spec.ts`:

```ts
  it('keeps a job\'s custom values when it is saved', async () => {
    const { fixture, el } = await render(makeJob({ custom: { '5': 'Black' } }));
    submit(el);
    await fixture.whenStable();
    expect(store.save).toHaveBeenCalledWith(expect.objectContaining({ custom: { '5': 'Black' } }), 1);
  });
```

`src/app/import/old-jobs.spec.ts` (draft literals near L31 and L217) and `src/app/jobs/jobs.import.spec.ts` (L23): add `custom: {}` to each `draft: { … }`.

- [ ] **Step 2: Run and watch them fail**

Run: `npx ng test --no-watch` — Expected: compile errors (`custom` does not exist on `Job`; `toDraft` takes one argument).

- [ ] **Step 3: Implement**

`src/app/jobs/job.ts`: import `CustomValue` from `./custom-fields` and add to `Job`, after `completedAt`:

```ts
  /** Dad's own fields, keyed by field id. An empty value has no key. */
  custom: Record<string, CustomValue>;
```

`src/app/jobs/job-db.ts`: `JobDbRow` gains `custom: string;`; `DRAFT_COLUMNS` gains `'custom'` after `'notes'`; `fromDbRow` gains `custom: parseCustom(r.custom),`; `draftParams` gains `JSON.stringify(d.custom)` after `d.notes`; and:

```ts
/** A damaged value must not stop the jobs from loading: it reads as "no custom values". */
function parseCustom(text: string): Record<string, CustomValue> {
  try {
    const value: unknown = JSON.parse(text);
    return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, CustomValue>) : {};
  } catch {
    return {};
  }
}
```

`src/app/jobs/testing.ts`: `makeJob` gains `custom: {},` after `completedAt: null,`.

`src/app/job-panel/job-form.ts`: `export function toDraft(v: JobFormValue, custom: Record<string, CustomValue>): JobDraft` and add `custom,` to the returned object.

`src/app/job-panel/job-panel.ts` (L133): `const draft = toDraft(this.form.getRawValue(), this.job()?.custom ?? {});`

`src/app/import/old-jobs.ts` (L150): `draft: { jobNumber, ...base, priceCents, custom: {} }`. `IMPORT_COLUMNS` and the import's own parameters stay as they are: the database default fills `custom`.

Check `src/app/jobs/jobs.repository.ts`: every `SELECT` that feeds `fromDbRow` must return `custom` (a `SELECT *` already does; a column list needs `custom` added). `update` numbers its last parameter from `DRAFT_COLUMNS.length`, so it follows by itself.

- [ ] **Step 4: Run the gate**

Run: `npx ng test --no-watch && npx ng build && cd src-tauri && cargo test`
Expected: 304 Angular tests pass, 26 Rust tests pass.

**Done when:** the gate is green; a saved job keeps `custom` (panel test) and a damaged `custom` reads as none.

- [ ] **Step 5: Commit**

```bash
git add src/app/jobs src/app/job-panel src/app/import
git commit -m "feat: a job carries its custom values through load and save"
```

### Task 4: Custom fields in the side panel

**Files:**
- Modify: `src/app/job-panel/job-form.ts`, `src/app/job-panel/job-form.spec.ts`
- Modify: `src/app/job-panel/job-panel.ts`, `job-panel.html`, `job-panel.css`, `job-panel.spec.ts`
- Modify: `scripts/visual-check.mjs`

**Interfaces:**
- Consumes: `FieldsStore.fields`, `CustomField`, `CustomValue`, `toDraft(v, custom)`.
- Produces: `CustomFormValue`, `toCustomForm(fields, custom)`, `fromCustomForm(fields, form)` in `job-form.ts`. Inputs in the panel have the id `custom-<field id>`.

- [ ] **Step 1: Write the failing tests**

`src/app/job-panel/job-form.spec.ts`:

```ts
  const fields: CustomField[] = [
    { id: 1, label: 'Colour', type: 'text' },
    { id: 2, label: 'Posts', type: 'number' },
    { id: 3, label: 'Inspection', type: 'date' },
    { id: 4, label: 'Gate', type: 'yesno' },
  ];

  it('fills the form from the stored values, and blanks for what is missing or the wrong shape', () => {
    const form = toCustomForm(fields, { '1': 'Black', '2': 12, '3': '2026-09-20', '4': true });
    expect(form).toEqual({ '1': 'Black', '2': 12, '3': new Date(2026, 8, 20), '4': true });
    expect(toCustomForm(fields, { '2': 'twelve', '3': 'soon', '4': 'yes' })).toEqual({ '1': '', '2': null, '3': null, '4': false });
  });

  it('stores only what was filled in, and nothing for a field that is gone', () => {
    const form = { '1': '  Black ', '2': 12.5, '3': new Date(2026, 8, 20), '4': true, '99': 'left over' };
    expect(fromCustomForm(fields, form)).toEqual({ '1': 'Black', '2': 12.5, '3': '2026-09-20', '4': true });
    expect(fromCustomForm(fields, { '1': '   ', '2': null, '3': null, '4': false })).toEqual({});
  });
```

`src/app/job-panel/job-panel.spec.ts`. Give `render` a second parameter and set the fields before the component is made:

```ts
  async function render(job = makeJob(), fields: CustomField[] = []) {
    // …existing configureTestingModule…
    TestBed.inject(FieldsStore).fields.set(fields);
    // …existing createComponent, setInput, whenStable…
  }

  const FIELDS: CustomField[] = [
    { id: 1, label: 'Colour', type: 'text' },
    { id: 3, label: 'Inspection', type: 'date' },
    { id: 4, label: 'Gate', type: 'yesno' },
  ];

  it('shows the custom fields after Notes, each with its own label, and none of them required', async () => {
    const { el } = await render(makeJob({ custom: { '1': 'Black', '4': true } }), FIELDS);
    const ids = [...el.querySelectorAll<HTMLElement>('.fields input, .fields textarea')].map((i) => i.id);
    expect(ids.slice(ids.indexOf('notes'))).toEqual(['notes', 'custom-1', 'custom-3', 'custom-4']);
    expect(el.querySelector('label[for="custom-1"]')!.textContent).toContain('Colour');
    expect((el.querySelector('#custom-1') as HTMLInputElement).value).toBe('Black');
    expect((el.querySelector('#custom-4') as HTMLInputElement).checked).toBe(true);
    expect(el.querySelector('#custom-4')!.closest('label')!.textContent).toContain('Gate');
    const required = [...el.querySelectorAll<HTMLInputElement>('input, textarea')].filter((i) => i.required || i.getAttribute('aria-required') === 'true').map((i) => i.id);
    expect(required).toEqual(['jobNumber', 'name', 'productionDate']);
  });

  it('saves what is typed in the custom fields', async () => {
    const { fixture, el } = await render(makeJob(), FIELDS);
    type(el, 'custom-1', ' Bronze ');
    type(el, 'custom-3', '9/20/26');
    const gate = el.querySelector('#custom-4') as HTMLInputElement;
    gate.checked = true;
    gate.dispatchEvent(new Event('change'));
    submit(el);
    await fixture.whenStable();
    expect(store.save).toHaveBeenCalledWith(expect.objectContaining({ custom: { '1': 'Bronze', '3': '2026-09-20', '4': true } }), 1);
  });

  it('keeps a custom date it cannot read and says how to type it', async () => {
    const { fixture, el } = await render(makeJob(), FIELDS);
    type(el, 'custom-3', '31/12/2026');
    leave(el, 'custom-3');
    submit(el);
    await fixture.whenStable();
    expect(store.save).not.toHaveBeenCalled();
    expect((el.querySelector('#custom-3') as HTMLInputElement).value).toBe('31/12/2026');
    expect(el.querySelector('#custom-3-error')!.textContent).toContain('Type the date like 09/20/2026.');
    expect(el.querySelector('#custom-3')!.getAttribute('aria-labelledby')!.split(' ')).toContain('custom-3-error');
  });

  it('drops a value whose field is gone when the job is saved', async () => {
    const { fixture, el } = await render(makeJob({ custom: { '1': 'Black', '77': 'left over' } }), FIELDS);
    expect(el.textContent).not.toContain('left over');
    submit(el);
    await fixture.whenStable();
    expect(store.save).toHaveBeenCalledWith(expect.objectContaining({ custom: { '1': 'Black' } }), 1);
  });

  it('does not ask about unsaved changes just because the job has custom fields', async () => {
    const { fixture } = await render(makeJob({ custom: { '1': 'Black' } }), FIELDS);
    await expect(fixture.componentInstance.canLeave()).resolves.toBe(true);
  });
```

The Task 3 test `keeps a job's custom values when it is saved` used field id 5 with no fields defined. Its meaning changes here on purpose (Review Focus 1: a value without a field is dropped), so change it to render with `[{ id: 5, label: 'Colour', type: 'text' }]`; the expectation stays.

- [ ] **Step 2: Run and watch them fail**

Run: `npx ng test --no-watch` — Expected: compile errors (`toCustomForm`, `fromCustomForm` missing; `render` takes one argument).

- [ ] **Step 3: Implement**

`src/app/job-panel/job-form.ts`:

```ts
export type CustomFormValue = string | number | boolean | Date | null;

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** One form value per field. A stored value of the wrong shape shows as empty, never as an error. */
export function toCustomForm(fields: CustomField[], custom: Record<string, CustomValue>): Record<string, CustomFormValue> {
  return Object.fromEntries(
    fields.map((f): [string, CustomFormValue] => {
      const v = custom[f.id];
      switch (f.type) {
        case 'text':
          return [String(f.id), typeof v === 'string' ? v : ''];
        case 'number':
          return [String(f.id), typeof v === 'number' ? v : null];
        case 'date':
          return [String(f.id), typeof v === 'string' && ISO.test(v) ? fromIso(v) : null];
        case 'yesno':
          return [String(f.id), v === true];
      }
    }),
  );
}

/** Only what is filled in, and only for fields that still exist. */
export function fromCustomForm(fields: CustomField[], form: Record<string, CustomFormValue>): Record<string, CustomValue> {
  const out: Record<string, CustomValue> = {};
  for (const f of fields) {
    const v = form[f.id];
    if (f.type === 'text' && typeof v === 'string' && v.trim()) out[f.id] = v.trim();
    else if (f.type === 'number' && typeof v === 'number' && Number.isFinite(v)) out[f.id] = v;
    else if (f.type === 'date' && v instanceof Date) out[f.id] = toIso(v);
    else if (f.type === 'yesno' && v === true) out[f.id] = true;
  }
  return out;
}
```

`src/app/job-panel/job-panel.ts`. Add `FormRecord`, `AbstractControl` and `untracked` to the imports, inject the store, and declare the record before `form`:

```ts
  private readonly fields = inject(FieldsStore);
  /** The fields the template shows; set only after their controls exist. */
  protected readonly customFields = signal<CustomField[]>([]);
  protected readonly custom = new FormRecord<FormControl<CustomFormValue>>({});
```

`form` gains `custom: this.custom,` as its last control. The constructor becomes:

```ts
  constructor() {
    // Fields first: the reset below needs a control for every field.
    effect(() => {
      const fields = this.fields.fields();
      const stored = untracked(this.job)?.custom ?? {};
      for (const key of Object.keys(this.custom.controls)) {
        if (!fields.some((f) => String(f.id) === key)) this.custom.removeControl(key, { emitEvent: false });
      }
      for (const f of fields) {
        const key = String(f.id);
        if (this.custom.contains(key)) continue;
        const control = new FormControl<CustomFormValue>(toCustomForm([f], stored)[key], f.type === 'date' ? realDate : null);
        this.custom.addControl(key, control, { emitEvent: false });
      }
      this.customFields.set(fields);
    });
    effect(() => {
      const job = this.job();
      this.form.reset({ ...(job ? toFormValue(job) : emptyFormValue()), custom: toCustomForm(untracked(this.fields.fields), job?.custom ?? {}) });
    });
  }
```

Dates: `applyDate` takes the control, and custom dates get their own two small entry points:

```ts
  protected readDate(name: DateField, event: Event): void {
    this.applyDate(this.form.controls[name], (event.target as HTMLInputElement).value);
  }

  protected readCustomDate(id: number, event: Event): void {
    this.applyDate(this.custom.controls[id], (event.target as HTMLInputElement).value);
  }

  private applyDate(control: AbstractControl, text: string): void {
    const parsed = parseUsDate(text);
    if (parsed === 'invalid') control.setErrors({ date: true });
    else control.setValue(parsed);
  }

  protected customDateError(id: number): string | null {
    const c = this.custom.controls[id];
    return c?.touched && c.hasError('date') ? 'Type the date like 09/20/2026.' : null;
  }
```

`save()`: after the loop over the two built-in dates, add

```ts
    for (const f of this.customFields().filter((f) => f.type === 'date')) {
      const input = this.host.nativeElement.querySelector<HTMLInputElement>(`#custom-${f.id}`);
      if (input) this.applyDate(this.custom.controls[f.id], input.value);
    }
```

in the `if (this.form.invalid)` branch, after the built-in `first` lookup:

```ts
      const badCustom = this.customFields().find((f) => this.custom.controls[f.id]?.invalid);
      if (first) this.focusField(first);
      else if (badCustom) this.focusField(`custom-${badCustom.id}`);
```

and the draft becomes:

```ts
      const { custom, ...value } = this.form.getRawValue();
      const draft = toDraft(value, fromCustomForm(this.customFields(), custom));
```

`src/app/job-panel/job-panel.html`, between the Notes `div.field` and `<app-attachments …>`:

```html
      <ng-container formGroupName="custom">
        @for (f of customFields(); track f.id) {
          <div class="field">
            @switch (f.type) {
              @case ('yesno') {
                <label class="check"><input type="checkbox" [id]="'custom-' + f.id" [formControlName]="'' + f.id" /> {{ f.label }}</label>
              }
              @case ('number') {
                <label [for]="'custom-' + f.id">{{ f.label }}</label>
                <p-inputnumber [inputId]="'custom-' + f.id" [formControlName]="'' + f.id" mode="decimal" [maxFractionDigits]="2" [fluid]="true" />
              }
              @case ('date') {
                <label [for]="'custom-' + f.id" [id]="'custom-' + f.id + '-label'">{{ f.label }}</label>
                <p-datepicker [inputId]="'custom-' + f.id" [formControlName]="'' + f.id" dateFormat="mm/dd/yy" placeholder="MM/DD/YYYY" [showIcon]="true" [showButtonBar]="true" appendTo="body"
                  [keepInvalid]="true" [showOnFocus]="false" (onBlur)="readCustomDate(f.id, $event)"
                  [invalid]="!!customDateError(f.id)" [ariaLabelledBy]="'custom-' + f.id + '-label custom-' + f.id + '-error'" />
                @if (customDateError(f.id); as msg) {
                  <small class="error" [id]="'custom-' + f.id + '-error'">{{ msg }}</small>
                }
              }
              @default {
                <label [for]="'custom-' + f.id">{{ f.label }}</label>
                <input pInputText [id]="'custom-' + f.id" [formControlName]="'' + f.id" autocomplete="off" />
              }
            }
          </div>
        }
      </ng-container>
```

`src/app/job-panel/job-panel.css`:

```css
/* A Yes or No field: the box and its words on one line, the box big enough to hit. */
.check { display: flex; align-items: center; gap: 0.5rem; }
.check input { width: 1.25rem; height: 1.25rem; flex: none; }
```

`scripts/visual-check.mjs`: before the text-size loop, add four fields with the script's `sql()` helper and give the first DEMO job values; in the loop, with that job's panel open, screenshot it as `panel-custom-<size>.png` and assert the panel has no sideways scroll; at the end (where the DEMO rows are deleted) delete the fields again:

```js
await sql("INSERT OR IGNORE INTO custom_fields (label, type) VALUES ('Check colour', 'text'), ('Check posts', 'number'), ('Check inspection', 'date'), ('Check gate', 'yesno')", []);
// …in the loop, panel open; run with the script's own evaluate helper:
// (() => { const p = document.querySelector('app-job-panel .fields'); return p.scrollWidth <= p.clientWidth; })()
// …at the end:
await sql("DELETE FROM custom_fields WHERE label LIKE 'Check %'", []);
```

- [ ] **Step 4: Run the gate, then look**

Run: `npx ng test --no-watch && npx ng build && cd src-tauri && cargo test`
Expected: 311 Angular tests pass, 26 Rust tests pass.

Run the visual check. Look at `docs/screenshots/panel-custom-normal.png` and `panel-custom-extra-large.png`: four fields after Notes and before Attachments, each with a visible label, the Yes or No box with its words beside it, nothing cut off, Save still reachable.

**Done when:** the gate is green, the probe passes, and the two screenshots are described in the milestone report.

- [ ] **Step 5: Commit**

```bash
git add src/app/job-panel scripts/visual-check.mjs
git commit -m "feat: custom fields can be filled in on the side panel"
```

### Task 5: Search looks in custom fields

**Files:**
- Modify: `src/app/jobs/filters.ts`, `src/app/jobs/filters.spec.ts`
- Modify: `src/app/jobs/jobs.store.ts`, `src/app/jobs/jobs.store.spec.ts`

**Interfaces:**
- Consumes: `customText`, `CustomField`, `FieldsStore.fields`.
- Produces: `matchesSearch(row, query, fields?: CustomField[])`, `visibleRows(rows, filter, query, fields?: CustomField[])`.

- [ ] **Step 1: Write the failing tests**

`src/app/jobs/filters.spec.ts`:

```ts
  describe('custom fields', () => {
    const fields: CustomField[] = [
      { id: 1, label: 'Colour', type: 'text' },
      { id: 2, label: 'Posts', type: 'number' },
      { id: 3, label: 'Inspection', type: 'date' },
      { id: 4, label: 'Gate', type: 'yesno' },
    ];
    const row = toRows([makeJob({ custom: { '1': 'Bronze', '2': 14, '3': '2026-09-20', '4': true, '77': 'orphan' } })], '2026-09-30')[0];

    it('finds a job by its custom text, number or date', () => {
      expect(matchesSearch(row, 'bronze', fields)).toBe(true);
      expect(matchesSearch(row, '14', fields)).toBe(true);
      expect(matchesSearch(row, '09/20/2026', fields)).toBe(true);
      expect(matchesSearch(row, 'silver', fields)).toBe(false);
    });

    it('does not look in Yes or No fields, or in values whose field is gone', () => {
      expect(matchesSearch(row, 'yes', fields)).toBe(false);
      expect(matchesSearch(row, 'orphan', fields)).toBe(false);
      expect(matchesSearch(row, 'bronze')).toBe(false);
    });
  });
```

`src/app/jobs/jobs.store.spec.ts` (use the file's existing setup helper for the repository mock):

```ts
  it('searches in the custom fields that exist', async () => {
    // repo.list resolves [makeJob({ custom: { '1': 'Bronze' } })]
    TestBed.inject(FieldsStore).fields.set([{ id: 1, label: 'Colour', type: 'text' }]);
    await store.load();
    store.search.set('bronze');
    expect(store.visible().length).toBe(1);
    TestBed.inject(FieldsStore).fields.set([]);
    expect(store.visible().length).toBe(0);
  });
```

- [ ] **Step 2: Run and watch them fail**

Run: `npx ng test --no-watch` — Expected: 2 failed (the first custom-fields test and the store test; a third argument is ignored today), the rest pass.

- [ ] **Step 3: Implement**

`src/app/jobs/filters.ts`:

```ts
export function matchesSearch(row: JobRow, query: string, fields: CustomField[] = []): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  // Yes or No is left out: typing "no" would match almost every job.
  const custom = fields.filter((f) => f.type !== 'yesno').map((f) => customText(f, row.custom[f.id]));
  const text = [row.jobNumber, row.name, row.address, row.notes, formatPhone(row.phone), ...custom].join(' ').toLowerCase();
  if (text.includes(q)) return true;
  const qDigits = digitsOnly(q);
  return qDigits.length >= 3 && row.phone.includes(qDigits);
}

export function visibleRows(rows: JobRow[], filter: Filter, query: string, fields: CustomField[] = []): JobRow[] {
  return rows.filter((r) => matchesFilter(r, filter) && matchesSearch(r, query, fields));
}
```

`src/app/jobs/jobs.store.ts`: `private readonly fields = inject(FieldsStore);` and pass `this.fields.fields()` as the fourth argument in both `visible` and `hiddenMatches`.

- [ ] **Step 4: Run the gate**

Run: `npx ng test --no-watch && npx ng build && cd src-tauri && cargo test`
Expected: 314 Angular tests pass, 26 Rust tests pass.

**Done when:** the gate is green.

- [ ] **Step 5: Commit**

```bash
git add src/app/jobs/filters.ts src/app/jobs/filters.spec.ts src/app/jobs/jobs.store.ts src/app/jobs/jobs.store.spec.ts
git commit -m "feat: search looks in custom text, number and date fields"
```

**Milestone M4a stop.** Report: what changed, gate numbers, the Task 2 hand check, the two panel screenshots described. Suggest `/compact`. Wait for Donovan.

---

# M4b: columns and the Settings screen

### Task 6: The column list and where it is saved

**Files:**
- Create: `src/app/jobs/columns.ts`, `src/app/jobs/columns.spec.ts`
- Modify: `src/app/settings/settings.store.ts`, `src/app/settings/settings.store.spec.ts`
- Modify: `src/app/jobs/fields.store.ts`, `src/app/jobs/fields.store.spec.ts`
- Modify: `src/app/jobs/custom-fields.spec.ts`

**Interfaces:**
- Consumes: `CustomField`, `labelProblem`, `FieldsStore.fields`, `SettingsRepository.set`.
- Produces: `ColumnChoice { key: string; shown: boolean }`, `Column extends ColumnChoice { label: string; locked: boolean; field: CustomField | null }`, `BUILT_IN_COLUMNS`, `customKey(id)`, `resolveColumns(saved, fields)`, `moveColumn(columns, key, by)`, `toChoices(columns)`, `parseColumns(text)`; `SettingsStore.columns` signal and `setColumns(choices)`; `FieldsStore.columns` computed (`Column[]`).

- [ ] **Step 1: Write the failing tests**

`src/app/jobs/columns.spec.ts`:

```ts
import { BUILT_IN_COLUMNS, customKey, moveColumn, parseColumns, resolveColumns, toChoices } from './columns';
import { CustomField } from './custom-fields';

const colour: CustomField = { id: 1, label: 'Colour', type: 'text' };
const keys = (cols: { key: string }[]) => cols.map((c) => c.key);
const shown = (cols: { key: string; shown: boolean }[]) => cols.filter((c) => c.shown).map((c) => c.key);

describe('columns', () => {
  it('starts with the usual eight, Days in shop last, and the rest unticked', () => {
    const cols = resolveColumns([], [colour]);
    expect(shown(cols)).toEqual(['done', 'jobNumber', 'name', 'phone', 'address', 'productionDate', 'priceCents', 'days']);
    expect(keys(cols)).toEqual(['done', 'jobNumber', 'name', 'phone', 'address', 'productionDate', 'priceCents', 'signOffDate', 'notes', 'custom:1', 'days']);
    expect(cols.filter((c) => c.locked).map((c) => c.key)).toEqual(['done', 'jobNumber', 'name', 'days']);
    expect(cols.find((c) => c.key === 'custom:1')).toMatchObject({ label: 'Colour', shown: false, field: colour });
  });

  it('keeps the saved order and ticks', () => {
    const saved = [{ key: 'days', shown: true }, { key: 'custom:1', shown: true }, { key: 'phone', shown: false }];
    const cols = resolveColumns(saved, [colour]);
    expect(keys(cols).slice(0, 3)).toEqual(['days', 'custom:1', 'phone']);
    expect(cols[1].shown).toBe(true);
    expect(cols[2].shown).toBe(false);
    // Everything the saved layout does not mention goes just before Days.
    expect(keys(cols)[0]).toBe('days');
    expect(keys(cols).length).toBe(BUILT_IN_COLUMNS.length + 1);
  });

  it('puts a column the saved layout does not know just before Days in shop', () => {
    const saved = toChoices(resolveColumns([], []));
    const cols = resolveColumns(saved, [colour]);
    expect(keys(cols).slice(-2)).toEqual(['custom:1', 'days']);
  });

  it('never hides a locked column, and ignores keys it does not know or sees twice', () => {
    const saved = [{ key: 'name', shown: false }, { key: 'custom:99', shown: true }, { key: 'name', shown: true }, { key: 'phone', shown: true }];
    const cols = resolveColumns(saved, []);
    expect(cols[0]).toMatchObject({ key: 'name', shown: true });
    expect(keys(cols)).not.toContain('custom:99');
    expect(keys(cols).filter((k) => k === 'name').length).toBe(1);
    expect(keys(cols).at(-1)).toBe('days');
  });

  it('moves a column one place, and not past either end', () => {
    const cols = resolveColumns([], []);
    expect(keys(moveColumn(cols, 'phone', -1)).slice(2, 4)).toEqual(['phone', 'name']);
    expect(keys(moveColumn(cols, 'phone', 1)).slice(3, 5)).toEqual(['address', 'phone']);
    expect(moveColumn(cols, 'done', -1)).toEqual(cols);
    expect(moveColumn(cols, 'days', 1)).toEqual(cols);
    expect(moveColumn(cols, 'nope', 1)).toEqual(cols);
  });

  it('falls back to the usual layout when the saved one cannot be read', () => {
    for (const bad of [undefined, '', 'not json', '{}', '[1, "a", null]', '[{"key":5,"shown":true}]']) {
      expect(parseColumns(bad)).toEqual([]);
    }
    expect(parseColumns('[{"key":"phone","shown":false,"extra":1},{"key":"days"}]')).toEqual([{ key: 'phone', shown: false }]);
    expect(customKey(7)).toBe('custom:7');
  });
});
```

`src/app/jobs/custom-fields.spec.ts`:

```ts
  it('refuses the name of every built-in column', () => {
    for (const c of BUILT_IN_COLUMNS) {
      expect(labelProblem(c.label.toUpperCase(), []), c.label).toContain('RailBoard already has a field called');
    }
  });
```

`src/app/settings/settings.store.spec.ts` (with the file's `setup(saved)` helper):

```ts
  it('reads the saved columns, and none when they are damaged', async () => {
    const a = setup({ columns: '[{"key":"phone","shown":false}]' });
    await a.store.load();
    expect(a.store.columns()).toEqual([{ key: 'phone', shown: false }]);
    TestBed.resetTestingModule();
    const b = setup({ columns: '{{{' });
    await b.store.load();
    expect(b.store.columns()).toEqual([]);
  });

  it('saves the columns as one setting', async () => {
    const { store, repo } = setup({});
    await store.setColumns([{ key: 'days', shown: true }]);
    expect(store.columns()).toEqual([{ key: 'days', shown: true }]);
    expect(repo.set).toHaveBeenCalledWith('columns', '[{"key":"days","shown":true}]');
  });
```

(If `setup` names its return values differently, use its names; do not change the helper.)

`src/app/jobs/fields.store.spec.ts`: add `{ provide: SettingsRepository, useValue: { all: vi.fn(async () => ({})), set: vi.fn(async () => {}) } }` to the providers and:

```ts
  it('lists the columns from the saved layout and the fields', async () => {
    const { store } = setup();
    await store.load();
    await TestBed.inject(SettingsStore).setColumns([{ key: 'custom:1', shown: true }]);
    expect(store.columns()[0]).toMatchObject({ key: 'custom:1', label: 'Colour', shown: true });
    expect(store.columns().at(-1)!.key).toBe('days');
  });
```

- [ ] **Step 2: Run and watch them fail**

Run: `npx ng test --no-watch` — Expected: compile errors (`./columns` does not exist; `columns`, `setColumns` missing on the stores).

- [ ] **Step 3: Implement**

`src/app/jobs/columns.ts`:

```ts
import { CustomField } from './custom-fields';

/** What is saved: the order of the list, and which rows are ticked. */
export interface ColumnChoice {
  key: string;
  shown: boolean;
}

export interface Column extends ColumnChoice {
  label: string;
  /** Always shown: the table makes no sense without it. It can still be moved. */
  locked: boolean;
  /** Set for one of Dad's own fields. */
  field: CustomField | null;
}

/** The usual layout (spec §4): this order, these ticks. Reset goes back to it. */
export const BUILT_IN_COLUMNS: readonly Omit<Column, 'field'>[] = [
  { key: 'done', label: 'Done', shown: true, locked: true },
  { key: 'jobNumber', label: 'Job #', shown: true, locked: true },
  { key: 'name', label: 'Name', shown: true, locked: true },
  { key: 'phone', label: 'Phone', shown: true, locked: false },
  { key: 'address', label: 'Address', shown: true, locked: false },
  { key: 'productionDate', label: 'Production', shown: true, locked: false },
  { key: 'priceCents', label: 'Price', shown: true, locked: false },
  { key: 'signOffDate', label: 'Sign-off date', shown: false, locked: false },
  { key: 'notes', label: 'Notes', shown: false, locked: false },
  { key: 'days', label: 'Days in shop', shown: true, locked: true },
];

export const customKey = (id: number): string => `custom:${id}`;

/** The saved layout laid over what exists today. Anything it does not mention goes just before Days in shop. */
export function resolveColumns(saved: ColumnChoice[], fields: CustomField[]): Column[] {
  const known = new Map<string, Column>([
    ...BUILT_IN_COLUMNS.map((c) => [c.key, { ...c, field: null }] as const),
    ...fields.map((f) => [customKey(f.id), { key: customKey(f.id), label: f.label, shown: false, locked: false, field: f }] as const),
  ]);
  const out: Column[] = [];
  for (const s of saved) {
    const c = known.get(s.key);
    if (!c) continue; // a removed field, or a key seen twice
    known.delete(s.key);
    out.push({ ...c, shown: c.locked || s.shown });
  }
  const rest = [...known.values()];
  const at = out.findIndex((c) => c.key === 'days');
  if (at >= 0) out.splice(at, 0, ...rest);
  else out.push(...rest.filter((c) => c.key !== 'days'), known.get('days')!);
  return out;
}

/** One place up (-1) or down (1). Past either end, or an unknown key: unchanged. */
export function moveColumn(columns: Column[], key: string, by: -1 | 1): Column[] {
  const from = columns.findIndex((c) => c.key === key);
  const to = from + by;
  if (from < 0 || to < 0 || to >= columns.length) return columns;
  const out = [...columns];
  [out[from], out[to]] = [out[to], out[from]];
  return out;
}

export function toChoices(columns: Column[]): ColumnChoice[] {
  return columns.map(({ key, shown }) => ({ key, shown }));
}

/** The saved setting. Anything unreadable is dropped, so a damaged setting means the usual layout, not a broken table. */
export function parseColumns(text: string | undefined): ColumnChoice[] {
  try {
    const value: unknown = JSON.parse(text ?? '');
    if (!Array.isArray(value)) return [];
    return value
      .filter((c): c is ColumnChoice => c !== null && typeof c === 'object' && typeof c.key === 'string' && typeof c.shown === 'boolean')
      .map(({ key, shown }) => ({ key, shown }));
  } catch {
    return [];
  }
}
```

`src/app/settings/settings.store.ts`:

```ts
  /** The saved column layout; empty = the usual one. */
  readonly columns = signal<ColumnChoice[]>([]);
```

in `load()`: `this.columns.set(parseColumns(saved['columns']));` and:

```ts
  async setColumns(choices: ColumnChoice[]): Promise<void> {
    await this.repo.set('columns', JSON.stringify(choices));
    this.columns.set(choices);
  }
```

(Save first, then show: a failed save must not leave the table showing a layout that is gone on the next launch.)

`src/app/jobs/fields.store.ts`:

```ts
  private readonly settings = inject(SettingsStore);
  /** Every column there is, in Dad's order, ticked or not. */
  readonly columns = computed(() => resolveColumns(this.settings.columns(), this.fields()));
```

`BUILT_IN_LABELS` in `custom-fields.ts` already holds every column label; the new test keeps the two lists from drifting apart.

- [ ] **Step 4: Run the gate**

Run: `npx ng test --no-watch && npx ng build && cd src-tauri && cargo test`
Expected: 324 Angular tests pass, 26 Rust tests pass.

**Done when:** the gate is green.

- [ ] **Step 5: Commit**

```bash
git add src/app/jobs/columns.ts src/app/jobs/columns.spec.ts src/app/jobs/custom-fields.spec.ts src/app/jobs/fields.store.ts src/app/jobs/fields.store.spec.ts src/app/settings/settings.store.ts src/app/settings/settings.store.spec.ts
git commit -m "feat: a saved column layout, laid over the built-in columns and custom fields"
```

### Task 7: The table follows the column list

**Files:**
- Modify: `src/app/job-table/job-table.ts`, `job-table.html`, `job-table.css`, `job-table.spec.ts`
- Modify: `src/app/app.html` (the `<app-job-table>` tag, L78–85)
- Modify: `scripts/visual-check.mjs`

**Interfaces:**
- Consumes: `Column`, `resolveColumns`, `customText`, `FieldsStore.columns`.
- Produces: `JobTable` input `columns: Column[]` (default: the usual layout, so every existing table test keeps passing untouched).

- [ ] **Step 1: Write the failing tests**

`src/app/job-table/job-table.spec.ts`. Add a helper beside `render` and these tests:

```ts
  const FIELDS: CustomField[] = [
    { id: 1, label: 'Colour', type: 'text' },
    { id: 2, label: 'Posts', type: 'number' },
    { id: 4, label: 'Gate', type: 'yesno' },
  ];
  const tick = (...ticked: string[]) => resolveColumns([], FIELDS).map((c) => ({ ...c, shown: c.shown || ticked.includes(c.key) }));

  async function renderWith(columns: Column[], jobs = [makeJob()]) {
    const fixture = TestBed.createComponent(JobTable);
    fixture.componentRef.setInput('rows', toRows(jobs, '2026-09-30'));
    fixture.componentRef.setInput('columns', columns);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    const heads = () => [...el.querySelectorAll('thead th')].map((th) => th.textContent!.trim());
    const cells = (row = 0) => [...el.querySelectorAll('tr.job-row')[row].querySelectorAll('td')];
    return { fixture, el, heads, cells };
  }

  it('shows the usual eight columns when nothing is chosen', async () => {
    const el: HTMLElement = (await render()).nativeElement;
    expect([...el.querySelectorAll('thead th')].map((th) => th.textContent!.trim())).toEqual(['Done', 'Job #', 'Name', 'Phone', 'Address', 'Production', 'Price', 'Days in shop']);
  });

  it('shows the ticked columns in the chosen order', async () => {
    const columns = moveColumn(tick('signOffDate', 'notes', 'custom:1', 'custom:4'), 'phone', -1);
    const job = makeJob({ signOffDate: '2026-09-01', notes: 'Call before delivery', custom: { '1': 'Bronze', '4': true } });
    const { heads, cells } = await renderWith(columns, [job]);
    expect(heads()).toEqual(['Done', 'Job #', 'Phone', 'Name', 'Address', 'Production', 'Price', 'Sign-off date', 'Notes', 'Colour', 'Gate', 'Days in shop']);
    const text = cells().map((td) => td.textContent!.trim());
    expect(text[7]).toBe('09/01/2026');
    expect(text[8]).toBe('Call before delivery');
    expect(text[9]).toBe('Bronze');
    expect(text[10]).toBe('Yes');
    expect(cells().length).toBe(12);
  });

  it('leaves out a column that is not ticked, and its small line under the name', async () => {
    const columns = tick().map((c) => (c.key === 'phone' ? { ...c, shown: false } : c));
    const { el, heads } = await renderWith(columns);
    expect(heads()).not.toContain('Phone');
    expect(el.querySelector('.sub-phone')).toBeNull();
    expect(el.querySelector('.sub-address')).not.toBeNull();
    expect(el.textContent).not.toContain('(908) 555-1234');
  });

  it('sorts a custom number column as numbers', async () => {
    const jobs = [
      makeJob({ id: 1, jobNumber: 'TEN', custom: { '2': 10 } }),
      makeJob({ id: 2, jobNumber: 'NINE', custom: { '2': 9 } }),
      makeJob({ id: 3, jobNumber: 'NONE' }),
    ];
    const { fixture, el } = await renderWith(tick('custom:2'), jobs);
    const head = [...el.querySelectorAll<HTMLElement>('thead th')].find((th) => th.textContent!.includes('Posts'))!;
    head.click();
    await fixture.whenStable();
    const order = () => [...el.querySelectorAll<HTMLElement>('tr.job-row')].map((r) => r.dataset['job']);
    expect(order()).toEqual(['NONE', 'NINE', 'TEN']);
    head.click();
    await fixture.whenStable();
    expect(order()).toEqual(['TEN', 'NINE', 'NONE']);
  });

  it('keeps Days in shop pinned to the right edge only while it is the last column', async () => {
    const last = await renderWith(tick('custom:1'));
    expect(last.el.querySelector('thead th:last-child')!.classList).toContain('pin-right');
    expect(last.cells().at(-1)!.classList).toContain('pin-right');
    expect(last.cells().at(-1)!.querySelector('.days-num')).not.toBeNull();
    TestBed.resetTestingModule();
    const moved = await renderWith(moveColumn(tick('custom:1'), 'days', -1));
    expect(moved.el.querySelector('.pin-right')).toBeNull();
  });

  it('stretches the empty message across however many columns are shown', async () => {
    const { el } = await renderWith(tick('notes', 'custom:1'), []);
    expect(el.querySelector('td.empty')!.getAttribute('colspan')).toBe('10');
  });
```

If the formatted phone in `format.ts` is not `(908) 555-1234`, use `formatPhone('9085551234')` in that expectation.

- [ ] **Step 2: Run and watch them fail**

Run: `npx ng test --no-watch` — Expected: the first new test passes (it pins today's behaviour so the rewrite cannot change it); the other five fail (`columns` is not an input of `JobTable`).

- [ ] **Step 3: Implement**

`src/app/job-table/job-table.ts`:

```ts
  /** Every column in Dad's order; the table shows the ticked ones. Default: the usual layout. */
  readonly columns = input<Column[]>(resolveColumns([], []));
  protected readonly shown = computed(() => this.columns().filter((c) => c.shown));
  /** For the small phone and address lines under the name. */
  protected readonly shownKeys = computed(() => new Set(this.shown().map((c) => c.key)));
  protected readonly customText = customText;
```

`src/app/job-table/job-table.html`: the header row, the body cells and the empty row become (the hint block, the `<p-table>` tag and the `<tr class="job-row" …>` tag stay as they are):

```html
  <ng-template #header>
    <tr>
      @for (c of shown(); track c.key) {
        @switch (c.key) {
          @case ('done') { <th scope="col" class="done-col">Done</th> }
          @case ('jobNumber') { <th scope="col" pSortableColumn="jobNumber">Job # <p-sortIcon field="jobNumber" /></th> }
          @case ('name') { <th scope="col" pSortableColumn="name" class="name-col">Name <p-sortIcon field="name" /></th> }
          @case ('phone') { <th scope="col" class="col-phone">Phone</th> }
          @case ('address') { <th scope="col" pSortableColumn="address" class="address-col col-address">Address <p-sortIcon field="address" /></th> }
          @case ('productionDate') { <th scope="col" pSortableColumn="productionDate">Production <p-sortIcon field="productionDate" /></th> }
          @case ('priceCents') { <th scope="col" pSortableColumn="priceCents" class="num col-price">Price <p-sortIcon field="priceCents" /></th> }
          @case ('signOffDate') { <th scope="col" pSortableColumn="signOffDate">Sign-off date <p-sortIcon field="signOffDate" /></th> }
          @case ('notes') { <th scope="col" class="extra-col">Notes</th> }
          @case ('days') { <th scope="col" pSortableColumn="days" [class.pin-right]="$last">Days in shop <p-sortIcon field="days" /></th> }
          @default {
            <!-- One of Dad's own fields. The sort field is a path into the row: custom.<id>. -->
            <th scope="col" class="extra-col" [class.num]="c.field?.type === 'number'" [pSortableColumn]="'custom.' + c.field?.id">{{ c.label }} <p-sortIcon [field]="'custom.' + c.field?.id" /></th>
          }
        }
      }
    </tr>
  </ng-template>
  <ng-template #body let-row>
    <tr
      class="job-row"
      [attr.data-job]="row.jobNumber"
      [class.selected]="row.id === selectedId()"
      [class.done]="row.status === 'done'"
      (click)="rowOpen.emit(row)"
    >
      @for (c of shown(); track c.key) {
        @switch (c.key) {
          @case ('done') {
            <!-- The cell owns the click, so a near-miss still counts; the checkbox's own click bubbles here. -->
            <td class="done-col" (click)="toggleDone($event, row)">
              <input type="checkbox" class="done-box" [checked]="row.status === 'done'" [attr.aria-label]="'Job ' + row.jobNumber + ' done'" />
            </td>
          }
          @case ('jobNumber') { <td class="strong job-num">{{ row.jobNumber }}</td> }
          @case ('name') {
            <td>
              <!-- The button's click bubbles to the row, which emits once. -->
              <button type="button" class="name-btn"><span class="clamp strong" [title]="row.name">{{ row.name }}</span></button>
              @if (row.phone && shownKeys().has('phone')) {
                <span class="sub sub-phone">{{ formatPhone(row.phone) }}</span>
              }
              @if (row.address && shownKeys().has('address')) {
                <span class="sub sub-address clamp" [title]="row.address">{{ row.address }}</span>
              }
            </td>
          }
          @case ('phone') { <td class="col-phone nowrap">{{ formatPhone(row.phone) }}</td> }
          @case ('address') { <td class="col-address"><span class="clamp" [title]="row.address">{{ row.address }}</span></td> }
          @case ('productionDate') { <td class="nowrap">{{ formatDate(row.productionDate) }}</td> }
          @case ('priceCents') { <td class="col-price num">{{ formatPrice(row.priceCents) }}</td> }
          @case ('signOffDate') { <td class="nowrap">{{ row.signOffDate ? formatDate(row.signOffDate) : '' }}</td> }
          @case ('notes') { <td class="extra-col"><span class="clamp one-line" [title]="row.notes">{{ row.notes }}</span></td> }
          @case ('days') {
            <td [class.pin-right]="$last">
              <span class="days-pill" [attr.data-level]="row.level ?? 'done'">
                @if (row.days !== null) {
                  <strong class="days-num">{{ row.days }}</strong>
                }
                <span class="days-label">{{ levelText(row) }}</span>
              </span>
            </td>
          }
          @default {
            <td class="extra-col" [class.num]="c.field?.type === 'number'">{{ customText(c.field!, row.custom[c.field!.id]) }}</td>
          }
        }
      }
    </tr>
  </ng-template>
  <ng-template #emptymessage>
    <tr>
      <td [attr.colspan]="shown().length" class="empty">{{ emptyText() }}</td>
    </tr>
  </ng-template>
```

`src/app/job-table/job-table.css`, after the `.sub-address` rule:

```css
/* Columns Dad ticked himself never fold away; they keep a readable width and the table scrolls sideways. */
.extra-col { min-width: 8rem; }
.one-line { -webkit-line-clamp: 1; }
/* Days in shop stays in view while the table scrolls sideways (only when it is the last column). */
td.pin-right, th.pin-right { position: sticky; right: 0; }
th.pin-right { z-index: 2; }
td.pin-right { background: #fff; }
.job-row:hover td.pin-right { background: var(--p-datatable-row-hover-background, #f1f5f9); }
.job-row:has(.name-btn:focus-visible) td.pin-right { background: #eff6ff; }
.job-row.selected td.pin-right { background: #dbeafe; }
```

The comment above the container queries ("Days in shop never folds, so it must never be pushed off-screen") stays true and stays.

`src/app/app.html`: add `[columns]="fields.columns()"` to `<app-job-table …>`.

`scripts/visual-check.mjs`, inside the text-size loop after the existing table checks (the existing "table must never scroll sideways" check stays, and runs with the usual columns):

```js
  // M4: many columns ticked. The table may scroll sideways now; Days in shop must stay in view.
  const many = ['done', 'jobNumber', 'name', 'phone', 'address', 'productionDate', 'priceCents', 'signOffDate', 'notes'].map((key) => ({ key, shown: true }));
  await sql("INSERT INTO settings (key, value) VALUES ('columns', $1) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [JSON.stringify(many)]);
  await page.reload();
  await page.waitForSelector('tr.job-row');
  const pinned = await page.evaluate(() => {
    const box = document.querySelector('.p-datatable-table-container').getBoundingClientRect();
    const days = document.querySelector('tr.job-row td.pin-right').getBoundingClientRect();
    const num = document.querySelector('tr.job-row .days-num');
    return { inView: days.right <= box.right + 1 && days.left >= box.left, numPx: parseFloat(getComputedStyle(num).fontSize), bodyPx: parseFloat(getComputedStyle(document.body).fontSize) };
  });
  if (!pinned.inView) throw new Error(`Days in shop is not in view with many columns at ${size}`);
  if (pinned.numPx < pinned.bodyPx * 1.4) throw new Error(`The Days number is no longer big at ${size}`);
  await page.hover('tr.job-row');
  await page.screenshot({ path: `${OUT}/m4-many-columns-${size}.png` });
  await sql("DELETE FROM settings WHERE key = 'columns'");
```

Before the loop, read and remember any saved `columns` value and put it back after the loop, exactly as the script already does for `textSize` (L103 and L138–139).

- [ ] **Step 4: Run the gate, then look**

Run: `npx ng test --no-watch && npx ng build && cd src-tauri && cargo test`
Expected: 330 Angular tests pass, 26 Rust tests pass.

Run the visual check. In `m4-many-columns-normal.png` and `m4-many-columns-extra-large.png`: the Days pill sits at the right edge with a solid background (no text showing through from the column scrolling under it), the hovered row's pinned cell has the same colour as the rest of the hovered row, and the big number is as big as before. If the hover colour does not match, read the real value with `getComputedStyle` in the probe and use that token; do not guess a second time.

**Done when:** the gate is green, both probes pass at every text size, and the screenshots are described in the milestone report.

- [ ] **Step 5: Commit**

```bash
git add src/app/job-table src/app/app.html scripts/visual-check.mjs
git commit -m "feat: the table shows the chosen columns in the chosen order"
```

### Task 8: Settings: the Columns and fields screen (tick, move, reset)

**Files:**
- Modify: `src/app/settings/settings-dialog.ts`, `settings-dialog.html`, `settings-dialog.css`, `settings-dialog.spec.ts`
- Modify: `scripts/visual-check.mjs`

**Interfaces:**
- Consumes: `FieldsStore.columns`, `SettingsStore.setColumns`, `moveColumn`, `toChoices`, `Column`, `FIELD_TYPES`, `ConfirmationService` (the app's one `<p-confirmdialog />`, `app.html` L116, shows it).
- Produces: in `SettingsDialog`: `columnsView` signal, `openColumns()`, `backToSettings()`, `setShown(key, shown)`, `move(column, by)`, `askReset()`, `announce` signal, private `saveColumns(columns): Promise<boolean>`. Rows carry `data-column="<key>"`.

- [ ] **Step 1: Write the failing tests**

`src/app/settings/settings-dialog.spec.ts`. In `render`: add `fieldsRepo` to the mocks and to what `arrange` receives and what `render` returns, provide it and `ConfirmationService`, and load the fields:

```ts
    const fieldsRepo = {
      list: vi.fn(async (): Promise<CustomField[]> => [{ id: 1, label: 'Colour', type: 'text' }]),
      add: vi.fn(async (_label: string, _type: FieldType) => {}),
      rename: vi.fn(async (_id: number, _label: string) => {}),
      countUsed: vi.fn(async (_id: number) => 0),
      remove: vi.fn(async (_id: number) => {}),
    };
    // providers: …, ConfirmationService, { provide: CustomFieldsRepository, useValue: fieldsRepo }
    // after SettingsStore.load(): await TestBed.inject(FieldsStore).load();
```

and these helpers and tests:

```ts
  const rowOf = (key: string) => document.querySelector<HTMLElement>(`.p-dialog li[data-column="${key}"]`)!;
  const rowButton = (key: string, label: string) => [...rowOf(key).querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent!.includes(label))!;
  const order = () => [...document.querySelectorAll<HTMLElement>('.p-dialog li[data-column]')].map((li) => li.dataset['column']);
  const savedColumns = (settingsRepo: Mocks['settingsRepo']) => JSON.parse(settingsRepo.set.mock.calls.filter((c) => c[0] === 'columns').at(-1)![1]) as ColumnChoice[];

  describe('Columns and fields', () => {
    it('opens from Settings with the cursor on its heading, and goes back to the button that opened it', async () => {
      const { click, body } = await render();
      await click('Change columns');
      expect(body()).toContain('Columns and fields');
      expect(body()).not.toContain('Text size');
      await vi.waitFor(() => expect(document.activeElement!.id).toBe('columns-title'));
      await click('Back to Settings');
      expect(body()).toContain('Text size');
      await vi.waitFor(() => expect(document.activeElement!.textContent).toContain('Change columns'));
    });

    it('lists every column in order, says which are always shown, and names the kind of a custom field', async () => {
      const { click } = await render();
      await click('Change columns');
      expect(order()).toEqual(['done', 'jobNumber', 'name', 'phone', 'address', 'productionDate', 'priceCents', 'signOffDate', 'notes', 'custom:1', 'days']);
      const name = rowOf('name');
      expect(name.querySelector<HTMLInputElement>('input[type="checkbox"]')!.checked).toBe(true);
      expect(name.querySelector<HTMLInputElement>('input[type="checkbox"]')!.disabled).toBe(true);
      expect(name.textContent).toContain('Always shown');
      expect(rowOf('custom:1').textContent).toContain('Your field: Text');
      expect(rowOf('custom:1').querySelector<HTMLInputElement>('input[type="checkbox"]')!.checked).toBe(false);
      expect(rowButton('done', 'Move up').disabled).toBe(true);
      expect(rowButton('days', 'Move down').disabled).toBe(true);
      expect(rowButton('phone', 'Move up').getAttribute('aria-label')).toBe('Move up, Phone');
    });

    it('saves a tick at once', async () => {
      const { click, fixture, settingsRepo } = await render();
      await click('Change columns');
      const box = rowOf('notes').querySelector<HTMLInputElement>('input[type="checkbox"]')!;
      box.checked = true;
      box.dispatchEvent(new Event('change'));
      await fixture.whenStable();
      expect(savedColumns(settingsRepo).find((c) => c.key === 'notes')).toEqual({ key: 'notes', shown: true });
    });

    it('moves a column, keeps the cursor on the button, and says where the column is now', async () => {
      const { click, fixture, settingsRepo } = await render();
      await click('Change columns');
      rowButton('phone', 'Move up').click();
      await fixture.whenStable();
      expect(order().slice(2, 4)).toEqual(['phone', 'name']);
      expect(savedColumns(settingsRepo).map((c) => c.key).slice(2, 4)).toEqual(['phone', 'name']);
      expect(document.querySelector('.p-dialog [role="status"].sr-only')!.textContent).toContain('Phone moved up. 3 of 11.');
      await vi.waitFor(() => expect(document.activeElement).toBe(rowButton('phone', 'Move up')));
    });

    it('moves the cursor to the other button when a column reaches the top', async () => {
      const { click, fixture } = await render();
      await click('Change columns');
      rowButton('jobNumber', 'Move up').click();
      await fixture.whenStable();
      expect(rowButton('jobNumber', 'Move up').disabled).toBe(true);
      await vi.waitFor(() => expect(document.activeElement).toBe(rowButton('jobNumber', 'Move down')));
    });

    it('goes back to the usual layout only after a yes, and keeps the fields', async () => {
      const { click, fixture, settingsRepo, fieldsRepo } = await render(({ settingsRepo }) => {
        settingsRepo.all.mockResolvedValue({ columns: '[{"key":"days","shown":true},{"key":"phone","shown":false}]' });
      });
      const confirm = vi.spyOn(TestBed.inject(ConfirmationService), 'confirm');
      await click('Change columns');
      expect(order()[0]).toBe('days');
      confirm.mockImplementationOnce(() => TestBed.inject(ConfirmationService));
      await click('Reset to the usual layout');
      expect(settingsRepo.set).not.toHaveBeenCalledWith('columns', expect.anything());
      expect(confirm.mock.calls[0][0].message).toContain('Your own fields and everything typed in them stay.');
      confirm.mockImplementationOnce((c) => { c.accept!(); return TestBed.inject(ConfirmationService); });
      await click('Reset to the usual layout');
      await fixture.whenStable();
      expect(settingsRepo.set).toHaveBeenCalledWith('columns', '[]');
      expect(order().at(-1)).toBe('days');
      expect(order()).toContain('custom:1');
      expect(fieldsRepo.remove).not.toHaveBeenCalled();
    });

    it('says so, and leaves the list alone, when a change cannot be saved', async () => {
      const { click, fixture, add } = await render(({ settingsRepo }) => {
        settingsRepo.set.mockRejectedValue('disk full');
      });
      await click('Change columns');
      rowButton('phone', 'Move up').click();
      await fixture.whenStable();
      expect(order().slice(2, 4)).toEqual(['name', 'phone']);
      expect(add).toHaveBeenCalledWith(expect.objectContaining({ summary: 'Could not save the columns' }));
    });

    it('opens on the Settings page the next time, not on the columns', async () => {
      const { click, fixture, body } = await render();
      await click('Change columns');
      fixture.componentInstance['onHide']();
      await fixture.whenStable();
      expect(body()).toContain('Text size');
    });
  });
```

- [ ] **Step 2: Run and watch them fail**

Run: `npx ng test --no-watch` — Expected: 8 failed (no "Change columns" button), the rest pass.

- [ ] **Step 3: Implement**

`src/app/settings/settings-dialog.ts`:

```ts
  protected readonly fields = inject(FieldsStore);
  private readonly confirmation = inject(ConfirmationService);
  protected readonly fieldTypes = FIELD_TYPES;

  /** True = the dialog shows Columns and fields instead of the Settings page. */
  protected readonly columnsView = signal(false);
  /** Read out politely after a change that the eye can see but a screen reader cannot. */
  protected readonly announce = signal('');
  private readonly columnsButton = viewChild('columnsButton', { read: ElementRef<HTMLElement> });

  protected openColumns(): void {
    this.announce.set('');
    this.columnsView.set(true);
    afterNextRender(() => document.getElementById('columns-title')?.focus(), { injector: this.injector });
  }

  /** Back to Settings, with the keyboard on the button that opened the screen. */
  protected backToSettings(): void {
    this.columnsView.set(false);
    afterNextRender(() => this.columnsButton()?.nativeElement.querySelector('button')?.focus(), { injector: this.injector });
  }

  /** Changes are saved as they are made; false = it could not be saved and nothing changed. */
  private async saveColumns(columns: Column[]): Promise<boolean> {
    try {
      await this.settings.setColumns(toChoices(columns));
      return true;
    } catch (e) {
      this.messages.add(errorToast('Could not save the columns', e));
      return false;
    }
  }

  protected async setShown(key: string, shown: boolean): Promise<void> {
    await this.saveColumns(this.fields.columns().map((c) => (c.key === key ? { ...c, shown } : c)));
  }

  protected async move(column: Column, by: -1 | 1): Promise<void> {
    const moved = moveColumn(this.fields.columns(), column.key, by);
    if (!(await this.saveColumns(moved))) return;
    const at = moved.findIndex((c) => c.key === column.key);
    this.announce.set(`${column.label} moved ${by < 0 ? 'up' : 'down'}. ${at + 1} of ${moved.length}.`);
    // The cursor stays on the button that was pressed; at either end that button is off, so it goes to the other one.
    afterNextRender(
      () => {
        const row = document.querySelector(`li[data-column="${column.key}"]`);
        const pressed = row?.querySelector<HTMLButtonElement>(by < 0 ? '.move-up button' : '.move-down button');
        const other = row?.querySelector<HTMLButtonElement>(by < 0 ? '.move-down button' : '.move-up button');
        (pressed && !pressed.disabled ? pressed : other)?.focus();
      },
      { injector: this.injector },
    );
  }

  protected askReset(): void {
    this.confirmation.confirm({
      header: 'Reset to the usual layout?',
      message: 'The table goes back to the usual columns in the usual order. Your own fields and everything typed in them stay.',
      icon: 'pi pi-refresh',
      acceptButtonProps: { label: 'Reset the layout' },
      rejectButtonProps: { label: 'Keep my layout', severity: 'secondary', outlined: true },
      accept: async () => {
        if (!(await this.saveColumns([]))) return;
        this.announce.set('The table is back to the usual layout.');
        afterNextRender(() => document.getElementById('columns-title')?.focus(), { injector: this.injector });
      },
    });
  }
```

`onHide()` gains `this.columnsView.set(false);`. The `imports` array stays as it is.

`src/app/settings/settings-dialog.html`. The `} @else {` on L56 becomes an `@else if` branch followed by the existing `@else`:

```html
  } @else if (columnsView()) {
    <section aria-labelledby="columns-title">
      <h3 id="columns-title" tabindex="-1">Columns and fields</h3>
      <p class="hint">Tick what the table shows. Move up puts a column further left. Changes are saved as you make them.</p>
      <ul class="columns">
        @for (c of fields.columns(); track c.key) {
          <li [attr.data-column]="c.key">
            <label class="column-name">
              <input type="checkbox" [checked]="c.shown" [disabled]="c.locked" (change)="setShown(c.key, $any($event.target).checked)" />
              <span>
                <span class="column-label">{{ c.label }}</span>
                @if (c.locked) {
                  <span class="column-note">Always shown</span>
                } @else if (c.field; as f) {
                  <span class="column-note">Your field: {{ fieldTypes[f.type] }}</span>
                }
              </span>
            </label>
            <span class="column-actions">
              <p-button class="move-up" label="Move up" icon="pi pi-arrow-up" [outlined]="true" [disabled]="$first" [ariaLabel]="'Move up, ' + c.label" (onClick)="move(c, -1)" />
              <p-button class="move-down" label="Move down" icon="pi pi-arrow-down" [outlined]="true" [disabled]="$last" [ariaLabel]="'Move down, ' + c.label" (onClick)="move(c, 1)" />
            </span>
          </li>
        }
      </ul>
      <p class="sr-only" role="status">{{ announce() }}</p>
      <div class="actions">
        <p-button label="Back to Settings" icon="pi pi-arrow-left" (onClick)="backToSettings()" />
        <p-button label="Reset to the usual layout" icon="pi pi-refresh" [outlined]="true" (onClick)="askReset()" />
      </div>
    </section>
  } @else {
```

and in the main view, between the Boss's email section and Backups:

```html
    <section aria-labelledby="columns-section-title">
      <h3 id="columns-section-title">Columns and fields</h3>
      <p>Choose what the table shows and in what order, and add your own fields to a job.</p>
      <p-button #columnsButton label="Change columns…" icon="pi pi-table" [outlined]="true" (onClick)="openColumns()" />
    </section>
```

`src/app/settings/settings-dialog.css`:

```css
/* One row per column: name on the left, its buttons on the right; the buttons drop under the name when there is no room. */
.columns { list-style: none; margin: 0 0 1rem; padding: 0; }
.columns li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem 1rem; padding: 0.5rem 0; border-bottom: 1px solid var(--rb-border); }
.column-name { display: inline-flex; align-items: center; gap: 0.75rem; min-height: 2.75rem; flex: 1 1 12rem; cursor: pointer; }
.column-name input { width: 1.5rem; height: 1.5rem; flex: none; accent-color: var(--rb-accent); }
.column-name input:focus-visible { outline: 3px solid var(--rb-focus); outline-offset: 2px; }
.column-label { display: block; font-weight: 600; overflow-wrap: anywhere; }
.column-note { display: block; color: var(--rb-muted); font-size: 0.95rem; }
.column-actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
.actions { flex-wrap: wrap; }
```

`.sr-only` is already in the global `src/styles.css` (L27); use it as it is.

`scripts/visual-check.mjs`: in the text-size loop, after the Settings screenshot (L134), click "Change columns…", screenshot `m4-columns-<size>.png`, assert the dialog has no sideways scroll, then click "Back to Settings":

```js
  await page.click('.p-dialog button:has-text("Change columns")');
  await page.waitForSelector('#columns-title');
  const dialogWide = await page.evaluate(() => { const c = document.querySelector('.p-dialog-content'); return c.scrollWidth - c.clientWidth; });
  if (dialogWide > 1) throw new Error(`Columns and fields scrolls sideways at ${size}`);
  await page.screenshot({ path: `${OUT}/m4-columns-${size}.png` });
  await page.click('.p-dialog button:has-text("Back to Settings")');
```

- [ ] **Step 4: Run the gate, then look**

Run: `npx ng test --no-watch && npx ng build && cd src-tauri && cargo test`
Expected: 338 Angular tests pass, 26 Rust tests pass.

Run the visual check. In `m4-columns-normal.png` and `m4-columns-extra-large.png`: every row shows its name, its tick box and both labelled buttons; locked rows read "Always shown"; nothing is cut off; at Extra large the buttons sit under the name rather than squeezing it. By hand once: press Reset and check the confirm appears above the Settings dialog, not behind it.

**Done when:** the gate is green, the probe passes, and the screenshots and the hand check are described in the milestone report.

- [ ] **Step 5: Commit**

```bash
git add src/app/settings scripts/visual-check.mjs
git commit -m "feat: Settings has a Columns and fields screen to tick, move and reset columns"
```

### Task 9: Add, rename and remove a field

**Files:**
- Modify: `src/app/settings/settings-dialog.ts`, `settings-dialog.html`, `settings-dialog.css`, `settings-dialog.spec.ts`

**Interfaces:**
- Consumes: `FieldsStore.add / rename / countUsed / remove`, `labelProblem`, `FIELD_TYPES`, `FieldType`, `Desktop.backup`, `Desktop.log`, `JobsStore.load`, `todayIso`, `jobsWord`.
- Produces: in `SettingsDialog`: `newLabel`, `newType`, `addError`, `addField()`, `renaming`, `renameLabel`, `renameError`, `startRename(field)`, `saveRename(field)`, `cancelRename(field)`, `askRemove(field)`.

- [ ] **Step 1: Write the failing tests**

`src/app/settings/settings-dialog.spec.ts`, inside `describe('Columns and fields')`. The `fieldsRepo.list` mock must reflect changes, so tests that add or remove replace its resolved value before pressing the button:

```ts
    const typeInto = (selector: string, value: string) => {
      const input = document.querySelector<HTMLInputElement>(`.p-dialog ${selector}`)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };
    const pickKind = (kind: string) => {
      const radio = document.querySelector<HTMLInputElement>(`.p-dialog input[name="field-kind"][value="${kind}"]`)!;
      radio.checked = true;
      radio.dispatchEvent(new Event('change'));
    };
    const logged = (desktop: Mocks['desktop']) => desktop.log.mock.calls.map((c) => String(c[1])).join('\n');

    it('adds a field of the chosen kind, and the log holds its kind but not its name', async () => {
      const { click, fixture, fieldsRepo, desktop, body } = await render();
      await click('Change columns');
      expect(body()).toContain('The kind cannot be changed later.');
      typeInto('#new-field-name', '  Gate code ');
      pickKind('number');
      fieldsRepo.list.mockResolvedValue([{ id: 1, label: 'Colour', type: 'text' }, { id: 2, label: 'Gate code', type: 'number' }]);
      await click('Add field');
      await fixture.whenStable();
      expect(fieldsRepo.add).toHaveBeenCalledWith('Gate code', 'number');
      expect(order().slice(-2)).toEqual(['custom:2', 'days']);
      expect(document.querySelector<HTMLInputElement>('.p-dialog #new-field-name')!.value).toBe('');
      expect(document.querySelector('.p-dialog [role="status"].sr-only')!.textContent).toContain('Added Gate code.');
      expect(logged(desktop)).toContain('custom field added: number');
      expect(logged(desktop)).not.toContain('Gate code');
    });

    it('refuses a name that is empty, already used or built in, and says why', async () => {
      const { click, fieldsRepo } = await render();
      await click('Change columns');
      const error = () => document.querySelector('.p-dialog #new-field-error')?.textContent ?? '';
      await click('Add field');
      expect(error()).toContain('Type a name for the field.');
      typeInto('#new-field-name', 'colour');
      await click('Add field');
      expect(error()).toContain('You already have a field called Colour.');
      typeInto('#new-field-name', 'Phone');
      await click('Add field');
      expect(error()).toContain('RailBoard already has a field called Phone.');
      expect(fieldsRepo.add).not.toHaveBeenCalled();
      const input = document.querySelector<HTMLInputElement>('.p-dialog #new-field-name')!;
      expect(input.getAttribute('aria-invalid')).toBe('true');
      expect(input.getAttribute('aria-describedby')).toContain('new-field-error');
      expect(input.maxLength).toBe(40);
    });

    it('renames a field in place and puts the cursor back on Rename', async () => {
      const { fixture, click, fieldsRepo } = await render();
      await click('Change columns');
      rowButton('custom:1', 'Rename').click();
      await fixture.whenStable();
      await vi.waitFor(() => expect(document.activeElement!.id).toBe('rename-1'));
      typeInto('#rename-1', 'Days in shop');
      rowButton('custom:1', 'Save name').click();
      await fixture.whenStable();
      expect(rowOf('custom:1').textContent).toContain('RailBoard already has a field called Days in shop.');
      expect(fieldsRepo.rename).not.toHaveBeenCalled();
      typeInto('#rename-1', 'Color');
      fieldsRepo.list.mockResolvedValue([{ id: 1, label: 'Color', type: 'text' }]);
      rowButton('custom:1', 'Save name').click();
      await fixture.whenStable();
      expect(fieldsRepo.rename).toHaveBeenCalledWith(1, 'Color');
      expect(rowOf('custom:1').textContent).toContain('Color');
      await vi.waitFor(() => expect(document.activeElement).toBe(rowButton('custom:1', 'Rename')));
    });

    it('offers Rename and Remove only on your own fields', async () => {
      const { click } = await render();
      await click('Change columns');
      expect(rowButton('phone', 'Rename')).toBeUndefined();
      expect(rowButton('phone', 'Remove')).toBeUndefined();
      expect(rowButton('custom:1', 'Remove').getAttribute('aria-label')).toBe('Remove field, Colour');
    });

    it('asks first when a field is removed, says how many jobs use it, and backs up before deleting', async () => {
      const { click, fixture, fieldsRepo, desktop, repo } = await render(({ fieldsRepo }) => {
        fieldsRepo.countUsed.mockResolvedValue(3);
      });
      const confirm = vi.spyOn(TestBed.inject(ConfirmationService), 'confirm');
      await click('Change columns');
      confirm.mockImplementationOnce(() => TestBed.inject(ConfirmationService));
      rowButton('custom:1', 'Remove').click();
      await fixture.whenStable();
      expect(confirm.mock.calls[0][0].header).toBe('Remove Colour?');
      expect(confirm.mock.calls[0][0].message).toBe('3 jobs have something in this field. It will be deleted from all of them. A backup is saved first.');
      expect(fieldsRepo.remove).not.toHaveBeenCalled();

      confirm.mockImplementationOnce((c) => { c.accept!(); return TestBed.inject(ConfirmationService); });
      fieldsRepo.list.mockResolvedValue([]);
      rowButton('custom:1', 'Remove').click();
      await vi.waitFor(() => expect(fieldsRepo.remove).toHaveBeenCalledWith(1));
      await fixture.whenStable();
      expect(desktop.backup).toHaveBeenCalledWith('railboard-2026-09-30.db');
      expect(desktop.backup.mock.invocationCallOrder[0]).toBeLessThan(fieldsRepo.remove.mock.invocationCallOrder[0]);
      expect(repo.list).toHaveBeenCalledTimes(2); // the jobs are read again: their values are gone
      expect(order()).not.toContain('custom:1');
      expect(logged(desktop)).toContain('custom field removed: text, 3 jobs had a value');
      expect(logged(desktop)).not.toContain('Colour');
    });

    it('removes nothing when the backup fails', async () => {
      const { click, fixture, fieldsRepo, add } = await render(({ fieldsRepo, desktop }) => {
        fieldsRepo.countUsed.mockResolvedValue(1);
        desktop.backup.mockRejectedValue('disk full');
      });
      vi.spyOn(TestBed.inject(ConfirmationService), 'confirm').mockImplementation((c) => { c.accept!(); return TestBed.inject(ConfirmationService); });
      await click('Change columns');
      rowButton('custom:1', 'Remove').click();
      await vi.waitFor(() => expect(add).toHaveBeenCalledWith(expect.objectContaining({ summary: 'Could not make the backup, so nothing was removed' })));
      await fixture.whenStable();
      expect(fieldsRepo.remove).not.toHaveBeenCalled();
      expect(order()).toContain('custom:1');
    });

    it('skips the backup when no job uses the field, and says so in the question', async () => {
      const { click, fixture, fieldsRepo, desktop } = await render();
      const confirm = vi.spyOn(TestBed.inject(ConfirmationService), 'confirm').mockImplementation((c) => { c.accept!(); return TestBed.inject(ConfirmationService); });
      await click('Change columns');
      rowButton('custom:1', 'Remove').click();
      await vi.waitFor(() => expect(fieldsRepo.remove).toHaveBeenCalledWith(1));
      await fixture.whenStable();
      expect(confirm.mock.calls[0][0].message).toBe('No job has anything in this field.');
      expect(desktop.backup).not.toHaveBeenCalled();
    });
```

- [ ] **Step 2: Run and watch them fail**

Run: `npx ng test --no-watch` — Expected: 7 failed (no add form, no Rename or Remove buttons), the rest pass.

- [ ] **Step 3: Implement**

`src/app/settings/settings-dialog.ts`:

```ts
  protected readonly kinds = Object.entries(FIELD_TYPES) as [FieldType, string][];
  protected readonly newLabel = signal('');
  protected readonly newType = signal<FieldType>('text');
  protected readonly addError = signal('');

  protected async addField(): Promise<void> {
    const label = this.newLabel().trim();
    this.addError.set(labelProblem(label, this.fields.fields()) ?? '');
    if (this.addError()) {
      document.getElementById('new-field-name')?.focus();
      return;
    }
    const type = this.newType();
    try {
      await this.fields.add(label, type);
    } catch (e) {
      this.messages.add(errorToast('Could not add the field', e, false));
      return;
    }
    // The kind only: a field's name can be a customer's.
    this.desktop.log('info', `custom field added: ${type}`);
    this.newLabel.set('');
    this.announce.set(`Added ${label}. It is in the list above, not ticked yet.`);
  }

  /** The field whose name is being changed, by id; null = none. */
  protected readonly renaming = signal<number | null>(null);
  protected readonly renameLabel = signal('');
  protected readonly renameError = signal('');

  protected startRename(field: CustomField): void {
    this.renameLabel.set(field.label);
    this.renameError.set('');
    this.renaming.set(field.id);
    afterNextRender(() => document.getElementById(`rename-${field.id}`)?.focus(), { injector: this.injector });
  }

  protected cancelRename(field: CustomField): void {
    this.renaming.set(null);
    this.focusRowButton(field, '.rename');
  }

  protected async saveRename(field: CustomField): Promise<void> {
    const label = this.renameLabel().trim();
    this.renameError.set(labelProblem(label, this.fields.fields(), field.id) ?? '');
    if (this.renameError()) return;
    try {
      await this.fields.rename(field.id, label);
    } catch (e) {
      this.messages.add(errorToast('Could not rename the field', e, false));
      return;
    }
    this.renaming.set(null);
    this.announce.set(`Renamed to ${label}.`);
    this.focusRowButton(field, '.rename');
  }

  private focusRowButton(field: CustomField, selector: string): void {
    afterNextRender(() => document.querySelector<HTMLButtonElement>(`li[data-column="${customKey(field.id)}"] ${selector} button`)?.focus(), { injector: this.injector });
  }

  protected async askRemove(field: CustomField): Promise<void> {
    let used: number;
    try {
      used = await this.fields.countUsed(field.id);
    } catch (e) {
      this.messages.add(errorToast('Could not check the field', e, false));
      return;
    }
    this.confirmation.confirm({
      header: `Remove ${field.label}?`,
      message: used ? `${this.jobsWord(used)} ${used === 1 ? 'has' : 'have'} something in this field. It will be deleted from all of them. A backup is saved first.` : 'No job has anything in this field.',
      icon: 'pi pi-exclamation-triangle',
      acceptButtonProps: { label: 'Remove field', severity: 'danger' },
      rejectButtonProps: { label: 'Keep it', severity: 'secondary', outlined: true },
      accept: () => this.removeField(field, used),
    });
  }

  private async removeField(field: CustomField, used: number): Promise<void> {
    if (used) {
      try {
        await this.desktop.backup(`railboard-${todayIso()}.db`);
      } catch (e) {
        this.messages.add(errorToast('Could not make the backup, so nothing was removed', e));
        return;
      }
    }
    try {
      await this.fields.remove(field.id);
      await this.store.load();
    } catch (e) {
      this.messages.add(errorToast('Could not remove the field', e, false));
      return;
    }
    this.desktop.log('info', `custom field removed: ${field.type}, ${this.jobsWord(used)} had a value`);
    this.announce.set(`Removed ${field.label}.`);
    // Its row is gone: land on the heading rather than nowhere.
    afterNextRender(() => document.getElementById('columns-title')?.focus(), { injector: this.injector });
  }
```

`errorToast(…, e, false)` keeps the raw error out of the log: a database error for a field can quote its name.

`onHide()` also gains `this.renaming.set(null);`.

`src/app/settings/settings-dialog.html`. In each row, the name cell becomes either the label or the rename form, and custom rows get two more buttons:

```html
            @if (c.field; as f) {
              @if (renaming() === f.id) {
                <span class="rename-row">
                  <label class="sr-only" [for]="'rename-' + f.id">New name for {{ f.label }}</label>
                  <input pInputText [id]="'rename-' + f.id" maxlength="40" autocomplete="off" [value]="renameLabel()" (input)="renameLabel.set($any($event.target).value)" (keydown.enter)="saveRename(f)" (keydown.escape)="$event.stopPropagation(); cancelRename(f)"
                    [attr.aria-invalid]="renameError() ? 'true' : null" [attr.aria-describedby]="renameError() ? 'rename-error-' + f.id : null" />
                  <p-button label="Save name" icon="pi pi-check" (onClick)="saveRename(f)" />
                  <p-button label="Cancel" [outlined]="true" (onClick)="cancelRename(f)" />
                  @if (renameError()) {
                    <span class="field-error" [id]="'rename-error-' + f.id" role="alert"><i class="pi pi-exclamation-circle" aria-hidden="true"></i> {{ renameError() }}</span>
                  }
                </span>
              }
            }
```

placed inside the `<li>` after the `<label class="column-name">`, and inside `.column-actions` after Move down:

```html
              @if (c.field; as f) {
                <p-button class="rename" label="Rename" icon="pi pi-pencil" [outlined]="true" [ariaLabel]="'Rename field, ' + f.label" (onClick)="startRename(f)" />
                <p-button class="remove" label="Remove" icon="pi pi-trash" severity="danger" [outlined]="true" [ariaLabel]="'Remove field, ' + f.label" (onClick)="askRemove(f)" />
              }
```

The accessible names start with the words on the button (Rename, Remove, Move up), so voice control users can say what they see.

After the `<ul>` and before `.actions`:

```html
      <section class="add-field" aria-labelledby="add-field-title">
        <h4 id="add-field-title">Add your own field</h4>
        <label class="field-label" for="new-field-name">Name of the new field</label>
        <input pInputText id="new-field-name" maxlength="40" autocomplete="off" [value]="newLabel()" (input)="newLabel.set($any($event.target).value)" (keydown.enter)="addField()"
          [attr.aria-invalid]="addError() ? 'true' : null" [attr.aria-describedby]="addError() ? 'new-field-error' : null" />
        @if (addError()) {
          <p class="field-error" id="new-field-error" role="alert"><i class="pi pi-exclamation-circle" aria-hidden="true"></i> {{ addError() }}</p>
        }
        <fieldset class="sizes kinds">
          <legend>Kind</legend>
          @for (k of kinds; track k[0]) {
            <label>
              <input type="radio" name="field-kind" [value]="k[0]" [checked]="newType() === k[0]" (change)="newType.set(k[0])" />
              {{ k[1] }}
            </label>
          }
        </fieldset>
        <p class="hint">The kind cannot be changed later. A new field shows on every job's panel at once; tick it above to see it in the table.</p>
        <p-button label="Add field" icon="pi pi-plus" [outlined]="true" (onClick)="addField()" />
      </section>
```

`src/app/settings/settings-dialog.css`:

```css
.add-field { margin-top: 1rem; padding-top: 1rem; border-top: 1px solid var(--rb-border); }
.add-field input[type='text'], #new-field-name { display: block; width: min(100%, 24rem); }
.kinds { margin: 0.75rem 0 0.5rem; }
.kinds legend { font-size: 1rem; }
.rename-row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; flex: 1 1 100%; }
.rename-row input { flex: 1 1 12rem; }
```

Escape inside the rename box cancels the rename and must not close the whole dialog; `stopPropagation` does that. Check it by hand in the real window (Step 4): if the dialog still closes, handle `keydown.escape` on the `<li>` instead.

- [ ] **Step 4: Run the gate, then look**

Run: `npx ng test --no-watch && npx ng build && cd src-tauri && cargo test`
Expected: 345 Angular tests pass, 26 Rust tests pass.

By hand in `npm run tauri dev`, at Extra large: add one field of each kind; they appear in a job's panel; tick two and see them in the table; rename one (Escape cancels the rename only); type a value into a job, remove that field, read the question, say yes, and see a fresh `railboard-<today>.db` in the backups folder. Then remove the test fields. Open the log: no field name in it.

**Done when:** the gate is green and the hand check is described in the milestone report.

- [ ] **Step 5: Commit**

```bash
git add src/app/settings
git commit -m "feat: add, rename and remove your own fields from Settings"
```

### Task 10: The Excel copy has a column for each field

**Files:**
- Modify: `src-tauri/src/backup.rs` (`write_csv`, tests)

**Interfaces:**
- Consumes: `jobs.custom`, `custom_fields` (Task 2).
- Produces: no new API. The `.csv` beside every backup has one column per field, where the raw `custom` column would be.

- [ ] **Step 1: Write the failing tests**

`src-tauri/src/backup.rs`, in `mod tests`:

```rust
  #[tokio::test]
  async fn the_csv_has_one_column_for_each_custom_field() {
    let dir = temp_dir("csv-custom");
    let db = dir.join("railboard.db");
    let mut conn = open(&db).await;
    sqlx::raw_sql(
      r#"CREATE TABLE jobs (id INTEGER PRIMARY KEY, name TEXT, custom TEXT NOT NULL DEFAULT '{}', notes TEXT);
         CREATE TABLE custom_fields (id INTEGER PRIMARY KEY AUTOINCREMENT, label TEXT, type TEXT);
         INSERT INTO custom_fields VALUES (1, 'Colour', 'text'), (2, '=Posts', 'number'), (3, 'Inspection', 'date'), (4, 'Gate', 'yesno');
         INSERT INTO jobs VALUES (1, 'Ann', '{"1":"Black","2":12.5,"3":"2026-09-20","4":true,"77":"left over"}', 'n');
         INSERT INTO jobs VALUES (2, 'Bo', '{}', NULL);
         INSERT INTO jobs VALUES (3, 'Cy', 'not json', NULL);"#,
    )
    .execute(&mut conn)
    .await
    .unwrap();
    conn.close().await.unwrap();

    let csv = dir.join("out.csv");
    assert!(write_csv(&db, &csv).await.unwrap());
    assert_eq!(
      std::fs::read_to_string(&csv).unwrap(),
      "\u{feff}\"id\",\"name\",\"Colour\",\"'=Posts\",\"Inspection\",\"Gate\",\"notes\"\r\n\
       \"1\",\"Ann\",\"Black\",\"12.5\",\"2026-09-20\",\"Yes\",\"n\"\r\n\
       \"2\",\"Bo\",\"\",\"\",\"\",\"No\",\"\"\r\n\
       \"3\",\"Cy\",\"\",\"\",\"\",\"No\",\"\"\r\n"
    );
  }

  #[tokio::test]
  async fn the_csv_keeps_the_raw_column_when_the_fields_cannot_be_read() {
    let dir = temp_dir("csv-custom-raw");
    let db = dir.join("railboard.db");
    let mut conn = open(&db).await;
    sqlx::raw_sql("CREATE TABLE jobs (id INTEGER PRIMARY KEY, custom TEXT); INSERT INTO jobs VALUES (1, '{\"1\":\"Black\"}');").execute(&mut conn).await.unwrap();
    conn.close().await.unwrap();

    let csv = dir.join("out.csv");
    assert!(write_csv(&db, &csv).await.unwrap());
    assert_eq!(std::fs::read_to_string(&csv).unwrap(), "\u{feff}\"id\",\"custom\"\r\n\"1\",\"{\"\"1\"\":\"\"Black\"\"}\"\r\n");
  }
```

- [ ] **Step 2: Run and watch it fail**

Run: `cd src-tauri && cargo test` — Expected: 1 failed (`the_csv_has_one_column_for_each_custom_field`: the header has `"custom"`), 27 passed. The second test passes already; it pins the fallback.

- [ ] **Step 3: Implement**

In `write_csv`, replace the `select` and `header` building (L92–104) so the two lists are built together and cannot fall out of step. The cell loop then runs over `header.len()` instead of `columns.len()`:

```rust
    // Dad's own fields: one column each, where the stored JSON would be. Not readable = keep the raw column.
    let fields: Option<Vec<(i64, String, String)>> = if columns.iter().any(|c| c == "custom") {
      sqlx::query_as("SELECT id, label, type FROM custom_fields ORDER BY id").fetch_all(&mut conn).await.ok()
    } else {
      None
    };
    let mut header: Vec<String> = Vec::new();
    let mut select: Vec<String> = Vec::new();
    for c in &columns {
      match (c.as_str(), &fields) {
        // Dad reads this in Excel: dollars, not the stored cents.
        ("price_cents", _) => {
          header.push(csv_cell("price"));
          select.push("CASE WHEN price_cents IS NULL THEN NULL ELSE printf('%.2f', price_cents / 100.0) END".to_string());
        }
        ("custom", Some(fields)) => {
          for (id, label, kind) in fields {
            // The id is a number from the database, never text: safe inside the path. A damaged value reads as empty.
            let value = format!("CASE WHEN json_valid(custom) THEN json_extract(custom, '$.\"{id}\"') END");
            header.push(csv_cell(label));
            select.push(if kind == "yesno" { format!("CASE WHEN {value} = 1 THEN 'Yes' ELSE 'No' END") } else { format!("CAST({value} AS TEXT)") });
          }
        }
        (c, _) => {
          header.push(csv_cell(c));
          select.push(format!("CAST(\"{}\" AS TEXT)", c.replace('"', "\"\"")));
        }
      }
    }
    let rows = sqlx::query(&format!("SELECT {} FROM jobs ORDER BY id", select.join(", "))).fetch_all(&mut conn).await?;
    conn.close().await?;

    let mut out = String::from("\u{feff}");
    out.push_str(&header.join(","));
    out.push_str("\r\n");
    for row in rows {
      let mut cells = Vec::with_capacity(header.len());
      for i in 0..header.len() {
        cells.push(csv_cell(&row.try_get::<Option<String>, _>(i)?.unwrap_or_default()));
      }
      out.push_str(&cells.join(","));
      out.push_str("\r\n");
    }
```

Update the doc comment: `/// Every jobs column of `db`, with one column per custom field, as a file Excel opens directly (UTF-8 with BOM, CRLF). `false` = no jobs table yet.`

`writes_a_csv_excel_can_open_beside_the_backup` must pass untouched: that database has no `custom` column, so nothing changes for it.

- [ ] **Step 4: Run the gate**

Run: `npx ng test --no-watch && npx ng build && cd src-tauri && cargo test`
Expected: 345 Angular tests pass, 28 Rust tests pass.

By hand once: Settings, Back up now, open today's `.csv` in Excel or a text editor: the field names are column headers and a Yes or No field reads Yes or No. (Look at the headers and the shape only; do not paste rows anywhere.)

**Done when:** the gate is green and the hand check is in the milestone report.

- [ ] **Step 5: Commit**

```bash
git add src-tauri/src/backup.rs
git commit -m "feat: the Excel copy of a backup has a column for each custom field"
```

**Milestone M4b stop.** Report: what changed, gate numbers, the screenshots described (many columns, the Columns and fields screen, both at Normal and Extra large), the hand checks. Suggest `/compact`. Wait for Donovan, including his yes or no on each M4c item.

---

# M4c: folded minors (only the ones Donovan said yes to)

Skip a task Donovan did not approve. If he approved none, go straight to the whole-branch review.

One more folded minor has no task of its own: the CR-9 indentation nit in `job-table.spec.ts`. If Donovan said yes, fix it inside Task 7's commit (that task edits the file anyway); if not, leave those lines alone.

### Task 11: "1 repeated row was combined"

**Files:**
- Modify: `src/app/settings/settings-dialog.html` (L18), `src/app/settings/settings-dialog.spec.ts`

**Interfaces:** none.

- [ ] **Step 1: Write the failing test**

`src/app/settings/settings-dialog.spec.ts`, beside the import preview tests:

```ts
  it('says "1 repeated row was combined", not "1 repeated rows were"', async () => {
    const { choose, body } = await render();
    // The same job twice: the two rows are combined into one.
    await choose(xlsx([HEAD, GOOD[1], GOOD[1]]));
    expect(body()).toContain('1 repeated row was combined.');
    expect(body()).not.toContain('rows were');
  });
```

If an existing test already pins "2 repeated rows were combined", leave it: it must still pass.

- [ ] **Step 2: Run and watch it fail**

Run: `npx ng test --no-watch` — Expected: 1 failed (the text reads "1 repeated rows were combined."), 345 passed.

- [ ] **Step 3: Implement**

`settings-dialog.html` L18:

```html
        <p>{{ p.plan.merged === 1 ? '1 repeated row was combined.' : p.plan.merged + ' repeated rows were combined.' }}</p>
```

- [ ] **Step 4: Run the gate**

Run: `npx ng test --no-watch && npx ng build && cd src-tauri && cargo test`
Expected: 346 Angular tests pass, 28 Rust tests pass.

**Done when:** the gate is green.

- [ ] **Step 5: Commit**

```bash
git add src/app/settings/settings-dialog.html src/app/settings/settings-dialog.spec.ts
git commit -m "fix: the import preview says 1 repeated row was combined"
```

### Task 12: A database that failed to open can be tried again

Today the loader keeps the failed attempt, so after one failure every later action fails the same way until RailBoard is restarted. `JobsRepository` keeps its own copy of the loader's promise and has the same problem.

**Files:**
- Modify: `src/app/jobs/jobs.repository.ts` (`DB_LOADER`, and `JobsRepository`'s cached connection), `src/app/jobs/jobs.repository.spec.ts`

**Interfaces:** none changed.

- [ ] **Step 1: Write the failing test**

`src/app/jobs/jobs.repository.spec.ts`:

```ts
  it('tries to open the database again after it failed once', async () => {
    const loader = vi.fn<() => Promise<SqlDb>>().mockRejectedValueOnce('database is locked').mockResolvedValue(db as unknown as SqlDb);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: DB_LOADER, useValue: loader }] });
    const fresh = TestBed.inject(JobsRepository);
    await expect(fresh.list()).rejects.toBe('database is locked');
    await expect(fresh.list()).resolves.toBeDefined();
    await fresh.list();
    expect(loader).toHaveBeenCalledTimes(2); // once failed, once worked, then kept
  });
```

The existing `loads the database once` test stays as it is and must still pass.

- [ ] **Step 2: Run and watch it fail**

Run: `npx ng test --no-watch` — Expected: 1 failed (the second `list()` rejects too).

- [ ] **Step 3: Implement**

`src/app/jobs/jobs.repository.ts`:

```ts
/** Keeps a promise once it is made, but forgets it if it fails, so the next call tries again. */
function keepUnlessFailed<T>(make: () => Promise<T>): () => Promise<T> {
  let kept: Promise<T> | undefined;
  return () =>
    (kept ??= make().catch((e: unknown) => {
      kept = undefined;
      throw e;
    }));
}

export const DB_LOADER = new InjectionToken<() => Promise<SqlDb>>('DB_LOADER', {
  providedIn: 'root',
  factory: () => keepUnlessFailed(() => Database.load(DB_URL)),
});
```

and in `JobsRepository` (L34–35 and L82–84), the `load` and `conn` fields and the `db()` method become:

```ts
  private readonly db = keepUnlessFailed(inject(DB_LOADER));
```

Every caller already writes `this.db()`, so nothing else in the class changes.

- [ ] **Step 4: Run the gate**

Run: `npx ng test --no-watch && npx ng build && cd src-tauri && cargo test`
Expected: 347 Angular tests pass (346 if Task 11 was skipped), 28 Rust tests pass.

**Done when:** the gate is green.

- [ ] **Step 5: Commit**

```bash
git add src/app/jobs/jobs.repository.ts src/app/jobs/jobs.repository.spec.ts
git commit -m "fix: a database that failed to open is tried again on the next action"
```

### After the last task: whole-branch review

- [ ] Run the gate one more time on the branch head and the full visual check.
- [ ] One fresh reviewer on the most capable model reads the whole branch against this plan and the spec, with the Review Focus list in hand, plus a design review in the real window at Normal and Extra large.
- [ ] Report the findings to Donovan ranked by severity. Fix only what he picks, one commit each. No merge and no push without his say.
