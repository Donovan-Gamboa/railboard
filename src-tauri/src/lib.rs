mod backup;

use std::sync::atomic::{AtomicBool, Ordering};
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
    Migration {
      version: 5,
      description: "custom_fields",
      sql: include_str!("../migrations/0005_custom_fields.sql"),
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
async fn backup_database(app: tauri::AppHandle, file_name: String) -> Result<Option<backup::Saved>, String> {
  let result = backup::backup(&db_path(&app)?, &backups_dir(&app)?, &file_name, backup::KEEP).await;
  match &result {
    Ok(Some(_)) => log::info!("backup written: {file_name}"),
    Ok(None) => log::info!("backup skipped: no database yet"),
    Err(e) => log::error!("backup failed: {e}"),
  }
  result
}

/// A copy taken at launch only when an update is about to change the database (spec §7). `None` = nothing to do.
#[tauri::command]
async fn backup_before_update(app: tauri::AppHandle, file_name: String) -> Result<Option<backup::Saved>, String> {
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
  result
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

fn is_problem_report_name(name: &str) -> bool {
  name.starts_with("RailBoard problem report ") && name.ends_with(".txt") && !name.contains(['/', '\\', ':'])
}

/// One text file: the header, then every log, oldest first. The logs never hold customer data (spec §9), and the jobs file is not touched.
fn write_problem_report(log_dir: &std::path::Path, out_dir: &std::path::Path, file_name: &str, header: &str) -> Result<std::path::PathBuf, String> {
  if !is_problem_report_name(file_name) {
    return Err("not a problem report name".into());
  }
  let mut text = String::from(header);
  // An io::Error's text holds no path, so it is safe in the report.
  let mut logs: Vec<std::path::PathBuf> = match std::fs::read_dir(log_dir) {
    Ok(dir) => dir.flatten().map(|entry| entry.path()).filter(|path| path.extension().is_some_and(|ext| ext == "log")).collect(),
    // No folder yet: nothing was logged.
    Err(e) if e.kind() == std::io::ErrorKind::NotFound => Vec::new(),
    Err(e) => {
      text.push_str(&format!("\n\n(The logs could not be listed: {e})"));
      Vec::new()
    }
  };
  logs.sort_by_key(|path| std::fs::metadata(path).and_then(|meta| meta.modified()).ok());
  for log in logs {
    text.push_str(&format!("\n\n===== {} =====\n", log.file_name().unwrap_or_default().to_string_lossy()));
    match std::fs::read(&log) {
      Ok(bytes) => text.push_str(&String::from_utf8_lossy(&bytes)),
      Err(e) => text.push_str(&format!("(This log could not be read: {e})")),
    }
  }
  let path = out_dir.join(file_name);
  std::fs::write(&path, text).map_err(|e| e.to_string())?;
  Ok(path)
}

/// Writes the problem report to the Desktop and gives its full path (spec §9).
#[tauri::command]
async fn save_problem_report(app: tauri::AppHandle, file_name: String, header: String) -> Result<String, String> {
  let logs = app.path().app_log_dir().map_err(|e| e.to_string())?;
  let desktop = app.path().desktop_dir().map_err(|e| e.to_string())?;
  let result = write_problem_report(&logs, &desktop, &file_name, &header);
  match &result {
    Ok(_) => log::info!("problem report saved: {file_name}"),
    Err(e) => log::error!("problem report not saved: {e}"),
  }
  result.map(|path| path.display().to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  say_when_the_start_panics();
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
    .plugin(tauri_plugin_updater::Builder::new().build())
    .plugin(
      tauri_plugin_sql::Builder::default()
        .add_migrations("sqlite:railboard.db", migrations())
        .build(),
    )
    .invoke_handler(tauri::generate_handler![backup_database, backup_before_update, database_status, restore_latest_backup, paths_exist, save_report, save_problem_report])
    .setup(|app| {
      STARTED.store(true, Ordering::Relaxed);
      log::info!("RailBoard {} started", app.package_info().version);
      Ok(())
    })
    .run(tauri::generate_context!())
    .unwrap_or_else(|e| {
      show_start_failed(&e.to_string());
      std::process::exit(1);
    });
}

/// Set once the window exists. Until then a failure has nowhere to show itself.
static STARTED: AtomicBool = AtomicBool::new(false);

/// No window and no console in a release build: without this box a double-click on the icon does nothing at all.
fn show_start_failed(error: &str) {
  rfd::MessageDialog::new()
    .set_level(rfd::MessageLevel::Error)
    .set_title("RailBoard")
    .set_description(start_failed_text(error))
    .show();
}

/// Tauri panics, not returns, when the window cannot be made (no WebView2, for one), so the box hangs on the panic too.
fn say_when_the_start_panics() {
  let usual = std::panic::take_hook();
  std::panic::set_hook(Box::new(move |info| {
    usual(info);
    if STARTED.load(Ordering::Relaxed) {
      return;
    }
    let payload = info.payload();
    let reason = payload.downcast_ref::<String>().map(String::as_str).or_else(|| payload.downcast_ref::<&str>().copied());
    show_start_failed(reason.unwrap_or("no reason given"));
  }));
}

/// Nothing has opened the jobs file by the time the start can fail, so "not changed" is true.
fn start_failed_text(error: &str) -> String {
  format!("RailBoard could not start. Your jobs were not changed.\n\nClose this message and open RailBoard again. If it still does not start, call Donovan.\n\nDetails: {error}")
}

#[cfg(test)]
mod tests {
  use super::{migrations, paths_exist, start_failed_text, write_problem_report, write_report};
  use sqlx::{Connection, SqliteConnection};

  fn reports_dir(name: &str) -> std::path::PathBuf {
    let dir = std::env::temp_dir().join(format!("railboard-test-{name}-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    dir
  }

  /// The app runs the list in `migrations()`; the Angular tests run every file in the folder. One without the other fails here.
  #[test]
  fn every_migration_file_is_in_the_list_in_order() {
    let mut files: Vec<_> = std::fs::read_dir(concat!(env!("CARGO_MANIFEST_DIR"), "/migrations")).unwrap().map(|f| f.unwrap().path()).collect();
    files.sort();
    let listed = migrations();
    assert_eq!(listed.len(), files.len());
    for (step, file) in listed.iter().zip(&files) {
      assert_eq!(format!("{:04}_{}.sql", step.version, step.description), file.file_name().unwrap().to_str().unwrap());
      assert_eq!(step.sql, std::fs::read_to_string(file).unwrap());
    }
  }

  #[test]
  fn a_failed_start_says_what_to_do_and_keeps_the_reason_for_donovan() {
    let text = start_failed_text("failed to create webview");
    assert!(text.starts_with("RailBoard could not start. Your jobs were not changed."));
    assert!(text.contains("open RailBoard again. If it still does not start, call Donovan."));
    assert!(text.ends_with("Details: failed to create webview"));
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

  fn tmp(name: &str) -> std::path::PathBuf {
    let dir = reports_dir(name);
    std::fs::create_dir_all(&dir).unwrap();
    dir
  }

  #[test]
  fn a_problem_report_holds_the_header_and_every_log_oldest_first() {
    let (logs, out) = (tmp("pr-logs"), tmp("pr-out"));
    std::fs::write(logs.join("railboard_old.log"), "first").unwrap();
    std::thread::sleep(std::time::Duration::from_millis(20));
    std::fs::write(logs.join("railboard.log"), "second").unwrap();
    std::fs::write(logs.join("notes.txt"), "not a log").unwrap();
    let path = write_problem_report(&logs, &out, "RailBoard problem report 2026-10-17.txt", "RailBoard 0.1.2").unwrap();
    let text = std::fs::read_to_string(path).unwrap();
    assert!(text.starts_with("RailBoard 0.1.2"));
    assert!(text.find("first").unwrap() < text.find("second").unwrap());
    assert!(!text.contains("not a log"));
  }

  #[test]
  fn writes_the_header_even_when_there_are_no_logs() {
    let out = tmp("pr-out-empty");
    let path = write_problem_report(&out.join("no-such-folder"), &out, "RailBoard problem report 2026-10-17.txt", "RailBoard 0.1.2").unwrap();
    assert_eq!(std::fs::read_to_string(path).unwrap(), "RailBoard 0.1.2");
  }

  #[test]
  fn says_so_when_a_log_cannot_be_read() {
    let (logs, out) = (tmp("pr-logs-unreadable"), tmp("pr-out-unreadable"));
    std::fs::write(logs.join("railboard.log"), "readable").unwrap();
    std::fs::create_dir_all(logs.join("broken.log")).unwrap(); // listed as a log, but reading it fails
    let path = write_problem_report(&logs, &out, "RailBoard problem report 2026-10-17.txt", "RailBoard 0.1.2").unwrap();
    let text = std::fs::read_to_string(path).unwrap();
    assert!(text.contains("readable"));
    assert!(text.contains("===== broken.log =====\n(This log could not be read: "), "{text}");
  }

  #[test]
  fn says_so_when_the_logs_cannot_be_listed() {
    let out = tmp("pr-out-unlisted");
    let not_a_folder = out.join("logs.txt");
    std::fs::write(&not_a_folder, "").unwrap();
    let path = write_problem_report(&not_a_folder, &out, "RailBoard problem report 2026-10-17.txt", "RailBoard 0.1.2").unwrap();
    let text = std::fs::read_to_string(path).unwrap();
    assert!(text.starts_with("RailBoard 0.1.2\n\n(The logs could not be listed: "), "{text}");
  }

  #[test]
  fn refuses_a_report_name_that_points_somewhere_else() {
    let out = tmp("pr-out-name");
    for name in ["..\\RailBoard problem report x.txt", "RailBoard problem report ..\\x.txt", "C:RailBoard problem report.txt", "evil.txt", "RailBoard problem report x.exe"] {
      assert!(write_problem_report(&out, &out, name, "h").is_err(), "{name}");
    }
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

  /// Dad's installed copy trusts exactly this key and asks exactly this address. Changing either strands it:
  /// the next version would have to be installed by hand.
  #[test]
  fn the_update_key_and_address_are_the_ones_installed_copies_trust() {
    let conf: serde_json::Value = serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
    assert_eq!(conf["bundle"]["createUpdaterArtifacts"], true);
    assert_eq!(conf["version"], "../package.json");
    assert_eq!(conf["identifier"], "com.donovangamboa.railboard");
    assert_eq!(
      conf["plugins"]["updater"]["endpoints"],
      serde_json::json!(["https://github.com/Donovan-Gamboa/railboard-releases/releases/latest/download/latest.json"])
    );
    assert_eq!(
      conf["plugins"]["updater"]["pubkey"],
      "dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6IDU2QjZGREQwMTA1QzhDRUEKUldUcWpGd1EwUDIyVnVUTGN4VFdSSHdVa01oUnBDbVFMd2RlamNKLzJ2RXVMTEFBVHBwN3pJLzUK"
    );
  }
}
