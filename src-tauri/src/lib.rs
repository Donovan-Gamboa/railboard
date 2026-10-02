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

/// Which of these attachment paths are still files. A folder, or a path that can't be read, is "not there".
#[tauri::command]
fn paths_exist(paths: Vec<String>) -> Vec<bool> {
  paths.iter().map(|p| std::path::Path::new(p).is_file()).collect()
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
    .invoke_handler(tauri::generate_handler![backup_database, database_status, restore_latest_backup, paths_exist])
    .setup(|app| {
      log::info!("RailBoard {} started", app.package_info().version);
      Ok(())
    })
    .run(tauri::generate_context!())
    .expect("error while building tauri application");
}

#[cfg(test)]
mod tests {
  use super::paths_exist;
  use sqlx::{Connection, SqliteConnection};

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
