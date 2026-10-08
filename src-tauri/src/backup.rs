//! Copies of the database in Documents\RailBoard Backups (spec §7).
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};

use serde::Serialize;
use sqlx::sqlite::{SqliteConnectOptions, SqliteConnection};
use sqlx::{Connection, Row};

pub const KEEP: usize = 30;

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

#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Saved {
  pub path: String,
  /// The copy for Excel could not be written (it is open in Excel). The backup itself stands.
  pub csv_failed: bool,
}

/// A file to write beside `target` that no other writer has: two backups of one day can run at once
/// (the one at launch and Back up now), and a shared name lets one remove or refuse the other's file.
fn temp_beside(target: &Path) -> PathBuf {
  static NEXT: AtomicU32 = AtomicU32::new(0);
  let mut name = target.as_os_str().to_owned();
  name.push(format!(".{}-{}.tmp", std::process::id(), NEXT.fetch_add(1, Ordering::Relaxed)));
  PathBuf::from(name)
}

/// Copies `db` to `dir/file_name` and keeps the newest `keep` backups. `None` = no database yet.
pub async fn backup(db: &Path, dir: &Path, file_name: &str, keep: usize) -> Result<Option<Saved>, String> {
  if !is_backup_name(file_name) {
    return Err(format!("not a backup file name: {file_name}"));
  }
  if !db.exists() {
    return Ok(None);
  }
  std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
  let target = dir.join(file_name);
  // VACUUM INTO refuses an existing file. Copy beside it, then swap, so a failed copy never costs today's good one.
  let tmp = temp_beside(&target);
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
  if let Err(e) = std::fs::rename(&tmp, &target) {
    let _ = std::fs::remove_file(&tmp);
    return Err(e.to_string());
  }
  // The Excel copy is a convenience: if it can't be written (it is open in Excel), the backup itself still stands.
  let csv_failed = write_csv(&target, &target.with_extension("csv"))
    .await
    .inspect_err(|e| log::warn!("backup csv not written: {e}"))
    .is_err();
  // Today's copy is written: an old one that will not delete is not a failed backup.
  if let Err(e) = prune(dir, keep) {
    log::warn!("old backups not cleared: {e}");
  }
  Ok(Some(Saved { path: target.display().to_string(), csv_failed }))
}

fn prune(dir: &Path, keep: usize) -> std::io::Result<()> {
  let mut names: Vec<String> = std::fs::read_dir(dir)?
    .filter_map(|e| e.ok()?.file_name().into_string().ok())
    .filter(|n| is_backup_name(n))
    .collect();
  names.sort_unstable_by(|a, b| b.cmp(a)); // newest first: the date leads the name
  // One that will not delete (another program has it) must not keep the ones after it: the rest still go, then it is reported.
  let mut result = Ok(());
  for old in names.iter().skip(keep) {
    match std::fs::remove_file(dir.join(old)) {
      Ok(()) => drop(std::fs::remove_file(dir.join(old).with_extension("csv"))), // its Excel copy, if it has one
      Err(e) => result = Err(e),
    }
  }
  for path in std::fs::read_dir(dir)?.filter_map(|e| Some(e.ok()?.path())) {
    // An Excel copy whose backup is gone (its own delete failed earlier) goes too. Other .csv files are not ours.
    let db = path.with_extension("db");
    let orphan = path.extension().is_some_and(|e| e == "csv") && db.file_name().and_then(|n| n.to_str()).is_some_and(is_backup_name) && !db.exists();
    if orphan || is_stale_temp(&path) {
      let _ = std::fs::remove_file(&path);
    }
  }
  result
}

/// A temporary file of ours that a copy cut short (the laptop went off) left behind. A day old: no writer still has it.
fn is_stale_temp(path: &Path) -> bool {
  let name = path.file_name().and_then(|n| n.to_str()).unwrap_or_default();
  let ours = name.ends_with(".tmp") && name.split_once('.').is_some_and(|(stem, _)| is_backup_name(&format!("{stem}.db")));
  ours && path.metadata().and_then(|m| m.modified()).is_ok_and(|at| at.elapsed().is_ok_and(|age| age.as_secs() > 24 * 60 * 60))
}

/// Quoted for CSV. Excel would run a cell that starts like a formula; a leading ' makes it plain text.
fn csv_cell(value: &str) -> String {
  let guard = if value.starts_with(['=', '+', '-', '@']) { "'" } else { "" };
  format!("\"{guard}{}\"", value.replace('"', "\"\""))
}

/// Every jobs column of `db`, with one column per custom field, as a file Excel opens directly (UTF-8 with BOM, CRLF). `false` = no jobs table yet.
pub async fn write_csv(db: &Path, csv: &Path) -> Result<bool, String> {
  let text = async {
    let mut conn = SqliteConnection::connect_with(&SqliteConnectOptions::new().filename(db).read_only(true)).await?;
    let columns: Vec<String> = sqlx::query_scalar("SELECT name FROM pragma_table_info('jobs')").fetch_all(&mut conn).await?;
    if columns.is_empty() {
      return Ok(None);
    }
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
    Ok::<_, sqlx::Error>(Some(out))
  }
  .await
  .map_err(|e| e.to_string())?;
  let Some(text) = text else {
    return Ok(false);
  };
  // Beside it, then swap, like the database copy.
  let tmp = temp_beside(csv);
  if let Err(e) = std::fs::write(&tmp, text).and_then(|_| std::fs::rename(&tmp, csv)) {
    let _ = std::fs::remove_file(&tmp);
    return Err(e.to_string());
  }
  Ok(true)
}

#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
  /// "ok", "new" (no database and no backups: first launch), "missing" (no database, but backups exist), "damaged",
  /// or "busy" (the file is there but can't be read right now: another program has it, or Windows refuses).
  pub state: &'static str,
  /// Date (YYYY-MM-DD) of the newest backup that opens, when the database does not.
  pub latest_backup: Option<String>,
}

/// "ok" when SQLite can read the whole file, "damaged" when SQLite says it is not a sound database, "busy" for any
/// other failure (locked, no permission). Not read-only: a database left mid-write must be allowed to recover.
async fn health(db: &Path) -> &'static str {
  let check = async {
    let mut conn = SqliteConnection::connect_with(&SqliteConnectOptions::new().filename(db)).await?;
    let result: String = sqlx::query_scalar("PRAGMA quick_check").fetch_one(&mut conn).await?;
    conn.close().await?;
    Ok::<_, sqlx::Error>(result == "ok")
  };
  match check.await {
    Ok(true) => "ok",
    Ok(false) => "damaged",
    // SQLITE_CORRUPT (11) and SQLITE_NOTADB (26); the low byte of an extended code is its primary code.
    Err(sqlx::Error::Database(e)) if e.code().and_then(|c| c.parse::<i32>().ok()).is_some_and(|c| matches!(c & 0xff, 11 | 26)) => "damaged",
    Err(_) => "busy",
  }
}

/// A backup worth restoring: SQLite can read it and it holds the jobs table.
/// An empty file passes `quick_check` as a sound database with nothing in it.
async fn opens(db: &Path) -> bool {
  if health(db).await != "ok" {
    return false;
  }
  let has_jobs = async {
    let mut conn = SqliteConnection::connect_with(&SqliteConnectOptions::new().filename(db)).await?;
    let found: i64 = sqlx::query_scalar("SELECT count(*) FROM sqlite_master WHERE type = 'table' AND name = 'jobs'").fetch_one(&mut conn).await?;
    conn.close().await?;
    Ok::<_, sqlx::Error>(found > 0)
  };
  has_jobs.await.unwrap_or(false)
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
  if present {
    // Busy offers no backup: restoring would set a good file aside and lose what was entered since.
    if let state @ ("ok" | "busy") = health(db).await {
      return Status { state, latest_backup: None };
    }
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
  for suffix in ["", "-wal", "-shm", "-journal"] {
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

  #[tokio::test]
  async fn copies_the_database_and_replaces_a_same_day_copy() {
    let dir = temp_dir("copy");
    let db = dir.join("railboard.db");
    let out = dir.join("backups");
    add_row(&db).await;
    let first = backup(&db, &out, "railboard-2026-09-30.db", KEEP).await.unwrap().unwrap();
    assert_eq!(rows(Path::new(&first.path)).await, 1);

    add_row(&db).await;
    let second = backup(&db, &out, "railboard-2026-09-30.db", KEEP).await.unwrap().unwrap();
    assert_eq!(second, first);
    assert_eq!(rows(Path::new(&second.path)).await, 2);
    assert_eq!(names(&out), ["railboard-2026-09-30.db"]);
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
    assert!(Path::new(&copy.path).is_file());
    assert!(copy.csv_failed, "Dad is told: the copy he opens in Excel is not today's");
    assert_eq!(names(&out), ["railboard-2026-09-30.csv", "railboard-2026-09-30.db"]);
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
    sqlx::raw_sql("CREATE TABLE IF NOT EXISTS jobs (id INTEGER PRIMARY KEY)").execute(&mut open(path).await).await.unwrap();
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
  async fn a_database_another_program_is_using_is_busy_not_damaged() {
    let dir = temp_dir("status-busy");
    let db = dir.join("railboard.db");
    add_row(&db).await;
    good_backup(&dir.join("backups").join("railboard-2026-09-28.db"), 1).await;
    let mut other = open(&db).await;
    sqlx::query("BEGIN EXCLUSIVE").execute(&mut other).await.unwrap();
    // No backup is offered: restoring would throw away a good file.
    assert_eq!(status(&db, &dir.join("backups")).await, status_of("busy", None));
  }

  #[tokio::test]
  async fn the_backup_stands_when_an_old_one_cannot_be_cleared() {
    let dir = temp_dir("prune-fails");
    let db = dir.join("railboard.db");
    let out = dir.join("backups");
    add_row(&db).await;
    std::fs::create_dir_all(out.join("railboard-2026-01-01.db")).unwrap(); // a folder cannot be deleted as a file
    let saved = backup(&db, &out, "railboard-2026-09-30.db", 1).await.unwrap().unwrap();
    assert_eq!(saved, Saved { path: out.join("railboard-2026-09-30.db").display().to_string(), csv_failed: false });
  }

  #[tokio::test]
  async fn a_backup_that_cannot_take_its_place_leaves_no_temp_file() {
    let dir = temp_dir("rename-fails");
    let db = dir.join("railboard.db");
    let out = dir.join("backups");
    add_row(&db).await;
    std::fs::create_dir_all(out.join("railboard-2026-09-30.db")).unwrap(); // a folder sits where the backup goes
    assert!(backup(&db, &out, "railboard-2026-09-30.db", KEEP).await.is_err());
    assert_eq!(names(&out), ["railboard-2026-09-30.db"]);
  }

  #[tokio::test]
  async fn each_writer_copies_to_a_file_of_its_own() {
    let dir = temp_dir("own-temp");
    let db = dir.join("railboard.db");
    let out = dir.join("backups");
    jobs_db(&db).await;
    // Another backup of the same day is half-way: its files are in use and cannot be removed or written over.
    std::fs::create_dir_all(out.join("railboard-2026-09-30.db.tmp")).unwrap();
    std::fs::create_dir_all(out.join("railboard-2026-09-30.csv.tmp")).unwrap();
    let saved = backup(&db, &out, "railboard-2026-09-30.db", KEEP).await.unwrap().unwrap();
    assert!(!saved.csv_failed);
    assert_eq!(names(&out), ["railboard-2026-09-30.csv", "railboard-2026-09-30.csv.tmp", "railboard-2026-09-30.db", "railboard-2026-09-30.db.tmp"]);
    assert_ne!(temp_beside(&db), temp_beside(&db));
  }

  #[tokio::test]
  async fn a_failed_backup_keeps_the_copy_made_earlier_that_day() {
    let dir = temp_dir("keeps-earlier");
    let db = dir.join("railboard.db");
    let out = dir.join("backups");
    jobs_db(&db).await;
    backup(&db, &out, "railboard-2026-09-30.db", KEEP).await.unwrap();
    let earlier = std::fs::read(out.join("railboard-2026-09-30.db")).unwrap();

    damage(&db); // the jobs file went bad during the day: it can no longer be copied
    assert!(backup(&db, &out, "railboard-2026-09-30.db", KEEP).await.is_err());
    assert_eq!(std::fs::read(out.join("railboard-2026-09-30.db")).unwrap(), earlier);
    assert_eq!(names(&out), ["railboard-2026-09-30.csv", "railboard-2026-09-30.db"]);
  }

  #[tokio::test]
  async fn clearing_goes_on_past_an_old_backup_that_will_not_delete() {
    let dir = temp_dir("prune-goes-on");
    let db = dir.join("railboard.db");
    let out = dir.join("backups");
    jobs_db(&db).await;
    std::fs::create_dir_all(out.join("railboard-2026-02-01.db")).unwrap(); // a folder cannot be deleted as a file
    for name in ["railboard-2026-01-01.db", "railboard-2026-01-01.csv", "railboard-2025-12-01.csv"] {
      std::fs::write(out.join(name), "x").unwrap();
    }
    backup(&db, &out, "railboard-2026-09-30.db", 1).await.unwrap();
    // The older backup, its Excel copy and the Excel copy with no backup are gone, though the one before them stayed.
    assert_eq!(names(&out), ["railboard-2026-02-01.db", "railboard-2026-09-30.csv", "railboard-2026-09-30.db"]);
  }

  #[tokio::test]
  async fn a_temp_file_left_by_a_copy_that_was_cut_short_is_cleared_a_day_later() {
    let dir = temp_dir("stale-temp");
    let db = dir.join("railboard.db");
    let out = dir.join("backups");
    add_row(&db).await;
    std::fs::create_dir_all(&out).unwrap();
    let left = ["railboard-2026-09-01.db.412-0.tmp", "railboard-2026-09-01-before-import.csv.412-1.tmp", "railboard-2026-09-29.db.tmp", "notes.tmp"];
    for name in left {
      std::fs::write(out.join(name), "x").unwrap();
      written_at(&out.join(name), 1_000);
    }
    std::fs::write(out.join("railboard-2026-09-30.db.413-0.tmp"), "x").unwrap(); // written just now: its writer may still be at work
    backup(&db, &out, "railboard-2026-09-30.db", KEEP).await.unwrap();
    assert_eq!(names(&out), ["notes.tmp", "railboard-2026-09-30.db", "railboard-2026-09-30.db.413-0.tmp"]);
  }

  #[tokio::test]
  async fn a_restore_that_stops_half_way_can_be_done_again() {
    let dir = temp_dir("restore-half-way");
    let db = dir.join("railboard.db");
    let out = dir.join("backups");
    damage(&db);
    std::fs::write(dir.join("railboard.db-wal"), "old side file").unwrap();
    good_backup(&out.join("railboard-2026-09-28.db"), 2).await;
    // The jobs file is set aside, then its side file cannot be: a folder with something in it sits at that name.
    std::fs::create_dir_all(dir.join("railboard-damaged-20260930-214502.db-wal").join("x")).unwrap();

    assert!(restore(&db, &out, "20260930-214502").await.is_err());
    assert_eq!(std::fs::read(dir.join("railboard-damaged-20260930-214502.db")).unwrap(), vec![b'x'; 4096], "the file that would not open is kept");
    assert!(!db.exists(), "nothing was put in its place");
    assert_eq!(rows(&out.join("railboard-2026-09-28.db")).await, 2, "the backup is untouched");
    // The next launch, or the same button again, still offers the same backup.
    assert_eq!(status(&db, &out).await, status_of("missing", Some("2026-09-28")));

    assert_eq!(restore(&db, &out, "20260930-214530").await, Ok("2026-09-28".to_string()));
    assert_eq!(rows(&db).await, 2);
    assert!(!dir.join("railboard.db-wal").exists(), "an old side file must not be applied to the restored copy");
    assert!(dir.join("railboard-damaged-20260930-214530.db-wal").exists());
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
  async fn a_backup_with_no_jobs_in_it_is_passed_over() {
    let dir = temp_dir("restore-empty-backup");
    let db = dir.join("railboard.db");
    let out = dir.join("backups");
    damage(&db);
    good_backup(&out.join("railboard-2026-09-27.db"), 1).await;
    add_row(&out.join("railboard-2026-09-28.db")).await; // a sound database, but not RailBoard's
    std::fs::write(out.join("railboard-2026-09-29.db"), "").unwrap(); // a full disk or a cloud placeholder: SQLite reads it as empty
    assert_eq!(status(&db, &out).await, status_of("damaged", Some("2026-09-27")));
    assert_eq!(restore(&db, &out, "20260930-214502").await, Ok("2026-09-27".to_string()));
    assert_eq!(rows(&db).await, 1);
  }

  #[tokio::test]
  async fn restores_the_newest_backup_that_opens_and_keeps_the_damaged_file() {
    let dir = temp_dir("restore");
    let db = dir.join("railboard.db");
    let out = dir.join("backups");
    damage(&db);
    std::fs::write(dir.join("railboard.db-wal"), "old side file").unwrap();
    std::fs::write(dir.join("railboard.db-journal"), "old side file").unwrap();
    good_backup(&out.join("railboard-2026-09-27.db"), 1).await;
    good_backup(&out.join("railboard-2026-09-28.db"), 2).await;
    damage(&out.join("railboard-2026-09-29.db"));

    assert_eq!(restore(&db, &out, "20260930-214502").await, Ok("2026-09-28".to_string()));
    assert_eq!(rows(&db).await, 2);
    assert_eq!(std::fs::read(dir.join("railboard-damaged-20260930-214502.db")).unwrap(), vec![b'x'; 4096]);
    assert!(dir.join("railboard-damaged-20260930-214502.db-wal").exists());
    assert!(dir.join("railboard-damaged-20260930-214502.db-journal").exists());
    assert!(!dir.join("railboard.db-wal").exists(), "an old side file must not be applied to the restored copy");
    assert!(!dir.join("railboard.db-journal").exists(), "an old side file must not be applied to the restored copy");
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

  #[test]
  fn the_result_goes_to_the_screen_with_the_keys_it_reads() {
    // The screen reads `csvFailed`. Spelled any other way, the "copy you open in Excel is not today's" message never shows.
    let sent = serde_json::to_value(Saved { path: "p".into(), csv_failed: true }).unwrap();
    assert_eq!(sent, serde_json::json!({ "path": "p", "csvFailed": true }));
  }

  #[test]
  fn the_status_goes_to_the_screen_with_the_keys_it_reads() {
    // The screen reads `latestBackup`. Spelled any other way, the could-not-open screen never offers the copy to restore.
    let sent = serde_json::to_value(Status { state: "damaged", latest_backup: Some("2026-09-28".into()) }).unwrap();
    assert_eq!(sent, serde_json::json!({ "state": "damaged", "latestBackup": "2026-09-28" }));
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
}
