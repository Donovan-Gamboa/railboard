mod backup;

use tauri::Manager;
use tauri_plugin_log::{RotationStrategy, Target, TargetKind, TimezoneStrategy};
use tauri_plugin_sql::{Migration, MigrationKind};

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

fn migrations() -> Vec<Migration> {
  vec![
    Migration {
      version: 1,
      description: "create_jobs",
      sql: include_str!("../migrations/0001_create_jobs.sql"),
      kind: MigrationKind::Up,
    },
    Migration {
      version: 2,
      description: "drop_install_by_and_no_limit",
      sql: include_str!("../migrations/0002_drop_install_by_and_no_limit.sql"),
      kind: MigrationKind::Up,
    },
    Migration {
      version: 3,
      description: "create_settings",
      sql: include_str!("../migrations/0003_create_settings.sql"),
      kind: MigrationKind::Up,
    },
    Migration {
      version: 4,
      description: "create_attachments",
      sql: include_str!("../migrations/0004_create_attachments.sql"),
      kind: MigrationKind::Up,
    },
  ]
}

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

#[tauri::command]
async fn backup_database(app: tauri::AppHandle, file_name: String) -> Result<Option<String>, String> {
  let result = backup::backup(&db_path(&app)?, &backups_dir(&app)?, &file_name, backup::KEEP).await;
  match &result {
    Ok(Some(_)) => log::info!("backup written: {file_name}"),
    Ok(None) => log::info!("backup skipped: no database yet"),
    Err(e) => log::error!("backup failed: {e}"),
  }
  result.map(|path| path.map(|p| p.display().to_string()))
}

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

/// Which of these attachment paths are still files. A folder, or a path that can't be read, is "not there".
#[tauri::command]
fn paths_exist(paths: Vec<String>) -> Vec<bool> {
  paths.iter().map(|p| std::path::Path::new(p).is_file()).collect()
}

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
    return Err("not a report file name".into());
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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    // A second start brings this window forward instead: two windows on one jobs file would show stale lists.
    .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
      if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.set_focus();
      }
    }))
    .plugin(log_plugin())
    .plugin(tauri_plugin_opener::init())
    .plugin(tauri_plugin_dialog::init())
    .plugin(
      tauri_plugin_sql::Builder::default()
        .add_migrations("sqlite:railboard.db", migrations())
        .build(),
    )
    .invoke_handler(tauri::generate_handler![backup_database, backup_before_update, database_status, restore_latest_backup, paths_exist, save_report])
    .setup(|app| {
      log::info!("RailBoard {} started", app.package_info().version);
      Ok(())
    })
    .run(tauri::generate_context!())
    .expect("error while building tauri application");
}

#[cfg(test)]
mod tests {
  use super::{paths_exist, write_report};
  use sqlx::{Connection, SqliteConnection};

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
      // The error goes to the log: it must not carry whatever the window sent as a name.
      assert_eq!(write_report(&dir, name, b"%PDF-1.3").unwrap_err(), "not a report file name", "{name}");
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

  #[tokio::test]
  async fn job_numbers_are_unique_ignoring_case() {
    let mut db = SqliteConnection::connect("sqlite::memory:").await.unwrap();
    for m in super::migrations() {
      sqlx::raw_sql(m.sql).execute(&mut db).await.unwrap();
    }
    let insert = "INSERT INTO jobs (job_number, name, production_date) VALUES ($1, 'Ann', '2026-09-01')";
    sqlx::query(insert).bind("J0042").execute(&mut db).await.unwrap();
    let err = sqlx::query(insert).bind("j0042").execute(&mut db).await.unwrap_err();
    // plugin-sql sends this Display text to JS, where isUniqueJobNumberError() matches it.
    assert!(err.to_string().contains("UNIQUE constraint failed: jobs.job_number"), "{err}");
  }
}
