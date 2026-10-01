# RailBoard Milestone 2 (Getting Data In and Keeping It Safe) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dad's old `jobs.xlsx` moves into RailBoard once, with a preview first; the database is backed up on every launch and on demand (with a copy he can open in Excel) and can be restored when it won't open; problems land in a log file; Settings holds text size and the boss's email; and a job can carry shortcuts to its files.

**Architecture:** The import is a pure TypeScript parser (`rows → ImportPlan`) plus one repository method that only ever adds jobs, so every §8 rule is unit-tested without Tauri or a real file. Backups, the CSV copy and restore are Rust functions in one module (`VACUUM INTO` on their own connection), called through `Desktop` before the SQL plugin opens the database. Settings and attachments are small tables with their own repositories. Everything in Settings lives in one dialog opened from the top bar; attachments are a section of the job panel.

**Tech Stack:**
- Already installed: Tauri 2.12, `tauri-plugin-sql` 2.5 (sqlx 0.8), `tauri-plugin-log` 2.10 (Rust side), `tauri-plugin-opener` 2.6, Angular 22, Optimus UI 2, Vitest.
- New: SheetJS `xlsx` 0.20.3 (from the SheetJS CDN, not the npm registry copy), `@tauri-apps/plugin-log` (JS side), `@types/node` (tests only), `tauri-plugin-dialog` + `@tauri-apps/plugin-dialog` (Task 11 only: an attachment needs the file's path, which a webview file input never reveals).

**Spec:** `docs/plans/2026-09-26-railboard-design.md` — §3 (settings, attachments), §4 (attachments section, restored banner), §5 Settings, §7 Backups, §8 Import, §9 Remote support (log file only), §12 milestone 2a/2b/2c. Columns and custom fields (§5) are M4; Help and Report a problem (§5, §9) are M5.

## Global Constraints

- The database is the only place the app reads and writes. The Excel file is imported once; the CSV is only a readable copy.
- Backups go to `Documents\RailBoard Backups\`: `railboard-YYYY-MM-DD.db` made with SQLite `VACUUM INTO`, with `railboard-YYYY-MM-DD.csv` beside it, **newest 30 kept**, one per day.
- Restore uses the database copy, never the CSV. The damaged file is set aside, never deleted.
- "Today" is the laptop's **local** date (`todayIso()`), never `toISOString()`.
- Import rules are spec §8, word for word. The old columns are `Sign Off Date`, `Name`, `Phone Number`, `Location`, `Production Date`, `Price`, `Notes`, `Job Number`, `Status`.
- **An import only adds.** A job already in RailBoard (matched by job number, ignoring case) is never changed by an import.
- Stand-in job numbers are `OLD-<excel row>` and `<number>-2`.
- Price prefixes (`cc`, `ch`, `e`, `c`, `$`, `&`) are **never stored or shown anywhere**: not in notes, not in the preview, not in the log.
- An attachment is a **shortcut**: RailBoard stores the file's path and never copies, moves or deletes the file.
- Public repo: no customer data, no boss email, in code, tests, fixtures, docs or commits. Tests use made-up rows. `private/` and `docs/screenshots/` are never `git add`ed.
- The log file holds summaries, counts and error text. Never names, phones, addresses or file names.
- UI: visible labelled buttons, colour always paired with text, plain words with a next step in every error. Spec §11 wishes (the big Days number) stay as they are.
- SQL only in `*.repository.ts`. Tauri/OS calls only in `desktop.ts`.
- Commands run from the project root in Git Bash. Full check: `npx ng test --no-watch && npx ng build && (cd src-tauri && cargo test)`.
- Commits are conventional and end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Nothing is pushed.

## Decisions (settled with Donovan, 2026-09-30)

| # | Decision | Settled as |
|---|----------|------------|
| 1 | Picking the import file | A plain `<input type="file">` behind an **Import from Excel…** button. No plugin. |
| 2 | Preview | The import shows what will happen and writes only after **Import N jobs**. |
| 3 | Backup before import | `railboard-YYYY-MM-DD-before-import.db` first; if it fails, nothing is imported. |
| 4 | Importing again | **Adds only.** Jobs already in RailBoard are never changed; the preview lists where the file differs (file's value beside RailBoard's) so Dad edits them himself. |
| 5 | Unreadable price | The job is imported without a price and the row is listed. The list never repeats the price cell. |
| 6 | Blank name / odd status | Imported as `(no name)` and listed; any status other than `Done` is open. |
| 7 | Settings storage | A `settings (key, value)` table in the same database, so they are in every backup. |
| 8 | Text sizes | Normal 16px, Large 18px, Extra large 20px, applied on click; fold points and the drawer breakpoint grow with the text. |
| 9 | Settings while a job is open | The panel closes first, asking about unsaved changes. |
| 10 | Ctrl+F with the drawer open | Closes the drawer (asking about unsaved changes) and focuses search. |
| 11 | Focus rings | 3px blue at the theme token, once. |
| 12 | Log contents | Every error toast is logged from one place. Errors whose text can hold an address or a file name (Maps, attachments) are logged by summary only. |
| 13 | Back up now | A Settings button that makes the same backup as launch does: database copy + CSV. |
| 14 | Database won't open | Checked at launch only. The app offers **Restore the backup from <date>**, picks the newest backup that opens, sets the damaged file aside, and shows a banner until dismissed. Dad does not choose from a list. |
| 15 | Attachments | Shortcuts to files where they already are. Adding and removing take effect at once (they are not part of the panel's Save / Cancel). Removing a shortcut or deleting a job never deletes a file. |

Planning choices not yet seen by Donovan:
- The CSV shows price in dollars (`2400.00`) under a `price` heading instead of the stored cents, because Dad reads it in Excel. Every other column is as stored.
- CSV cells starting with `=`, `+`, `-` or `@` get a leading `'` so Excel shows them as text instead of running them as formulas.
- Opening an attachment needs permission to open any path on the laptop (`opener:allow-open-path` for `**`), because Dad's files can be anywhere.

## Review Focus

1. **Importing a second time after working in RailBoard.** Expect: nothing already in RailBoard changes (not even Done / Not done); running the same import twice adds nothing; the preview shows the differences. Pinned in Task 4 (write) and Task 5 (preview).
2. **Picking the wrong file** (another workbook, a Word file renamed `.xlsx`, the right file with a column renamed). Expect: "This is not the old jobs file", the missing columns named, nothing written, no backup made. Pinned in Task 3 and Task 5.
3. **Backups and restore going wrong** (backup folder not writable, the newest backup is itself damaged, no backup at all). Expect: jobs still load when the launch backup fails; an import never starts without its backup; restore skips a damaged backup and uses the next; the damaged database is kept; with no backup the app says to call Donovan instead of showing an empty table. Pinned in Tasks 1, 5 and 8.
4. **Relaunching many times in one day, and other files in the backup folder.** Expect: one database copy and one CSV per day, replaced only after the new copy is complete; exactly 30 kept, each CSV removed with its database copy; anything not named like a RailBoard backup is never deleted. Pinned in Tasks 1 and 6.
5. **An attachment whose file was moved, renamed or deleted.** Expect: the row says "File not found" in words, Open is not offered, **Find it again…** repairs it, and nothing fails silently. Pinned in Task 12.

---

## Milestones

- **M2a (Tasks 1–5):** launch backups, logging, import parser, import write, Settings dialog with import. Stop and report.
- **M2b (Tasks 6–10):** Back up now with the CSV copy, settings storage and text size, restore, boss email, the two M1 carry-overs. Stop and report.
- **M2c (Tasks 11–12):** attachments. Stop and report.

After each task: full check, then commit. After each milestone: visual check, report, suggest `/compact`.

## File map (end of milestone)

```
src-tauri/
  Cargo.toml                         sqlx moves to dependencies; + tauri-plugin-dialog
  tauri.conf.json                    plugins.sql.preload removed (the database opens only after the launch check)
  capabilities/default.json          + log:default, dialog:allow-open, opener:allow-open-path
  migrations/0002_create_settings.sql      NEW
  migrations/0003_create_attachments.sql   NEW
  src/backup.rs                      NEW  copy + CSV + rotate, status, restore, with tests
  src/lib.rs                         commands (backup_database, database_status, restore_latest_backup, paths_exist), log + dialog plugins, migrations 2–3
src/app/
  desktop.ts / desktop.spec.ts       + backup, log, databaseStatus, restoreLatestBackup, pickFile, openFile, showInFolder, pathsExist
  error-logging.ts / .spec.ts        NEW  ErrorHandler that also writes to the log
  toasts.ts                          errorToast can keep its details out of the log
  app.config.ts                      ErrorHandler provider, focus ring token
  app.ts / app.html / app.css / app.spec.ts   start-up order, problem screen, restored banner, Settings button, Ctrl+F, scaled breakpoint
  import/old-jobs.ts / .spec.ts      NEW  the §8 parser (pure) + readOldJobsFile + importPreview
  import/old-jobs.private.spec.ts    NEW  counts-only check against private/jobs.xlsx, skipped when the file is absent
  jobs/jobs.repository.ts            + importJobs(); DB_LOADER caches the connection
  jobs/jobs.import.spec.ts           NEW  importJobs against real SQLite (node:sqlite, in memory)
  jobs/jobs.store.ts / .spec.ts      + importJobs()
  job-table/job-table.css            container queries px → rem
  job-panel/attachments.ts / .html / .css / .spec.ts      NEW  the Attachments section
  job-panel/attachments.repository.ts / .spec.ts          NEW
  job-panel/job-panel.html / job-panel.ts                 hosts the section; Maps error kept out of the log
  settings/settings-dialog.ts / .html / .css / .spec.ts   NEW
  settings/settings.repository.ts / .spec.ts              NEW
  settings/settings.store.ts / .spec.ts                   NEW
scripts/visual-check.mjs             + M2 screenshots and the focus-ring probe
tsconfig.spec.json                   + "node" in types
package.json                         + xlsx, @tauri-apps/plugin-log, @tauri-apps/plugin-dialog, @types/node
CLAUDE.md                            current plan line; "repositories are the only SQL"
```

---

### Task 1: Launch backups

**Files:**
- Create: `src-tauri/src/backup.rs`
- Modify: `src-tauri/src/lib.rs`, `src-tauri/Cargo.toml`
- Modify: `src/app/desktop.ts`, `src/app/desktop.spec.ts`, `src/app/app.ts`, `src/app/app.spec.ts`

**Interfaces:**
- Produces (Rust): `backup::backup(db: &Path, dir: &Path, file_name: &str, keep: usize) -> Result<Option<PathBuf>, String>`, `backup::is_backup_name(&str) -> bool`, `backup::KEEP: usize = 30`, Tauri command `backup_database(file_name: String) -> Result<Option<String>, String>`.
- Produces (TS): `Desktop.backup(fileName: string): Promise<string | null>` — the path written, or `null` when there is no database yet.

- [ ] **Step 1: Move sqlx to runtime dependencies**

In `src-tauri/Cargo.toml`, cut this line from `[dev-dependencies]` and paste it under `[dependencies]` (the SQL plugin already compiles sqlx 0.8, so nothing new is downloaded):

```toml
sqlx = { version = "0.8", features = ["sqlite", "runtime-tokio"] }
```

- [ ] **Step 2: Write the failing Rust tests**

Create `src-tauri/src/backup.rs` with only the tests and empty signatures:

```rust
//! Copies of the database in Documents\RailBoard Backups (spec §7).
use std::path::{Path, PathBuf};

use sqlx::sqlite::{SqliteConnectOptions, SqliteConnection};
use sqlx::Connection;

pub const KEEP: usize = 30;

pub fn is_backup_name(_name: &str) -> bool {
  todo!()
}

pub async fn backup(_db: &Path, _dir: &Path, _file_name: &str, _keep: usize) -> Result<Option<PathBuf>, String> {
  todo!()
}

#[cfg(test)]
mod tests {
  use super::*;

  fn temp_dir(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("railboard-test-{name}-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();
    dir
  }

  async fn open(path: &Path) -> SqliteConnection {
    SqliteConnection::connect_with(&SqliteConnectOptions::new().filename(path).create_if_missing(true)).await.unwrap()
  }

  async fn add_row(path: &Path) {
    let mut db = open(path).await;
    sqlx::raw_sql("CREATE TABLE IF NOT EXISTS t (x); INSERT INTO t VALUES (1)").execute(&mut db).await.unwrap();
  }

  async fn rows(path: &Path) -> i64 {
    sqlx::query_scalar("SELECT count(*) FROM t").fetch_one(&mut open(path).await).await.unwrap()
  }

  #[test]
  fn only_railboard_backup_names_count() {
    assert!(is_backup_name("railboard-2026-09-30.db"));
    assert!(is_backup_name("railboard-2026-09-30-before-import.db"));
    for other in ["railboard.db", "notes.txt", "railboard-2026-9-30.db", "railboard-2026-09-30.db.tmp", "../railboard-2026-09-30.db", "railboard-2026-09-30.db\\..\\x.db"] {
      assert!(!is_backup_name(other), "{other}");
    }
  }

  #[tokio::test]
  async fn copies_the_database_and_replaces_a_same_day_copy() {
    let dir = temp_dir("copy");
    let db = dir.join("railboard.db");
    let out = dir.join("backups");
    add_row(&db).await;
    let first = backup(&db, &out, "railboard-2026-09-30.db", KEEP).await.unwrap().unwrap();
    assert_eq!(rows(&first).await, 1);

    add_row(&db).await;
    let second = backup(&db, &out, "railboard-2026-09-30.db", KEEP).await.unwrap().unwrap();
    assert_eq!(second, first);
    assert_eq!(rows(&second).await, 2);
    assert!(!out.join("railboard-2026-09-30.db.tmp").exists());
  }

  #[tokio::test]
  async fn keeps_the_newest_and_never_deletes_other_files() {
    let dir = temp_dir("rotate");
    let db = dir.join("railboard.db");
    let out = dir.join("backups");
    add_row(&db).await;
    std::fs::create_dir_all(&out).unwrap();
    for name in ["railboard-2026-09-01.db", "railboard-2026-09-02.db", "railboard-2026-09-03.db", "railboard-2026-09-03-before-import.db", "notes.txt", "railboard.db"] {
      std::fs::write(out.join(name), "x").unwrap();
    }
    backup(&db, &out, "railboard-2026-09-04.db", 3).await.unwrap();

    let mut left: Vec<String> = std::fs::read_dir(&out).unwrap().map(|e| e.unwrap().file_name().into_string().unwrap()).collect();
    left.sort();
    assert_eq!(left, ["notes.txt", "railboard-2026-09-03-before-import.db", "railboard-2026-09-03.db", "railboard-2026-09-04.db", "railboard.db"]);
  }

  #[tokio::test]
  async fn no_database_yet_is_not_an_error() {
    let dir = temp_dir("none");
    assert_eq!(backup(&dir.join("railboard.db"), &dir.join("backups"), "railboard-2026-09-30.db", KEEP).await, Ok(None));
  }

  #[tokio::test]
  async fn refuses_a_name_that_is_not_a_backup() {
    let dir = temp_dir("name");
    let db = dir.join("railboard.db");
    add_row(&db).await;
    assert!(backup(&db, &dir.join("backups"), "../stolen.db", KEEP).await.is_err());
    assert!(!dir.join("stolen.db").exists());
  }
}
```

Add `mod backup;` as the first line of `src-tauri/src/lib.rs`.

- [ ] **Step 3: Run them to see them fail**

Run: `(cd src-tauri && cargo test backup)`
Expected: 5 tests FAIL with "not yet implemented".

- [ ] **Step 4: Implement**

Replace the two `todo!()` functions in `src-tauri/src/backup.rs`:

```rust
/// `railboard-YYYY-MM-DD.db` or `railboard-YYYY-MM-DD-before-import.db`. Rotation only ever touches these.
pub fn is_backup_name(name: &str) -> bool {
  let Some(rest) = name.strip_prefix("railboard-").and_then(|r| r.strip_suffix(".db")) else {
    return false;
  };
  let date = rest.strip_suffix("-before-import").unwrap_or(rest);
  date.len() == 10 && date.bytes().enumerate().all(|(i, b)| if i == 4 || i == 7 { b == b'-' } else { b.is_ascii_digit() })
}

/// Copies `db` to `dir/file_name` and keeps the newest `keep` backups. `None` = no database yet.
pub async fn backup(db: &Path, dir: &Path, file_name: &str, keep: usize) -> Result<Option<PathBuf>, String> {
  if !is_backup_name(file_name) {
    return Err(format!("not a backup file name: {file_name}"));
  }
  if !db.exists() {
    return Ok(None);
  }
  std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
  let target = dir.join(file_name);
  // VACUUM INTO refuses an existing file. Copy beside it, then swap, so a failed copy never costs today's good one.
  let tmp = dir.join(format!("{file_name}.tmp"));
  let _ = std::fs::remove_file(&tmp);
  let copied = async {
    let mut conn = SqliteConnection::connect_with(&SqliteConnectOptions::new().filename(db)).await?;
    sqlx::query("VACUUM INTO ?").bind(tmp.to_string_lossy().into_owned()).execute(&mut conn).await?;
    conn.close().await
  }
  .await;
  if let Err(e) = copied {
    let _ = std::fs::remove_file(&tmp);
    return Err(e.to_string());
  }
  std::fs::rename(&tmp, &target).map_err(|e| e.to_string())?;
  prune(dir, keep).map_err(|e| e.to_string())?;
  Ok(Some(target))
}

fn prune(dir: &Path, keep: usize) -> std::io::Result<()> {
  let mut names: Vec<String> = std::fs::read_dir(dir)?
    .filter_map(|e| e.ok()?.file_name().into_string().ok())
    .filter(|n| is_backup_name(n))
    .collect();
  names.sort_unstable_by(|a, b| b.cmp(a)); // newest first: the date leads the name
  for old in names.iter().skip(keep) {
    std::fs::remove_file(dir.join(old))?;
  }
  Ok(())
}
```

In `src-tauri/src/lib.rs` add the command above `run()` and register it:

```rust
use tauri::Manager;

/// Same folder and file name the SQL plugin uses for `sqlite:railboard.db`.
#[tauri::command]
async fn backup_database(app: tauri::AppHandle, file_name: String) -> Result<Option<String>, String> {
  let db = app.path().app_config_dir().map_err(|e| e.to_string())?.join("railboard.db");
  let dir = app.path().document_dir().map_err(|e| e.to_string())?.join("RailBoard Backups");
  let result = backup::backup(&db, &dir, &file_name, backup::KEEP).await;
  match &result {
    Ok(Some(path)) => log::info!("backup written: {}", path.display()),
    Ok(None) => log::info!("backup skipped: no database yet"),
    Err(e) => log::error!("backup failed: {e}"),
  }
  result.map(|path| path.map(|p| p.display().to_string()))
}
```

```rust
    // in run(), before .setup(...)
    .invoke_handler(tauri::generate_handler![backup_database])
```

Custom commands need no capability entry.

- [ ] **Step 5: Run the Rust tests**

Run: `(cd src-tauri && cargo test)`
Expected: 6 tests PASS (5 new + `job_numbers_are_unique_ignoring_case`).

- [ ] **Step 6: Write the failing TypeScript tests**

`src/app/desktop.spec.ts`, inside `describe('Desktop', ...)`:

```ts
  it('asks for a backup by file name and returns where it went', async () => {
    const asked: unknown[] = [];
    mockIPC((cmd, args) => {
      if (cmd !== 'backup_database') return;
      asked.push(args);
      return 'C:\\Users\\x\\Documents\\RailBoard Backups\\railboard-2026-09-30.db';
    });
    await expect(new Desktop().backup('railboard-2026-09-30.db')).resolves.toContain('RailBoard Backups');
    expect(asked).toEqual([{ fileName: 'railboard-2026-09-30.db' }]);
  });
```

`src/app/app.spec.ts`: give `render()` a second parameter and a `backup` mock, and return `desktop`:

```ts
  async function render(
    jobs = [ /* unchanged */ ],
    arrange: (mocks: { desktop: typeof desktop; repo: typeof repo }) => void = () => {},
  ) {
    // ...unchanged up to the desktop mock...
    const desktop = {
      onCloseRequested: vi.fn(async (guard: () => Promise<boolean>) => {
        canClose = guard;
      }),
      openUrl: vi.fn(),
      backup: vi.fn(async (_fileName: string): Promise<string | null> => 'C:\\backups\\x.db'),
    };
    arrange({ desktop, repo });
    // ...unchanged...
    return { fixture, el: fixture.nativeElement as HTMLElement, repo, desktop, canClose: () => canClose() };
  }
```

(`repo` and `desktop` are declared with `const` before `arrange` is called, so `typeof` works; move the parameter's type to a local `type Mocks` if the compiler complains about use-before-define.)

New tests:

```ts
  it("backs up the database before loading jobs, named by today's local date", async () => {
    const { desktop, repo } = await render();
    expect(desktop.backup).toHaveBeenCalledWith('railboard-2026-09-30.db');
    expect(desktop.backup.mock.invocationCallOrder[0]).toBeLessThan(repo.list.mock.invocationCallOrder[0]);
  });

  it('still shows the jobs when the backup fails, and says so', async () => {
    const { el } = await render(undefined, ({ desktop }) => desktop.backup.mockRejectedValue('disk full'));
    expect(el.querySelectorAll('tr.job-row')).toHaveLength(2);
    await vi.waitFor(() => expect(document.querySelector('.p-toast-summary')?.textContent).toContain('Could not back up the jobs'));
  });
```

- [ ] **Step 7: Run them to see them fail**

Run: `npx ng test --no-watch`
Expected: FAIL — `backup` is not a function on `Desktop`; `desktop.backup` not called.

- [ ] **Step 8: Implement**

`src/app/desktop.ts`:

```ts
import { invoke } from '@tauri-apps/api/core';
```

```ts
  /** Copies the database to Documents\RailBoard Backups and keeps the newest 30. Null = no database yet. */
  backup(fileName: string): Promise<string | null> {
    return invoke<string | null>('backup_database', { fileName });
  }
```

`src/app/app.ts`, in `ngOnInit` between the close guard and the load (import `todayIso` from `./jobs/dates`):

```ts
      await this.run('Could not back up the jobs', async () => void (await this.desktop.backup(`railboard-${todayIso()}.db`)));
```

- [ ] **Step 9: Full check**

Run: `npx ng test --no-watch && npx ng build && (cd src-tauri && cargo test)`
Expected: all green.

- [ ] **Step 10: See a real backup**

Start `npm run tauri dev` in the background (with `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222`). When the table shows, find the `backup written: <path>` line in the dev output and count the jobs in that file:

```bash
uv run python -c "import sqlite3,sys; print(sqlite3.connect(sys.argv[1]).execute('select count(*) from jobs').fetchone())" "<path from the log line>"
```

Expected: `(1087,)`. Stop the dev server and kill its process tree (`taskkill //PID <pid> //T //F`).

- [ ] **Step 11: Commit**

```bash
git add src-tauri/Cargo.toml src-tauri/Cargo.lock src-tauri/src/backup.rs src-tauri/src/lib.rs src/app/desktop.ts src/app/desktop.spec.ts src/app/app.ts src/app/app.spec.ts
git commit -m "feat: back up the database to Documents on every launch, keeping 30"
```

---

### Task 2: Log file

**Files:**
- Modify: `src-tauri/src/lib.rs`, `src-tauri/capabilities/default.json`, `package.json`
- Modify: `src/app/desktop.ts`, `src/app/desktop.spec.ts`, `src/app/app.ts`, `src/app/app.spec.ts`, `src/app/app.config.ts`, `src/app/toasts.ts`, `src/app/job-panel/job-panel.ts`
- Create: `src/app/error-logging.ts`, `src/app/error-logging.spec.ts`

**Interfaces:**
- Produces: `Desktop.log(level: 'info' | 'error', message: string): void` (never throws, never rejects). `LoggingErrorHandler` (an Angular `ErrorHandler`). `errorToast(summary: string, error: unknown, logDetails = true)` — pass `false` when the error text can hold an address or a file name; the toast still shows it behind Details, the log gets the summary only.
- Log file: `%LOCALAPPDATA%\com.donovangamboa.railboard\logs\railboard.log`, 1 MB per file, 5 kept, local time.

- [ ] **Step 1: Install the JS side and allow it**

```bash
npm install @tauri-apps/plugin-log
```

`src-tauri/capabilities/default.json` permissions become:

```json
    "core:default", "core:window:allow-destroy", "sql:default", "sql:allow-execute", "opener:default", "log:default"
```

- [ ] **Step 2: Turn the log plugin on for every build**

In `src-tauri/src/lib.rs`, replace the whole `.setup(...)` block and add the plugin first in the chain:

```rust
use tauri_plugin_log::{RotationStrategy, Target, TargetKind, TimezoneStrategy};

fn log_plugin<R: tauri::Runtime>() -> tauri::plugin::TauriPlugin<R> {
  let mut targets = vec![Target::new(TargetKind::LogDir { file_name: Some("railboard".into()) })];
  if cfg!(debug_assertions) {
    targets.push(Target::new(TargetKind::Stdout));
  }
  tauri_plugin_log::Builder::new()
    .targets(targets)
    .level(log::LevelFilter::Info)
    .max_file_size(1_000_000)
    .rotation_strategy(RotationStrategy::KeepSome(5))
    .timezone_strategy(TimezoneStrategy::UseLocal)
    .build()
}
```

```rust
  tauri::Builder::default()
    .plugin(log_plugin())
    .plugin(tauri_plugin_opener::init())
    // ...sql plugin and invoke_handler unchanged...
    .setup(|app| {
      log::info!("RailBoard {} started", app.package_info().version);
      Ok(())
    })
```

If a builder method name differs in the installed 2.10 crate, read it in `~/.cargo/registry/src/*/tauri-plugin-log-2.10.*/src/lib.rs` rather than guessing.

- [ ] **Step 3: Write the failing tests**

`src/app/desktop.spec.ts`:

```ts
  it('writes to the app log', async () => {
    const lines: unknown[] = [];
    mockIPC((cmd, args) => void (cmd === 'plugin:log|log' && lines.push((args as { message: string }).message)));
    new Desktop().log('error', 'Could not load jobs: database is locked');
    await vi.waitFor(() => expect(lines).toEqual(['Could not load jobs: database is locked']));
  });

  it('never throws when the log itself is broken', async () => {
    mockIPC(() => {
      throw new Error('log plugin missing');
    });
    expect(() => new Desktop().log('info', 'x')).not.toThrow();
    await new Promise((r) => setTimeout(r)); // an unhandled rejection here would fail the run
  });
```

`src/app/error-logging.spec.ts`:

```ts
import { ErrorHandler } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Desktop } from './desktop';
import { LoggingErrorHandler } from './error-logging';

describe('LoggingErrorHandler', () => {
  it('writes unexpected errors to the app log', () => {
    const log = vi.fn();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    TestBed.configureTestingModule({
      providers: [{ provide: ErrorHandler, useClass: LoggingErrorHandler }, { provide: Desktop, useValue: { log } }],
    });
    TestBed.inject(ErrorHandler).handleError(new Error('boom'));
    expect(log).toHaveBeenCalledWith('error', 'Unexpected error: Error: boom');
  });
});
```

`src/app/app.spec.ts`: add `log: vi.fn()` to the `desktop` mock, then:

```ts
  it('writes every error message to the app log', async () => {
    const { desktop } = await render(undefined, ({ repo }) => repo.list.mockRejectedValue(new Error('database is locked')));
    expect(desktop.log).toHaveBeenCalledWith('error', 'Could not load jobs: Error: database is locked');
  });

  it('keeps error text that can hold an address or a file name out of the log', async () => {
    const { fixture, desktop } = await render();
    // MessageService is provided by App itself, so ask App's injector.
    fixture.debugElement.injector.get(MessageService).add(errorToast('Could not open Maps', 'no handler for https://maps.example/?q=1+Elm+St', false));
    expect(desktop.log).toHaveBeenCalledWith('error', 'Could not open Maps');
    expect(desktop.log.mock.calls.flat().join(' ')).not.toContain('Elm');
  });
```

(Import `MessageService` from `@openng/optimus-ui/api` and `errorToast` from `./toasts`.)

- [ ] **Step 4: Run them to see them fail**

Run: `npx ng test --no-watch`
Expected: FAIL — `log` is not a function; `./error-logging` not found.

- [ ] **Step 5: Implement**

`src/app/desktop.ts`:

```ts
import { error as logError, info as logInfo } from '@tauri-apps/plugin-log';
```

```ts
  /** Adds a line to the app log. Summaries, counts and error text only: never a customer's name or phone. */
  log(level: 'info' | 'error', message: string): void {
    // A broken log must never break the app, or loop back into the error handler.
    try {
      (level === 'error' ? logError(message) : logInfo(message)).catch(() => {});
    } catch {
      /* same */
    }
  }
```

`src/app/error-logging.ts`:

```ts
import { ErrorHandler, Injectable, inject } from '@angular/core';
import { Desktop } from './desktop';

/** Errors nobody caught still reach the log file (spec §9). */
@Injectable()
export class LoggingErrorHandler extends ErrorHandler {
  private readonly desktop = inject(Desktop);

  override handleError(error: unknown): void {
    super.handleError(error);
    this.desktop.log('error', `Unexpected error: ${String(error)}`);
  }
}
```

`src/app/app.config.ts` providers, after `provideBrowserGlobalErrorListeners()`:

```ts
    { provide: ErrorHandler, useClass: LoggingErrorHandler },
```

`src/app/app.ts` constructor (import `takeUntilDestroyed` from `@angular/core/rxjs-interop`):

```ts
    // Every error message Dad sees is also in the log file, whoever raised it (spec §9).
    this.messages.messageObserver.pipe(takeUntilDestroyed()).subscribe((shown) => {
      for (const m of [shown].flat()) {
        if (m.severity !== 'error') continue;
        // logDetails false: the error text can hold an address or a file name, which the log never does.
        const details = m.data?.logDetails === false ? '' : (m.data?.details ?? m.detail ?? '');
        this.desktop.log('error', details ? `${m.summary}: ${details}` : `${m.summary}`);
      }
    });
```

`src/app/toasts.ts`:

```ts
/**
 * Plain words and a next step up front; the raw error stays behind Details for Donovan.
 * `logDetails` false keeps the raw error out of the log file (Maps and attachment errors can hold an address or a file name).
 */
export function errorToast(summary: string, error: unknown, logDetails = true): ToastMessageOptions {
  return { severity: 'error', summary, detail: NEXT_STEP, sticky: true, data: { details: String(error), logDetails } };
}
```

`src/app/job-panel/job-panel.ts`, the Maps failure: `errorToast('Could not open Maps', e)` → `errorToast('Could not open Maps', e, false)`. Existing tests that compare a whole error toast with `toEqual` gain `logDetails: true` in `data`.

- [ ] **Step 6: Full check**

Run: `npx ng test --no-watch && npx ng build && (cd src-tauri && cargo test)`
Expected: all green.

- [ ] **Step 7: See the real log**

Start `npm run tauri dev` in the background, wait for the table, stop it (kill the tree), then:

```bash
tail -5 "$LOCALAPPDATA/com.donovangamboa.railboard/logs/railboard.log"
```

Expected: a `RailBoard 0.1.0 started` line (whatever the version is) and a `backup written:` line, with local-time stamps. No customer names.

- [ ] **Step 8: Commit**

```bash
git add package.json package-lock.json src-tauri/capabilities/default.json src-tauri/src/lib.rs src/app/desktop.ts src/app/desktop.spec.ts src/app/error-logging.ts src/app/error-logging.spec.ts src/app/app.config.ts src/app/app.ts src/app/app.spec.ts src/app/toasts.ts src/app/job-panel
git commit -m "feat: write startup, backups and every error to a rotating log file"
```

---

### Task 3: The import parser (pure)

**Files:**
- Create: `src/app/import/old-jobs.ts`, `src/app/import/old-jobs.spec.ts`, `src/app/import/old-jobs.private.spec.ts`
- Modify: `package.json`, `tsconfig.spec.json`

**Interfaces:**
- Consumes: `JobDraft` (`src/app/jobs/job.ts`), `parseUsDate`, `toIso` (`src/app/jobs/dates.ts`).
- Produces:

```ts
export interface ImportJob { draft: JobDraft; done: boolean; standIn: boolean; row: number }
export interface ImportNote { row: number; jobNumber: string; name: string; reason: string }
export interface ImportPlan { jobs: ImportJob[]; attention: ImportNote[]; skipped: ImportNote[]; merged: number }
export class NotOldJobsFileError extends Error { readonly missing: string[] }
export function parseOldJobs(rows: unknown[][]): ImportPlan            // rows[0] is the header row
export function readOldJobsFile(bytes: Uint8Array): Promise<ImportPlan> // first sheet of an .xlsx
```

`row` is the Excel row number (header = 1). `attention` = imported, but look at it. `skipped` = not imported.

- [ ] **Step 1: Install**

```bash
npm install https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz
npm install -D @types/node@24
```

(The npm registry's `xlsx` is an old, unpatched 0.18; SheetJS publishes current builds only on its own CDN.)

`tsconfig.spec.json`:

```json
    "types": ["vitest/globals", "node"]
```

- [ ] **Step 2: Write the failing tests**

Create `src/app/import/old-jobs.spec.ts`. Every value here is made up.

```ts
import { NotOldJobsFileError, parseOldJobs } from './old-jobs';

const HEAD = ['Sign Off Date', 'Name', 'Phone Number', 'Location', 'Production Date', 'Price', 'Notes', 'Job Number', 'Status'];

/** One old-app row; override only what the test is about. */
function row(over: Record<string, unknown> = {}): unknown[] {
  const cells: Record<string, unknown> = {
    'Sign Off Date': new Date(Date.UTC(2026, 7, 1)),
    Name: 'Ann Lee',
    'Phone Number': '908-555-1234',
    Location: '1 Elm St',
    'Production Date': new Date(Date.UTC(2026, 8, 10)),
    Price: 2400,
    Notes: '',
    'Job Number': 50001,
    Status: 'Not Done',
    ...over,
  };
  return HEAD.map((h) => cells[h]);
}
const parse = (...rows: unknown[][]) => parseOldJobs([HEAD, ...rows]);
const numbers = (...rows: unknown[][]) => parse(...rows).jobs.map((j) => j.draft.jobNumber);

describe('parseOldJobs', () => {
  it('reads a clean row', () => {
    expect(parse(row())).toEqual({
      jobs: [
        {
          draft: {
            jobNumber: '50001', name: 'Ann Lee', phone: '9085551234', address: '1 Elm St', signOffDate: '2026-08-01',
            productionDate: '2026-09-10', priceCents: 240000, notes: '', installBy: null, noLimit: false,
          },
          done: false, standIn: false, row: 2,
        },
      ],
      attention: [], skipped: [], merged: 0,
    });
  });

  it('reads Done as done and anything else as open', () => {
    expect(parse(row({ Status: 'Done' }), row({ 'Job Number': 50002, Status: 'Not Done' })).jobs.map((j) => j.done)).toEqual([true, false]);
  });

  it('finds the columns by name, in any order', () => {
    const reversed = [...HEAD].reverse();
    const plan = parseOldJobs([reversed, [...row()].reverse()]);
    expect(plan.jobs[0].draft.name).toBe('Ann Lee');
  });

  it('refuses a sheet without the old columns and names what is missing', () => {
    const wrong = () => parseOldJobs([['Name', 'Amount'], ['Ann', 5]]);
    expect(wrong).toThrow(NotOldJobsFileError);
    expect(wrong).toThrow(/Job Number/);
    expect(() => parseOldJobs([])).toThrow(NotOldJobsFileError);
  });

  it('ignores blank rows but keeps counting Excel rows', () => {
    const plan = parse(row(), HEAD.map(() => null), row({ 'Job Number': null }));
    expect(plan.jobs.map((j) => [j.row, j.draft.jobNumber])).toEqual([[2, '50001'], [4, 'OLD-4']]);
  });

  describe('job numbers', () => {
    it.each([
      ['a blank', null],
      ['the old placeholder', 'Enter job number here'],
      ['an Excel date', new Date(Date.UTC(2023, 8, 25))],
      ['a date typed as text', '2023-09-25 00:00:00'],
    ])('gives %s a stand-in number from its row and lists it', (_what, typed) => {
      const plan = parse(row({ 'Job Number': typed }));
      expect(plan.jobs[0]).toMatchObject({ standIn: true, draft: { jobNumber: 'OLD-2' } });
      expect(plan.attention).toEqual([expect.objectContaining({ row: 2, jobNumber: 'OLD-2', name: 'Ann Lee' })]);
      expect(plan.skipped).toEqual([]);
    });

    it("keeps Dad's own stand-ins as typed", () => {
      const plan = parse(row({ 'Job Number': '00000' }), row({ 'Job Number': '111111 2222222', Name: 'Bo' }));
      expect(plan.jobs.map((j) => [j.draft.jobNumber, j.standIn])).toEqual([['00000', false], ['111111 2222222', false]]);
      expect(plan.attention).toEqual([]);
    });

    it('trims and drops a leading "job #"', () => {
      expect(numbers(row({ 'Job Number': '  job #50001 ' }), row({ 'Job Number': 'j0b # 50002' }))).toEqual(['50001', '50002']);
    });

    it('merges exact duplicate rows, with or without a job number', () => {
      const plan = parse(row(), row(), row({ 'Job Number': null }), row({ 'Job Number': null }));
      expect(plan.jobs.map((j) => j.draft.jobNumber)).toEqual(['50001', 'OLD-4']);
      expect(plan.merged).toBe(2);
    });

    it('gives a number already used by a different job a -2 stand-in, ignoring case', () => {
      const plan = parse(row({ 'Job Number': 'a50' }), row({ 'Job Number': 'A50', Name: 'Bo Diaz' }), row({ 'Job Number': 'A50', Name: 'Cy Ek' }));
      expect(plan.jobs.map((j) => [j.draft.jobNumber, j.standIn])).toEqual([['a50', false], ['A50-2', true], ['A50-3', true]]);
      expect(plan.attention.map((n) => [n.row, n.jobNumber])).toEqual([[3, 'A50-2'], [4, 'A50-3']]);
    });
  });

  describe('several job numbers on one row', () => {
    it('splits into one job per number when the prices line up', () => {
      const plan = parse(row({ 'Job Number': '50001 50002 50003', Price: '2400 1490 2530' }));
      expect(plan.jobs.map((j) => [j.draft.jobNumber, j.draft.priceCents, j.row])).toEqual([
        ['50001', 240000, 2], ['50002', 149000, 2], ['50003', 253000, 2],
      ]);
    });

    it.each(['50001 50002', '50010/11', '50020-50021', '50022 / 23'])('keeps "%s" with one total price as one job', (typed) => {
      const plan = parse(row({ 'Job Number': typed, Price: 3000 }));
      expect(plan.jobs.map((j) => [j.draft.jobNumber, j.draft.priceCents])).toEqual([[typed, 300000]]);
    });

    it.each([
      ['50001 50002', '100 200 300'],
      ['50001', '100 200'],
      ['50010/11', '100 200'],
      [null, '100 200'],
    ])('skips and lists "%s" with prices "%s": they do not line up', (typed, price) => {
      const plan = parse(row({ 'Job Number': typed, Price: price }));
      expect(plan.jobs).toEqual([]);
      expect(plan.skipped).toEqual([expect.objectContaining({ row: 2, name: 'Ann Lee' })]);
    });
  });

  describe('price', () => {
    it.each([
      [2400, 240000],
      [2400.5, 240050],
      ['cc17,090', 1709000],
      ['22.200', 2220000],
      ['$900', 90000],
      ['cc 5700', 570000],
      ['Ch2400.50', 240050],
      ['&1200', 120000],
      ['e 300', 30000],
      ['', null],
      [null, null],
    ])('reads %j as %j cents', (typed, cents) => {
      expect(parse(row({ Price: typed })).jobs[0].draft.priceCents).toBe(cents);
    });

    it('never keeps the payment prefix anywhere', () => {
      const plan = parse(row({ Price: 'cc 5700', Notes: 'gate' }), row({ 'Job Number': 50002, Price: 'ch call me' }));
      expect(JSON.stringify(plan)).not.toMatch(/cc|ch call/);
    });

    it('imports a job whose price cannot be read without a price, and lists it', () => {
      const plan = parse(row({ Price: 'call him' }));
      expect(plan.jobs[0].draft.priceCents).toBeNull();
      expect(plan.attention).toEqual([expect.objectContaining({ row: 2, jobNumber: '50001' })]);
    });
  });

  describe('phone', () => {
    it.each([
      ['(908) 555-1234', '9085551234'],
      ['1 908 555 1234', '9085551234'],
      [9085551234, '9085551234'],
      [' 555-1234 ', '555-1234'],
      ['call wife', 'call wife'],
      [null, ''],
    ])('reads %j as %j', (typed, phone) => {
      expect(parse(row({ 'Phone Number': typed })).jobs[0].draft.phone).toBe(phone);
    });

    it('drops a phone that is just the job number', () => {
      expect(parse(row({ 'Phone Number': 50001 })).jobs[0].draft.phone).toBe('');
    });
  });

  it('blanks the old location placeholder', () => {
    expect(parse(row({ Location: 'Enter location here' })).jobs[0].draft.address).toBe('');
  });

  it('keeps notes as typed', () => {
    expect(parse(row({ Notes: 'DONE pagado, llamar antes' })).jobs[0].draft.notes).toBe('DONE pagado, llamar antes');
  });

  describe('dates', () => {
    it.each([
      [new Date(Date.UTC(2026, 8, 10)), '2026-09-10'],
      ['2026-09-10', '2026-09-10'],
      ['2026-09-10 00:00:00', '2026-09-10'],
      ['9/10/26', '2026-09-10'],
    ])('reads production date %j', (typed, iso) => {
      expect(parse(row({ 'Production Date': typed })).jobs[0].draft.productionDate).toBe(iso);
    });

    it.each(['soon', '2026-13-45', null])('skips and lists a row whose production date is %j', (typed) => {
      const plan = parse(row({ 'Production Date': typed }), row({ 'Job Number': 50002 }));
      expect(numbers(row({ 'Production Date': typed }), row({ 'Job Number': 50002 }))).toEqual(['50002']);
      expect(plan.skipped).toEqual([expect.objectContaining({ row: 2, jobNumber: '50001', name: 'Ann Lee' })]);
    });

    it('leaves a blank sign-off date blank, and lists one it cannot read', () => {
      const plan = parse(row({ 'Sign Off Date': null }), row({ 'Job Number': 50002, 'Sign Off Date': 'last week' }));
      expect(plan.jobs.map((j) => j.draft.signOffDate)).toEqual([null, null]);
      expect(plan.attention.map((n) => n.row)).toEqual([3]);
    });
  });

  it('imports a row with no name as "(no name)" and lists it', () => {
    const plan = parse(row({ Name: '  ' }));
    expect(plan.jobs[0].draft.name).toBe('(no name)');
    expect(plan.attention.map((n) => n.row)).toEqual([2]);
  });
});
```

- [ ] **Step 3: Run them to see them fail**

Run: `npx ng test --no-watch`
Expected: FAIL — cannot find `./old-jobs`.

- [ ] **Step 4: Implement**

Create `src/app/import/old-jobs.ts`:

```ts
import { parseUsDate, toIso } from '../jobs/dates';
import { JobDraft } from '../jobs/job';

/** The columns the old FC_Helper app wrote (spec §8). */
export const OLD_COLUMNS = [
  'Sign Off Date', 'Name', 'Phone Number', 'Location', 'Production Date', 'Price', 'Notes', 'Job Number', 'Status',
] as const;
type OldColumn = (typeof OLD_COLUMNS)[number];

export interface ImportJob {
  draft: JobDraft;
  done: boolean;
  /** OLD-<row> or <number>-2: made up by the import. It says where the row was, not which job it is. */
  standIn: boolean;
  /** Excel row; the header is row 1. */
  row: number;
}

export interface ImportNote {
  row: number;
  jobNumber: string;
  name: string;
  reason: string;
}

export interface ImportPlan {
  jobs: ImportJob[];
  /** Imported, but worth a look. */
  attention: ImportNote[];
  /** Not imported: fix the row in Excel and import again. */
  skipped: ImportNote[];
  /** Exact duplicate rows folded into one job. */
  merged: number;
}

export class NotOldJobsFileError extends Error {
  constructor(readonly missing: string[]) {
    super(`It has no ${missing.join(', ')} column${missing.length === 1 ? '' : 's'}.`);
  }
}

const DATE_TEXT = /^(\d{4})-(\d{2})-(\d{2})( 00:00:00)?$/;
const pad = (n: number) => String(n).padStart(2, '0');

function text(v: unknown): string {
  if (v === null || v === undefined) return '';
  // SheetJS date cells are UTC midnights: read them with UTC getters or evenings shift a day.
  if (v instanceof Date) return `${v.getUTCFullYear()}-${pad(v.getUTCMonth() + 1)}-${pad(v.getUTCDate())}`;
  return String(v).trim();
}

/** YYYY-MM-DD, null for blank, 'invalid' for anything else. */
function cellDate(v: unknown): string | null | 'invalid' {
  const t = text(v);
  if (!t) return null;
  const iso = DATE_TEXT.exec(t);
  const d = iso ? parseUsDate(`${iso[2]}/${iso[3]}/${iso[1]}`) : parseUsDate(t);
  return d instanceof Date ? toIso(d) : 'invalid';
}

/** Cents for each price in the cell. Letters and symbols in front were the payment method: dropped, never kept. */
export function parsePrices(v: unknown): number[] | 'unreadable' {
  if (typeof v === 'number') return [Math.round(v * 100)];
  const prices: number[] = [];
  for (const token of text(v).split(/\s+/).filter(Boolean)) {
    if (/^([a-z]{1,2}|[$&]+)$/i.test(token)) continue; // "cc 5700": the prefix standing alone (words like "call" stay unreadable)
    const m = /^[a-z$&]*([\d.,]+)$/i.exec(token);
    if (!m) return 'unreadable';
    let n = m[1].replaceAll(',', '');
    if (/^\d+\.\d{3}$/.test(n)) n = n.replace('.', ''); // 22.200 = 22,200
    if (!/^\d+(\.\d{1,2})?$/.test(n)) return 'unreadable';
    prices.push(Math.round(Number(n) * 100));
  }
  return prices;
}

/** Ten clean digits (a leading 1 dropped), blank when it is just the job number, otherwise as typed. */
export function cleanPhone(v: unknown, jobNumber: string): string {
  const typed = text(v);
  let digits = typed.replace(/\D/g, '');
  if (digits && digits === jobNumber.replace(/\D/g, '')) return '';
  if (digits.length === 11 && digits.startsWith('1')) digits = digits.slice(1);
  return digits.length === 10 ? digits : typed;
}

/** Spec §8: turns the old sheet's rows (header first) into jobs to write, rows to look at and rows left out. */
export function parseOldJobs(rows: unknown[][]): ImportPlan {
  const header = (rows[0] ?? []).map(text);
  const missing = OLD_COLUMNS.filter((c) => !header.includes(c));
  if (missing.length) throw new NotOldJobsFileError(missing);
  const at = (r: unknown[], c: OldColumn): unknown => r[header.indexOf(c)];

  const plan: ImportPlan = { jobs: [], attention: [], skipped: [], merged: 0 };
  const byNumber = new Map<string, string>(); // lower-case job number -> what the job holds
  const standIns = new Set<string>(); // what each OLD- job holds: their numbers differ, so compare the rest

  rows.slice(1).forEach((r, i) => {
    const row = i + 2;
    if (r.every((v) => text(v) === '')) return;
    const typed = text(at(r, 'Job Number')).replace(/^j[o0]b\s*#\s*/i, '').trim();
    const name = text(at(r, 'Name'));
    const note = (list: ImportNote[], reason: string, jobNumber = typed): void => void list.push({ row, jobNumber, name, reason });

    const production = cellDate(at(r, 'Production Date'));
    if (production === null || production === 'invalid') {
      return note(plan.skipped, `production date "${text(at(r, 'Production Date'))}" can't be read`);
    }
    const noNumber = !typed ? 'no job number' : /^enter/i.test(typed) ? 'no job number' : DATE_TEXT.test(typed) ? 'the job number was a date' : null;
    const read = parsePrices(at(r, 'Price'));
    const prices = read === 'unreadable' ? [] : read;
    const nums = noNumber ? [] : (typed.match(/\d+/g) ?? []);
    const split = nums.length > 1 && /^[\d\s-]+$/.test(typed) && prices.length === nums.length;
    if (!split && prices.length > 1) {
      return note(plan.skipped, `${Math.max(nums.length, 1)} job number${nums.length > 1 ? 's' : ''} but ${prices.length} prices`);
    }

    const signOff = cellDate(at(r, 'Sign Off Date'));
    const location = text(at(r, 'Location'));
    const base = {
      name: name || '(no name)',
      phone: cleanPhone(at(r, 'Phone Number'), typed),
      address: /^enter/i.test(location) ? '' : location,
      signOffDate: signOff === 'invalid' ? null : signOff,
      productionDate: production,
      notes: text(at(r, 'Notes')),
      installBy: null,
      noLimit: false,
    };
    const done = /^done$/i.test(text(at(r, 'Status')));
    const pairs: [string, number | null][] = split
      ? nums.map((n, k) => [n, prices[k]])
      : [[noNumber ? `OLD-${row}` : typed, prices[0] ?? null]];

    let added = false;
    for (const [number, priceCents] of pairs) {
      const holds = JSON.stringify([base, priceCents, done]);
      let jobNumber = number;
      let standIn = false;
      if (noNumber) {
        if (standIns.has(holds)) { plan.merged++; continue; }
        standIns.add(holds);
        standIn = true;
        note(plan.attention, `${noNumber}; imported as ${jobNumber}`, jobNumber);
      } else if (byNumber.has(number.toLowerCase())) {
        if (byNumber.get(number.toLowerCase()) === holds) { plan.merged++; continue; }
        for (let k = 2; byNumber.has(jobNumber.toLowerCase()); k++) jobNumber = `${number}-${k}`;
        standIn = true;
        note(plan.attention, `job number ${number} is already used by another row; imported as ${jobNumber}`, jobNumber);
      }
      byNumber.set(jobNumber.toLowerCase(), holds);
      plan.jobs.push({ draft: { jobNumber, ...base, priceCents }, done, standIn, row });
      added = true;
    }
    if (!added) return;
    // Reasons never quote the price cell: it can carry the payment prefix.
    if (read === 'unreadable') note(plan.attention, "the price can't be read, so it was left blank", pairs[0][0]);
    if (signOff === 'invalid') note(plan.attention, `sign-off date "${text(at(r, 'Sign Off Date'))}" can't be read, so it was left blank`, pairs[0][0]);
    if (!name) note(plan.attention, 'no name', pairs[0][0]);
  });
  return plan;
}

/** Reads the first sheet of the old app's jobs.xlsx. SheetJS loads only when an import starts. */
export async function readOldJobsFile(bytes: Uint8Array): Promise<ImportPlan> {
  const XLSX = await import('xlsx');
  const book = XLSX.read(bytes, { cellDates: true });
  const sheet = book.Sheets[book.SheetNames[0]];
  if (!sheet) throw new NotOldJobsFileError([...OLD_COLUMNS]);
  // blankrows + header:1 keep array positions equal to Excel rows, which OLD-<row> depends on.
  return parseOldJobs(XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: null, blankrows: true }));
}
```

Notes for the implementer:
- `JobDraft`'s key order in the `draft` object does not matter to `toEqual`.
- The `-2` attention note for row 3 in the "ignoring case" test must carry `jobNumber: 'A50-2'` (the number as that row typed it, plus the suffix).
- If `XLSX.read` needs `type: 'array'` for a `Uint8Array` in 0.20.3, the private check in Step 6 will say so; check `node_modules/xlsx/types/index.d.ts`.

- [ ] **Step 5: Run the tests**

Run: `npx ng test --no-watch`
Expected: all `parseOldJobs` tests PASS. Fix the parser, not the tests, on any failure.

- [ ] **Step 6: Counts-only check against the real file**

Create `src/app/import/old-jobs.private.spec.ts`:

```ts
import { existsSync, readFileSync } from 'node:fs';
import { readOldJobsFile } from './old-jobs';

const FILE = 'private/jobs.xlsx';

// Dad's real export is gitignored and only on Donovan's machine, so this skips everywhere else.
// Counts only: no customer data may appear in a test.
describe.skipIf(!existsSync(FILE))('the real old jobs file (2026-09-30 export)', () => {
  it('imports every row', async () => {
    const plan = await readOldJobsFile(new Uint8Array(readFileSync(FILE)));
    expect(plan.skipped).toHaveLength(0);
    expect(plan.jobs).toHaveLength(1087);
    expect(plan.jobs.filter((j) => !j.done)).toHaveLength(39);
    expect(plan.jobs.filter((j) => j.standIn)).toHaveLength(10);
    expect(plan.merged).toBe(8);
  });
});
```

Run: `npx ng test --no-watch`
Expected: PASS and **not skipped** on this machine (the run lists the test by name). The numbers come from the reference dry run of 2026-09-30.

- [ ] **Step 7: Field-by-field check against the reference (local only, nothing committed)**

Build a reference database from the Python dry-run script, in the scratchpad:

```bash
SCRATCH="<this session's scratchpad directory>"
cp "$APPDATA/com.donovangamboa.railboard/railboard.db" "$SCRATCH/ref.db"
uv run --with openpyxl python private/import_reference.py private/jobs.xlsx "$SCRATCH/ref.csv" "$SCRATCH/ref.db"
```

Create `src/app/import/compare.scratch.spec.ts` (**do not commit; delete in this step**), with `<SCRATCH>` filled in:

```ts
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { readOldJobsFile } from './old-jobs';

it('matches the reference import field by field', async () => {
  const plan = await readOldJobsFile(new Uint8Array(readFileSync('private/jobs.xlsx')));
  const ref = new Map(
    new DatabaseSync('<SCRATCH>/ref.db', { readOnly: true }).prepare('SELECT * FROM jobs').all().map((r) => [String(r['job_number']).toLowerCase(), r]),
  );
  const diffs: string[] = [];
  for (const { draft: d, done, row } of plan.jobs) {
    const want = ref.get(d.jobNumber.toLowerCase());
    ref.delete(d.jobNumber.toLowerCase());
    if (!want) { diffs.push(`row ${row}: job number not in the reference`); continue; }
    const got: Record<string, unknown> = {
      name: d.name, phone: d.phone, address: d.address, sign_off_date: d.signOffDate, production_date: d.productionDate,
      price_cents: d.priceCents, notes: d.notes, status: done ? 'done' : 'open',
    };
    for (const [k, v] of Object.entries(got)) if (want[k] !== v) diffs.push(`row ${row}: ${k}`);
  }
  for (const r of ref.values()) diffs.push(`reference job id ${r['id']} is missing from the parse`);
  expect(diffs).toEqual([]);
});
```

Run: `npx ng test --no-watch`
Expected: PASS with no diffs. Every diff is a parser bug unless the spec text plainly supports the TypeScript result (for example, a sign-off date typed as `9/1/24`, which the reference script could not read); list any such case in the task report. Then:

```bash
rm src/app/import/compare.scratch.spec.ts
git status --short   # must not show the scratch spec
```

- [ ] **Step 8: Check the build**

Run: `npx ng test --no-watch && npx ng build && (cd src-tauri && cargo test)`
Expected: all green; the build output shows `xlsx` in a lazy chunk, not in the initial bundle. If the build warns that `xlsx` is CommonJS, add `"allowedCommonJsDependencies": ["xlsx"]` to the build options in `angular.json`.

- [ ] **Step 9: Commit**

```bash
git add package.json package-lock.json tsconfig.spec.json src/app/import/old-jobs.ts src/app/import/old-jobs.spec.ts src/app/import/old-jobs.private.spec.ts
git commit -m "feat: parse the old app's jobs sheet by the spec's import rules"
```

(Add `angular.json` if Step 8 changed it.)

---

### Task 4: Writing an import

**Files:**
- Modify: `src/app/jobs/jobs.repository.ts`, `src/app/jobs/jobs.store.ts`, `src/app/jobs/jobs.store.spec.ts`
- Create: `src/app/jobs/jobs.import.spec.ts`

**Interfaces:**
- Consumes: `ImportJob` from Task 3.
- Produces: `JobsRepository.importJobs(jobs: readonly ImportJob[], today: string): Promise<void>` and `JobsStore.importJobs(jobs: readonly ImportJob[]): Promise<void>` (writes, then reloads).

An import **only adds** (spec §8). A job number that is already in RailBoard is left exactly as it is, so the write is one kind of statement: `INSERT … ON CONFLICT DO NOTHING`.

How it stays safe without a transaction: the SQL plugin hands each call to a connection pool, so `BEGIN … COMMIT` across calls is unreliable. Instead each `INSERT` carries up to 2000 rows and is atomic on its own (Dad's whole file is one statement), and because existing jobs are skipped, running the import again after a failure simply finishes it.

- [ ] **Step 1: Write the failing tests against real SQLite**

Create `src/app/jobs/jobs.import.spec.ts`:

```ts
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { TestBed } from '@angular/core/testing';
import { ImportJob } from '../import/old-jobs';
import { DB_LOADER, JobsRepository, SqlDb } from './jobs.repository';

/** The app's migrations in an in-memory SQLite, behind the plugin's interface ($1 → ?1). */
function sqliteDb(): SqlDb {
  const db = new DatabaseSync(':memory:');
  for (const file of readdirSync('src-tauri/migrations').sort()) db.exec(readFileSync(`src-tauri/migrations/${file}`, 'utf8'));
  const prepare = (sql: string) => db.prepare(sql.replace(/\$(\d+)/g, '?$1'));
  type Value = string | number | null;
  return {
    select: async <T>(sql: string, values: unknown[] = []) => prepare(sql).all(...(values as Value[])) as T,
    execute: async (sql: string, values: unknown[] = []) => prepare(sql).run(...(values as Value[])),
  };
}

function job(jobNumber: string, over: Partial<ImportJob['draft']> = {}, flags: Partial<ImportJob> = {}): ImportJob {
  return {
    draft: {
      jobNumber, name: 'Ann Lee', phone: '9085551234', address: '1 Elm St', signOffDate: null, productionDate: '2026-09-10',
      priceCents: 240000, notes: '', installBy: null, noLimit: false, ...over,
    },
    done: false, standIn: false, row: 2, ...flags,
  };
}

describe('JobsRepository.importJobs', () => {
  let repo: JobsRepository;
  const find = async (jobNumber: string) => (await repo.list()).find((j) => j.jobNumber === jobNumber)!;

  beforeEach(() => {
    const db = sqliteDb();
    TestBed.configureTestingModule({ providers: [{ provide: DB_LOADER, useValue: () => Promise.resolve(db) }] });
    repo = TestBed.inject(JobsRepository);
  });

  it('adds new jobs, stamping done ones with the import date', async () => {
    await repo.importJobs([job('50001'), job('50002', {}, { done: true })], '2026-09-30');
    expect(await find('50001')).toMatchObject({ status: 'open', completedAt: null, priceCents: 240000 });
    expect(await find('50002')).toMatchObject({ status: 'done', completedAt: '2026-09-30' });
  });

  it('never changes a job that is already in RailBoard, whatever the case of its number', async () => {
    await repo.create({ ...job('a50').draft, installBy: '2026-10-15', noLimit: true });
    const before = await repo.list();
    await repo.importJobs([job('A50', { name: 'Someone Else', priceCents: 1, notes: 'from the file' }, { done: true })], '2026-09-30');
    expect(await repo.list()).toEqual(before);
  });

  it('adds only the missing jobs when the same file is imported again', async () => {
    const file = [job('50001'), job('50002', {}, { done: true }), job('OLD-4', {}, { standIn: true })];
    await repo.importJobs(file.slice(0, 2), '2026-09-30');
    const first = await repo.list();
    await repo.importJobs(file, '2026-10-05');
    const second = await repo.list();
    expect(second).toHaveLength(3);
    expect(second.filter((j) => j.jobNumber !== 'OLD-4')).toEqual(first.filter((j) => j.jobNumber !== 'OLD-4'));
    await repo.importJobs(file, '2026-10-06');
    expect(await repo.list()).toEqual(second);
  });

  it('imports more rows than fit in one statement', async () => {
    await repo.importJobs(Array.from({ length: 2001 }, (_, i) => job(`N${i}`)), '2026-09-30');
    expect(await repo.list()).toHaveLength(2001);
  });

  it('does nothing for an empty file', async () => {
    await repo.importJobs([], '2026-09-30');
    expect(await repo.list()).toEqual([]);
  });
});
```

Add to `src/app/jobs/jobs.store.spec.ts`, following that file's existing mock-repository setup (add `importJobs: vi.fn(async () => {})` to its mock):

```ts
  it('writes an import with today as the import date, then reloads', async () => {
    const file = [{ draft: makeJob({ jobNumber: '50001' }), done: true, standIn: false, row: 2 }];
    await store.importJobs(file);
    expect(repo.importJobs).toHaveBeenCalledWith(file, store.today());
    expect(repo.list.mock.invocationCallOrder.at(-1)).toBeGreaterThan(repo.importJobs.mock.invocationCallOrder[0]);
  });
```

- [ ] **Step 2: Run them to see them fail**

Run: `npx ng test --no-watch`
Expected: FAIL — `importJobs` is not a function.

- [ ] **Step 3: Implement**

`src/app/jobs/jobs.repository.ts` (import `ImportJob` from `../import/old-jobs`):

```ts
const IMPORT_COLUMNS = [
  'job_number', 'name', 'phone', 'address', 'sign_off_date', 'production_date', 'price_cents', 'notes', 'status', 'completed_at',
] as const;
/** Rows per INSERT: 2000 × 10 columns stays under SQLite's 32,766 bound values, and one statement is atomic. */
const IMPORT_CHUNK = 2000;
```

```ts
  /**
   * Adds the file's jobs (spec §8). A job number already here is left exactly as it is,
   * so running the same import again changes nothing.
   */
  async importJobs(jobs: readonly ImportJob[], today: string): Promise<void> {
    const db = await this.db();
    const width = IMPORT_COLUMNS.length;
    for (let start = 0; start < jobs.length; start += IMPORT_CHUNK) {
      const chunk = jobs.slice(start, start + IMPORT_CHUNK);
      const values = chunk.map((_, r) => `(${IMPORT_COLUMNS.map((_, c) => `$${r * width + c + 1}`).join(', ')})`).join(', ');
      const params = chunk.flatMap(({ draft: d, done }) => [
        d.jobNumber, d.name, d.phone, d.address, d.signOffDate, d.productionDate, d.priceCents, d.notes,
        done ? 'done' : 'open', done ? today : null,
      ]);
      await db.execute(`INSERT INTO jobs (${IMPORT_COLUMNS.join(', ')}) VALUES ${values} ON CONFLICT DO NOTHING`, params);
    }
  }
```

(`ON CONFLICT DO NOTHING` without a column list covers the job-number uniqueness however migration 1 declares it.)

`src/app/jobs/jobs.store.ts`:

```ts
  /** Writes an import, then reloads so the table shows it. */
  async importJobs(jobs: readonly ImportJob[]): Promise<void> {
    await this.repo.importJobs(jobs, this.today());
    await this.load();
  }
```

- [ ] **Step 4: Run the tests**

Run: `npx ng test --no-watch`
Expected: PASS.

- [ ] **Step 5: Full check and commit**

Run: `npx ng test --no-watch && npx ng build && (cd src-tauri && cargo test)`

```bash
git add src/app/jobs/jobs.repository.ts src/app/jobs/jobs.import.spec.ts src/app/jobs/jobs.store.ts src/app/jobs/jobs.store.spec.ts
git commit -m "feat: write an import that only adds jobs and never changes existing ones"
```

---

### Task 5: Settings dialog with Import from Excel…

**Files:**
- Create: `src/app/settings/settings-dialog.ts`, `settings-dialog.html`, `settings-dialog.css`, `settings-dialog.spec.ts`
- Modify: `src/app/import/old-jobs.ts`, `src/app/import/old-jobs.spec.ts` (add `importPreview`)
- Modify: `src/app/app.ts`, `src/app/app.html`, `src/app/app.css`, `src/app/app.spec.ts`, `scripts/visual-check.mjs`

**Interfaces:**
- Consumes: `readOldJobsFile`, `ImportPlan`, `NotOldJobsFileError` (Task 3); `JobsStore.importJobs`, `JobsStore.jobs` (Task 4); `Desktop.backup`, `Desktop.log` (Tasks 1–2); `errorToast` (`src/app/toasts.ts`); `formatDate`, `formatPhone`, `formatPrice` (`src/app/jobs/format.ts`).
- Produces:

```ts
// old-jobs.ts
export interface ImportDifference { jobNumber: string; name: string; field: string; file: string; here: string }
export interface ImportPreview { toAdd: ImportJob[]; alreadyHere: number; differences: ImportDifference[] }
export function importPreview(jobs: readonly ImportJob[], existing: readonly Job[]): ImportPreview

// settings-dialog.ts
@Component({ selector: 'app-settings-dialog' })
export class SettingsDialog { readonly visible = model(false); readonly closed = output<void>(); }
```

`toAdd` = not in RailBoard yet; only these are written. `alreadyHere` = job number already in RailBoard (ignoring case); never changed. `differences` = for those jobs, each field where the file and RailBoard disagree, both values as Dad sees them on screen (`jobNumber` and `name` are RailBoard's).

**Screen copy (use exactly):**

| Where | Text |
|-------|------|
| Top bar button | `Settings` (icon `pi pi-cog`, outlined, after Add Job) |
| Dialog title | `Settings` |
| Section heading | `Bring in jobs from the old app` |
| Section text | `Pick the jobs.xlsx file from the old app. You'll see what will happen before anything changes.` |
| Button | `Import from Excel…` (icon `pi pi-file-import`) |
| Preview heading | `Import from {file name}` |
| Preview line | `{toAdd} jobs to add.` plus, when alreadyHere > 0, ` {alreadyHere} already in RailBoard (they will not be changed).` |
| Merged line (when > 0) | `{merged} repeated rows were combined.` |
| Differences heading (when > 0) | `Different in the file ({count})` + text `These jobs are already in RailBoard and stay as they are. If the file is right, edit the job in RailBoard.` |
| Difference item | `Job {jobNumber}, {name}: {field} is "{file}" in the file and "{here}" in RailBoard` |
| Attention heading | `Check these after importing ({count})` (only rows that are being added) |
| Skipped heading | `Not imported ({count})` + text `Fix these rows in the Excel file, then import again.` |
| List item | `Row {row}: {name}, {reason}` |
| Backup line | `A backup is saved in Documents\RailBoard Backups first.` |
| Buttons | `Import {toAdd} jobs` (primary, icon `pi pi-check`) · `Cancel` (outlined) |
| Nothing to add, some already here | `Every job in this file is already in RailBoard.` and only `Cancel` |
| Nothing in the file | `There are no jobs to import in this file.` and only `Cancel` |
| Success toast | summary `Imported {toAdd} jobs` |
| Wrong file toast | summary `This is not the old jobs file`, detail `{error message} Pick the jobs.xlsx file from the old app.` (error, sticky) |
| Unreadable file toast | `errorToast('Could not read that file', e)` |
| Backup failed toast | `errorToast('Could not make the backup, so nothing was imported', e)` |
| Import failed toast | summary `The import did not finish`, detail `Try Import again; it is safe to repeat. A backup from just before is in Documents\RailBoard Backups. If it keeps happening, call Donovan.` (error, sticky, `data.details`) |

- [ ] **Step 1: Failing tests for `importPreview`**

Add to `src/app/import/old-jobs.spec.ts` (import `importPreview`, the `Job` type from `../jobs/job`, and `makeJob` from `../jobs/testing`):

```ts
describe('importPreview', () => {
  const file = (jobNumber: string, over: Partial<ImportJob['draft']> = {}, flags: Partial<ImportJob> = {}): ImportJob => ({
    draft: {
      jobNumber, name: 'Ann Lee', phone: '9085551234', address: '1 Elm St', signOffDate: null, productionDate: '2026-09-10',
      priceCents: 240000, notes: '', installBy: null, noLimit: false, ...over,
    },
    done: false, standIn: false, row: 2, ...flags,
  });
  const here = (jobNumber: string, over: Partial<Job> = {}) =>
    makeJob({ jobNumber, name: 'Ann Lee', phone: '9085551234', address: '1 Elm St', signOffDate: null, productionDate: '2026-09-10', priceCents: 240000, ...over });

  it('adds only the jobs RailBoard does not have, matching job numbers whatever their case', () => {
    const preview = importPreview([file('50001'), file('A50'), file('50003')], [here('a50')]);
    expect(preview.toAdd.map((j) => j.draft.jobNumber)).toEqual(['50001', '50003']);
    expect(preview).toMatchObject({ alreadyHere: 1, differences: [] });
  });

  it('lists every field where the file and RailBoard disagree, as they read on screen', () => {
    const preview = importPreview(
      [file('50001', { name: 'Ann Lee-Smith', phone: '', signOffDate: '2026-09-01', priceCents: null, notes: 'gate' }, { done: true })],
      [here('50001', { installBy: '2026-10-15', noLimit: true })],
    );
    expect(preview.toAdd).toEqual([]);
    expect(preview.differences).toEqual([
      { jobNumber: '50001', name: 'Ann Lee', field: 'Name', file: 'Ann Lee-Smith', here: 'Ann Lee' },
      { jobNumber: '50001', name: 'Ann Lee', field: 'Phone', file: '(blank)', here: '(908) 555-1234' },
      { jobNumber: '50001', name: 'Ann Lee', field: 'Sign off date', file: '09/01/2026', here: '(blank)' },
      { jobNumber: '50001', name: 'Ann Lee', field: 'Price', file: '(blank)', here: '$2,400.00' },
      { jobNumber: '50001', name: 'Ann Lee', field: 'Notes', file: 'gate', here: '(blank)' },
      { jobNumber: '50001', name: 'Ann Lee', field: 'Status', file: 'Done', here: 'Not done' },
    ]);
  });

  it('does not compare made-up numbers: OLD-4 is only a row position, not the same job', () => {
    const preview = importPreview([file('OLD-4', { name: 'Someone Else' }, { standIn: true })], [here('OLD-4')]);
    expect(preview).toEqual({ toAdd: [], alreadyHere: 1, differences: [] });
  });
});
```

Run: `npx ng test --no-watch` → FAIL (`importPreview` is not exported).

Implement in `src/app/import/old-jobs.ts` (import `Job` from `../jobs/job` and the three formatters from `../jobs/format`):

```ts
export interface ImportDifference {
  /** The job as RailBoard has it. */
  jobNumber: string;
  name: string;
  field: string;
  file: string;
  here: string;
}

export interface ImportPreview {
  /** Not in RailBoard yet: the only jobs an import writes. */
  toAdd: ImportJob[];
  /** Already in RailBoard: an import never changes them (spec §8). */
  alreadyHere: number;
  differences: ImportDifference[];
}

type Compared = Pick<Job, 'name' | 'phone' | 'address' | 'signOffDate' | 'productionDate' | 'priceCents' | 'notes'> & { done: boolean };

/** Each compared field as it reads on screen, so "9085551234" and "(908) 555-1234" are not a difference. */
const COMPARED: [string, (job: Compared) => string][] = [
  ['Name', (j) => j.name],
  ['Phone', (j) => formatPhone(j.phone)],
  ['Address', (j) => j.address],
  ['Sign off date', (j) => formatDate(j.signOffDate)],
  ['Production date', (j) => formatDate(j.productionDate)],
  ['Price', (j) => formatPrice(j.priceCents)],
  ['Notes', (j) => j.notes],
  ['Status', (j) => (j.done ? 'Done' : 'Not done')],
];

/** What an import will do, given the jobs already in RailBoard (matched by job number ignoring case, like the database). */
export function importPreview(jobs: readonly ImportJob[], existing: readonly Job[]): ImportPreview {
  const byNumber = new Map(existing.map((j) => [j.jobNumber.toLowerCase(), j]));
  const preview: ImportPreview = { toAdd: [], alreadyHere: 0, differences: [] };
  for (const job of jobs) {
    const ours = byNumber.get(job.draft.jobNumber.toLowerCase());
    if (!ours) {
      preview.toAdd.push(job);
      continue;
    }
    preview.alreadyHere++;
    if (job.standIn) continue; // a made-up number says where the row was, not which job it is
    const inFile = { ...job.draft, done: job.done };
    const inApp = { ...ours, done: ours.status === 'done' };
    for (const [field, show] of COMPARED) {
      const [file, here] = [show(inFile) || '(blank)', show(inApp) || '(blank)'];
      if (file !== here) preview.differences.push({ jobNumber: ours.jobNumber, name: ours.name, field, file, here });
    }
  }
  return preview;
}
```

Run: `npx ng test --no-watch` → PASS.

- [ ] **Step 2: Write the failing dialog tests**

Create `src/app/settings/settings-dialog.spec.ts`:

```ts
import { TestBed } from '@angular/core/testing';
import { MessageService } from '@openng/optimus-ui/api';
import * as XLSX from 'xlsx';
import { Desktop } from '../desktop';
import { JobsRepository } from '../jobs/jobs.repository';
import { makeJob } from '../jobs/testing';
import { SettingsDialog } from './settings-dialog';

const HEAD = ['Sign Off Date', 'Name', 'Phone Number', 'Location', 'Production Date', 'Price', 'Notes', 'Job Number', 'Status'];
const GOOD = [
  HEAD,
  [null, 'Ann Lee', '9085551234', '1 Elm St', '2026-09-10', 2400, '', 50001, 'Not Done'],
  [null, 'Bo Diaz', '', '', '2026-09-11', 'cc 900', '', 'J1', 'Done'],
  [null, 'Cy Ek', '', '', '2026-09-12', null, '', null, 'Not Done'],
  [null, 'Di Fox', '', '', 'soon', null, '', 50004, 'Not Done'],
];

function xlsx(rows: unknown[][], name = 'jobs.xlsx'): File {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), 'Jobs');
  return new File([XLSX.write(book, { type: 'array', bookType: 'xlsx' })], name);
}

describe('SettingsDialog', () => {
  async function render(arrange: (m: { desktop: typeof desktop; repo: typeof repo }) => void = () => {}) {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 8, 30, 21, 0)); // 9 pm local: still the 30th
    // Already in RailBoard: the file's J1, the same except that the file says Done.
    const j1 = makeJob({ id: 1, jobNumber: 'j1', name: 'Bo Diaz', phone: '', address: '', signOffDate: null, productionDate: '2026-09-11', priceCents: 90000 });
    const repo = { list: vi.fn(async () => [j1]), importJobs: vi.fn(async () => {}) };
    const desktop = { backup: vi.fn(async (_name: string): Promise<string | null> => 'C:\\backups\\x.db'), log: vi.fn() };
    arrange({ desktop, repo });
    await TestBed.configureTestingModule({
      imports: [SettingsDialog],
      providers: [MessageService, { provide: JobsRepository, useValue: repo }, { provide: Desktop, useValue: desktop }],
    }).compileComponents();
    const fixture = TestBed.createComponent(SettingsDialog);
    fixture.componentRef.setInput('visible', true);
    await TestBed.inject(JobsStore).load();
    await fixture.whenStable();
    const add = vi.spyOn(TestBed.inject(MessageService), 'add');
    const body = () => document.querySelector('.p-dialog')!.textContent!.replace(/\s+/g, ' ');
    const click = async (label: string) => {
      const button = [...document.querySelectorAll<HTMLButtonElement>('.p-dialog button')].find((b) => b.textContent!.includes(label))!;
      button.click();
      await fixture.whenStable();
    };
    const choose = async (file: File) => {
      const input = document.querySelector<HTMLInputElement>('.p-dialog input[type="file"]')!;
      Object.defineProperty(input, 'files', { value: [file], configurable: true });
      input.dispatchEvent(new Event('change'));
      await vi.waitFor(() => expect(body()).not.toContain('Pick the jobs.xlsx file') || expect(add).toHaveBeenCalled());
      await fixture.whenStable();
    };
    return { fixture, repo, desktop, add, body, click, choose };
  }

  afterEach(() => {
    vi.useRealTimers();
    document.querySelectorAll('.p-dialog-mask').forEach((n) => n.remove());
  });

  it('shows what an import will do before writing anything', async () => {
    const { body, choose, repo, desktop } = await render();
    await choose(xlsx(GOOD));
    expect(body()).toContain('Import from jobs.xlsx');
    expect(body()).toContain('2 jobs to add. 1 already in RailBoard (they will not be changed).');
    expect(body()).toContain('Different in the file (1)');
    expect(body()).toContain('Job j1, Bo Diaz: Status is "Done" in the file and "Not done" in RailBoard');
    expect(body()).toContain('Check these after importing (1)');
    expect(body()).toContain('Row 4: Cy Ek, no job number; imported as OLD-4');
    expect(body()).toContain('Not imported (1)');
    expect(body()).toContain('Row 5: Di Fox, production date "soon" can\'t be read');
    expect(body()).not.toContain('cc');
    expect(repo.importJobs).not.toHaveBeenCalled();
    expect(desktop.backup).not.toHaveBeenCalled();
  });

  it('backs up, then imports only the jobs RailBoard does not have, then says what happened and closes', async () => {
    const { fixture, click, choose, repo, desktop, add } = await render();
    await choose(xlsx(GOOD));
    await click('Import 2 jobs');
    await vi.waitFor(() => expect(add).toHaveBeenCalled());
    expect(desktop.backup).toHaveBeenCalledWith('railboard-2026-09-30-before-import.db');
    expect(desktop.backup.mock.invocationCallOrder[0]).toBeLessThan(repo.importJobs.mock.invocationCallOrder[0]);
    expect(repo.importJobs.mock.calls[0][0].map((j: ImportJob) => j.draft.jobNumber)).toEqual(['50001', 'OLD-4']);
    expect(add).toHaveBeenLastCalledWith(expect.objectContaining({ severity: 'success', summary: 'Imported 2 jobs' }));
    expect(desktop.log).toHaveBeenCalledWith('info', 'import: 2 added, 1 already here (1 differences), 1 to check, 1 skipped, 0 merged');
    expect(fixture.componentInstance.visible()).toBe(false);
  });

  it('offers nothing to import when every job in the file is already in RailBoard', async () => {
    const { choose, body } = await render();
    await choose(xlsx([HEAD, GOOD[2]]));
    expect(body()).toContain('Every job in this file is already in RailBoard.');
    expect(body()).toContain('Different in the file (1)');
    expect([...document.querySelectorAll('.p-dialog button')].some((b) => b.textContent!.includes('Import 0'))).toBe(false);
  });

  it('imports nothing when the backup cannot be made', async () => {
    const { click, choose, repo, add, body } = await render(({ desktop }) => desktop.backup.mockRejectedValue('folder is read-only'));
    await choose(xlsx(GOOD));
    await click('Import 2 jobs');
    await vi.waitFor(() => expect(add).toHaveBeenCalled());
    expect(repo.importJobs).not.toHaveBeenCalled();
    expect(add).toHaveBeenLastCalledWith(expect.objectContaining({ severity: 'error', summary: 'Could not make the backup, so nothing was imported' }));
    expect(body()).toContain('Import from jobs.xlsx'); // still on the preview, ready to try again
  });

  it('says where the backup is when the import fails partway', async () => {
    const { click, choose, add } = await render(({ repo }) => repo.importJobs.mockRejectedValue(new Error('database is locked')));
    await choose(xlsx(GOOD));
    await click('Import 2 jobs');
    await vi.waitFor(() => expect(add).toHaveBeenCalled());
    const toast = add.mock.calls.at(-1)![0];
    expect(toast).toMatchObject({ severity: 'error', summary: 'The import did not finish', sticky: true });
    expect(toast.detail).toContain('Documents\\RailBoard Backups');
    expect(toast.data.details).toContain('database is locked');
  });

  it.each([
    ['another workbook', () => xlsx([['Name', 'Amount'], ['Ann', 5]], 'budget.xlsx')],
    ['a file that is not a workbook at all', () => new File(['hello'], 'letter.xlsx')],
  ])('refuses %s in plain words and writes nothing', async (_what, file) => {
    const { choose, add, repo, desktop, body } = await render();
    await choose(file());
    expect(add).toHaveBeenLastCalledWith(expect.objectContaining({ severity: 'error', summary: 'This is not the old jobs file' }));
    expect(body()).toContain('Pick the jobs.xlsx file');
    expect(repo.importJobs).not.toHaveBeenCalled();
    expect(desktop.backup).not.toHaveBeenCalled();
  });

  it('goes back to Settings on Cancel without importing', async () => {
    const { click, choose, repo, body } = await render();
    await choose(xlsx(GOOD));
    await click('Cancel');
    expect(body()).toContain('Pick the jobs.xlsx file');
    expect(repo.importJobs).not.toHaveBeenCalled();
  });

  it('offers only Cancel when the file has no jobs', async () => {
    const { choose, body } = await render();
    await choose(xlsx([HEAD]));
    expect(body()).toContain('There are no jobs to import in this file.');
    expect([...document.querySelectorAll('.p-dialog button')].some((b) => b.textContent!.includes('Import 0'))).toBe(false);
  });
});
```

(Import `JobsStore` from `../jobs/jobs.store` and the `ImportJob` type from `../import/old-jobs`. Simplify the `choose` wait to whichever of the two conditions the test needs if the combined `||` reads badly; the point is to wait until either the preview or a toast appears.)

Add to `src/app/app.spec.ts` (the `repo` mock gains `importJobs: vi.fn(async () => {})`):

```ts
  it('opens Settings from the top bar and puts focus back on the button afterwards', async () => {
    const { fixture, el } = await render();
    const settings = [...el.querySelectorAll<HTMLButtonElement>('.topbar button')].find((b) => b.textContent!.includes('Settings'))!;
    settings.click();
    await fixture.whenStable();
    expect(document.querySelector('.p-dialog')!.textContent).toContain('Bring in jobs from the old app');
    (document.querySelector('.p-dialog-close-button') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(document.querySelector('.p-dialog-mask')).toBeNull(), { timeout: 2000 });
    await fixture.whenStable();
    expect(document.activeElement).toBe(settings);
  });

  it('asks about unsaved changes before Settings replaces the job panel', async () => {
    const { fixture, el } = await render();
    (el.querySelector('tr.job-row[data-job="J2"] .name-btn') as HTMLButtonElement).click();
    await fixture.whenStable();
    const name = el.querySelector('app-job-panel input') as HTMLInputElement;
    name.value = 'Changed';
    name.dispatchEvent(new Event('input'));
    [...el.querySelectorAll<HTMLButtonElement>('.topbar button')].find((b) => b.textContent!.includes('Settings'))!.click();
    await fixture.whenStable();
    expect(document.querySelector('.p-confirmdialog')).not.toBeNull();
    expect(document.querySelector('.p-dialog')?.textContent ?? '').not.toContain('Bring in jobs');
  });
```

(Mirror how the existing "Keep editing" test in this file dirties the panel if the first input is not the name field. `.topbar button` must still find **Add Job** first: Settings goes after it in the DOM.)

- [ ] **Step 3: Run them to see them fail**

Run: `npx ng test --no-watch`
Expected: FAIL — cannot find `./settings-dialog`; no Settings button.

- [ ] **Step 4: Implement the dialog**

`src/app/settings/settings-dialog.ts`:

```ts
import { Component, inject, model, output, signal } from '@angular/core';
import { MessageService } from '@openng/optimus-ui/api';
import { ButtonModule } from '@openng/optimus-ui/button';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { Desktop } from '../desktop';
import { ImportPlan, ImportPreview, NotOldJobsFileError, importPreview, readOldJobsFile } from '../import/old-jobs';
import { todayIso } from '../jobs/dates';
import { JobsStore } from '../jobs/jobs.store';
import { errorToast } from '../toasts';

interface Preview extends ImportPreview {
  fileName: string;
  plan: ImportPlan;
  /** The plan's rows to check, less the ones for jobs that are already here and so not imported. */
  attention: ImportPlan['attention'];
}

@Component({
  selector: 'app-settings-dialog',
  imports: [ButtonModule, DialogModule],
  templateUrl: './settings-dialog.html',
  styleUrl: './settings-dialog.css',
})
export class SettingsDialog {
  readonly visible = model(false);
  readonly closed = output<void>();

  private readonly store = inject(JobsStore);
  private readonly desktop = inject(Desktop);
  private readonly messages = inject(MessageService);

  /** Set = showing what an import will do; nothing is written until Import is pressed. */
  protected readonly preview = signal<Preview | null>(null);
  protected readonly importing = signal(false);

  protected async fileChosen(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = ''; // so picking the same file again still fires change
    if (!file) return;
    try {
      const plan = await readOldJobsFile(new Uint8Array(await file.arrayBuffer()));
      const preview = importPreview(plan.jobs, this.store.jobs());
      const addedRows = new Set(preview.toAdd.map((j) => j.row));
      this.preview.set({ ...preview, fileName: file.name, plan, attention: plan.attention.filter((n) => addedRows.has(n.row)) });
    } catch (e) {
      this.messages.add(
        e instanceof NotOldJobsFileError
          ? { severity: 'error', sticky: true, summary: 'This is not the old jobs file', detail: `${e.message} Pick the jobs.xlsx file from the old app.` }
          : errorToast('Could not read that file', e),
      );
    }
  }

  protected async runImport(): Promise<void> {
    const p = this.preview();
    if (!p || !p.toAdd.length || this.importing()) return;
    this.importing.set(true);
    try {
      try {
        await this.desktop.backup(`railboard-${todayIso()}-before-import.db`);
      } catch (e) {
        this.messages.add(errorToast('Could not make the backup, so nothing was imported', e));
        return;
      }
      try {
        await this.store.importJobs(p.toAdd);
      } catch (e) {
        this.messages.add({
          ...errorToast('The import did not finish', e),
          detail: 'Try Import again; it is safe to repeat. A backup from just before is in Documents\\RailBoard Backups. If it keeps happening, call Donovan.',
        });
        return;
      }
      // Counts only: the log never holds customer data.
      this.desktop.log('info', `import: ${p.toAdd.length} added, ${p.alreadyHere} already here (${p.differences.length} differences), ${p.attention.length} to check, ${p.plan.skipped.length} skipped, ${p.plan.merged} merged`);
      this.messages.add({ severity: 'success', summary: `Imported ${p.toAdd.length} jobs` });
      this.preview.set(null);
      this.visible.set(false);
    } finally {
      this.importing.set(false);
    }
  }

  protected onHide(): void {
    this.preview.set(null);
    this.closed.emit();
  }
}
```

`src/app/settings/settings-dialog.html`:

```html
<p-dialog header="Settings" [(visible)]="visible" [modal]="true" [draggable]="false" [style]="{ width: 'min(44rem, calc(100vw - 2rem))' }" (onHide)="onHide()">
  @if (preview(); as p) {
    <section aria-labelledby="import-preview-title">
      <h3 id="import-preview-title">Import from {{ p.fileName }}</h3>
      @if (p.toAdd.length) {
        <p>
          {{ p.toAdd.length }} jobs to add.
          @if (p.alreadyHere) {
            {{ p.alreadyHere }} already in RailBoard (they will not be changed).
          }
        </p>
      } @else if (p.alreadyHere) {
        <p>Every job in this file is already in RailBoard.</p>
      } @else {
        <p>There are no jobs to import in this file.</p>
      }
      @if (p.plan.merged) {
        <p>{{ p.plan.merged }} repeated rows were combined.</p>
      }
      @if (p.differences.length) {
        <h4>Different in the file ({{ p.differences.length }})</h4>
        <p>These jobs are already in RailBoard and stay as they are. If the file is right, edit the job in RailBoard.</p>
        <ul class="rows" tabindex="0" aria-label="Jobs that are different in the file">
          @for (d of p.differences; track $index) {
            <li>Job {{ d.jobNumber }}, {{ d.name }}: {{ d.field }} is "{{ d.file }}" in the file and "{{ d.here }}" in RailBoard</li>
          }
        </ul>
      }
      @if (p.attention.length) {
        <h4>Check these after importing ({{ p.attention.length }})</h4>
        <ul class="rows" tabindex="0" aria-label="Rows to check after importing">
          @for (n of p.attention; track $index) {
            <li>Row {{ n.row }}: {{ n.name }}, {{ n.reason }}</li>
          }
        </ul>
      }
      @if (p.plan.skipped.length) {
        <h4>Not imported ({{ p.plan.skipped.length }})</h4>
        <p>Fix these rows in the Excel file, then import again.</p>
        <ul class="rows" tabindex="0" aria-label="Rows not imported">
          @for (n of p.plan.skipped; track $index) {
            <li>Row {{ n.row }}: {{ n.name }}, {{ n.reason }}</li>
          }
        </ul>
      }
      @if (p.toAdd.length) {
        <p class="hint">A backup is saved in Documents\RailBoard Backups first.</p>
      }
      <div class="actions">
        @if (p.toAdd.length) {
          <p-button [label]="'Import ' + p.toAdd.length + ' jobs'" icon="pi pi-check" [loading]="importing()" (onClick)="runImport()" />
        }
        <p-button label="Cancel" [outlined]="true" [disabled]="importing()" (onClick)="preview.set(null)" />
      </div>
    </section>
  } @else {
    <section aria-labelledby="import-title">
      <h3 id="import-title">Bring in jobs from the old app</h3>
      <p>Pick the jobs.xlsx file from the old app. You'll see what will happen before anything changes.</p>
      <input #file type="file" accept=".xlsx,.xls" hidden (change)="fileChosen(file)" />
      <p-button label="Import from Excel…" icon="pi pi-file-import" [outlined]="true" (onClick)="file.click()" />
    </section>
  }
</p-dialog>
```

`src/app/settings/settings-dialog.css`:

```css
section + section { margin-top: 1.5rem; padding-top: 1.5rem; border-top: 1px solid var(--rb-border); }
h3 { margin: 0 0 0.5rem; font-size: 1.15rem; }
h4 { margin: 1rem 0 0.25rem; font-size: 1rem; }
p { margin: 0 0 0.75rem; }
.hint { color: var(--rb-muted); }
.rows { margin: 0 0 0.75rem; padding: 0.5rem 0.75rem 0.5rem 1.75rem; max-height: 12rem; overflow: auto; border: 1px solid var(--rb-border); border-radius: 6px; }
.rows:focus-visible { outline: 3px solid var(--rb-focus); outline-offset: 2px; }
.actions { display: flex; gap: 0.75rem; margin-top: 1rem; }
```

If `pi-file-import` is not in `@openng/icons`, use `pi-upload` (check `node_modules/@openng/icons/openng-icons.css`).

- [ ] **Step 5: Wire it into the app**

`src/app/app.html`, top bar:

```html
<header class="topbar" [attr.inert]="floating() ? '' : null">
  <h1 class="brand">RailBoard</h1>
  <div class="topbar-actions">
    <p-button label="Add Job" icon="pi pi-plus" (onClick)="open(null)" />
    <p-button #settingsButton label="Settings" icon="pi pi-cog" [outlined]="true" (onClick)="openSettings()" />
  </div>
</header>
```

and next to `<p-confirmdialog />`:

```html
<app-settings-dialog [(visible)]="settingsOpen" (closed)="onSettingsClosed()" />
```

`src/app/app.css`: `.topbar-actions { display: flex; gap: 0.75rem; }` (keep the top bar's existing alignment: brand left, actions right).

`src/app/app.ts` (add `SettingsDialog` to `imports`):

```ts
  protected readonly settingsOpen = signal(false);

  /** An import would change jobs under a half-edited form, so the panel closes first. */
  protected async openSettings(): Promise<void> {
    if (!(await this.canLeavePanel())) return;
    this.editing.set(null);
    this.settingsOpen.set(true);
  }

  protected onSettingsClosed(): void {
    const button = [...this.host.nativeElement.querySelectorAll<HTMLElement>('.topbar button')].at(-1);
    afterNextRender(() => focusAfterDialog(() => button?.focus()), { injector: this.injector });
  }
```

If the focus test already passes without `onSettingsClosed` (the dialog restores focus itself), drop the method and the `(closed)` binding.

- [ ] **Step 6: Run the tests**

Run: `npx ng test --no-watch`
Expected: PASS, including every existing App test (focus still returns to Add Job where it did).

- [ ] **Step 7: Visual check**

Add to `scripts/visual-check.mjs`, before the browser closes (screenshots stay in the gitignored `docs/screenshots`; with real data in the dev database they show customer names, so they are for local review only):

```js
// M2: Settings and the import preview. Uses Dad's real file when it is on this machine; never imports.
import { existsSync } from 'node:fs';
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
```

(Put the `import` line with the other imports at the top of the file.)

Run `npm run tauri dev` in the background with the debugging port, then `node scripts/visual-check.mjs`. Read both screenshots and check:
- Settings button is labelled, sits right of Add Job, and does not crowd the brand at 900px wide.
- The preview reads `Every job in this file is already in RailBoard.` (the dev database already holds the reference load), offers only Cancel, and shows no payment prefix anywhere. Any "Different in the file" line here is a disagreement between this importer and the reference load: look at each one (they stay on this machine; never paste them into the repo or a report).
- The lists scroll inside the dialog; the buttons stay visible.

Then the real move, once, by hand. Stop the dev app, make a safety copy of the dev database under a name the app never touches (today's launch backup is replaced the next time the app starts, so it is not a safety copy), empty the jobs, and start the app again:

```bash
DB="$APPDATA/com.donovangamboa.railboard/railboard.db"
cp "$DB" "$DB.before-m2-import"
uv run python -c "import sqlite3,sys; c=sqlite3.connect(sys.argv[1]); c.execute('DELETE FROM jobs'); c.commit()" "$DB"
```

Settings → Import from Excel… → pick `private/jobs.xlsx`. Expect `1087 jobs to add.`, 10 rows to check, nothing skipped. Press **Import 1087 jobs**: expect the success toast, 39 open jobs in the table, a `-before-import.db` file in the backup folder and an `import: 1087 added, 0 already here …` line in the log. Import the same file again: expect `Every job in this file is already in RailBoard.` Stop the dev server and kill its tree.

- [ ] **Step 8: Full check and commit**

Run: `npx ng test --no-watch && npx ng build && (cd src-tauri && cargo test)`

```bash
git add src/app/settings src/app/import/old-jobs.ts src/app/import/old-jobs.spec.ts src/app/app.ts src/app/app.html src/app/app.css src/app/app.spec.ts scripts/visual-check.mjs
git commit -m "feat: Settings with Import from Excel, previewed before anything is written"
```

- [ ] **Step 9: Milestone M2a report**

Stop. Report to Donovan: what changed, the test counts, what the screenshots show, the result of the real import, and that M2b (Back up now with the CSV copy, text size, restore, boss email, focus rings, Ctrl+F) is next. Suggest `/compact`.

---

### Task 6: Back up now, with a copy Dad can open in Excel

**Files:**
- Modify: `src-tauri/src/backup.rs`
- Modify: `src/app/settings/settings-dialog.ts`, `settings-dialog.html`, `settings-dialog.spec.ts`

**Interfaces:**
- Consumes: `backup::backup`, `Desktop.backup(fileName)` (Task 1); `SettingsDialog` (Task 5); `errorToast`.
- Produces (Rust): `backup::write_csv(db: &Path, csv: &Path) -> Result<bool, String>` (`false` = the database has no jobs table yet). Every backup now leaves `<same name>.csv` beside the `.db`, and rotation removes the two together.
- Produces (UI): a **Backups** section in Settings with a **Back up now** button.

The CSV is every column of the `jobs` table, read from the finished database copy, so the two always agree. It is written for Excel: UTF-8 with a byte-order mark, CRLF line ends, every cell quoted. Price is shown in dollars under the heading `price`. A cell that starts with `=`, `+`, `-` or `@` gets a leading `'` so Excel shows it as text instead of running it as a formula. The CSV is a convenience: if it cannot be written (Dad has today's copy open in Excel, which locks it), the backup itself still succeeds and the log says why.

**Screen copy (use exactly):**

| Where | Text |
|-------|------|
| Section heading | `Backups` |
| Section text | `RailBoard backs up your jobs every time it opens, into Documents\RailBoard Backups. Each backup comes with a copy you can open in Excel.` |
| Button | `Back up now` (icon `pi pi-database`, outlined) |
| Success toast | summary `Backup saved`, detail `It is in Documents\RailBoard Backups.` |
| No database yet | info toast, summary `There is nothing to back up yet` |
| Failure | `errorToast('Could not back up the jobs', e)` |

- [ ] **Step 1: Write the failing Rust tests**

Add inside `mod tests` in `src-tauri/src/backup.rs` (made-up rows only):

```rust
  async fn jobs_db(path: &Path) {
    let mut db = open(path).await;
    sqlx::raw_sql(
      "CREATE TABLE jobs (id INTEGER PRIMARY KEY, job_number TEXT, name TEXT, price_cents INTEGER, notes TEXT);
       INSERT INTO jobs VALUES (1, '50001', 'Ann \"Annie\" Lee', 240000, '=SUM(A1), gate' || char(10) || 'code');
       INSERT INTO jobs VALUES (2, '50002', 'Bo', NULL, NULL);",
    )
    .execute(&mut db)
    .await
    .unwrap();
  }

  fn names(dir: &Path) -> Vec<String> {
    let mut names: Vec<String> = std::fs::read_dir(dir).unwrap().map(|e| e.unwrap().file_name().into_string().unwrap()).collect();
    names.sort();
    names
  }

  #[tokio::test]
  async fn writes_a_csv_excel_can_open_beside_the_backup() {
    let dir = temp_dir("csv");
    let db = dir.join("railboard.db");
    let out = dir.join("backups");
    jobs_db(&db).await;
    backup(&db, &out, "railboard-2026-09-30.db", KEEP).await.unwrap();

    let csv = std::fs::read_to_string(out.join("railboard-2026-09-30.csv")).unwrap();
    assert_eq!(
      csv,
      "\u{feff}\"id\",\"job_number\",\"name\",\"price\",\"notes\"\r\n\
       \"1\",\"50001\",\"Ann \"\"Annie\"\" Lee\",\"2400.00\",\"'=SUM(A1), gate\ncode\"\r\n\
       \"2\",\"50002\",\"Bo\",\"\",\"\"\r\n"
    );
    assert_eq!(names(&out), ["railboard-2026-09-30.csv", "railboard-2026-09-30.db"]);
  }

  #[tokio::test]
  async fn a_database_without_jobs_gets_no_csv() {
    let dir = temp_dir("csv-none");
    let db = dir.join("railboard.db");
    add_row(&db).await;
    backup(&db, &dir.join("backups"), "railboard-2026-09-30.db", KEEP).await.unwrap();
    assert_eq!(names(&dir.join("backups")), ["railboard-2026-09-30.db"]);
  }

  #[tokio::test]
  async fn the_backup_stands_when_the_csv_cannot_be_written() {
    let dir = temp_dir("csv-locked");
    let db = dir.join("railboard.db");
    let out = dir.join("backups");
    jobs_db(&db).await;
    // Stands in for "open in Excel": something sits at the CSV's name that cannot be replaced.
    std::fs::create_dir_all(out.join("railboard-2026-09-30.csv")).unwrap();
    let copy = backup(&db, &out, "railboard-2026-09-30.db", KEEP).await.unwrap().unwrap();
    assert!(copy.is_file());
    assert!(!out.join("railboard-2026-09-30.csv.tmp").exists());
  }

  #[tokio::test]
  async fn an_old_backup_goes_with_its_csv_and_other_csv_files_stay() {
    let dir = temp_dir("csv-rotate");
    let db = dir.join("railboard.db");
    let out = dir.join("backups");
    jobs_db(&db).await;
    std::fs::create_dir_all(&out).unwrap();
    for name in ["railboard-2026-09-01.db", "railboard-2026-09-01.csv", "railboard-2026-09-02.db", "railboard-2026-09-02.csv", "prices.csv"] {
      std::fs::write(out.join(name), "x").unwrap();
    }
    backup(&db, &out, "railboard-2026-09-03.db", 2).await.unwrap();
    assert_eq!(names(&out), ["prices.csv", "railboard-2026-09-02.csv", "railboard-2026-09-02.db", "railboard-2026-09-03.csv", "railboard-2026-09-03.db"]);
  }
```

- [ ] **Step 2: Run them to see them fail**

Run: `(cd src-tauri && cargo test backup)`
Expected: the four new tests FAIL (no CSV is written; the old CSV is not removed). `a_database_without_jobs_gets_no_csv` may already pass.

- [ ] **Step 3: Implement the CSV**

`src-tauri/src/backup.rs` (add `use sqlx::Row;`):

```rust
/// Quoted for CSV. Excel would run a cell that starts like a formula; a leading ' makes it plain text.
fn csv_cell(value: &str) -> String {
  let guard = if value.starts_with(['=', '+', '-', '@']) { "'" } else { "" };
  format!("\"{guard}{}\"", value.replace('"', "\"\""))
}

/// Every jobs column of `db` as a file Excel opens directly (UTF-8 with BOM, CRLF). `false` = no jobs table yet.
pub async fn write_csv(db: &Path, csv: &Path) -> Result<bool, String> {
  let text = async {
    let mut conn = SqliteConnection::connect_with(&SqliteConnectOptions::new().filename(db).read_only(true)).await?;
    let columns: Vec<String> = sqlx::query_scalar("SELECT name FROM pragma_table_info('jobs')").fetch_all(&mut conn).await?;
    if columns.is_empty() {
      return Ok(None);
    }
    let select: Vec<String> = columns
      .iter()
      .map(|c| match c.as_str() {
        // Dad reads this in Excel: dollars, not the stored cents.
        "price_cents" => "CASE WHEN price_cents IS NULL THEN NULL ELSE printf('%.2f', price_cents / 100.0) END".to_string(),
        c => format!("CAST(\"{}\" AS TEXT)", c.replace('"', "\"\"")),
      })
      .collect();
    let rows = sqlx::query(&format!("SELECT {} FROM jobs ORDER BY id", select.join(", "))).fetch_all(&mut conn).await?;
    conn.close().await?;

    let mut out = String::from("\u{feff}");
    let header: Vec<String> = columns.iter().map(|c| csv_cell(if c == "price_cents" { "price" } else { c })).collect();
    out.push_str(&header.join(","));
    out.push_str("\r\n");
    for row in rows {
      let mut cells = Vec::with_capacity(columns.len());
      for i in 0..columns.len() {
        cells.push(csv_cell(&row.try_get::<Option<String>, _>(i)?.unwrap_or_default()));
      }
      out.push_str(&cells.join(","));
      out.push_str("\r\n");
    }
    Ok::<_, sqlx::Error>(Some(out))
  }
  .await
  .map_err(|e| e.to_string())?;
  let Some(text) = text else {
    return Ok(false);
  };
  // Beside it, then swap, like the database copy.
  let tmp = csv.with_extension("csv.tmp");
  if let Err(e) = std::fs::write(&tmp, text).and_then(|_| std::fs::rename(&tmp, csv)) {
    let _ = std::fs::remove_file(&tmp);
    return Err(e.to_string());
  }
  Ok(true)
}
```

In `backup()`, between the rename and `prune`:

```rust
  // The Excel copy is a convenience: if it can't be written (it is open in Excel), the backup itself still stands.
  if let Err(e) = write_csv(&target, &target.with_extension("csv")).await {
    log::warn!("backup csv not written: {e}");
  }
```

In `prune()`, inside the loop after the `remove_file`:

```rust
    let _ = std::fs::remove_file(dir.join(old).with_extension("csv")); // its Excel copy, if it has one
```

If a custom field is later stored as a `jobs` column (M4), it is in the CSV with no change here; if M4 stores them elsewhere, M4 extends `write_csv`.

- [ ] **Step 4: Run the Rust tests**

Run: `(cd src-tauri && cargo test)`
Expected: PASS, including the Task 1 tests unchanged (their test database has no `jobs` table, so no CSV appears in their folder listings).

- [ ] **Step 5: Write the failing dialog tests**

Add to `src/app/settings/settings-dialog.spec.ts`:

```ts
  describe('Back up now', () => {
    it("makes today's backup and says where it went", async () => {
      const { click, desktop, add, body } = await render();
      expect(body()).toContain('Each backup comes with a copy you can open in Excel.');
      await click('Back up now');
      await vi.waitFor(() => expect(add).toHaveBeenCalled());
      expect(desktop.backup).toHaveBeenCalledWith('railboard-2026-09-30.db');
      expect(add).toHaveBeenLastCalledWith({ severity: 'success', summary: 'Backup saved', detail: 'It is in Documents\\RailBoard Backups.' });
    });

    it('says so in plain words when the backup fails', async () => {
      const { click, add } = await render(({ desktop }) => desktop.backup.mockRejectedValue('disk full'));
      await click('Back up now');
      await vi.waitFor(() => expect(add).toHaveBeenCalled());
      expect(add).toHaveBeenLastCalledWith(expect.objectContaining({ severity: 'error', summary: 'Could not back up the jobs', sticky: true }));
    });

    it('does not claim a backup when there is no database yet', async () => {
      const { click, add } = await render(({ desktop }) => desktop.backup.mockResolvedValue(null));
      await click('Back up now');
      await vi.waitFor(() => expect(add).toHaveBeenCalled());
      expect(add).toHaveBeenLastCalledWith({ severity: 'info', summary: 'There is nothing to back up yet' });
    });
  });
```

Run: `npx ng test --no-watch` → FAIL (no **Back up now** button).

- [ ] **Step 6: Implement the section**

`src/app/settings/settings-dialog.ts`:

```ts
  protected readonly backingUp = signal(false);

  protected async backUpNow(): Promise<void> {
    if (this.backingUp()) return;
    this.backingUp.set(true);
    try {
      const path = await this.desktop.backup(`railboard-${todayIso()}.db`);
      this.messages.add(
        path
          ? { severity: 'success', summary: 'Backup saved', detail: 'It is in Documents\\RailBoard Backups.' }
          : { severity: 'info', summary: 'There is nothing to back up yet' },
      );
    } catch (e) {
      this.messages.add(errorToast('Could not back up the jobs', e));
    } finally {
      this.backingUp.set(false);
    }
  }
```

`src/app/settings/settings-dialog.html`, a section above the import section in the `@else` branch:

```html
    <section aria-labelledby="backups-title">
      <h3 id="backups-title">Backups</h3>
      <p>RailBoard backs up your jobs every time it opens, into Documents\RailBoard Backups. Each backup comes with a copy you can open in Excel.</p>
      <p-button label="Back up now" icon="pi pi-database" [outlined]="true" [loading]="backingUp()" (onClick)="backUpNow()" />
    </section>
```

If `pi-database` is not in `@openng/icons`, use `pi-save`.

Run: `npx ng test --no-watch` → PASS.

- [ ] **Step 7: See a real CSV**

Start `npm run tauri dev` in the background. Settings → **Back up now**. Expect the "Backup saved" toast. Then check the file without printing any of it (it holds real customers):

```bash
uv run python -c "import csv,sys; r=list(csv.reader(open(sys.argv[1],encoding='utf-8-sig',newline=''))); print(len(r)-1, 'jobs;', 'price' in r[0], 'price_cents' in r[0], {len(x) for x in r})" "$USERPROFILE/Documents/RailBoard Backups/railboard-$(date +%F).csv"
```

(If Documents is redirected to OneDrive, use the folder from the `backup written:` line in the log instead.)

Expected: `1087 jobs; True False {<one number>}` (every row has the same number of cells). Open the file once in Excel: names with accents read correctly and the columns line up. Stop the dev server and kill its tree.

- [ ] **Step 8: Full check and commit**

Run: `npx ng test --no-watch && npx ng build && (cd src-tauri && cargo test)`

```bash
git add src-tauri/src/backup.rs src/app/settings
git commit -m "feat: Back up now in Settings, and every backup comes with a CSV for Excel"
```

---

### Task 7: Settings storage and text size

**Files:**
- Create: `src-tauri/migrations/0002_create_settings.sql`, `src/app/settings/settings.repository.ts`, `settings.repository.spec.ts`, `settings.store.ts`, `settings.store.spec.ts`
- Modify: `src-tauri/src/lib.rs`, `src/app/jobs/jobs.repository.ts` (cache in `DB_LOADER`), `src/app/settings/settings-dialog.ts/.html/.css/.spec.ts`, `src/app/app.ts`, `src/app/app.css`, `src/app/app.spec.ts`, `src/app/job-table/job-table.css`, `scripts/visual-check.mjs`, `CLAUDE.md`

**Interfaces:**
- Produces:

```ts
// settings.repository.ts
export class SettingsRepository {
  all(): Promise<Record<string, string>>;
  set(key: string, value: string): Promise<void>;
}

// settings.store.ts
export type TextSize = 'normal' | 'large' | 'extra-large';
export const TEXT_SIZES: Record<TextSize, { label: string; px: number }>; // 16, 18, 20
export class SettingsStore {
  readonly textSize: Signal<TextSize>;   // WritableSignal inside
  readonly textPx: Signal<number>;
  readonly bossEmail: Signal<string>;
  load(): Promise<void>;
  setTextSize(size: TextSize): Promise<void>;
  setBossEmail(email: string): Promise<void>;   // used by Task 9
}
```

Settings keys: `textSize`, `bossEmail`.

- [ ] **Step 1: Migration**

`src-tauri/migrations/0002_create_settings.sql`:

```sql
CREATE TABLE settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
```

`src-tauri/src/lib.rs`, in `migrations()` after version 1:

```rust
    Migration {
      version: 2,
      description: "create_settings",
      sql: include_str!("../migrations/0002_create_settings.sql"),
      kind: MigrationKind::Up,
    },
```

Run: `(cd src-tauri && cargo test)` → PASS (the existing test runs every migration).

- [ ] **Step 2: One shared connection**

Both repositories must use the same loaded database. In `src/app/jobs/jobs.repository.ts`:

```ts
export const DB_LOADER = new InjectionToken<() => Promise<SqlDb>>('DB_LOADER', {
  providedIn: 'root',
  factory: () => {
    let db: Promise<SqlDb> | undefined;
    return () => (db ??= Database.load(DB_URL));
  },
});
```

- [ ] **Step 3: Write the failing tests**

`src/app/settings/settings.repository.spec.ts`:

```ts
import { TestBed } from '@angular/core/testing';
import { DB_LOADER, SqlDb } from '../jobs/jobs.repository';
import { SettingsRepository } from './settings.repository';

describe('SettingsRepository', () => {
  it('reads every setting and saves one by key', async () => {
    const db = { select: vi.fn(async () => [{ key: 'textSize', value: 'large' }]), execute: vi.fn(async () => ({})) };
    TestBed.configureTestingModule({ providers: [{ provide: DB_LOADER, useValue: () => Promise.resolve(db as unknown as SqlDb) }] });
    const repo = TestBed.inject(SettingsRepository);
    expect(await repo.all()).toEqual({ textSize: 'large' });
    await repo.set('textSize', 'normal');
    expect(db.execute).toHaveBeenCalledWith(expect.stringMatching(/^INSERT INTO settings .* ON CONFLICT\(key\) DO UPDATE/), ['textSize', 'normal']);
  });
});
```

`src/app/settings/settings.store.spec.ts`:

```ts
import { TestBed } from '@angular/core/testing';
import { SettingsRepository } from './settings.repository';
import { SettingsStore } from './settings.store';

describe('SettingsStore', () => {
  function setup(saved: Record<string, string> = {}) {
    const repo = { all: vi.fn(async () => saved), set: vi.fn(async () => {}) };
    TestBed.configureTestingModule({ providers: [{ provide: SettingsRepository, useValue: repo }] });
    return { store: TestBed.inject(SettingsStore), repo };
  }
  afterEach(() => document.documentElement.style.removeProperty('font-size'));

  it('applies the saved text size to the whole page on load', async () => {
    const { store } = setup({ textSize: 'extra-large', bossEmail: 'boss@example.com' });
    await store.load();
    expect(store.textSize()).toBe('extra-large');
    expect(document.documentElement.style.fontSize).toBe('20px');
    expect(store.bossEmail()).toBe('boss@example.com');
  });

  it.each([{}, { textSize: 'huge' }, { textSize: 'toString' }])('falls back to Normal for %j', async (saved) => {
    const { store } = setup(saved);
    await store.load();
    expect(store.textSize()).toBe('normal');
    expect(document.documentElement.style.fontSize).toBe('16px');
  });

  it('changes the size at once and saves it', async () => {
    const { store, repo } = setup();
    await store.setTextSize('large');
    expect(document.documentElement.style.fontSize).toBe('18px');
    expect(store.textPx()).toBe(18);
    expect(repo.set).toHaveBeenCalledWith('textSize', 'large');
  });

  it('keeps the new size on screen even if saving fails, and passes the error on', async () => {
    const { store, repo } = setup();
    repo.set.mockRejectedValue(new Error('database is locked'));
    await expect(store.setTextSize('large')).rejects.toThrow('database is locked');
    expect(store.textSize()).toBe('large');
  });
});
```

`src/app/settings/settings-dialog.spec.ts`: add `{ provide: SettingsRepository, useValue: settingsRepo }` with `const settingsRepo = { all: vi.fn(async () => ({})), set: vi.fn(async () => {}) }` to `render()` (return it too), then:

```ts
  it('offers three labelled text sizes and applies one the moment it is picked', async () => {
    const { settingsRepo } = await render();
    const radios = [...document.querySelectorAll<HTMLInputElement>('.p-dialog input[name="text-size"]')];
    expect(radios.map((r) => r.labels![0].textContent!.trim())).toEqual(['Normal', 'Large', 'Extra large']);
    expect(radios[0].checked).toBe(true);
    radios[2].click();
    await vi.waitFor(() => expect(settingsRepo.set).toHaveBeenCalledWith('textSize', 'extra-large'));
    expect(document.documentElement.style.fontSize).toBe('20px');
  });
```

`src/app/app.spec.ts`: add a `settingsRepo` mock (`all`, `set`) to `render()`, provided as `SettingsRepository` and passed to `arrange`; then:

```ts
  it('loads the saved text size at start-up', async () => {
    await render(undefined, ({ settingsRepo }) => settingsRepo.all.mockResolvedValue({ textSize: 'large' }));
    expect(document.documentElement.style.fontSize).toBe('18px');
  });

  it('floats the panel sooner when the text is larger', async () => {
    // 77.5rem: 1240px at Normal, 1550px at Extra large.
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('1550'), media: q, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    try {
      const { fixture, el } = await render(undefined, ({ settingsRepo }) => settingsRepo.all.mockResolvedValue({ textSize: 'extra-large' }));
      (el.querySelector('tr.job-row') as HTMLElement).click();
      await fixture.whenStable();
      expect(el.querySelector('app-job-table')!.hasAttribute('inert')).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });
```

Add `afterEach(() => document.documentElement.style.removeProperty('font-size'))` to both spec files.

- [ ] **Step 4: Run them to see them fail**

Run: `npx ng test --no-watch`
Expected: FAIL — settings modules not found; no radios; font size not applied.

- [ ] **Step 5: Implement repository and store**

`src/app/settings/settings.repository.ts`:

```ts
import { Injectable, inject } from '@angular/core';
import { DB_LOADER } from '../jobs/jobs.repository';

/** Key-value settings in the same database as the jobs, so they are in every backup. */
@Injectable({ providedIn: 'root' })
export class SettingsRepository {
  private readonly db = inject(DB_LOADER);

  async all(): Promise<Record<string, string>> {
    const rows = await (await this.db()).select<{ key: string; value: string }[]>('SELECT key, value FROM settings');
    return Object.fromEntries(rows.map((r) => [r.key, r.value]));
  }

  async set(key: string, value: string): Promise<void> {
    await (await this.db()).execute(
      'INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      [key, value],
    );
  }
}
```

`src/app/settings/settings.store.ts`:

```ts
import { DOCUMENT } from '@angular/common';
import { Injectable, computed, inject, signal } from '@angular/core';
import { SettingsRepository } from './settings.repository';

export type TextSize = 'normal' | 'large' | 'extra-large';

/** Root font size; everything is sized in rem, so the whole app follows. */
export const TEXT_SIZES: Record<TextSize, { label: string; px: number }> = {
  normal: { label: 'Normal', px: 16 },
  large: { label: 'Large', px: 18 },
  'extra-large': { label: 'Extra large', px: 20 },
};

@Injectable({ providedIn: 'root' })
export class SettingsStore {
  private readonly repo = inject(SettingsRepository);
  private readonly root = inject(DOCUMENT).documentElement;

  readonly textSize = signal<TextSize>('normal');
  readonly textPx = computed(() => TEXT_SIZES[this.textSize()].px);
  readonly bossEmail = signal('');

  async load(): Promise<void> {
    const saved = await this.repo.all();
    const size = saved['textSize'];
    this.apply(size !== undefined && Object.hasOwn(TEXT_SIZES, size) ? (size as TextSize) : 'normal');
    this.bossEmail.set(saved['bossEmail'] ?? '');
  }

  /** Shows the new size first, so the click always does something, then saves it. */
  async setTextSize(size: TextSize): Promise<void> {
    this.apply(size);
    await this.repo.set('textSize', size);
  }

  async setBossEmail(email: string): Promise<void> {
    await this.repo.set('bossEmail', email);
    this.bossEmail.set(email);
  }

  private apply(size: TextSize): void {
    this.textSize.set(size);
    this.root.style.fontSize = `${TEXT_SIZES[size].px}px`;
  }
}
```

- [ ] **Step 6: Implement the UI and start-up**

`src/app/settings/settings-dialog.ts`:

```ts
  protected readonly settings = inject(SettingsStore);
  protected readonly textSizes = Object.entries(TEXT_SIZES) as [TextSize, { label: string; px: number }][];

  protected async pickTextSize(size: TextSize): Promise<void> {
    try {
      await this.settings.setTextSize(size);
    } catch (e) {
      this.messages.add(errorToast('Could not save the text size', e));
    }
  }
```

`src/app/settings/settings-dialog.html`, as the first thing inside the `@else` branch (above the import section):

```html
    <section>
      <fieldset class="sizes">
        <legend>Text size</legend>
        @for (s of textSizes; track s[0]) {
          <label [style.font-size.px]="s[1].px">
            <input type="radio" name="text-size" [value]="s[0]" [checked]="settings.textSize() === s[0]" (change)="pickTextSize(s[0])" />
            {{ s[1].label }}
          </label>
        }
      </fieldset>
    </section>
```

`src/app/settings/settings-dialog.css`:

```css
.sizes { margin: 0; padding: 0; border: 0; display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.5rem 1.5rem; }
.sizes legend { padding: 0; margin-bottom: 0.5rem; font-size: 1.15rem; font-weight: 600; }
.sizes label { display: inline-flex; align-items: center; gap: 0.5rem; min-height: 2.75rem; cursor: pointer; }
.sizes input { width: 1.25rem; height: 1.25rem; accent-color: var(--rb-accent); }
.sizes input:focus-visible { outline: 3px solid var(--rb-focus); outline-offset: 2px; }
```

`src/app/app.ts`: inject the store and load it first in `ngOnInit`:

```ts
  private readonly settings = inject(SettingsStore);
```

```ts
      await this.run('Could not load your settings', () => this.settings.load());
```

Replace the fixed `narrowQuery` / `narrow` pair and the constructor's listener with a breakpoint that follows the text size (import `effect`):

```ts
  private readonly narrow = signal(false);
```

```ts
    // The panel floats below 77.5rem: 1240px at Normal, wider as the text grows. jsdom has no matchMedia.
    effect((onCleanup) => {
      const query = window.matchMedia?.(`(max-width: ${77.5 * this.settings.textPx()}px)`);
      if (!query) return;
      const onChange = (e: MediaQueryListEvent) => this.narrow.set(e.matches);
      this.narrow.set(query.matches);
      query.addEventListener('change', onChange);
      onCleanup(() => query.removeEventListener('change', onChange));
    });
```

Add `'[class.narrow]': 'narrow()'` to the component's `host`.

`src/app/app.css`: the `@media (max-width: 1240px) { … }` block becomes host-class rules with the same declarations:

```css
/* Too narrow for the table beside the panel (App.narrow, which grows with the text size): the panel floats over it. */
:host(.narrow) .workspace.panel-open { grid-template-columns: minmax(0, 1fr); }
:host(.narrow) app-job-panel {
  position: fixed;
  inset: 0 0 0 auto;
  width: min(26rem, 100vw);
  z-index: 10;
  box-shadow: -8px 0 24px rgb(0 0 0 / 0.15);
}
:host(.narrow) .scrim { position: fixed; inset: 0; z-index: 9; background: rgb(17 24 39 / 0.35); }
```

`src/app/job-table/job-table.css`: the five `@container (max-width: …px)` conditions become rem (px ÷ 16), which changes nothing at Normal and scales with the text: `1150px → 71.875rem`, `1000px → 62.5rem`, `960px → 60rem`, `920px → 57.5rem`, `830px → 51.875rem`.

- [ ] **Step 7: Run the tests**

Run: `npx ng test --no-watch`
Expected: PASS, including the two existing narrow-window tests (their stub matches `1240`, which is 77.5 × 16).

- [ ] **Step 8: Visual check at Normal and Extra large (spec §12)**

Add to `scripts/visual-check.mjs`, after the M2 Settings block:

```js
// M2: every text size, at the default window and at a 1366px laptop. Restores the saved size afterwards.
const saved = await page.evaluate(() => window.__TAURI_INTERNALS__.invoke('plugin:sql|select', { db: 'sqlite:railboard.db', query: "SELECT value FROM settings WHERE key = 'textSize'", values: [] }));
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
    const daysRight = await page.evaluate(() => document.querySelector('tr.job-row td.days-col')?.getBoundingClientRect().right ?? null);
    console.log(`${size} @ ${width}: Days column right edge = ${daysRight}`);
    await page.click('app-job-panel button[aria-label="Close"]');
  }
}
await sql("DELETE FROM settings WHERE key = 'textSize'");
if (saved.length) await sql("INSERT INTO settings (key, value) VALUES ('textSize', $1)", [saved[0].value]);
await page.reload();
```

(Use the table's real Days cell selector if it is not `td.days-col`; check `src/app/job-table/job-table.html`.)

Run the dev app and the script, then read the twelve screenshots. Pass when, at both sizes and all three widths:
- with the panel closed, the Days pill is fully on screen and the printed right edge is ≤ the window width;
- with the panel open at 1400 (Normal) the table sits beside the panel; at 1366 and 900, and at every width in Extra large, the panel floats and nothing behind it is cut off;
- no text overlaps or clips in the top bar, chips, table header or panel; Settings radios show each label at its own size.

A measured failure is fixed here with a failing probe first (hub rule for layout bugs), not waved through.

- [ ] **Step 9: Docs, full check, commit**

`CLAUDE.md` (project), Architecture notes: `JobsRepository is the only SQL.` → `Repositories (*.repository.ts) are the only SQL.`

Run: `npx ng test --no-watch && npx ng build && (cd src-tauri && cargo test)`

```bash
git add src-tauri/migrations/0002_create_settings.sql src-tauri/src/lib.rs src/app/settings src/app/jobs/jobs.repository.ts src/app/app.ts src/app/app.css src/app/app.spec.ts src/app/job-table/job-table.css scripts/visual-check.mjs CLAUDE.md
git commit -m "feat: text size setting that scales the whole app, saved in the database"
```

---

### Task 8: Restore when the jobs file won't open

**Files:**
- Modify: `src-tauri/src/backup.rs`, `src-tauri/src/lib.rs`, `src-tauri/tauri.conf.json`
- Modify: `src/app/desktop.ts`, `src/app/desktop.spec.ts`, `src/app/settings/settings.store.ts`, `settings.store.spec.ts`
- Modify: `src/app/app.ts`, `src/app/app.html`, `src/app/app.css`, `src/app/app.spec.ts`, `scripts/visual-check.mjs`

**Interfaces:**
- Consumes: `backup::is_backup_name` (Task 1); `SettingsStore`, `SettingsRepository` (Task 7); `Desktop.backup`; `errorToast`; `formatDate`.
- Produces (Rust): `backup::status(db: &Path, dir: &Path) -> Status`, `backup::restore(db: &Path, dir: &Path, stamp: &str) -> Result<String, String>` (returns the backup's date), commands `database_status` and `restore_latest_backup(stamp: String)`.
- Produces (TS):

```ts
// desktop.ts
export interface DatabaseStatus { state: 'ok' | 'new' | 'missing' | 'damaged'; latestBackup: string | null }
databaseStatus(): Promise<DatabaseStatus>;
restoreLatestBackup(stamp: string): Promise<string>;   // stamp: local YYYYMMDD-HHMMSS; resolves to the backup's date (YYYY-MM-DD)

// settings.store.ts
readonly restoredFrom: Signal<string>;                  // '' = no banner
setRestoredFrom(date: string): Promise<void>;
```

States: `ok` = opens and passes SQLite's check. `new` = no jobs file and no backups (first launch: start empty as today). `missing` = no jobs file (or an empty one) but backups exist. `damaged` = the file is there and SQLite cannot read it. `latestBackup` is the date of the newest backup that itself opens, or `null`.

Why it runs first, and why `preload` goes: opening a missing database creates an empty one, so a lost database would quietly become an empty table. Today `src-tauri/tauri.conf.json` has `plugins.sql.preload: ["sqlite:railboard.db"]`, which makes the SQL plugin open the database during start-up, before any of our code can look at it (and a damaged file fails there, before a window exists). This task removes `preload`: the database is then opened by the page's first `Database.load` (`DB_LOADER` in `jobs.repository.ts`), which runs the same migrations, and the check runs before that.

Settings key: `restoredFrom` (the backup's date; blank after Dismiss).

**Screen copy (use exactly; dates shown as MM/DD/YYYY by `formatDate`):**

| Where | Text |
|-------|------|
| Heading | `RailBoard can't open your jobs` |
| Line 1 | `The jobs file on this laptop is damaged.` / `The jobs file on this laptop is missing.` |
| Line 2 (a backup opens) | `Your latest backup is from {date}. Restoring it brings back everything up to that day. Anything entered after it needs to be entered again.` |
| Button | `Restore the backup from {date}` (icon `pi pi-history`) |
| No backup opens | `There is no backup to restore. Call Donovan before doing anything else.` and no button |
| Restore failed | `errorToast('Could not restore the backup', e)` |
| Banner afterwards | `Restored from the backup of {date}. Anything entered after that needs to be entered again.` with a **Dismiss** button |

- [ ] **Step 1: Write the failing Rust tests**

Add `#[derive(Debug, PartialEq)] pub struct Status { pub state: &'static str, pub latest_backup: Option<String> }` and `todo!()` bodies for `status` and `restore` to `src-tauri/src/backup.rs`, then inside `mod tests`:

```rust
  use std::time::{Duration, UNIX_EPOCH};

  /// A file SQLite cannot read.
  fn damage(path: &Path) {
    std::fs::create_dir_all(path.parent().unwrap()).unwrap();
    std::fs::write(path, vec![b'x'; 4096]).unwrap();
  }

  fn written_at(path: &Path, secs: u64) {
    std::fs::File::options().write(true).open(path).unwrap().set_modified(UNIX_EPOCH + Duration::from_secs(secs)).unwrap();
  }

  async fn good_backup(path: &Path, row_count: usize) {
    std::fs::create_dir_all(path.parent().unwrap()).unwrap();
    for _ in 0..row_count {
      add_row(path).await;
    }
  }

  fn status_of(state: &'static str, latest: Option<&str>) -> Status {
    Status { state, latest_backup: latest.map(String::from) }
  }

  #[tokio::test]
  async fn tells_a_first_launch_from_a_lost_or_damaged_database() {
    let dir = temp_dir("status");
    let db = dir.join("railboard.db");
    let out = dir.join("backups");
    assert_eq!(status(&db, &out).await, status_of("new", None));

    good_backup(&out.join("railboard-2026-09-28.db"), 1).await;
    damage(&out.join("railboard-2026-09-29.db")); // newer, but it does not open
    assert_eq!(status(&db, &out).await, status_of("missing", Some("2026-09-28")));

    std::fs::write(&db, "").unwrap(); // an empty file is a lost database too, not a healthy one with no jobs
    assert_eq!(status(&db, &out).await, status_of("missing", Some("2026-09-28")));

    damage(&db);
    assert_eq!(status(&db, &out).await, status_of("damaged", Some("2026-09-28")));

    std::fs::remove_file(&db).unwrap();
    add_row(&db).await;
    assert_eq!(status(&db, &out).await, status_of("ok", None));
  }

  #[tokio::test]
  async fn says_so_when_no_backup_opens() {
    let dir = temp_dir("status-none");
    let db = dir.join("railboard.db");
    damage(&db);
    damage(&dir.join("backups").join("railboard-2026-09-29.db"));
    assert_eq!(status(&db, &dir.join("backups")).await, status_of("damaged", None));
    assert!(restore(&db, &dir.join("backups"), "20260930-214502").await.is_err());
    assert!(db.exists(), "nothing is moved when there is nothing to restore");
  }

  #[tokio::test]
  async fn restores_the_newest_backup_that_opens_and_keeps_the_damaged_file() {
    let dir = temp_dir("restore");
    let db = dir.join("railboard.db");
    let out = dir.join("backups");
    damage(&db);
    std::fs::write(dir.join("railboard.db-wal"), "old side file").unwrap();
    good_backup(&out.join("railboard-2026-09-27.db"), 1).await;
    good_backup(&out.join("railboard-2026-09-28.db"), 2).await;
    damage(&out.join("railboard-2026-09-29.db"));

    assert_eq!(restore(&db, &out, "20260930-214502").await, Ok("2026-09-28".to_string()));
    assert_eq!(rows(&db).await, 2);
    assert_eq!(std::fs::read(dir.join("railboard-damaged-20260930-214502.db")).unwrap(), vec![b'x'; 4096]);
    assert!(dir.join("railboard-damaged-20260930-214502.db-wal").exists());
    assert!(!dir.join("railboard.db-wal").exists(), "an old side file must not be applied to the restored copy");
    assert!(out.join("railboard-2026-09-28.db").exists(), "the backup is copied, not moved");
  }

  #[tokio::test]
  async fn on_the_same_day_the_copy_written_last_wins() {
    let dir = temp_dir("restore-same-day");
    let db = dir.join("railboard.db");
    let out = dir.join("backups");
    good_backup(&out.join("railboard-2026-09-28.db"), 1).await;
    good_backup(&out.join("railboard-2026-09-28-before-import.db"), 2).await;
    written_at(&out.join("railboard-2026-09-28.db"), 2_000);
    written_at(&out.join("railboard-2026-09-28-before-import.db"), 1_000);
    restore(&db, &out, "20260930-214502").await.unwrap();
    assert_eq!(rows(&db).await, 1);
  }

  #[tokio::test]
  async fn refuses_a_stamp_that_is_not_a_date_and_time() {
    let dir = temp_dir("restore-stamp");
    let db = dir.join("railboard.db");
    damage(&db);
    good_backup(&dir.join("backups").join("railboard-2026-09-28.db"), 1).await;
    assert!(restore(&db, &dir.join("backups"), "..\\..\\x").await.is_err());
    assert!(db.exists());
  }
```

Run: `(cd src-tauri && cargo test backup)` → the five new tests FAIL with "not yet implemented".

- [ ] **Step 2: Implement status and restore**

`src-tauri/src/backup.rs`:

```rust
use serde::Serialize;

#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
  /// "ok", "new" (no database and no backups: first launch), "missing" (no database, but backups exist) or "damaged".
  pub state: &'static str,
  /// Date (YYYY-MM-DD) of the newest backup that opens, when the database does not.
  pub latest_backup: Option<String>,
}

/// True when SQLite can read the whole file. Not read-only: a database left mid-write must be allowed to recover.
async fn opens(db: &Path) -> bool {
  let check = async {
    let mut conn = SqliteConnection::connect_with(&SqliteConnectOptions::new().filename(db)).await?;
    let result: String = sqlx::query_scalar("PRAGMA quick_check").fetch_one(&mut conn).await?;
    conn.close().await?;
    Ok::<_, sqlx::Error>(result == "ok")
  };
  check.await.unwrap_or(false)
}

/// The date in a backup's name: `railboard-YYYY-MM-DD…`.
fn backup_date(name: &str) -> String {
  name[10..20].to_string()
}

/// Backups in `dir`, newest first: by the date in the name, then by when the file was written.
fn backups_newest_first(dir: &Path) -> Vec<PathBuf> {
  let mut found: Vec<(String, std::time::SystemTime, PathBuf)> = std::fs::read_dir(dir)
    .into_iter()
    .flatten()
    .filter_map(|entry| {
      let entry = entry.ok()?;
      let name = entry.file_name().into_string().ok()?;
      if !is_backup_name(&name) {
        return None;
      }
      Some((backup_date(&name), entry.metadata().ok()?.modified().ok()?, entry.path()))
    })
    .collect();
  found.sort_by(|a, b| (&b.0, b.1).cmp(&(&a.0, a.1)));
  found.into_iter().map(|(_, _, path)| path).collect()
}

async fn latest_good_backup(dir: &Path) -> Option<PathBuf> {
  for path in backups_newest_first(dir) {
    if opens(&path).await {
      return Some(path);
    }
  }
  None
}

/// Checked at launch, before anything opens the database (spec §7).
pub async fn status(db: &Path, dir: &Path) -> Status {
  let present = std::fs::metadata(db).map(|m| m.len() > 0).unwrap_or(false);
  if present && opens(db).await {
    return Status { state: "ok", latest_backup: None };
  }
  if !present && backups_newest_first(dir).is_empty() {
    return Status { state: "new", latest_backup: None };
  }
  let latest = latest_good_backup(dir).await;
  Status {
    state: if present { "damaged" } else { "missing" },
    latest_backup: latest.map(|p| backup_date(&p.file_name().unwrap_or_default().to_string_lossy())),
  }
}

/// Puts the newest backup that opens in the database's place and returns its date.
/// The file that would not open is set aside as `railboard-damaged-<stamp>.db`, never deleted.
pub async fn restore(db: &Path, dir: &Path, stamp: &str) -> Result<String, String> {
  // The stamp becomes part of a file name: YYYYMMDD-HHMMSS and nothing else.
  if stamp.len() != 15 || !stamp.bytes().enumerate().all(|(i, b)| if i == 8 { b == b'-' } else { b.is_ascii_digit() }) {
    return Err(format!("not a date and time: {stamp}"));
  }
  let backup = latest_good_backup(dir).await.ok_or("there is no backup that opens")?;
  // SQLite's side files go with it, so they can't be applied to the restored copy.
  for suffix in ["", "-wal", "-shm"] {
    let from = PathBuf::from(format!("{}{suffix}", db.display()));
    if from.exists() {
      std::fs::rename(&from, db.with_file_name(format!("railboard-damaged-{stamp}.db{suffix}"))).map_err(|e| e.to_string())?;
    }
  }
  if let Some(folder) = db.parent() {
    std::fs::create_dir_all(folder).map_err(|e| e.to_string())?;
  }
  std::fs::copy(&backup, db).map_err(|e| e.to_string())?;
  Ok(backup_date(&backup.file_name().unwrap_or_default().to_string_lossy()))
}
```

(Remove the temporary `Status` and `todo!()` stubs from Step 1. The stamp comes from the page because Rust has no local-time crate here and one is not worth adding for a file name.)

`src-tauri/src/lib.rs`: pull the two paths out of `backup_database` so all three commands share them, then add the commands and register them:

```rust
/// Same folder and file name the SQL plugin uses for `sqlite:railboard.db`.
fn db_path(app: &tauri::AppHandle) -> Result<std::path::PathBuf, String> {
  Ok(app.path().app_config_dir().map_err(|e| e.to_string())?.join("railboard.db"))
}

fn backups_dir(app: &tauri::AppHandle) -> Result<std::path::PathBuf, String> {
  Ok(app.path().document_dir().map_err(|e| e.to_string())?.join("RailBoard Backups"))
}

#[tauri::command]
async fn database_status(app: tauri::AppHandle) -> Result<backup::Status, String> {
  let status = backup::status(&db_path(&app)?, &backups_dir(&app)?).await;
  if status.state != "ok" {
    log::warn!("database is {}; newest backup that opens: {:?}", status.state, status.latest_backup);
  }
  Ok(status)
}

#[tauri::command]
async fn restore_latest_backup(app: tauri::AppHandle, stamp: String) -> Result<String, String> {
  let result = backup::restore(&db_path(&app)?, &backups_dir(&app)?, &stamp).await;
  match &result {
    Ok(date) => log::warn!("restored from the backup of {date}; the old file is railboard-damaged-{stamp}.db"),
    Err(e) => log::error!("restore failed: {e}"),
  }
  result
}
```

```rust
    .invoke_handler(tauri::generate_handler![backup_database, database_status, restore_latest_backup])
```

`src-tauri/tauri.conf.json`: delete the whole `"plugins": { "sql": { "preload": ["sqlite:railboard.db"] } }` entry (and the comma before it), so nothing opens the database before the check.

Run: `(cd src-tauri && cargo test)` → PASS.

- [ ] **Step 3: Write the failing TypeScript tests**

`src/app/desktop.spec.ts`:

```ts
  it('asks whether the jobs file opens, and restores the latest backup under a time stamp', async () => {
    const asked: [string, unknown][] = [];
    mockIPC((cmd, args) => {
      asked.push([cmd, args]);
      return cmd === 'database_status' ? { state: 'damaged', latestBackup: '2026-09-28' } : '2026-09-28';
    });
    await expect(new Desktop().databaseStatus()).resolves.toEqual({ state: 'damaged', latestBackup: '2026-09-28' });
    await expect(new Desktop().restoreLatestBackup('20260930-214502')).resolves.toBe('2026-09-28');
    expect(asked).toEqual([['database_status', {}], ['restore_latest_backup', { stamp: '20260930-214502' }]]);
  });
```

(If `mockIPC` reports the first call's args as `undefined` rather than `{}`, match that.)

`src/app/settings/settings.store.spec.ts`:

```ts
  it('remembers which backup the jobs were restored from until it is dismissed', async () => {
    const { store, repo } = setup({ restoredFrom: '2026-09-28' });
    await store.load();
    expect(store.restoredFrom()).toBe('2026-09-28');
    await store.setRestoredFrom('');
    expect(store.restoredFrom()).toBe('');
    expect(repo.set).toHaveBeenCalledWith('restoredFrom', '');
  });
```

`src/app/app.spec.ts`: the `desktop` mock gains

```ts
      databaseStatus: vi.fn(async (): Promise<DatabaseStatus> => ({ state: 'ok', latestBackup: null })),
      restoreLatestBackup: vi.fn(async (_stamp: string) => '2026-09-28'),
```

and these tests:

```ts
  describe("when the jobs file won't open", () => {
    const damaged = ({ desktop }: { desktop: { databaseStatus: Mock } }) =>
      desktop.databaseStatus.mockResolvedValue({ state: 'damaged', latestBackup: '2026-09-28' });
    const restoreButton = (el: HTMLElement) => [...el.querySelectorAll<HTMLButtonElement>('main.problem button')].find((b) => b.textContent!.includes('Restore'));
    const text = (el: HTMLElement) => el.textContent!.replace(/\s+/g, ' ');

    it('offers the latest backup instead of opening anything', async () => {
      const { el, repo, desktop, settingsRepo } = await render(undefined, damaged);
      expect(text(el)).toContain("RailBoard can't open your jobs");
      expect(text(el)).toContain('The jobs file on this laptop is damaged.');
      expect(text(el)).toContain('Your latest backup is from 09/28/2026. Restoring it brings back everything up to that day. Anything entered after it needs to be entered again.');
      expect(restoreButton(el)!.textContent).toContain('Restore the backup from 09/28/2026');
      expect(el.querySelector('.topbar button')).toBeNull();
      expect(el.querySelector('app-job-table')).toBeNull();
      // Nothing may open the database: that would create an empty one, or lock the damaged one.
      expect(repo.list).not.toHaveBeenCalled();
      expect(settingsRepo.all).not.toHaveBeenCalled();
      expect(desktop.backup).not.toHaveBeenCalled();
    });

    it('restores, shows the jobs, and says which backup they came from until dismissed', async () => {
      const { fixture, el, desktop, settingsRepo } = await render(undefined, damaged);
      restoreButton(el)!.click();
      await vi.waitFor(() => expect(el.querySelectorAll('tr.job-row')).toHaveLength(2));
      await fixture.whenStable();
      expect(desktop.restoreLatestBackup).toHaveBeenCalledWith('20260930-210000');
      expect(el.querySelector('main.problem')).toBeNull();
      const banner = el.querySelector('.restored')!;
      expect(banner.getAttribute('role')).toBe('status');
      expect(text(banner as HTMLElement)).toContain('Restored from the backup of 09/28/2026. Anything entered after that needs to be entered again.');
      expect(settingsRepo.set).toHaveBeenCalledWith('restoredFrom', '2026-09-28');

      [...banner.querySelectorAll('button')].find((b) => b.textContent!.includes('Dismiss'))!.click();
      await fixture.whenStable();
      expect(el.querySelector('.restored')).toBeNull();
      expect(settingsRepo.set).toHaveBeenLastCalledWith('restoredFrom', '');
    });

    it('still shows the banner the next time RailBoard opens', async () => {
      const { el } = await render(undefined, ({ settingsRepo }) => settingsRepo.all.mockResolvedValue({ restoredFrom: '2026-09-28' }));
      expect(text(el)).toContain('Restored from the backup of 09/28/2026.');
    });

    it('says to call Donovan when the file is missing and no backup opens', async () => {
      const { el } = await render(undefined, ({ desktop }) => desktop.databaseStatus.mockResolvedValue({ state: 'missing', latestBackup: null }));
      expect(text(el)).toContain('The jobs file on this laptop is missing.');
      expect(text(el)).toContain('There is no backup to restore. Call Donovan before doing anything else.');
      expect(restoreButton(el)).toBeUndefined();
    });

    it('stays on the restore screen when restoring fails', async () => {
      const { el } = await render(undefined, (mocks) => {
        damaged(mocks);
        mocks.desktop.restoreLatestBackup.mockRejectedValue('access denied');
      });
      restoreButton(el)!.click();
      await vi.waitFor(() => expect(document.querySelector('.p-toast-summary')?.textContent).toContain('Could not restore the backup'));
      expect(el.querySelector('main.problem')).not.toBeNull();
    });

    it.each(['ok', 'new'] as const)('opens normally when the file is %s', async (state) => {
      const { el } = await render(undefined, ({ desktop }) => desktop.databaseStatus.mockResolvedValue({ state, latestBackup: null }));
      expect(el.querySelectorAll('tr.job-row')).toHaveLength(2);
    });

    it('opens normally when the check itself fails, and says so', async () => {
      const { el } = await render(undefined, ({ desktop }) => desktop.databaseStatus.mockRejectedValue('no such command'));
      expect(el.querySelectorAll('tr.job-row')).toHaveLength(2);
      await vi.waitFor(() => expect(document.querySelector('.p-toast-summary')?.textContent).toContain('Could not check the jobs file'));
    });
  });
```

(Import `Mock` from `vitest` and `DatabaseStatus` from `./desktop`. The stamp `20260930-210000` assumes this spec's `render()` freezes the clock at 9:00 pm on 2026-09-30 local time, as the dialog spec does; if it uses another time, expect that time, and if it does not freeze the clock, match `/^\d{8}-\d{6}$/` instead.)

Run: `npx ng test --no-watch` → FAIL (`databaseStatus` is not a function on `Desktop`; no restore screen).

- [ ] **Step 4: Implement Desktop and the store**

`src/app/desktop.ts`:

```ts
export interface DatabaseStatus {
  /** new = first launch (no jobs file, no backups). missing/damaged = the jobs file can't be used. */
  state: 'ok' | 'new' | 'missing' | 'damaged';
  /** Date (YYYY-MM-DD) of the newest backup that opens, when the jobs file doesn't. */
  latestBackup: string | null;
}
```

```ts
  /** Must be asked before anything opens the database: opening a missing one creates an empty one. */
  databaseStatus(): Promise<DatabaseStatus> {
    return invoke<DatabaseStatus>('database_status');
  }

  /** Puts the newest backup that opens in the database's place; the old file is kept as railboard-damaged-<stamp>.db. */
  restoreLatestBackup(stamp: string): Promise<string> {
    return invoke<string>('restore_latest_backup', { stamp });
  }
```

`src/app/settings/settings.store.ts`:

```ts
  /** Date of the backup the jobs were restored from; '' once dismissed. */
  readonly restoredFrom = signal('');
```

```ts
    // in load()
    this.restoredFrom.set(saved['restoredFrom'] ?? '');
```

```ts
  /** Shown first, then saved: the banner must appear (and go away) even if saving fails. */
  async setRestoredFrom(date: string): Promise<void> {
    this.restoredFrom.set(date);
    await this.repo.set('restoredFrom', date);
  }
```

- [ ] **Step 5: Implement the start-up order, the screen and the banner**

`src/app/app.ts` (`settings` becomes `protected` for the template; import `DatabaseStatus` and `formatDate`):

```ts
/** Local date and time for a file name: 20260930-214502. */
function fileStamp(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}
```

```ts
  /** Set when the jobs file can't be opened at launch: the restore screen shows instead of the table. */
  protected readonly dbProblem = signal<DatabaseStatus | null>(null);
  protected readonly restoring = signal(false);
  protected readonly formatDate = formatDate;

  ngOnInit(): void {
    // Zoneless: tell Angular the app isn't stable until the first load has rendered.
    this.pendingTasks.run(async () => {
      await this.run('Could not start the close guard', () => this.desktop.onCloseRequested(() => this.canLeavePanel()));
      // Before anything opens the database: opening a missing one would quietly create an empty one.
      try {
        const status = await this.desktop.databaseStatus();
        if (status.state === 'missing' || status.state === 'damaged') {
          this.dbProblem.set(status);
          return;
        }
      } catch (e) {
        this.messages.add(errorToast('Could not check the jobs file', e));
      }
      await this.start();
    });
  }

  /** Everything that opens the database: settings, the launch backup, the jobs. */
  private async start(): Promise<void> {
    await this.run('Could not load your settings', () => this.settings.load());
    await this.run('Could not back up the jobs', async () => void (await this.desktop.backup(`railboard-${todayIso()}.db`)));
    await this.run('Could not load jobs', () => this.store.load());
  }

  protected async restore(): Promise<void> {
    if (this.restoring()) return;
    this.restoring.set(true);
    try {
      const date = await this.desktop.restoreLatestBackup(fileStamp(new Date()));
      this.dbProblem.set(null);
      await this.start();
      await this.run('Could not save the restore note', () => this.settings.setRestoredFrom(date));
    } catch (e) {
      this.messages.add(errorToast('Could not restore the backup', e));
    } finally {
      this.restoring.set(false);
    }
  }

  protected dismissRestored(): Promise<void> {
    return this.run('Could not save that', () => this.settings.setRestoredFrom(''));
  }
```

(`start()` takes over the three calls `ngOnInit` made after Tasks 1 and 7: the settings load, the launch backup and the jobs load. None of them may stay in `ngOnInit` ahead of the check, because each one opens the database.)

`focusSearch` starts with `if (this.dbProblem()) return;` after `event.preventDefault()`: there is no search box on the restore screen.

`src/app/app.html`: wrap the top bar's actions in `@if (!dbProblem()) { … }`, and wrap the toolbar and workspace:

```html
@if (dbProblem(); as problem) {
  <main class="problem" aria-labelledby="problem-title">
    <h2 id="problem-title">RailBoard can't open your jobs</h2>
    <p>The jobs file on this laptop is {{ problem.state === 'damaged' ? 'damaged' : 'missing' }}.</p>
    @if (problem.latestBackup; as date) {
      <p>Your latest backup is from {{ formatDate(date) }}. Restoring it brings back everything up to that day. Anything entered after it needs to be entered again.</p>
      <p-button [label]="'Restore the backup from ' + formatDate(date)" icon="pi pi-history" [loading]="restoring()" (onClick)="restore()" />
    } @else {
      <p>There is no backup to restore. Call Donovan before doing anything else.</p>
    }
  </main>
} @else {
  <nav class="toolbar" …>
    <!-- …existing chips, search, search-more, unchanged… -->
    @if (settings.restoredFrom(); as date) {
      <div class="restored" role="status">
        <i class="pi pi-info-circle" aria-hidden="true"></i>
        <span>Restored from the backup of {{ formatDate(date) }}. Anything entered after that needs to be entered again.</span>
        <p-button label="Dismiss" icon="pi pi-times" size="small" [outlined]="true" (onClick)="dismissRestored()" />
      </div>
    }
  </nav>
  <main class="workspace" …>
    <!-- …unchanged… -->
  </main>
}
```

The banner sits inside the toolbar (which already wraps) so the host's three grid rows stay as they are.

`src/app/app.css`:

```css
/* Restored from a backup: a full-width line under the chips, in words, until dismissed. */
.restored {
  flex-basis: 100%;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
  padding: 0.6rem 0.9rem;
  border: 1px solid var(--rb-border);
  border-left: 0.4rem solid var(--rb-accent);
  border-radius: 6px;
  background: var(--rb-surface);
  font-weight: 600;
}
.restored span { flex: 1 1 20rem; }
/* The jobs file won't open: one column of plain words and one button. */
.problem { grid-row: 2 / -1; max-width: 44rem; padding: 2rem 1.25rem; font-size: 1.15rem; }
.problem h2 { margin: 0 0 1rem; font-size: 1.75rem; }
```

- [ ] **Step 6: Run the tests**

Run: `npx ng test --no-watch`
Expected: PASS, including every earlier App test (their `databaseStatus` mock says `ok`).

- [ ] **Step 7: See it in the real app**

In `scripts/visual-check.mjs`, change the first wait so the script also works on the restore screen, and screenshot it:

```js
await page.waitForSelector('app-job-table, main.problem');
if (await page.$('main.problem')) {
  await page.screenshot({ path: `${OUT}/m2-cant-open.png` });
  console.log('The restore screen is showing; nothing else to check until the jobs are restored.');
  await browser.close();
  process.exit(0);
}
if (await page.$('.restored')) await page.screenshot({ path: `${OUT}/m2-restored-banner.png` });
```

Then, with the dev app stopped, keep a safety copy and damage the dev database:

```bash
DB="$APPDATA/com.donovangamboa.railboard/railboard.db"
cp "$DB" "$DB.before-restore-check"
head -c 4096 /dev/urandom > "$DB"
rm -f "$DB-wal" "$DB-shm"
```

Start `npm run tauri dev` in the background and run `node scripts/visual-check.mjs`. Read `m2-cant-open.png`: the heading, both lines, today's date on the button (the launch backup from the last run), no table, no Add Job or Settings. Click **Restore the backup from …** and run the script again. Check:
- the table is back with 39 open jobs and `m2-restored-banner.png` shows the banner under the chips, in words, with a labelled Dismiss button, not clipped at 900px wide;
- `ls "$APPDATA/com.donovangamboa.railboard"` shows `railboard-damaged-<stamp>.db`;
- the log has `database is damaged; newest backup that opens: Some("…")` and `restored from the backup of …`, and no customer data;
- close and reopen the app: the banner is still there; **Dismiss**; reopen: gone.

Stop the dev server, kill its tree, and delete the `railboard-damaged-*.db` and `.before-restore-check` files from the dev folder (they hold real customer data only on this machine; nothing here is in the repo).

- [ ] **Step 8: Full check and commit**

Run: `npx ng test --no-watch && npx ng build && (cd src-tauri && cargo test)`

```bash
git add src-tauri/src/backup.rs src-tauri/src/lib.rs src-tauri/tauri.conf.json src/app/desktop.ts src/app/desktop.spec.ts src/app/settings/settings.store.ts src/app/settings/settings.store.spec.ts src/app/app.ts src/app/app.html src/app/app.css src/app/app.spec.ts scripts/visual-check.mjs
git commit -m "feat: offer to restore the latest backup when the jobs file won't open"
```

---

### Task 9: Boss's email

**Files:**
- Modify: `src/app/settings/settings-dialog.ts`, `settings-dialog.html`, `settings-dialog.css`, `settings-dialog.spec.ts`

**Interfaces:**
- Consumes: `SettingsStore.bossEmail`, `SettingsStore.setBossEmail` (Task 7).
- Produces: the saved `bossEmail` setting, read by M3's Email Report.

**Screen copy:** label `Boss's email`, hint `The weekly report is addressed to this email.`, button `Save email`, error beside the field `That doesn't look like an email address. It should look like name@example.com.`, status after saving `Saved.` (or `Email removed.` when saved blank).

- [ ] **Step 1: Write the failing tests**

Add to `src/app/settings/settings-dialog.spec.ts` (tests use `boss@example.com` only; the real address never enters the repo):

```ts
  describe("boss's email", () => {
    const field = () => document.querySelector<HTMLInputElement>('.p-dialog #boss-email')!;
    const type = (value: string) => {
      field().value = value;
      field().dispatchEvent(new Event('input'));
    };

    it('shows the saved address', async () => {
      await render(({ settingsRepo }) => settingsRepo.all.mockResolvedValue({ bossEmail: 'boss@example.com' }));
      expect(field().value).toBe('boss@example.com');
      expect(field().labels![0].textContent).toContain("Boss's email");
    });

    it('saves a trimmed address and says so', async () => {
      const { click, settingsRepo, body } = await render();
      type('  boss@example.com ');
      await click('Save email');
      expect(settingsRepo.set).toHaveBeenCalledWith('bossEmail', 'boss@example.com');
      expect(body()).toContain('Saved.');
    });

    it.each(['boss', 'boss@', 'boss@example', 'a b@example.com'])('explains what is wrong with "%s" beside the field and saves nothing', async (typed) => {
      const { click, settingsRepo } = await render();
      type(typed);
      await click('Save email');
      const error = document.getElementById(field().getAttribute('aria-describedby')!.split(' ').at(-1)!)!;
      expect(error.textContent).toContain('name@example.com');
      expect(field().getAttribute('aria-invalid')).toBe('true');
      expect(settingsRepo.set).not.toHaveBeenCalled();
    });

    it('lets the address be removed', async () => {
      const { click, settingsRepo, body } = await render(({ settingsRepo }) => settingsRepo.all.mockResolvedValue({ bossEmail: 'boss@example.com' }));
      type('');
      await click('Save email');
      expect(settingsRepo.set).toHaveBeenCalledWith('bossEmail', '');
      expect(body()).toContain('Email removed.');
    });
  });
```

`render()` in this spec must call `TestBed.inject(SettingsStore).load()` before `whenStable()` so the saved value is in the store.

- [ ] **Step 2: Run them to see them fail**

Run: `npx ng test --no-watch`
Expected: FAIL — `#boss-email` not found.

- [ ] **Step 3: Implement**

`src/app/settings/settings-dialog.ts` (add `InputTextModule` from `@openng/optimus-ui/inputtext` to `imports`; import `effect`):

```ts
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
```

```ts
  protected readonly email = signal('');
  protected readonly emailError = signal(false);
  protected readonly emailStatus = signal('');

  constructor() {
    // Opening the dialog starts from what is saved, not from an abandoned edit.
    effect(() => {
      if (this.visible()) {
        this.email.set(this.settings.bossEmail());
        this.emailError.set(false);
        this.emailStatus.set('');
      }
    });
  }

  protected async saveEmail(): Promise<void> {
    const email = this.email().trim();
    this.emailStatus.set('');
    this.emailError.set(email !== '' && !EMAIL.test(email));
    if (this.emailError()) return;
    try {
      await this.settings.setBossEmail(email);
      this.email.set(email);
      this.emailStatus.set(email ? 'Saved.' : 'Email removed.');
    } catch (e) {
      this.messages.add(errorToast('Could not save the email', e));
    }
  }
```

`src/app/settings/settings-dialog.html`, a section between Text size and Backups:

```html
    <section>
      <label class="field-label" for="boss-email">Boss's email</label>
      <p class="hint" id="boss-email-hint">The weekly report is addressed to this email.</p>
      <div class="email-row">
        <input
          pInputText
          id="boss-email"
          type="email"
          autocomplete="off"
          [value]="email()"
          (input)="email.set($any($event.target).value)"
          (keydown.enter)="saveEmail()"
          [attr.aria-invalid]="emailError() ? 'true' : null"
          [attr.aria-describedby]="emailError() ? 'boss-email-hint boss-email-error' : 'boss-email-hint'"
        />
        <p-button label="Save email" icon="pi pi-save" [outlined]="true" (onClick)="saveEmail()" />
      </div>
      @if (emailError()) {
        <p class="field-error" id="boss-email-error"><i class="pi pi-exclamation-circle" aria-hidden="true"></i> That doesn't look like an email address. It should look like name&#64;example.com.</p>
      }
      <p class="field-status" role="status">{{ emailStatus() }}</p>
    </section>
```

`src/app/settings/settings-dialog.css`:

```css
.field-label { display: block; font-size: 1.15rem; font-weight: 600; margin-bottom: 0.25rem; }
.email-row { display: flex; flex-wrap: wrap; gap: 0.75rem; }
.email-row input { flex: 1 1 16rem; }
.field-error { color: var(--rb-late); margin-top: 0.5rem; }
.field-status { min-height: 1.5rem; margin: 0.5rem 0 0; }
```

Match the job panel's existing field-error look if it has one (check `src/app/job-panel/job-panel.css`) instead of inventing a second style.

- [ ] **Step 4: Run the tests, look at it, commit**

Run: `npx ng test --no-watch && npx ng build && (cd src-tauri && cargo test)`

Run the dev app and `node scripts/visual-check.mjs`; read `m2-settings.png`: four sections in order (Text size, Boss's email, Backups, Bring in jobs), labels visible, nothing clipped at Extra large.

```bash
git add src/app/settings
git commit -m "feat: boss's email in Settings, checked before it is saved"
```

---

### Task 10: M1 carry-overs — focus rings (P3-a) and Ctrl+F with the drawer open (CR-7)

**Files:**
- Modify: `src/app/app.config.ts`, `src/styles.css`, `src/app/app.ts`, `src/app/app.spec.ts`, `scripts/visual-check.mjs`, `CLAUDE.md`

**Interfaces:**
- Consumes: `App.floating`, `App.canLeavePanel`, `focusAfterDialog` (existing).
- Produces: nothing new for later tasks.

- [ ] **Step 1: Failing test for Ctrl+F**

Add to `src/app/app.spec.ts`:

```ts
  describe('Ctrl+F while the panel floats over the table', () => {
    const narrow = () => vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('1240'), media: q, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    const ctrlF = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', code: 'KeyF', ctrlKey: true, cancelable: true }));
    afterEach(() => vi.unstubAllGlobals());

    it('closes the drawer and puts the cursor in search', async () => {
      narrow();
      const { fixture, el } = await render();
      (el.querySelector('tr.job-row') as HTMLElement).click();
      await fixture.whenStable();
      ctrlF();
      await vi.waitFor(() => expect(el.querySelector('app-job-panel')).toBeNull());
      await vi.waitFor(() => expect(document.activeElement).toBe(el.querySelector('input[type="search"]')));
    });

    it('asks first when the job has unsaved changes, and stays put on Keep editing', async () => {
      narrow();
      const { fixture, el } = await render();
      (el.querySelector('tr.job-row') as HTMLElement).click();
      await fixture.whenStable();
      const name = el.querySelector('app-job-panel input') as HTMLInputElement;
      name.value = 'Changed';
      name.dispatchEvent(new Event('input'));
      ctrlF();
      await vi.waitFor(() => expect(document.querySelector('.p-confirmdialog')).not.toBeNull());
      (document.querySelector('.p-confirmdialog-reject-button') as HTMLButtonElement).click();
      await fixture.whenStable();
      expect(el.querySelector('app-job-panel')).not.toBeNull();
    });
  });
```

(Dispatch the key the same way the existing "focuses search on Ctrl+F" test does, and dirty the panel the way the existing "Keep editing" test does, if either differs from the above.)

Run: `npx ng test --no-watch` → the first test FAILS (the panel stays open, search never gets focus).

- [ ] **Step 2: Implement Ctrl+F**

`src/app/app.ts`:

```ts
  protected async focusSearch(event: Event): Promise<void> {
    event.preventDefault(); // before any await, or the webview's own Find opens
    if (this.floating()) {
      // The drawer makes the toolbar inert, so leave the drawer first (asking about unsaved changes).
      if (!(await this.canLeavePanel())) return;
      this.editing.set(null);
      afterNextRender(() => focusAfterDialog(() => this.searchBox().nativeElement.focus()), { injector: this.injector });
      return;
    }
    this.searchBox().nativeElement.focus();
  }
```

Run: `npx ng test --no-watch` → PASS.

- [ ] **Step 3: Failing probe for the focus rings**

Add to `scripts/visual-check.mjs` (layout and theme CSS are invisible to jsdom, so this is the measurable probe):

```js
// M2 / P3-a: every focusable control shows a 3px ring.
async function ring(selector, label) {
  const width = await page.evaluate((s) => {
    const el = document.querySelector(s);
    el.focus({ focusVisible: true });
    const cs = getComputedStyle(el);
    return cs.outlineStyle === 'none' ? '0px' : cs.outlineWidth;
  }, selector);
  console.log(`focus ring ${width === '3px' ? 'OK  ' : 'FAIL'} ${width}  ${label}`);
}
await ring('.topbar button', 'Add Job (Optimus button)');
await ring('.chip', 'filter chip');
await ring('tr.job-row .name-btn', 'job name');
await page.click('tr.job-row .name-btn');
await page.waitForSelector('app-job-panel');
await ring('#panel-title', 'panel title');
await ring('app-job-panel button[aria-label="Close"]', 'panel Close');
await page.click('app-job-panel button[aria-label="Close"]');
await page.click('tr.job-row td.done-col');
await page.waitForSelector('.p-toast-message');
await ring('.p-toast-close-button', 'toast X');
await page.click('.p-toast-message button:has-text("Undo")');
```

For the toast Details `<summary>`: it only shows on an error toast, so check it by reading the CSS rule in Step 4 rather than forcing an error.

Run the dev app and the script. Expected: `FAIL 1px` (or `0px`) for the Optimus button, panel title, panel Close and toast X; `OK` for the chip and job name.

- [ ] **Step 4: Implement the rings at the theme token**

`src/app/app.config.ts`, inside `semantic` of `RailBoardPreset` (the token shape is in `node_modules/@openng/optimus-ui-themes/dist/aura/base/index.d.ts`):

```ts
    // Same ring as our own controls (.chip, .name-btn): 3px, --rb-focus. Aura's default is a 1px ring.
    focusRing: { width: '3px', style: 'solid', color: '#2563eb', offset: '2px', shadow: 'none' },
```

`src/styles.css`, for the two things that are not Optimus controls:

```css
/* Focus rings for plain elements, matching the theme's focusRing token. */
summary:focus-visible,
#panel-title:focus-visible {
  outline: 3px solid var(--rb-focus);
  outline-offset: 2px;
}
```

Re-run the script. Expected: every line `OK   3px`. If an Optimus control still reports less (some components carry their own `focusRing` token), set that component's token in the preset's `components` block the same way and re-run. Read a screenshot of a focused button to confirm the ring is not clipped by its container.

- [ ] **Step 5: Full check and commit**

Run: `npx ng test --no-watch && npx ng build && (cd src-tauri && cargo test)`

`CLAUDE.md` (project): `Current plan:` now names `docs/plans/2026-09-30-railboard-m2-data-in-and-safe.md`.

```bash
git add src/app/app.config.ts src/styles.css src/app/app.ts src/app/app.spec.ts scripts/visual-check.mjs CLAUDE.md
git commit -m "fix: 3px focus rings everywhere, and Ctrl+F works while the drawer is open"
```

- [ ] **Step 6: Milestone M2b report**

Stop. Report to Donovan: what changed, test counts, what each screenshot shows at Normal and Extra large, the focus-ring probe output, and what is still open from the M1 review (CR-2, CR-3, CR-4, CR-6, CR-8, CR-9, CR-10, P3-c). Next is M2c (attachments, Tasks 11–12). Suggest `/compact`.

---

### Task 11: Attachments storage and file access

**Files:**
- Create: `src-tauri/migrations/0003_create_attachments.sql`, `src/app/job-panel/attachments.repository.ts`, `src/app/job-panel/attachments.repository.spec.ts`
- Modify: `src-tauri/Cargo.toml`, `src-tauri/src/lib.rs`, `src-tauri/capabilities/default.json`, `package.json`, `src/app/desktop.ts`, `src/app/desktop.spec.ts`

**Interfaces:**
- Consumes: `DB_LOADER`, `SqlDb` (`src/app/jobs/jobs.repository.ts`; one shared connection since Task 7).
- Produces:

```ts
// attachments.repository.ts
export interface Attachment { id: number; jobId: number; path: string }
class AttachmentsRepository {
  list(jobId: number): Promise<Attachment[]>;        // oldest first
  add(jobId: number, path: string): Promise<void>;   // the same file twice on one job is kept once
  relink(id: number, path: string): Promise<void>;   // point a shortcut at where the file is now
  remove(id: number): Promise<void>;                 // removes the shortcut only
}

// desktop.ts
pickFile(): Promise<string | null>;                  // the Windows "Open" window; null when cancelled
openFile(path: string): Promise<void>;               // in whatever program Windows uses for that file
showInFolder(path: string): Promise<void>;           // File Explorer with the file selected
pathsExist(paths: string[]): Promise<boolean[]>;     // same order as asked
```

An attachment is a **shortcut** (spec §3): the row holds the file's full path. RailBoard never copies, moves or deletes the file. Deleting a job deletes its shortcuts (`ON DELETE CASCADE`), never the files.

Why a new plugin: a webview `<input type="file">` (what the import uses) hands over the file's contents but never its path. A shortcut needs the path, so the picker is `tauri-plugin-dialog`.

- [ ] **Step 1: Migration**

Create `src-tauri/migrations/0003_create_attachments.sql`:

```sql
CREATE TABLE attachments (
  id INTEGER PRIMARY KEY,
  job_id INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  path TEXT NOT NULL,
  added_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (job_id, path)
);
```

Register it in `migrations()` in `src-tauri/src/lib.rs`, after version 2:

```rust
    Migration {
      version: 3,
      description: "create attachments",
      sql: include_str!("../migrations/0003_create_attachments.sql"),
      kind: MigrationKind::Up,
    },
```

- [ ] **Step 2: Write the failing repository tests against real SQLite**

Create `src/app/job-panel/attachments.repository.spec.ts`:

```ts
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { TestBed } from '@angular/core/testing';
import { DB_LOADER, JobsRepository, SqlDb } from '../jobs/jobs.repository';
import { makeJob } from '../jobs/testing';
import { AttachmentsRepository } from './attachments.repository';

/** The app's migrations in an in-memory SQLite, behind the plugin's interface ($1 → ?1). */
function sqliteDb(): SqlDb {
  const db = new DatabaseSync(':memory:');
  for (const file of readdirSync('src-tauri/migrations').sort()) db.exec(readFileSync(`src-tauri/migrations/${file}`, 'utf8'));
  const prepare = (sql: string) => db.prepare(sql.replace(/\$(\d+)/g, '?$1'));
  type Value = string | number | null;
  return {
    select: async <T>(sql: string, values: unknown[] = []) => prepare(sql).all(...(values as Value[])) as T,
    execute: async (sql: string, values: unknown[] = []) => prepare(sql).run(...(values as Value[])),
  };
}

describe('AttachmentsRepository', () => {
  let repo: AttachmentsRepository;
  let jobs: JobsRepository;
  const CONTRACT = 'C:\\Users\\Dad\\Documents\\Contracts\\contract.pdf';
  const PHOTO = 'D:\\Photos\\porch.jpg';
  const paths = async (jobId: number) => (await repo.list(jobId)).map((a) => a.path);
  const addJob = async (jobNumber: string) => {
    await jobs.create(makeJob({ jobNumber }));
    return (await jobs.list()).find((j) => j.jobNumber === jobNumber)!.id;
  };

  beforeEach(() => {
    const db = sqliteDb();
    TestBed.configureTestingModule({ providers: [{ provide: DB_LOADER, useValue: () => Promise.resolve(db) }] });
    repo = TestBed.inject(AttachmentsRepository);
    jobs = TestBed.inject(JobsRepository);
  });

  it('keeps each job its own list, oldest first', async () => {
    const a = await addJob('J1');
    const b = await addJob('J2');
    await repo.add(a, CONTRACT);
    await repo.add(a, PHOTO);
    await repo.add(b, PHOTO);
    expect(await repo.list(a)).toEqual([
      { id: expect.any(Number), jobId: a, path: CONTRACT },
      { id: expect.any(Number), jobId: a, path: PHOTO },
    ]);
    expect(await paths(b)).toEqual([PHOTO]);
  });

  it('keeps the same file once per job', async () => {
    const a = await addJob('J1');
    await repo.add(a, CONTRACT);
    await repo.add(a, CONTRACT);
    expect(await paths(a)).toEqual([CONTRACT]);
  });

  it('points a shortcut at where the file is now', async () => {
    const a = await addJob('J1');
    await repo.add(a, CONTRACT);
    const [shortcut] = await repo.list(a);
    await repo.relink(shortcut.id, PHOTO);
    expect(await repo.list(a)).toEqual([{ id: shortcut.id, jobId: a, path: PHOTO }]);
  });

  it('leaves one shortcut when a file is found again where another shortcut already points', async () => {
    const a = await addJob('J1');
    await repo.add(a, CONTRACT);
    await repo.add(a, PHOTO);
    const [first] = await repo.list(a);
    await repo.relink(first.id, PHOTO);
    expect(await paths(a)).toEqual([PHOTO]);
  });

  it('removes one shortcut', async () => {
    const a = await addJob('J1');
    await repo.add(a, CONTRACT);
    await repo.add(a, PHOTO);
    await repo.remove((await repo.list(a))[0].id);
    expect(await paths(a)).toEqual([PHOTO]);
  });

  it("removes a job's shortcuts when the job is deleted", async () => {
    const a = await addJob('J1');
    const b = await addJob('J2');
    await repo.add(a, CONTRACT);
    await repo.add(b, PHOTO);
    await jobs.remove(a);
    expect(await paths(a)).toEqual([]);
    expect(await paths(b)).toEqual([PHOTO]);
  });
});
```

(If `JobsRepository.create` takes a `JobDraft` that rejects `makeJob`'s extra fields at compile time, pass the draft fields the way `jobs.import.spec.ts` does. `node:sqlite` turns foreign keys on by default, as sqlx does for the real app; Step 7 checks the real app.)

Run: `npx ng test --no-watch` → FAIL (`attachments.repository` does not exist).

- [ ] **Step 3: Implement the repository**

Create `src/app/job-panel/attachments.repository.ts`:

```ts
import { Injectable, inject } from '@angular/core';
import { DB_LOADER } from '../jobs/jobs.repository';

/** A shortcut to a file where it already is. RailBoard never copies, moves or deletes the file. */
export interface Attachment {
  id: number;
  jobId: number;
  path: string;
}

@Injectable({ providedIn: 'root' })
export class AttachmentsRepository {
  private readonly load = inject(DB_LOADER);

  async list(jobId: number): Promise<Attachment[]> {
    return (await this.load()).select<Attachment[]>('SELECT id, job_id AS jobId, path FROM attachments WHERE job_id = $1 ORDER BY id', [jobId]);
  }

  /** The same file twice on one job is kept once. */
  async add(jobId: number, path: string): Promise<void> {
    await (await this.load()).execute('INSERT INTO attachments (job_id, path) VALUES ($1, $2) ON CONFLICT DO NOTHING', [jobId, path]);
  }

  /** OR REPLACE: if another shortcut on this job already points there, the two become one. */
  async relink(id: number, path: string): Promise<void> {
    await (await this.load()).execute('UPDATE OR REPLACE attachments SET path = $2 WHERE id = $1', [id, path]);
  }

  /** Removes the shortcut. The file stays where it is. */
  async remove(id: number): Promise<void> {
    await (await this.load()).execute('DELETE FROM attachments WHERE id = $1', [id]);
  }
}
```

Run: `npx ng test --no-watch` → the repository tests PASS.

- [ ] **Step 4: Install the file picker and allow opening files**

```bash
npm install @tauri-apps/plugin-dialog
(cd src-tauri && cargo add tauri-plugin-dialog@2)
```

`src-tauri/src/lib.rs`: add `.plugin(tauri_plugin_dialog::init())` beside the other plugins.

`src-tauri/capabilities/default.json`: add to `permissions`

```json
    "dialog:allow-open",
    { "identifier": "opener:allow-open-path", "allow": [{ "path": "**" }] }
```

(`opener:default`, already there, covers **Show in folder**. Opening needs its own permission with a scope; the scope is every path because Dad's files can be anywhere on the laptop or a USB stick. The app only ever opens a path Dad picked in the Windows file window.)

- [ ] **Step 5: Write the failing tests for file access**

`src-tauri/src/lib.rs`, in `mod tests`:

```rust
  #[test]
  fn tells_which_files_are_still_there() {
    let dir = std::env::temp_dir().join(format!("railboard-paths-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let file = dir.join("contract.pdf");
    std::fs::write(&file, "x").unwrap();
    let text = |p: &std::path::Path| p.to_string_lossy().into_owned();
    // A folder is not a file Dad can open; a missing file is "not found", not an error.
    assert_eq!(paths_exist(vec![text(&file), text(&dir.join("gone.pdf")), text(&dir)]), vec![true, false, false]);
    std::fs::remove_dir_all(&dir).unwrap();
  }
```

`src/app/desktop.spec.ts`:

```ts
  it('picks, opens, shows and checks files through Tauri', async () => {
    const calls: [string, string][] = [];
    mockIPC((cmd, args) => {
      calls.push([cmd, JSON.stringify(args)]);
      if (cmd === 'plugin:dialog|open') return 'C:\\Docs\\contract.pdf';
      if (cmd === 'paths_exist') return [true, false];
      return null;
    });
    const desktop = new Desktop();
    await expect(desktop.pickFile()).resolves.toBe('C:\\Docs\\contract.pdf');
    await desktop.openFile('C:\\Docs\\contract.pdf');
    await desktop.showInFolder('C:\\Docs\\contract.pdf');
    await expect(desktop.pathsExist(['C:\\Docs\\contract.pdf', 'C:\\Docs\\gone.pdf'])).resolves.toEqual([true, false]);
    expect(calls.map(([cmd]) => cmd)).toEqual(['plugin:dialog|open', 'plugin:opener|open_path', 'plugin:opener|reveal_item_in_dir', 'paths_exist']);
    for (const [, args] of calls.slice(1)) expect(args).toContain('contract.pdf');
  });

  it('gives null when the file window is cancelled', async () => {
    mockIPC(() => null);
    await expect(new Desktop().pickFile()).resolves.toBeNull();
  });
```

Run: `npx ng test --no-watch` → FAIL (`pickFile` is not a function). `(cd src-tauri && cargo test)` → FAIL (`paths_exist` not found).

- [ ] **Step 6: Implement file access**

`src-tauri/src/lib.rs` (and add `paths_exist` to `generate_handler!`):

```rust
/// Which of these attachment paths are still files. A folder, or a path that can't be read, is "not there".
#[tauri::command]
fn paths_exist(paths: Vec<String>) -> Vec<bool> {
  paths.iter().map(|p| std::path::Path::new(p).is_file()).collect()
}
```

`src/app/desktop.ts`:

```ts
import { open } from '@tauri-apps/plugin-dialog';
import { openPath, openUrl, revealItemInDir } from '@tauri-apps/plugin-opener';
```

```ts
  /** The Windows "Open" window. Gives the file's full path, or null when cancelled. */
  pickFile(): Promise<string | null> {
    return open({ multiple: false, directory: false });
  }

  /** Opens the file in whatever program Windows uses for it. */
  openFile(path: string): Promise<void> {
    return openPath(path);
  }

  /** Opens File Explorer with the file selected. */
  showInFolder(path: string): Promise<void> {
    return revealItemInDir(path);
  }

  /** Which of these files are still where the shortcut says, in the same order. */
  pathsExist(paths: string[]): Promise<boolean[]> {
    return invoke<boolean[]>('paths_exist', { paths });
  }
```

Run: `npx ng test --no-watch && (cd src-tauri && cargo test)` → PASS.

- [ ] **Step 7: Check the real app's permissions and cascade**

Start `npm run tauri dev` in the background, then run this probe over CDP (a scratch script beside `scripts/visual-check.mjs`, same connection code; do not commit it). It uses a made-up job and a file created for the check, never one of Dad's:

```js
const result = await page.evaluate(async () => {
  const { invoke } = window.__TAURI_INTERNALS__;
  const sql = (query, values = []) => invoke('plugin:sql|execute', { db: 'sqlite:railboard.db', query, values });
  const select = (query, values = []) => invoke('plugin:sql|select', { db: 'sqlite:railboard.db', query, values });
  await sql("INSERT INTO jobs (job_number, name, production_date) VALUES ('ZZ-PROBE', 'Probe', '2026-09-30')");
  const [{ id }] = await select("SELECT id FROM jobs WHERE job_number = 'ZZ-PROBE'");
  await sql('INSERT INTO attachments (job_id, path) VALUES ($1, $2)', [id, 'C:\\probe.txt']);
  await sql('DELETE FROM jobs WHERE id = $1', [id]);
  const [{ left }] = await select('SELECT COUNT(*) AS left FROM attachments WHERE job_id = $1', [id]);
  return { left };
});
console.log(result); // { left: 0 }
```

(If the `INSERT INTO jobs` fails on a missing required column, add that column with a made-up value.)

- `left` must be `0`. If it is `1`, foreign keys are off in the plugin's connection: add `DELETE FROM attachments WHERE job_id = $1` before the job delete in `JobsRepository.remove`, add a test for it in `attachments.repository.spec.ts`, and say so in the report.
- Still over CDP, create a text file in the scratchpad folder and call `invoke('plugin:opener|open_path', { path })` for it, then for a file directly under `C:\Users\<you>\Documents`: both must open (Notepad), not reject with "not allowed". If `**` is rejected as a scope on Windows, replace the scope with a Rust command `open_file(path)` that calls `tauri_plugin_opener::OpenerExt::opener(&app).open_path(path, None::<&str>)`, point `Desktop.openFile` at it, and say so in the report.
- `invoke('plugin:dialog|open', { options: {} })` shows the Windows file window (cancel it).

Stop the dev server and kill its tree.

- [ ] **Step 8: Full check and commit**

Run: `npx ng test --no-watch && npx ng build && (cd src-tauri && cargo test)`

```bash
git add src-tauri/migrations/0003_create_attachments.sql src-tauri/src/lib.rs src-tauri/Cargo.toml src-tauri/Cargo.lock src-tauri/capabilities/default.json package.json package-lock.json src/app/job-panel/attachments.repository.ts src/app/job-panel/attachments.repository.spec.ts src/app/desktop.ts src/app/desktop.spec.ts
git commit -m "feat: store attachments as shortcuts and let the app pick, open and find files"
```

---

### Task 12: Attachments in the job panel

**Files:**
- Create: `src/app/job-panel/attachments.ts`, `attachments.html`, `attachments.css`, `attachments.spec.ts`
- Modify: `src/app/job-panel/job-panel.ts`, `job-panel.html`, `job-panel.spec.ts`, `src/app/app.spec.ts`, `scripts/visual-check.mjs`

**Interfaces:**
- Consumes: `AttachmentsRepository`, `Attachment`, `Desktop.pickFile / openFile / showInFolder / pathsExist` (Task 11); `errorToast(summary, error, logDetails)` (Task 2); `ConfirmationService`, `MessageService` (provided by `App`).
- Produces: `<app-attachments [jobId]="number | null" />`.

Adding, finding and removing a shortcut take effect **at once**. They are not part of the panel's Save / Cancel and never make the form "unsaved": a shortcut is about the file, not about the job's fields. A new job has no id yet, so the section asks Dad to save first.

Every error here goes through `errorToast(…, e, false)`: the raw error can hold a file name, which never goes to the log (spec §9).

**Screen copy (use exactly):**

| Where | Text |
|-------|------|
| Heading | `Attachments` |
| Under the heading | `Shortcuts to files on this laptop. RailBoard does not copy or move them.` |
| New job | `Save the job first, then you can add files.` |
| No shortcuts yet | `No files yet.` |
| Add button | `Add file…` (icon `pi pi-paperclip`) |
| Per file, found | file name; its folder, smaller, under it; **Open** (`pi pi-external-link`), **Show in folder** (`pi pi-folder-open`), **Remove** (`pi pi-times`) |
| Per file, missing | file name and folder; `File not found` with a warning icon; `It may have been moved, renamed or deleted.`; **Find it again…** (`pi pi-search`), **Remove** |
| Remove confirm | header `Remove this shortcut?`, message `Remove the shortcut to {name}? The file itself stays where it is.`, buttons **Remove** / **Keep** |
| Errors | `Could not load the attachments`, `Could not add the file`, `Could not open the file`, `Could not show the folder`, `Could not find the file again`, `Could not remove the shortcut` |

Each row's buttons carry the file name for screen readers (`Open contract.pdf`).

- [ ] **Step 1: Write the failing tests**

Create `src/app/job-panel/attachments.spec.ts`:

```ts
import { TestBed } from '@angular/core/testing';
import { ConfirmationService, MessageService } from '@openng/optimus-ui/api';
import { Desktop } from '../desktop';
import { Attachment, AttachmentsRepository } from './attachments.repository';
import { Attachments } from './attachments';

describe('Attachments', () => {
  const CONTRACT = 'C:\\Users\\Dad\\Documents\\Contracts\\contract.pdf';
  const PHOTO = 'D:\\Photos\\porch.jpg';
  const MOVED = 'C:\\Users\\Dad\\Desktop\\contract.pdf';

  async function render(jobId: number | null = 7, saved: Attachment[] = [{ id: 1, jobId: 7, path: CONTRACT }], missing: string[] = []) {
    const rows = [...saved];
    const gone = new Set(missing);
    const repo = {
      list: vi.fn(async (id: number) => rows.filter((r) => r.jobId === id)),
      add: vi.fn(async (id: number, path: string) => void rows.push({ id: rows.length + 1, jobId: id, path })),
      relink: vi.fn(async (id: number, path: string) => void (rows.find((r) => r.id === id)!.path = path)),
      remove: vi.fn(async (id: number) => void rows.splice(rows.findIndex((r) => r.id === id), 1)),
    };
    const desktop = {
      pickFile: vi.fn(async (): Promise<string | null> => PHOTO),
      openFile: vi.fn(async (_path: string) => {}),
      showInFolder: vi.fn(async (_path: string) => {}),
      pathsExist: vi.fn(async (paths: string[]) => paths.map((p) => !gone.has(p))),
    };
    await TestBed.configureTestingModule({
      imports: [Attachments],
      providers: [ConfirmationService, MessageService, { provide: AttachmentsRepository, useValue: repo }, { provide: Desktop, useValue: desktop }],
    }).compileComponents();
    const fixture = TestBed.createComponent(Attachments);
    fixture.componentRef.setInput('jobId', jobId);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const text = () => el.textContent!.replace(/\s+/g, ' ');
    const button = (label: string) => [...el.querySelectorAll('button')].find((b) => b.textContent!.includes(label));
    const click = async (label: string) => {
      button(label)!.click();
      await fixture.whenStable();
    };
    const toasts = vi.spyOn(TestBed.inject(MessageService), 'add');
    const confirmation = TestBed.inject(ConfirmationService);
    const confirmWith = (answer: 'accept' | 'reject') =>
      vi.spyOn(confirmation, 'confirm').mockImplementation((c) => {
        c[answer]?.();
        return confirmation;
      });
    return { fixture, el, text, button, click, repo, desktop, toasts, confirmWith, gone };
  }

  it('asks for the job to be saved before files can be added', async () => {
    const { text, button, repo } = await render(null);
    expect(text()).toContain('Save the job first, then you can add files.');
    expect(button('Add file')).toBeUndefined();
    expect(repo.list).not.toHaveBeenCalled();
  });

  it('says so when the job has no files yet', async () => {
    const { text, button } = await render(7, []);
    expect(text()).toContain('No files yet.');
    expect(button('Add file')).toBeDefined();
  });

  it('shows the file name with its folder, and opens the file or its folder', async () => {
    const { el, click, desktop } = await render();
    expect(el.querySelector('.name')!.textContent).toBe('contract.pdf');
    expect(el.querySelector('.folder')!.textContent).toBe('C:\\Users\\Dad\\Documents\\Contracts');
    await click('Open');
    expect(desktop.openFile).toHaveBeenCalledWith(CONTRACT);
    await click('Show in folder');
    expect(desktop.showInFolder).toHaveBeenCalledWith(CONTRACT);
  });

  it('names the file on each button for screen readers', async () => {
    const { el } = await render();
    expect([...el.querySelectorAll('li button')].map((b) => b.getAttribute('aria-label'))).toEqual([
      'Open contract.pdf', 'Show contract.pdf in its folder', 'Remove the shortcut to contract.pdf',
    ]);
  });

  it('adds the picked file as a shortcut at once', async () => {
    const { el, click, repo } = await render();
    await click('Add file');
    expect(repo.add).toHaveBeenCalledWith(7, PHOTO);
    expect([...el.querySelectorAll('.name')].map((n) => n.textContent)).toEqual(['contract.pdf', 'porch.jpg']);
  });

  it('adds nothing when the file window is cancelled', async () => {
    const { click, repo, desktop, toasts } = await render();
    desktop.pickFile.mockResolvedValue(null);
    await click('Add file');
    expect(repo.add).not.toHaveBeenCalled();
    expect(toasts).not.toHaveBeenCalled();
  });

  it('says in words when a file is not where the shortcut points, and does not offer Open', async () => {
    const { text, button, el } = await render(7, undefined, [CONTRACT]);
    expect(text()).toContain('File not found');
    expect(text()).toContain('It may have been moved, renamed or deleted.');
    expect(el.querySelector('.name')!.textContent).toBe('contract.pdf');
    expect(button('Open')).toBeUndefined();
    expect(button('Show in folder')).toBeUndefined();
    expect(button('Find it again')).toBeDefined();
    expect(button('Remove')).toBeDefined();
  });

  it('repairs a shortcut with Find it again', async () => {
    const { text, click, button, repo, desktop } = await render(7, undefined, [CONTRACT]);
    desktop.pickFile.mockResolvedValue(MOVED);
    await click('Find it again');
    expect(repo.relink).toHaveBeenCalledWith(1, MOVED);
    expect(text()).not.toContain('File not found');
    expect(text()).toContain('C:\\Users\\Dad\\Desktop');
    expect(button('Open')).toBeDefined();
  });

  it('finds out on Open that the file has gone, and says so', async () => {
    const { text, click, desktop, toasts, gone } = await render();
    desktop.openFile.mockRejectedValue('The system cannot find the file C:\\Users\\Dad\\Documents\\Contracts\\contract.pdf');
    gone.add(CONTRACT);
    await click('Open');
    expect(toasts).toHaveBeenCalledWith(expect.objectContaining({
      summary: 'Could not open the file',
      data: expect.objectContaining({ logDetails: false }),
    }));
    expect(text()).toContain('File not found');
  });

  it('removes only the shortcut, after asking', async () => {
    const { text, click, repo, desktop, confirmWith } = await render();
    const confirm = confirmWith('accept');
    await click('Remove');
    expect(confirm.mock.calls[0][0]).toMatchObject({
      header: 'Remove this shortcut?',
      message: 'Remove the shortcut to contract.pdf? The file itself stays where it is.',
    });
    expect(repo.remove).toHaveBeenCalledWith(1);
    expect(text()).toContain('No files yet.');
    // Nothing touches the file itself.
    expect(desktop.openFile).not.toHaveBeenCalled();
  });

  it('keeps the shortcut when Dad answers Keep', async () => {
    const { click, repo, confirmWith } = await render();
    confirmWith('reject');
    await click('Remove');
    expect(repo.remove).not.toHaveBeenCalled();
  });

  it('says so, without logging the file name, when a shortcut cannot be saved', async () => {
    const { click, repo, toasts } = await render();
    repo.add.mockRejectedValue(new Error('database is locked'));
    await click('Add file');
    expect(toasts).toHaveBeenCalledWith(expect.objectContaining({
      summary: 'Could not add the file',
      data: expect.objectContaining({ logDetails: false }),
    }));
  });

  it("shows the other job's files when another job is opened", async () => {
    const { fixture, el } = await render(7, [{ id: 1, jobId: 7, path: CONTRACT }, { id: 2, jobId: 8, path: PHOTO }]);
    fixture.componentRef.setInput('jobId', 8);
    await fixture.whenStable();
    expect([...el.querySelectorAll('.name')].map((n) => n.textContent)).toEqual(['porch.jpg']);
  });
});
```

`src/app/job-panel/job-panel.spec.ts`: add to `render()`'s providers `{ provide: AttachmentsRepository, useValue: { list: vi.fn(async () => []) } }`, give the `Desktop` mock `pathsExist: vi.fn(async () => [])`, and add:

```ts
  it('shows the Attachments section for a saved job, and adding a file does not make the job unsaved', async () => {
    const { fixture, el } = await render(makeJob({ id: 7 }));
    expect(el.querySelector('app-attachments h3')!.textContent).toContain('Attachments');
    expect(el.querySelector('app-attachments')!.textContent).toContain('No files yet.');
    expect(await fixture.componentInstance.canLeave()).toBe(true);
  });
```

(Use the same "can I leave" call the first test in this file uses if it is not named `canLeave`.)

`src/app/app.spec.ts`: add the same `AttachmentsRepository` provider and `pathsExist` to the `desktop` mock, so opening a job in the existing tests still works.

Run: `npx ng test --no-watch` → FAIL (`./attachments` does not exist).

- [ ] **Step 2: Implement the section**

Create `src/app/job-panel/attachments.ts`:

```ts
import { Component, effect, inject, input, signal, untracked } from '@angular/core';
import { ConfirmationService, MessageService } from '@openng/optimus-ui/api';
import { ButtonModule } from '@openng/optimus-ui/button';
import { Desktop } from '../desktop';
import { errorToast } from '../toasts';
import { Attachment, AttachmentsRepository } from './attachments.repository';

interface AttachmentRow extends Attachment {
  name: string;
  folder: string;
  /** False when the file is no longer where the shortcut points. */
  found: boolean;
}

/** Splits a Windows (or /) path into the file's name and the folder it is in. */
function nameAndFolder(path: string): { name: string; folder: string } {
  const cut = Math.max(path.lastIndexOf('\\'), path.lastIndexOf('/'));
  return { name: path.slice(cut + 1), folder: path.slice(0, Math.max(cut, 0)) };
}

/** Shortcuts to a job's files. Changes here apply at once; they are not part of the panel's Save / Cancel. */
@Component({
  selector: 'app-attachments',
  imports: [ButtonModule],
  templateUrl: './attachments.html',
  styleUrl: './attachments.css',
})
export class Attachments {
  /** null = a job that has not been saved yet. */
  readonly jobId = input<number | null>(null);

  private readonly repo = inject(AttachmentsRepository);
  private readonly desktop = inject(Desktop);
  private readonly confirmation = inject(ConfirmationService);
  private readonly messages = inject(MessageService);

  protected readonly files = signal<AttachmentRow[]>([]);

  constructor() {
    effect(() => {
      this.jobId();
      untracked(() => void this.refresh());
    });
  }

  protected add(): Promise<void> {
    return this.act('Could not add the file', async (jobId) => {
      const path = await this.desktop.pickFile();
      if (path) await this.repo.add(jobId, path);
    });
  }

  protected open(file: AttachmentRow): Promise<void> {
    return this.act('Could not open the file', () => this.desktop.openFile(file.path));
  }

  protected showInFolder(file: AttachmentRow): Promise<void> {
    return this.act('Could not show the folder', () => this.desktop.showInFolder(file.path));
  }

  protected findAgain(file: AttachmentRow): Promise<void> {
    return this.act('Could not find the file again', async () => {
      const path = await this.desktop.pickFile();
      if (path) await this.repo.relink(file.id, path);
    });
  }

  protected askRemove(file: AttachmentRow): void {
    this.confirmation.confirm({
      header: 'Remove this shortcut?',
      message: `Remove the shortcut to ${file.name}? The file itself stays where it is.`,
      icon: 'pi pi-times',
      acceptButtonProps: { label: 'Remove', severity: 'danger' },
      rejectButtonProps: { label: 'Keep', severity: 'secondary', outlined: true },
      accept: () => this.act('Could not remove the shortcut', () => this.repo.remove(file.id)),
    });
  }

  /** Runs one action, then re-reads the list: a failed Open is often a file that has just gone missing. */
  private async act(summary: string, action: (jobId: number) => Promise<void>): Promise<void> {
    const jobId = this.jobId();
    if (jobId === null) return;
    try {
      await action(jobId);
    } catch (e) {
      // false: the error text can hold a file name, which never goes to the log.
      this.messages.add(errorToast(summary, e, false));
    }
    await this.refresh();
  }

  private async refresh(): Promise<void> {
    const jobId = this.jobId();
    if (jobId === null) {
      this.files.set([]);
      return;
    }
    try {
      const list = await this.repo.list(jobId);
      const found = await this.desktop.pathsExist(list.map((a) => a.path));
      // Another job may have been opened while this one was loading.
      if (jobId === this.jobId()) this.files.set(list.map((a, i) => ({ ...a, ...nameAndFolder(a.path), found: found[i] ?? false })));
    } catch (e) {
      this.messages.add(errorToast('Could not load the attachments', e, false));
    }
  }
}
```

Create `src/app/job-panel/attachments.html`:

```html
<section class="attachments" aria-labelledby="attachments-title">
  <h3 id="attachments-title">Attachments</h3>
  <p class="hint">Shortcuts to files on this laptop. RailBoard does not copy or move them.</p>
  @if (jobId() === null) {
    <p class="hint">Save the job first, then you can add files.</p>
  } @else {
    @if (files().length) {
      <ul>
        @for (file of files(); track file.id) {
          <li [class.missing]="!file.found">
            <div class="file">
              <span class="name">{{ file.name }}</span>
              <span class="folder">{{ file.folder }}</span>
              @if (!file.found) {
                <span class="not-found"><i class="pi pi-exclamation-triangle" aria-hidden="true"></i> File not found</span>
                <span class="hint">It may have been moved, renamed or deleted.</span>
              }
            </div>
            <div class="actions">
              @if (file.found) {
                <p-button type="button" label="Open" icon="pi pi-external-link" size="small" [ariaLabel]="'Open ' + file.name" (onClick)="open(file)" />
                <p-button type="button" label="Show in folder" icon="pi pi-folder-open" size="small" severity="secondary" [outlined]="true" [ariaLabel]="'Show ' + file.name + ' in its folder'" (onClick)="showInFolder(file)" />
              } @else {
                <p-button type="button" label="Find it again…" icon="pi pi-search" size="small" [ariaLabel]="'Find ' + file.name + ' again'" (onClick)="findAgain(file)" />
              }
              <p-button type="button" label="Remove" icon="pi pi-times" size="small" severity="danger" [text]="true" [ariaLabel]="'Remove the shortcut to ' + file.name" (onClick)="askRemove(file)" />
            </div>
          </li>
        }
      </ul>
    } @else {
      <p class="hint">No files yet.</p>
    }
    <p-button type="button" label="Add file…" icon="pi pi-paperclip" severity="secondary" [outlined]="true" (onClick)="add()" />
  }
</section>
```

(If this Optimus UI version's `p-button` puts `ariaLabel` somewhere other than the inner `<button aria-label>`, check `node_modules/@openng/optimus-ui/button/index.d.ts` and use the input it documents; the test pins the result.)

Create `src/app/job-panel/attachments.css`:

```css
.attachments { display: flex; flex-direction: column; gap: 0.5rem; align-items: flex-start; }
.attachments h3 { margin: 0; font-size: 1rem; }
.hint { margin: 0; color: var(--rb-muted); font-size: 0.9rem; }
ul { list-style: none; margin: 0; padding: 0; width: 100%; display: flex; flex-direction: column; gap: 0.5rem; }
li { padding: 0.6rem 0.75rem; border: 1px solid var(--rb-border); border-radius: 6px; display: flex; flex-direction: column; gap: 0.5rem; }
/* Missing: a thicker edge AND the words "File not found", never colour alone. */
li.missing { border-left: 0.4rem solid var(--rb-late); }
.file { display: flex; flex-direction: column; gap: 0.15rem; min-width: 0; }
.name { font-weight: 600; overflow-wrap: anywhere; }
.folder { font-size: 0.85rem; color: var(--rb-muted); overflow-wrap: anywhere; }
.not-found { font-weight: 600; }
.actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
```

(`--rb-late` is the existing warning colour; no new colours.)

`src/app/job-panel/job-panel.ts`: import `Attachments` and add it to the component's `imports`.

`src/app/job-panel/job-panel.html`: inside `<div class="fields">`, after the Notes field:

```html
      <app-attachments class="field" [jobId]="job()?.id ?? null" />
```

- [ ] **Step 3: Run the tests**

Run: `npx ng test --no-watch`
Expected: PASS.

- [ ] **Step 4: See it in the real app**

Add to `scripts/visual-check.mjs`: open the first job, scroll the panel to the Attachments section, screenshot `m2-attachments.png`; then repeat at Extra large text (`m2-attachments-xl.png`). Start `npm run tauri dev` in the background.

By hand, with a made-up file (create `attachment-check.txt` on the Desktop; never one of Dad's files):
1. Open any job → **Add file…** → pick `attachment-check.txt`. The row shows the name with the Desktop folder under it. The panel's Save state does not change, and Cancel closes without asking.
2. **Open** → Notepad opens it. **Show in folder** → File Explorer opens with the file selected.
3. Close the panel, reopen the job → the shortcut is still there.
4. Rename the file in File Explorer, reopen the job → `File not found` in words with the warning edge, no Open button. **Find it again…** → pick the renamed file → the row is normal again.
5. **Remove** → the question names the file and says it stays where it is → **Remove** → the row goes; the file is still on the Desktop.
6. **Add Job** → the section says `Save the job first, then you can add files.`
7. Add the shortcut again, then delete a made-up job that has one → no error; the file is still on the Desktop.
8. Tab through the section: every button shows the focus ring from Task 10 and is reachable in order.

Run `node scripts/visual-check.mjs` and read both screenshots: the section sits under Notes, long paths wrap instead of pushing the panel wider, buttons are labelled, nothing is clipped at Extra large or in the narrow drawer. Check the log: an attachment error line has the summary only, no file name. Delete the made-up file and job, stop the dev server and kill its tree.

- [ ] **Step 5: Full check and commit**

Run: `npx ng test --no-watch && npx ng build && (cd src-tauri && cargo test)`

```bash
git add src/app/job-panel src/app/app.spec.ts scripts/visual-check.mjs
git commit -m "feat: attach shortcuts to a job's files and open them from the panel"
```

- [ ] **Step 6: Milestone M2c report (end of M2)**

Stop and report: what changed (attachments table, file picker, the section), how it was verified (test counts, the eight manual checks, both screenshots described), the Step 7 findings from Task 11 (cascade, open-any-path scope), and what is left from the M1 review (CR-2, CR-3, CR-4, CR-6, CR-8, CR-9, CR-10, P3-c). Next is M3. Suggest `/clear` before planning it.

---

## Self-review (done while writing)

- **Spec coverage.**
  - §3 settings table → Task 7; attachments table → Task 11.
  - §4 Attachments section → Task 12; restored banner → Task 8.
  - §5 Settings: import → Task 5, Back up now → Task 6, text size → Task 7, boss email → Task 9.
  - §7 launch backup and rotation → Task 1; CSV beside each backup → Task 6; restore, damaged file kept, banner → Task 8.
  - §8, every bullet → Task 3 (rules), Task 4 (add-only write, `completed_at`), Task 5 (preview, differences, backup first).
  - §9 log file → Task 2 (the zip is M5); no names, phones, addresses or file names → Task 2 (`logDetails`), Task 8 (dates only), Task 12 (attachment errors).
  - §12 verification: parser tests including bad rows (Task 3), backup rotation (Tasks 1, 6), restore (Task 8), visual checks at Normal and Extra large (Tasks 7, 12). Carry-overs P3-a and CR-7 → Task 10.
- **Not in M2, on purpose.** Columns and custom fields (M4). Help, About, Report a problem (M5). Choosing which backup to restore, or restoring from the CSV (the app picks the newest database copy that opens). Previewing, copying or bundling attached files (they are shortcuts). Changing existing jobs from an import. Supabase / sync (a possible milestone after M5; SQLite stays the database).
- **Review Focus → tests.**
  1. Task 4 Step 1 (existing job untouched, same file twice adds nothing) and Task 5 Steps 1–2 (differences listed, "Every job in this file is already in RailBoard.").
  2. Task 3 Step 2 (missing columns) and Task 5 Step 2 (wrong workbook, not a workbook, nothing written, no backup made).
  3. Task 1 Step 6 (jobs load when the launch backup fails), Task 5 Step 2 (no import without its backup), Task 8 Step 1 (damaged newest backup skipped, damaged database kept, no backup → error with nothing moved) and Step 3 (no backup → "Call Donovan", no empty table).
  4. Task 1 Step 2 (same-day replace, keep N, other files untouched, bad names refused) and Task 6 (CSV replaced and pruned with its database copy; a failed CSV does not fail the backup).
  5. Task 12 Step 1 (File not found in words, no Open, Find it again repairs, a failed Open re-checks and says so).
- **Type consistency.** `Desktop.backup(fileName)` (Task 1) is the one call used at launch (Tasks 1, 8), before an import (Task 5) and by Back up now (Task 6). `errorToast(summary, error, logDetails)` is defined in Task 2 and used with `false` in Tasks 2 and 12. `SettingsStore` (Task 7) gains `bossEmail` use in Task 9 and `restoredFrom` / `setRestoredFrom` in Task 8. `DB_LOADER` (cached in Task 7) is what `AttachmentsRepository` (Task 11) injects. `Attachment` and the four `Desktop` file methods are defined in Task 11 and consumed in Task 12.
- **Found while planning.** `tauri.conf.json` preloads the database at start-up today, which would create an empty database (or fail before a window exists) ahead of any check. Task 8 removes `preload`; the page's first `Database.load` runs the same migrations.
