//! Copies of the database in Documents\RailBoard Backups (spec §7).
use std::path::{Path, PathBuf};

use sqlx::sqlite::{SqliteConnectOptions, SqliteConnection};
use sqlx::Connection;

pub const KEEP: usize = 30;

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
