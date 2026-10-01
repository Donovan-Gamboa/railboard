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
  ]
}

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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .plugin(log_plugin())
    .plugin(tauri_plugin_opener::init())
    .plugin(
      tauri_plugin_sql::Builder::default()
        .add_migrations("sqlite:railboard.db", migrations())
        .build(),
    )
    .invoke_handler(tauri::generate_handler![backup_database])
    .setup(|app| {
      log::info!("RailBoard {} started", app.package_info().version);
      Ok(())
    })
    .run(tauri::generate_context!())
    .expect("error while building tauri application");
}

#[cfg(test)]
mod tests {
  use sqlx::{Connection, SqliteConnection};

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
